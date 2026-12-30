import {inflateSync} from 'node:zlib';
import {PNG} from 'pngjs';
import {FeatureError} from './local-store.mjs';
import {decodeWebpPixels} from './webp-decode.mjs';

const pngHeader=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');
const pngEnd=Buffer.from('0000000049454e44ae426082','hex');
const textChunks=new Set(['tEXt','iTXt','zTXt']);
const invalid=message=>new FeatureError(message,'invalid_inpaint');
const validDimension=n=>Number.isInteger(n)&&n>=64&&n<=4096&&n%64===0;

// The editor produces non-interlaced PNG. Bound the raster *before* pngjs
// allocates it, including malformed inputs with a second IHDR or excess IDAT.
function decodePng(bytes,width,height,label){
 const bad=()=>invalid(label+'需要完整、非交错的 PNG 图片。');
 if(!bytes.subarray(0,16).equals(pngHeader)||!bytes.subarray(-12).equals(pngEnd))throw bad();
 if(bytes.readUInt32BE(16)!==width||bytes.readUInt32BE(20)!==height)
   throw invalid(label+'尺寸须与重绘目标 '+width+' × '+height+' 一致。');
 const channels=({0:1,2:3,3:1,4:2,6:4})[bytes[25]];
 if(bytes[24]!==8||!channels||bytes[28]!==0)throw bad();
 const text=[],pixels=[];
 let count=0,palette=false;
 for(let offset=33;offset<bytes.length-12;){
   const size=bytes.readUInt32BE(offset),end=offset+size+12;
   const type=bytes.toString('latin1',offset+4,offset+8);
   if(++count>4096||end>bytes.length-12||['IHDR','IEND','acTL'].includes(type))throw bad();
   if(type==='PLTE'){
     if(palette||!size||size>768||size%3)throw bad();
     palette=true;
   }
   if(type==='IDAT')pixels.push(bytes.subarray(offset+8,end-4));
   if(textChunks.has(type))text.push(bytes.subarray(offset,end));
   offset=end;
 }
 try{
   // pngjs caps its synchronous inflate but may accept a truncated stream.
   const expected=(width*channels+1)*height;
   if(inflateSync(Buffer.concat(pixels),{maxOutputLength:expected}).length!==expected)throw bad();
   return {data:PNG.sync.read(bytes).data,text};
 }catch{throw bad();}
}

function inputPixels(encoded,width,height,label){
 if(typeof encoded!=='string'||!encoded||encoded.length>15*1024*1024)
   throw invalid(label+'需要有效的 Base64 PNG 图片。');
 const bytes=Buffer.from(encoded,'base64');
 if(bytes.toString('base64')!==encoded)throw invalid(label+'的 Base64 数据无效。');
 return decodePng(bytes,width,height,label).data;
}

// Expand every nonzero 8px block by one block in all directions. The model
// sees extra context but the local blend keeps the editor's exact weights.
function prepareMask(data,width,height){
 const weights=Buffer.alloc(width*height),columns=width/8,rows=height/8;
 const active=Buffer.alloc(columns*rows);
 for(let y=0,i=0;y<height;y++){
   for(let x=0;x<width;x++,i++){
     const j=i*4,v=data[j];
     if(data[j+3]!==255||data[j+1]!==v||data[j+2]!==v)
       throw invalid('重绘蒙版须为不透明的灰度图片。');
     weights[i]=v;
     if(v)active[(y>>3)*columns+(x>>3)]=1;
   }
 }
 if(!active.includes(1))throw invalid('重绘蒙版为空，请先涂抹需要修改的区域。');
 const binary=Buffer.alloc(width*height);
 let left=width,top=height,right=0,bottom=0;
 for(let y=0;y<rows;y++){
   for(let x=0;x<columns;x++){
     if(!active[y*columns+x])continue;
     const start=Math.max(0,x-1)*8,end=Math.min(columns,x+2)*8;
     left=Math.min(left,start);right=Math.max(right,end);
     top=Math.min(top,Math.max(0,y-1)*8);bottom=Math.max(bottom,Math.min(rows,y+2)*8);
     for(let row=Math.max(0,y-1)*8;row<Math.min(rows,y+2)*8;row++)
       binary.fill(255,row*width+start,row*width+end);
   }
 }
 return {weights,binary,left,right,top,bottom};
}

// A small repair needs context on all sides, not a rescaled version of the whole
// image. Keep the original 8px grid and leave positioned/reference inputs alone.
function focusRegion(body,bounds){
 const p=body.parameters,{width,height}=p;
 if(!body.model?.startsWith('nai-diffusion-5-full')||p.n_samples!==1||
    width<512||height<512||p.add_original_image!==false||
    [p.v4_prompt,p.v4_negative_prompt].some(v=>v?.use_coords||v?.caption?.char_captions?.length)||
    Object.keys(p).some(k=>/reference|controlnet|coordinate|^use_coords$|^masks$|^upscale$/.test(k)))return null;
 const {left,top,right,bottom}=bounds;
 const size=n=>Math.max(512,Math.ceil((n+256)/64)*64);
 const w=Math.min(width,size(right-left)),h=Math.min(height,size(bottom-top));
 if(w*h>width*height/2)return null;
 const start=(lo,hi,n,limit)=>Math.max(0,Math.min(limit-n,Math.round((lo+hi-n)/16)*8));
 return {x:start(left,right,w,width),y:start(top,bottom,h,height),width:w,height:h};
}

function crop(data,stride,channels,{x,y,width,height}){
 const out=Buffer.alloc(width*height*channels);
 for(let row=0;row<height;row++){
   const offset=((y+row)*stride+x)*channels;
   out.set(data.subarray(offset,offset+width*channels),row*width*channels);
 }
 return out;
}

// Check the container and the actual frame dimensions before the decoder
// allocates a raster. The gateway may supply either VP8 or lossless VP8L.
async function decodeWebp(bytes,width,height){
 const bad=()=>invalid('网关返回的 WebP 图片格式或尺寸不符。');
 if(bytes.length<12||bytes.toString('latin1',0,4)!=='RIFF'||bytes.toString('latin1',8,12)!=='WEBP'||bytes.readUInt32LE(4)+8!==bytes.length)throw bad();
 let raster=false,count=0;
 for(let offset=12;offset<bytes.length;){
   if(++count>4096||offset+8>bytes.length)throw bad();
   const type=bytes.toString('latin1',offset,offset+4),size=bytes.readUInt32LE(offset+4),start=offset+8;
   const end=start+size+(size&1);
   if(end>bytes.length||type==='ANIM'||type==='ANMF')throw bad();
   if(type==='VP8X'&&(offset!==12||size!==10||(bytes[start]&2)||bytes.readUIntLE(start+4,3)+1!==width||bytes.readUIntLE(start+7,3)+1!==height))throw bad();
   if(type==='VP8 '||type==='VP8L'){
     if(raster)throw bad();
     raster=true;
     if(type==='VP8 '){
       if(size<10||(bytes.readUInt16LE(start+6)&0x3fff)!==width||(bytes.readUInt16LE(start+8)&0x3fff)!==height)throw bad();
     }else{
       if(size<5||bytes[start]!==0x2f)throw bad();
       const dims=bytes.readUInt32LE(start+1);
       if(1+(dims&0x3fff)!==width||1+((dims>>>14)&0x3fff)!==height)throw bad();
     }
   }
   offset=end;
 }
 if(!raster)throw bad();
 return {data:await decodeWebpPixels(bytes,width,height),text:[]};
}

function composite(source,weights,generated){
 for(let i=0,j=0;i<weights.length;i++,j+=4){
   const v=weights[i];
   if(v===255)continue;
   if(!v){
     generated[j]=source[j];generated[j+1]=source[j+1];
     generated[j+2]=source[j+2];generated[j+3]=source[j+3];
     continue;
   }
   // Interpolate in premultiplied alpha so transparent edges don't darken.
   const a=source[j+3]*(255-v),b=generated[j+3]*v,total=a+b;
   for(let c=j;c<j+3;c++)generated[c]=total?Math.round((source[c]*a+generated[c]*b)/total):0;
   generated[j+3]=Math.round(total/255);
 }
}

export function prepareInpaintBlend(payload,{compact=false}={}){
 const {endpoint,body}=payload.novelai;
 if(!['/ai/generate-image','/ai/generate-image-stream'].includes(endpoint)||body?.action!=='infill')
   throw invalid('本地柔和合成仅支持局部重绘。');
 const {width,height,mask,image}=body.parameters||{};
 if(!validDimension(width)||!validDimension(height))throw invalid('重绘宽高须为 64–4096 之间的 64 倍数。');
 const model=prepareMask(inputPixels(mask,width,height,'蒙版'),width,height);
 const source=inputPixels(image,width,height,'源图');
 const region=compact?focusRegion(body,model):null;
 const w=region?.width??width,h=region?.height??height;
 const binary=region?crop(model.binary,width,1,region):model.binary;
 const modelMask=PNG.sync.write({width:w,height:h,data:binary},{colorType:0,inputColorType:0,filterType:0,deflateStrategy:0,deflateLevel:3});
 const modelImage=region?PNG.sync.write({width:w,height:h,data:crop(source,width,4,region)},
   {deflateLevel:6,deflateStrategy:0}).toString('base64'):image;
 return {
   region,
   gatewayPayload(request){
     const {novelai}=request,{body}=novelai;
     const parameters={...body.parameters,width:w,height:h,image:modelImage,mask:modelMask.toString('base64')};
     return {...request,novelai:{...novelai,body:{...body,parameters}}};
   },
   async blend(bytes){
     const {data,text}=bytes.toString('latin1',0,4)==='RIFF'
       ?await decodeWebp(bytes,w,h):decodePng(bytes,w,h,'网关回图');
     const full=region?Buffer.from(source):data;
     if(region)for(let row=0;row<h;row++){
       full.set(data.subarray(row*w*4,(row+1)*w*4),((region.y+row)*width+region.x)*4);
     }
     composite(source,model.weights,full);
     const png=PNG.sync.write({width,height,data:full},{deflateLevel:4,deflateStrategy:0});
     // Preserve original text chunks (including per-image seed) verbatim.
     return text.length?Buffer.concat([png.subarray(0,-12),...text,pngEnd]):png;
   },
 };
}

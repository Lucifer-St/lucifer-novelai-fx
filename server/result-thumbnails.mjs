import {PNG} from 'pngjs';
import {lstat,readFile} from 'node:fs/promises';
import {createThumbnailQueue} from '../src/lib/thumbnail-queue.mjs';
import {FeatureError} from './local-store.mjs';

const unavailable=()=>new FeatureError('原始图片不存在。','image_missing',404);
const unsupported=()=>new FeatureError('无法为该图片创建缩略图。','thumbnail_unsupported',422);
const fits=(width,height)=>width>0&&height>0&&width<=8192&&height<=8192&&width*height<=36_000_000;

async function resize(bytes,imageExtension){
 // Decoding stays local and uses the PNG codec already in the portable app.
 // Other formats fall back to the original via ResultThumbnail.
 if(imageExtension(bytes)!=='.png'||bytes.length<24||!fits(bytes.readUInt32BE(16),bytes.readUInt32BE(20)))throw unsupported();
 const image=await new Promise((resolve,reject)=>new PNG().parse(bytes,(e,png)=>e?reject(e):resolve(png)));
 const scale=Math.min(1,320/Math.max(image.width,image.height));
 const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale));
 const data=Buffer.alloc(width*height*4);
 // Box filtering with premultiplied alpha keeps fine lines and transparent edges.
 for(let y=0;y<height;y++){
  const y0=Math.floor(y*image.height/height),y1=Math.floor((y+1)*image.height/height);
  for(let x=0;x<width;x++){
   const x0=Math.floor(x*image.width/width),x1=Math.floor((x+1)*image.width/width);
   let r=0,g=0,b=0,a=0;
   for(let sy=y0;sy<y1;sy++)for(let sx=x0;sx<x1;sx++){
    const i=(sy*image.width+sx)*4,alpha=image.data[i+3];
    r+=image.data[i]*alpha;g+=image.data[i+1]*alpha;b+=image.data[i+2]*alpha;a+=alpha;
   }
   if(a){
    const out=(y*width+x)*4;
    data[out]=Math.round(r/a);data[out+1]=Math.round(g/a);data[out+2]=Math.round(b/a);
    data[out+3]=Math.round(a/((x1-x0)*(y1-y0)));
   }
  }
 }
 return PNG.sync.write({width,height,data},{deflateLevel:3});
}

// Per-server cache. Only the existing result resolver can choose the source.
export function createResultThumbnails({resolveSource,imageExtension,maxInputBytes=32*1024*1024,
 maxEntries=256,maxBytes=16*1024*1024,concurrency=2,encode=resize}){
 const cache=new Map(),inflight=new Map(),queue=createThumbnailQueue(concurrency);
 let cacheBytes=0;
 function drop(name){
  const last=cache.get(name);
  if(last){cacheBytes-=last.bytes.length;cache.delete(name);}
 }
 async function source(name){
  const file=await resolveSource(name);
  if(!file)throw unavailable();
  const info=await lstat(file,{bigint:true});
  if(!info.isFile())throw unavailable();
  if(!info.size||info.size>maxInputBytes)throw unsupported();
  return {file,version:[file,info.ino,info.size,info.mtimeNs,info.ctimeNs].join('|')};
 }
 async function render(name){
  // Recheck history membership and the file even on hits. A removed or
  // replaced image must never be served out of an earlier in-memory entry.
  const before=await source(name);
  const hit=cache.get(name);
  if(hit?.version===before.version){
   cache.delete(name);cache.set(name,hit);
   return hit.bytes;
  }
  drop(name);
  const input=await readFile(before.file);
  if(input.length>maxInputBytes)throw unsupported();
  const bytes=await encode(input,imageExtension).catch(()=>{throw unsupported();});
  if((await source(name)).version!==before.version)throw unavailable();
  if(bytes.length<=maxBytes&&maxEntries>0){
   while(cache.size>=maxEntries||cacheBytes+bytes.length>maxBytes)drop(cache.keys().next().value);
   cache.set(name,{version:before.version,bytes});cacheBytes+=bytes.length;
  }
  return bytes;
 }
 return function thumbnail(name){
  if(inflight.has(name))return inflight.get(name);
  if(inflight.size>=128)throw new FeatureError('正在处理其他缩略图。','thumbnail_busy',503);
  const result=queue.run(()=>render(name),new AbortController().signal)
   .catch(error=>{drop(name);throw error;})
   .finally(()=>inflight.delete(name));
  inflight.set(name,result);
  return result;
 };
}

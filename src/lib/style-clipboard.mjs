import {IMAGE_ACCEPT,MAX_IMAGE_BYTES} from './image.mjs';

const formats=IMAGE_ACCEPT.split(',');
const extensions={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'};

// Only an entire image URL is actionable. The proxy also checks DNS and every redirect.
export function styleImageLink(value,{automatic=false}={}){
 const text=String(value||'').trim();
 if(!/^https:\/\//i.test(text)||text.length>4096||/[\s\\]/.test(text))return '';
 try{
  const url=new URL(text);
  if(url.username||url.password||url.port||url.protocol!=='https:')return '';
  const host=url.hostname.replace(/\.$/,'');
  if(!host.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(host)||/\.(?:localhost|local|internal|lan|home|arpa)$/i.test(host))return '';
  if(automatic&&!/\.(?:png|jpe?g|webp)$/i.test(url.pathname))return '';
  url.hash='';
  return url.href;
 }catch{return '';}
}

function imageFile(blob){
 const extension=extensions[blob.type];
 if(!extension)throw Error('请使用 PNG、JPEG 或 WebP 原图。');
 return new File([blob],'image.'+extension,{type:blob.type});
}

export async function imageFingerprint(file){
 if(!file.size||file.size>MAX_IMAGE_BYTES)throw Error('本地图片不能为空或超过 64 MiB。');
 const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}

// Prefer the actual image to accompanying text. Never inspect HTML or fetch its embedded URLs.
export async function readStyleClipboard(clipboard){
 let text='';
 if(clipboard?.read){
  const items=await clipboard.read();
  for(const item of items){
   const type=formats.find(t=>item.types.includes(t));
   if(type){
    const file=imageFile(await item.getType(type));
    return {file,key:await imageFingerprint(file)};
   }
  }
  const item=items.find(i=>i.types.includes('text/plain'));
  if(item){
   const blob=await item.getType('text/plain');
   if(blob.size<=16384)text=await blob.text();
  }
 }else if(clipboard?.readText)text=await clipboard.readText();
 else throw Error('浏览器不支持读取剪贴板。请按 Ctrl+V 粘贴或选择本地图片。');
 const url=styleImageLink(text,{automatic:true});
 return url?{url,key:url}:null;
}

export async function fetchStyleImage(value,signal){
 const url=styleImageLink(value);
 if(!url)throw Error('请输入公开的 HTTPS 图片直链，端口限 443。');
 const response=await fetch('/api/style-image',{
  method:'POST',headers:{'Content-Type':'application/json','X-FX-Action':'style-image'},
  body:JSON.stringify({url}),signal,redirect:'error',cache:'no-store',
 });
 if(!response.ok){
  const data=await response.json().catch(()=>null);
  throw Error(data?.error?.message||'原图读取失败，请检查链接或改用本地图片。');
 }
 const blob=await response.blob();
 if(blob.size>20*1024*1024)throw Error('直链图片超过 20 MiB，请改用本地原图。');
 return imageFile(blob);
}

// Keep recent original files for selective import. Neither links nor image bytes are persisted.
export function rememberStyleImage(history,current){
 const next=[current];
 let size=current.file.size;
 for(const item of history){
  if(item.id===current.id)continue;
  if(next.length===5||size+item.file.size>MAX_IMAGE_BYTES)break;
  size+=item.file.size;
  next.push(item);
 }
 return next;
}

export function clipboardRecipe(metadata={}){
 const text=value=>typeof value==='string'?value:'';
 const parameters=metadata.parameters||{};
 const characters=(Array.isArray(metadata.characters)?metadata.characters:[])
  .map(item=>text(item?.char_caption)).filter(Boolean);
 const settings=[
  ['模型',text(metadata.sourceModel)],['步数',parameters.steps],['引导',parameters.scale],
  ['采样',text(parameters.sampler)],['种子',metadata.seed],
 ].filter(([,value])=>Number.isFinite(value)||typeof value==='string'&&value.length);
 return {positive:text(metadata.prompt),negative:text(metadata.negative),characters,settings};
}

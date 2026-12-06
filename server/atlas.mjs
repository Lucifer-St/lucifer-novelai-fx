import {createHash} from 'node:crypto';
import {mkdir,readFile,rename,stat,unlink,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {publicNetworkMessage} from './public-network-errors.mjs';
const ORIGIN='https://novelai.quicktagcloud.com';
const HOSTS=new Set(['novelai.quicktagcloud.com','assets.quicktagcloud.com']);
const IMAGE_CACHE_HOSTS=new Set(['novelai.quicktagcloud.com','assets.quicktagcloud.com','prompt-vault-gallery.pages.dev']);
// Community packs exceed 8 MiB (V5 ~9.4 MB, V4.5 ~15.5 MB). This limit
// applies only to allowlisted public JSON, not HTML, storage or image imports.
export const ATLAS_RESOURCE_MAX_BYTES=32*1024*1024;
const ATLAS_IMAGE_MAX_BYTES=32*1024*1024;
const RESOURCE_TTL_MS=10*60*1000;
const inflightResources=new Map();
function cachePath(cacheDir,kind,key){
 const hash=createHash('sha256').update(key).digest('hex');
 return path.join(cacheDir,kind,hash.slice(0,2),hash);
}
async function readCache(file,maxAgeMs=Infinity){
 try{
  if(maxAgeMs!==Infinity){const info=await stat(file);if(Date.now()-info.mtimeMs>maxAgeMs)return null;}
  return await readFile(file);
 }catch{return null;}
}
async function writeCache(file,bytes){
 const temp=`${file}.${process.pid}.${Date.now()}.${Math.random().toString(16).slice(2)}.tmp`;
 try{
  await mkdir(path.dirname(file),{recursive:true});
  await writeFile(temp,bytes);
  await rename(temp,file);
 }catch{await unlink(temp).catch(()=>{});}
}
function sniffImageType(bytes){
 if(bytes.length>=8&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
 if(bytes.length>=3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(bytes.length>=12&&bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
 return null;
}
async function atlasFetch(url,options,fetchImpl){
 try{return await fetchImpl(url,{...options,method:'GET',credentials:'omit'});}
 catch(error){throw Error(publicNetworkMessage(error,'法典图鉴'),{cause:error});}
}
export function validateAtlasImage(value){
 let url;try{url=new URL(value);}catch{throw Error('图鉴原图地址无效。');}
 if(url.protocol!=='https:'||url.port||url.username||url.password||!HOSTS.has(url.hostname)||!/^\/(?:[^/]+\/)*[^/]+\.(?:png|jpe?g|webp)$/i.test(url.pathname)||/%(?:2f|5c|00)/i.test(url.pathname))throw Error('只支持法典图鉴公开的 PNG、JPEG 或 WebP 原图。');
 return url.href;
}
export function validateAtlasCachedImage(value){
 let url;try{url=new URL(value);}catch{throw Error('图鉴图片地址无效。');}
 if(url.protocol!=='https:'||url.port||url.username||url.password||!IMAGE_CACHE_HOSTS.has(url.hostname)||!/^\/(?:[^/]+\/)*[^/]+\.(?:png|jpe?g|webp)$/i.test(url.pathname)||/%(?:2f|5c|00)/i.test(url.pathname))throw Error('不支持的图鉴图片地址。');
 return url.href;
}
async function bounded(response,max){
 if(!response.ok)throw Error(`图鉴读取失败（HTTP ${response.status}）。`);
 if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw Error('图鉴文件超过大小上限。');}
 const chunks=[];let size=0;for await(const chunk of response.body){size+=chunk.length;if(size>max)throw Error('图鉴文件超过大小上限。');chunks.push(Buffer.from(chunk));}return Buffer.concat(chunks);
}
export function validateAtlasResource(value){
 let url;try{url=new URL(value);}catch{throw Error('图鉴数据地址无效。');}
 if(url.href==='https://prompt-vault-gallery.pages.dev/data/prompt-vault.json')return url.href;
 if(url.protocol!=='https:'||url.port||url.username||url.password||!HOSTS.has(url.hostname)||!/^\/(?:data-source\.json|data\/(?:[a-zA-Z0-9_.-]+\/)*[a-zA-Z0-9_.-]+\.json)$/.test(url.pathname)||url.search||url.hash)throw Error('不支持的图鉴数据地址。');return url.href;
}
export async function atlasResource(value,{fetchImpl=fetch,cacheDir,timeoutMs}={}){
 const url=validateAtlasResource(value);
 if(!cacheDir){
  const response=await atlasFetch(url,{redirect:'error',signal:AbortSignal.timeout(timeoutMs||25000),headers:{Accept:'application/json','User-Agent':'Lucifer-NovelAI-FX/Atlas-integration'}},fetchImpl);
  const bytes=await bounded(response,ATLAS_RESOURCE_MAX_BYTES);JSON.parse(bytes.toString('utf8'));return bytes;
 }
 const immutable=/\/objects\/sha256\/|\/releases\//.test(new URL(url).pathname);
 const file=cachePath(cacheDir,'data',url);
 const hit=await readCache(file,immutable?Infinity:RESOURCE_TTL_MS);
 if(hit)return hit;
 const key=`${cacheDir}\0${url}`;
 if(inflightResources.has(key))return inflightResources.get(key);
 const task=(async()=>{
  try{
   const response=await atlasFetch(url,{redirect:'error',signal:AbortSignal.timeout(timeoutMs||120000),headers:{Accept:'application/json','User-Agent':'Lucifer-NovelAI-FX/Atlas-integration'}},fetchImpl);
   const bytes=await bounded(response,ATLAS_RESOURCE_MAX_BYTES);
   JSON.parse(bytes.toString('utf8'));
   await writeCache(file,bytes);
   return bytes;
  }catch(error){
   const stale=await readCache(file);
   if(stale)return stale;
   throw error;
  }finally{inflightResources.delete(key);}
 })();
 inflightResources.set(key,task);
 return task;
}
export async function atlasDocumentSource(fetchImpl=fetch){
 const response=await atlasFetch(ORIGIN+'/?c=artist_nai5_personal',{redirect:'error',signal:AbortSignal.timeout(25000),headers:{Accept:'text/html','User-Agent':'Lucifer-NovelAI-FX/Atlas-integration'}},fetchImpl);
 if(!response.headers.get('content-type')?.includes('text/html'))throw Error('图鉴返回了无效页面。');
 return {html:(await bounded(response,2*1024*1024)).toString('utf8')};
}
export async function atlasOriginal(value,{fetchImpl=fetch,signal}={}){
 const url=validateAtlasImage(value),response=await atlasFetch(url,{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(45000)]):AbortSignal.timeout(45000),headers:{Accept:'image/png,image/jpeg,image/webp',Referer:ORIGIN+'/','User-Agent':'Lucifer-NovelAI-FX/Atlas-import'}},fetchImpl);
 const bytes=await bounded(response,ATLAS_IMAGE_MAX_BYTES);
 const contentType=sniffImageType(bytes);
 if(!contentType)throw Error('图鉴返回的文件不是有效图片。');return {bytes,contentType};
}
export async function atlasCachedImage(value,{fetchImpl=fetch,cacheDir,signal}={}){
 const url=validateAtlasCachedImage(value);
 const file=cacheDir?cachePath(cacheDir,'img',url):null;
 if(file){
  const hit=await readCache(file);
  const hitType=hit?sniffImageType(hit):null;
  if(hitType)return {bytes:hit,contentType:hitType,cached:true};
 }
 const timeout=AbortSignal.timeout(90000);
 const response=await atlasFetch(url,{redirect:'error',signal:signal?AbortSignal.any([signal,timeout]):timeout,headers:{Accept:'image/png,image/jpeg,image/webp',Referer:ORIGIN+'/','User-Agent':'Lucifer-NovelAI-FX/Atlas-import'}},fetchImpl);
 const bytes=await bounded(response,ATLAS_IMAGE_MAX_BYTES);
 const contentType=sniffImageType(bytes);
 if(!contentType)throw Error('图鉴返回的文件不是有效图片。');
 if(file)await writeCache(file,bytes);
 return {bytes,contentType,cached:false};
}
export async function prewarmAtlasCache({fetchImpl=fetch,cacheDir}={}){
 if(!cacheDir)return null;
 const base='https://assets.quicktagcloud.com/data';
 const readJson=async url=>JSON.parse((await atlasResource(url,{fetchImpl,cacheDir})).toString('utf8'));
 const current=await readJson(`${base}/v2/current.json`);
 const manifest=await readJson(`https://assets.quicktagcloud.com/${current.manifest}`);
 for(const logical of ['codexes.json','media.json','artist_nai5_personal.json']){
  const meta=manifest.files?.[logical];
  if(!meta?.sha256)continue;
  const target=`${base}/objects/sha256/${meta.sha256.slice(0,2)}/${meta.sha256}.json`;
  await atlasResource(target,{fetchImpl,cacheDir}).catch(()=>{});
 }
 return current.release||null;
}

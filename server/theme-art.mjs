import {get} from 'node:https';
import {getCACertificates} from 'node:tls';
import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';
import {stripImageMetadata} from './image-privacy.mjs';
import catalog from './theme-art.json' with {type:'json'};

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const skins=[...new Set(catalog.map(item=>item.skin))];
let trusted;
function download(url){
 trusted??=[...getCACertificates('default'),...getCACertificates('system')];
 return new Promise((resolve,reject)=>{
  get(url,{ca:trusted,signal:AbortSignal.timeout(25000)},res=>{
   if(res.statusCode!==200){res.destroy();reject(Error('Unavailable artwork'));return;}
   const chunks=[];
   let length=0;
   res.on('error',reject);
   res.on('data',bytes=>{
    length+=bytes.length;
    if(length>8*1024*1024)res.destroy(Error('Oversized artwork'));
    else chunks.push(bytes);
   });
   res.on('end',()=>resolve(Buffer.concat(chunks)));
  }).on('error',reject);
 });
}
export function createThemeArt(dataDir,fetchBytes=download){
 const dir=join(dataDir,'theme-art');
 const file=item=>join(dir,item.sha+'-'+item.name);
 async function read(name){
  const item=catalog.find(entry=>entry.name===name);
  if(!item)return null;
  const bytes=await readFile(file(item)).catch(()=>null);
  return bytes?.length===item.size&&digest(bytes)===item.sha?bytes:null;
 }
 async function status(){
  const missing=new Set();
  await Promise.all(catalog.map(async item=>{if(!await read(item.name))missing.add(item.skin);}));
  return {installed:skins.filter(id=>!missing.has(id))};
 }
 async function install(){
  await mkdir(dir,{recursive:true});
  const queue=[...catalog];
  async function worker(){
   while(queue.length){
    const item=queue.shift();
    try{
     if(await read(item.name))continue;
     const bytes=stripImageMetadata(await fetchBytes(item.url));
     if(bytes.length!==item.size||digest(bytes)!==item.sha)continue;
     const temp=file(item)+'.'+randomUUID();
     await writeFile(temp,bytes,{flag:'wx'});
     await rename(temp,file(item));
    }catch{ /* Keep completed files for a retry. Only complete sets are enabled. */ }
   }
  }
  await Promise.all(Array.from({length:5},worker));
  return status();
 }
 let pending;
 return {read,status,install:()=>pending??=install().finally(()=>{pending=null;})};
}

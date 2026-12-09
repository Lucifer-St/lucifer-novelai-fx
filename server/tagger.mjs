import crypto from 'node:crypto';
import fs from 'node:fs';
import {mkdir,rename,rm,stat} from 'node:fs/promises';
import path from 'node:path';
import {Readable} from 'node:stream';
import {TAGGER_MIRRORS,TAGGER_MODELS,taggerModelSpec,taggerRemoteFileUrl} from '../shared/tagger-catalog.mjs';

const MAX_REDIRECTS=5;

function errorOf(status,code,message){
 return Object.assign(Error(message),{status,code});
}

async function fileSize(filePath){
 try{
  const info=await stat(filePath);
  return info.isFile()?info.size:0;
 }catch{
  return 0;
 }
}

async function fetchWithAllowedRedirects(url,fetchImpl,signal){
 let current=url;
 for(let i=0;i<=MAX_REDIRECTS;i++){
  const parsed=new URL(current);
  if(parsed.protocol!=='https:')throw errorOf(502,'tagger_download_blocked','模型下载仅允许 HTTPS 地址。');
  const response=await fetchImpl(current,{method:'GET',redirect:'manual',credentials:'omit',signal,headers:{'User-Agent':'Lucifer-FX-Share-Tagger/1.0'}});
  if([301,302,303,307,308].includes(response.status)){
   const loc=response.headers.get('location');
   response.body?.cancel?.().catch(()=>{});
   if(!loc)throw errorOf(502,'tagger_download_error','模型源重定向缺少目标地址。');
   current=new URL(loc,current).toString();
   continue;
  }
  if(!response.ok){
   response.body?.cancel?.().catch(()=>{});
   throw errorOf(502,'tagger_download_error',`模型下载失败（HTTP ${response.status}），可切换国内镜像或稍后重试。`);
  }
  return response;
 }
 throw errorOf(502,'tagger_download_error','模型下载重定向次数过多。');
}

export function createTaggerStore({dataDir,appRoot=process.cwd(),fetchImpl=fetch}){
 const modelsRoot=path.join(dataDir,'models');
 let activeDownload=null;
 let lastError='';

 function modelDir(modelId){
  return path.join(modelsRoot,modelId);
 }

 async function inspectModel(model){
  const dir=modelDir(model.id);
  const modelBytes=await fileSize(path.join(dir,model.files.model.name));
  const tagsBytes=await fileSize(path.join(dir,model.files.tags.name));
  const installed=modelBytes>0&&tagsBytes>0;
  const totalExpected=model.files.model.size+model.files.tags.size;
  const isDownloading=activeDownload?.modelId===model.id;
  return {
   id:model.id,
   name:model.name,
   badge:model.badge,
   repo:model.repo,
   description:model.description,
   tagCount:model.tagCount,
   format:model.format,
   imageSize:model.imageSize,
   defaultGeneralThreshold:model.defaultGeneralThreshold,
   defaultCharacterThreshold:model.defaultCharacterThreshold,
   totalExpectedBytes:totalExpected,
   installed,
   bytesOnDisk:installed?modelBytes+tagsBytes:0,
   downloading:isDownloading,
   progress:isDownloading?{
    file:activeDownload.currentFile,
    receivedBytes:activeDownload.receivedBytes,
    totalBytes:activeDownload.totalBytes,
    percent:activeDownload.totalBytes>0?Math.min(100,Math.round((activeDownload.receivedBytes/activeDownload.totalBytes)*100)):0,
    phase:activeDownload.phase
   }:null
  };
 }

 async function downloadFileToPart(url,partPath,expectedSha256,signal,onChunk){
  const response=await fetchWithAllowedRedirects(url,fetchImpl,signal);
  const headerLen=Number(response.headers.get('content-length'))||0;
  if(!response.body)throw errorOf(502,'tagger_download_error','模型响应体为空。');
  const hash=expectedSha256?crypto.createHash('sha256'):null;
  const out=fs.createWriteStream(partPath);
  const nodeStream=Readable.fromWeb(response.body);
  let bytes=0;
  try{
   await new Promise((resolve,reject)=>{
    const onAbort=()=>{nodeStream.destroy(signal.reason||Error('已取消下载'));out.destroy();};
    if(signal?.aborted)return reject(signal.reason||Error('已取消下载'));
    signal?.addEventListener('abort',onAbort,{once:true});
    nodeStream.on('data',chunk=>{
     bytes+=chunk.length;
     if(hash)hash.update(chunk);
     onChunk(chunk.length,headerLen);
    });
    nodeStream.on('error',reject);
    out.on('error',reject);
    out.on('finish',()=>{signal?.removeEventListener('abort',onAbort);resolve();});
    nodeStream.pipe(out);
   });
  }catch(err){
   await rm(partPath,{force:true}).catch(()=>{});
   throw err;
  }
  if(expectedSha256){
   const actual=hash.digest('hex');
   if(actual!==expectedSha256){
    await rm(partPath,{force:true}).catch(()=>{});
    throw errorOf(502,'tagger_checksum_mismatch','下载文件 SHA-256 校验失败，已清理损坏临时文件，请重试或切换下载源。');
   }
  }
  return bytes;
 }

 return {
  async status(){
   const models=await Promise.all(TAGGER_MODELS.map(inspectModel));
   return {
    models,
    mirrors:Object.values(TAGGER_MIRRORS).map(({id,label})=>({id,label})),
    downloading:Boolean(activeDownload),
    activeModelId:activeDownload?.modelId||null,
    lastError
   };
  },

  async startDownload({modelId,mirror='huggingface'}={}){
   const model=taggerModelSpec(modelId);
   if(!model)throw errorOf(400,'invalid_tagger_model','不支持的反推模型。');
   if(!Object.hasOwn(TAGGER_MIRRORS,mirror))throw errorOf(400,'invalid_tagger_mirror','不支持的下载源。');
   if(activeDownload)throw errorOf(409,'tagger_download_busy',`正在下载 ${activeDownload.modelId}，请等待完成或先取消。`);
   const dir=modelDir(model.id);
   await mkdir(dir,{recursive:true});
   const controller=new AbortController();
   const totalExpected=model.files.tags.size+model.files.model.size;
   lastError='';
   activeDownload={
    modelId:model.id,
    mirror,
    controller,
    currentFile:model.files.tags.name,
    receivedBytes:0,
    totalBytes:totalExpected,
    phase:'downloading'
   };
   const run=(async()=>{
    const tagsPart=path.join(dir,model.files.tags.name+'.part');
    const modelPart=path.join(dir,model.files.model.name+'.part');
    try{
     activeDownload.currentFile=model.files.tags.name;
     await downloadFileToPart(
      taggerRemoteFileUrl(model,model.files.tags,mirror),
      tagsPart,
      model.files.tags.sha256,
      controller.signal,
      delta=>{if(activeDownload)activeDownload.receivedBytes+=delta;}
     );
     activeDownload.currentFile=model.files.model.name;
     await downloadFileToPart(
      taggerRemoteFileUrl(model,model.files.model,mirror),
      modelPart,
      model.files.model.sha256,
      controller.signal,
      delta=>{if(activeDownload)activeDownload.receivedBytes+=delta;}
     );
     if(activeDownload)activeDownload.phase='verifying';
     await rename(tagsPart,path.join(dir,model.files.tags.name));
     await rename(modelPart,path.join(dir,model.files.model.name));
    }catch(err){
     await rm(tagsPart,{force:true}).catch(()=>{});
     await rm(modelPart,{force:true}).catch(()=>{});
     if(!controller.signal.aborted){
      lastError=err?.message||'模型下载失败。';
     }
    }finally{
     activeDownload=null;
    }
   })();
   run.catch(()=>{});
   return this.status();
  },

  async cancelDownload(){
   if(activeDownload){
    activeDownload.controller.abort(Error('用户已取消模型下载。'));
   }
   return this.status();
  },

  async removeModel(modelId){
   const model=taggerModelSpec(modelId);
   if(!model)throw errorOf(400,'invalid_tagger_model','不支持的反推模型。');
   if(activeDownload?.modelId===modelId)throw errorOf(409,'tagger_download_busy','该模型正在下载中，请先取消下载。');
   await rm(modelDir(model.id),{recursive:true,force:true});
   return this.status();
  },

  async openModelFile(modelId,filename){
   const model=taggerModelSpec(modelId);
   if(!model)throw errorOf(404,'tagger_not_found','模型不存在。');
   const allowed=[model.files.model.name,model.files.tags.name];
   if(!allowed.includes(filename))throw errorOf(404,'tagger_file_not_found','请求的文件不在白名单中。');
   const filePath=path.join(modelDir(model.id),filename);
   const size=await fileSize(filePath);
   if(!size)throw errorOf(404,'tagger_not_downloaded','模型文件尚未下载，请先点击下载模型。');
   const contentType=filename.endsWith('.json')?'application/json; charset=utf-8':filename.endsWith('.csv')?'text/csv; charset=utf-8':'application/octet-stream';
   return {filePath,size,contentType};
  }
 };
}

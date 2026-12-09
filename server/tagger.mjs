import crypto from 'node:crypto';
import fs from 'node:fs';
import {mkdir,rename,rm,stat} from 'node:fs/promises';
import path from 'node:path';
import {Readable,Transform} from 'node:stream';
import {setTimeout as delay} from 'node:timers/promises';
import {pipeline} from 'node:stream/promises';
import {TAGGER_MIRRORS,TAGGER_MODELS,taggerModelSpec,taggerRemoteFileUrl} from '../shared/tagger-catalog.mjs';

const MAX_REDIRECTS=5;
const RETRYABLE_CONNECT_ERRORS=new Set(['ECONNRESET','ECONNREFUSED','ETIMEDOUT','EAI_AGAIN','UND_ERR_CONNECT_TIMEOUT','UND_ERR_SOCKET']);
const ALLOWED_DOWNLOAD_HOSTS=new Set(['huggingface.co','hf-mirror.com','cas-bridge.xethub.hf.co','cdn-lfs.huggingface.co','cdn-lfs.hf.co','cdn-lfs-us-1.hf.co','cdn-lfs-eu-1.hf.co']);

async function fetchModelResponse(url,fetchImpl,signal){
 for(let attempt=0;;attempt++){
  signal.throwIfAborted();
  try{
   return await fetchImpl(url,{method:'GET',redirect:'manual',credentials:'omit',signal,headers:{'User-Agent':'Lucifer-FX-Share-Tagger/1.0'}});
  }catch(error){
   signal.throwIfAborted();
   const code=error.cause?.code||error.code;
   if(attempt===2||!RETRYABLE_CONNECT_ERRORS.has(code))
    throw errorOf(502,'tagger_download_connection','模型源连接失败，请切换下载源或稍后重试。');
   await delay(250*(attempt+1),undefined,{signal});
  }
 }
}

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
  const allowedHost=ALLOWED_DOWNLOAD_HOSTS.has(parsed.hostname)||parsed.hostname.endsWith('.cdn.hf.co');
  if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.port||!allowedHost)
   throw errorOf(502,'tagger_download_blocked','模型下载重定向到了不受支持的地址。');
  const response=await fetchModelResponse(current,fetchImpl,signal);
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

export function createTaggerStore({dataDir,fetchImpl=fetch}){
 const modelsRoot=path.join(dataDir,'models');
 let activeDownload=null;
 const removingModels=new Set();
 let lastError='';

 function modelDir(modelId){
  return path.join(modelsRoot,modelId);
 }

 async function inspectModel(model){
  const dir=modelDir(model.id);
  const modelBytes=await fileSize(path.join(dir,model.files.model.name));
  const tagsBytes=await fileSize(path.join(dir,model.files.tags.name));
  const installed=modelBytes===model.files.model.size&&tagsBytes===model.files.tags.size;
  const totalExpected=model.files.model.size+model.files.tags.size;
  const download=activeDownload?.modelId===model.id?activeDownload:null;
  const isDownloading=Boolean(download);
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
    file:download.currentFile,
    receivedBytes:download.receivedBytes,
    totalBytes:download.totalBytes,
    percent:download.totalBytes>0?Math.min(100,Math.round((download.receivedBytes/download.totalBytes)*100)):0,
    phase:download.phase
   }:null
  };
 }

 async function downloadFileToPart(url,partPath,spec,signal,onChunk){
  const response=await fetchWithAllowedRedirects(url,fetchImpl,signal);
  if(!response.body)throw errorOf(502,'tagger_download_error','模型响应体为空。');
  const hash=crypto.createHash('sha256');
  let bytes=0;
  const measure=new Transform({transform(chunk,_encoding,done){
   bytes+=chunk.length;
   if(bytes>spec.size)return done(errorOf(502,'tagger_download_size','下载文件超过预期大小。'));
   hash.update(chunk);onChunk(chunk.length);done(null,chunk);
  }});
  await pipeline(Readable.fromWeb(response.body),measure,fs.createWriteStream(partPath),{signal});
  if(hash.digest('hex')!==spec.sha256||bytes!==spec.size)
   throw errorOf(502,'tagger_checksum_mismatch','下载文件 SHA-256 或大小校验失败，请重试或切换下载源。');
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
   if(removingModels.has(modelId))throw errorOf(409,'tagger_model_busy','正在删除此模型，请稍后重试。');
   if(activeDownload)throw errorOf(409,'tagger_download_busy',`正在下载 ${activeDownload.modelId}，请等待完成或先取消。`);
   const dir=modelDir(model.id);
   const controller=new AbortController();
   const totalExpected=model.files.tags.size+model.files.model.size;
   lastError='';
   const download={
    modelId:model.id,
    mirror,
    controller,
    currentFile:model.files.tags.name,
    receivedBytes:0,
    totalBytes:totalExpected,
    phase:'downloading'
   };
   activeDownload=download;
   const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20*60*1000)]);
   const run=(async()=>{
    const tagsPart=path.join(dir,model.files.tags.name+'.part');
    const modelPart=path.join(dir,model.files.model.name+'.part');
    try{
     await mkdir(dir,{recursive:true});
     signal.throwIfAborted();
     await downloadFileToPart(
      taggerRemoteFileUrl(model,model.files.tags,mirror),
      tagsPart,
      model.files.tags,
      signal,
      delta=>{download.receivedBytes+=delta;}
     );
     download.currentFile=model.files.model.name;
     await downloadFileToPart(
      taggerRemoteFileUrl(model,model.files.model,mirror),
      modelPart,
      model.files.model,
      signal,
      delta=>{download.receivedBytes+=delta;}
     );
     signal.throwIfAborted();
     download.phase='installing';
     await rename(tagsPart,path.join(dir,model.files.tags.name));
     await rename(modelPart,path.join(dir,model.files.model.name));
    }catch(err){
     await rm(tagsPart,{force:true}).catch(()=>{});
     await rm(modelPart,{force:true}).catch(()=>{});
     if(!controller.signal.aborted){
      lastError=err?.message||'模型下载失败。';
     }
    }finally{
     if(activeDownload===download)activeDownload=null;
    }
   })();
   run.catch(()=>{});
   return this.status();
  },

  async cancelDownload(){
   if(activeDownload?.phase==='downloading'){
    activeDownload.controller.abort(Error('用户已取消模型下载。'));
   }
   return this.status();
  },

  async removeModel(modelId){
   const model=taggerModelSpec(modelId);
   if(!model)throw errorOf(400,'invalid_tagger_model','不支持的反推模型。');
   if(activeDownload?.modelId===modelId)throw errorOf(409,'tagger_download_busy','该模型正在下载中，请先取消下载。');
   if(removingModels.has(modelId))throw errorOf(409,'tagger_model_busy','正在删除此模型。');
   removingModels.add(modelId);
   try{await rm(modelDir(model.id),{recursive:true,force:true});}
   finally{removingModels.delete(modelId);}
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

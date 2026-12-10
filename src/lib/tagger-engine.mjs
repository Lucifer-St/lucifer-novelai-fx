import {taggerModelSpec} from '../../shared/tagger-catalog.mjs';
import {parseWdTagsCsv,parseCamieMetadata,preprocessRgbaToTensor,extractTopCandidates} from './tagger-core.mjs';

let ortModulePromise=null;
let loadedModelId=null;
let loadedSession=null;
let loadedProvider='';
let loadedTags=null;
let pendingOperation=Promise.resolve();

function enqueueOperation(operation){
 const result=pendingOperation.then(operation);
 pendingOperation=result.catch(()=>{});
 return result;
}

async function getOrt(){
 if(!ortModulePromise){
  ortModulePromise=import('onnxruntime-web/webgpu').then(mod=>{
   const ort=mod.default||mod;
   ort.env.wasm.numThreads=1;
   ort.env.wasm.proxy=false;
   return ort;
  });
 }
 return ortModulePromise;
}

async function releaseLoadedSession(){
 const session=loadedSession;
 loadedSession=null;
 loadedModelId=null;
 loadedProvider='';
 loadedTags=null;
 if(session){
  try{await session.release();}catch{}
 }
}

export function releaseTaggerSession(){
 return enqueueOperation(releaseLoadedSession);
}

async function ensureModelLoaded(modelId,onProgress){
 const spec=taggerModelSpec(modelId);
 if(!spec)throw Error('未知的反推模型：'+modelId);
 if(loadedModelId===modelId&&loadedSession&&loadedTags){
  return {spec,session:loadedSession,tags:loadedTags,provider:loadedProvider};
 }
 await releaseLoadedSession();
 onProgress?.('正在初始化 ONNX 运行时与标签词表…');
 const ort=await getOrt();
 const tagsUrl=`/api/tagger/files/${encodeURIComponent(spec.id)}/${encodeURIComponent(spec.files.tags.name)}`;
 const modelUrl=`/api/tagger/files/${encodeURIComponent(spec.id)}/${encodeURIComponent(spec.files.model.name)}`;
 const tagsResp=await fetch(tagsUrl);
 if(!tagsResp.ok)throw Error('读取标签词表失败，请确认模型已完整下载。');
 const tags=spec.format==='camie-json'?parseCamieMetadata(await tagsResp.json()):parseWdTagsCsv(await tagsResp.text());
 if(tags.length!==spec.tagCount||tags.some(tag=>!tag.name))throw Error('标签词表与模型版本不匹配，请重新下载。');
 onProgress?.('正在加载模型到显卡/内存（首次需要 1–3 秒）…');
 let session=null,provider='';
 const hasWebGpu=typeof navigator!=='undefined'&&'gpu' in navigator;
 if(hasWebGpu){
  try{
   session=await ort.InferenceSession.create(modelUrl,{executionProviders:['webgpu'],graphOptimizationLevel:'all'});
   provider='webgpu';
  }catch{
   session=null;
  }
 }
 if(!session){
  session=await ort.InferenceSession.create(modelUrl,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
  provider='wasm';
 }
 loadedModelId=modelId;
 loadedSession=session;
 loadedProvider=provider;
 loadedTags=tags;
 return {spec,session,tags,provider};
}

async function decodeImageToRgba(source,size,padColor){
 let blob=source;
 if(typeof source==='string'){
  const resp=await fetch(source);
  if(!resp.ok)throw Error('无法读取待反推图片。');
  blob=await resp.blob();
 }
 const bitmap=await createImageBitmap(blob);
 try{
  const canvas=document.createElement('canvas');
  canvas.width=size;
  canvas.height=size;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.fillStyle=`rgb(${padColor[0]}, ${padColor[1]}, ${padColor[2]})`;
  ctx.fillRect(0,0,size,size);
  const scale=Math.min(size/bitmap.width,size/bitmap.height);
  const drawW=Math.max(1,Math.round(bitmap.width*scale));
  const drawH=Math.max(1,Math.round(bitmap.height*scale));
  const dx=Math.floor((size-drawW)/2);
  const dy=Math.floor((size-drawH)/2);
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(bitmap,dx,dy,drawW,drawH);
  return ctx.getImageData(0,0,size,size).data;
 }finally{
  bitmap.close?.();
 }
}

export function runLocalImageTagger(source,modelId,options){
 return enqueueOperation(()=>infer(source,modelId,options));
}

async function infer(source,modelId,{onProgress}={}){
 const started=performance.now();
 const {spec,session,tags,provider}=await ensureModelLoaded(modelId,onProgress);
 const ort=await getOrt();
 onProgress?.('正在预处理图像并反推标签…');
 const rgba=await decodeImageToRgba(source,spec.imageSize,spec.padColor);
 const {data,dims}=preprocessRgbaToTensor(rgba,spec.imageSize,spec);
 const inputTensor=new ort.Tensor('float32',data,dims);
 const inputName=session.inputNames[0];
 const inferStart=performance.now();
 let outputs;
 try{
  outputs=await session.run({[inputName]:inputTensor});
  const inferMs=Math.round(performance.now()-inferStart);
  const totalMs=Math.round(performance.now()-started);
  const outputNames=session.outputNames;
  const mainName=spec.format==='camie-json'&&outputNames.length>=2?outputNames[1]:outputNames[0];
  const rawScores=outputs[mainName].data;
  if(rawScores.length!==tags.length)throw Error('模型输出与标签词表长度不一致。');
  const candidates=extractTopCandidates(rawScores,tags,{applySigmoid:spec.applySigmoid,minScore:0.05,maxCandidates:400});
  return {modelId:spec.id,modelName:spec.name,provider,inferMs,totalMs,candidates};
 }finally{
  inputTensor.dispose?.();
  for(const tensor of Object.values(outputs||{}))tensor?.dispose?.();
 }
}

export function loadedTaggerInfo(){
 return loadedModelId?{modelId:loadedModelId,provider:loadedProvider}:null;
}

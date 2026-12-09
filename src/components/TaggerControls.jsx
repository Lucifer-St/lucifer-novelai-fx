import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Download,Sparkles,Trash2,X,Cpu} from 'lucide-react';
import {runLocalImageTagger,releaseTaggerSession,loadedTaggerInfo} from '../lib/tagger-engine.mjs';
import '../tagger.css';

const MODEL_PREF_KEY='lucifer-tagger-model-v1';
const MIRROR_PREF_KEY='lucifer-tagger-mirror-v1';

function formatMb(bytes){
 return `${(Number(bytes||0)/(1024*1024)).toFixed(0)} MB`;
}

function readPref(key,fallback){
 try{return localStorage.getItem(key)||fallback;}catch{return fallback;}
}

export default function TaggerControls({
 imageSource,
 result,
 mode,
 onModeChange,
 generalThreshold,
 characterThreshold,
 onGeneralThresholdChange,
 onCharacterThresholdChange,
 onResult,
 addedCount=0,
 defaultOpen=false,
 showSourceModes=true
}){
 const [open,setOpen]=useState(defaultOpen);
 const [status,setStatus]=useState(null);
 const [selectedModel,setSelectedModel]=useState(()=>readPref(MODEL_PREF_KEY,'wd-swinv2-tagger-v3'));
 const [mirror,setMirror]=useState(()=>readPref(MIRROR_PREF_KEY,'hf-mirror'));
 const [busy,setBusy]=useState(false);
 const [phaseText,setPhaseText]=useState('');
 const [error,setError]=useState('');
 const activeRequest=useRef(null);
 useLayoutEffect(()=>()=>{activeRequest.current=null;},[imageSource]);
 const [loaded,setLoaded]=useState(()=>loadedTaggerInfo());

 async function fetchStatus(){
  try{
   const resp=await fetch('/api/tagger/models');
   const data=await resp.json();
   if(!resp.ok)throw Error(data?.error?.message||'无法读取模型状态。');
   setStatus(data);
  }catch{setError('无法读取本地反推模型状态。');}
 }

 useEffect(()=>{if(open)fetchStatus();},[open]);
 useEffect(()=>{
  if(!open||!status?.downloading)return;
  const timer=setInterval(fetchStatus,600);
  return()=>clearInterval(timer);
 },[open,status?.downloading]);

 useEffect(()=>{try{localStorage.setItem(MODEL_PREF_KEY,selectedModel);}catch{}},[selectedModel]);
 useEffect(()=>{try{localStorage.setItem(MIRROR_PREF_KEY,mirror);}catch{}},[mirror]);

 const models=status?.models||[];
 const currentModel=models.find(m=>m.id===selectedModel)||models[0]||null;

 async function startDownload(){
  if(!currentModel)return;
  setError('');
  try{
   const resp=await fetch('/api/tagger/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({modelId:currentModel.id,mirror})});
   const data=await resp.json();
   if(!resp.ok)throw Error(data?.error?.message||'启动下载失败。');
   setStatus(data);
  }catch(e){
   setError(e.message);
  }
 }

 async function cancelDownload(){
  setError('');
  try{
   const resp=await fetch('/api/tagger/cancel',{method:'POST'});
   const data=await resp.json();
   if(resp.ok)setStatus(data);
  }catch(e){
   setError(e.message);
  }
 }

 async function deleteModel(){
  if(!currentModel)return;
  setError('');
  try{
   if(loadedTaggerInfo()?.modelId===currentModel.id){
    await releaseTaggerSession();
    setLoaded(null);
   }
   const resp=await fetch('/api/tagger/models/'+encodeURIComponent(currentModel.id),{method:'DELETE'});
   const data=await resp.json();
   if(!resp.ok)throw Error(data?.error?.message||'删除模型失败。');
   setStatus(data);
  }catch(e){
   setError(e.message);
  }
 }

 async function handleInfer(){
  if(!currentModel?.installed||!imageSource||busy)return;
  const request={};activeRequest.current=request;
  setBusy(true);setError('');setPhaseText('准备反推…');
  try{
   const out=await runLocalImageTagger(imageSource,currentModel.id,{onProgress:message=>{if(activeRequest.current===request)setPhaseText(message);}});
   if(activeRequest.current!==request)return;
   setLoaded(loadedTaggerInfo());
   onResult?.(out,currentModel);
  }catch(e){
   if(activeRequest.current===request)setError(e?.message||'本地反推失败，请确认模型已下载完成。');
  }finally{
   activeRequest.current=null;
   setBusy(false);setPhaseText('');
  }
 }

 async function handleRelease(){
  await releaseTaggerSession();
  setLoaded(null);
 }

 if(!open){
  return <div className="tagger-collapsed-row">
   <button type="button" className="tagger-open-btn" onClick={()=>setOpen(true)}>
    <Sparkles size={14}/>{result?'本地反推（已生成结果）':'本地反推标签'}
   </button>
  </div>;
 }

 return <section className="tagger-box" aria-label="本地 ONNX 标签反推">
  <header className="tagger-box-header">
   <strong><Sparkles size={13}/>本地 ONNX 反推</strong>
   <div className="tagger-header-actions">
    {loaded&&<button type="button" title="释放浏览器中缓存的 ONNX 模型显存/内存" disabled={busy} onClick={handleRelease}>释放内存</button>}
    {!defaultOpen&&<button type="button" aria-label="收起反推面板" onClick={()=>setOpen(false)}><X size={14}/></button>}
   </div>
  </header>
  <p className="tagger-hint">纯浏览器本地推理（优先 WebGPU 显卡加速，自动回退 CPU），模型按需下载至 userdata/models，不上传图片。</p>
  <div className="tagger-model-row">
   <select aria-label="选择反推模型" value={selectedModel} disabled={busy||status?.downloading} onChange={e=>{setSelectedModel(e.target.value);setError('');}}>
    {models.length?models.map(m=><option key={m.id} value={m.id}>{m.name}（{m.badge} · {formatMb(m.totalExpectedBytes)}）{m.installed?' [已就绪]':' [未下载]'}</option>):<option value={selectedModel}>正在读取模型状态…</option>}
   </select>
   {currentModel?.installed?(
    <>
     <button type="button" className="primary" disabled={busy||!imageSource} onClick={handleInfer}><Sparkles size={13}/>{busy?'反推中…':'开始反推'}</button>
     <button type="button" title="删除已下载模型释放磁盘空间" disabled={busy} onClick={deleteModel}><Trash2 size={13}/></button>
    </>
   ):(
    <>
     <select aria-label="模型下载源" value={mirror} disabled={status?.downloading} onChange={e=>setMirror(e.target.value)}>
      {(status?.mirrors||[{id:'hf-mirror',label:'国内镜像 (hf-mirror)'},{id:'huggingface',label:'HuggingFace 官方'}]).map(m=><option key={m.id} value={m.id}>{m.label}</option>)}
     </select>
     {status?.downloading?(
      <button type="button" onClick={cancelDownload}>取消下载</button>
     ):(
      <button type="button" className="primary" disabled={!currentModel} onClick={startDownload}><Download size={13}/>下载模型</button>
     )}
    </>
   )}
  </div>
  {currentModel&&<small className="tagger-model-desc">{currentModel.description}</small>}
  {currentModel?.downloading&&currentModel.progress&&<div className="tagger-progress" role="status">
   <div className="tagger-progress-bar"><span style={{width:`${currentModel.progress.percent}%`}}/></div>
   <small>正在下载 {currentModel.progress.file} · {formatMb(currentModel.progress.receivedBytes)} / {formatMb(currentModel.progress.totalBytes)} ({currentModel.progress.percent}%)</small>
  </div>}
  {phaseText&&<p className="tagger-status" role="status">{phaseText}</p>}
  {(error||status?.lastError)&&<p className="tagger-error" role="alert">{error||status.lastError}</p>}
  {result&&<div className="tagger-result-bar">
   <div className="tagger-meta-row">
    <span className="tagger-badge"><Cpu size={12}/>{result.provider==='webgpu'?'WebGPU 显卡加速':'CPU (WASM)'} · 推理 {(result.inferMs/1000).toFixed(2)}s</span>
    {showSourceModes&&mode==='merged'&&addedCount>0&&<span className="tagger-added-badge">反推补充 +{addedCount} 词</span>}
   </div>
   {showSourceModes&&<div className="tagger-mode-tabs" role="group" aria-label="标签来源切换">
    <button type="button" aria-pressed={mode==='original'} onClick={()=>onModeChange?.('original')}>原站标签</button>
    <button type="button" aria-pressed={mode==='merged'} onClick={()=>onModeChange?.('merged')}>合并补充</button>
    <button type="button" aria-pressed={mode==='tagger'} onClick={()=>onModeChange?.('tagger')}>仅反推</button>
   </div>}
   {(!showSourceModes||mode!=='original')&&<div className="tagger-sliders">
    <label><span>通用阈值 <b>{generalThreshold.toFixed(2)}</b></span><input type="range" min="0.15" max="0.80" step="0.05" value={generalThreshold} onChange={e=>onGeneralThresholdChange?.(Number(e.target.value))}/></label>
    <label><span>角色阈值 <b>{characterThreshold.toFixed(2)}</b></span><input type="range" min="0.30" max="0.95" step="0.05" value={characterThreshold} onChange={e=>onCharacterThresholdChange?.(Number(e.target.value))}/></label>
   </div>}
  </div>}
 </section>;
}

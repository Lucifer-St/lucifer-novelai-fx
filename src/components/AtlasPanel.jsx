import {privacyState,coverScreen} from '../lib/privacy';
import {useEffect,useRef,useState} from 'react';
import {api} from '../lib/api.mjs';
import AtlasIcon from './AtlasIcon';
import {Copy,Dices,Download,ExternalLink,Eye,ImagePlus,Maximize2,Plus,RefreshCw,X} from 'lucide-react';
import {ATLAS_URL} from '../lib/atlas-embed.mjs';
import './atlas-panel.css';
export {ATLAS_URL};


async function blobToPng(blob){
 const bitmap=await createImageBitmap(blob);
 const canvas=document.createElement('canvas');
 canvas.width=bitmap.width;
 canvas.height=bitmap.height;
 canvas.getContext('2d').drawImage(bitmap,0,0);
 return new Promise((resolve,reject)=>canvas.toBlob(out=>out?resolve(out):reject(Error('转码失败')),'image/png'));
}

function AtlasImageViewer({view,onClose,onImport,onCollect,onUseReference}){
 const stageRef=useRef(null),imgRef=useRef(null),fitScale=useRef(1),dragRef=useRef(null);
 const [zoom,setZoom]=useState({s:1,x:0,y:0});
 const [dim,setDim]=useState('');
 const [msg,setMsg]=useState('');
 const [refBusy,setRefBusy]=useState(false);

 const resetZoom=()=>{
  const stage=stageRef.current,img=imgRef.current;
  if(!stage||!img||!img.naturalWidth)return;
  const scale=Math.min(stage.clientWidth/img.naturalWidth,stage.clientHeight/img.naturalHeight,1);
  fitScale.current=scale;
  setZoom({s:scale,x:0,y:0});
 };

 useEffect(()=>{
  const stage=stageRef.current;
  if(!stage)return;
  const onWheel=event=>{
   event.preventDefault();
   const rect=stage.getBoundingClientRect();
   const cx=event.clientX-rect.left-rect.width/2,cy=event.clientY-rect.top-rect.height/2;
   setZoom(prev=>{
    const nextScale=Math.min(Math.max(prev.s*(event.deltaY<0?1.18:1/1.18),fitScale.current*0.5),10);
    const ratio=nextScale/prev.s;
    return {s:nextScale,x:cx-(cx-prev.x)*ratio,y:cy-(cy-prev.y)*ratio};
   });
  };
  stage.addEventListener('wheel',onWheel,{passive:false});
  window.addEventListener('resize',resetZoom);
  return()=>{stage.removeEventListener('wheel',onWheel);window.removeEventListener('resize',resetZoom);};
 },[]);

 useEffect(()=>{
  const onKeyDown=event=>{
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation?.();onClose();}
   else if(event.key==='0')resetZoom();
   else if(event.key==='1')setZoom({s:1,x:0,y:0});
  };
  window.addEventListener('keydown',onKeyDown,true);
  return()=>window.removeEventListener('keydown',onKeyDown,true);
 },[onClose]);

 useEffect(()=>{if(!msg)return;const timer=setTimeout(()=>setMsg(''),2600);return()=>clearTimeout(timer);},[msg]);

 const onPointerDown=event=>{
  if(event.button!==0||!view.src)return;
  event.currentTarget.setPointerCapture(event.pointerId);
  dragRef.current={x:event.clientX,y:event.clientY,ox:zoom.x,oy:zoom.y};
 };
 const onPointerMove=event=>{
  const drag=dragRef.current;
  if(drag)setZoom(prev=>({...prev,x:drag.ox+event.clientX-drag.x,y:drag.oy+event.clientY-drag.y}));
 };
 const onPointerUp=()=>{dragRef.current=null;};
 const onDoubleClick=()=>{
  const fit=fitScale.current;
  setZoom(prev=>Math.abs(prev.s-fit)<0.001?{s:1,x:0,y:0}:{s:fit,x:0,y:0});
 };

 async function copyImage(){
  try{
   const file=view.file;
   const png=file.type==='image/png'?file:await blobToPng(file);
   await navigator.clipboard.write([new ClipboardItem({'image/png':png})]);
   setMsg('已复制图片到剪贴板');
  }catch(error){setMsg(`复制图片失败：${error.message}`);}
 }

 async function addAsReference(){
  if(!view.file||!onUseReference)return;
  setRefBusy(true);
  try{await onUseReference(view.file);setMsg('已设为精准参考');}
  catch(error){setMsg(`设为参考失败：${error.message}`);}
  finally{setRefBusy(false);}
 }

 const info=view.busy?'正在读取原图…':view.error?view.error:[view.label,dim,`${Math.round(zoom.s*100)}%`].filter(Boolean).join(' · ');
 const downloadName=view.src?`法典图鉴-${(view.title||'原图').replace(/[\\/:*?"<>|]/g,'_').slice(0,60)}.${view.ext}`:undefined;

 return (
  <div className="atlas-viewer" role="dialog" aria-label="查看原图">
   <div className="atlas-viewer-bar">
    <span className="grow" title={info}>{info}</span>
    {msg&&<span className="atlas-viewer-msg" role="status">{msg}</span>}
    <button type="button" onClick={resetZoom} disabled={!view.src} title="适应窗口（快捷键 0；双击切换 100%）"><Maximize2 size={14}/>适应</button>
    <button type="button" onClick={()=>setZoom({s:1,x:0,y:0})} disabled={!view.src} title="原始尺寸（快捷键 1）">1:1</button>
    <button type="button" onClick={copyImage} disabled={!view.src}><Copy size={14}/>复制图片</button>
    <a className="button" href={view.src||undefined} download={downloadName} aria-disabled={!view.src}><Download size={14}/>下载</a>
    <button type="button" onClick={onCollect}><Plus size={14}/>收藏为卡片</button>
    <button type="button" onClick={addAsReference} disabled={!view.src||refBusy||!onUseReference} title="把这张图加入工作台「精准参考」（保留当前提示词和尺寸）"><ImagePlus size={14}/>{refBusy?'加入中…':'设为参考图'}</button>
    <button type="button" className="primary" onClick={onImport} disabled={!view.src||!view.original} title={view.original?'把这张原图送进工作台（读取生成参数）':'这张是缩略图，没有原图可导入'}><ImagePlus size={14}/>导入工作台</button>
    <button type="button" aria-label="关闭原图" title="关闭（Esc）" onClick={onClose}><X size={18}/></button>
   </div>
   <div ref={stageRef} className={`atlas-viewer-stage${dragRef.current?' dragging':''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onDoubleClick}>
    {view.src&&<img ref={imgRef} src={view.src} alt={view.title||'原图'} draggable={false} onLoad={event=>{setDim(`${event.currentTarget.naturalWidth}×${event.currentTarget.naturalHeight}`);resetZoom();}} style={{transform:`translate(-50%,-50%) translate(${zoom.x}px,${zoom.y}px) scale(${zoom.s})`}}/>}
   </div>
  </div>
 );
}

export default function AtlasPanel({active,onCollect,onImport,onUseReference,onDraw}){
 const [revision,setRevision]=useState(0),[error,setError]=useState(''),[busy,setBusy]=useState(false),[refBusy,setRefBusy]=useState(false),[ready,setReady]=useState(false);
 const [imageOpen,setImageOpen]=useState(false);
 const [drawing,setDrawing]=useState(false),drawRequest=useRef(0);
 const frame=useRef(null),pending=useRef(null),controller=useRef(null),activeRef=useRef(active);activeRef.current=active;
 const saves=useRef(Promise.resolve()),snapshot=useRef(null),[storageError,setStorageError]=useState(''),[refreshing,setRefreshing]=useState(false);
 const [networkError,setNetworkError]=useState(''),resources=useRef(new Set());
 const [viewer,setViewer]=useState(null),viewerAbort=useRef(null),entryRequests=useRef(new Map());
 const [note,setNote]=useState(''),openViewerRef=useRef(null),readyRef=useRef(ready);readyRef.current=ready;

 useEffect(()=>{if(!note)return;const timer=setTimeout(()=>setNote(''),3000);return()=>clearTimeout(timer);},[note]);

 function closeViewer(){
  viewerAbort.current?.abort();
  viewerAbort.current=null;
  setViewer(prev=>{if(prev?.src)URL.revokeObjectURL(prev.src);return null;});
 }

 async function openViewer(url,meta={}){
  viewerAbort.current?.abort();
  const ac=new AbortController();
  viewerAbort.current=ac;
  setViewer(prev=>{if(prev?.src)URL.revokeObjectURL(prev.src);return {busy:true,...meta};});
  try{
   const response=await fetch(`/api/atlas/image?${new URLSearchParams({url})}`,{signal:ac.signal});
   if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error?.message||`原图读取失败（HTTP ${response.status}）。`);}
   const blob=await response.blob();
   if(ac.signal.aborted)return;
   const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
   setViewer({...meta,src:URL.createObjectURL(blob),ext,file:new File([blob],`法典图鉴-原图.${ext}`,{type:blob.type})});
  }catch(err){if(!ac.signal.aborted)setViewer({...meta,error:err.message});}
 }
 openViewerRef.current=openViewer;

 function requestEntry({imageOnly=false,includeOriginal=false}={}){
  return new Promise((resolve,reject)=>{
   const cw=frame.current?.contentWindow;
   if(!cw||!readyRef.current)return reject(Error('图鉴页面尚未连接完成，请稍等或点刷新。'));
   const id=crypto.randomUUID();
   const timer=setTimeout(()=>{entryRequests.current.delete(id);reject(Error('图鉴没有响应，可点刷新后重试。'));},8000);
   entryRequests.current.set(id,{resolve,reject,timer});
   cw.postMessage({type:'lucifer-atlas-entry-request',id,imageOnly,includeOriginal},'*');
  });
 }

 async function viewCurrent(){
  setError('');
  try{
   const entry=await requestEntry({imageOnly:true,includeOriginal:true});
   const src=entry.original||entry.thumb;
   if(!src)throw Error('这条词条没有配图。');
   void openViewer(src,{title:entry.title,label:`${entry.title||'例图'}${entry.original?'':'（缩略图，原站未提供原图）'}`,original:Boolean(entry.original),entry});
  }catch(err){setError(err.message);}
 }

 function collectEntry(entry){
  const neg=entry?.negative?.trim();
  onCollect({
   kind:'favorite',
   title:entry?.title?`法典 · ${entry.title}`.slice(0,80):'',
   category:'画风',
   text:entry?.positive||'',
   notes:entry?`${neg?`负面：\n${neg}\n\n`:''}来自法典图鉴：${entry.title||''}。`:'',
   sourceUrl:ATLAS_URL,cover:'',payload:null,
  });
 }

 async function collectCurrent(){
  setError('');
  let entry=null;
  try{entry=await requestEntry();}
  catch(err){setNote(`${err.message} 已打开空白卡片。`);}
  collectEntry(entry);
 }

 // A late lightbox reply must not open a new workspace after closing or refreshing the atlas.
 useEffect(()=>{
  setDrawing(false);
  return()=>{drawRequest.current++;};
 },[active,imageOpen,revision]);

 async function drawCurrent(){
  if(!active||!onDraw||drawing)return;
  const token=++drawRequest.current;
  setDrawing(true);setError('');
  try{
   const entry=await requestEntry({imageOnly:true});
   if(token!==drawRequest.current||!activeRef.current)return;
   // The atlas combines tags and positive character prompts into "positive".
   const text=typeof entry.positive==='string'?entry.positive.trim():'';
   if(!text)throw Error('当前词条没有可拆解的正向提示词。');
   onDraw(text);
  }catch(err){if(token===drawRequest.current)setError(err.message);}
  finally{if(token===drawRequest.current)setDrawing(false);}
 }

 async function useCurrentAsReference(){
  if(!onUseReference)return;
  setError('');
  setRefBusy(true);
  try{
   const entry=await requestEntry({imageOnly:true,includeOriginal:true});
   const src=entry.original||entry.thumb;
   if(!src)throw Error('这条词条没有配图。');
   const response=await fetch(`/api/atlas/image?${new URLSearchParams({url:src})}`);
   if(!response.ok){const body=await response.json().catch(()=>null);throw Error(body?.error?.message||`图片读取失败（HTTP ${response.status}）。`);}
   const blob=await response.blob();
   const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
   const name=`法典-${(entry.title||'参考图').replace(/[\\/:*?"<>|]/g,'_').slice(0,40)}.${ext}`;
   await onUseReference(new File([blob],name,{type:blob.type}));
   setNote(`已设为精准参考：${entry.title||'当前图'}`);
  }catch(err){setError(err.message);}
  finally{setRefBusy(false);}
 }

 function persist(operation){
  const next=saves.current.catch(()=>{}).then(()=>api('/api/atlas/storage',{method:'POST',body:operation,keepalive:new TextEncoder().encode(JSON.stringify(operation)).length<60000}));
  saves.current=next;next.catch(e=>setStorageError('图鉴设置未能保存：'+e.message+' 当前页面已保留，可点击刷新重试保存。'));return next;
 }

 async function refresh(){
  if(!ready){setRevision(v=>v+1);return;}
  setRefreshing(true);setStorageError('');
  try{const operation=await new Promise((resolve,reject)=>{const id=crypto.randomUUID(),timer=setTimeout(()=>{snapshot.current=null;reject(Error('未能读取当前图鉴设置，请保留页面后重试。'));},6000);snapshot.current={id,timer,resolve,reject};frame.current?.contentWindow.postMessage({type:'lucifer-atlas-storage-snapshot-request',id},'*');});await persist(operation);cancel();setRevision(v=>v+1);}
  catch(e){setStorageError('刷新已暂停：'+e.message);}
  finally{setRefreshing(false);}
 }

 useEffect(()=>{setImageOpen(false);setReady(false);setError('');},[revision]);
 useEffect(()=>{setNetworkError('');return()=>{for(const request of resources.current)request.abort();resources.current.clear();};},[revision]);
 useEffect(()=>{if(ready)return;const timer=setTimeout(()=>setNetworkError('图鉴页面尚未连接完成。可点击右侧刷新重试，或在原站查看；这不代表生图服务离线。'),35000);return()=>clearTimeout(timer);},[ready,revision]);
 function cancel(){if(pending.current){clearTimeout(pending.current.timer);pending.current=null;}controller.current?.abort();controller.current=null;setBusy(false);}
 useEffect(()=>{if(!active){cancel();closeViewer();}},[active]);

 useEffect(()=>{async function receive(event){
  if(event.source!==frame.current?.contentWindow||event.origin!=='null')return;
  if(event.data?.type==='lucifer-atlas-cover'&&event.data.code==='Key'+privacyState().prefs.shortcut){coverScreen();return;}
  if(event.data?.type==='lucifer-atlas-image-state'){setImageOpen(event.data.open===true);return;}
  if(event.data?.type==='lucifer-atlas-view-original'&&typeof event.data.url==='string'){openViewerRef.current?.(event.data.url,{title:'',label:'原图',original:true});return;}
  if(event.data?.type==='lucifer-atlas-entry-result'){const task=entryRequests.current.get(event.data.id);if(task){entryRequests.current.delete(event.data.id);clearTimeout(task.timer);event.data.error?task.reject(Error(event.data.error)):task.resolve(event.data);}return;}
  if(event.data?.type==='lucifer-atlas-storage-change'){persist(event.data.operation).then(result=>{if(result?.stale)setRevision(v=>v+1);}).catch(()=>{});return;}
  if(event.data?.type==='lucifer-atlas-storage-snapshot'&&snapshot.current?.id===event.data.id){const task=snapshot.current;clearTimeout(task.timer);snapshot.current=null;task.resolve({action:'replace',items:event.data.items,favoritesRevision:event.data.favoritesRevision});return;}
  if(event.data?.type==='lucifer-atlas-resource-request'){
   const target=event.source,id=event.data.id,request=new AbortController();resources.current.add(request);try{const r=await fetch('/api/atlas/resource?'+new URLSearchParams({url:event.data.url}),{signal:request.signal});if(!r.ok){const body=await r.json().catch(()=>null);throw Error(body?.error?.message||'图鉴数据暂时无法读取，请刷新重试。');}const bytes=await r.arrayBuffer();if(!request.signal.aborted&&frame.current?.contentWindow===target)target.postMessage({type:'lucifer-atlas-resource-result',id,bytes},'*',[bytes]);}catch(e){if(!request.signal.aborted){const message=e instanceof TypeError?'无法连接应用本机服务，请确认应用仍在运行。':e.message;setNetworkError(message);target.postMessage({type:'lucifer-atlas-resource-result',id,error:message},'*');}}finally{resources.current.delete(request);}return;
  }
  if(event.data?.type==='lucifer-atlas-ready'){setReady(true);setNetworkError(message=>message.startsWith('图鉴页面尚未连接完成')?'':message);return;}
  if(event.data?.type!=='lucifer-atlas-import-result'||!pending.current||event.data.id!==pending.current.id||!activeRef.current)return;
  clearTimeout(pending.current.timer);pending.current=null;
  if(event.data.error){setError(event.data.error);setBusy(false);return;}
  const ac=new AbortController();controller.current=ac;
  try{const response=await fetch('/api/atlas/original?'+new URLSearchParams({url:event.data.url}),{signal:ac.signal});if(!response.ok){const data=await response.json();throw Error(data.error?.message||'原图读取失败。');}const blob=await response.blob();ac.signal.throwIfAborted();const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';await onImport(new File([blob],'法典图鉴-原图.'+ext,{type:blob.type}));}catch(e){if(!ac.signal.aborted)setError(e.message);}finally{if(controller.current===ac){controller.current=null;setBusy(false);}}
 };window.addEventListener('message',receive);return()=>window.removeEventListener('message',receive);},[onImport]);

 useEffect(()=>()=>{if(pending.current)clearTimeout(pending.current.timer);controller.current?.abort();viewerAbort.current?.abort();},[]);

 function requestImport(){setError('');setBusy(true);const id=crypto.randomUUID();pending.current={id,timer:setTimeout(()=>{pending.current=null;setBusy(false);setError('图鉴尚未准备好，或原站结构已变化。可刷新后重试，也可从原站下载原图再导入。');},12000)};frame.current?.contentWindow.postMessage({type:'lucifer-atlas-import-request',id},'*');}

 return (
  <div className="atlas-workspace atlas-mod">
   <div className="atlas-toolbar">
    <div className="atlas-title" title="点开例图或点过卡片后，可直接查看原图、导入参数、设为参考图或收藏为卡片；设置自动保存在本机。">
     <h3><AtlasIcon size={18}/>法典图鉴</h3>
     {note&&<span className="atlas-note" role="status">{note}</span>}
    </div>
    {ready&&imageOpen&&<>
    {onDraw&&<button type="button" disabled={!active||drawing||refreshing} onClick={drawCurrent} title="在画风抽卡中查看当前词条和角色正向词里的画师、权重和例图"><Dices size={14}/>拆解画风</button>}
    <button type="button" disabled={!ready||!active} onClick={viewCurrent} title="在应用内全屏查看原图（滚轮缩放、拖动平移）"><Eye size={14}/>查看原图</button>
    <button type="button" className="primary" disabled={!ready||busy||!active} onClick={requestImport}><ImagePlus size={14}/>{busy?'正在读取原图…':'导入当前原图'}</button>
    <button type="button" disabled={!ready||refBusy||!active||!onUseReference} onClick={useCurrentAsReference} title="把当前例图加入工作台「精准参考」（保留当前提示词与尺寸，不关闭图鉴）"><ImagePlus size={14}/>{refBusy?'加入参考中…':'设为参考图'}</button>
    </>}
    <button type="button" disabled={!ready} onClick={collectCurrent} title="把当前词条的正向/负面提示词存成工作台卡片"><Plus size={14}/>收藏为卡片</button>
    <a className="button" href={ATLAS_URL} target="_blank" rel="noreferrer" title="在浏览器打开原站"><ExternalLink size={14}/>原站</a>
    <button type="button" aria-label="刷新法典图鉴" title="重新加载图鉴" disabled={refreshing} onClick={refresh}><RefreshCw size={16}/></button>
   </div>
   {networkError&&<p className="atlas-error" role="alert">{networkError}</p>}
   {storageError&&<p className="atlas-error" role="alert">{storageError}</p>}
   {error&&<p className="atlas-error" role="alert" onClick={()=>setError('')} title="点击关闭">{error}</p>}
   <iframe ref={frame} title="法典图鉴原站" src={`/api/atlas/frame?c=artist_nai5_personal&v=${revision}`} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-downloads" allow="clipboard-write" referrerPolicy="no-referrer"/>
   {viewer&&<AtlasImageViewer view={viewer} onClose={closeViewer} onImport={()=>{if(viewer.file)onImport(viewer.file);}} onCollect={()=>collectEntry(viewer.entry||null)} onUseReference={onUseReference}/>}
  </div>
 );
}

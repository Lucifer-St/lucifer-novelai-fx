import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUpRight,BookMarked,ClipboardPaste,FileImage,Layers,Link2,Palette,Upload,X} from 'lucide-react';
import {IMAGE_ACCEPT,makeThumbnail,readImageFile} from '../lib/image.mjs';
import {readImageMetadata} from '../lib/metadata.mjs';
import {recipeText} from '../lib/style-draw.mjs';
import {clipboardRecipe,fetchStyleImage,imageFingerprint,readStyleClipboard,rememberStyleImage,styleImageLink} from '../lib/style-clipboard.mjs';
import './style-clipboard.css';

const shown=element=>element?.isConnected&&!element.closest('[hidden]')&&document.visibilityState==='visible';
const errorText=error=>error?.name==='NotAllowedError'||error?.name==='SecurityError'
 ?'未获剪贴板读取权限。可按 Ctrl+V 手动粘贴，或在浏览器的网站权限里允许读取。'
 :error?.message||'图片暂时无法读取。';

export default function StyleClipboard({onImport,onPool,onSave,extractArtists,renderArtists}){
 const root=useRef(null),picker=useRef(null),operation=useRef(null),lastRead=useRef(''),revision=useRef(0);
 const [watching,setWatching]=useState(false),[loading,setLoading]=useState(false),[working,setWorking]=useState(false);
 const [address,setAddress]=useState(''),[error,setError]=useState(''),[history,setHistory]=useState([]);
 const current=history[0];
 const artists=useMemo(()=>current?extractArtists([current.positive,...current.characters].join(', ')):[],[current,extractArtists]);
 const styleText=recipeText(artists);

 const cancel=useCallback(()=>{
  revision.current++;
  operation.current?.controller.abort();
  operation.current=null;
  setLoading(false);
 },[]);
 useEffect(()=>()=>{revision.current++;operation.current?.controller.abort();},[]);

 // Cancel a previous download immediately. Local image decoding cannot be aborted, so verify
 // the same signal again before committing any result, including an error or loading state.
 const load=useCallback(async (input,automatic=false)=>{
  if(automatic&&operation.current&&!operation.current.automatic)return;
  cancel();
  const controller=new AbortController(),{signal}=controller;
  operation.current={controller,automatic};
  setLoading(true);
  setError('');
  try{
   const source=input||await readStyleClipboard(navigator.clipboard);
   if(signal.aborted)return;
   if(!source)throw Error('剪贴板里没有图片或带图片后缀的 HTTPS 直链。无后缀的地址请粘贴到直链框。');
   if(source.key)lastRead.current=source.key;
   const file=source.file||await fetchStyleImage(source.url,signal);
   if(signal.aborted)return;
   const id=source.file&&source.key?source.key:await imageFingerprint(file);
   if(signal.aborted)return;
   const picture=await readImageFile(file);
   if(signal.aborted)return;
   const [thumbnail,metadata]=await Promise.all([makeThumbnail(picture.dataURL,512),readImageMetadata(file)]);
   if(signal.aborted)return;
   const preview={file,id,thumbnail,width:picture.width,height:picture.height,...clipboardRecipe(metadata)};
   setHistory(previous=>rememberStyleImage(previous,preview));
  }catch(reason){
   if(!signal.aborted)setError(errorText(reason));
  }finally{
   if(!signal.aborted){operation.current=null;setLoading(false);}
  }
 },[cancel]);

 useEffect(()=>{
  if(!watching)return;
  let active=true,reading=false;
  const foreground=()=>active&&shown(root.current)&&document.hasFocus();
  async function check(){
   if(!foreground()||reading||operation.current&&!operation.current.automatic)return;
   const before=revision.current;
   reading=true;
   try{
    const source=await readStyleClipboard(navigator.clipboard);
    if(!foreground()||revision.current!==before||!source||source.key===lastRead.current)return;
    void load(source,true);
   }catch(reason){
    if(!foreground()||revision.current!==before)return;
    setWatching(false);
    setError(errorText(reason));
   }finally{reading=false;}
  }
  void check();
  const timer=setInterval(check,2000);
  window.addEventListener('focus',check);
  document.addEventListener('visibilitychange',check);
  const observer=new MutationObserver(check);
  for(let node=root.current;node;node=node.parentElement)observer.observe(node,{attributes:true,attributeFilter:['hidden']});
  return ()=>{
   active=false;
   clearInterval(timer);
   window.removeEventListener('focus',check);
   document.removeEventListener('visibilitychange',check);
   observer.disconnect();
   if(operation.current?.automatic)cancel();
  };
 },[watching,load,cancel]);

 useEffect(()=>{
  const paste=event=>{
   if(!shown(root.current)||event.defaultPrevented)return;
   const data=event.clipboardData;
   const file=Array.from(data?.files||[]).find(item=>item.type.startsWith('image/'));
   if(!file&&event.target.closest?.('input,textarea,[contenteditable=true]'))return;
   const url=!file&&styleImageLink(data?.getData('text/plain'),{automatic:true});
   if(!file&&!url)return;
   event.preventDefault();
   void load(file?{file}:{url,key:url});
  };
  window.addEventListener('paste',paste);
  return ()=>window.removeEventListener('paste',paste);
 },[load]);

 function toggle(){
  if(!watching){lastRead.current='';setError('');}
  setWatching(!watching);
 }
 function drop(event){
  event.preventDefault();
  const files=event.dataTransfer.files;
  if(files.length===1)void load({file:files[0]});
  else setError('每次请拖入一张 PNG、JPEG 或 WebP 原图。');
 }
 async function run(action){
  if(loading||working)return;
  const before=revision.current;
  setWorking(true);
  setError('');
  try{await action();}
  catch(reason){if(before===revision.current)setError(errorText(reason));}
  finally{setWorking(false);}
 }

 return <section ref={root} className="sc-panel" aria-label="图片剪贴板" data-local-image-drop="style-clipboard"
  onDragOver={event=>{event.preventDefault();event.dataTransfer.dropEffect='copy';}} onDrop={drop}>
  <div className="sc-source">
   <div className="sc-heading">
    <strong><ClipboardPaste size={18}/>剪贴板监听</strong>
    <button type="button" className="sc-switch" aria-label="监听剪贴板" role="switch" aria-checked={watching} onClick={toggle}>
     {watching?'已开启':'已关闭'}<span/>
    </button>
   </div>
   <p>开启后仅在本页处于前台时读取当前和新复制的图片或 HTTPS 图片直链。直链会向原站请求图片，本地文件只在浏览器解析。</p>
   <input ref={picker} hidden type="file" accept={IMAGE_ACCEPT} onChange={e=>{
    const file=e.target.files?.[0];e.target.value='';if(file)void load({file});
   }}/>
   <div className="sc-file-actions">
    <button type="button" onClick={()=>picker.current?.click()}><Upload size={15}/>选择原图</button>
    <button type="button" onClick={()=>load()}><ClipboardPaste size={15}/>读取剪贴板</button>
   </div>
   <div className="sc-address">
    <Link2 size={16}/>
    <input type="url" aria-label="HTTPS 图片直链" autoComplete="off" spellCheck={false} placeholder="粘贴 HTTPS 图片直链" value={address}
     onChange={e=>setAddress(e.target.value)} onKeyDown={e=>{
      if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();if(address.trim())void load({url:address});}
     }}/>
    <button type="button" disabled={!address.trim()} onClick={()=>load({url:address})}>读取直链</button>
   </div>
   <small>PNG、JPEG、WebP · 直链限 20 MiB，本地限 64 MiB。无图片后缀的链接请手动读取。</small>
   {loading&&<div role="status" className="sc-status">正在读取原图…<button type="button" onClick={cancel}><X size={13}/>取消</button></div>}
   {error&&<div className="sc-error" role="alert">{error}{current&&' 已保留上次成功读取的图片。'}</div>}
   {history.length>0&&<div className="sc-recent">
    <div className="sc-heading"><strong>最近读取</strong><button type="button" onClick={()=>{cancel();setHistory([]);setAddress('');setError('');}}>清空</button></div>
    <div className="sc-thumbnails">{history.map((item,index)=><button type="button" key={item.id} aria-label={'查看最近图片 '+(index+1)}
     aria-pressed={index===0} onClick={()=>{cancel();setError('');setHistory(items=>rememberStyleImage(items,item));}}>
     <img src={item.thumbnail} alt=""/>
    </button>)}</div>
    <small>本次打开期间最多保留 5 张，共 64 MiB。</small>
   </div>}
  </div>
  {!current?<div className="sc-empty">
   <div><FileImage size={44} strokeWidth={1.35}/><Palette size={24}/></div>
   <strong>拖入原图，或按 Ctrl+V 粘贴</strong>
   <p>从原图参数中提取画师和权重。截图或经过压缩的图片可能已丢失参数。</p>
  </div>:<div className="sc-preview" aria-busy={loading}>
   <div className="sc-result">
    <img src={current.thumbnail} alt="原图预览"/>
    <div>
     <strong>{current.width} × {current.height}</strong>
     <dl>{current.settings.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    </div>
   </div>
   {artists.length?<div className="sc-artists"><strong>画师与权重</strong><p>{styleText}</p>{renderArtists?.(artists)}</div>
    :<p>{current.positive||current.characters.length?'正面提示词中没有可提取的画师标签。':'未读取到正面提示词。复制图片可能丢失参数，建议改用原始文件或图片直链。'}</p>}
   <div className="sc-buttons">
    <button type="button" className="sc-primary" disabled={!artists.length||loading||working} onClick={()=>run(()=>onPool(artists))}><Layers size={15}/>加入卡池</button>
    <button type="button" disabled={!artists.length||loading||working} onClick={()=>run(()=>onSave(styleText))}><BookMarked size={15}/>存为画风卡</button>
    <button type="button" disabled={loading||working} onClick={()=>run(()=>onImport(current.file))}>导入原图参数<ArrowUpRight size={15}/></button>
   </div>
   {(current.positive||current.negative||current.characters.length>0)&&<div className="sc-prompts">
    {current.positive&&<div><strong>正面提示词</strong><p>{current.positive}</p></div>}
    {current.characters.map((value,i)=><div key={i}><strong>角色 {i+1}</strong><p>{value}</p></div>)}
    {current.negative&&<div><strong>负面提示词</strong><p>{current.negative}</p></div>}
   </div>}
  </div>}
 </section>;
}

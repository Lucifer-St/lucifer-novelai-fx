import {useEffect,useMemo,useRef,useState} from 'react';
import './atlas-favorites.css';

const IMAGE_PROXY=url=>url?`/api/atlas/image?${new URLSearchParams({url})}`:'';
const SIZE_STORAGE_KEY='lucifer-atlas-fav-size';

async function copyText(text){
 const value=String(text||'');
 if(!value)return false;
 try{await navigator.clipboard.writeText(value);return true;}
 catch{
  const area=document.createElement('textarea');
  area.value=value;
  area.style.cssText='position:fixed;left:-9999px';
  document.body.append(area);
  area.select();
  const ok=document.execCommand('copy');
  area.remove();
  return ok;
 }
}

function positiveText(item){
 const parts=[String(item.tags||'').trim()];
 (item.characterPrompts||[]).forEach((charItem,index)=>{
  const prompt=String(charItem?.prompt||'').trim();
  if(prompt)parts.push(`${String(charItem?.label||'').trim()||`char${index+1}`}:\n${prompt}`);
 });
 return parts.filter(Boolean).join('\n\n');
}

function allPromptText(item){
 const parts=[positiveText(item)];
 const negative=String(item.negative||'').trim();
 if(negative)parts.push(`Negative prompt:\n${negative}`);
 (item.characterPrompts||[]).forEach((charItem,index)=>{
  const neg=String(charItem?.negative||'').trim();
  if(neg)parts.push(`${String(charItem?.label||'').trim()||`char${index+1}`} negative:\n${neg}`);
 });
 return parts.filter(Boolean).join('\n\n');
}

const decodeBytes=(bytes,encoding='utf-8')=>new TextDecoder(encoding).decode(bytes);

async function inflateBytes(bytes,format){
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream(format));
 return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readStealthAlphaMetadata(blob){
 try{
  const bitmap=await createImageBitmap(blob);
  const width=bitmap.width,height=bitmap.height;
  if(width*height<400)return null;
  const canvas=new OffscreenCanvas(width,height);
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(bitmap,0,0);
  const data=ctx.getImageData(0,0,width,height).data;
  let offset=0;
  const readBit=index=>{
   const x=Math.floor(index/height),y=index%height;
   return data[(y*width+x)*4+3]&1;
  };
  const readBytes=count=>{
   const out=new Uint8Array(count);
   for(let k=0;k<count;k++){
    let val=0;
    for(let bit=0;bit<8;bit++)val=(val<<1)|readBit(offset++);
    out[k]=val;
   }
   return out;
  };
  const signature=decodeBytes(readBytes(15));
  if(signature!=='stealth_pngcomp'&&signature!=='stealth_pnginfo')return null;
  let bitLength=0;
  for(let bit=0;bit<32;bit++)bitLength=bitLength*2+readBit(offset++);
  const body=readBytes(Math.floor(bitLength/8));
  const text=signature==='stealth_pngcomp'?decodeBytes(await inflateBytes(body,'gzip')):decodeBytes(body);
  const parsed=JSON.parse(text);
  const result={};
  for(const [k,v] of Object.entries(parsed))result[k]=typeof v==='string'?v:JSON.stringify(v);
  return result;
 }catch{return null;}
}

async function parseImageMetadata(blob){
 const buf=new Uint8Array(await blob.arrayBuffer());
 const raw={};
 if(buf[0]===137&&buf[1]===80){
  const view=new DataView(buf.buffer);
  let pos=8;
  while(pos+8<=buf.length){
   const len=view.getUint32(pos);
   const type=decodeBytes(buf.subarray(pos+4,pos+8),'latin1');
   const data=buf.subarray(pos+8,pos+8+len);
   if(type==='tEXt'){
    const nul=data.indexOf(0);
    if(nul>0)raw[decodeBytes(data.subarray(0,nul),'latin1')]=decodeBytes(data.subarray(nul+1));
   }else if(type==='iTXt'){
    const nul=data.indexOf(0);
    if(nul>0){
     const key=decodeBytes(data.subarray(0,nul),'latin1');
     const compressed=data[nul+1];
     let cursor=nul+3;
     cursor=data.indexOf(0,cursor)+1;
     cursor=data.indexOf(0,cursor)+1;
     let payload=data.subarray(cursor);
     if(compressed)payload=await inflateBytes(payload,'deflate');
     raw[key]=decodeBytes(payload);
    }
   }else if(type==='IEND')break;
   pos+=12+len;
  }
 }
 if(!raw.Comment){
  const stealth=await readStealthAlphaMetadata(blob);
  if(stealth)Object.assign(raw,stealth);
 }
 let comment=null;
 try{comment=JSON.parse(raw.Comment);}catch{comment=null;}
 const out={raw,comment};
 if(comment){
  out.prompt=comment.v4_prompt?.caption?.base_caption||comment.prompt||raw.Description||'';
  out.negative=comment.v4_negative_prompt?.caption?.base_caption||comment.uc||'';
  out.chars=(comment.v4_prompt?.caption?.char_captions||[]).map(c=>c.char_caption).filter(Boolean);
  out.charsNeg=(comment.v4_negative_prompt?.caption?.char_captions||[]).map(c=>c.char_caption).filter(Boolean);
  out.params=[
   ['Steps',comment.steps],['Sampler',comment.sampler],['CFG',comment.scale],
   ['Rescale',comment.cfg_rescale],['Seed',comment.seed],
   ['Size',comment.width&&comment.height?`${comment.width}×${comment.height}`:''],
   ['Noise',comment.noise_schedule],['Source',raw.Source],
  ].filter(([,v])=>v!==undefined&&v!==null&&v!=='');
 }else if(raw.Description||raw.parameters){
  out.prompt=raw.Description||raw.parameters;
 }
 return out;
}

function ActionButton({label,title,onClick,cls='',disabled}){
 return <button type="button" className={`lfav-btn ${cls}`} title={title||label} disabled={disabled} onClick={event=>{event.stopPropagation();onClick?.(event);}}>{label}</button>;
}

function PromptBlock({title,text,onCopy,mono=true}){
 if(!String(text||'').trim())return null;
 return (
  <section className="lfav-block">
   <header>
    <b>{title}</b>
    <ActionButton label="复制" onClick={()=>onCopy(text,`已复制${title}`)}/>
   </header>
   <pre className={mono?'mono':''}>{text}</pre>
  </section>
 );
}

function FavoriteDetail({item,index,total,onClose,onPrev,onNext,onImport,onUseReference,onCollect,onRemove,flash}){
 const stageRef=useRef(null),imgRef=useRef(null),fitScale=useRef(1),dragRef=useRef(null);
 const [zoom,setZoom]=useState({s:1,x:0,y:0});
 const [picIndex,setPicIndex]=useState(0);
 const [src,setSrc]=useState('');
 const [isOriginal,setIsOriginal]=useState(false);
 const [dim,setDim]=useState('');
 const [meta,setMeta]=useState(null);
 const [busy,setBusy]=useState('');
 const image=item.images[picIndex]||item.images[0]||null;

 useEffect(()=>{setPicIndex(0);setMeta(null);},[item.key]);
 useEffect(()=>{
  if(!image){setSrc('');return;}
  setSrc(IMAGE_PROXY(image.thumb));
  setIsOriginal(false);
  if(!image.original)return;
  let cancelled=false;
  const loader=new Image();
  loader.onload=()=>{if(!cancelled){setSrc(loader.src);setIsOriginal(true);}};
  loader.src=IMAGE_PROXY(image.original);
  return()=>{cancelled=true;};
 },[item.key,picIndex]);

 const resetZoom=()=>{
  const stage=stageRef.current,img=imgRef.current;
  if(!stage||!img||!img.naturalWidth)return;
  const scale=Math.min(stage.clientWidth/img.naturalWidth,stage.clientHeight/img.naturalHeight,1.5);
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
    const nextScale=Math.min(Math.max(prev.s*(event.deltaY<0?1.18:1/1.18),fitScale.current*0.4),12);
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
   if(event.target?.closest?.('input,textarea'))return;
   if(event.key==='Escape'){event.preventDefault();event.stopPropagation();event.stopImmediatePropagation?.();onClose();}
   else if(event.key==='ArrowLeft'){event.preventDefault();onPrev();}
   else if(event.key==='ArrowRight'){event.preventDefault();onNext();}
   else if(event.key==='0')resetZoom();
   else if(event.key==='1')setZoom({s:1,x:0,y:0});
  };
  window.addEventListener('keydown',onKeyDown,true);
  return()=>window.removeEventListener('keydown',onKeyDown,true);
 },[onClose,onPrev,onNext]);

 const onPointerDown=event=>{
  if(event.button!==0)return;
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

 async function fetchImageBlob(){
  const target=image?.original||image?.thumb;
  if(!target)throw Error('这条没有图片。');
  const response=await fetch(IMAGE_PROXY(target));
  if(!response.ok){
   const body=await response.json().catch(()=>null);
   throw Error(body?.error?.message||`图片读取失败（HTTP ${response.status}）`);
  }
  return response.blob();
 }

 async function handleParse(){
  setBusy('parse');
  try{
   const blob=await fetchImageBlob();
   const parsed=await parseImageMetadata(blob);
   setMeta(parsed);
   flash(parsed.prompt||parsed.params?.length?'已解析原图参数':'这张图里没有找到生成参数');
  }catch(error){flash(error.message);}
  finally{setBusy('');}
 }

 async function handleImport(){
  setBusy('import');
  try{
   const blob=await fetchImageBlob();
   const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
   const name=`收藏-${(item.title||'原图').replace(/[\\/:*?"<>|]/g,'_').slice(0,40)}.${ext}`;
   await onImport(new File([blob],name,{type:blob.type}));
  }catch(error){flash(error.message);}
  finally{setBusy('');}
 }

 async function handleUseReference(){
  if(!onUseReference)return;
  setBusy('ref');
  try{
   const blob=await fetchImageBlob();
   const ext=blob.type==='image/jpeg'?'jpg':blob.type==='image/webp'?'webp':'png';
   const name=`收藏-${(item.title||'参考图').replace(/[\\/:*?"<>|]/g,'_').slice(0,40)}.${ext}`;
   await onUseReference(new File([blob],name,{type:blob.type}));
   flash(`已设为精准参考：${item.title}`);
  }catch(error){flash(error.message);}
  finally{setBusy('');}
 }

 async function handleDownload(){
  setBusy('dl');
  try{
   const blob=await fetchImageBlob();
   const link=document.createElement('a');
   link.href=URL.createObjectURL(blob);
   link.download=`${(item.title||'原图').replace(/[\\/:*?"<>|]/g,'_')}${blob.type==='image/png'?'.png':'.jpg'}`;
   link.click();
   setTimeout(()=>URL.revokeObjectURL(link.href),4000);
  }catch(error){flash(error.message);}
  finally{setBusy('');}
 }

 const handleCopy=async(text,label)=>flash(await copyText(text)?label:'复制失败');

 return (
  <div className="lfav-detail" role="dialog" aria-label={item.title}>
   <div className="lfav-stage-wrap">
    <div ref={stageRef} className="lfav-stage" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onDoubleClick={onDoubleClick}>
     {src?<img ref={imgRef} src={src} alt={item.title} draggable={false} onLoad={event=>{setDim(`${event.currentTarget.naturalWidth}×${event.currentTarget.naturalHeight}`);resetZoom();}} style={{transform:`translate(-50%,-50%) translate(${zoom.x}px,${zoom.y}px) scale(${zoom.s})`}}/>:<div className="lfav-noimg">没有图片</div>}
     <button type="button" className="lfav-nav prev" title="上一张（←）" onClick={event=>{event.stopPropagation();onPrev();}}>‹</button>
     <button type="button" className="lfav-nav next" title="下一张（→）" onClick={event=>{event.stopPropagation();onNext();}}>›</button>
     <span className="lfav-badge">{[`${index+1} / ${total}`,dim,isOriginal?'原图':image?.original?'原图加载中…':'缩略图',`${Math.round(zoom.s*100)}%`].filter(Boolean).join(' · ')}</span>
    </div>
    {item.images.length>1&&(
     <div className="lfav-thumbs">
      {item.images.map((im,i)=>(
       <button key={i} type="button" className={i===picIndex?'on':''} onClick={()=>setPicIndex(i)}>
        <img src={IMAGE_PROXY(im.thumb)} alt="" loading="lazy"/>
       </button>
      ))}
     </div>
    )}
   </div>
   <aside className="lfav-side">
    <div className="lfav-side-head">
     <div>
      <h3>{item.title}</h3>
      <small>{[item.codexTitle,...(item.path||[])].filter(Boolean).join(' / ')}</small>
     </div>
     <ActionButton label="✕" title="关闭（Esc）" cls="ghost" onClick={onClose}/>
    </div>
    <div className="lfav-actions">
     <ActionButton label="复制正向" cls="primary" onClick={()=>handleCopy(positiveText(item),'已复制正向')}/>
     <ActionButton label="复制负面" disabled={!String(item.negative||'').trim()} onClick={()=>handleCopy(item.negative,'已复制负面')}/>
     <ActionButton label="复制全部" onClick={()=>handleCopy(allPromptText(item),'已复制正向+负面')}/>
     <ActionButton label={busy==='parse'?'解析中…':'解析原图'} disabled={Boolean(busy)||!image} onClick={handleParse} title="读取原图里嵌入的 NovelAI 生成参数（含隐写）"/>
     <ActionButton label={busy==='import'?'读取中…':'导入工作台'} disabled={Boolean(busy)||!image} onClick={handleImport} title="把原图送进工作台，读取全部生成参数"/>
     <ActionButton label={busy==='ref'?'加入中…':'设为参考图'} disabled={Boolean(busy)||!image||!onUseReference} onClick={handleUseReference} title="把这张图加入工作台「精准参考」（保留当前提示词和尺寸）"/>
     <ActionButton label="存为卡片" onClick={()=>onCollect(item)}/>
     <ActionButton label={busy==='dl'?'下载中…':'下载原图'} disabled={Boolean(busy)||!image} onClick={handleDownload}/>
     <ActionButton label="取消收藏" cls="danger" onClick={()=>onRemove(item)}/>
    </div>
    {item.partial&&<p className="lfav-hint">正在读取完整词条（含负面与角色词），当前显示收藏时的快照…</p>}
    {meta&&(
     <div className="lfav-meta">
      <h4>原图参数</h4>
      {meta.params?.length?<div className="lfav-params">{meta.params.map(([k,v])=><span key={k}><i>{k}</i>{String(v)}</span>)}</div>:null}
      <PromptBlock title="原图正向" text={meta.prompt} onCopy={handleCopy}/>
      {(meta.chars||[]).map((c,i)=><PromptBlock key={`c${i}`} title={`原图角色 ${i+1}`} text={c} onCopy={handleCopy}/>)}
      <PromptBlock title="原图负面" text={meta.negative} onCopy={handleCopy}/>
      {!meta.prompt&&!meta.params?.length&&<p className="lfav-hint">没有在这张图里找到生成参数（可能是 JPG 或被压缩过）。</p>}
      {meta.raw?.Comment&&<ActionButton label="复制原始 JSON" onClick={()=>handleCopy(meta.raw.Comment,'已复制原始参数 JSON')}/>}
     </div>
    )}
    <PromptBlock title="正向 tag" text={item.tags} onCopy={handleCopy}/>
    {(item.characterPrompts||[]).map((c,i)=><PromptBlock key={`cp${i}`} title={`${c?.label||`char${i+1}`} 角色词`} text={c?.prompt} onCopy={handleCopy}/>)}
    <PromptBlock title="负面" text={item.negative} onCopy={handleCopy}/>
    {(item.characterPrompts||[]).map((c,i)=><PromptBlock key={`cn${i}`} title={`${c?.label||`char${i+1}`} 角色负面`} text={c?.negative} onCopy={handleCopy}/>)}
    <PromptBlock title="备注" text={[item.note,item.userNote].filter(Boolean).join('\n')} onCopy={handleCopy} mono={false}/>
   </aside>
  </div>
 );
}

export default function AtlasFavoritesPanel({onImport,onUseReference,onCollect}){
 const [data,setData]=useState(null);
 const [phase,setPhase]=useState('loading');
 const [err,setErr]=useState('');
 const [query,setQuery]=useState('');
 const [folder,setFolder]=useState('');
 const [codex,setCodex]=useState('');
 const [sort,setSort]=useState('new');
 const [size,setSize]=useState(()=>{try{return Number(localStorage.getItem(SIZE_STORAGE_KEY))||250;}catch{return 250;}});
 const [selected,setSelected]=useState(null);
 const [toast,setToast]=useState('');
 const [rev,setRev]=useState(0);

 const flash=message=>setToast(String(message||''));
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),2600);return()=>clearTimeout(timer);},[toast]);
 useEffect(()=>{try{localStorage.setItem(SIZE_STORAGE_KEY,String(size));}catch{}},[size]);

 useEffect(()=>{
  let cancelled=false;
  const load=async url=>{
   const response=await fetch(url);
   const json=await response.json().catch(()=>null);
   if(!response.ok)throw Error(json?.error?.message||`读取收藏失败（HTTP ${response.status}）`);
   return json;
  };
  setErr('');
  setPhase('loading');
  (async()=>{
   try{
    const quick=await load('/api/atlas/favorites?quick=1');
    if(!cancelled){setData(quick);setPhase('full');}
    const full=await load('/api/atlas/favorites');
    if(!cancelled){setData(full);setPhase('done');}
   }catch(error){
    if(!cancelled){setErr(error.message);setPhase('done');}
   }
  })();
  return()=>{cancelled=true;};
 },[rev]);

 const items=data?.items||[];
 const codexes=useMemo(()=>[...new Map(items.map(i=>[i.codexId,i.codexTitle])).entries()],[items]);
 const list=useMemo(()=>{
  const needle=query.trim().toLowerCase();
  let filtered=items.filter(item=>(
   (!folder||(folder==='_none'?!item.folders.length:item.folders.includes(folder)))&&
   (!codex||item.codexId===codex)&&
   (!needle||`${item.title} ${item.codexTitle} ${item.tags} ${item.negative} ${(item.characterPrompts||[]).map(c=>c?.prompt).join(' ')}`.toLowerCase().includes(needle))
  ));
  if(sort==='old')filtered=[...filtered].reverse();
  else if(sort==='title')filtered=[...filtered].sort((a,b)=>a.title.localeCompare(b.title,'zh'));
  return filtered;
 },[items,query,folder,codex,sort]);

 const current=selected==null?null:list[selected]||null;
 useEffect(()=>{if(selected!=null&&!list[selected])setSelected(list.length?Math.min(selected,list.length-1):null);},[list,selected]);

 const handleCopy=async(text,label)=>flash(await copyText(text)?label:'复制失败');
 const handleCollect=item=>{
  const neg=String(item.negative||'').trim();
  onCollect({
   kind:'favorite',title:`收藏 · ${item.title}`.slice(0,80),category:'画风',
   text:positiveText(item),
   notes:`${neg?`负面：\n${neg}\n\n`:''}来自法典收藏：${item.codexTitle} / ${item.title}`,
   sourceUrl:'',cover:'',payload:null,
  });
 };
 const handleRemove=async item=>{
  if(!confirm(`取消收藏「${item.title}」？`))return;
  try{
   const response=await fetch('/api/atlas/favorites/remove',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:item.key})});
   if(!response.ok)throw Error(`HTTP ${response.status}`);
   window.dispatchEvent(new Event('atlas-favorite-removed'));
   setData(prev=>({...prev,items:prev.items.filter(x=>x.key!==item.key)}));
   flash(`已取消收藏：${item.title}`);
  }catch(error){flash(`取消失败：${error.message}`);}
 };

 return (
  <div className="lfav" style={{'--lfav-w':`${size}px`}}>
   <div className="lfav-bar">
    <input type="search" className="lfav-search" placeholder="搜索标题 / 法典 / tag / 负面…" value={query} onChange={event=>setQuery(event.target.value)}/>
    <select value={codex} onChange={event=>setCodex(event.target.value)} title="按法典筛选" aria-label="按法典筛选">
     <option value="">全部法典</option>
     {codexes.map(([id,name])=><option key={id} value={id}>{name}</option>)}
    </select>
    <select value={sort} onChange={event=>setSort(event.target.value)} title="排序" aria-label="收藏排序">
     <option value="new">最新收藏</option>
     <option value="old">最早收藏</option>
     <option value="title">按标题</option>
    </select>
    <label className="lfav-size" title="卡片大小">卡片<input type="range" min={160} max={420} step={10} value={size} onChange={event=>setSize(Number(event.target.value))}/></label>
    <span className="lfav-count">{phase==='loading'?'读取中…':`${list.length} / ${items.length} 条${phase==='full'?' · 补全详情中…':''}`}</span>
    <ActionButton label="⟳" title="重新读取" onClick={()=>setRev(v=>v+1)}/>
   </div>
   {(data?.folders?.length||0)>0&&(
    <div className="lfav-folders">
     <button type="button" className={folder===''?'on':''} onClick={()=>setFolder('')}>全部</button>
     {data.folders.map(f=>(
      <button key={f.id} type="button" className={folder===f.id?'on':''} onClick={()=>setFolder(f.id)}>
       {f.name}<i>{items.filter(i=>i.folders.includes(f.id)).length}</i>
      </button>
     ))}
     <button type="button" className={folder==='_none'?'on':''} onClick={()=>setFolder('_none')}>未分类</button>
    </div>
   )}
   {err&&<p className="lfav-err" role="alert">{err}</p>}
   {data?.warnings?.length?<p className="lfav-hint">{data.warnings.join('；')}</p>:null}
   <div className="lfav-scroll">
    {!list.length&&phase!=='loading'&&<p className="lfav-empty">{items.length?'没有匹配的收藏':'还没有收藏。在法典图鉴里点 ☆ 收藏词条后会出现在这里。'}</p>}
    <div className="lfav-grid">
     {list.map((item,i)=>(
      <figure key={item.key} className="lfav-card" onClick={()=>setSelected(i)} title={item.title}>
       <div className="lfav-img" style={{aspectRatio:item.w&&item.h?`${item.w} / ${item.h}`:'3 / 4'}}>
        {item.images[0]?<img src={IMAGE_PROXY(item.images[0].thumb)} alt={item.title} loading="lazy" decoding="async"/>:<span>#</span>}
       </div>
       {item.images.length>1&&<span className="lfav-multi">▣ {item.images.length}</span>}
       <div className="lfav-card-actions">
        <ActionButton label="⧉" title="复制正向" onClick={()=>handleCopy(positiveText(item),`已复制正向：${item.title}`)}/>
        {String(item.negative||'').trim()&&<ActionButton label="负" title="复制负面" onClick={()=>handleCopy(item.negative,`已复制负面：${item.title}`)}/>}
        <ActionButton label="⤢" title="查看大图" onClick={()=>setSelected(i)}/>
       </div>
       <figcaption>
        <b>{item.title}</b>
        <small>{item.codexTitle}</small>
       </figcaption>
      </figure>
     ))}
    </div>
   </div>
   {current&&<FavoriteDetail item={current} index={selected} total={list.length} flash={flash} onClose={()=>setSelected(null)} onPrev={()=>setSelected(s=>(s-1+list.length)%list.length)} onNext={()=>setSelected(s=>(s+1)%list.length)} onImport={onImport} onUseReference={onUseReference} onCollect={handleCollect} onRemove={handleRemove}/>}
   {toast&&<div className="lfav-toast" role="status">{toast}</div>}
  </div>
 );
}

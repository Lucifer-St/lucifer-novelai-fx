import PickBar from './PickBar';
import {memo,useEffect,useMemo,useState} from 'react';
import {Code2,History,RefreshCw,ArrowUp,ImagePlus,Crosshair,Hash,BookmarkCheck,WandSparkles,RotateCcw} from 'lucide-react';
import LoadingArtwork from './LoadingArtwork';
import ResultThumbnail from './ResultThumbnail';
import './history-sidebar.css';

const SAVED_ONLY_KEY='lucifer-history-saved-only-v1';
const readSavedOnly=()=>{try{return localStorage.getItem(SAVED_ONLY_KEY)==='1';}catch{return false;}};
const isSaved=image=>image?.savedToLibrary===true&&!image.deletedAt;
export const historyEntrySaved=entry=>(entry.images||[]).some(isSaved);
const NAV_KEYS=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'];

// Reuse one Intl formatter + string cache instead of constructing 200 formatters per render.
const TIME_FORMATTER=new Intl.DateTimeFormat('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
const timeCache=new Map();
function formatHistoryTime(iso){
 if(!iso)return '响应';
 const hit=timeCache.get(iso);
 if(hit!==undefined)return hit;
 const d=new Date(iso);
 const text=Number.isNaN(d.getTime())?'响应':TIME_FORMATTER.format(d);
 if(timeCache.size>2000)timeCache.clear();
 timeCache.set(iso,text);
 return text;
}

// Keep original indices even across gaps left by deleted images. Ordinary
// history groups requests; the saved filter lists the individual saved images.
function historyRows(history,savedOnly,selectedId,selectedIndex){
 const rows=[];
 let imageCount=0;
 for(const h of history){
  const images=h.images||[];
  const live=[];
  images.forEach((image,i)=>{if(image&&!image.deletedAt)live.push(i);});
  imageCount+=live.length;
  if(savedOnly){
   for(const i of live)if(isSaved(images[i]))rows.push({h,imageIndex:i,count:1});
  }else if(live.length||!images.length){
   const imageIndex=h.id===selectedId&&live.includes(selectedIndex)?selectedIndex:(live[0]??0);
   rows.push({h,imageIndex,count:live.length});
  }
 }
 return {rows,imageCount};
}

const HistoryCell=memo(function HistoryCell({h,imageIndex,count,savedOnly,chosen,preciseAvailable,onSelect,onQuickAction,onImageDragStart,onImageDragEnd,restoreDisabled}){
 const image=h.images?.[imageIndex];
 const hasRequest=!!(image?.requestUrl||h.requestUrl);
 const badge=savedOnly&&h.images.length>1?`第 ${imageIndex+1} 张`:count>1?`${count} 张`:'';
 const time=formatHistoryTime(h.createdAt);
 const quick=action=>onQuickAction(h,action,imageIndex);
 return <div className="history-cell">
  <button type="button" data-history-id={h.id} data-image-index={imageIndex} className={'history-item'+(chosen?' selected':'')} aria-pressed={chosen} title={h.prompt||h.endpoint||h.id} onClick={()=>onSelect(h,{keyboard:false,imageIndex})}>
   <span className="history-thumbnail" onDragStart={event=>{if(event.target.tagName==='IMG')onImageDragStart?.(event,h,imageIndex,true);}} onDragEnd={onImageDragEnd}>{image?<ResultThumbnail src={image.url} alt="历史图像"/>:<Code2 size={25}/>}
    {badge&&<span className="history-count">{badge}</span>}
    {isSaved(image)&&<span className="history-saved-mark" title="已保存到生成图库" aria-label="已保存">✓</span>}
   </span><small>{h.createdAt?<time dateTime={h.createdAt}>{time}</time>:time}</small>
  </button>
  {onQuickAction&&image&&<div className="history-quick" role="group" aria-label={`${time} 快捷操作`}>
   <button type="button" title="设为图生图底图（不会提交生成）" aria-label={`设为图生图底图 ${time}`} onClick={()=>quick('img2img')}><ImagePlus size={13}/></button>
   <button type="button" title={preciseAvailable?'添加为精准参考':'当前模型或模式不支持精准参考'} aria-label={`添加为精准参考 ${time}`} disabled={!preciseAvailable} onClick={()=>quick('precise')}><Crosshair size={13}/></button>
   <button type="button" title="在修图工坊中打开（原图不会被改动）" aria-label={`修图 ${time}`} onClick={()=>quick('edit')}><WandSparkles size={13}/></button>
   <button type="button" title="复制此图的 Seed 到剪贴板" aria-label={`复制 Seed ${time}`} onClick={()=>quick('seed')}><Hash size={13}/></button>
  </div>}
  {onQuickAction&&image&&<div className="history-reuse">
   <button type="button" className="history-use" disabled={restoreDisabled}
   title={restoreDisabled?'对照任务尚未结束':hasRequest?'使用此图的生成参数':'从原图读取生成参数'}
   aria-label={`${hasRequest?'使用此图的生成参数':'从原图读取生成参数'} ${time}`} onClick={()=>quick('restore')}>
   <RotateCcw size={13}/>{hasRequest?'复用参数':'读取参数'}
  </button>
   <button type="button" className="history-use history-seed" title="只将此图的 Seed 填入生成设置，保留其他参数" aria-label={`使用此图的种子 ${time}`} disabled={restoreDisabled} onClick={()=>quick('useSeed')}><Hash size={13}/>用种子</button>
  </div>}
 </div>;
});

function HistorySidebar({picks,history,phase,error,nextCursor,loadingMore,scrollRef,selectedId,selectedIndex=0,pending,viewPending,elapsed,appearance,pendingAppearance,onSelect,onPending,onRefresh,onOlder,onSearch,onQuickAction,onImageDragStart,onImageDragEnd,restoreDisabled,preciseAvailable=true}){
 // View-only filter: it never changes stored history, ordering, pagination or the current selection.
 const [savedOnly,setSavedOnly]=useState(readSavedOnly);
 useEffect(()=>{try{localStorage.setItem(SAVED_ONLY_KEY,savedOnly?'1':'0');}catch{}},[savedOnly]);
 const {rows:shown,imageCount}=useMemo(()=>historyRows(history,savedOnly,selectedId,selectedIndex),[history,savedOnly,selectedId,selectedIndex]);
 const hiddenSelection=savedOnly&&selectedId&&!viewPending&&history.some(h=>h.id===selectedId&&!isSaved(h.images?.[selectedIndex]));

 // ↑/↓ (and ←/→, Home/End) flip through the list in its displayed newest-first order and select immediately.
 function navigate(event){
  if(!NAV_KEYS.includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
  const current=event.target.closest?.('.history-item');if(!current)return;
  const items=[...event.currentTarget.querySelectorAll('.history-item')],at=items.indexOf(current);if(at<0)return;
  let next=at;
  if(event.key==='ArrowUp'||event.key==='ArrowLeft')next=at-1;else if(event.key==='ArrowDown'||event.key==='ArrowRight')next=at+1;else if(event.key==='Home')next=0;else next=items.length-1;
  event.preventDefault();
  if(next>=items.length){if(nextCursor&&!loadingMore&&phase!=='loading')onOlder?.();return;}
  next=Math.max(0,next);if(next===at)return;
  const target=items[next];target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
  const id=target.dataset.historyId;
  if(id){const entry=history.find(h=>h.id===id);if(entry)onSelect(entry,{keyboard:true,imageIndex:Number(target.dataset.imageIndex)});}else onPending?.({keyboard:true});
 }

 return <section className="history-panel history-sidebar" aria-label="生成历史">
  <header className="section-label" data-character-role="history"><span><History size={14}/>历史记录 <small>{phase==='loading'&&!history.length?'正在读取…':phase==='error'?'读取失败':savedOnly?`已保存 ${shown.length} / 已载入 ${imageCount} 张`:`${history.length} 次请求`}</small></span></header>
  {picks&&<PickBar picks={picks}/>}
  <div className="history-actions"><button type="button" onClick={onSearch}>搜索图库</button><button type="button" className="history-saved-filter" aria-pressed={savedOnly} title={savedOnly?'显示全部历史':'只看已手动保存到生成图库的图片（仅筛选已载入的记录）'} onClick={()=>setSavedOnly(v=>!v)}><BookmarkCheck size={14} aria-hidden="true"/><span>仅已保存</span></button><button type="button" title="回到最新记录" aria-label="回到最新记录" onClick={()=>scrollRef.current?.scrollTo({top:0,behavior:'smooth'})}><ArrowUp size={14}/></button><button type="button" title="刷新历史记录" aria-label="刷新历史记录" onClick={onRefresh}><RefreshCw size={14}/></button></div>
  <div className="history-strip" id="history-strip" ref={scrollRef} onKeyDown={navigate} aria-keyshortcuts="ArrowUp ArrowDown">
   {pending&&<button type="button" className={`history-item pending-history${viewPending?' selected':''}`} aria-label={pending.status==='failed'?'查看未完成任务':'查看正在生成的新图'} aria-pressed={viewPending} onClick={()=>onPending()}><span className="history-thumbnail"><LoadingArtwork skinId={pendingAppearance.loadingSkin} elapsed={elapsed} failed={pending.status==='failed'} compact motion={appearance.motion}/></span><small>{pending.status==='failed'?'未完成':'正在生成'}</small></button>}
   {shown.map(({h,imageIndex,count})=><HistoryCell key={savedOnly?h.id+':'+imageIndex:h.id} h={h} imageIndex={imageIndex} count={count} savedOnly={savedOnly} chosen={!viewPending&&selectedId===h.id&&selectedIndex===imageIndex} preciseAvailable={preciseAvailable} onSelect={onSelect} onQuickAction={onQuickAction}
    onImageDragStart={onImageDragStart} onImageDragEnd={onImageDragEnd} restoreDisabled={restoreDisabled}/>)}
   {!history.length&&<p className="history-empty">{phase==='loading'?'正在读取本地历史记录…':phase==='error'?`历史暂时无法读取：${error}。可点击刷新重试。`:'生成的图片会显示在这里。'}</p>}
   {history.length>0&&savedOnly&&!shown.length&&<p className="history-empty">已载入的记录里还没有手动保存的图片。{nextCursor?'可加载更早记录继续查找。':''}</p>}
   {hiddenSelection&&<small className="history-filter-note">当前查看的图片未保存，筛选时不显示在列表中。</small>}
   {nextCursor&&<button type="button" className="text-button history-older" disabled={loadingMore||phase==='loading'} onClick={onOlder}>{loadingMore?'正在读取更早记录…':'加载更早记录'}</button>}
   {error&&history.length>0&&<small className="history-list-error" role="alert">{error}</small>}
  </div>
 </section>;
}

export default memo(HistorySidebar,(prev,next)=>{
 return prev.picks===next.picks&&prev.history===next.history
  &&prev.phase===next.phase
  &&prev.error===next.error
  &&prev.nextCursor===next.nextCursor
  &&prev.loadingMore===next.loadingMore
  &&prev.selectedId===next.selectedId
  &&prev.selectedIndex===next.selectedIndex
  &&prev.pending===next.pending
  &&prev.viewPending===next.viewPending
  &&(!next.pending||prev.elapsed===next.elapsed)
  &&prev.appearance?.motion===next.appearance?.motion
  &&prev.pendingAppearance?.loadingSkin===next.pendingAppearance?.loadingSkin
  &&prev.preciseAvailable===next.preciseAvailable
  &&prev.onSelect===next.onSelect
  &&prev.onPending===next.onPending
  &&prev.onRefresh===next.onRefresh
  &&prev.onOlder===next.onOlder
  &&prev.onSearch===next.onSearch
  &&prev.onImageDragStart===next.onImageDragStart
  &&prev.onImageDragEnd===next.onImageDragEnd
  &&prev.restoreDisabled===next.restoreDisabled
  &&prev.onQuickAction===next.onQuickAction;
});

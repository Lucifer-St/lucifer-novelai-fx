import {useEffect,useState} from 'react';
import {Code2,History,RefreshCw,ArrowUp,ImagePlus,Crosshair,Hash,BookmarkCheck,WandSparkles} from 'lucide-react';
import LoadingArtwork from './LoadingArtwork';
import './history-sidebar.css';

const SAVED_ONLY_KEY='lucifer-history-saved-only-v1';
const readSavedOnly=()=>{try{return localStorage.getItem(SAVED_ONLY_KEY)==='1';}catch{return false;}};
export const historyEntrySaved=entry=>(entry.images||[]).some(image=>!image.deletedAt&&image.savedToLibrary===true);
const NAV_KEYS=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End'];

export default function HistorySidebar({history,phase,error,nextCursor,loadingMore,scrollRef,selectedId,pending,viewPending,elapsed,appearance,pendingAppearance,onSelect,onPending,onRefresh,onOlder,onSearch,onQuickAction,preciseAvailable=true}){
 // View-only filter: it never changes stored history, ordering, pagination or the current selection.
 const [savedOnly,setSavedOnly]=useState(readSavedOnly);
 useEffect(()=>{try{localStorage.setItem(SAVED_ONLY_KEY,savedOnly?'1':'0');}catch{}},[savedOnly]);
 const shown=savedOnly?history.filter(historyEntrySaved):history;
 const hiddenSelection=savedOnly&&selectedId&&!viewPending&&history.some(h=>h.id===selectedId)&&!shown.some(h=>h.id===selectedId);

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
  if(id){const entry=history.find(h=>h.id===id);if(entry)onSelect(entry,{keyboard:true});}else onPending?.({keyboard:true});
 }

 return <section className="history-panel history-sidebar" aria-label="生成历史">
  <header className="section-label" data-character-role="history"><span><History size={14}/>历史记录 <small>{phase==='loading'&&!history.length?'正在读取…':phase==='error'?'读取失败':savedOnly?`已保存 ${shown.length} / 已载入 ${history.length}`:`${history.length} 次请求`}</small></span></header>
  <div className="history-actions"><button type="button" onClick={onSearch}>搜索图库</button><button type="button" className="history-saved-filter" aria-pressed={savedOnly} title={savedOnly?'显示全部历史':'只看已手动保存到生成图库的图片（仅筛选已载入的记录）'} onClick={()=>setSavedOnly(v=>!v)}><BookmarkCheck size={14} aria-hidden="true"/><span>仅已保存</span></button><button type="button" title="回到最新记录" aria-label="回到最新记录" onClick={()=>scrollRef.current?.scrollTo({top:0,behavior:'smooth'})}><ArrowUp size={14}/></button><button type="button" title="刷新历史记录" aria-label="刷新历史记录" onClick={onRefresh}><RefreshCw size={14}/></button></div>
  <div className="history-strip" id="history-strip" ref={scrollRef} onKeyDown={navigate} aria-keyshortcuts="ArrowUp ArrowDown">
   {pending&&<button type="button" className={`history-item pending-history${viewPending?' selected':''}`} aria-label={pending.status==='failed'?'查看未完成任务':'查看正在生成的新图'} aria-pressed={viewPending} onClick={()=>onPending()}><span className="history-thumbnail"><LoadingArtwork skinId={pendingAppearance.loadingSkin} elapsed={elapsed} failed={pending.status==='failed'} compact motion={appearance.motion}/></span><small>{pending.status==='failed'?'未完成':'正在生成'}</small></button>}
   {shown.map(h=>{const images=h.images?.filter(image=>!image.deletedAt)||[],chosen=!viewPending&&selectedId===h.id,saved=historyEntrySaved(h),time=h.createdAt?new Date(h.createdAt).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'响应';
    return <div className="history-cell" key={h.id}>
     <button type="button" data-history-id={h.id} className={'history-item'+(chosen?' selected':'')} aria-pressed={chosen} title={h.prompt||h.endpoint||h.id} onClick={()=>onSelect(h)}><span className="history-thumbnail">{images.length?<img src={images[0].url} alt="历史图像" loading="lazy" decoding="async"/>:<Code2 size={25}/>} {images.length>1&&<span className="history-count">{images.length} 张</span>}{saved&&<span className="history-saved-mark" title="已保存到生成图库" aria-label="已保存">✓</span>}</span><small>{h.createdAt?<time dateTime={h.createdAt}>{time}</time>:time}</small></button>
     {onQuickAction&&images.length>0&&<div className="history-quick" role="group" aria-label={`${time} 快捷操作`}>
      <button type="button" title="设为图生图底图（不会提交生成）" aria-label={`设为图生图底图 ${time}`} onClick={()=>onQuickAction(h,'img2img')}><ImagePlus size={13}/></button>
      <button type="button" title={preciseAvailable?'添加为精准参考':'当前模型或模式不支持精准参考'} aria-label={`添加为精准参考 ${time}`} disabled={!preciseAvailable} onClick={()=>onQuickAction(h,'precise')}><Crosshair size={13}/></button>
      <button type="button" title="在修图工坊中打开（原图不会被改动）" aria-label={`修图 ${time}`} onClick={()=>onQuickAction(h,'edit')}><WandSparkles size={13}/></button>
      <button type="button" title="复制该次请求的 Seed" aria-label={`复制 Seed ${time}`} disabled={!h.requestUrl} onClick={()=>onQuickAction(h,'seed')}><Hash size={13}/></button>
     </div>}
    </div>;})}
   {!history.length&&<p className="history-empty">{phase==='loading'?'正在读取本地历史记录…':phase==='error'?`历史暂时无法读取：${error}。可点击刷新重试。`:'生成的图片会显示在这里。'}</p>}
   {history.length>0&&savedOnly&&!shown.length&&<p className="history-empty">已载入的记录里还没有手动保存的图片。{nextCursor?'可加载更早记录继续查找。':''}</p>}
   {hiddenSelection&&<small className="history-filter-note">当前查看的图片未保存，筛选时不显示在列表中。</small>}
   {nextCursor&&<button type="button" className="text-button history-older" disabled={loadingMore||phase==='loading'} onClick={onOlder}>{loadingMore?'正在读取更早记录…':'加载更早记录'}</button>}
   {error&&history.length>0&&<small className="history-list-error" role="alert">{error}</small>}
  </div>
 </section>;
}

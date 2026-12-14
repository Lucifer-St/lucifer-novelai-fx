import {isNegativeTarget} from '../lib/prompt-targets.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Plus,Scissors,X,Image as ImageIcon,ChevronRight,Search,Check} from 'lucide-react';
import {api} from '../lib/api.mjs';
import {readCardUsage,rankQuickCards} from '../lib/card-usage.mjs';
import {cardVersion,changeCard} from '../lib/prompt-cards.mjs';
import PromptCardReview from './PromptCardReview';
const SNIPPETS=new Set(['snippet','style','starter','negative','favorite']);
const sharedLibrary={revision:-1,at:0,entries:[],ids:new Set(),inflight:null};
function fetchSharedLibrary(revision,force=false){
 if(!force&&sharedLibrary.revision===revision&&Date.now()-sharedLibrary.at<60000)return Promise.resolve(sharedLibrary.entries);
 if(sharedLibrary.inflight?.revision===revision)return sharedLibrary.inflight.promise;
 const promise=api('/api/library').then(d=>{
  const entries=d.entries||[];
  if(sharedLibrary.inflight?.promise===promise){
   sharedLibrary.revision=revision;
   sharedLibrary.at=Date.now();
   sharedLibrary.entries=entries;
   sharedLibrary.ids=new Set(entries.map(entry=>entry.id));
  }
  return entries;
 }).finally(()=>{if(sharedLibrary.inflight?.promise===promise)sharedLibrary.inflight=null;});
 sharedLibrary.inflight={revision,promise};
 return promise;
}
function Face({entry}){return entry?.cover?<img src={entry.cover} alt={entry.title} loading="lazy" decoding="async" draggable="false"/>:<span className="hanging-card-placeholder"><ImageIcon size={22}/><small>添加封面</small></span>;}

const versionLabels={newer:'库有新版',unknown:'来源版本未知',conflict:'库卡文字不同',older:'库版本较旧'};
function CardStatus({card,entry}){
 const label=versionLabels[cardVersion(card,entry)];
 return <>
  {!card.detached&&!card.edited&&<span>原样</span>}
  {card.edited&&<span className="card-changed">已改写</span>}
  {card.detached&&<span className="card-unlinked">已脱离</span>}
  {label&&<span className="card-version">{label}</span>}
  {(card.edited||label)&&<span className="card-view-change">查看变化</span>}
 </>;
}
export default function PromptCardStrip({cards=[],field,label,text,paused,selection,saving,onLibrary,onSave,onRemove,onEdit,onPick,onApplyChange,libraryRevision=0,active=true}){
 const canSave=selection?.field===field&&selection.end>selection.start;
 const [open,setOpen]=useState(false),[filtering,setFiltering]=useState(false),[entries,setEntries]=useState(()=>sharedLibrary.entries),[loading,setLoading]=useState(false),[error,setError]=useState(''),[query,setQuery]=useState('');
 const [reviewId,setReviewId]=useState(null);
 const reviewed=cards.find(card=>card.instanceId===reviewId);
 const quickPanel=useRef(null),toggle=useRef(null),returnTo=useRef(null);
 const ids=cards.map(c=>c.presetId).filter(Boolean).join('|');
 useEffect(()=>{
  if(!active||(!open&&!ids))return;
  let alive=true;
  function refresh(force){
   setLoading(true);setError('');
   fetchSharedLibrary(libraryRevision,force).then(list=>{if(alive)setEntries(list);})
    .catch(e=>{if(alive)setError(e.message);}).finally(()=>{if(alive)setLoading(false);});
  }
  const focus=()=>refresh(true);
  refresh(ids.split('|').some(id=>id&&!sharedLibrary.ids.has(id)));
  window.addEventListener('focus',focus);
  return ()=>{alive=false;window.removeEventListener('focus',focus);};
 },[open,ids,libraryRevision,active,reviewId]);

 // Closing from inside the inline window returns focus to its toggle instead of the document body.
 function closeQuick(){setOpen(false);setFiltering(false);setQuery('');requestAnimationFrame(()=>toggle.current?.focus({preventScroll:true}));}
 const entriesById=useMemo(()=>new Map(entries.map(e=>[e.id,e])),[entries]);
 const ranked=useMemo(()=>rankQuickCards(entries.filter(e=>SNIPPETS.has(e.kind)&&e.text&&(isNegativeTarget(field)||e.kind!=='negative')),readCardUsage()),[entries,open,field]);
 const shown=ranked.filter(e=>!query||[e.title,e.category,e.text,e.aliases].join(' ').toLowerCase().includes(query.toLowerCase().trim())).slice(0,12);
 function review(id,button){
  returnTo.current=button;
  setReviewId(id);
 }
 function closeReview(){
  setReviewId(null);
  requestAnimationFrame(()=>returnTo.current?.focus({preventScroll:true}));
 }
 function apply(card,action){
  const edit=changeCard(text,cards,card.instanceId,field,action);
  if(edit){setReviewId(null);onApplyChange(field,edit);}
 }
 function remove(card,quiet=false,button){
  if(card.detached){apply(card,{type:'unlink'});return;}
  if(card.edited){review(card.instanceId,button);return;}
  setReviewId(null);
  onRemove(field,card.instanceId,{quiet});
 }
 return <section className="prompt-card-strip" aria-label={label||(field==='prompt'?'本次正面卡片':'本次负面卡片')}>
  <header data-character-role="rack"><span>{label||'本次使用的卡片'}</span><div><button type="button" onMouseDown={e=>e.preventDefault()} disabled={!canSave||saving} onClick={onSave}><Scissors size={12}/>选区存为卡片</button><button type="button" ref={toggle} aria-expanded={open} aria-keyshortcuts={open?'Escape':undefined} onClick={()=>setOpen(v=>!v)}><Plus size={12}/>{open?'收起卡片':'添加卡片'}</button></div></header>
  <div className={cards.length?'prompt-card-rack':'prompt-card-rack empty-rack'}>
   {cards.map((card,i)=>{
    const live=entriesById.get(card.presetId),face={...card,cover:live?.cover||''};
    const expanded=reviewId===card.instanceId;
    const openReview=e=>expanded?closeReview():review(card.instanceId,e.currentTarget);
    return <div className={`hanging-card-slot${card.detached?' detached':''}`} style={{'--card-tilt':`${[-2,1.5,-1,2][i%4]}deg`}} key={card.instanceId}>
     <button type="button" className="hanging-card-frame" aria-label={`编辑已用卡片 ${card.title}`} aria-expanded={expanded} title={`${card.title} · 查看本次文字和卡库版本`} onClick={openReview}><Face entry={face}/><span className="hanging-card-title">{card.title}</span></button>
     <span className="card-hanger" aria-hidden="true"/>
     <button className="unhook-card" type="button" aria-label={`移除卡片 ${card.title}`} title={card.detached?'仅解除关联，保留提示词':card.edited?'查看改写后再移除':'移除卡片和对应文字（Ctrl / ⌘ + Z 可撤销）'} onClick={e=>remove(card,false,e.currentTarget)}><X size={11}/></button>
     <button type="button" className="card-span-status" aria-expanded={expanded} onClick={openReview}><CardStatus card={card} entry={live}/></button>
    </div>;
   })}
   {!cards.length&&<p><ImageIcon size={18}/>把喜欢的卡片挂上来，组合这一次的画面。</p>}
  </div>
  {reviewed&&<PromptCardReview key={reviewed.instanceId} card={reviewed} entry={entriesById.get(reviewed.presetId)} paused={paused}
   loading={loading} error={error} onClose={closeReview} onChange={action=>apply(reviewed,action)}
   onEdit={card=>{setReviewId(null);onEdit(card);}} onRemove={()=>{setReviewId(null);onRemove(field,reviewed.instanceId);}}/>}
  {open&&<div className="quick-card-window" role="region" aria-label="快捷卡片" ref={quickPanel} onKeyDown={e=>{if(e.key!=='Escape'||e.defaultPrevented||e.nativeEvent?.isComposing)return;e.preventDefault();e.stopPropagation();if(filtering&&query&&e.target.matches?.('input')){setQuery('');return;}closeQuick();}}>
   <header><strong>常用卡片</strong><div><button type="button" aria-label="筛选常用卡片" aria-expanded={filtering} onClick={()=>{const next=!filtering;setFiltering(next);setQuery('');if(next)requestAnimationFrame(()=>quickPanel.current?.querySelector('.quick-card-search input')?.focus());}}><Search size={12}/></button><button type="button" onClick={()=>{setOpen(false);onLibrary(field);}}>更多<ChevronRight size={12}/></button><button type="button" aria-label="关闭快捷卡片" title="关闭（Esc）" onClick={closeQuick}><X size={13}/></button></div></header>
   {filtering&&<label className="quick-card-search"><Search size={12}/><input aria-label="搜索快捷卡片" placeholder="名称、分类或标签" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
   {error?<p className="field-error">{error}</p>:loading&&!entries.length?<p className="hint">正在读取卡片…</p>:shown.length?<div className="quick-card-rack">{shown.map((entry,i)=>{const used=cards.find(c=>!c.detached&&c.presetId===entry.id);return <button type="button" className={used?'quick-card selected':'quick-card'} style={{'--card-tilt':`${i%2?1:-1}deg`}} key={entry.id} aria-label={`使用卡片 ${entry.title}`} aria-pressed={!!used} title={`${entry.title} · ${entry.category||'其他'}`} onClick={()=>used?remove(used,true):onPick(entry,field)}><Face entry={entry}/><span>{entry.title}</span>{used&&<i><Check size={12}/></i>}</button>;})}</div>:<p className="quick-card-empty">{query?'没有匹配的卡片。':'还没有卡片；点击“更多”新建，或从 Prompt 选区保存。'}</p>}
   
  </div>}
 </section>;
}

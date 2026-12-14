import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {Check,ChevronLeft,ChevronRight,FolderPlus,History,Lock,MapPin,Undo2,X} from 'lucide-react';
import {pickMarks,pickRatings,pickShortcut,visiblePicks} from '../lib/pick.mjs';
import {PickVisibility} from './PickBar';
import PickSource from './PickSource';
import PickList from './PickList';
import ComparisonViewer from './ComparisonViewer';
import ResultThumbnail from './ResultThumbnail';
import './pick.css';

function Rounds({picks,onReturn}){
 const [name,setName]=useState('');
 async function create(event){
  event.preventDefault();
  if(await picks.change('create',{name})){picks.setRoundOnly(true);onReturn();}
 }
 async function resume(sessionId){
  if(await picks.change('resume',{sessionId})){picks.setRoundOnly(true);onReturn();}
 }
 return <div className="pick-scroll pick-rounds">
  {picks.session?<section>
   <h2>{picks.session.name}</h2>
   <p>之后生成的图片会加入本轮。结束后保留清单、系列和待修标记，可随时继续。</p>
   <div className="pick-tools"><button type="button" className="pick-main" onClick={onReturn}>返回本轮</button>
    <button type="button" disabled={picks.busy} onClick={()=>picks.change('end')}>结束本轮</button>
   </div>
  </section>:<section>
   <h2>新建本轮</h2>
   <p>为这次创作起个名字。之后的成图会自动加入，也可以从生成图库归入旧图。</p>
   <form onSubmit={create}>
    <input aria-label="本轮名称" required placeholder="本轮名称" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
    <button type="submit" className="pick-main" disabled={!name.trim()||picks.busy}><FolderPlus size={15}/>开始本轮</button>
   </form>
  </section>}
  {picks.sessions.some(s=>s.endedAt)&&<section><h3>已结束的会话</h3>
   {picks.activeId&&<p>结束本轮后可继续其他会话。</p>}
   {picks.sessions.filter(s=>s.endedAt).map(s=><div key={s.id} className="pick-round">
    <div><strong>{s.name}</strong><small>{new Date(s.createdAt).toLocaleString('zh-CN')} · {s.count} 张，入选 {s.picked} 张</small></div>
    <button type="button" aria-label={'继续 '+s.name} disabled={!!picks.activeId||picks.busy} onClick={()=>resume(s.id)}>继续</button>
   </div>)}
  </section>}
 </div>;
}

function Repair({row,picks,onDone,onEdit}){
 const [point,setPoint]=useState(row.repair||{x:.5,y:.5,note:''});
 const save=async edit=>{
  if(await picks.change('patch',{key:row.key,repair:point})){
   if(edit)onEdit({...row,repair:point});else onDone();
  }
 };
 function locate(event){
  if(!event.detail)return;
  const bounds=event.currentTarget.getBoundingClientRect();
  const unit=v=>Math.min(1,Math.max(0,v));
  setPoint({...point,x:unit((event.clientX-bounds.left)/bounds.width),y:unit((event.clientY-bounds.top)/bounds.height)});
 }
 function nudge(event){
  const moves={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  const delta=moves[event.key];
  if(!delta||event.ctrlKey||event.metaKey||event.altKey)return;
  event.preventDefault();
  setPoint({...point,x:Math.min(1,Math.max(0,point.x+delta[0]/100)),y:Math.min(1,Math.max(0,point.y+delta[1]/100))});
 }
 return <div className="pick-repair pick-scroll">
  <div className="pick-tools">
   <button type="button" onClick={onDone}>返回挑片</button>
   <span>点击原图定位或用方向键微调 · {Math.round(point.x*100)}%, {Math.round(point.y*100)}%</span>
  </div>
  <button type="button" className="pick-spot" onKeyDown={nudge} aria-label="标出待修位置" onClick={locate}>
   <img src={row.url} alt="待修原图" draggable="false"/>
   <i style={{left:point.x*100+'%',top:point.y*100+'%'}}/>
  </button>
  <div className="pick-tools">
   <input maxLength={200} placeholder="例如：右手小指与袖口交界" aria-label="待修说明" value={point.note} onChange={e=>setPoint({...point,note:e.target.value})}/>
   <button type="button" className="pick-main" disabled={picks.busy} onClick={()=>save(false)}>保存待修</button>
   {onEdit&&<button type="button" disabled={picks.busy} onClick={()=>save(true)}>保存并打开修图工坊</button>}
   {row.repair&&<button type="button" disabled={picks.busy} onClick={async()=>{if(await picks.change('patch',{key:row.key,repair:null}))onDone();}}>清除待修</button>}
  </div>
  <small>标记只记录位置。进入修图工坊后，请按需要绘制蒙版。</small>
 </div>;
}

function Filmstrip({rows,current,onChange}){
 const active=useRef(null);
 useLayoutEffect(()=>{active.current?.scrollIntoView({block:'nearest',inline:'nearest'});},[current.key]);
 const start=Math.max(0,rows.indexOf(current)-12);
 return <div className="pick-strip" role="group" aria-label="本轮缩略图">
  {rows.slice(start,start+25).map(row=><button key={row.key} type="button" data-pick-key={row.key} aria-current={row===current}
   aria-label={row.label+' · '+pickMarks[row.mark]} ref={row===current?active:null} onClick={()=>onChange(row.key)}>
   <ResultThumbnail src={row.url} alt=""/><span>{row.position}{row.mark==='picked'?' ✓':row.mark==='hold'?' •':row.mark==='skip'?' ×':''}</span>
  </button>)}
 </div>;
}

function PickWorkspace({picks,onEdit,onSelect,onRestore}){
 const dialog=useRef(null),focus=useRef(null);
 const {session,rows,change,activeId}=picks;
 const [tab,setTab]=useState('review'),[mark,setMark]=useState(''),[rating,setRating]=useState('');
 const [currentKey,setCurrent]=useState(''),[pinnedKey,setPin]=useState(''),[locate,setLocate]=useState(null);
 const byKey=useMemo(()=>new Map(rows.map(row=>[row.key,row])),[rows]);
 const filtered=useMemo(()=>visiblePicks(rows,picks.privateKeys,mark,rating),[rows,picks.privateKeys,mark,rating]);
 const pinned=byKey.get(pinnedKey);
 const pin=picks.privateKeys.has(pinnedKey)||(rating&&pinned?.rating!==rating)?null:pinned;
 const movable=pin?filtered.filter(item=>item!==pin):filtered;
 const current=movable.find(row=>row.key===currentKey)||movable[0]||filtered[0];
 const visibleCount=filtered.filter(row=>row.mark==='picked').length;
 const close=()=>picks.setOpened(false);
 useLayoutEffect(()=>{
  const node=dialog.current,previous=document.activeElement;
  node.showModal();
  return ()=>{node.close();previous?.focus?.({preventScroll:true});};
 },[]);
 useEffect(()=>{
  setMark('');setRating('');setPin('');setLocate(null);
  try{setCurrent(sessionStorage.getItem('fx-pick-current-'+activeId)||'');}catch{setCurrent('');}
 },[activeId]);
 useEffect(()=>{
  if(current&&tab==='review'&&picks.loaded){
   try{sessionStorage.setItem('fx-pick-current-'+activeId,current.key);}catch{}
  }
 },[activeId,current?.key,tab,picks.loaded]);
 useLayoutEffect(()=>{
  if(tab==='review'&&picks.loaded)focus.current?.focus({preventScroll:true});
 },[tab,activeId,picks.loaded]);
 function view(key){
  setMark('');setRating('');setPin('');setLocate(null);
  setCurrent(key);setTab('review');
 }
 function navigate(delta){
  if(!movable.length)return;
  const at=movable.indexOf(current);
  setCurrent(movable[(at+delta+movable.length)%movable.length].key);
 }
 function markCurrent(value){
  if(!current||!picks.ready||!picks.loaded)return;
  void change('patch',{key:current.key,mark:value});
 }
 function shortcut(event){
  if(!session||tab!=='review'||!current||!picks.ready||!picks.loaded||document.documentElement.dataset.fxShield==='on')return;
  if(event.target.closest('dialog')!==dialog.current||!dialog.current.contains(document.activeElement))return;
  const action=pickShortcut(event);
  if(!action)return;
  event.preventDefault();event.stopPropagation();
  if(action==='ArrowLeft'||action==='ArrowRight')navigate(action==='ArrowLeft'?-1:1);
  else markCurrent(action);
 }
 function goSource(row=null){setLocate(row);setTab('source');}
 function exitTo(callback,row){close();callback(row.entry,row.image_index);}
 function edit(row){close();onEdit(row);}
 function chooseFilter(set,value){
  set(value);focus.current?.focus({preventScroll:true});
 }
 const available=!!session&&picks.ready;
 const mode=available?tab:'rounds';
 return <dialog className="pick-dialog" aria-label="本轮挑片" ref={dialog} onKeyDown={shortcut}
  onCancel={e=>{e.stopPropagation();e.preventDefault();if(mode==='repair')setTab('review');else close();}}>
  <div className="pick-header">
   <button type="button" aria-pressed={mode==='rounds'} onClick={()=>setTab('rounds')} title="新建、继续或结束本轮"><History size={15}/>会话</button>
   {available&&<>
    <strong title={session.name}>{session.name}</strong>
    <button type="button" ref={focus} aria-pressed={mode==='review'} onClick={()=>setTab('review')}>逐张挑片 · {rows.length}</button>
    <button type="button" aria-pressed={mode==='list'} onClick={()=>setTab('list')}>入选清单 · {session.order.length}</button>
    <button type="button" aria-pressed={mode==='source'} onClick={()=>goSource()}>归入历史图</button>
    <PickVisibility picks={picks}/>
   </>}
   <button type="button" className="pick-close" aria-label="关闭挑片" onClick={close}><X size={18}/></button>
  </div>
  {picks.error&&<div className="pick-tools pick-error" role="alert">{picks.error}<button type="button" onClick={picks.retry}>刷新挑片</button></div>}
  {!picks.ready?<p className="pick-blank">{picks.error?'本地清单暂不可用。':'正在读取创作会话…'}</p>:
   mode==='rounds'?<Rounds picks={picks} onReturn={()=>setTab('review')}/>:
   !picks.loaded?<p className="pick-blank">正在核对本轮原件…</p>:
   mode==='source'?<PickSource key={activeId} picks={picks} locate={locate} onDone={view}/>:
   mode==='list'?<PickList key={activeId} picks={picks} byKey={byKey} onView={view} initialSafeOnly={rating==='sfw'}/>:
   mode==='repair'&&current?.hasFile?<Repair key={current.key} row={current} picks={picks} onDone={()=>setTab('review')} onEdit={onEdit&&edit}/>:
   !rows.length?<div className="pick-blank"><p>本轮还没有作品。新成图会自动加入。</p><button type="button" className="pick-main" onClick={()=>goSource()}>从生成图库归入旧图</button></div>:
   <>
    <div className="pick-tools pick-filter">
     <select value={mark} aria-label="筛选挑片标记" onChange={e=>chooseFilter(setMark,e.target.value)}>
      <option value="">全部标记</option>{Object.entries(pickMarks).map(([value,label])=><option value={value} key={value}>{label}</option>)}
      <option value="repair">待修</option>
     </select>
     <select value={rating} aria-label="筛选内容分级" onChange={e=>chooseFilter(setRating,e.target.value)}>
      <option value="">全部分级</option>{Object.entries(pickRatings).map(([value,label])=><option value={value} key={value}>{label}</option>)}
     </select>
     <span>已选 {session.order.length} 张，当前筛选可见 {visibleCount} 张</span>
     <small role="status">{picks.busy?'正在保存…':picks.error?'请核对清单':'已保存到本机'}</small>
    </div>
    {current?<>
     <div className="pick-stage" data-current-pick={current.key}>
      <ComparisonViewer items={filtered} currentKey={current.key} pinnedKey={pin?.key||''} pinnedItem={pin} onPin={setPin} onChange={setCurrent}/>
     </div>
     <Filmstrip rows={filtered} current={current} onChange={key=>{if(pin?.key===key)setPin('');setCurrent(key);}}/>
     <div className="pick-tools pick-detail">
      <select aria-label="当前图人工分级" value={current.rating} onChange={e=>{void change('patch',{key:current.key,rating:e.target.value});focus.current?.focus({preventScroll:true});}}>
       {Object.entries(pickRatings).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
      <button type="button" aria-pressed={current.private} onClick={()=>change('patch',{key:current.key,private:!current.private})}>
       <Lock size={13}/>{current.private?'取消私密':'设为私密'}
      </button>
      {current.hasFile?<>
       <button type="button" aria-pressed={!!current.repair} title={current.repair?.note||'标记待修位置'} onClick={()=>setTab('repair')}><MapPin size={14}/>{current.repair?'查看待修':'待修'}</button>
       {onEdit&&<button type="button" onClick={()=>edit(current)}>修图工坊</button>}
       {onSelect&&<button type="button" onClick={()=>exitTo(onSelect,current)}>在画布查看</button>}
       {onRestore&&<button type="button" title="仅回填此图配方，不提交生成" onClick={()=>exitTo(onRestore,current)}>回填配方</button>}
      </>:<><span>原件缺失 · {current.filename} · {pickMarks[current.mark]}</span><button type="button" onClick={()=>goSource(current)}>重新定位</button></>}
     </div>
    </>:<div className="pick-blank">当前条件下没有可见的作品。</div>}
    <div className="pick-actions" aria-label="挑片操作" role="group">
     <button type="button" aria-label="上一张作品" disabled={movable.length<2} onClick={()=>navigate(-1)}><ChevronLeft size={19}/></button>
     {['hold','picked','skip','new'].map((value,i)=><button key={value} type="button" aria-pressed={current?.mark===value} data-clear={value==='new'?'':undefined} disabled={!current}
      title={value==='skip'?'只改变本轮标记，不删除文件':undefined} onClick={()=>markCurrent(value)}>
      <kbd>{(i+1)%4}</kbd>{value==='picked'&&current?.mark===value&&<Check size={13}/>}{value==='new'?'清除':pickMarks[value]}
     </button>)}
     <button type="button" disabled={!picks.canUndo||picks.busy} aria-label="撤销挑片标记" onClick={()=>{focus.current?.focus({preventScroll:true});void change('undo');}}><Undo2 size={15}/><span>撤销</span></button>
     <button type="button" aria-label="下一张作品" disabled={movable.length<2} onClick={()=>navigate(1)}><ChevronRight size={19}/></button>
    </div>
   </>}
 </dialog>;
}

export default function PickDialog(props){
 return props.picks?.opened?<PickWorkspace {...props}/>:null;
}

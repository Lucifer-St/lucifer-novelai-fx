import {useMemo,useState} from 'react';
import {ArrowDown,ArrowUp,Bookmark,Eye,ShieldCheck,X} from 'lucide-react';
import {pickOutput,pickRatings} from '../lib/pick.mjs';
import ResultThumbnail from './ResultThumbnail';
import ShareExport from './ShareExport';

function SeriesPreview({name,cover,items,onClose}){
 const [expanded,setExpanded]=useState('');
 const [limit,setLimit]=useState(60);
 const hero=items.find(row=>row.key===cover)||items[0];
 const focus=items.find(row=>row.key===expanded);
 return <div className="pick-scroll pick-preview">
  <div className="pick-tools">
   <button type="button" onClick={onClose}>返回清单</button>
   <span>本机预览 · {items.length} 张</span>
  </div>
  {focus?<button type="button" className="pick-expanded" onClick={()=>setExpanded('')} aria-label="返回系列预览">
   <img src={focus.url} alt={focus.label}/>
  </button>:<>
   <header>{hero?.hasFile&&<ResultThumbnail src={hero.url} alt="系列封面"/>}<h2>{name}</h2></header>
   <div className="pick-grid">
    {items.slice(0,limit).map((row,i)=><button key={row.key} type="button" disabled={!row.hasFile} onClick={()=>setExpanded(row.key)}>
     <ResultThumbnail src={row.url} alt={'系列第 '+(i+1)+' 张'}/><span>{i+1}</span>
    </button>)}
   </div>
   {items.length>limit&&<button type="button" onClick={()=>setLimit(limit+60)}>加载更多作品</button>}
  </>}
 </div>;
}

export default function PickList({picks,byKey,onView,initialSafeOnly}){
 const {session,change,busy}=picks;
 const [seriesId,setSeriesId]=useState(''),[name,setName]=useState('');
 const [preview,setPreview]=useState(false),[safeOnly,setSafeOnly]=useState(initialSafeOnly);
 const [limit,setLimit]=useState(60);
 const series=session.series.find(s=>s.id===seriesId);
 const {order,cover}=series||session;
 const targets=useMemo(()=>pickOutput(order,byKey,safeOnly),[order,byKey,safeOnly]);
 const missing=targets.some(row=>!row.hasFile);
 const limited=!!series||safeOnly;
 const keys=limited?targets.map(row=>row.key):order;
 async function save(event){
  event.preventDefault();
  if(await change('series',{name}))setName('');
 }
 if(preview)return <SeriesPreview name={series?.name||session.name} cover={cover} items={targets} onClose={()=>setPreview(false)}/>;
 return <div className="pick-scroll pick-list">
  <div className="pick-tools">
   <select aria-label="本地系列" value={seriesId} onChange={e=>{setSeriesId(e.target.value);setLimit(60);}}>
    <option value="">入选清单 · {session.order.length} 张</option>
    {session.series.map((s,i)=><option key={s.id} value={s.id}>{s.name} · {s.order.length} 张 · #{session.series.length-i}</option>)}
   </select>
   {!series&&<form onSubmit={save}>
    <input placeholder="系列名称" aria-label="系列名称" required maxLength={80} value={name} onChange={e=>setName(e.target.value)}/>
    <button type="submit" disabled={!order.length||busy||!name.trim()}><Bookmark size={14}/>保存本地系列</button>
   </form>}
  </div>
  <div className="pick-tools pick-output">
   <button type="button" aria-pressed={safeOnly} onClick={()=>setSafeOnly(v=>!v)}><ShieldCheck size={14}/>仅 SFW</button>
   <span>{targets.length} / {order.length} 张可预览及导出{safeOnly?' · 仅人工标为 SFW 的非私密图':' · 排除私密图，包含未分级图'}</span>
   <button type="button" disabled={!targets.length} onClick={()=>setPreview(true)}><Eye size={14}/>本机预览</button>
   <ShareExport key={targets.map(row=>row.key).join('|')} images={targets} disabled={busy||missing} label={'按序导出分享包 · '+targets.length}/>
  </div>
  {missing&&<p role="alert">有原件缺失，已暂停导出。请回到挑片重新定位。</p>}
  {!keys.length?<p className="pick-blank">{order.length?'当前分级下没有可导出的图片。':'在逐张挑片中按 2 入选。过滤和翻页不会改变这里的顺序。'}</p>:
  <ol aria-label="入选顺序">
   {keys.slice(0,limit).map((key,i)=>{
    const row=byKey.get(key);
    if(!row)return null;
    const hidden=picks.privateKeys.has(key);
    return <li key={key} data-pick-key={key}>
     <span className="pick-number">{i+1}</span>
     <button type="button" className="pick-list-image" disabled={hidden||safeOnly} title="回到逐张挑片" onClick={()=>onView(key)}>
      {hidden?'私密':<ResultThumbnail src={row.url} alt={'入选第 '+(i+1)+' 张'}/>}
     </button>
     <div><strong>{hidden?'已隐藏':row.label}</strong>
      {!hidden&&<small>{pickRatings[row.rating]}{row.private?' · 私密':''}{row.repair?' · 待修':''}{!row.hasFile?' · 原件缺失':''}</small>}
      {key===cover&&<small>封面</small>}
     </div>
     {!limited&&<div className="pick-sort">
      <button type="button" disabled={busy||!i} aria-label={'上移第 '+(i+1)+' 张'} onClick={()=>change('move',{key,index:i-1})}><ArrowUp size={15}/></button>
      <button type="button" disabled={busy||i===keys.length-1} aria-label={'下移第 '+(i+1)+' 张'} onClick={()=>change('move',{key,index:i+1})}><ArrowDown size={15}/></button>
      <button type="button" disabled={busy||key===cover||hidden} onClick={()=>change('cover',{key})}>{key===cover?'已设封面':'设为封面'}</button>
      <button type="button" disabled={busy} title="清除本轮入选标记，不删除文件或已存系列" aria-label={'移出第 '+(i+1)+' 张'} onClick={()=>change('patch',{key,mark:'new'})}><X size={15}/></button>
     </div>}
    </li>;
   })}
  </ol>}
  {keys.length>limit&&<button type="button" onClick={()=>setLimit(limit+60)}>加载更多入选图 · {limit} / {keys.length}</button>}
 </div>;
}

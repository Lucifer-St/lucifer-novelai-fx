import {imageSeed} from '../../shared/image-seed.mjs';
import {saveBlob} from '../lib/platform.mjs';
import {LibraryConfirmDialog,LibraryGroupControls,LibraryTrashControls,useLibraryCleanup} from './LibraryCleanupControls';
import {useEffect,useRef,useState} from 'react';
import {zipSync,strToU8} from 'fflate';
import {api,downloadData} from '../lib/api.mjs';
import ResultThumbnail from './ResultThumbnail';
import {ComparisonLightbox} from './ComparisonViewer';
import ComparisonChanges from './ComparisonChanges';
import {imageDifferences} from '../lib/compare-images.mjs';
import {exportImage} from '../lib/share-export.mjs';
import ShareExport from './ShareExport';
import PickBar from './PickBar';
import './generated-library.css';
export {imageDifferences};

const keyOf=item=>`${item.result_id}:${item.image_index}`;
const describe=value=>value===undefined||value===null||value===''?'未知':String(value);

const BLANK_FILTERS={q:'',seed:'',from:'',to:'',model:'',mode:'',favorite:false};
const MODE_LABEL={generate:'文生图',img2img:'图生图',infill:'局部重绘'};
const NARROW='(max-width:900px)';
const titleOf=item=>item.filename||`${item.result_id}-${item.image_index+1}`;
const shortModel=model=>String(model||'未知模型').replace(/^nai-diffusion-/,'V').replace(/-/g,' ');
const timeOf=item=>item.created_at?.slice(11,16)||'';
const isNarrow=()=>typeof window!=='undefined'&&window.matchMedia?.(NARROW).matches;
const advancedCount=filters=>['seed','from','to','model','mode'].filter(key=>String(filters[key]||'').trim()).length;

// Move focus between visible cards by their painted position so headings/rows of different length still work.
function moveCardFocus(event,grid){
 const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'];if(!keys.includes(event.key)||!grid)return;
 const cards=[...grid.querySelectorAll('.gl-card-open')],index=cards.indexOf(event.currentTarget);if(index<0)return;
 let next=index;
 if(event.key==='ArrowLeft')next=index-1;else if(event.key==='ArrowRight')next=index+1;else if(event.key==='Home')next=0;else if(event.key==='End')next=cards.length-1;
 else{const here=cards[index].getBoundingClientRect(),cx=here.left+here.width/2,down=event.key==='ArrowDown';
  const rows=cards.map((card,i)=>({i,r:card.getBoundingClientRect()})).filter(({r})=>down?r.top>here.bottom-2:r.bottom<here.top+2);
  if(rows.length){const edge=down?Math.min(...rows.map(x=>x.r.top)):Math.max(...rows.map(x=>x.r.top));const row=rows.filter(x=>Math.abs(x.r.top-edge)<2);next=row.sort((a,b)=>Math.abs(a.r.left+a.r.width/2-cx)-Math.abs(b.r.left+b.r.width/2-cx))[0].i;}}
 next=Math.max(0,Math.min(cards.length-1,next));event.preventDefault();cards[next].focus();cards[next].scrollIntoView({block:'nearest'});
}

export default function GeneratedLibraryPanel({onSelect,onRestore,onEdit,onError,onChanged,picks}){
 const [draft,setDraft]=useState(BLANK_FILTERS);
 const [filters,setFilters]=useState(draft),[records,setItems]=useState([]),[cursor,setCursor]=useState(null),[checkedKeys,setSelected]=useState([]),[pair,setComparison]=useState([]),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false),[keepMetadata,setKeepMetadata]=useState(false),[status,setStatus]=useState(null),[notice,setNotice]=useState('');
 const [groupBy,setGroupBy]=useState('date'),[groupValue,setGroupValue]=useState(''),[cleanupRevision,setCleanupRevision]=useState(0);
 const [drawer,setDrawer]=useState(''),[snapshot,setActive]=useState(null),[view,setView]=useState('grid'),[compareOpen,setCompareOpen]=useState(false),[tagDraft,setTagDraft]=useState('');
 const [viewer,setViewer]=useState(null);
 const selectedItems=useRef(new Map());
 // Only this transient checklist can reach cleanup. Session picks never enter it.
 const visible=key=>picks?.ready&&!picks.privateKeys.has(key);
 const items=records.filter(item=>visible(keyOf(item)));
 const active=snapshot&&visible(keyOf(snapshot))?snapshot:null;
 const comparison=pair.filter(item=>visible(keyOf(item)));
 const selected=checkedKeys.filter(visible);
 const visibleRef=useRef(visible);visibleRef.current=visible;
 useEffect(()=>{
  setSelected(keys=>keys.filter(visible));
  setComparison(rows=>rows.filter(item=>visible(keyOf(item))));
  setActive(row=>row&&visible(keyOf(row))?row:null);
 },[picks?.ready,picks?.privateKeys]);
 useEffect(()=>{setViewer(null);},[picks?.ready,picks?.revealed]);
 const current=new Map([...selectedItems.current,...items.map(item=>[keyOf(item),item])]);
 const targets=selected.map(key=>current.get(key)).filter(Boolean);
 const incomplete=targets.length!==selected.length;
 const privateSelection=selected.some(key=>picks?.allPrivateKeys.has(key));
 const generation=useRef(0),annotationsPicker=useRef(null),gridRef=useRef(null),detailRef=useRef(null),tagListRef=useRef(null),filterToggle=useRef(null),manageToggle=useRef(null);
 const report=error=>onError?.(error?.message||String(error));
 async function refreshStatus(quiet=false){try{setStatus(await api('/api/generated-library/status'));}catch(error){if(!quiet)report(error);}}
 async function indexAction(action){try{await api(`/api/generated-library/${action}`,{method:'POST',body:{}});await refreshStatus();if(action==='rebuild'){setItems([]);setCursor(null);setNotice('正在重新建立查询索引；收藏与手工标签保留。');}}catch(error){report(error);}}
 async function exportAnnotations(){try{await downloadData(await api('/api/generated-library/annotations'),`Lucifer-FX-图库收藏标签-${new Date().toISOString().slice(0,10)}.json`);setNotice('图库收藏与标签备份已导出。');}catch(error){report(error);}}
 async function importAnnotations(file){if(!file)return;try{if(file.size>8*1024*1024)throw Error('图库注释备份不能超过 8 MiB');const bundle=JSON.parse(await file.text());const result=await api('/api/generated-library/annotations',{method:'POST',body:bundle});setNotice(`已合并 ${result.imported} 条图库收藏与标签；原始图片未改动。`);setSelected([]);await load(filters);}catch(error){report(error);}}
 async function load(nextFilters=filters,nextCursor=null,append=false){const token=++generation.current;setLoading(true);
  try{const params=new URLSearchParams({limit:'40',groupBy,groupValue});for(const [key,value] of Object.entries(nextFilters))if(value)params.set(key,key==='favorite'?'1':value);if(nextCursor)params.set('cursor',nextCursor);
   const data=await api(`/api/generated-library?${params}`);if(token!==generation.current)return;
   setItems(previous=>append?[...previous,...data.items.filter(item=>!previous.some(old=>keyOf(old)===keyOf(item)))]:data.items);
   setCursor(data.nextCursor||null);setStatus(data.index||null);
  }catch(error){if(token===generation.current)report(error);}finally{if(token===generation.current)setLoading(false);}
 }
 useEffect(()=>{load(filters);return()=>{generation.current++;};},[filters,groupBy,groupValue]);
 useEffect(()=>{const timer=setInterval(()=>{void refreshStatus(true);},2000);return()=>clearInterval(timer);},[]);
 // Keep the detail snapshot in sync with refreshed rows; it survives filters that hide the row.
 useEffect(()=>{setActive(current=>current&&(records.find(item=>keyOf(item)===keyOf(current))||current));},[records]);
 const resetCleanup=()=>{setSelected([]);setComparison([]);setActive(null);setView('grid');setCleanupRevision(n=>n+1);load(filters);onChanged?.();};
 const cleanup=useLibraryCleanup({filters,groupBy,selected,onSelect:rows=>{selectedItems.current=new Map(rows.map(row=>[keyOf(row),row]));setSelected(rows.map(keyOf).filter(visible));},onRefresh:resetCleanup,onError,revision:cleanupRevision});
 const patch=(field,value)=>setDraft(current=>({...current,[field]:value}));
 const apply=next=>{setSelected([]);setFilters({...next});};
 const checked=item=>selected.includes(keyOf(item));
 const compared=item=>comparison.some(entry=>keyOf(entry)===keyOf(item));
 const toggle=item=>setSelected(previous=>previous.includes(keyOf(item))?previous.filter(key=>key!==keyOf(item)):[...previous,keyOf(item)]);
 async function updateAnnotation(item,change){try{const result=await api('/api/generated-library/annotation',{method:'PATCH',body:{id:item.result_id,index:item.image_index,...change}});const merge=current=>keyOf(current)===keyOf(item)?{...current,favorite:result.favorite,tags:result.tags}:current;setItems(previous=>previous.map(merge));setActive(current=>current&&merge(current));setCleanupRevision(n=>n+1);return true;}catch(error){report(error);return false;}}
 async function open(item,action){
  try{
   const index=item.image_index;
   const detail=await api('/api/generated-library/item?id='+encodeURIComponent(item.result_id)+'&index='+index);
   if(!visibleRef.current(keyOf(item)))return;
   const entry=detail?.entry;
   if(!entry||entry.id!==item.result_id||detail.image_index!==index)throw Error('原始历史记录不可读取，无法回填参数。');
   // Older indexes can repeat the request seed for siblings. Trust that
   // fallback only for image zero, after checking the image and its filename.
   const image=entry.images?.[index];
   const seed=imageSeed(image,index,detail.seed);
   const restored=image&&seed!==null
    ? {...entry,images:entry.images.map((im,i)=>i===index?{...im,seed}:im)}
    : entry;
   if(action==='restore')onRestore?.(restored,index,detail);
   else onSelect?.(restored,index,detail);
  }catch(error){report(error);}
 }
 async function compare(item){try{const detail=await api(`/api/generated-library/item?id=${encodeURIComponent(item.result_id)}&index=${item.image_index}`);if(!visibleRef.current(keyOf(item)))return;
  if(!detail||keyOf(item)!==keyOf(detail))throw Error('对照所需的原始记录不可用。');
  setComparison(previous=>previous.some(entry=>keyOf(entry)===keyOf(detail))?previous.filter(entry=>keyOf(entry)!==keyOf(detail)):[...previous.slice(-1),detail]);}catch(error){report(error);}}
 function showDetail(item){setActive(item);setTagDraft('');setView('detail');if(isNarrow())requestAnimationFrame(()=>{const node=detailRef.current;node?.focus({preventScroll:true});node?.scrollIntoView({block:'start'});});}
 function backToGrid(){setView('grid');const key=active&&keyOf(active);requestAnimationFrame(()=>{const card=key&&gridRef.current?.querySelector(`[data-library-key="${CSS.escape(key)}"] .gl-card-open`);(card||gridRef.current?.querySelector('.gl-card-open'))?.focus();});}
 function toggleDrawer(name){setDrawer(current=>current===name?'':name);}
 function closeDrawer(event){if(event.key!=='Escape'||!drawer||event.nativeEvent.isComposing)return;if(event.target.closest('dialog')!==event.currentTarget.closest('dialog'))return;event.preventDefault();event.stopPropagation();const back=drawer==='filter'?filterToggle.current:manageToggle.current;setDrawer('');back?.focus();}
 async function addTags(){if(!active)return;const additions=tagDraft.split(/[，,]/).map(x=>x.trim()).filter(Boolean);if(!additions.length)return;const next=[...new Set([...(active.tags||[]),...additions])];if(next.length===(active.tags||[]).length){setTagDraft('');setNotice('这些标签已经存在。');return;}if(await updateAnnotation(active,{tags:next}))setTagDraft('');}
 async function removeTag(tag,index){if(!active)return;if(await updateAnnotation(active,{tags:(active.tags||[]).filter(x=>x!==tag)}))requestAnimationFrame(()=>{const buttons=tagListRef.current?.querySelectorAll('button');const target=buttons?.[Math.min(index,buttons.length-1)];(target||tagListRef.current?.parentElement?.querySelector('input'))?.focus();});}
 async function addToRound(){
  if(await picks.add(targets)){
   setSelected(previous=>previous.filter(key=>!selected.includes(key)));
   setNotice('已加入本轮，已清除这些图片的临时勾选。');
  }
 }
 async function exportSelected(){if(!targets.length||incomplete)return;
  if(targets.length>40){report(Error('单次最多导出 40 张，请分批选择。'));return;}
  const keep=keepMetadata;
  setBusy(true);setNotice('正在从本机读取所选图片…');
  try{const files={},manifest=[];let bytesTotal=0;
   for(const item of targets){const blob=await exportImage(item,keep);
    const bytes=new Uint8Array(await blob.arrayBuffer());bytesTotal+=bytes.byteLength;if(bytesTotal>160*1024*1024)throw Error('本批图片超过 160 MiB，请缩小批次后导出。');
    const extension=blob.type==='image/png'?'.png':blob.type==='image/jpeg'?'.jpg':blob.type==='image/webp'?'.webp':item.filename.match(/\.(png|jpe?g|webp)$/i)?.[0]||'.png';
    const filename=`${item.result_id}-${item.image_index+1}${extension}`;files[filename]=bytes;manifest.push({file:filename,id:item.result_id,index:item.image_index,metadata:keep?'keep':'strip'});
   }
   files['manifest.json']=strToU8(JSON.stringify({format:'lucifer-fx-generated-library-export',version:1,images:manifest},null,2));
   if(document.documentElement.dataset.fxShield==='on'||!selected.every(key=>visibleRef.current(key)))throw Error('显示范围已变化，请重新选择后导出。');
   await saveBlob(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),`Lucifer-FX-图库-${new Date().toISOString().replace(/[:.]/g,'-')}.zip`);
   setNotice(`已导出 ${targets.length} 张图片。`);
  }catch(error){report(error);setNotice('导出未完成，原图未改动。');}finally{setBusy(false);}
 }
 const left=comparison[0],right=comparison[1],differences=left&&right?imageDifferences(left,right):[];
 const viewerItems=viewer?[...new Map([...items,...comparison,...(active?[active]:[])].map(item=>[keyOf(item),{
  key:keyOf(item),url:item.hasFile?item.url:'',label:titleOf(item),detail:item,
 }])).values()]:[];
 const filterCount=advancedCount(filters),models=[...new Set(items.map(item=>item.model).filter(Boolean))];
 const parameters=active?.metadata?.parameters||{};
 const statusText=status&&<>{status.running?`正在建立索引 ${status.scanned}/${status.total}`:`已索引 ${status.indexed} 张`}{status.broken?` · ${status.broken} 条记录损坏`:''}{status.missing?` · ${status.missing} 张原件缺失`:''}{status.duplicates?` · ${status.duplicates} 个重复文件名`:''}</>;
 return <section className="generated-library" aria-label="生成图库" onKeyDown={closeDrawer}>
  <header className="gl-header"><div><h3>生成图库</h3><p>搜索历史图片与真实参数；收藏和手工标签保存在本机。</p></div><div className="gl-header-actions">{status&&<small>{statusText}</small>}<button type="button" onClick={()=>{setItems([]);load(filters);}}>刷新</button></div></header>
  <form className="gl-search" onSubmit={event=>{event.preventDefault();apply(draft);}}>
   <div className="gl-toolbar" role="search">
    <input type="search" className="gl-search-input" aria-label="图库搜索" data-library-focus-fallback value={draft.q} onChange={event=>patch('q',event.target.value)} placeholder="搜索 prompt、手工标签、文件名，回车查找"/>
    <button type="button" className="gl-toggle" aria-pressed={draft.favorite} onClick={()=>{const next={...draft,favorite:!draft.favorite};setDraft(next);apply(next);}}>{draft.favorite?'★':'☆'} 仅收藏</button>
    <button type="button" ref={filterToggle} className="gl-toggle" aria-expanded={drawer==='filter'} aria-controls="gl-filter-drawer" onClick={()=>toggleDrawer('filter')}>筛选{filterCount?` (${filterCount})`:''} {drawer==='filter'?'▴':'▾'}</button>
    <button type="button" ref={manageToggle} className="gl-toggle" aria-expanded={drawer==='manage'} aria-controls="gl-manage-drawer" onClick={()=>toggleDrawer('manage')}>管理与回收站 {drawer==='manage'?'▴':'▾'}</button>
    <button type="submit" className="primary" disabled={loading}>搜索</button>
   </div>
   <div id="gl-filter-drawer" className="gl-drawer gl-filter-drawer" hidden={drawer!=='filter'}>
    <label>Seed<input aria-label="图库 Seed" inputMode="numeric" value={draft.seed} onChange={event=>patch('seed',event.target.value)} placeholder="精确查询"/></label>
    <label>起始日期<input aria-label="图库起始日期" type="date" value={draft.from} onChange={event=>patch('from',event.target.value)}/></label>
    <label>截止日期<input aria-label="图库截止日期" type="date" value={draft.to} onChange={event=>patch('to',event.target.value)}/></label>
    <label>模型<input aria-label="图库模型" list="gl-model-options" value={draft.model} onChange={event=>patch('model',event.target.value)} placeholder="模型 ID"/><datalist id="gl-model-options">{models.map(model=><option key={model} value={model}/>)}</datalist></label>
    <label>模式<select aria-label="图库模式" value={draft.mode} onChange={event=>patch('mode',event.target.value)}><option value="">全部</option><option value="generate">文生图</option><option value="img2img">图生图</option><option value="infill">局部重绘</option></select></label>
    <div className="gl-drawer-actions"><button type="submit" className="primary" disabled={loading}>应用筛选</button><button type="button" onClick={()=>{const next={...BLANK_FILTERS,q:draft.q,favorite:draft.favorite};setDraft(next);apply(next);}}>清空筛选</button></div>
   </div>
  </form>
  <div id="gl-manage-drawer" className="gl-drawer gl-manage-drawer" hidden={drawer!=='manage'}>
   <section><h4>收藏与标签备份</h4><p>只导出或合并本机收藏和手工标签，不改动原始图片。</p><div className="gl-row"><button type="button" onClick={exportAnnotations}>备份收藏 / 标签</button><button type="button" onClick={()=>annotationsPicker.current?.click()}>导入收藏 / 标签</button><input ref={annotationsPicker} hidden type="file" accept="application/json,.json" onChange={event=>{void importAnnotations(event.target.files?.[0]);event.target.value='';}}/></div></section>
   <section><h4>查询索引</h4><p>{statusText||'正在读取索引状态…'}。重建会保留收藏与手工标签。</p><div className="gl-row"><button type="button" onClick={()=>indexAction(status?.paused?'resume':'pause')} disabled={!status?.running}>{status?.paused?'继续索引':'暂停索引'}</button><button type="button" onClick={()=>indexAction('rebuild')}>重建索引</button></div></section>
   <LibraryTrashControls cleanup={cleanup}/>
  </div>
  <PickBar picks={picks} gallery items={items} active={active}/>
  <div className="gl-viewbar"><LibraryGroupControls cleanup={cleanup} groupBy={groupBy} groupValue={groupValue} onGroup={(by,value)=>{setGroupBy(by);setGroupValue(value);setSelected([]);}}/><small>已载入 {items.length} 张{cursor?' · 还有更早图片':''}</small></div>
  {!!selected.length&&<div className="gl-batch-bar" role="region" aria-label="批量操作">
   <span className="gl-batch-count">临时勾选 · <span>{selected.length} 张已选</span></span>
   <button type="button" onClick={()=>setSelected([])}>清空选择</button>
   {picks?.activeId&&<button type="button" disabled={busy||picks.busy||incomplete} onClick={addToRound}>勾选图加入本轮</button>}
   <ShareExport key={selected.join('|')+'-'+privateSelection} images={targets} disabled={busy||incomplete||privateSelection}/>
   {privateSelection&&<small>对外导出请先移除私密图片</small>}
   <details className="gl-backup">
    <summary>图库备份 · 含内部 ID 和清单</summary>
    <label><input type="checkbox" checked={keepMetadata} onChange={event=>setKeepMetadata(event.target.checked)}/>导出时保留图片参数</label>
    <button type="button" disabled={busy||incomplete} onClick={exportSelected}>批量导出 ZIP</button>
   </details>
   <button type="button" className="danger" disabled={busy||cleanup.busy} onClick={cleanup.inspect}>批量删除…</button>
  </div>}
  {(notice||cleanup.notice)&&<p role="status" className="generated-library-notice">{[notice,cleanup.notice].filter(Boolean).join(' ')}</p>}
  {status?.lastError&&<p className="generated-library-warning">索引提示：{status.lastError}</p>}
  {!!comparison.length&&<section className="gl-compare" aria-label="两图对照">
   <div className="gl-compare-bar">{[0,1].map(slot=>{const item=comparison[slot];return item?<div className="gl-compare-slot" key={keyOf(item)}>{item.hasFile&&item.url?<ResultThumbnail src={item.url} alt=""/>:<span className="gl-compare-missing"/>}<span><strong>{slot?'右':'左'} · {titleOf(item)}</strong><small>Seed {describe(item.seed)} · {item.model||'未知模型'}</small></span><button type="button" className="gl-icon" aria-label={`移出对照 ${titleOf(item)}`} onClick={()=>setComparison(list=>list.filter(entry=>keyOf(entry)!==keyOf(item)))}>×</button></div>:<div className="gl-compare-slot is-empty" key={'empty'+slot}><span><strong>{slot?'右':'左'} · 空位</strong><small>在图片上点「对比」加入</small></span></div>;})}
    <span className="gl-compare-summary">{left&&right?`${differences.length} 处参数或提示词差异`:`已选 ${comparison.length} / 2`}</span>
    <div className="gl-row">
     <button type="button" className="primary" disabled={!right} onClick={()=>setViewer({current:keyOf(right),pin:keyOf(left)})}>大图对照</button>
     <button type="button" aria-expanded={compareOpen} aria-controls="gl-compare-body" disabled={!left} onClick={()=>setCompareOpen(v=>!v)}>{compareOpen?'收起对照 ▴':'展开对照 ▾'}</button><button type="button" onClick={()=>{setComparison([]);setCompareOpen(false);}}>清空对照</button></div></div>
   <div id="gl-compare-body" className="gl-compare-body" hidden={!compareOpen}>
    {compareOpen&&left&&right&&<div className="generated-library-differences"><ComparisonChanges key={keyOf(left)+'|'+keyOf(right)} rows={differences}/></div>}
    {!right&&<p>再选择一张图片即可查看差异。</p>}
   </div>
  </section>}
  {viewer&&visible(viewer.current)&&(!viewer.pin||visible(viewer.pin))&&<ComparisonLightbox items={viewerItems} initialKey={viewer.current} initialPin={viewer.pin} onClose={()=>setViewer(null)}/>}
  <div className="gl-split" data-view={active?view:'grid'}>
   <div className="gl-grid-pane">
    <div className="generated-library-grid" ref={gridRef}>{items.map((item,position)=>{const key=keyOf(item),name=titleOf(item),isActive=active&&keyOf(active)===key,isCompared=compared(item);return <div className="library-group-item" key={key}>{groupBy==='date'&&(position===0||items[position-1].created_at.slice(0,10)!==item.created_at.slice(0,10))&&<h4 className="library-date-heading">{item.created_at.slice(0,10)} UTC</h4>}<article data-library-key={key} className={`generated-library-card${isActive?' is-active':''}${checked(item)?' is-selected':''}`}>
     <button type="button" className="gl-card-open" aria-label={`查看详情 ${name}`} aria-current={isActive?'true':undefined} onClick={()=>showDetail(item)} onKeyDown={event=>moveCardFocus(event,gridRef.current)}><span className="generated-library-thumb">{item.hasFile&&item.url?<ResultThumbnail src={item.url} alt={item.prompt||item.filename}/>:<span>原件不可用</span>}</span></button>
     <label className="gl-card-check" title="临时勾选，可加入本轮、批量导出或清理"><input type="checkbox" aria-label={`选择 ${name}`} checked={checked(item)} onChange={()=>toggle(item)}/></label>
     <button type="button" className="gl-card-star" aria-pressed={!!item.favorite} aria-label={`${item.favorite?'取消收藏':'收藏'} ${name}`} onClick={()=>updateAnnotation(item,{favorite:!item.favorite})}>{item.favorite?'★':'☆'}</button>
     <div className="gl-card-foot"><span className="gl-card-meta"><strong>{shortModel(item.model)} · {timeOf(item)}</strong><small>Seed {describe(item.seed)}{item.tags?.length?` · ${item.tags.slice(0,2).join('/')}`:''}</small></span><button type="button" className="gl-card-compare" aria-pressed={isCompared} aria-label={`${isCompared?'移出对照':'加入对照'} ${name}`} onClick={()=>compare(item)}>{isCompared?'对比中':'对比'}</button></div>
    </article></div>;})}{!loading&&!items.length&&<p className="generated-library-empty">没有匹配的图片。首次打开时索引会在后台逐批建立，可稍后刷新。</p>}</div>
    {loading&&<p className="generated-library-loading">正在读取图库…</p>}{cursor&&<button type="button" className="generated-library-more" disabled={loading} onClick={()=>load(filters,cursor,true)}>加载更早图片</button>}
   </div>
   <aside className="gl-detail" aria-label="图片详情" ref={detailRef} tabIndex={-1} onKeyDown={event=>{if(event.key==='Escape'&&view==='detail'&&isNarrow()){event.preventDefault();event.stopPropagation();backToGrid();}}}>
    {!active?<p className="gl-detail-empty">点选一张图片，在这里查看大图、参数并编辑手工标签。</p>:<>
     <div className="gl-detail-head"><button type="button" className="gl-detail-back" onClick={backToGrid}>← 返回图库</button><h4 title={titleOf(active)}>{titleOf(active)}</h4><button type="button" className="gl-card-star" aria-pressed={!!active.favorite} aria-label={active.favorite?'取消收藏当前图片':'收藏当前图片'} onClick={()=>updateAnnotation(active,{favorite:!active.favorite})}>{active.favorite?'★':'☆'}</button></div>
     <div className="gl-detail-preview">{active.hasFile&&active.url?<img src={active.url} alt={active.prompt||active.filename}/>:<span>原件不可用</span>}</div>
     <div className="gl-detail-actions"><button type="button" className="primary" onClick={()=>open(active,'select')}>查看</button><button type="button" onClick={()=>open(active,'restore')}>回填</button>{onEdit&&<button type="button" disabled={!active.hasFile||!active.url} title="在修图工坊中打开（原图不会被改动）" onClick={()=>onEdit(active)}>修图</button>}<button type="button" aria-pressed={compared(active)} onClick={()=>compare(active)}>{compared(active)?'移出对照':'对比'}</button></div>
     <div className="gl-row">
      <button type="button" disabled={!active.hasFile||!active.url} onClick={()=>setViewer({current:keyOf(active)})}>看大图</button>
      <ShareExport key={keyOf(active)+'-'+picks.allPrivateKeys.has(keyOf(active))} image={active} disabled={!active.hasFile||!active.url||picks.allPrivateKeys.has(keyOf(active))}/>
     </div>
     <section className="gl-detail-section"><h5>手工标签 <small>回车添加，× 移除</small></h5><div className="gl-tag-chips" ref={tagListRef}>{(active.tags||[]).map((tag,index)=><span className="gl-tag-chip" key={tag}>{tag}<button type="button" aria-label={`移除标签 ${tag}`} onClick={()=>removeTag(tag,index)}>×</button></span>)}{!active.tags?.length&&<small>还没有手工标签</small>}</div>
      <div className="gl-row"><input aria-label={`手工标签 ${active.filename}`} value={tagDraft} onChange={event=>setTagDraft(event.target.value)} onKeyDown={event=>{if(event.nativeEvent.isComposing||event.keyCode===229)return;if(event.key==='Enter'){event.preventDefault();void addTags();}else if(event.key==='Backspace'&&!tagDraft){const buttons=tagListRef.current?.querySelectorAll('button');buttons?.[buttons.length-1]?.focus();}}} placeholder="新标签，逗号分隔"/><button type="button" disabled={!tagDraft.trim()} onClick={addTags}>添加</button></div></section>
     <section className="gl-detail-section"><h5>生成参数</h5><dl className="gl-meta">
      <div><dt>模型</dt><dd>{active.model||'未知'}</dd></div><div><dt>模式</dt><dd>{MODE_LABEL[active.mode]||active.mode||'未知'}</dd></div>
      <div><dt>尺寸</dt><dd>{parameters.width&&parameters.height?`${parameters.width} × ${parameters.height}`:'未知'}</dd></div><div><dt>Seed</dt><dd>{describe(active.seed)}</dd></div>
      <div><dt>Steps / CFG</dt><dd>{describe(parameters.steps)} · {describe(parameters.scale)}</dd></div><div><dt>采样器</dt><dd>{describe(parameters.sampler)}</dd></div>
      <div><dt>生成时间</dt><dd>{active.created_at?.slice(0,19).replace('T',' ')} UTC</dd></div></dl></section>
     <section className="gl-detail-section"><h5>正面提示词</h5><p className="gl-prompt">{active.prompt||active.final_prompt||'无提示词'}</p>{active.metadata?.negative_prompt&&<><h5>负面提示词</h5><p className="gl-prompt">{active.metadata.negative_prompt}</p></>}</section>
    </>}
   </aside>
  </div>
  <LibraryConfirmDialog request={cleanup.confirm} busy={cleanup.busy} onClose={cleanup.closeConfirm}/>
 </section>;
}

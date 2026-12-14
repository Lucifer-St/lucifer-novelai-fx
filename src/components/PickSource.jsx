import {useEffect,useState} from 'react';
import {Check,ChevronLeft,ChevronRight} from 'lucide-react';
import {api} from '../lib/api.mjs';
import {pickKey} from '../lib/pick.mjs';
import ResultThumbnail from './ResultThumbnail';

// Local staging is scoped to this dialog. The gallery's deletion selection
// is never accessed, even when users return to the gallery after adding images.
export default function PickSource({picks,locate,onDone}){
 const [draft,setDraft]=useState(locate?.filename||''),[query,setQuery]=useState(draft);
 const [pages,setPages]=useState(['']),[page,setPage]=useState(null),[error,setError]=useState('');
 const [pending,setPending]=useState(new Map());
 const [favorite,setFavorite]=useState(false);
 useEffect(()=>{
  const controller=new AbortController();
  const params=new URLSearchParams({q:query,cursor:pages.at(-1),limit:'40',favorite:favorite?'1':''});
  setPage(null);setError('');
  api('/api/generated-library?'+params,{signal:controller.signal})
   .then(data=>{if(!controller.signal.aborted)setPage(data);})
   .catch(e=>{if(!controller.signal.aborted)setError(e.message);});
  return ()=>controller.abort();
 },[query,pages,favorite]);
 const visible=(page?.items||[]).filter(item=>!picks.privateKeys.has(pickKey(item)));
 const fresh=visible.filter(row=>!picks.keys.has(pickKey(row)));
 const chosen=[...pending.values()].filter(row=>!picks.privateKeys.has(pickKey(row))&&!picks.keys.has(pickKey(row)));
 function stage(items,include){
  const updated=new Map(pending);
  for(const item of items)if(include)updated.set(pickKey(item),item);else updated.delete(pickKey(item));
  setPending(updated);
 }
 async function add(){
  if(await picks.add(chosen))onDone(pickKey(chosen[0]));
 }
 return <div className="pick-source pick-scroll">
  {locate&&<p>原件缺失 · {locate.filename}。将文件放回原位置后点击「重新检查」。也可从图库另选图片加入本轮，原占位与标记保留。
   <button type="button" onClick={async()=>{if(await picks.refresh())onDone(locate.key);}}>重新检查</button>
  </p>}
  <div className="pick-tools">
   <form onSubmit={e=>{e.preventDefault();setQuery(draft);setPages(['']);}}>
    <input type="search" aria-label="搜索可归入的历史图" placeholder="提示词、文件名、标签" maxLength={200} value={draft} onChange={e=>setDraft(e.target.value)}/>
    <button type="submit">搜索历史</button>
   </form>
   <button type="button" aria-pressed={favorite} onClick={()=>{setFavorite(!favorite);setPages(['']);}}>仅收藏</button>
   <button type="button" disabled={!fresh.length} onClick={()=>stage(fresh,true)}>选本页可见图 · {fresh.length}</button>
   <button type="button" disabled={!pending.size} onClick={()=>setPending(new Map())}>清空待加入</button>
   <button type="button" className="pick-main" disabled={!chosen.length||picks.busy} onClick={add}>加入本轮 · {chosen.length} 张</button>
  </div>
  <div className="pick-tools">
   <button type="button" aria-label="上一页历史" disabled={pages.length===1} onClick={()=>setPages(pages.slice(0,-1))}><ChevronLeft size={15}/></button>
   <span>第 {pages.length} 页</span>
   <button type="button" aria-label="下一页历史" disabled={!page?.nextCursor} onClick={()=>setPages([...pages,page.nextCursor])}><ChevronRight size={15}/></button>
   {page?.index?.running&&<span>图库仍在建立索引，可稍后重新搜索。</span>}
  </div>
  {error?<p role="alert">{error}</p>:!page?<p>正在读取历史…</p>:!visible.length?<p>本页没有可见作品。</p>:
  <div className="pick-grid">
   {visible.map(item=>{
    const key=pickKey(item),already=picks.keys.has(key),checked=pending.has(key);
    return <button type="button" key={key} data-pick-key={key} disabled={already} aria-pressed={checked} title={item.filename}
     onClick={()=>stage([item],!checked)}>
     <ResultThumbnail src={item.hasFile===false?'':item.url} alt={item.filename||'历史图'}/>
     <span>{already?'已在本轮':checked?<Check size={16}/>:item.created_at?.slice(0,10)}</span>
    </button>;
   })}
  </div>}
 </div>;
}

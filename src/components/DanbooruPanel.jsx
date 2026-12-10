import {DanFavoriteButton,useDanFavorites} from './DanFavoriteButton';
import {normalizePhrases,formatDanbooruInput} from '../lib/danbooru-phrases.mjs';
import {normalizeDanbooruSearch,danbooruSearchTags} from '../lib/danbooru-search.mjs';
import DanbooruSearch from './DanbooruSearch';
import {copyText,isAndroid} from '../lib/platform.mjs';
import {Fragment,useEffect,useMemo,useRef,useState} from 'react';
import {Search,ExternalLink,Copy,Bookmark,ChevronLeft,ChevronRight,Image as ImageIcon,Star,Sparkles} from 'lucide-react';
import {DANBOORU_PREFS,DANBOORU_RATINGS,DANBOORU_GROUPS,initialDanbooruPreferences,danbooruTagKey,selectedDanbooruTags,danbooruImageUrl,danbooruPageSize,parseDanbooruPage} from '../lib/danbooru.mjs';
import {DANBOORU_SMART_GROUP_KEY,DANBOORU_SPLIT_BOX_KEY,DANBOORU_GROUP_PREFS_KEY,DANBOORU_SHOW_ZH_KEY,DANBOORU_GENERAL_SUBGROUPS,classifyDanbooruGeneralTag,bucketDanbooruGeneralTags,readDanbooruBoolPref,readDanbooruGroupPrefs,buildDanbooruSelection,invertDanbooruSelection,formatDanbooruTagList,lookupDanbooruTagZh,danbooruTagTooltip,matchesDanbooruTagFilter} from '../lib/danbooru-tag-groups.mjs';
import {GLOSSARY_KEY,GLOSSARY_EVENT,readPersonalGlossary,glossaryTerms} from '../lib/tag-glossary.mjs';
import {filterCandidatesByThreshold,mergeDanbooruWithTagger} from '../lib/tagger-core.mjs';
import TaggerControls from './TaggerControls';
import LocalImageTagger from './LocalImageTagger';
import '../danbooru.css';
import DanbooruImageViewer from './DanbooruImageViewer';
import {createThumbnailQueue} from '../lib/thumbnail-queue.mjs';
import useDanbooruImage from '../hooks/useDanbooruImage';

function Preview({src,alt,active,revision,...props}){
 const {image,failed}=useDanbooruImage(src,{active,revision}),[decodeFailed,setDecodeFailed]=useState(false);
 useEffect(()=>setDecodeFailed(false),[image]);
 return image&&!failed&&!decodeFailed?<img src={image} alt={alt} referrerPolicy="no-referrer" onError={()=>setDecodeFailed(true)} {...props}/>:<span className="danbooru-no-image"><ImageIcon size={24}/>{failed||decodeFailed||!src?'图片暂不可用':'正在读取预览…'}</span>;
}
function Thumbnail({src,alt,queue,revision,active}){
 const container=useRef(null),[visible,setVisible]=useState(false),[decodeFailed,setDecodeFailed]=useState(false);
 const {image,failed}=useDanbooruImage(src,{active:active&&visible,queue,revision});
 useEffect(()=>setDecodeFailed(false),[image]);
 useEffect(()=>{if(!('IntersectionObserver' in window)){setVisible(true);return;}const observer=new IntersectionObserver(entries=>setVisible(entries.some(entry=>entry.isIntersecting)),{rootMargin:'0px',threshold:0.01});observer.observe(container.current);return()=>observer.disconnect();},[]);
 return <span className="danbooru-lazy-preview" ref={container}>{!src||failed||decodeFailed?<span className="danbooru-no-image"><ImageIcon size={20}/>图片暂不可用</span>:image?<img src={image} alt={alt} decoding="async" onError={()=>setDecodeFailed(true)}/>:<span className="danbooru-thumbnail-placeholder" aria-hidden="true"><ImageIcon size={20}/></span>}</span>;
}
function originalUrl(params,pageSize){return 'https://danbooru.donmai.us/posts?'+new URLSearchParams({tags:danbooruSearchTags(params),page:String(params.page),limit:String(pageSize||12)});}
let bundledGlossaryCache=null,bundledGlossaryPromise=null;
function loadBundledGlossary(){
 if(bundledGlossaryCache)return Promise.resolve(bundledGlossaryCache);
 if(!bundledGlossaryPromise){
  bundledGlossaryPromise=fetch('/glossary/zh-cn.json').then(r=>r.ok?r.json():null).then(data=>{bundledGlossaryCache=data?glossaryTerms(data):{};return bundledGlossaryCache;}).catch(()=>{bundledGlossaryPromise=null;return {};});
 }
 return bundledGlossaryPromise;
}

export default function DanbooruPanel({tagNames,onCollect,onUseReference,active=true,refreshRevision=0}){
 const favorites=useDanFavorites();
 const allowTagger=!isAndroid();
 const [savedView,setSavedView]=useState(false);
 const [localView,setLocalView]=useState(false);
 const [taggerByPost,setTaggerByPost]=useState({});
 const [taggerMode,setTaggerMode]=useState('original');
 const [generalThreshold,setGeneralThreshold]=useState(0.35);
 const [characterThreshold,setCharacterThreshold]=useState(0.85);
 const seenTagKeys=useRef(new Set());
 const [params,setParams]=useState(()=>initialDanbooruPreferences(localStorage)),[query,setQuery]=useState(params.displayQ??params.q),[data,setData]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [selected,setSelected]=useState(null),[selection,setSelection]=useState(new Set()),[novelai,setNovelai]=useState(true),[notice,setNotice]=useState(''),[tagFilter,setTagFilter]=useState('');
 const [viewImage,setViewImage]=useState(null),[errorCode,setErrorCode]=useState('');
 const [imageRevision,setImageRevision]=useState(0);
 const [referenceBusy,setReferenceBusy]=useState(null),[referenceStatus,setReferenceStatus]=useState(null);
 async function addReference(post){
  if(referenceBusy!==null)return;
  setReferenceBusy(post.id);setReferenceStatus(null);
  try{await onUseReference(post);setReferenceStatus({id:post.id,text:'已添加精准参考，生成尺寸保持不变。'});}
  catch(error){setReferenceStatus({id:post.id,text:error.message,error:true});}
  finally{setReferenceBusy(null);}
 }
 const [manualCopy,setManualCopy]=useState(null),[retryRevision,setRetryRevision]=useState(0);
 const [pageInput,setPageInput]=useState(String(params.page)),[pageError,setPageError]=useState('');
 const completed=useRef(null),refreshSeen=useRef('0:0'),forcePending=useRef(false);
 useEffect(()=>{setPageInput(String(params.page));setPageError('');},[params.page]);
 const outputRef=useRef(null),pageCache=useRef(new Map()),layoutRef=useRef(null),resultsRef=useRef(null);
 const [pageSize,setPageSize]=useState(0);
 function measurePageSize(){const layout=layoutRef.current,results=resultsRef.current;if(!layout||!results)return 0;const style=getComputedStyle(layout),resultStyle=getComputedStyle(results),width=layout.clientWidth-(results.offsetWidth-results.clientWidth)-parseFloat(resultStyle.paddingLeft)-parseFloat(resultStyle.paddingRight);return danbooruPageSize(width,{columns:parseInt(style.getPropertyValue('--danbooru-columns'))||0,minTile:parseFloat(style.getPropertyValue('--danbooru-min-tile'))||145,gap:parseFloat(style.getPropertyValue('--danbooru-gap'))||12});}
 useEffect(()=>{let done=false;const measure=()=>{const size=measurePageSize();if(!done&&size){done=true;setPageSize(size);observer.disconnect();}};const observer=new ResizeObserver(measure);if(layoutRef.current)observer.observe(layoutRef.current);measure();return()=>observer.disconnect();},[]);
 const thumbnailQueue=useRef(null);if(!thumbnailQueue.current)thumbnailQueue.current=createThumbnailQueue(4);
 useEffect(()=>{
  if(!active||!pageSize||savedView||localView)return;
  const {displayQ,...filters}=params;
  const key=new URLSearchParams({...filters,pageSize}).toString(),revision=refreshRevision+':'+retryRevision;
  try{localStorage.setItem(DANBOORU_PREFS,JSON.stringify({version:1,...params,page:1}));}catch{}
  if(completed.current?.key===key&&completed.current?.revision===revision)return;
  if(refreshSeen.current!==revision){refreshSeen.current=revision;forcePending.current=true;}
  const force=forcePending.current,preserve=completed.current?.key===key;
  if(force)pageCache.current.delete(key);
  const controller=new AbortController();setLoading(true);setError('');setErrorCode('');
  // Details belong to the user's selection, not the currently fetched result page.
  if(!preserve)setData(null);

  const cached=pageCache.current.get(key);
  if(!force&&cached&&Date.now()-cached.at<120000){setData({...cached.value,cached:true});setLoading(false);completed.current={key,revision};return()=>controller.abort();}
  (async()=>{try{
   const response=await fetch('/api/danbooru/posts?'+key+(force?'&refresh=1':''),{signal:controller.signal});const result=await response.json();
   if(!response.ok)throw Object.assign(Error(result.error?.message||'图库暂时不可用。'),{code:result.error?.code});
   if(!controller.signal.aborted){pageCache.current.set(key,{at:Date.now(),value:result});while(pageCache.current.size>32)pageCache.current.delete(pageCache.current.keys().next().value);setData(result);}
  }catch(e){if(!controller.signal.aborted){setError(e instanceof TypeError?'无法连接应用本机服务。请确认应用仍在运行，再手动重试。':e.message);setErrorCode(e.code||'');}}
  finally{if(!controller.signal.aborted){setLoading(false);completed.current={key,revision};forcePending.current=false;}}})();
  return()=>controller.abort();
 },[params,pageSize,active,refreshRevision,retryRevision,savedView,localView]);
 function jumpPage(event){event.preventDefault();const page=parseDanbooruPage(pageInput);if(page===null){setPageError('请输入 1–1000 之间的整数页码。');return;}setPageError('');setPageInput(String(page));setParams(previous=>previous.page===page?previous:{...previous,page});}
 const [action,setAction]=useState(null);
 const [history,setHistory]=useState({back:[],forward:[]});
 const pendingScroll=useRef(null);
 function currentResult(){
  return {params,pageSize,scroll:resultsRef.current?.scrollTop||0};
 }
 function navigateHistory(direction){
  const stack=history[direction],destination=stack.at(-1);
  if(!destination)return;
  const opposite=direction==='back'?'forward':'back';
  setHistory({...history,[direction]:stack.slice(0,-1),[opposite]:[...history[opposite],currentResult()]});
  pendingScroll.current=destination.scroll;
  setSelected(null);setAction(null);setError('');setErrorCode('');
  setQuery(destination.params.displayQ??destination.params.q);setPageSize(destination.pageSize);setParams(destination.params);
 }
 useEffect(()=>{
  if(!loading&&data&&pendingScroll.current!==null&&resultsRef.current){
   resultsRef.current.scrollTop=pendingScroll.current;
   pendingScroll.current=null;
  }
 },[data,loading]);
 function search(patch={},input=query){setSavedView(false);if(/[\p{Script=Han}]/u.test(input)){setError('中文用于本地标签联想，请先在候选中选择英文标签，再点击搜索。');setErrorCode('danbooru_chinese_query');return;}const normalized=normalizeDanbooruSearch(normalizePhrases(input,tagNames));setError('');setErrorCode('');const displayQ=formatDanbooruInput(input,tagNames);const next={...params,q:normalized,displayQ,page:1,...patch};
  const changed=['q','rating','period','sort'].some(key=>params[key]!==next[key]);
  if(!changed && params.page===1 && error)setRetryRevision(n=>n+1);
  if(changed){
   const previous=currentResult();
   setHistory(h=>({back:[...h.back.slice(-29),previous],forward:[]}));
  }
  pendingScroll.current=null;
  setQuery(displayQ);setPageSize(measurePageSize()||pageSize);setParams(next);}
 const [smartGroup,setSmartGroup]=useState(()=>readDanbooruBoolPref(localStorage,DANBOORU_SMART_GROUP_KEY,true));
 const [splitRefBox,setSplitRefBox]=useState(()=>readDanbooruBoolPref(localStorage,DANBOORU_SPLIT_BOX_KEY,false));
 const [showTagZh,setShowTagZh]=useState(()=>readDanbooruBoolPref(localStorage,DANBOORU_SHOW_ZH_KEY,true));
 const [bundledGlossary,setBundledGlossary]=useState(()=>bundledGlossaryCache||{});
 const [personalGlossary,setPersonalGlossary]=useState(readPersonalGlossary);
 const [splitRefTab,setSplitRefTab]=useState('both');
 const [groupPrefs,setGroupPrefs]=useState(()=>readDanbooruGroupPrefs(localStorage));
 useEffect(()=>{let live=true;loadBundledGlossary().then(terms=>{if(live)setBundledGlossary(terms);});return()=>{live=false;};},[]);
 useEffect(()=>{
  const sync=()=>setPersonalGlossary(readPersonalGlossary());
  const onStorage=e=>{if(e.key===GLOSSARY_KEY)sync();};
  window.addEventListener(GLOSSARY_EVENT,sync);window.addEventListener('storage',onStorage);
  return()=>{window.removeEventListener(GLOSSARY_EVENT,sync);window.removeEventListener('storage',onStorage);};
 },[]);
 useEffect(()=>{try{localStorage.setItem(DANBOORU_GROUP_PREFS_KEY,JSON.stringify(groupPrefs));}catch{}},[groupPrefs]);
 useEffect(()=>{try{localStorage.setItem(DANBOORU_SMART_GROUP_KEY,smartGroup?'1':'0');}catch{}},[smartGroup]);
 useEffect(()=>{try{localStorage.setItem(DANBOORU_SPLIT_BOX_KEY,splitRefBox?'1':'0');}catch{}},[splitRefBox]);
 useEffect(()=>{try{localStorage.setItem(DANBOORU_SHOW_ZH_KEY,showTagZh?'1':'0');}catch{}},[showTagZh]);
 const taggerResult=selected?taggerByPost[selected.id]:null;
 const predicted=useMemo(()=>taggerResult?filterCandidatesByThreshold(taggerResult.candidates,{generalThreshold,characterThreshold}):null,[taggerResult,generalThreshold,characterThreshold]);
 const merged=useMemo(()=>selected?mergeDanbooruWithTagger(selected.tags,predicted?.tags,taggerResult?taggerMode:'original'):null,[selected,predicted,taggerResult,taggerMode]);
 const effectivePost=selected?{...selected,tags:merged.tags}:null;
 const generalBuckets=useMemo(()=>bucketDanbooruGeneralTags(merged?.tags.general),[merged]);
 function postTagKeys(post){
  return DANBOORU_GROUPS.flatMap(([group])=>(post.tags[group]||[]).map(tag=>danbooruTagKey(group,tag)));
 }
 function open(post){
  setAction(null);setSelected(post);setTagFilter('');setNotice('');
  const cached=taggerByPost[post.id];
  const mode=cached?'merged':'original';
  const nextGeneral=cached?.generalThreshold??0.35,nextCharacter=cached?.characterThreshold??0.85;
  const tags=cached?filterCandidatesByThreshold(cached.candidates,{generalThreshold:nextGeneral,characterThreshold:nextCharacter}).tags:null;
  const nextPost={...post,tags:mergeDanbooruWithTagger(post.tags,tags,mode).tags};
  seenTagKeys.current=new Set(postTagKeys(nextPost));
  setTaggerMode(mode);setGeneralThreshold(nextGeneral);setCharacterThreshold(nextCharacter);
  setSelection(buildDanbooruSelection(nextPost,groupPrefs));
 }
 function updateTaggerView(mode,result,general,character){
  if(!selected)return;
  const {tags}=filterCandidatesByThreshold(result.candidates,{generalThreshold:general,characterThreshold:character});
  const nextPost={...selected,tags:mergeDanbooruWithTagger(selected.tags,tags,mode).tags};
  const unseen=postTagKeys(nextPost).filter(key=>!seenTagKeys.current.has(key));
  for(const key of unseen)seenTagKeys.current.add(key);
  const defaults=buildDanbooruSelection(nextPost,groupPrefs);
  setSelection(old=>new Set([...old,...unseen.filter(key=>defaults.has(key))]));
  setAction(null);setTaggerMode(mode);setGeneralThreshold(general);setCharacterThreshold(character);
 }
 function toggle(group,tag){
  const key=danbooruTagKey(group,tag),next=new Set(selection);
  next.has(key)?next.delete(key):next.add(key);
  setSelection(next);
  if(selected){
   const prefKey=group==='general'?classifyDanbooruGeneralTag(tag):group;
   const list=group==='general'?generalBuckets[prefKey]:effectivePost.tags[group]||[];
   const hasAny=list.some(item=>next.has(danbooruTagKey(group,item)));
   setGroupPrefs(prev=>({...prev,[prefKey]:hasAny}));
  }
  setNotice('');
 }
 function toggleTagList(group,list,on,prefKey){
  setSelection(old=>{const next=new Set(old);for(const tag of list||[]){const key=danbooruTagKey(group,tag);on?next.add(key):next.delete(key);}return next;});
  if(prefKey){
   setGroupPrefs(prev=>{
    if(prefKey!=='general')return {...prev,[prefKey]:on};
    const next={...prev};
    for(const [id] of DANBOORU_GENERAL_SUBGROUPS)next[id]=on;
    return next;
   });
  }
  setNotice('');
 }
 function selectAllTags(){
  if(!selected)return;
  setSelection(new Set(DANBOORU_GROUPS.flatMap(([g])=>(effectivePost.tags[g]||[]).map(t=>danbooruTagKey(g,t)))));
  setGroupPrefs({artist:true,character:true,copyright:true,meta:true,pose:true,body:true,appearance:true,clothing:true,scene:true,other:true});
  setNotice('');
 }
 function clearAllTags(){
  setSelection(new Set());
  setGroupPrefs({artist:false,character:false,copyright:false,meta:false,pose:false,body:false,appearance:false,clothing:false,scene:false,other:false});
  setNotice('');
 }
 function invertTags(){
  if(!selected)return;
  const result=invertDanbooruSelection(effectivePost,selection,groupPrefs);
  const visibleKeys=new Set(postTagKeys(effectivePost));
  setSelection(old=>new Set([...Array.from(old).filter(key=>!visibleKeys.has(key)),...result.selection]));
  setGroupPrefs(result.prefs);
  setNotice('');
 }
 const quickToggleItems=useMemo(()=>{
  if(!selected||!smartGroup)return [];
  const items=[];
  for(const [group,label] of DANBOORU_GROUPS){
   if(group==='meta')continue;
   if(group==='general'){
    for(const [subId,subLabel,shortLabel] of DANBOORU_GENERAL_SUBGROUPS){
     const list=generalBuckets[subId]||[];
     if(list.length)items.push({key:'general-'+subId,group:'general',prefKey:subId,label:shortLabel,fullLabel:subLabel,list,cls:'pill-'+subId});
    }
   }else{
    const list=effectivePost.tags[group]||[];
    if(list.length)items.push({key:group,group,prefKey:group,label,fullLabel:label,list,cls:'pill-'+group});
   }
  }
  return items;
 },[selected,smartGroup,generalBuckets]);
 const splitRefText=useMemo(()=>{
  if(!selected)return '';
  const list=splitRefTab==='appearance'?generalBuckets.appearance:splitRefTab==='clothing'?generalBuckets.clothing:[...generalBuckets.appearance,...generalBuckets.clothing];
  return formatDanbooruTagList(list,novelai);
 },[selected,generalBuckets,splitRefTab,novelai]);
 const text=selected?selectedDanbooruTags(effectivePost,selection,novelai):'';
 useEffect(()=>setManualCopy(null),[text,selected]);
 async function copy(value){try{await copyText(value);setNotice('已复制到剪贴板。');}catch{setManualCopy(value);setNotice('剪贴板不可用，已选中待复制文本，请按 Ctrl+C。');requestAnimationFrame(()=>{outputRef.current?.focus();outputRef.current?.select();});}}
 return <div className={`danbooru-workspace${selected?' has-selection':''}`}>
  <div className="danbooru-heading"><div><p className="danbooru-eyebrow">DANBOORU / REFERENCE LIBRARY</p><h3>看图，挑选灵感与标签。</h3></div><a className="button" href={data?.sourceUrl||originalUrl(params,pageSize)} target="_blank" rel="noreferrer"><ExternalLink size={14}/>在原站打开</a></div>
  <div className="dan-fav-tabs"><button aria-pressed={!savedView&&!localView} onClick={()=>{setLocalView(false);setSavedView(false);setSelected(null)}}>搜索图片</button><button aria-pressed={savedView&&!localView} onClick={()=>{setLocalView(false);setSavedView(true);setSelected(null)}}><Star size={14}/>已收藏 · {favorites.length}</button>{allowTagger&&<button type="button" aria-pressed={localView} onClick={()=>{setLocalView(true);setSelected(null);}}><Sparkles size={14}/>本地图片反推</button>}</div>
  {localView&&<LocalImageTagger onCollect={onCollect}/>}
  <div style={{display:localView?'none':'contents'}}>
  {!savedView&&<><form className="danbooru-filters" onSubmit={e=>{e.preventDefault();search();}}>
   <div className="danbooru-search-row"><nav className="danbooru-search-history" aria-label="搜索历史"><button type="button" aria-label="上一次搜索结果" title="上一次搜索结果" disabled={!history.back.length} onClick={()=>navigateHistory('back')}><ChevronLeft size={16} aria-hidden="true"/></button><button type="button" aria-label="下一次搜索结果" title="下一次搜索结果" disabled={!history.forward.length} onClick={()=>navigateHistory('forward')}><ChevronRight size={16} aria-hidden="true"/></button>  </nav><DanbooruSearch value={query} onChange={setQuery} active={active}/></div>
   <label>排序<select aria-label="Danbooru 排序" value={params.sort} onChange={e=>search({sort:e.target.value})}><option value="latest">最新上传</option><option value="score">热门 · 评分最高</option><option value="favorites">收藏最多</option></select></label>
   <label>上传时间<select aria-label="Danbooru 上传时间" value={params.period} onChange={e=>search({period:e.target.value})}><option value="all">不限时间</option><option value="today">今天</option><option value="week">最近 7 天</option><option value="month">最近 30 天</option></select></label>
   <label>内容等级<select aria-label="Danbooru 内容等级" value={params.rating} onChange={e=>search({rating:e.target.value})}>{Object.entries(DANBOORU_RATINGS).map(([v,label])=><option value={v} key={v}>{label}</option>)}</select></label>
  </form>
  <div className="danbooru-query-info"><span>{pageSize?`每页 ${pageSize} 张`:'按整行分页'} · 滚动时加载缩略图 · 时间按 UTC；等级采用原站标记。</span><span>匿名搜索：最新最多 2 个普通标签；双标签热门／收藏排序支持小结果集 · 不经过生图网关 <button disabled={loading||!data?.posts?.length} onClick={()=>setImageRevision(v=>v+1)}>重新加载图片</button></span></div>
  </>}
  <div className="danbooru-body" ref={layoutRef}>
   <section ref={resultsRef} data-danbooru-scroll className="danbooru-results" aria-label="Danbooru 图片列表" aria-busy={loading}>
    {!savedView&&loading?<div className="danbooru-empty" role="status"><span className="danbooru-spinner"/>正在读取图库…</div>:!savedView&&error?<div className="danbooru-empty" role="alert"><p>{error}</p>{errorCode==='danbooru_tag_limit'&&params.sort!=='latest'&&<button onClick={()=>search({sort:'latest'})}>改按最新排序</button>}{errorCode==='danbooru_query_timeout'&&<div className="danbooru-recovery-actions">{['all','month'].includes(params.period)&&<button onClick={()=>search({period:'week'})}>改查最近 7 天</button>}{params.sort!=='latest'&&<button onClick={()=>search({sort:'latest'})}>改按最新排序</button>}</div>}<button onClick={()=>setRetryRevision(value=>value+1)}>重试检索</button><a href={originalUrl(params,pageSize)} target="_blank" rel="noreferrer">在原站查看</a></div>:<>
     {!(savedView?favorites:data?.posts)?.length&&<div className="danbooru-empty"><ImageIcon size={30}/><p>{savedView?'还没有收藏。可以在 D 站图片详情或精准参考里点星。':'没有匹配的图片。试试减少标签，或调整等级与时间。'}</p></div>}
     <div className="danbooru-grid">{(savedView?favorites:data?.posts)?.map(post=><article key={post.id} className="danbooru-post-card"><button className={`danbooru-tile${selected?.id===post.id?' selected':''}`} aria-label={`查看图片 #${post.id}`} onClick={()=>open(post)}>
      <div className="danbooru-thumbnail"><Thumbnail src={post.thumbnail} alt={`Danbooru #${post.id}`} queue={thumbnailQueue.current} revision={imageRevision} active={active}/><span className={`danbooru-rating rating-${post.rating}`}>{post.rating.toUpperCase()}</span></div><div className="danbooru-tile-caption"><span>#{post.id}</span><span><Star size={11}/>{post.score}<Bookmark size={11}/>{post.favorites}</span></div>
     </button>
      <div className="danbooru-card-tools">
       <DanFavoriteButton post={post}/>
       {onUseReference&&<button type="button" className="danbooru-card-reference" disabled={!post.original||referenceBusy!==null} title={post.original?'使用此帖原图，保留生成尺寸':'此帖没有可用原图'} onClick={()=>addReference(post)}><ImageIcon size={13}/>{referenceBusy===post.id?'读取中…':'加入精准参考'}</button>}
      </div>
      {referenceStatus?.id===post.id&&<small className="danbooru-card-feedback" role={referenceStatus.error?'alert':'status'}>{referenceStatus.text}</small>}
     </article>)}</div>
    </>}
    {!savedView&&<nav className="danbooru-pagination" aria-label="图库分页"><button disabled={loading||params.page<=1} onClick={()=>setParams(p=>({...p,page:p.page-1}))}><ChevronLeft size={14}/>上一页</button><span>第 {params.page} 页{data?` · ${data.posts.length} 张`:''}</span><button disabled={loading||!data?.hasMore||params.page>=1000} onClick={()=>setParams(p=>({...p,page:p.page+1}))}>下一页<ChevronRight size={14}/></button><form className="danbooru-page-jump" onSubmit={jumpPage} noValidate><label><span>跳至</span><input aria-label="跳转页码" inputMode="numeric" autoComplete="off" maxLength={10} value={pageInput} aria-invalid={!!pageError} aria-describedby={pageError?'danbooru-page-error':undefined} onChange={event=>{setPageInput(event.target.value);setPageError('');}}/><span>页</span></label><button type="submit" disabled={loading}>跳转</button></form>{pageError&&<p id="danbooru-page-error" className="danbooru-page-error" role="alert">{pageError}</p>}</nav>}
   </section>
   {selected&&<aside data-danbooru-scroll className="danbooru-detail" aria-label="图片详情">
    <header><strong>#{selected.id} <small>{DANBOORU_RATINGS[selected.rating]}</small></strong><button aria-label="返回图库列表" onClick={()=>setSelected(null)}><ChevronLeft size={15}/><span>返回列表</span></button></header>
    <p className="danbooru-detail-hint">翻页保留本图详情；选择另一张图片或返回列表即可切换。</p>
    <button className="danbooru-large-preview" disabled={!selected.original&&!selected.preview&&!selected.thumbnail} aria-label={`放大查看图片 #${selected.id}`} onClick={()=>setViewImage(selected)} title="点击查看大图，支持缩放和拖拽"><Preview active={active} revision={imageRevision} src={selected.preview||selected.thumbnail} alt={`预览 #${selected.id}`}/><span className="danbooru-enlarge-hint">点击放大 · 查看原图</span></button>
    <div className="danbooru-post-info"><span>{selected.width} × {selected.height} · 评分 {selected.score} · 收藏 {selected.favorites}</span><a href={selected.pageUrl} target="_blank" rel="noreferrer">原帖 <ExternalLink size={11}/></a></div>
    {onUseReference&&<div className="danbooru-copy-actions">
      <DanFavoriteButton post={selected}/>
      <button type="button" disabled={!selected.original||referenceBusy} title={selected.original?'使用原图，保留生成尺寸':'此帖的原图不可用'}
        onClick={()=>addReference(selected)}><ImageIcon size={14}/>{referenceBusy===selected.id?'正在读取原图…':'设为精准参考'}</button>
    </div>}
    {referenceStatus?.id===selected.id&&<p className={referenceStatus.error?'field-error':'danbooru-copy-notice'}
      role={referenceStatus.error?'alert':'status'}>{referenceStatus.text}</p>}
    {allowTagger&&<TaggerControls
     key={selected.id}
     imageSource={danbooruImageUrl(selected.preview||selected.original||selected.thumbnail)}
     result={taggerResult}
     mode={taggerMode}
     generalThreshold={generalThreshold}
     characterThreshold={characterThreshold}
     addedCount={merged.addedKeys.size}
     onModeChange={mode=>updateTaggerView(mode,taggerResult,generalThreshold,characterThreshold)}
     onGeneralThresholdChange={value=>updateTaggerView(taggerMode,taggerResult,value,characterThreshold)}
     onCharacterThresholdChange={value=>updateTaggerView(taggerMode,taggerResult,generalThreshold,value)}
     onResult={(result,model)=>{
      const general=model.defaultGeneralThreshold,character=model.defaultCharacterThreshold;
      setTaggerByPost(previous=>({...previous,[selected.id]:{...result,generalThreshold:general,characterThreshold:character}}));
      updateTaggerView('merged',result,general,character);
     }}
    />}
    <div className="danbooru-tag-toolbar">
     <strong>选择要复制的标签</strong>
     <div className="danbooru-tag-toolbar-actions">
      <button type="button" aria-pressed={smartGroup} title="按姿势构图、身体细节、外貌特征、服饰配饰、场景氛围、其他自动细分通用标签" onClick={()=>setSmartGroup(v=>!v)}>{smartGroup?'智能分类：开':'智能分类：关'}</button>
      <button type="button" onClick={selectAllTags}>全选</button>
      <button type="button" title="反转当前勾选（不自动勾入元信息）" onClick={invertTags}>反选</button>
      <button type="button" onClick={clearAllTags}>清空</button>
     </div>
    </div>
    {smartGroup&&quickToggleItems.length>0&&<div className="danbooru-group-toggles" role="group" aria-label="分组快捷开关">
     {quickToggleItems.map(item=>{
      const cnt=item.list.filter(tag=>selection.has(danbooruTagKey(item.group,tag))).length;
      const allOn=cnt===item.list.length;
      const partial=cnt>0&&!allOn;
      return <button key={item.key} type="button" className={`danbooru-group-pill ${item.cls}${partial?' is-partial':''}`} aria-pressed={allOn} title={`点击一键${allOn?'取消':'勾选'}「${item.fullLabel}」整组（${cnt}/${item.list.length}），切换图片时自动保持此选择偏好`} onClick={()=>toggleTagList(item.group,item.list,!allOn,item.prefKey)}>{item.label}<small>{cnt}/{item.list.length}</small></button>;
     })}
    </div>}
    <input className="danbooru-tag-filter" aria-label="筛选当前图片标签" placeholder="在本图标签中筛选（支持中/英文）…" value={tagFilter} onChange={e=>setTagFilter(e.target.value)}/>
    <div data-danbooru-scroll className="danbooru-tag-groups">{DANBOORU_GROUPS.flatMap(([group,label])=>{
     const renderSection=(sectionKey,groupKey,prefKey,sectionLabel,tags,extraClass)=>{
      const visible=tags.filter(t=>matchesDanbooruTagFilter(t,tagFilter,lookupDanbooruTagZh(t,personalGlossary,bundledGlossary)));
      if(!tags.length)return null;
      const count=tags.filter(t=>selection.has(danbooruTagKey(groupKey,t))).length;
      return <section key={sectionKey} className={'danbooru-tag-group '+extraClass} aria-label={`${sectionLabel}标签`}><div><strong>{sectionLabel} <small>{count}/{tags.length}</small></strong><button type="button" onClick={()=>toggleTagList(groupKey,tags,count!==tags.length,prefKey)}>{count===tags.length?'取消整组':'选择整组'}</button></div><div className="danbooru-tag-chips">{visible.map(tag=>{
       const zh=lookupDanbooruTagZh(tag,personalGlossary,bundledGlossary);
       const added=taggerMode==='merged'&&merged.addedKeys.has(danbooruTagKey(groupKey,tag));
       const score=taggerMode==='original'?undefined:predicted?.scores[tag];
       return <Fragment key={tag}><button type="button" aria-pressed={selection.has(danbooruTagKey(groupKey,tag))} title={danbooruTagTooltip(tag,zh)} aria-expanded={action?.group===groupKey&&action?.tag===tag} onClick={()=>setAction(action?.group===groupKey&&action?.tag===tag?null:{group:groupKey,tag})}>{added&&<span className="tagger-added-mark" aria-hidden="true">+</span>}{tag.replace(/_/g,' ')}{score!==undefined&&<span className="tagger-score-pill" aria-hidden="true">{Math.round(score*100)}%</span>}{showTagZh&&zh&&<span className="danbooru-tag-zh" aria-hidden="true">{zh}</span>}</button>{action?.group===groupKey&&action.tag===tag&&<div className="tag-actions" role="group" aria-label="标签操作">
      <strong>{action.tag}{zh&&<small className="danbooru-action-zh"> · {zh}</small>}</strong>
      <button type="button" onClick={()=>{search({},action.tag);setAction(null);setSelected(null);}}>搜索此标签</button>
      <button type="button" onClick={()=>{const parts=normalizePhrases(query,tagNames).split(/\s+/).filter(Boolean);if(!parts.includes(action.tag))setQuery(query.trim()?query.trim().replace(/[,，]$/,'')+', '+action.tag:action.tag);setAction(null);setSelected(null);}}>加入搜索框</button>
      <button type="button" onClick={()=>{toggle(groupKey,action.tag);setAction(null);}}>{selection.has(danbooruTagKey(groupKey,action.tag))?'取消勾选':'勾选复制'}</button>
      <button type="button" onClick={()=>setAction(null)}>收起</button></div>}</Fragment>;
      })}{!visible.length&&<small>本组无匹配标签</small>}</div></section>;
     };
     if(group==='general'&&smartGroup){
      return DANBOORU_GENERAL_SUBGROUPS.map(([subId,subLabel])=>renderSection('general-'+subId,'general',subId,subLabel,generalBuckets[subId]||[],'group-general subgroup-'+subId));
     }
     return [renderSection(group,group,group,label,effectivePost.tags[group]||[],'group-'+group)];
    })}</div>
    <div className="danbooru-format-row">
     <label className="danbooru-format"><input type="checkbox" checked={novelai} onChange={e=>setNovelai(e.target.checked)}/>NovelAI 格式：下划线转空格，画师加 artist:</label>
     <label className="danbooru-format"><input type="checkbox" checked={showTagZh} onChange={e=>setShowTagZh(e.target.checked)}/>标签显示中文</label>
     <label className="danbooru-format"><input type="checkbox" checked={splitRefBox} onChange={e=>setSplitRefBox(e.target.checked)}/>分框显示外貌与服饰</label>
    </div>
    <textarea ref={outputRef} aria-label="待复制标签" readOnly value={manualCopy??text} rows={3}/>
    <div className="danbooru-copy-actions"><button className="primary" disabled={!text} onClick={()=>copy(text)}><Copy size={14}/>复制所选标签</button><button disabled={!text||!onCollect} onClick={()=>onCollect({kind:'favorite',title:`Danbooru #${selected.id}`,category:'其他',text,notes:`来自 Danbooru #${selected.id}；评级 ${selected.rating.toUpperCase()}。${taggerMode==='original'?'标签由原站提供':'标签含本地反推结果'}，未验证 NovelAI 效果。`,sourceUrl:selected.pageUrl,cover:'',payload:null})}><Bookmark size={14}/>存为卡片</button><button disabled={!selected.rawTags} onClick={()=>copy(selected.rawTags)}>复制全部原始 Tag</button></div>
    {splitRefBox&&<div className="danbooru-split-ref">
     <div className="danbooru-split-ref-header">
      <strong>外貌特征与服饰（独立框）</strong>
      <div className="danbooru-split-ref-tabs" role="group" aria-label="分框内容切换">
       <button type="button" aria-pressed={splitRefTab==='both'} onClick={()=>setSplitRefTab('both')}>全部 ({generalBuckets.appearance.length+generalBuckets.clothing.length})</button>
       <button type="button" aria-pressed={splitRefTab==='appearance'} onClick={()=>setSplitRefTab('appearance')}>外貌 ({generalBuckets.appearance.length})</button>
       <button type="button" aria-pressed={splitRefTab==='clothing'} onClick={()=>setSplitRefTab('clothing')}>服饰 ({generalBuckets.clothing.length})</button>
      </div>
     </div>
     <textarea aria-label="外貌特征与服饰标签" readOnly value={splitRefText} placeholder="当前图片未识别到对应类别标签" rows={2}/>
     <div className="danbooru-copy-actions">
      <button type="button" disabled={!splitRefText} onClick={()=>copy(splitRefText)}><Copy size={14}/>复制此框标签</button>
     </div>
    </div>}
    {notice&&<p className="danbooru-copy-notice" role="status">{notice}</p>}
    {!savedView&&<nav className="danbooru-detail-pagination" aria-label="详情内图库分页">
     <button disabled={loading||params.page<=1} onClick={()=>setParams(p=>({...p,page:p.page-1}))}><ChevronLeft size={14}/>上一页</button><span>第 {params.page} 页</span><button disabled={loading||!data?.hasMore||params.page>=1000} onClick={()=>setParams(p=>({...p,page:p.page+1}))}>下一页<ChevronRight size={14}/></button>
     {(loading||error)&&<p role="status">{loading?'正在读取图库…':error}</p>}
    </nav>}
   </aside>}
  </div>
  </div>
  {viewImage&&<DanbooruImageViewer active={active} post={viewImage} onClose={()=>setViewImage(null)}/>}
 </div>;
}

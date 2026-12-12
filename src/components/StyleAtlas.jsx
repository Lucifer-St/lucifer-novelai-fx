import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowLeftRight,Ban,BookOpen,ChevronLeft,ChevronRight,Copy,Expand,ImageOff,Images,Pin,Plus,Search,Star,X} from 'lucide-react';
import {api} from '../lib/api.mjs';
import {danbooruImageUrl} from '../lib/danbooru.mjs';
import {recipeText} from '../lib/style-draw.mjs';
import './style-atlas.css';

export const modelLabel=id=>id==='n45'?'V4.5':'V5';
const documents=new Map();
const emptyIndex=new Map();
const atlasUrl=(model,name)=>'/api/atlas/artists?'+new URLSearchParams(name?{model,name}:{model});
const imageUrl=(url,original=false)=>'/api/atlas/'+(original?'original':'image')+'?'+new URLSearchParams({url});
const count=value=>value==null?'—':Number(value).toLocaleString('en-US');

// The two model dictionaries stay separate. A late response can never become
// the visible book for a different version. Only the summary is kept in memory.
export function useArtistBook(model){
  const [revision,setRevision]=useState(0);
  const [state,setState]=useState(null);
  const cached=documents.get(model);
  useEffect(()=>{
    const ctrl=new AbortController();
    if(documents.get(model)?.expires>Date.now())return;
    api(atlasUrl(model),{signal:ctrl.signal}).then(data=>{
      if(ctrl.signal.aborted)return;
      const index=new Map((data.artists||[]).filter(a=>a.name&&a.thumb).map(a=>[a.name,a]));
      if(!index.size||data.model!==model)throw Error('法典没有返回这一版的画师样张。');
      const byTag=new Map();
      for(const artist of index.values()){
        byTag.set(artist.name,artist.tagThumb&&artist.tagThumb!==artist.thumb?{...artist,thumb:artist.tagThumb}:artist);
        artist.aliases?.forEach((name,i)=>byTag.set(name,{...artist,thumb:artist.aliasThumbs?.[i]||artist.thumb}));
      }
      const next={model,index,byTag,version:data.version,warnings:data.warnings,expires:Date.now()+600000};
      documents.set(model,next);
      setState(next);
    }).catch(error=>{if(!ctrl.signal.aborted)setState({model,error:error.message});});
    return()=>ctrl.abort();
  },[model,revision]);
  const current=state?.model===model?state:cached;
  return {model,index:current?.index||emptyIndex,byTag:current?.byTag||emptyIndex,version:current?.version,
    warnings:current?.warnings,loading:!current,error:current?.error,
    retry:()=>{documents.delete(model);setState(null);setRevision(n=>n+1);}};
}

export function BookSwitch({value,onChange,label='样张版本'}){
  return <div className="sa-switch" role="group" aria-label={label} title="切换法典样张，不修改工作台生图模型">
    {['n45','n5'].map(id=><button key={id} aria-pressed={value===id} onClick={()=>onChange(id)}>{modelLabel(id)}</button>)}
  </div>;
}

export function Sample({entry,name,loading=false,large=false}){
  const [failed,setFailed]=useState('');
  const thumb=entry?.thumb;
  if(!thumb||failed===thumb)return <span className="sa-missing"><ImageOff size={18}/>{loading?'读取图鉴…':thumb?'读取失败':'暂无样张'}</span>;
  return <img key={thumb} className="sa-image" src={imageUrl(thumb)} alt={name+' 画师样张'} loading={large?'eager':'lazy'} decoding="async"
    onError={()=>setFailed(thumb)} />;
}

export function ArtistStrip({artists,book,open,compact=false}){
  return <div className={'sa-strip'+(compact?' compact':'')}>
    {artists.map(({name,weight})=>{
      const item=book.byTag.get(name);
      return <button key={name} className="sa-tile" title={name+' · '+modelLabel(book.model)+' · '+(item?.group||'查看详情')}
        aria-label={'查看画师 '+name} onClick={()=>open(name)}>
        <span className="sa-frame"><Sample {...{entry:item,name,loading:book.loading}}/>
          {weight!=null&&<b>×{weight}</b>}</span>
        <strong>{name}</strong>
        {!compact&&<small>{item?.group||item?.style||'未分类'}{item?.post!=null?' · '+count(item.post)+' post':''}</small>}
      </button>;
    })}
  </div>;
}

export function StyleFilter({styles,value,change}){
  return <select aria-label="法典画风分类" value={value} onChange={e=>change(e.target.value)}>
    <option value="">全部画风</option>
    {styles.map(([name,n])=><option key={name} value={name}>{name} · {n}</option>)}
  </select>;
}

export function ArtistGallery({book,styles,filter,setFilter,open,settings,toggle,draw}){
  const [query,setQuery]=useState(''),[sort,setSort]=useState('post'),[page,setPage]=useState(0);
  const [onlyStars,setOnlyStars]=useState(false);
  const result=useMemo(()=>{
    const search=query.trim().toLowerCase().replace(/^artist\s*:\s*/,'').replace(/_/g,' ');
    const favorites=new Set(settings.stars);
    const list=[...book.index.values()].filter(a=>(!filter||a.style===filter)&&(!onlyStars||favorites.has(a.name))&&
      (!search||a.name.includes(search)||a.aliases?.some(n=>n.includes(search))||a.group?.includes(search)||a.style?.includes(search)));
    return list.sort((a,b)=>Number(b.name===search)-Number(a.name===search)||
      (sort==='name'?a.name.localeCompare(b.name):((b[sort]??-1)-(a[sort]??-1))));
  },[book.index,filter,query,onlyStars,settings.stars,sort]);
  const pages=Math.max(1,Math.ceil(result.length/18));
  const current=Math.min(page,pages-1);
  return <div className="sa-gallery">
    <div className="sa-filters">
      <label><Search size={16}/><input type="search" value={query} placeholder="搜画师名、标签或风格" aria-label="在法典中搜索" onChange={e=>{setQuery(e.target.value);setPage(0);}}/></label>
      <StyleFilter styles={styles} value={filter} change={v=>{setFilter(v);setPage(0);}}/>
      <select aria-label="画师排序" value={sort} onChange={e=>{setSort(e.target.value);setPage(0);}}>
        <option value="post">post 数从高到低</option><option value="count">样张多的优先</option><option value="name">按画师名</option>
      </select>
      <button aria-pressed={onlyStars} onClick={()=>{setOnlyStars(!onlyStars);setPage(0);}}><Star size={15}/>只看收藏</button>
      <button className="sd-main" disabled={!result.length} onClick={()=>draw(result.map(a=>a.name))}>从结果抽卡</button>
    </div>
    <div className="sa-catalog" key={current+query+sort+filter+onlyStars}>
      {result.slice(current*18,current*18+18).map(item=><article key={item.name}>
        <button onClick={()=>open(item.name,item)} className="sa-tile" title={item.name} aria-label={'查看画师 '+item.name}>
          <span className="sa-frame"><Sample entry={item} name={item.name}/><b>{item.count} 张</b></span>
          <strong>{item.name}</strong>
          <small>{item.group||item.style||'未分类'} · {count(item.post)} post</small>
        </button>
        <button className="sa-mark" onClick={()=>toggle('stars',item.name)} aria-label={'收藏画师 '+item.name} aria-pressed={settings.stars.includes(item.name)}>
          <Star size={16} fill={settings.stars.includes(item.name)?'currentColor':'none'}/>
        </button>
      </article>)}
      {!result.length&&<p>{book.loading?'正在读取法典画师词典…':'没有匹配的画师。试试另一个版本或清除筛选。'}</p>}
    </div>
    <div className="sa-nav"><small>法典图鉴 · {modelLabel(book.model)} · {count(result.length)} 位{book.model==='n45'?' · 画风分类沿用 V5 同名资料':''}</small>
      <button aria-label="画师上一页" disabled={!current} onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
      {current+1} / {pages}
      <button aria-label="画师下一页" disabled={current+1===pages} onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
    </div>
  </div>;
}

function DanbooruSamples({name}){
  const [samples,setSamples]=useState(null),[error,setError]=useState('');
  async function load(){
    setError('');setSamples('loading');
    try{
      const q=name.replace(/ /g,'_');
      const data=await api('/api/danbooru/posts?'+new URLSearchParams({q,rating:'g',pageSize:'12'}));
      setSamples(data.posts.filter(p=>p.rating==='g'&&p.thumbnail&&p.tags?.artist?.includes(q)).slice(0,6));
    }catch(e){setError(e.message);setSamples(null);}
  }
  return <div className="sa-booru">
    <button disabled={samples==='loading'} onClick={load}><Images size={15}/>{samples==='loading'?'正在读取…':'查看 D 站原作 · 联网'}</button>
    {error&&<p role="alert">{error}</p>}
    {Array.isArray(samples)&&<div className="sd-images">{samples.length?samples.map(p=>
      <a key={p.id} href={p.pageUrl} target="_blank" rel="noreferrer"><img src={danbooruImageUrl(p.thumbnail)} alt={'原站作品 #'+p.id}/></a>):'未找到匹配的作品。'}</div>}
  </div>;
}

function Artwork({images,index,setIndex,name,model,loading}){
  const current=images[index]||images[0];
  const [expanded,setExpanded]=useState(false);
  const stage=useRef(null),film=useRef(null);
  const jump=step=>setIndex((index+step+images.length)%images.length);
  useEffect(()=>{
    const container=film.current,child=container?.children[index];
    if(child)container.scrollLeft=child.offsetLeft-container.offsetLeft-(container.clientWidth-child.offsetWidth)/2;
  },[index,images]);
  useEffect(()=>{
    const el=stage.current;
    if(expanded)el.showModal();
    return ()=>el.close();
  },[expanded]);
  const image=<Sample name={name} entry={current} large loading={loading}/>;
  return <section className="sa-art">
    <button className="sa-artwork" aria-label="放大画师样张" disabled={!current} onClick={()=>setExpanded(true)}>
      {image}{current&&<Expand size={19}/>}
    </button>
    {images.length>1&&<div className="sa-film">
      <button aria-label="上一张参考图" onClick={()=>jump(-1)}><ChevronLeft size={17}/></button>
      <div ref={film}>{images.map((entry,i)=><button key={entry.thumb+i} aria-label={'参考图 '+(i+1)} aria-pressed={index===i} onClick={()=>setIndex(i)}>
        <Sample entry={entry} name={name}/></button>)}</div>
      <button aria-label="下一张参考图" onClick={()=>jump(1)}><ChevronRight size={17}/></button>
    </div>}
    <div className="sa-credit"><span>{modelLabel(model)} · {current?(index+1)+' / '+images.length+' · '+(current.source||'法典图鉴'):'法典图鉴'}{current?.assessed?' · 评估样张':''}</span>
      {current?.original&&<a href={imageUrl(current.original,true)} target="_blank" rel="noreferrer">查看原图 ↗</a>}</div>
    <dialog className="sa-lightbox" aria-label="放大参考图" ref={stage} onCancel={e=>{e.stopPropagation();setExpanded(false);}}>
      {expanded&&image}
      <button aria-label="退出放大" onClick={()=>setExpanded(false)}><X size={20}/></button>
    </dialog>
  </section>;
}

function ArtistPage({model,name,summary,settings,toggle,study,visit,swap,origin,weight,apply,sideBySide}){
  const [detail,setDetail]=useState(null),[error,setError]=useState(''),[msg,setMsg]=useState('');
  const [index,setIndex]=useState(0),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();
    api(atlasUrl(model,name),{signal:ctrl.signal}).then(data=>{
      if(ctrl.signal.aborted)return;
      if(data.model!==model||!(data.name===name||data.aliases?.includes(name)))throw Error('样张与请求的画师或版本不符。');
      setDetail(data);
    }).catch(e=>{
      if(ctrl.signal.aborted)return;
      if(e.code==='atlas_artist_missing')setDetail({name,images:[]});
      else setError(e.message);
    });
    return()=>ctrl.abort();
  },[model,name,retry]);
  const artist=detail||summary;
  const images=useMemo(()=>{
    if(!detail?.images?.length)return summary?.thumb?[summary]:[];
    const preferred=summary?.thumb||detail.aliasThumbs?.[detail.aliases?.indexOf(name)];
    const first=detail.images.find(img=>img.thumb===preferred);
    return first?[first,...detail.images.filter(img=>img!==first)]:detail.images;
  },[summary,detail,name]);
  const info=artist?.styleModel==='n5'&&model==='n45';
  const tag='artist:'+name;
  const related=detail?.related||[];
  if(sideBySide)return <div className="sa-side">
    <div className="sd-line"><strong>{modelLabel(model)}</strong><span>{name}</span>
      <small>{artist?.weight!=null?'常用 ×'+artist.weight:''}</small></div>
    {error&&<p role="alert">{error}</p>}
    <Artwork {...{name,model,images,index,setIndex}} loading={!error&&!detail}/>
  </div>;
  return <div className="sa-profile">
    <Artwork {...{name,model,images,index,setIndex}} loading={!error&&!detail}/>
    <section className="sa-info">
      <div className="sd-line"><h2>{name}</h2><button onClick={async()=>{
        try{await navigator.clipboard.writeText(tag);setMsg('已复制 '+tag);}catch{setMsg('请手动复制 '+tag);}
      }}><Copy size={14}/>复制标签</button></div>
      <div className="sa-trail">{artist?.style&&<b>{artist.style}</b>}{artist?.group&&<span>{artist.group}</span>}
        {info&&<small>分类和相近画师参考 V5</small>}</div>
      {detail&&detail.name!==name&&<small>词典别名 · {detail.name}</small>}
      {detail?.description&&<p className="sa-desc">{detail.description}</p>}
      {error&&<div role="alert">{error} <button onClick={()=>{setError('');setRetry(retry+1);}}>重试</button></div>}
      {detail&&!images.length&&<p>法典 {modelLabel(model)} 没有这位画师的单人样张。可切换词典查找。</p>}
      <div className="sa-metrics">
        <div><small>Danbooru post</small><strong>{count(artist?.post)}</strong></div>
        <div title="法典该版本画风串的权重中位数"><small>常用权重{detail?.weightCount?' · '+detail.weightCount+' 串':''}</small><strong>{artist?.weight!=null?'×'+artist.weight:'—'}</strong></div>
        {model==='n5'?<div title={detail?.rankModel||'法典 V5 画师辨识评估'}><small>V5 画得像吗</small><strong>{artist?.score||'未评估'}</strong></div>:
          <div><small>V4.5 参考图</small><strong>{artist?.count??0} 张</strong></div>}
      </div>
      {detail?.rank&&images.some(img=>img.assessed)&&<p>法典识别排名第 {detail.rank} · {detail.rankModel} <button onClick={()=>setIndex(images.findIndex(img=>img.assessed))}>看评估图</button></p>}
      <div className="sd-actions sa-preferences">
        {[['stars',Star,'收藏画师'],['pins',Pin,'每张必出'],['blocked',Ban,'屏蔽'],['custom',Plus,'自选池']].map(([key,Icon,label])=>
          <button key={key} aria-pressed={settings[key].includes(name)} onClick={()=>toggle(key,name)}><Icon size={14}/>{label}</button>)}
      </div>
      <div className="sd-actions sa-primary">
        {origin===name&&study&&<button className="sd-main" onClick={study}>只变这位的权重 · 三档对照</button>}
        {origin!==name&&swap&&<button className="sd-main" onClick={()=>swap(name)}><ArrowLeftRight size={14}/>替换 {origin} · ×{weight}</button>}
        <button onClick={()=>apply(recipeText([{name,weight:origin===name&&weight?weight:1}]))}>单独使用</button>
      </div>
      {msg&&<small role="status">{msg}</small>}
      {related.length>0&&<>
        <h3>{detail.relatedSource==='group'?'同组画师':'画风接近'} <small>{related.length} 位{info?' · V5 关联':''}</small></h3>
        <div className="sa-near">{related.map(item=><button key={item.name} className="sa-tile" title={item.name} aria-label={'查看相近画师 '+item.name} onClick={()=>visit(item)}>
          <span className="sa-frame"><Sample entry={item} name={item.name}/></span><strong>{item.name}</strong>
        </button>)}</div>
      </>}
      <DanbooruSamples name={name}/>
    </section>
  </div>;
}

export function ArtistDetails({artist,book,settings,toggle,close,study,swap,apply}){
  const ref=useRef(null);
  const [dual,setDual]=useState(false);
  const [trail,setTrail]=useState([{...artist,model:book.model}]),[model,setModel]=useState(book.model);
  const current=trail.at(-1),name=current.name;
  const sampleFor=id=>current.entry&&current.model===id?current.entry:id===book.model?book.byTag.get(name):null;
  const summary=sampleFor(model);
  useEffect(()=>{const el=ref.current;el.showModal();return()=>el.close();},[]);
  return <dialog className="sd-artist" ref={ref} onCancel={e=>{e.stopPropagation();close();}} aria-label="画师详情">
    <header className="sa-bar">
      {trail.length>1&&<button aria-label="返回上一位画师" onClick={()=>setTrail(trail.slice(0,-1))}><ArrowLeft size={17}/></button>}
      <BookOpen size={18}/><strong>法典画师</strong>
      <button aria-pressed={dual} onClick={()=>setDual(!dual)}>{dual?'返回详情':'双版并排'}</button>
      {!dual&&<BookSwitch value={model} onChange={setModel} label="详情样张版本"/>}
      <button aria-label="关闭画师详情" onClick={close}><X size={19}/></button>
    </header>
    {dual?<div className="sa-dual">{['n45','n5'].map(id=>
      <ArtistPage key={id+':'+name} model={id} name={name} summary={sampleFor(id)} sideBySide/>)}</div>:
      <ArtistPage key={model+':'+name} {...{model,name,settings,toggle,study,swap,summary,apply}}
        weight={artist.weight} origin={artist.name} visit={item=>setTrail(old=>[...old.slice(-24),{name:item.name,entry:item,model}])}/>}
  </dialog>;
}

export function RecipeInspector({text,setText,prompt,extract,book,open,onPool,onApply}){
  const artists=useMemo(()=>extract(text),[text,extract]);
  const hits=artists.filter(a=>book.byTag.has(a.name)).length;
  return <section className="sa-inspect">
    <div className="sd-line"><strong>拆解画风</strong>
      <button disabled={!prompt} onClick={()=>setText(prompt)}>读取工作台正面词</button></div>
    <textarea aria-label="待拆解的画风串" placeholder="粘贴完整提示词或画师串，例如 1.2::artist:ame usako::, artist:reoen" rows={3} value={text} onChange={e=>setText(e.target.value)}/>
    <div className="sd-line">
      <span>识别 {artists.length} 位画师 · {modelLabel(book.model)} 有图 {hits} 位</span>
      <div className="sd-actions">
        <button onClick={()=>onPool(artists)} disabled={!artists.length}>加入卡池</button>
        <button className="sd-main" disabled={!artists.length} onClick={()=>onApply(recipeText(artists))}>只用画师串</button>
      </div>
    </div>
    <ArtistStrip {...{artists,book,open}}/>
    {text&&!artists.length&&<p>未识别出画师。可用 artist:画师名 明确标记。</p>}
  </section>;
}

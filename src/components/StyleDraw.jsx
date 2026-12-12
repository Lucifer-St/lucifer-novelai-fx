import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {ClipboardPaste,Check,Copy,Dices,Heart,Layers,Lock,LockOpen,Plus,Minus,
  RefreshCw,Save,Shuffle,Sparkles,Star,X,SlidersHorizontal,Combine,Pin,ScanSearch,Search,BookOpen,ArrowRight} from 'lucide-react';
import {api} from '../lib/api.mjs';
import {newSeed} from '../lib/request.mjs';
import {FavoriteTest,QuickTestSwitch,useStyleTest} from './StyleTest';
import {planStyleTest} from '../lib/style-test.mjs';
import {ArtistDetails,ArtistGallery,ArtistStrip,BookSwitch,modelLabel,RecipeInspector,Sample,StyleFilter,useArtistBook} from './StyleAtlas';
import {artistName,deal,DEFAULT_DRAW,extractArtists,matchedSample,MAX_ARTISTS,mixHands,recipeText,replaceOne,weightStudy} from '../lib/style-draw.mjs';
import StyleClipboard from './StyleClipboard';
import './style-draw.css';

const STORE='lucifer-style-draw-v1';
const LETTERS='ABC';
const SOURCES={codex:'法典 · 单画师样张',library:'我的画风卡',atlas:'法典收藏',stars:'收藏画师',custom:'自选画师'};
const COLORS=[['#247bff','#16cbee','#49d7b7','#a383ff'],['#fb6b72','#ff9748','#ffcc46','#f67cc6'],['#8563ff','#c692ff','#74c6ff','#688bf9']];
const flip=(list,name)=>list.includes(name)?list.filter(item=>item!==name):[...list,name];
const unique=values=>[...new Set(values.filter(Boolean))];

function loadDraw(){
  let stored;
  try{stored=JSON.parse(localStorage.getItem(STORE));}catch{}
  const settings={...DEFAULT_DRAW,...stored?.settings};
  if(!Object.hasOwn(SOURCES,settings.source))settings.source='codex';
  for(const key of ['pins','stars','blocked','custom']){
    if(!Array.isArray(settings[key]))settings[key]=[];
  }
  const valid=hand=>Array.isArray(hand)&&hand.length>0&&hand.length<=MAX_ARTISTS&&hand.every(a=>a&&artistName(a.name)===a.name&&a.name&&a.weight>=0.1&&a.weight<=3);
  const liked=Array.isArray(stored?.liked)?stored.liked.filter(valid):[];
  const sets=Array.isArray(stored?.sets)?stored.sets.filter(item=>item?.hands?.length===3&&item.hands.every(valid)):[];
  // Never write legacy history/cursor back, including on the first migration.
  return {settings,liked,sets,quick:stored?.quick===true};
}

function setSignature(hands,model){
  return JSON.stringify([model,hands.map(hand=>hand.map(a=>[a.name,a.weight,!!a.locked]))]);
}

function dealForPool(pool,settings,previous=[]){
  const size=settings.source==='custom'?Math.min(settings.size,pool.length):settings.size;
  return deal(pool,{...settings,size,guarantee:Math.min(settings.guarantee,size)},{previous});
}

function NumberBox({label,value,min=0.1,max=3,step=0.05,onChange}){
  // Keep incomplete decimals editable. Only commit a finite in-range value.
  const [draft,setDraft]=useState(null);
  return <input aria-label={label} type="number" min={min} max={max} step={step} value={draft??value}
    onFocus={e=>e.target.select()} onChange={e=>{
      const raw=e.target.value,n=Number(raw);
      setDraft(raw);
      if(raw!==''&&n>=min&&n<=max&&(step!==1||Number.isInteger(n)))onChange(Math.round(n*100)/100);
    }} onBlur={()=>setDraft(null)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/>;
}

function RecipeCard({trial,book,hand,index,liked,selected,active,settings,action,sample}){
  const letter=LETTERS[index%3];
  const test=useStyleTest(recipeText(hand),trial,letter);
  const locked=a=>a.locked||settings.pins.includes(a.name);
  const color=i=>COLORS[index%3][i]||'hsl('+((i*137+index*60)%360)+' 76% 65%)';
  return <article className={'sd-card'+(active?' is-active':'')} aria-label={'配方 '+letter}
    style={{'--offset':(index%3)*50+'%','--delay':index*58+'ms'}} onClick={e=>{if(!e.target.closest('button,input'))action('focus');}}>
    <div className="sd-cardhead">
      <button className="sd-focus" onClick={()=>action('focus')} aria-label={'查看配方 '+letter}><b>{letter}</b>{hand.length} 位画师</button>
      {test.button}
      {sample&&<a href={sample.url} target="_blank" rel="noreferrer"><img src={sample.url} alt="历史对照"/></a>}
      <button aria-label={'收藏配方 '+letter} aria-pressed={liked} onClick={()=>action('like')}><Heart size={18} fill={liked?'currentColor':'none'}/></button>
    </div>
    {test.panel||<div className={'sd-rows'+(hand.length===1?' single':'')}>
      {hand.map((a,i)=>{
        const item=book.byTag.get(a.name);
        return <div className="sd-row" key={a.name}>
        <button className="sd-portrait" aria-label={'查看样张 '+a.name} onClick={()=>action('artist',a.name)}>
          <Sample name={a.name} entry={item} loading={book.loading}/>
          {item?.count>1&&<small>{item.count} 张</small>}
          {item?.group&&<em>{item.group}</em>}
        </button>
        <button className="sd-name" title={'artist:'+a.name+' · '+(item?.style||'')+' · '+(item?.post??'—')+' post'} onClick={()=>action('artist',a.name)}>
          <i style={{background:color(i)}}/>{settings.stars.includes(a.name)&&<Star size={12} fill="#ffbd32" color="#cb8500"/>}<span>{a.name}</span>
        </button>
        <div className="sd-rowtools">
        <NumberBox label={letter+' 权重 '+a.name} step={0.01} value={a.weight} onChange={weight=>action('weight',{i,weight})}/>
        <button aria-label={letter+' 锁定 '+a.name} aria-pressed={!!locked(a)}
          title={settings.pins.includes(a.name)?'取消每张必出':a.locked?'解除锁定':'保留画师和权重'}
          onClick={()=>action('lock',i)}>{settings.pins.includes(a.name)?<Pin size={15}/>:a.locked?<Lock size={15}/>:<LockOpen size={15}/>}</button>
        <button aria-label={letter+' 只换 '+a.name} title="只换这位画师" disabled={locked(a)} onClick={()=>action('replace',i)}><RefreshCw size={14}/></button>
        </div>
      </div>;})}
    </div>}
    <div className="sd-stripe" aria-label="权重比例">{hand.map((a,i)=><span key={a.name} style={{flex:a.weight,background:color(i)}} title={a.name+' × '+a.weight}/>)}</div>
    <div className="sd-actions">
      <button className="sd-main" onClick={()=>action('apply')}><Sparkles size={15}/>用此画风</button>
      <button title="原卡保留在 A，生成两张不同幅度的变体" onClick={()=>action('branch')}><Layers size={14}/>变体</button>
      <button aria-label={'复制配方 '+letter} onClick={()=>action('copy')}><Copy size={15}/></button>
      <input type="checkbox" aria-label={'选择配方 '+letter} checked={selected} onChange={()=>action('select')}/>
    </div>
  </article>;
}

function ArtistPool({book,styles,filter,setFilter,settings,change,pool,toggle,openArtist,importPool,prompt,draw,ready,warning}){
  const [query,setQuery]=useState('');
  const custom=settings.source==='custom';
  const search=artistName(query);
  const matches=useMemo(()=>{
    if(!search)return [];
    const words=search.split(' ');
    return [...book.index.values()].filter(a=>words.every(word=>
      a.name.includes(word)||a.aliases?.some(n=>n.includes(word))||a.style?.includes(word)||a.group?.includes(word)))
      .sort((a,b)=>Number(b.name===search)-Number(a.name===search)||Number(b.name.startsWith(search))-Number(a.name.startsWith(search))||(b.post||0)-(a.post||0)).slice(0,24);
  },[search,book.index]);
  return <aside className="sd-pool">
    <div className="sd-line"><strong>画师池</strong><small>{pool.length.toLocaleString('en-US')} 位</small></div>
    <label>来源<select aria-label="画师来源" value={settings.source} onChange={e=>change({source:e.target.value})}>
      {Object.entries(SOURCES).map(([key,name])=><option value={key} key={key}>{name}</option>)}
    </select></label>
    {settings.source==='codex'&&<>
      <label>按画风抽取<StyleFilter {...{styles,value:filter,change:setFilter}}/></label>
      <small>{modelLabel(book.model)} 样张 · {book.version||'法典图鉴'}{book.model==='n45'?' · 分类参考 V5':''}</small>
    </>}
    <div className="sd-search">
      <label>{custom?'搜索并勾选画师':'搜索画师'}<span><Search size={15}/>
        <input type="search" aria-label={custom?'自选画师搜索':'搜索画师'} placeholder="画师名、别名或画风" value={query} onChange={e=>setQuery(e.target.value)}/>
      </span></label>
      {search&&<div className="sd-picklist" key={search}>
        {matches.map(a=>{
          const selected=settings.custom.includes(a.name);
          return <div key={a.name}>
            <button aria-label={'预览 '+a.name} onClick={()=>openArtist(a.name,a)}><Sample name={a.name} entry={a}/></button>
            <button className="sd-pick" title={a.name} aria-pressed={custom?selected:undefined}
              aria-label={(custom?'自选 ':'查看 ')+a.name} onClick={()=>custom?toggle('custom',a.name):openArtist(a.name,a)}>
              <span>{a.name}<small>{a.group||a.style||'未分类'}</small></span>
              {custom&&(selected?<Check size={16}/>:<Plus size={16}/>)}
            </button>
          </div>;
        })}
        {!matches.length&&<small>{book.loading?'正在载入法典…':'没有匹配项，试试更短的关键词。'}</small>}
      </div>}
    </div>
    {custom&&<>
      <div className="sd-line sd-picked"><small>已选 {settings.custom.length} 位</small>
        <button disabled={!settings.custom.length} onClick={()=>change({custom:[]})}>清空名单</button></div>
      {settings.custom.length>0&&settings.custom.length<settings.size&&<small>本轮按已选的 {settings.custom.length} 位抽取。</small>}
      <div className="sd-pills">{settings.custom.map(name=><button key={name} onClick={()=>toggle('custom',name)}>{name} ×</button>)}</div>
    </>}
    {warning&&<small role="alert">{warning}</small>}
    {prompt&&<button className="sd-add" onClick={()=>importPool(prompt)}>从当前提示词提取画师</button>}
    <div className="sd-field">每张画师
      <div className="sd-step">
        <NumberBox label="每张画师" value={settings.size} min={1} max={MAX_ARTISTS} step={1} onChange={size=>change({size})}/>
        <button aria-label="减少画师" disabled={settings.size<=1} onClick={()=>change({size:settings.size-1})}><Minus size={15}/></button>
        <button aria-label="增加画师" disabled={settings.size>=MAX_ARTISTS} onClick={()=>change({size:settings.size+1})}><Plus size={15}/></button>
      </div>
    </div>
    <div className="sd-field">权重范围
      <div className="sd-line"><NumberBox label="最低权重" value={settings.low} onChange={low=>change({low})}/>–<NumberBox label="最高权重" value={settings.high} onChange={high=>change({high})}/></div>
    </div>
    <details>
      <summary>偏好与屏蔽</summary>
      <label>收藏倍率<NumberBox label="收藏倍率" value={settings.boost} min={1} max={100} step={1} onChange={boost=>change({boost})}/></label>
      <label>每张保底收藏人数<NumberBox label="保底人数" value={settings.guarantee} min={0} max={settings.size} step={1} onChange={guarantee=>change({guarantee})}/></label>
      <small>点画师名设置收藏、必出或屏蔽。</small>
      {['stars','blocked'].map(key=><div className="sd-pills" key={key}>{settings[key].map(name=><button key={name} onClick={()=>toggle(key,name)}>{key==='stars'?'★ ':'屏蔽 '}{name} ×</button>)}</div>)}
    </details>
    <div className="sd-pills">{settings.pins.map(name=><button key={name} onClick={()=>toggle('pins',name)}><Pin size={13}/>{name} ×</button>)}</div>
    <button className="sd-main sd-shuffle" disabled={!ready} onClick={draw}><Shuffle size={17}/>再抽一组</button>
    <small>抽卡在本机完成，不消耗 Anlas。</small>
  </aside>;
}

export default function StyleDraw({model,initialText,clipboard,trial:job,prompt,comparison,onClose,onApply,onCompare,onSaved,onImport}){
  const ref=useRef(null),init=useRef(false),saveBusy=useRef(false);
  const [saved,setSaved]=useState(loadDraw);
  const {settings,liked,sets,quick}=saved;
  const [group,setGroup]=useState(null);
  const [seed,setSeed]=useState(()=>job.records[0]?.seed??newSeed());
  const trial={...job,seed,quick,setQuick:value=>setSaved(old=>({...old,quick:value})),
    running:job.records.some(r=>r.running),reseed:()=>setSeed(newSeed())};
  const [sampleModel,setSampleModel]=useState(model);
  const book=useArtistBook(sampleModel);
  const [filter,setFilter]=useState('');
  const [paste,setPaste]=useState(initialText??prompt);
  const [tab,setTab]=useState(clipboard?'clip':initialText!=null?'inspect':'draw'),[active,setActive]=useState(0),[chosen,setChosen]=useState([]);
  const [library,setLibrary]=useState([]),[atlas,setAtlas]=useState([]);
  const [past,setPast]=useState([]);
  const [issues,setIssues]=useState({}),[artist,setArtist]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [poolOpen,setPoolOpen]=useState(false),[saving,setSaving]=useState(false);
  const signature=setSignature(group?.hands||[],sampleModel);
  const savedSet=sets.find(s=>setSignature(s.hands,s.model)===signature);
  const hands=group?.hands||[];
  const current=hands[active]||hands[0];
  const currentText=current?recipeText(current):'';
  const testAmount=useMemo(()=>{
    if(!quick||!currentText)return null;
    try{return planStyleTest(currentText,job.model,job.effort,seed,job.anlas).amount;}catch{return null;}
  },[currentText,job.model,job.effort,job.anlas,quick,seed]);
  const last=job.records[0];
  const away=last&&!hands.some(h=>recipeText(h)===last.text&&last.seed===seed);

  const styles=useMemo(()=>{
    const counts=new Map();
    for(const {style} of book.index.values())if(style)counts.set(style,(counts.get(style)||0)+1);
    return [...counts].sort((a,b)=>b[1]-a[1]);
  },[book.index]);
  const codexNames=useMemo(()=>[...book.index.keys()],[book.index]);
  const known=useMemo(()=>new Set(book.byTag.keys()),[book.byTag]);
  const extract=useCallback(text=>extractArtists(text,known),[known]);
  const pool=useMemo(()=>{
    if(settings.source==='codex')return filter?codexNames.filter(name=>book.index.get(name).style===filter):codexNames;
    const maps={custom:settings.custom,stars:settings.stars};
    if(settings.source==='library'||settings.source==='atlas'){
      const items=settings.source==='atlas'?atlas:library;
      return unique(items.flatMap(text=>extract(text).map(a=>a.name)));
    }
    return maps[settings.source];
  },[book.index,codexNames,filter,library,atlas,settings.source,settings.custom,settings.stars,extract]);
  useEffect(()=>{
    const el=ref.current;el.showModal();
    const ctrl=new AbortController(),signal=ctrl.signal;
    const fail=key=>e=>{if(!signal.aborted)setIssues(old=>({...old,[key]:e.message}));};
    api('/api/library',{signal}).then(data=>setLibrary((data.entries||[]).filter(e=>e.kind==='style'||e.category==='画风').map(e=>e.text))).catch(fail('library'));
    api('/api/atlas/favorites?quick=1',{signal}).then(data=>setAtlas((data.items||[]).map(e=>e.tags))).catch(fail('atlas'));
    api('/api/comparisons',{signal}).then(data=>setPast(data.entries||[])).catch(fail('samples'));
    return()=>{ctrl.abort();el.close();};
  },[]);
  useEffect(()=>{
    if(init.current||group||!pool.length||tab!=='draw')return;
    init.current=true;
    try{setGroup({hands:dealForPool(pool,settings)});}catch(e){setError(e.message);}
  },[pool,settings,group,tab]);
  useEffect(()=>{
    try{localStorage.setItem(STORE,JSON.stringify(saved));}
    catch{setError('无法写入浏览器存储，本次收藏和偏好未保存。');}
  },[saved]);
  useEffect(()=>{
    if(!message)return;
    const timer=setTimeout(()=>setMessage(''),3000);
    return()=>clearTimeout(timer);
  },[message]);

  function run(task){
    setMessage('');setError('');
    try{return task();}catch(e){setError(e.message);}
  }
  function change(patch){
    if('size' in patch)patch.guarantee=Math.min(settings.guarantee,patch.size);
    setSaved(old=>({...old,settings:{...old.settings,...patch}}));setError('');
  }
  function toggle(key,name){
    const patch={[key]:flip(settings[key],name)};
    if(key==='pins')patch.blocked=settings.blocked.filter(n=>n!==name);
    if(key==='blocked')patch.pins=settings.pins.filter(n=>n!==name);
    change(patch);
  }
  function resetSelection(){
    setTab('draw');setActive(0);setChosen([]);setPoolOpen(false);
    ref.current?.querySelector('.sd-body')?.scrollTo(0,0);
    ref.current?.querySelector('.sd-grid')?.scrollTo(0,0);
  }
  function push(next,note){
    setGroup({hands:next,note});
    resetSelection();
  }
  function saveSet(){
    if(hands.length!==3||savedSet)return;
    const item={id:crypto.randomUUID(),model:sampleModel,hands:structuredClone(hands)};
    setSaved(old=>({...old,sets:[item,...old.sets]}));
    setMessage('已收藏 A/B/C 整组，含画师顺序、权重和锁定状态。');
  }
  function drawFromGallery(names){
    run(()=>{
      const size=Math.min(settings.size,names.length);
      const params={...settings,size,guarantee:Math.min(size,settings.guarantee),source:'codex'};
      const next=deal(names,params,{previous:hands});
      change(params);
      push(next,'从画师图鉴抽取');
    });
  }
  function draw(){
    run(()=>{
      const next=dealForPool(pool,settings,hands);
      push(next);
      if(next.length<3)setMessage('当前画师和权重范围能组成的不同配方较少。');
    });
  }
  function revise(index,hand){
    const updated=hands.map((h,i)=>i===index?hand:h);
    setGroup({...group,hands:updated});
    setActive(index);
  }
  function addToPool(artists){
    if(!artists.length){setError('没有识别到画师。请使用 artist:画师名。');return false;}
    const custom=unique([...settings.custom,...artists.map(a=>a.name)]);
    change({custom,source:'custom',size:Math.min(MAX_ARTISTS,custom.length,settings.size),guarantee:0});
    const original=artists.slice(0,MAX_ARTISTS);
    push([original],'提取的画风');
    setMessage('已加入自选池，保留原配比'+(artists.length>MAX_ARTISTS?'（只展示前 12 位）':'')+'。');
    return true;
  }
  function importPool(text){return addToPool(extract(text));}
  async function save(text){
    if(!text.trim()||saveBusy.current)return;
    saveBusy.current=true;setSaving(true);setError('');
    try{
      const title=extract(text).slice(0,3).map(a=>a.name).join(' × ').slice(0,60)||text.trim().slice(0,30);
      await api('/api/library',{method:'POST',body:{kind:'snippet',category:'画风',title,text,cover:'',sourceUrl:'',notes:'',payload:null}});
      onSaved();setLibrary(list=>[text,...list]);setMessage('已存入「卡片 / 预设」的画风分类。');
    }catch(e){setError(e.message);throw e;}
    finally{saveBusy.current=false;setSaving(false);}
  }
  function onCard(index,type,value){
    const hand=hands[index],text=recipeText(hand);
    if(type==='focus'){
      if(active!==index)setActive(index);
      return;
    }
    run(()=>{
      setActive(index);
      if(type==='like'){
        const match=liked.find(h=>recipeText(h)===text);
        if(!match&&liked.length>=150)throw Error('收藏夹已满，请先移除一条收藏或保存到卡片库。');
        setSaved(old=>({...old,liked:match?liked.filter(h=>h!==match):[hand,...liked]}));
      }
      if(type==='artist')setArtist({name:value,index,weight:hand.find(a=>a.name===value).weight});
      if(type==='select')setChosen(flip(chosen,index).sort());
      if(type==='copy')navigator.clipboard.writeText(text).then(()=>setMessage('配方已复制。')).catch(()=>setError('浏览器未允许复制，请在下方选中配方复制。'));
      if(type==='apply')onApply(text);
      if(type==='weight')revise(index,hand.map((a,i)=>i===value.i?{...a,weight:value.weight}:a));
      if(type==='lock'){
        if(settings.pins.includes(hand[value].name))toggle('pins',hand[value].name);
        else revise(index,hand.map((a,i)=>i===value?{...a,locked:!a.locked}:a));
      }
      if(type==='replace')revise(index,replaceOne(hand,value,pool,settings));
      if(type==='branch'){
        const next=deal(pool,settings,{parent:hand,previous:hands});
        if(next.length===1)throw Error('没有新的组合，请扩大画师池或权重范围。');
        push(next,'A 原卡 · B 微调 · C 重抽');
      }
    });
  }
  function compare(){
    run(()=>{
      const texts=(chosen.length?chosen:hands.map((_,i)=>i)).map(i=>recipeText(hands[i]));
      if(texts.length<2)throw Error('请选择两张或三张配方。');
      const hasExisting=comparison.config.enabled||Object.values(comparison.config.overrides).some(v=>Object.keys(v).length);
      if(hasExisting&&!window.confirm('以当前方案为底稿，替换已有 A/B/C 对照设置？返回工作台后可撤销应用。'))return;
      onCompare(texts);
    });
  }
  const warning=issues[settings.source]||
    (!pool.length&&!book.loading&&settings.source!=='custom'?'当前来源没有可抽画师。请更换来源或添加画师。':'');
  const openArtist=(name,entry)=>setArtist({name,entry});
  const strip=artists=><ArtistStrip {...{artists,book}} compact open={openArtist}/>;
  const canChange=artist&&artist.index===active&&current?.some(row=>row.name===artist.name&&!row.locked)&&!settings.pins.includes(artist.name);
  function swap(name){
    if(settings.blocked.includes(name)||current.some(a=>a.name===name)){
      setArtist(null);setError('这位画师已在本卡或屏蔽名单中，没有替换。');return;
    }
    const next=current.map(row=>row.name===artist.name?{...row,name}:row);
    setArtist(null);
    push([current,next],'A 原卡 · B 换一位');
  }
  return createPortal(<dialog ref={ref} className="sd-dialog" aria-label={tab==='clip'?'剪贴板读图':'画风抽卡'} onCancel={onClose} data-local-image-drop>
    <header className="sd-header">
      {tab==='clip'?<h2 className="sd-clip-title"><ClipboardPaste size={23}/>剪贴板读图</h2>:<>
      <h2><Dices size={26}/>画风抽卡</h2>
      <nav>{[['draw',Layers,'抽卡台'],['gallery',BookOpen,'画师图鉴'],['inspect',ScanSearch,'拆解画风'],['liked',Heart,'收藏']].map(([id,Icon,label])=>
        <button key={id} aria-pressed={tab===id} onClick={()=>{setTab(id);setError('');setMessage('');}}><Icon size={17}/>{label}</button>)}</nav>
      </>}
      <BookSwitch value={sampleModel} onChange={id=>{setFilter('');setSampleModel(id);}}/>
      <button aria-label={tab==='clip'?'关闭剪贴板读图':'关闭画风抽卡'} onClick={onClose}><X size={20}/></button>
    </header>
    {(error||message)&&<div className="sd-status" role={error?'alert':'status'}>{error||message}<button aria-label="关闭提示" onClick={()=>{setError('');setMessage('');}}><X size={14}/></button></div>}
    {book.error&&<div className="sd-status" role="alert">{book.error} 暂时无法预览法典样张。<button onClick={book.retry}>重试法典</button></div>}
    {book.warnings?.length>0&&<div className="sd-status" role="status">{book.warnings.join(' · ')}</div>}
    {sampleModel!==model&&<div className="sd-status" role="status">当前查看 {modelLabel(sampleModel)} 样张，工作台仍使用 {modelLabel(model)}。切换样张不会更改生图模型。</div>}
    {tab==='gallery'&&<ArtistGallery {...{book,styles,filter,setFilter,settings,toggle}} open={openArtist} draw={drawFromGallery}/>}
    {tab==='inspect'&&<RecipeInspector {...{prompt,extract,book,onApply}} text={paste} setText={setPaste} open={openArtist} onPool={addToPool}/>}
    {tab==='clip'&&<section className="sd-clip">
      <StyleClipboard renderArtists={strip} onImport={onImport} onPool={addToPool} onSave={save} extractArtists={extract}/>
    </section>}
    {tab==='liked'&&<section className="sd-liked">
      {liked.length>0&&<div className="sd-actions"><QuickTestSwitch checked={quick} onChange={trial.setQuick}/>
        {quick&&<small>点击测试直接生成 1 张，可能消耗额度。</small>}</div>}
      {!liked.length&&!sets.length&&<p>点「收藏整组」保留 A/B/C，也能用爱心单独收藏一张。</p>}
      {sets.length>0&&<h3>整组收藏</h3>}
      {sets.map(item=><article key={item.id} className="sd-set">
        <div className="sd-line">
          <strong>{modelLabel(item.model)} · A / B / C</strong>
          <div className="sd-actions">
            <button className="sd-main" onClick={()=>{setFilter('');setSampleModel(item.model);push(structuredClone(item.hands));}}>载入整组</button>
            <button onClick={()=>setSaved(old=>({...old,sets:old.sets.filter(s=>s.id!==item.id)}))}>取消整组收藏</button>
          </div>
        </div>
        <div className="sd-set-grid">{item.hands.map((hand,i)=><div key={i}><b>{LETTERS[i]}</b>
          {item.model===sampleModel?strip(hand):<code>{recipeText(hand)}</code>}
        </div>)}</div>
      </article>)}
      {liked.length>0&&<h3>单卡收藏</h3>}
      {liked.map(hand=><article key={recipeText(hand)}>
        {strip(hand)}<code>{recipeText(hand)}</code>
        <div className="sd-actions">
          <button className="sd-main" onClick={()=>onApply(recipeText(hand))}>用此画风</button>
          <FavoriteTest text={recipeText(hand)} trial={trial}/>
          <button onClick={()=>push([hand,...hands.filter(h=>recipeText(h)!==recipeText(hand)).slice(0,2)],'收藏回桌')}>放回抽卡台</button>
          <button onClick={()=>setSaved(old=>({...old,liked:liked.filter(h=>h!==hand)}))}>取消收藏</button>
        </div>
      </article>)}
    </section>}
    {tab==='draw'&&<div className={'sd-body'+(poolOpen?' show-pool':'')}>
      <ArtistPool {...{settings,change,pool,toggle,book,styles,filter,setFilter,openArtist,importPool,prompt,draw,warning}} ready={!!pool.length||!!settings.pins.length}/>
      <div className="sd-work">
        <div className="sd-toolbar">
          <div className="sd-actions sd-group-tools">
            {hands.length===3&&<button aria-pressed={!!savedSet} disabled={!!savedSet} onClick={saveSet}>
              <Heart size={15} fill={savedSet?'currentColor':'none'}/>{savedSet?'已收藏整组':'收藏整组'}
            </button>}
            <QuickTestSwitch checked={quick} onChange={trial.setQuick}/>
            {quick&&<small>每次 1 张 · 预计 {testAmount??'未知'} Anlas</small>}
          </div>
          <div className="sd-actions">
            {group?.note&&<small className="sd-group-note">{group.note}</small>}
            <button className="sd-compact" aria-expanded={poolOpen} onClick={()=>setPoolOpen(v=>!v)}><SlidersHorizontal size={14}/>画师池</button>
            <button className="sd-compact sd-main" onClick={draw}><Shuffle size={14}/>再抽</button>
            {chosen.length===2&&<button onClick={()=>run(()=>{
              const [a,b]=chosen.map(i=>hands[i]);
              push([a,b,mixHands(a,b,settings)],'A + B 混合成 C');
            })}><Combine size={15}/>混合</button>}
            <button className="sd-compare" disabled={hands.length<2||chosen.length===1} onClick={compare}
              title="仅准备对照，不会直接生图。勾选卡片可只对比其中两张。">
              同种子对照 {chosen.length||hands.length||''}<ArrowRight size={14}/></button>
          </div>
        </div>
        {away&&<div className="sd-status"><span>{last.running?'正在试画':last.error?'试画未完成':'最近一次试画'}</span>
          <button onClick={()=>{setSeed(last.seed);push([extractArtists(last.text)]);}}>查看试画</button></div>}
        <div className="sd-grid">
          {hands.map((hand,index)=><RecipeCard key={index} {...{hand,index,settings,book,trial}} active={active===index}
            sample={matchedSample(hand,[comparison.record,...past])}
            selected={chosen.includes(index)} liked={liked.some(v=>recipeText(v)===recipeText(hand))}
            action={(type,value)=>onCard(index,type,value)}/>)}
          {!hands.length&&<p>{book.loading?'正在读取法典单画师词典…':'请选择来源，点击「再抽一组」。'}</p>}
        </div>
        {current&&<div className="sd-hints">{quick?'一键试画已开启，点击测试直接生成，可能消耗额度。':'试画使用工作台模型与默认参数，结果可在卡内查看。'} 勾选两张可混合。</div>}
        {current&&<footer className="sd-footer">
          <label htmlFor="sd-recipe">{LETTERS[active]||'A'} 配方</label>
          <textarea id="sd-recipe" rows={2} spellCheck={false} value={currentText} readOnly onFocus={e=>e.target.select()}/>
          <button className="sd-main" disabled={saving||!currentText.trim()} onClick={()=>save(currentText).catch(()=>{})}><Save size={15}/>保存卡片</button>
        </footer>}
      </div>
    </div>}
    {artist&&<ArtistDetails {...{artist,book,settings,toggle}} close={()=>setArtist(null)}
      swap={canChange?swap:null} apply={onApply}
      study={canChange?()=>{
        push(weightStudy(current,artist.name),'单人调权 · 低 / 中 / 高');setArtist(null);
      }:null}/>}
  </dialog>,document.body);
}

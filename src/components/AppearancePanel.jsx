import {useEffect,useState} from 'react';
import {LOADING_SKINS,LOADING_ILLUSTRATED_COUNT,RANDOM_LOADING_SKIN,WORKBENCH_SKINS,CHARACTER_UI_SKINS,getLoadingSkin,galSkin,swapPortrait} from '../lib/loading-skins.mjs';
import {Shuffle} from 'lucide-react';
import LoadingArtwork from './LoadingArtwork';
import {WorkbenchSwatch} from './WorkbenchTheme';
// Keep Classic first even when new themes are inserted at the registry front.
const WORKBENCH_CHOICES=[...WORKBENCH_SKINS.filter(s=>s.id==='classic'),...WORKBENCH_SKINS.filter(s=>s.id!=='classic')];
const DARK_SKINS=new Set(['lemmtear','exstia-magica']);
const SKIN_GROUPS=[
 {id:'classic',label:'经典',match:s=>s.id==='classic'},
 {id:'gal',label:'作品主题',match:s=>!!galSkin(s.id)},
 {id:'exstia',label:'ExS-TiA 系列',match:s=>s.id.startsWith('exstia')},
 {id:'original',label:'原创企划',match:s=>['teresa','book-contract','symphonic','elixir','lemmtear'].includes(s.id)},
 {id:'precure',label:'侦探手记',match:s=>s.id.startsWith('precure-')},
];
export default function AppearancePanel({value,onChange,error}){
 const [installed,setInstalled]=useState([]);
 const [busy,setBusy]=useState(false);
 const [failed,setFailed]=useState(false);
 const missing=id=>galSkin(id)&&id!=='wings'&&!installed.includes(id);
 useEffect(()=>{
  if(busy)return;
  const controller=new AbortController();
  fetch('/api/theme-art',{signal:controller.signal}).then(r=>r.json()).then(data=>{
   if(Array.isArray(data.installed))setInstalled(data.installed);
  }).catch(()=>{});
  return ()=>controller.abort();
 },[busy]);
 async function downloadArt(){
  setBusy(true);
  setFailed(false);
  try{
   const response=await fetch('/api/theme-art',{method:'POST',headers:{'X-FX-Action':'theme-art'}});
   const data=await response.json();
   if(!response.ok||!Array.isArray(data.installed))throw Error();
   setInstalled(data.installed);
   setFailed(data.installed.length<5);
  }catch{setFailed(true);}
  finally{setBusy(false);}
 }
 const selected=getLoadingSkin(value.loadingSkin);
 const random=value.loadingSkin==='random';
 const seen=new Set();
 const groups=SKIN_GROUPS.map(g=>{const items=WORKBENCH_CHOICES.filter(s=>!seen.has(s.id)&&g.match(s));items.forEach(s=>seen.add(s.id));return {...g,items};}).filter(g=>g.items.length);
 const rest=WORKBENCH_CHOICES.filter(s=>!seen.has(s.id));
 if(rest.length)groups.push({id:'other',label:'其他',items:rest});
 return <div className="appearance-workspace">
  <fieldset className="workbench-skin-fieldset"><legend>工作台皮肤</legend><p className="appearance-hint">换一套陪伴创作的装帧。加载画面可在下方独立选择。</p><div className="workbench-skin-groups">{groups.map(group=><div className="workbench-skin-group" key={group.id}><h4 className="workbench-skin-group-title">{group.label}</h4>
  {group.id==='gal'&&group.items.some(s=>missing(s.id))&&<div className="gal-options">
   <button type="button" disabled={busy} onClick={downloadArt}>{busy?'正在下载…':'下载作品插画'}</button>
   <span role="status">{failed?'部分插画未就绪。请重试，已下载的插画会保留。':'从作品官网与 Steam 下载约 9 MB，之后可离线使用。'}</span>
  </div>}
  {group.id==='gal'&&galSkin(value.workbenchSkin)&&<div className="gal-options">
   <button type="button" aria-pressed={!!value.alternatePortraits?.includes(value.workbenchSkin)}
    onClick={()=>onChange(swapPortrait(value))}>切换当前立绘</button>
   <span>也可在图像模型旁切换，每款单独记忆。</span>
  </div>}
  <div className="workbench-skin-grid" data-skin-group={group.id}>{group.items.map(s=><label key={s.id} className={'workbench-skin-choice'+(value.workbenchSkin===s.id?' chosen':'')}>
   <input type="radio" name="workbench-skin" disabled={!!missing(s.id)} value={s.id} checked={value.workbenchSkin===s.id} onChange={()=>onChange({workbenchSkin:s.id})} aria-label={s.name}/>
   <span className={'workbench-skin-thumb '+s.id} aria-hidden="true">{missing(s.id)?<small>待下载</small>:<WorkbenchSwatch skin={s.id}/>}</span>
   <span className="workbench-skin-label"><strong>{s.name}</strong><small>{s.subtitle}</small><span className="workbench-skin-badges">{DARK_SKINS.has(s.id)||s.dark?<i className="skin-badge is-dark">暗色</i>:<i className="skin-badge">浅色</i>}{(CHARACTER_UI_SKINS.includes(s.id)||galSkin(s.id))&&<i className="skin-badge is-char">角色装饰</i>}</span></span>
  </label>)}</div></div>)}</div>
  <label className="appearance-character-controls"><input type="checkbox" aria-label="角色装饰" aria-describedby="appearance-character-hint" checked={value.characterDecorations} onChange={e=>onChange({characterDecorations:e.target.checked})}/>角色装饰<span id="appearance-character-hint">Teresa、Sacred Lineage 与 Symphonic 的角色图标和按钮，保留动作文字。作品主题可隐藏顶栏头像与生成按钮装饰。</span></label></fieldset>
  <div className="appearance-columns"><section>
   <fieldset className="loading-skin-fieldset"><legend>加载画面</legend><p className="appearance-hint">只改变新图等待时的画面，与你正在查看的作品分开。</p>
    <div className="loading-skin-grid">{[RANDOM_LOADING_SKIN,...LOADING_SKINS].map(s=><label key={s.id} className={'loading-skin-choice'+(s.id===value.loadingSkin?' chosen':'')}>
     <input type="radio" name="loading-skin" value={s.id} checked={s.id===value.loadingSkin} onChange={()=>onChange({loadingSkin:s.id})} aria-label={s.name+' · '+s.subtitle}/>
     <span className={'loading-skin-thumb loading-thumb-'+(s.layout||'cutout')}>{s.image?<img src={s.image} alt="" width={s.width||1254} height={s.height||1254} loading="lazy" decoding="async"/>:s.id==='random'?<Shuffle className="random-skin-icon" size={34} aria-hidden="true"/>:<span aria-hidden="true">✧</span>}</span>
     <span className="loading-skin-label"><strong>{s.name}</strong><small>{s.subtitle}</small></span>
    </label>)}</div>
   </fieldset>
   <label className="appearance-motion"><input type="checkbox" checked={value.motion==='off'} onChange={e=>onChange({motion:e.target.checked?'off':'system'})}/>减少动态效果<span>也会遵循系统的减少动态设置</span></label>
   {error&&<p className="appearance-error" role="status">{error}</p>}
  </section><aside className="appearance-live"><span>{random?'随机切换规则':'加载卡预览'}</span><div>{random?<div className="random-skin-preview"><Shuffle size={40}/><strong>每次生成，换一个陪伴</strong><p>从 {LOADING_ILLUSTRATED_COUNT} 套插画中随机选一张，避开刚用过的画面。整次等待保持不变，简洁黑卡不参与抽选。</p></div>:<LoadingArtwork skinId={selected.id} elapsed={0} motion={value.motion}/>}</div><p>{random?'每次提交时抽选，生成中不会跳换。':selected.name}<br/>偏好保存在本机。</p></aside></div>
 </div>;
}

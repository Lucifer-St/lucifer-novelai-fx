import {useId} from 'react';
import {RefreshCw} from 'lucide-react';
import {ChevronDown} from 'lucide-react';
import {DEFAULT_MODEL,CURATED_V5,SUPPORTED_MODELS} from '../lib/model-policy.mjs';
import './model-chooser.css';
const models=[...SUPPORTED_MODELS].sort((a,b)=>Number(b.v5)-Number(a.v5));
export default function ModelChooser({value,onChange,effort,onEffort,mode,portrait,alternate,onSwapPortrait}){
 const id=useId();
 return <>
 <div className="model-block model-chooser">
  <label htmlFor={id}>图像模型</label>
  <div className="model-chooser-control">
   <select id={id} aria-label="图像模型" value={value} onChange={event=>onChange(event.target.value)}>
    {models.map(model=><option key={model.id} value={model.id}>{model.name.replace(/^NovelAI Diffusion\s+/,'')}</option>)}
   </select>
   <ChevronDown size={15} aria-hidden="true"/>
  </div>
  {portrait&&<button type="button" className="gal-swap" aria-label="切换立绘"
    title={portrait.name+' · '+(alternate?'恢复默认立绘':'切换立绘')} aria-pressed={alternate} onClick={onSwapPortrait}>
    <RefreshCw size={12} aria-hidden="true"/>{portrait.id==='wings'?(alternate?'变身':'常服'):'换立绘'}
  </button>}
 </div>
 {value===DEFAULT_MODEL&&<div className="model-effort">
  <div className="model-effort-toggle" role="group" aria-label="Effort">
   <span>Effort</span>
   {['medium','high'].map(option=><button key={option} type="button"
    aria-pressed={(effort??'high')===option}
    onClick={()=>onEffort(option)}>{option==='medium'?'Medium':'High'}</button>)}
  </div>
  {effort==='medium'&&<small>固定 14 步 · Euler Ancestral · Heavy 负面预设</small>}
 </div>}
 {value===CURATED_V5&&mode==='infill'&&<p className="model-effort">局部重绘使用 V4.5 Curated。</p>}
 </>;
}

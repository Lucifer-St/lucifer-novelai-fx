import {useEffect,useMemo,useState} from 'react';
import {Copy,RotateCcw} from 'lucide-react';
import {comparisonPreview,variantEdits} from '../lib/comparison.mjs';
import {comparisonDetails,imageDifferences} from '../lib/compare-images.mjs';
import {ComparisonLightbox} from './ComparisonViewer';
import ComparisonChanges from './ComparisonChanges';
import FeatureDialog from './FeatureDialog';
import './comparison-panel.css';

function counts(summary){
 return `提交 ${summary.submissions} 次，${summary.combinations} 种不同组合`;
}
export function ComparisonConfirmation({comparison:c}){
 const pending=c.confirmation;
 if(!pending)return null;
 const matching=pending.groups.filter(group=>group.length>1).map(group=>group.join('、')).join(' 和 ');
 return <FeatureDialog title="对照中有重复请求" onClose={()=>pending.resolve(false)}>
  <div className="comparison-confirmation" onKeyDownCapture={event=>{
   if(event.key==='Enter'&&(event.ctrlKey||event.metaKey||event.repeat))event.preventDefault();
  }}>
   <strong>计划{counts(pending)}</strong>
   {matching&&<p>{matching} 在同一轮的实际生成参数相同。</p>}
   {pending.locked&&pending.rounds>1&&<p>已锁定全部轮次的 seed，每轮都会重复相同的请求。</p>}
   <p>重复请求也会消耗用量，可能产生费用。可返回修改方案或减少轮数。</p>
   <div className="row-buttons">
    <button onClick={()=>pending.resolve(false)}>返回修改</button>
    <button className="primary" onClick={()=>pending.resolve(true)}>保留重复并提交 {pending.submissions} 次</button>
   </div>
  </div>
 </FeatureDialog>;
}

export function ComparisonControls({comparison:c,base}){
 const {config,variant}=c;
 const [showChanges,setShowChanges]=useState(false);
 const preview=useMemo(()=>{
  if(!config.enabled)return null;
  try{return comparisonPreview(base,config);}catch{return null;}
 },[base,config]);
 const edits=config.enabled&&variant!=='A'?variantEdits(base,config,variant):[];
 function change(patch){c.setConfig(current=>({...current,...patch}));}
 function restore(key){
  const overrides={...config.overrides[variant]};
  delete overrides[key];
  change({overrides:{...config.overrides,[variant]:overrides}});
 }
 return <section className="comparison-controls">
  <label className="toggle comparison-enable">
   <input type="checkbox" checked={config.enabled} onChange={event=>c.enable(event.target.checked)}/>
   <span>开启 A/B/C 对照<small>同轮共用种子 · 串行生成</small></span>
  </label>
  <button className="comparison-history" disabled={c.busy||c.reading} onClick={()=>c.load()}>
   {c.reading?'正在读取…':'查看对照记录'}
  </button>
  {config.enabled&&<>
   <div className="compare-config">
    <select aria-label="对照模式" value={config.mode} disabled={c.busy} onChange={event=>{
     const mode=event.target.value;
     change({mode});
     if(mode==='AB'&&variant==='C')c.setVariant('A');
    }}><option>AB</option><option>ABC</option></select>
    <label>轮数<input aria-label="对照轮数" type="number" min="1" max="20" value={config.rounds} disabled={c.busy} onChange={event=>change({rounds:Number(event.target.value)})}/></label>
    <label className="toggle"><input type="checkbox" checked={config.locked} disabled={c.busy} onChange={event=>change({locked:event.target.checked})}/>全轮锁定 seed</label>
   </div>
   {config.rounds>1&&<p className="hint">{config.locked?'每轮都用同一个种子。':Number(base.seed)>=0?'首轮用当前种子，后续每轮换种。':'每轮随机换种，同轮各方案共用。'}</p>}
   <label className="toggle opus-mode"><input type="checkbox" checked={!!config.noAnlas} disabled={c.busy} onChange={event=>change({noAnlas:event.target.checked})}/>0 Anlas 模式（Opus）</label>
   {config.noAnlas&&<p className="hint">每次 1 张，≤ 28 步、≤ 1,048,576 像素。含附加费在内，每项都须预估为 0。仍会消耗 V5 额度，账户和实际费用未核验。</p>}
   <div className="variant-tabs">
    {[...config.mode].map(v=><button key={v} className={variant===v?'selected':''} onClick={()=>c.setVariant(v)}>
     {v}{v!=='A'&&<small>{preview?`${preview.diffs[v].length} 处差异`:'待校验'}</small>}
    </button>)}
   </div>
   {preview&&<p className="hint comparison-counts">{counts(preview.summary)}{preview.summary.combinations<preview.summary.submissions?'，有重复。':'。'}</p>}
   {preview&&<details className="comparison-fields" onToggle={event=>setShowChanges(event.currentTarget.open)}>
    <summary>提交前查看变化字段</summary>
    {showChanges&&Array.from(config.mode).slice(1).map(label=>{
     const [a,b]=comparisonDetails([{diff:[]},{diff:preview.diffs[label]}]);
     return <section key={label}><strong>A → {label}</strong><ComparisonChanges rows={imageDifferences(a,b)}/></section>;
    })}
   </details>}
   <p className="hint">正在编辑 {variant}，{variant==='A'?'作为基准方案':'未修改字段继承 A'}。差异按实际请求计算。</p>
   {variant!=='A'&&<div className="comparison-actions">
    <button onClick={()=>change({overrides:{...config.overrides,[variant]:{}}})}><RotateCcw size={12}/>恢复继承 A</button>
    {variant==='C'&&<button onClick={()=>change({overrides:{...config.overrides,C:structuredClone(config.overrides.B)}})}><Copy size={12}/>复制 B</button>}
   </div>}
   {edits.length>0&&<details>
    <summary>已编辑的字段（含本地备注）</summary>
    {edits.map(d=><div className="diff-row" key={d.key}><code>{d.key}</code><small>{String(typeof d.after==='object'?JSON.stringify(d.after):d.after).slice(0,160)}</small>
     <button aria-label={`恢复继承 ${d.key}`} onClick={()=>restore(d.key)}>还原</button></div>)}
   </details>}
   {c.busy&&<button className="wide" onClick={c.stop}>停止后续任务</button>}
  </>}
 </section>;
}

export function ComparisonBoard({comparison:c,onSelect,onSave,picks,onRecover,recovering=false}){
 const r=c.record;
 const [round,setRound]=useLocalRound(r?.id),[zoom,setZoom]=useLocalZoom(r?.id);
 const [viewer,setViewer]=useState(null);
 const details=useMemo(()=>r?comparisonDetails(r.jobs):[],[r]);
 if(!r)return null;
 const jobs=r.jobs.filter(j=>j.round===Math.min(round,r.rounds));
 const visible=job=>picks?.ready&&!picks.privateKeys.has(job.result.id+':0');
 const available=r.jobs.flatMap((job,i)=>{
  if(!job.result?.images?.[0]?.url||!visible(job))return [];
  return [{key:job.round+'-'+job.variant,url:job.result.images[0].url,label:'方案 '+job.variant+' · 第 '+job.round+' 轮',round:job.round,detail:details[i],job}];
 });
 const candidates=available.filter(item=>item.round===jobs[0]?.round);
 const base=candidates.find(item=>item.job.variant==='A');
 const first=candidates[0]||available[0];
 const second=candidates[1]||available.find(item=>item!==first);
 function open(current,pin){
  if(current)setViewer({record:r.id,current:current.key,pin:pin?.key||''});
 }
 function actions({job}){
  return <>
   <button type="button" disabled={c.busy||c.reading} onClick={()=>{setViewer(null);c.adopt(job);}}>采用 {job.variant}</button>
   <button type="button" onClick={()=>onSave(job.result,0)}>保存</button>
  </>;
 }
 return <section className="comparison-board">
  <header>
   <div><strong>A/B/C 对照</strong><small>{r.status} · {r.jobs.filter(j=>j.status==='success').length}/{r.jobs.length} 完成</small></div>
   <select aria-label="对照记录" value={r.id} disabled={c.busy||c.reading} onChange={event=>c.load(event.target.value)}>
    {[r,...c.records.filter(x=>x.id!==r.id)].map(x=><option key={x.id} value={x.id}>{new Date(x.createdAt).toLocaleString('zh-CN')} · {x.mode} × {x.rounds}</option>)}
   </select>
  </header>
  <div className="compare-board-tools">
   <label>轮次<select disabled={c.reading} aria-label="结果轮次" value={Math.min(round,r.rounds)} onChange={event=>setRound(Number(event.target.value))}>
    {Array.from({length:r.rounds},(_,i)=><option key={i} value={i+1}>{i+1}</option>)}
   </select></label>
   <label>同步缩放<input aria-label="对照同步缩放" type="range" min="1" max="3" step=".25" value={zoom} onChange={event=>setZoom(Number(event.target.value))}/></label>
   <button onClick={()=>setZoom(1)}>适合</button>
   <button type="button" disabled={!second} onClick={()=>open(second,first)}>大图对照</button>
   <button type="button" disabled={!first} onClick={()=>open(first)}>逐张全屏</button>
  </div>
  <div className="compare-grid" style={{gridTemplateColumns:`repeat(${jobs.length},minmax(0,1fr))`}}>
   {jobs.map(j=>{
    const candidate=candidates.find(item=>item.job===j);
    const hidden=!picks?.ready||(j.result&&!visible(j))||(j.error?.recoveryId&&picks.privateKeys.has(j.error.recoveryId+':0'));
    const changes=candidate&&base?imageDifferences(base.detail,candidate.detail):null;
    const alternate=candidates.find(item=>item!==candidate)||available.find(item=>item!==candidate);
    return <article key={j.variant}>
    <div className="section-label"><strong>{j.variant}</strong><span>{j.status}</span></div>
    <div className="compare-image">{candidate?<img style={{transform:`scale(${zoom})`}} src={candidate.url} alt={`方案 ${j.variant} 第 ${j.round} 轮`}/>:<span>{hidden?'已隐藏':j.error?.message||'等待结果'}</span>}</div>
    {!hidden&&<>
    <small>Seed {j.seed}{changes&&' · '+changes.length+' 处差异'}</small>
    <div className="compare-item-actions">
     {onRecover&&j.error?.recoveryId&&<button type="button" disabled={recovering||c.busy||c.reading} onClick={()=>onRecover(j)}>仅补存文件</button>}
     <button disabled={!j.result} onClick={()=>onSelect(j.result)}>查看单图</button>
     <button disabled={!j.result||c.busy||c.reading} onClick={()=>c.adopt(j)}>采用 {j.variant}</button>
     <button disabled={!j.result?.images?.length} onClick={()=>onSave(j.result,0)}>保存</button>
     <button type="button" disabled={!candidate||!alternate} onClick={()=>open(alternate,candidate)}>固定 {j.variant} 对照</button>
    </div>
    {changes&&<details><summary>参数差异</summary><ComparisonChanges rows={changes}/></details>}
    </>}
   </article>;})}
  </div>
  {viewer?.record===r.id&&available.some(item=>item.key===viewer.current)&&
   <ComparisonLightbox items={available} initialKey={viewer.current} initialPin={viewer.pin} onClose={()=>setViewer(null)} actions={actions}/>}
 </section>;
}
function useLocalRound(id){const [r,set]=useState(1);useEffect(()=>set(1),[id]);return [r,set];}
function useLocalZoom(id){const [r,set]=useState(1);useEffect(()=>set(1),[id]);return [r,set];}

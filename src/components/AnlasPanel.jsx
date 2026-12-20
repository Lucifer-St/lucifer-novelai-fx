import {useEffect,useState} from 'react';
import {api} from '../lib/api.mjs';
import './anlas-billing.css';
import OpusUsagePanel from './OpusUsagePanel';
export default function AnlasPanel({payload,estimate,ledger,onError,onChanged,onReset}){
 const [amount,setAmount]=useState(''),[price,setPrice]=useState(''),[note,setNote]=useState('');
 async function load(){
   try{onChanged?.(await api('/api/anlas'));}
   catch(e){onError(e.message);}
 }
 useEffect(()=>{load();},[]);
 const [checking,setChecking]=useState(false),[receipt,setReceipt]=useState(null);
 async function update(body){
  try{
   const result=await api('/api/anlas',{method:'POST',body});
   if(body.action==='reconcileGateway')setReceipt({id:body.id,...result});
   await load();
  }catch(e){onError(e.message);}
 }
 async function reconcile(id){
  setChecking(true);setReceipt(null);
  try{await update({action:'reconcileGateway',id});}finally{setChecking(false);}
 }
 const gateway=ledger?.gateway;
 const canReconcile=!!ledger?.gatewayReconciliationAvailable;
 return <div className="anlas-panel">
  <OpusUsagePanel/>
  <section className="billing-plan">
   <h3>本次生成</h3>
   <strong>{estimate.description} · {estimate.summary}</strong>
   {estimate.details?.map(d=><div key={d.label||'single'}>
    {d.label&&<b>{d.label} · </b>}{d.model} · {d.steps} 步 · 每次 {d.images} 张
    {' · '}精准参考 {d.precise} · Vibe {d.vibes}
    {' · '}{d.quote.label}{d.quote.known?` ${d.quote.amount} Anlas / 次`:''}
    {(d.precise>0||d.vibes>0)&&<small>其中参考附加费 {Number.isFinite(d.quote.referenceExtra)?`${d.quote.referenceExtra+(d.quote.vibeExtra||0)} Anlas / 张`:'未知'}</small>}
   </div>)}
   {estimate.hasV5&&<p>V5 用量额度 · {Number.isFinite(estimate.opusPercent)?`本次约占 ${estimate.opusPercent.toFixed(3)}%（按标准图片折算）`:'无法估算'}。</p>}
   <p>Opus 条件预估假定订阅有效且额度足够。普通尺寸、最多 28 步且无额外收费项时，每次最多抵扣 1 张的基础费用。网关 quota 单独计量，单价未知。</p>
  </section>
  <div className="billing-controls">
   <BudgetControl canReconcile={canReconcile} key={ledger?.budget?.id||'none'} budget={ledger?.budget} submissions={estimate.submissions} update={update}/>
   {canReconcile&&<section>
    <h3>最近一组网关账单</h3>
    <p>{gateway?<ReceiptSummary summary={gateway}/>: '暂无提交记录'}</p>
    {gateway?.pending>0&&<button type="button" disabled={checking} onClick={()=>reconcile(gateway.id)}>{checking?'核对中…':'核对最近一组'}</button>}
    <p>点击核对时才会向所配置的兼容网关查询令牌日志，按完整聚合请求 ID 匹配。缺少 ID、日志延迟或无权限时保留待核对状态。</p>
   </section>}
  </div>
  {receipt&&<div role="status" className="billing-receipt">核对结果 · <ReceiptSummary summary={receipt}/> · {receiptStatus[receipt.status]}</div>}
  <label className="pricing-policy">计数规则<select aria-label="Anlas 计数规则" value={ledger?.pricingPolicy||'opus'} onChange={e=>update({action:'pricingPolicy',value:e.target.value})}><option value="opus">Opus · 假设免费额度可用</option><option value="paid">按 Anlas 付费 · 非 Opus / 额度用尽</option></select></label><div className="anlas-counters"><div><small>手动余额基准</small><strong>{ledger?.balance??'未设置'}</strong></div><div><small>手动账本预计剩余</small><strong>{ledger?.estimatedBalance??(ledger?.balance==null?'未校准':'未知')}</strong></div><div><small>累计记录 / 预估</small><strong>{ledger?.sessionTotal??0}</strong><small>{ledger?.sessionUnknown??0} 次金额未知</small></div><div><small>当前请求 / 对照组估算</small><strong>{estimate.totalQuote??'未知'}</strong><small>{estimate.description}</small><small>{estimate.batchReason||estimate.summary}</small></div></div><div className="anlas-forms"><section><h3>手动余额记录</h3><label>金额<input aria-label="Anlas 金额" type="number" min="0" step="any" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label>备注<input aria-label="Anlas 备注" value={note} onChange={e=>setNote(e.target.value)}/></label><div className="row-buttons"><button disabled={amount===''} onClick={()=>update({action:'balance',amount:Number(amount),note})}>校准余额</button><button disabled={amount===''||ledger?.balance===null} onClick={()=>update({action:'credit',amount:Number(amount),note})}>记录增加</button><button onClick={onReset} aria-label="重置 Anlas 累计">重置累计…</button></div></section><section><h3>核对当前参数的单张报价</h3><p className="hint">填写官网针对同样模型、尺寸、步数及图像模式显示的单张 Anlas。此处标记为手动校准；参数改变后需要重新核对。</p><input aria-label="官网单张 Anlas 报价" type="number" min="0" step="any" value={price} onChange={e=>setPrice(e.target.value)}/><button disabled={price===''||!payload} onClick={()=>update({action:'calibrate',amount:Number(price),payload,note:'用户按官网报价校准'})}>保存本配置报价</button></section></div><details className="anlas-calibrations"><summary>余额 / 报价校准记录（{ledger?.adjustments?.length||0}）</summary>{[...(ledger?.adjustments||[])].reverse().slice(0,50).map(a=><div className="usage-row" key={a.id}><span>{new Date(a.at).toLocaleString('zh-CN')}<small>{a.kind==='balance'?'余额校准':a.kind==='quote'?'单张报价校准':'手动增加'} · {a.note}</small>{a.key&&<details><summary>对应参数</summary><pre>{JSON.stringify(JSON.parse(a.key),null,2)}</pre></details>}</span><strong>{a.amount}</strong></div>)}</details><h3>最近消费记录</h3>
  <div className="usage-list">{ledger?.entries?.map(e=><div className="usage-row" key={e.id}>
   <span>{new Date(e.createdAt).toLocaleString('zh-CN')}<small>{e.id} · {e.status}</small></span>
   <span>{e.actual??(e.status==='success'?e.estimate:null)??'未知'} Anlas
    <small>{e.actual!=null?'手动实际消费':e.notSubmitted?'未发出':e.status!=='success'?'费用待核对':e.conditional?'Opus 条件预估':e.source==='manual_calibration'?'手动标定预估':e.estimate!=null?'本地预估':'未核实'}</small>
   </span>
   <span>{!canReconcile&&e.gatewayQuota==null?null:e.notSubmitted?'未发出':e.gatewayQuota!=null?`${e.gatewayQuota.toLocaleString('zh-CN')} quota`:'网关待核对'}
    {e.gatewayCheckedAt&&<small>核对于 {new Date(e.gatewayCheckedAt).toLocaleString('zh-CN')}</small>}
    {canReconcile&&e.hasGatewayId&&!e.notSubmitted&&e.gatewayQuota==null&&<button disabled={checking} onClick={()=>reconcile(e.id)}>核对此组</button>}
    {receipt?.id===e.id&&<small role="status">{receiptStatus[receipt.status]}</small>}
   </span>
   <ActualInput entry={e} onSave={value=>update({action:'actual',id:e.id,amount:value})}/>
  </div>)}</div>
 </div>;
}
const receiptStatus={matched:'精确匹配完成',pending:'尚无完整匹配，请稍后再查',unavailable:'未能读取令牌日志，费用待核对',missing_id:'缺少聚合请求 ID，费用待核对'};
function ReceiptSummary({summary}){
 return <>已匹配 {summary.matched} 笔 · 待核对 {summary.pending} 笔 · {summary.quota==null?'实扣未知':`已匹配合计 ${summary.quota.toLocaleString('zh-CN')} quota`}</>;
}
function BudgetControl({canReconcile,budget,submissions,update}){
 const [limit,setLimit]=useState(''),[confirm,setConfirm]=useState(false),[saving,setSaving]=useState(false);
 async function save(body){
  setSaving(true);
  try{await update(body);}finally{setSaving(false);}
 }
 const remaining=budget?.remaining??Number(limit);
 return <section>
  <h3>本轮提交上限</h3>
  {budget?<><strong>还可提交 {budget.remaining} / {budget.limit} 次</strong>
   <p>未开始 {budget.queued} · 执行中 {budget.running} · 已结束 {budget.finished} · 待核对占用 {budget.unknown}</p>
   {budget.gateway&&canReconcile&&<p>本轮网关 · <ReceiptSummary summary={budget.gateway}/></p>}
   {confirm?<><p>仍有 {budget.unknown} 次结果未明。结束后将解除次数限制，账务记录保留。</p>
    <button disabled={saving} onClick={()=>save({action:'endBudget',id:budget.id,confirmUnknown:true})}>确认结束并解除限制</button>
    <button onClick={()=>setConfirm(false)}>保留限制</button></>
    :<button disabled={saving||!!budget.running||!!budget.queued} onClick={()=>budget.unknown?setConfirm(true):save({action:'endBudget',id:budget.id})}>结束本轮</button>}
  </>:<div className="billing-limit">
   <label>最多提交 <input type="number" min="1" step="1" value={limit} aria-label="本轮最多提交次数" placeholder="不限" onChange={e=>setLimit(e.target.value)}/> 次</label>
   <button disabled={saving||!Number.isSafeInteger(Number(limit))||Number(limit)<1} onClick={()=>save({action:'startBudget',limit:Number(limit)})}>启用上限</button>
  </div>}
  {(budget||limit)&&submissions>remaining&&<p role="status">本次计划提交 {submissions} 次，超出上限时整组不会发出。</p>}
  <p>本机各标签页共享，重启保留。普通生成每次算一笔，逐张与对照按实际请求数计算。高级 API 的直接请求不计入。</p>
 </section>;
}
function ActualInput({entry,onSave}){const [value,setValue]=useState('');return <div className="actual-input"><input aria-label={`修正消费 ${entry.id}`} type="number" min="0" step="any" placeholder="实际值" value={value} onChange={e=>setValue(e.target.value)}/><button disabled={value===''} onClick={()=>onSave(Number(value))}>登记</button></div>;}

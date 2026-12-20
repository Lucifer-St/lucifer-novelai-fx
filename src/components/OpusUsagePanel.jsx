import {useEffect,useState} from 'react';
import {api} from '../lib/api.mjs';

export default function OpusUsagePanel(){
 const [data,setData]=useState(null),[busy,setBusy]=useState(true);
 async function load(signal){
  setBusy(true);
  try{
   const timeZone=encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC');
   const result=await api('/api/opus?timeZone='+timeZone,{signal,cache:'no-store'});
   if(!signal?.aborted)setData(result);
  }catch(e){if(!signal?.aborted)setData({error:e.message});}
  finally{if(!signal?.aborted)setBusy(false);}
 }
 useEffect(()=>{
  const controller=new AbortController();
  load(controller.signal);
  return ()=>controller.abort();
 },[]);
 const s=data?.summary,a=data?.account,points=a?.trainingStepsLeft,usage=a?.usage;
 const missing=busy?'读取中…':'未提供';
 const hasPoints=Number.isFinite(points?.fixedTrainingStepsLeft)&&Number.isFinite(points?.purchasedTrainingSteps);
 return <section className="share-opus" aria-label="账户余量">
  <header>
   <h3>{data?.source==='gateway'?'网关上游账户':'订阅账户'}{a?.checkedAt&&<small> 更新于 {new Date(a.checkedAt).toLocaleTimeString()}</small>}</h3>
   <button type="button" disabled={busy} onClick={()=>load()}>{busy?'读取中…':'刷新余量'}</button>
  </header>
  <div className="share-opus-grid" aria-live="polite" aria-busy={busy}>
   <div><small>Anlas 点数</small><strong>{hasPoints?points.fixedTrainingStepsLeft+points.purchasedTrainingSteps:missing}</strong>
    {hasPoints&&<small>订阅 {points.fixedTrainingStepsLeft} · 购买 {points.purchasedTrainingSteps}</small>}</div>
   <div><small>Opus 剩余用量</small><strong>{Number.isFinite(usage?.percent)?(usage.isNegative?'0% · 暂不可用':Math.max(0,usage.percent)+'%'):missing}</strong>
    {s?.dailyRecoveryPercent>0&&<small>当前速率约恢复 {s.dailyRecoveryPercent.toFixed(2)} 个百分点 / 24h</small>}</div>
  </div>
  {data?.error&&<p role="status">{data.error}</p>}
  {data?.source==='gateway'&&<p>网关可能共用上游订阅。个人密钥余额请在网关后台查看。</p>}
  {s&&<details><summary>本应用今日预估消耗 {s.estimatedPercent.toFixed(2)} 个百分点</summary>
   <p>{s.timeZone} · {s.knownRequests} 次可估算 · {s.unknownRequests} 次无法估算 · {s.uncertainRequests} 次消耗待确认。
    {s.dailyRecoveryRatio!=null&&<>相当于一天恢复量的 {s.dailyRecoveryRatio.toFixed(1)}%。</>}
    仅按本应用记录和约 1,730 张标准图的满额参考值折算。<a href="https://docs.novelai.net/en/faq/#opus-usage-limits" target="_blank" rel="noreferrer">NovelAI 官方说明</a></p>
  </details>}
 </section>;
}

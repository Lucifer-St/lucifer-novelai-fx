import './generation-diagnostics.css';

const phases={queued:'本地任务已登记',preparing:'正在保存请求快照',connecting:'等待网关响应',reconnecting:'正在自动重连网关',waiting_result:'已收到响应头，等待最终结果',receiving:'正在接收响应数据',decoding:'正在解析返回结果',saving:'正在保存图片',complete:'结果已保存',unknown:'结果尚未确认'};
const clock=value=>Number.isFinite(value)?`${(value/1000).toFixed(2)} 秒`:'未知';
const outcomes={
 not_submitted:'未发出',
 save_failed:'已收到，保存异常',
 unconfirmed:'已发出，结果未知',
 rejected:'上游返回错误',
};

export function GenerationFailure({job,onRecover,recovering}){
 if(!job)return null;
 const detail=typeof job.error==='object'&&job.error?job.error:job.failure||{};
 const diagnostics=detail.diagnostics||{};
 const code=detail.code||job.failureCode;
 const outcome=detail.outcome||(['gateway_connect_timeout','fx_not_submitted'].includes(code)||diagnostics.requestSent===false
   ?'not_submitted':code==='local_save_failed'?'save_failed':job.billingUnknown?'unconfirmed':null);
 const stage=job.failureStage||detail.failureStage||diagnostics.phase||job.phase;
 const message=detail.message||(typeof job.error==='string'?job.error:'');
 const bytes=diagnostics.receivedBytes??job.receivedBytes;
 const requestId=detail.requestId||job.requestId;
 const aggregationId=detail.aggregationRequestId||job.aggregationRequestId;
 const unconfirmedSend=outcome==='unconfirmed'&&!requestId&&!aggregationId&&!detail.upstreamStatus&&!diagnostics.headersAt&&!bytes;
 return <div className="generation-progress-detail generation-failure" aria-label="生成请求状态">
  <details>
   <summary><strong>{unconfirmedSend?'可能已发出，结果未知':outcomes[outcome]||'未确认生成结果'}</strong> · 本次任务已结束{Number.isFinite(job.elapsedMs)?` · ${clock(job.elapsedMs)}`:''}</summary>
   <div className="generation-failure-body">
    {message&&<span>{message}</span>}
    <span>最后阶段 · {phases[stage]||stage||'未知'}{Number.isFinite(bytes)?` · 已接收 ${bytes.toLocaleString('zh-CN')} 字节`:''}</span>
    <span>任务总时长 {clock(job.elapsedMs)} · 排队 {clock(job.queueMs)} · 网络 {clock(job.networkMs)}</span>
    {code&&<span>错误码 · {code}{diagnostics.networkCode?` / ${diagnostics.networkCode}`:''}</span>}
    {requestId&&<span>请求 ID · {requestId}</span>}
    {aggregationId&&<span>聚合请求 ID · {aggregationId}</span>}
    <span>{outcome==='not_submitted'?'此次请求未发出，可手动重试。':outcome==='save_failed'?'先检查历史和现有文件。补存只处理已收结果。':
     outcome==='rejected'?'上游没有返回可用结果。请先检查错误说明。':'上游结果和计费待核对。请先检查历史和账单，再次生成会新建请求。'}</span>
   </div>
  </details>
  {detail.recoveryId&&onRecover&&<button type="button" disabled={recovering} onClick={()=>onRecover(job)}>{recovering?'正在补存…':'仅补存文件'}</button>}
 </div>;
}

export default function GenerationProgress({wait,job,error,onStop,onRecover,recovering}){
 if(!job?.id)return null;
 if(['failed','error','unknown','interrupted'].includes(job.status))return <GenerationFailure job={job} onRecover={onRecover} recovering={recovering}/>;
 const status=wait?.slow?wait.label:phases[job.phase]||'正在处理请求';
 const hint=error||wait?.hint||(job.phase==='reconnecting'?'请求尚未发出，正在重连。':'刷新可接回原任务，最多等待 '+Math.round((job.timeoutMs||600000)/60000)+' 分钟。');
 const info=[job.requestId&&'请求 '+job.requestId,job.receivedBytes>0&&(job.receivedBytes/1024).toFixed(1)+' KB',
    job.phase==='reconnecting'&&'第 '+(job.reconnectAttempt||1)+' 次'].filter(Boolean).join(' · ');
 return <div className="generation-progress-detail fx-transfer" aria-label="生成请求状态" data-slow={wait?.slow||undefined}>
  <div className="fx-transfer-text"><strong>{status}</strong>{info&&<span>{info}</span>}</div>
  <small>{hint}</small>
  {job.status==='running'&&!job.batch&&<button type="button" onClick={onStop} aria-label="停止接收（上游状态可能未知）" title="只停止本地接收，上游可能继续生成或计费。不会自动重试。">停止接收</button>}
 </div>;
}

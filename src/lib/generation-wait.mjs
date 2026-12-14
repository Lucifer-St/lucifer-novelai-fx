// Silence is a UI signal only. Never infer cancellation, billing, or permission to retry.
export function generationWait(job,elapsed,connectionError){
  if(!job||job.status!=='running')return null;
  if(connectionError)return {label:'正在重连',line:'正在查询原任务，请勿重复提交',hint:connectionError,slow:true};
  if(job.phase==='reconnecting')return {label:'正在重连',line:'请求尚未发出，正在重新连接网关'};
  if(!['connecting','waiting_result','receiving'].includes(job.phase))return null;
  const started=Date.parse(job.createdAt||job.startedAt);
  const latest=Date.parse(job.lastByteAt||job.headersAt||job.submittedAt);
  const silent=Number.isFinite(latest)&&Number.isFinite(started)?elapsed-(latest-started)/1000:elapsed;
  const slow=silent>=45;
  const line=job.receivedBytes>0?'正在接收图片':job.headersAt||job.requestId?'网关已回应，等待图片':'等待网关响应';
  if(!slow)return {label:job.receivedBytes>0?'接收中':'等待响应',line};
  const reason=job.receivedBytes>0?'接收停滞':job.headersAt||job.requestId?'尚未收到图片':'未收到响应头';
  return {label:'响应偏慢',slow:true,line:reason+' · 请勿重复提交',
    hint:reason+'。上游可能仍在处理，停止本地接收不保证停止计费。'};
}

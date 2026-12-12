import {buildRequest,defaults,validateRequest} from './request.mjs';
import {quoteAnlas} from './anlas.mjs';

// Only the active model and effort are inherited. Keep the editor, model
// drafts, references, overrides and comparison settings out of this job.
export function planStyleTest(text,model,effort,seed,anlas){
  if(!text?.trim())throw Error('请先选择画师配方。');
  const state={...defaults(model),effort,prompt:'1girl, '+text,n:1,seed};
  const payload=buildRequest(state);
  validateRequest(state,payload);
  const quote=quoteAnlas(payload,anlas?.calibrations||[],{policy:anlas?.pricingPolicy||'opus'});
  return {payload,amount:quote.amount,meta:{model,effort,text,seed}};
}

export function recordStyleTest(previous,meta,job){
  const running=['queued','running','stopping'].includes(job.status);
  const url=job.status==='success'?job.result?.images?.[0]?.url:null;
  const error=running||url?'':(job.error?.message||'没有收到测试图，请检查历史记录。');
  const old=previous.find(record=>record.id===job.id);
  const started=old?.started||Date.parse(job.createdAt)||Date.now();
  const next={...meta,id:job.id,running,url,error,started,stopping:job.status==='stopping'};
  return [next,...previous.filter(t=>t.id!==job.id)].slice(0,3);
}

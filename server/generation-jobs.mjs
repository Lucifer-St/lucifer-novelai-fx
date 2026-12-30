import {createHash} from 'node:crypto';
import {createLocalStore,FeatureError} from './local-store.mjs';
import {planOpusBatch} from '../src/lib/opus-batch.mjs';
import {prepareInpaintBlend} from './inpaint-blend.mjs';
import {elapsed,generationFailure,localGenerationOptions,networkDuration} from './generation-diagnostics.mjs';
const running=s=>['queued','running','stopping'].includes(s);
const validId=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const imageGenerationEndpoints=['/ai/generate-image','/ai/generate-image-stream'];
export function createGenerationJobs({directory,run,billing,admit,isBusy=()=>false,authorizeBatch=async()=>{},timeoutMs=600000}){
 const store=createLocalStore(directory),terminal=new Map(),recoverable=new Map();let current=null;
 const ready=store.serial(async()=>{
  for(const job of await store.list()){
   if(job.kind!=='generation-job'||!running(job.status))continue;
   const queued=job.status==='queued';
   job.error=generationFailure({code:'interrupted',message:'本地服务曾重启，此任务没有最终回执，未自动重试。',billingUnknown:true},{beforeSend:queued,phase:job.phase});
   job.status='interrupted';
   if(job.batch)job.batch.items=job.batch.items.map(item=>({...item,status:item.status==='running'?'unknown':item.status==='queued'?'not_submitted':item.status}));
   endTiming(job);
   await store.write(job.id+'.json',job);
  }
 });
 // A corrupt or inaccessible local store must block submission, without
 // terminating the studio before the user can inspect the error.
 ready.catch(()=>{});
 const view=job=>job?{...job,elapsedMs:elapsed(job.createdAt,job.finishedAt||new Date().toISOString())}:null;
 async function persist(job){const snapshot=structuredClone(job);delete snapshot.preview;return store.serial(()=>store.write(job.id+'.json',snapshot));}
 function endTiming(job){
  job.updatedAt=job.finishedAt=new Date().toISOString();
  job.elapsedMs=elapsed(job.createdAt,job.finishedAt);
  job.queueMs=elapsed(job.createdAt,job.executionStartedAt||job.startedAt);
  if(job.error)job.failureStage=job.error.failureStage;
  delete job.preview;
 }
 async function execute(job,payloads,controller,reservation,inpaint){
  job.executionStartedAt=new Date().toISOString();
  try{
   job.status=job.stopRequested?'stopping':'running';
   await persist(job);
   for(const [index,payload] of payloads.entries()){
    const item=job.batch?.items[index];
    if(job.stopRequested)break;
    let lastSave=0,invoked=false,failure,diagnostics;
    try{
     if(item){
      await authorizeBatch();
      if(job.stopRequested)break;
      item.status='running';
      job.batch.activeIndex=index;
      for(const key of ['requestId','aggregationRequestId','upstreamStatus','reconnectAttempt','startedAt','submittedAt','headersAt','expectedBytes','firstByteAt','lastByteAt','responseCompleteAt'])delete job[key];
      job.phase='preparing';
      job.receivedBytes=0;
      await persist(job);
     }
     await reservation?.begin();
     if(job.stopRequested||controller.signal.aborted)throw Object.assign(Error('已停止，未发出请求。'),{code:'request_cancelled'});
     const onProgress=patch=>{
      // Gateway elapsedMs measures just this child, never the entire job.
      const {elapsedMs,...fields}=patch;
      diagnostics=patch;
      Object.assign(job,fields,{updatedAt:new Date().toISOString()});
      if(Date.now()-lastSave>1000){lastSave=Date.now();void persist(job).catch(()=>{});}
     };
     const onEvent=event=>{
      if(event.type!=='event')return;
      job.streamEvents=(job.streamEvents||0)+1;
      if(typeof event.data?.image==='string'&&event.data.image.length<4*1024*1024)job.preview=`data:image/jpeg;base64,${event.data.image}`;
     };
     invoked=true;
     const result=await run(payload,{...localGenerationOptions(job),preventDuplicate:job.preventDuplicate,inpaint,
      retryBeforeSend:job.retryBeforeSend,canReconnect:()=>job.reconnectBeforeSend&&!job.stopRequested&&!controller.signal.aborted,
      signal:controller.signal,onProgress,onEvent,timeoutMs,...(item?{batch:{id:job.id,index,count:payloads.length,seed:item.seed}}:{})});
     diagnostics=result.diagnostics||diagnostics;
     (item||job).result=result;
     if(item&&result.images?.length!==1)throw Object.assign(Error('单张请求没有返回恰好一张图片，已停止后续任务；请核对历史。'),{code:'unexpected_batch_result',billingUnknown:true,diagnostics,ledgerId:result.id});
     if(!result.images?.length)throw Object.assign(Error('已收到响应，但没有可用图片；请检查原始响应，不会自动重试。'),{code:'missing_image',billingUnknown:true,diagnostics,ledgerId:result.id});
     if(item)item.status='success';
    }catch(e){
     failure=generationFailure(e,{beforeSend:!invoked,phase:job.phase});
     diagnostics=e.diagnostics||diagnostics;
     if(item&&job.stopRequested&&failure.outcome==='not_submitted')item.status='not_submitted';
     else{
      if(item){item.status=failure.billingUnknown?'unknown':'error';item.error=failure;}
      job.error=failure;
      job.status=e.code==='missing_image'?'unknown':'error';
      if(item)job.stopRequested=true;
     }
    }finally{
     delete job.preview;
     const networkMs=networkDuration(diagnostics);
     if(networkMs!=null)job.networkMs=(job.networkMs||0)+networkMs;
     if(item&&item.status!=='queued'){item.networkMs=networkMs;item.finishedAt=new Date().toISOString();}
     await reservation?.finish(failure);
    }
    if(failure)break;
    if(item)await persist(job);
   }
   if(!job.error){
    job.status=job.stopRequested?'stopped':'success';
    job.phase=job.stopRequested?'stopped':'complete';
   }
  }catch(e){
   job.status='error';
   job.error??=generationFailure(e,{beforeSend:job.phase==='queued',phase:job.phase});
  }finally{
   for(const item of job.batch?.items||[])if(item.status==='queued')item.status='not_submitted';
   try{await reservation?.close();}catch{job.budgetWarning='预算写入失败，请先核对提交记录。';}
   endTiming(job);
   terminal.set(job.id,structuredClone(job));
   if(job.error?.recoveryId){
    recoverable.set(job.error.recoveryId,job.id);
    while(recoverable.size>3)recoverable.delete(recoverable.keys().next().value);
   }
   while(terminal.size>30)terminal.delete(terminal.keys().next().value);
   await persist(job).catch(()=>{});
   if(current?.job.id===job.id)current=null;
  }
 }
 return {
  ready,
  get active(){return current?view(current.job):null;},
  async markRecovered(result){
   if(!result.images?.length||result.comparison)return;
   if(current?.job.error?.recoveryId===result.id)await current.completion;
   const id=result.batch?.id||recoverable.get(result.id);
   if(!id)return;
   return store.serial(async()=>{
    const job=structuredClone(terminal.get(id)||await store.read(id+'.json'));
    if(job?.error?.recoveryId!==result.id)return;
    const target=job.batch?job.batch.items[result.batch?.index]:job;
    if(target?.error?.recoveryId!==result.id)return;
    target.result=result;target.status='success';delete target.error;
    job.updatedAt=job.recoveredAt=new Date().toISOString();
    job.status=job.batch?.items.some(i=>i.status!=='success')?'stopped':'success';
    job.phase=job.status==='success'?'complete':'stopped';
    delete job.error;delete job.failureStage;
    await store.write(id+'.json',job);
    terminal.set(id,job);
    recoverable.delete(result.id);
   });
  },
  async get(id){await ready;if(!validId(id))throw new FeatureError('任务 ID 无效。');const job=current?.job.id===id?current.job:terminal.get(id)||await store.read(id+'.json');if(!job)throw new FeatureError('未找到该生成任务；请先检查历史，勿重复提交。','not_found',404);return view(job);},
   async start({clientRequestId,payload,pickSessionId,cacheOnly,opusBatch=false,blendInpaint=false,preventDuplicate=false,reconnectBeforeSend=false,retryBeforeSend=false}){
   await ready;if(!validId(clientRequestId))throw new FeatureError('需要有效的 clientRequestId。');
   const endpoint=payload?.novelai?.endpoint;if(!['/ai/generate-image','/ai/generate-image-stream','/ai/upscale','/ai/augment-image'].includes(endpoint))throw new FeatureError('此任务接口仅支持图像生成和图像工具。');
    if(typeof preventDuplicate!=='boolean')throw new FeatureError('重复生成保护标记无效。');
    if(typeof opusBatch!=='boolean')throw new FeatureError('逐张模式标记无效。');
    if(typeof blendInpaint!=='boolean')throw new FeatureError('本地柔和合成标记无效。');
    if([payload,payload.novelai,payload.novelai.body,payload.novelai.body?.parameters].some(value=>value&&Object.hasOwn(value,'blendInpaint')))
      throw new FeatureError('blendInpaint 仅可作为本地任务选项。');
    if(typeof reconnectBeforeSend!=='boolean')throw new FeatureError('自动重连标记无效。');
    if(typeof retryBeforeSend!=='boolean')throw new FeatureError('自动重试标记无效。');
    const local=localGenerationOptions({pickSessionId,cacheOnly});
    const frozen=structuredClone(payload),plan=opusBatch?planOpusBatch(frozen):null,fingerprint=createHash('sha256').update(JSON.stringify(opusBatch?{opusBatch:true,payload:frozen}:frozen)).digest('hex');
   return store.serial(async()=>{
    const old=await store.read(clientRequestId+'.json');if(old){if(old.fingerprint!==fingerprint||!!old.blendInpaint!==blendInpaint||!!old.cacheOnly!==!!local.cacheOnly||old.pickSessionId!==local.pickSessionId)throw new FeatureError('同一任务 ID 不能提交不同参数。','idempotency_conflict',409);return view(current?.job.id===old.id?current.job:terminal.get(old.id)||old);}
     await admit?.();
     if(current||isBusy())throw new FeatureError('服务端已有生成任务，不能重复提交。','generation_busy',409);
     if(plan)await authorizeBatch();
     // Keep the pre-submission price estimate valid. Only crop when the
     // original single image already qualifies for the Opus discount.
     const quote=blendInpaint?await billing?.quote?.(frozen):null;
     const compact=quote?.conditional===true&&quote.amount===0;
     const inpaint=blendInpaint?prepareInpaintBlend(frozen,{compact}):undefined;
     if(inpaint?.region)local.inpaintRegion=inpaint.region;
     if(inpaint)local.blendInpaint=true;
     const p=frozen.novelai.body?.parameters||{},now=new Date().toISOString(),job={version:1,kind:'generation-job',...local,preventDuplicate,id:clientRequestId,fingerprint,status:'queued',phase:'queued',createdAt:now,updatedAt:now,timeoutMs,width:p.width||1024,height:p.height||1024,receivedBytes:0};
     job.reconnectBeforeSend=(reconnectBeforeSend||retryBeforeSend)&&imageGenerationEndpoints.includes(endpoint);
     job.retryBeforeSend=retryBeforeSend&&imageGenerationEndpoints.includes(endpoint);
     if(plan)job.batch={mode:'opus-single',count:plan.length,items:plan.map((entry,index)=>({index,seed:entry.novelai.body.parameters.seed,status:'queued'}))};
    const reservation=await billing?.reserve(plan?.length||1);
    try{await store.write(job.id+'.json',job);}catch(e){await reservation?.close();throw e;}
    const controller=new AbortController();current={job,controller};
    // Defer execution until this serialized acceptance has released the store.
     current.completion=new Promise(resolve=>setTimeout(resolve,0)).then(()=>execute(job,plan||[frozen],controller,reservation,inpaint));return view(job);
   });
  },
   async stop(id,{cancelCurrent=false}={}){
    if(typeof cancelCurrent!=='boolean')throw new FeatureError('停止当前接收的标记无效。');
    await ready;const job=await this.get(id);
    if(current?.job.id!==id)return job;
    const active=current;if(!running(active.job.status))return view(active.job);active.job.status='stopping';
    if(active.job.batch){
     active.job.stopRequested=true;
     for(const item of active.job.batch.items)if(item.status==='queued')item.status='not_submitted';
     if(cancelCurrent){active.job.cancelRequested=true;active.controller.abort();}
     await persist(active.job);
    }else active.controller.abort();
    return view(active.job);
   },
 };
}

import {createHash,randomUUID} from 'node:crypto';
import {createLocalStore,FeatureError} from './local-store.mjs';
import {planComparison} from '../src/lib/comparison.mjs';
import {generationFailure,localGenerationOptions} from './generation-diagnostics.mjs';
export function createComparisons(directory,generate,billing,admit){
 const store=createLocalStore(directory);let active=null,completion;
 const summaryCache=new Map();
 function publicRecord(record){return {...record,jobs:record.jobs.map(({payload,state,...j})=>j)};}
 async function persist(record){
  await store.write(`${record.id}.json`,record);
  summaryCache.set(record.id,publicRecord(record));
 }
 let initialization;const init=()=>initialization??=store.list().then(async records=>{for(const r of records){if(['running','queued','stopping'].includes(r.status)){r.status='interrupted';r.jobs=r.jobs.map(j=>['running','submitting'].includes(j.status)?{...j,status:'unknown'}:j.status==='queued'?{...j,status:'not_submitted'}:j);await store.write(`${r.id}.json`,r);}summaryCache.set(r.id,publicRecord(r));}});
 async function run(record,reservation){
  try{
   record.status=record.stopRequested?'stopping':'running';
   await persist(record);
   for(const job of record.jobs){
    if(record.stopRequested)break;
    job.status='running';record.updatedAt=new Date().toISOString();await persist(record);
    let invoked=false;
    try{
     await reservation?.begin();
     if(record.stopRequested){
      job.status='not_submitted';
      await reservation?.finish({outcome:'not_submitted'});
      break;
     }
     invoked=true;
     job.result=await generate(job.payload,{groupId:record.id,variant:job.variant,round:job.round,seed:job.seed,...localGenerationOptions(record)});
     job.status='success';
    }catch(e){
     job.error=generationFailure(e,{beforeSend:!invoked});
     job.status=job.error.billingUnknown?'unknown':'error';
     record.stopRequested=true;record.status='failed';
    }
    await reservation?.finish(job.error);
    await persist(record);
   }
   if(record.status!=='failed')record.status=record.stopRequested?'stopped':'complete';
  }catch(e){record.status='failed';record.error=e.message;}
  finally{
   for(const job of record.jobs)if(job.status==='queued')job.status='not_submitted';
   try{await reservation?.close();}catch{record.budgetWarning='预算写入失败，请先核对提交记录。';}
   record.updatedAt=new Date().toISOString();
   await persist(record).catch(()=>{});
   if(active===record)active=null;
  }
 }
 return {
  get active(){return active?{id:active.id,status:active.status}:null;},
  async markRecovered(result){
   const id=result.comparison?.groupId;
   if(!id||!result.images?.length)return;
   await init();
   if(active?.id===id)await completion;
   return store.serial(async()=>{
    const record=await store.read(id+'.json');
    const item=record?.jobs.find(j=>j.error?.recoveryId===result.id&&j.round===result.comparison.round&&j.variant===result.comparison.variant);
    if(!item)return;
    item.result=result;item.status='success';delete item.error;
    record.updatedAt=item.recoveredAt=new Date().toISOString();
    record.status=record.jobs.every(j=>j.status==='success')?'complete':'stopped';
    await persist(record);
   });
  },
  async list(){await init();return [...summaryCache.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,20);},
  async get(id,{full=false}={}){await init();if(!/^[a-f0-9-]{36}$/.test(id))throw new FeatureError('无效对照记录');const r=active?.id===id?active:await store.read(`${id}.json`);if(!r)throw new FeatureError('对照不存在','not_found',404);return full?r:publicRecord(r);},
  async start(base,config,{pricingPolicy,calibrations,workbench,keepDuplicates,clientRequestId,pickSessionId,cacheOnly}={}){
   await init();
   const local=localGenerationOptions({pickSessionId,cacheOnly});
   if(clientRequestId!==undefined&&(typeof clientRequestId!=='string'||!/^[a-f0-9-]{36}$/.test(clientRequestId)))throw new FeatureError('对照任务 ID 无效。');
   const fingerprint=clientRequestId?createHash('sha256').update(JSON.stringify({base,config,...local})).digest('hex'):undefined;
   return store.serial(async()=>{
   if(clientRequestId){
    const old=active?.id===clientRequestId?active:summaryCache.get(clientRequestId);
    if(old){
     if(old.fingerprint!==fingerprint)throw new FeatureError('同一对照任务 ID 不能提交不同参数。','idempotency_conflict',409);
     return publicRecord(old);
    }
   }
   if(active)throw new FeatureError('已有对照正在执行。','comparison_busy',409);
   await admit?.();
   let plan;
   try{plan=planComparison(base,config,{pricingPolicy,calibrations});}
   catch(error){throw new FeatureError(error.message);}
   const {submissions,combinations}=plan.summary;
   if(workbench===true&&submissions>combinations&&keepDuplicates!==true){
    throw new FeatureError(`计划提交 ${submissions} 次，只有 ${combinations} 种不同组合。请先确认是否保留重复请求。`,'comparison_confirmation_required',409);
   }
   if(JSON.stringify(plan).length>96*1024*1024)throw new FeatureError('对照图像快照过大，请减少轮数或源图大小。');
   const now=new Date().toISOString();
   const record={...plan,...local,id:clientRequestId||randomUUID(),fingerprint,createdAt:now,updatedAt:now,status:'queued',stopRequested:false,jobs:plan.jobs.map(j=>({...j,status:'queued'}))};
   const reservation=await billing?.reserve(plan.jobs.length);
   active=record;
   try{await persist(record);}catch(e){active=null;await reservation?.close();throw e;}
   completion=new Promise(resolve=>setImmediate(resolve)).then(()=>run(record,reservation));
   return publicRecord(record);
   });
  },
  async stop(id){await init();if(active?.id!==id)return this.get(id);active.stopRequested=true;active.status='stopping';await persist(active);return publicRecord(active);},
 };
}

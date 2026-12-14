import {randomUUID} from 'node:crypto';
import {createLocalStore,FeatureError} from './local-store.mjs';

const file='submission-budget.json';
function summary(round){
 if(!round)return null;
 const {id,startedAt,limit,queued,running,finished}=round;
 const unknown=round.unknown.length;
 return {id,startedAt,limit,queued,running,finished,unknown,remaining:limit-queued-running-finished-unknown};
}
function closeReservation(round){
 // Only the serial worker's current slot could have crossed the network.
 if(round.running)round.unknown.push(null);
 round.running=0;
 round.queued=0;
}

export function createSubmissionBudget(directory){
 const store=createLocalStore(directory);
 let active=false,activeRoundId=null;
 const read=async()=>{
  const data=await store.read(file);
  const round=data?.round;
  if(data&&(data.version!==1||!Object.hasOwn(data,'round')||round!==null&&(
   !round?.id||!Number.isSafeInteger(round.limit)||round.limit<1||!Array.isArray(round.unknown)||
   ![round.queued,round.finished].every(n=>Number.isSafeInteger(n)&&n>=0)||
   ![0,1].includes(round.running)||summary(round).remaining<0
  )))throw new FeatureError('本轮预算记录无法识别，请先检查本地文件。','budget_invalid',500);
  return data?.round??null;
 };
 const save=round=>store.write(file,{version:1,round});
 const transaction=fn=>store.serial(async()=>{
  const round=await read();
  if(!active&&round&&(round.queued||round.running)){
   closeReservation(round);
   await save(round);
  }
  return fn(round);
 });
 return {
  get:()=>transaction(summary),
  get activeRoundId(){return activeRoundId;},
  update:body=>transaction(async round=>{
   if(active)throw new FeatureError('还有生成任务未结束，稍后再调整本轮预算。','generation_busy',409);
   if(body.action==='startBudget'){
    if(round)throw new FeatureError('已有本轮预算，请刷新后查看。','budget_conflict',409);
    if(!Number.isSafeInteger(body.limit)||body.limit<1)throw new FeatureError('请填写正整数提交次数。');
    return save({id:randomUUID(),startedAt:new Date().toISOString(),limit:body.limit,queued:0,running:0,finished:0,unknown:[]});
   }
   if(!round||body.id!==round.id)throw new FeatureError('预算已变动，请刷新后再操作。','budget_conflict',409);
   if(round.unknown.length&&body.confirmUnknown!==true)throw new FeatureError('仍有提交待核对，请明确确认后再结束本轮。','budget_unknown',409);
   await save(null);
  }),
  resolve:matched=>transaction(async round=>{
   if(!round||!round.unknown.length)return;
   const pending=round.unknown.filter(id=>!id||!matched.has(id));
   if(pending.length===round.unknown.length)return;
   round.finished+=round.unknown.length-pending.length;
   round.unknown=pending;
   await save(round);
  }),
  reserve:count=>transaction(async round=>{
   if(active)throw new FeatureError('服务端已有生成任务，不能重复提交。','generation_busy',409);
   if(!Number.isSafeInteger(count)||count<1)throw new FeatureError('无法确认提交次数。');
   if(round){
    const {remaining}=summary(round);
    if(count>remaining)throw new FeatureError(`计划提交 ${count} 次，本轮只剩 ${remaining} 次。请调整数量或在 Anlas 面板结束本轮。尚未提交。`,'budget_exceeded',409);
    round.queued=count;
    await save(round);
   }
   active=true;
   activeRoundId=round?.id||null;
   let closed=false;
   return {
    begin:()=>round&&transaction(async current=>{
     if(closed||current?.id!==round.id||!current.queued||current.running)throw new FeatureError('预算状态已变动，未提交。','budget_conflict',409);
     current.queued--;
     current.running=1;
     await save(current);
    }),
    finish:error=>round&&transaction(async current=>{
     if(closed||current?.id!==round.id||!current.running)return;
     current.running=0;
     if(error?.billingUnknown)current.unknown.push(error.ledgerId||null);
     else if(error?.outcome!=='not_submitted')current.finished++;
     await save(current);
    }),
    close:()=>transaction(async current=>{
     if(closed)return;
     closed=true;
     active=false;
     activeRoundId=null;
     if(current&&(current.queued||current.running)){closeReservation(current);await save(current);}
    }),
   };
  }),
 };
}

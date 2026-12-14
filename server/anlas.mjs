import {randomUUID} from 'node:crypto';
import {createLocalStore,FeatureError} from './local-store.mjs';
import {quoteAnlas,priceKey} from '../src/lib/anlas.mjs';
import {opusEstimate} from '../src/lib/opus-usage.mjs';
import {aggregationId,createGatewayReconciliation,gatewaySummary,receiptGroup} from './gateway-billing.mjs';
import {createSubmissionBudget} from './submission-budget.mjs';
import {generationFailure} from './generation-diagnostics.mjs';

export function createAnlas(directory){
 const budget=createSubmissionBudget(directory);
 let checkGateway,gatewayProfile=async()=>null;
 const store=createLocalStore(directory);
 const defaults=()=>({version:1,pricingPolicy:'paid',balance:null,balanceAt:null,sessionStartedAt:'1970-01-01T00:00:00.000Z',calibrations:[],adjustments:[],entries:[]});
 const read=async()=>store.read('ledger.json',defaults());
 const group=(entries,entry)=>entries.filter(other=>receiptGroup(other)===receiptGroup(entry));
 async function reconcile(id){
  const d=await read(),entry=d.entries.find(e=>e.id===id);
  if(!entry)throw new FeatureError('没有找到这笔本地消费记录。','not_found',404);
  const profile=await gatewayProfile();
  const entries=group(d.entries,entry);
  if(!profile||entry.gatewayScope!==profile.scope){
   return {...gatewaySummary(entries),checkedAt:new Date().toISOString(),status:'unavailable'};
  }
  const ids=new Set(entries.filter(e=>e.gatewayScope===profile.scope&&!e.notSubmitted&&e.gatewayQuota==null).map(aggregationId).filter(Boolean));
  const {matches,status}=await checkGateway(ids,profile);
  const checkedAt=new Date().toISOString();
  // Re-read inside the writer queue: a slow, optional log lookup must never
  // stall generation, overwrite a new entry, or undo a manual calibration.
  const summary=await store.serial(async()=>{
   const fresh=await read(),rows=group(fresh.entries,entry);
   for(const row of rows){
    if(row.notSubmitted||row.gatewayQuota!=null||row.gatewayScope!==profile.scope)continue;
    row.gatewayCheckedAt=checkedAt;
    if(matches.has(row.aggregationRequestId))row.gatewayQuota=matches.get(row.aggregationRequestId);
   }
   await store.write('ledger.json',fresh);
   return gatewaySummary(rows);
  });
  const confirmed=new Set(entries.filter(e=>e.gatewayScope===profile.scope&&matches.has(e.aggregationRequestId)).map(e=>e.id));
  await budget.resolve(confirmed);
  return {...summary,checkedAt,status:!summary.pending?'matched':status==='matched'?'pending':status};
 }
 return {
  configureGateway(options){gatewayProfile=options.gatewayProfile;checkGateway=createGatewayReconciliation(options);},
  async usageEntries(){return (await read()).entries.filter(e=>!e.notSubmitted);},
  reserve:budget.reserve,
  reconcile,
  markRecovered(id){return store.serial(async()=>{
   const d=await read(),entry=d.entries.find(e=>e.id===id);
   if(!entry?.saveFailed||entry.recoveredAt)return;
   entry.status='success';
   entry.recoveredAt=new Date().toISOString();
   await store.write('ledger.json',d);
  });},
  async get(){
   const d=await read();
   const confirmed=e=>typeof e.actual==='number'?e.actual:e.status==='success'&&typeof e.estimate==='number'?e.estimate:0;
   const after=d.entries.filter(e=>!d.balanceAt||e.createdAt>=d.balanceAt);
   const session=d.entries.filter(e=>e.createdAt>=d.sessionStartedAt);
   const latest=d.entries.at(-1);
   const gateway=latest?{id:latest.id,...gatewaySummary(group(d.entries,latest))}:null;
   const round=await budget.get();
   if(round)round.gateway=gatewaySummary(d.entries.filter(e=>e.budgetId===round.id));
   const profile=await gatewayProfile();
   const entries=d.entries.slice(-200).reverse().map(({aggregationRequestId,gatewayScope,...e})=>({
    ...e,hasGatewayId:!!aggregationRequestId&&!!profile&&gatewayScope===profile.scope
   }));
   return {...d,pricingPolicy:d.pricingPolicy||'paid',estimatedBalance:d.balance===null?null:d.balance-after.reduce((n,e)=>n+confirmed(e),0),
    sessionTotal:session.reduce((n,e)=>n+confirmed(e),0),sessionUnknown:session.filter(e=>!e.notSubmitted&&e.actual===null&&(e.status!=='success'||e.estimate===null)).length,
    entries,liveBalanceAvailable:false,budget:round,gateway,gatewayReconciliationAvailable:!!profile};
  },
  async quote(payload){const d=await read();return quoteAnlas(payload,d.calibrations,{policy:d.pricingPolicy||'paid'});},
  async quotes(payloads){const d=await read(),quotes=payloads.map(p=>quoteAnlas(p,d.calibrations,{policy:d.pricingPolicy||'paid'}));return {quotes,total:quotes.every(q=>q.known)?quotes.reduce((n,q)=>n+q.amount,0):null};},
  record(result,payload,gatewayScope){return store.serial(async()=>{
   const d=await read();
   if(d.entries.some(e=>e.id===result.id))return;
   const pricingPolicy=d.pricingPolicy||'paid',quote=quoteAnlas(payload,d.calibrations,{policy:pricingPolicy});
   const expectedImage=['/ai/generate-image','/ai/generate-image-stream','/ai/upscale','/ai/augment-image'].includes(payload?.novelai?.endpoint);
   const missingResult=expectedImage&&Array.isArray(result.images)&&(!result.images.length||result.batch&&result.images.length!==1);
   const failure=result.error?generationFailure(result.error):missingResult?{billingUnknown:true}:null;
   const status=!result.error&&missingResult?'unknown':result.status||'success';
   d.entries.push({id:result.id,createdAt:result.createdAt||new Date().toISOString(),status,
    estimate:quote.amount,actual:null,source:quote.source,conditional:!!quote.conditional,paidFallback:quote.paidFallback??null,pricingPolicy,
    opusPercent:opusEstimate(payload,pricingPolicy).percent,billingUnknown:!!failure?.billingUnknown,notSubmitted:failure?.outcome==='not_submitted',
    ...(failure?.outcome==='save_failed'?{saveFailed:true}:{}),
    ...(budget.activeRoundId?{budgetId:budget.activeRoundId}:{}),
    comparison:result.comparison||null,batchId:result.batch?.id||null,gatewayScope,aggregationRequestId:aggregationId(result)});
   await store.write('ledger.json',d);
  });},
  async update(body){
   if(body.action==='reconcileGateway')return reconcile(body.id);
   if(['startBudget','endBudget'].includes(body.action)){await budget.update(body);return this.get();}
   return store.serial(async()=>{const d=await read(),now=new Date().toISOString();
   if(body.action==='pricingPolicy'){if(!['opus','paid'].includes(body.value))throw new FeatureError('未知计数规则。');d.pricingPolicy=body.value;}
   else if(body.action==='balance'){const amount=Number(body.amount);if(!Number.isFinite(amount)||amount<0)throw new FeatureError('余额必须是非负数。');d.adjustments.push({id:randomUUID(),at:now,kind:'balance',amount,note:String(body.note||'手动校准')});d.balance=amount;d.balanceAt=now;}
   else if(body.action==='credit'){const amount=Number(body.amount);if(!Number.isFinite(amount)||amount<0||d.balance===null)throw new FeatureError('请先设置余额，再记录增加的 Anlas。');d.balance+=amount;d.adjustments.push({id:randomUUID(),at:now,kind:'credit',amount,note:String(body.note||'手动充值记录')});}
   else if(body.action==='session'){if(body.confirmReset!==true)throw new FeatureError('请确认后再重置累计。','reset_confirmation_required');d.sessionStartedAt=now;}
   else if(body.action==='calibrate'){const amount=Number(body.amount);if(!Number.isFinite(amount)||amount<0||amount>1e6||!body.payload)throw new FeatureError('请输入官网显示的单张 Anlas 价格。');const key=priceKey(body.payload);d.calibrations=d.calibrations.filter(c=>c.key!==key);d.calibrations.push({key,amount,updatedAt:now,note:String(body.note||'按官网单张报价手动核对')});d.adjustments.push({id:randomUUID(),at:now,kind:'quote',amount,key,note:String(body.note||'单张报价校准')});}
   else if(body.action==='actual'){const e=d.entries.find(e=>e.id===body.id),amount=Number(body.amount);if(!e||!Number.isFinite(amount)||amount<0)throw new FeatureError('消费记录或金额无效。');e.actual=amount;e.source='manual_actual';}
   else throw new FeatureError('未知账本操作。');await store.write('ledger.json',d);return this.get();
  });},
 };
}

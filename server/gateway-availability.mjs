import {createLocalStore,FeatureError} from './local-store.mjs';
const UNKNOWN=new Set(['request_cancelled','request_aborted','gateway_timeout','gateway_connection_error']);
export function createGatewayAvailability({directory,now=Date.now,cooldownMs=5_000}){
 const store=createLocalStore(directory);let state=null;
 const ready=store.read('availability.json').then(saved=>{if(saved?.version===1&&['busy','uncertain'].includes(saved.reason)&&Number.isFinite(saved.retryAt))state=saved;});
 function view(){
  if(!state)return {state:'ready',blocked:false,retryAfterSeconds:0};
  const seconds=Math.max(0,Math.ceil((state.retryAt-now())/1000));
  return {...state,state:seconds?'cooldown':'unconfirmed',blocked:seconds>0,retryAfterSeconds:seconds,
   message:seconds?`${state.reason==='busy'?'网关报告已有请求在处理':'上次接收已结束，上游可能仍在处理'}；${seconds} 秒后可手动再试，不会自动提交。`:'等待间隔已结束，但网关是否空闲仍未确认。可手动尝试一次；不会自动提交。'};
 }
 async function save(){const snapshot=state?{...state}:null;await store.serial(()=>store.write('availability.json',snapshot));}
 return {ready,view,
  async assertAllowed(){await ready;const status=view();if(status.blocked)throw Object.assign(new FeatureError(status.message,'gateway_cooldown',429),{retryAfter:String(status.retryAfterSeconds),billingUnknown:false});},
  async failure(error){
   await ready;let reason;
   if(error.code==='gateway_busy')reason='busy';else if(UNKNOWN.has(error.code)&&error.billingUnknown)reason='uncertain';else return;
   let delay=cooldownMs;
   if(error.retryAfter&&(reason==='busy'||error.upstreamStatus===504)){const numeric=Number(error.retryAfter),parsed=Number.isFinite(numeric)?numeric*1000:Date.parse(error.retryAfter)-now();if(Number.isFinite(parsed)&&parsed>0)delay=Math.max(delay,Math.min(parsed,600000));}
   state={version:1,reason,observedAt:new Date(now()).toISOString(),retryAt:now()+delay};await save();
  },
  async success(){await ready;if(state){state=null;await save();}},
 };
}

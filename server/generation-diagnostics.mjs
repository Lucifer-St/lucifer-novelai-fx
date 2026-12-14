import {FeatureError} from './local-store.mjs';

export function localGenerationOptions({pickSessionId,cacheOnly}){
 if(pickSessionId!=null&&(typeof pickSessionId!=='string'||!/^[a-f0-9-]{36}$/i.test(pickSessionId)))throw new FeatureError('选片会话 ID 无效。');
 if(cacheOnly!==undefined&&typeof cacheOnly!=='boolean')throw new FeatureError('仅保留缓存的标记无效。');
 return {...(pickSessionId?{pickSessionId}:{}),...(cacheOnly?{cacheOnly:true}:{})};
}

const localFailures=new Set(['gateway_connect_timeout','not_configured','vault_unavailable','vault_error','key_unavailable','remote_tags_disabled','configuration_changed','model_capability',
 'duplicate_generation','storage_busy','generation_busy','gateway_cooldown','opus_unavailable']);
export function generationFailure(error,{beforeSend=false,phase}={}){
 const {diagnostics,code='generation_error',recoveryId}=error;
 const requestId=error.requestId||diagnostics?.requestId;
 const aggregationRequestId=error.aggregationRequestId||diagnostics?.aggregationRequestId;
 const upstreamStatus=error.upstreamStatus||diagnostics?.upstreamStatus;
 const received=!!(requestId||aggregationRequestId||upstreamStatus||diagnostics?.headersAt||diagnostics?.receivedBytes>0);
 const saving=code==='local_save_failed'||!!recoveryId;
 const unsent=!saving&&!received&&(beforeSend||diagnostics?.requestSent===false||localFailures.has(code)||
   (diagnostics?.phase==='preparing'&&!diagnostics.submittedAt));
 const billingUnknown=!unsent&&(error.billingUnknown??true);
 const outcome=saving?'save_failed':unsent?'not_submitted':billingUnknown?'unconfirmed':'rejected';
 return {code,message:error.message||'生成请求未完成',billingUnknown,outcome,
   failureStage:saving?'saving':diagnostics?.phase||phase,requestId,aggregationRequestId,
   upstreamStatus,diagnostics,...(error.ledgerId?{ledgerId:error.ledgerId}:{}),...(recoveryId?{recoveryId}:{})};
}

export function elapsed(start,end){
 const duration=Date.parse(end)-Date.parse(start);
 return Number.isFinite(duration)?Math.max(0,duration):null;
}

// The gateway timer starts before it writes the request snapshot. Exclude that
// interval as well as any decoding and local file writes from the network time.
export function networkDuration(diagnostics){
 const d=diagnostics||{};
 if(d.responseCompleteAt)return elapsed(d.submittedAt,d.responseCompleteAt);
 if(d.phase==='preparing'||!Number.isFinite(d.elapsedMs))return null;
 return Math.max(0,d.elapsedMs-(elapsed(d.startedAt,d.submittedAt)??0));
}

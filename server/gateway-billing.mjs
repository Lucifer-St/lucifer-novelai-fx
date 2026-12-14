import {FeatureError} from './local-store.mjs';

export function aggregationId(entry){
 const id=entry.aggregationRequestId||entry.error?.aggregationRequestId||entry.diagnostics?.aggregationRequestId;
 return typeof id==='string'&&/^[a-zA-Z0-9._:-]{1,256}$/.test(id)?id:null;
}
export const receiptGroup=entry=>entry.comparison?.groupId||entry.batchId||entry.id;

export function gatewaySummary(entries){
 const distinct=new Map();
 for(const entry of entries){
  if(entry.notSubmitted)continue;
  const key=entry.aggregationRequestId?JSON.stringify([entry.gatewayScope,entry.aggregationRequestId]):entry;
  if(!distinct.has(key)||entry.gatewayQuota!=null)distinct.set(key,entry.gatewayQuota??null);
 }
 const amounts=[...distinct.values()].filter(Number.isSafeInteger);
 return {matched:amounts.length,pending:distinct.size-amounts.length,quota:amounts.length?amounts.reduce((a,b)=>a+b,0):null};
}

// Never use a time window, upstream request id or partial prefix as a match.
export function matchReceipts(rows,ids){
 const matches=new Map(),conflicts=new Set();
 for(const row of rows){
  const id=row?.request_id;
  if(!ids.has(id)||(row.type!=null&&row.type!==2))continue;
  if(!Number.isSafeInteger(row.quota)||row.quota<0||(matches.has(id)&&matches.get(id)!==row.quota)){
   conflicts.add(id);continue;
  }
  matches.set(id,row.quota);
 }
 for(const id of conflicts)matches.delete(id);
 return matches;
}

async function readLog(response){
 if(!response.ok)throw Error('unavailable');
 const maxBytes=8*1024*1024;
 const chunks=[];
 let size=0;
 for await(const chunk of response.body){
  size+=chunk.length;
  if(size>maxBytes)throw Error('limit');
  chunks.push(chunk);
 }
 const json=JSON.parse(Buffer.concat(chunks).toString('utf8'));
 if(json.success===false)throw Error('unavailable');
 const rows=Array.isArray(json.data)?json.data:json.data?.items;
 if(!Array.isArray(rows))throw Error('invalid');
 return rows;
}

export function createGatewayReconciliation({gatewayFetch,now=Date.now}){
 let nextCheck=0,running=false;
 return async (ids,{url,loadKey})=>{
  if(!ids.size)return {status:'missing_id',matches:new Map()};
  if(running||now()<nextCheck)throw new FeatureError('刚刚已查过网关日志，请至少间隔 10 秒再手动核对。','billing_throttled',429);
  nextCheck=now()+10000;
  running=true;
  try{
   const response=await gatewayFetch(url,{
    method:'GET',redirect:'error',signal:AbortSignal.timeout(10000),
    headers:{Authorization:`Bearer ${await loadKey()}`,Accept:'application/json'},
   });
   const matches=matchReceipts(await readLog(response),ids);
   return {status:matches.size===ids.size?'matched':'pending',matches};
  }catch{
   // No upstream content or credential-bearing exception crosses this boundary.
   return {status:'unavailable',matches:new Map()};
  }finally{running=false;}
 };
}

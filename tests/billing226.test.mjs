import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {createAnlas} from '../server/anlas.mjs';
import {createFeatures} from '../server/features.mjs';
import {createGenerationJobs} from '../server/generation-jobs.mjs';
import {generationFailure,networkDuration} from '../server/generation-diagnostics.mjs';
import {matchReceipts} from '../server/gateway-billing.mjs';
import {buildRequest,defaults} from '../src/lib/request.mjs';
import {comparisonDefaults} from '../src/lib/comparison.mjs';
import {generationEstimate} from '../src/lib/generation-cost.mjs';
import {studioFixture,PNG} from './fixtures/studio.mjs';

const state={...defaults(),seed:7,width:832,height:1216,steps:28,prompt:'a garden'};
const payload=buildRequest(state);
const accepted=()=>({clientRequestId:randomUUID(),payload});
const completed={images:[{url:'/fixture.png'}]};
async function fixture(t){
 const root=await mkdtemp(path.join(tmpdir(),'fx-billing226-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 const usage=path.join(root,'usage'),directory=path.join(root,'jobs');
 return {root,directory,usage,billing:createAnlas(usage)};
}
async function until(check){
 for(let i=0;i<350;i++){if(await check())return;await wait(10);}
 throw Error('Timed out waiting for a local fixture');
}
const response=rows=>Response.json({success:true,data:rows});
const configure=(billing,gatewayFetch,now)=>billing.configureGateway({gatewayFetch,gatewayProfile:async()=>({url:new URL('https://example.invalid/api/log/token'),loadKey:async()=>'simulated-value'}),now});

test('serial, single-call and ABC plans expose actual submissions independently of price',()=>{
 const base={...state,n:4},preview=buildRequest(base);
 const serial=generationEstimate(base,preview,{},true,{pricingPolicy:'opus'});
 assert.equal(serial.totalQuote,0);assert.equal(serial.submissions,4);assert.equal(serial.imageCount,4);
 assert.match(serial.summary,/0 Anlas（有条件）/);assert.ok(serial.opusPercent>0);
 const together=generationEstimate(base,preview,{},false,{pricingPolicy:'opus'});
 assert.equal(together.totalQuote,90);assert.equal(together.submissions,1);assert.equal(together.imageCount,4);
 const abc=generationEstimate(base,preview,{...comparisonDefaults(),enabled:true,mode:'ABC',rounds:2},true);
 assert.equal(abc.submissions,6);assert.equal(abc.imageCount,6);assert.equal(abc.details.length,3);
 assert.equal(generationEstimate(base,null,{},true).totalQuote,null);
 assert.equal(generationEstimate(base,preview,{},true,{pricingPolicy:'paid'}).totalQuote,null);
});

test('zero-byte reset preserves separate queue, network and total duration on disk and reread',async t=>{
 const {directory,billing}=await fixture(t);let calls=0;
 const input={...accepted(),cacheOnly:true,pickSessionId:randomUUID()};
 const jobs=createGenerationJobs({directory,billing,run:async(p,options)=>{
  calls++;
  assert.equal(options.pickSessionId,input.pickSessionId);assert.equal(options.cacheOnly,true);
  assert.equal(p.pickSessionId,undefined);assert.equal(p.cacheOnly,undefined);
  const startedAt=new Date().toISOString(),d={startedAt,submittedAt:startedAt,phase:'connecting',receivedBytes:0};
  options.onProgress({...d,elapsedMs:1});await wait(40);
  throw Object.assign(Error('connection reset'),{billingUnknown:true,code:'gateway_connection_error',diagnostics:{...d,elapsedMs:40,networkCode:'ECONNRESET'}});
 }});
 await Promise.all([jobs.start(input),jobs.start(input)]);await until(()=>!jobs.active);
 const disk=JSON.parse(await readFile(path.join(directory,input.clientRequestId+'.json'),'utf8'));
 assert.ok(disk.elapsedMs>=38);assert.ok(disk.queueMs>=0);assert.equal(disk.networkMs,40);
 assert.equal(disk.elapsedMs,Date.parse(disk.finishedAt)-Date.parse(disk.createdAt));
 assert.equal(disk.failureStage,'connecting');assert.equal(disk.error.outcome,'unconfirmed');
 const reopened=createGenerationJobs({directory,run:()=>{calls++;}});
 assert.equal((await reopened.start(input)).elapsedMs,disk.elapsedMs);assert.equal(calls,1);
 await assert.rejects(reopened.start({...input,cacheOnly:false}),{code:'idempotency_conflict'});
 assert.equal(networkDuration({submittedAt:'2026-12-13T08:20:15.000Z',responseCompleteAt:'2026-12-13T08:21:09.027Z',elapsedMs:54049}),54027);
});

test('only proven unsent errors release capacity, receipt or body interruption stays uncertain',async t=>{
 const {billing,directory}=await fixture(t);
 await billing.update({action:'startBudget',limit:1});
 let calls=0;
 const jobs=createGenerationJobs({directory,billing,run:async()=>{
  if(++calls===1)throw Object.assign(Error('connect timeout'),{code:'gateway_connect_timeout',billingUnknown:false,diagnostics:{requestSent:false,phase:'connecting'}});
  throw Object.assign(Error('body interrupted'),{code:'request_cancelled',billingUnknown:true,aggregationRequestId:'aggregate-42',ledgerId:'local-42',diagnostics:{phase:'receiving',receivedBytes:2,cancelled:true}});
 }});
 const first=accepted();await jobs.start(first);await until(()=>!jobs.active);
 assert.equal((await jobs.get(first.clientRequestId)).error.outcome,'not_submitted');
 assert.equal((await billing.get()).budget.remaining,1);
 const second=accepted();await jobs.start(second);await until(()=>!jobs.active);
 assert.equal((await jobs.get(second.clientRequestId)).error.outcome,'unconfirmed');
 const {budget}=await billing.get();assert.equal(budget.unknown,1);assert.equal(budget.remaining,0);
 await assert.rejects(jobs.start(accepted()),{code:'budget_exceeded'});
 await assert.rejects(billing.update({action:'endBudget',id:budget.id}),{code:'budget_unknown'});
 await billing.record({id:'local-42',status:'error',aggregationRequestId:'aggregate-42',error:{billingUnknown:true}},payload);
 configure(billing,async()=>response([{type:2,request_id:'aggregate-42',quota:33}]));
 await billing.reconcile('local-42');const settled=(await billing.get()).budget;
 assert.equal(settled.unknown,0);assert.equal(settled.finished,1);assert.equal(settled.remaining,0);
 assert.equal(calls,2);
 assert.equal(generationFailure({diagnostics:{phase:'receiving',receivedBytes:0},billingUnknown:true}).outcome,'unconfirmed');
});

test('batch holds queued slots, releases stopped children, preserves a failed file receipt without a replay',async t=>{
 const {billing,directory}=await fixture(t);
 const input={...accepted(),opusBatch:true,payload:buildRequest({...state,n:3}),pickSessionId:randomUUID(),cacheOnly:true};
 let calls=0,release;const gate=new Promise(resolve=>release=resolve);
 const jobs=createGenerationJobs({directory,billing,run:async(p,options)=>{
  calls++;assert.equal(options.cacheOnly,true);assert.equal(options.pickSessionId,input.pickSessionId);
  if(calls===1)return completed;
  await gate;
  throw Object.assign(Error('disk full'),{code:'local_save_failed',recoveryId:'file-2',billingUnknown:true,diagnostics:{phase:'saving',networkCode:'ENOSPC'}});
 }});
 await billing.update({action:'startBudget',limit:3});
 await jobs.start(input);await until(()=>calls===2);const {budget}=await billing.get();
 assert.deepEqual([budget.queued,budget.running,budget.finished,budget.remaining],[1,1,1,0]);
 await assert.rejects(billing.update({action:'endBudget',id:budget.id}),{code:'generation_busy'});
 await jobs.stop(input.clientRequestId);release();await until(()=>!jobs.active);
 const done=await jobs.start(input);assert.equal(calls,2);
 assert.deepEqual(done.batch.items.map(j=>j.status),['success','unknown','not_submitted']);
 assert.equal(done.error.outcome,'save_failed');assert.equal(done.error.recoveryId,'file-2');
 assert.equal(done.batch.items[1].error.recoveryId,'file-2');assert.equal(done.failureStage,'saving');
 assert.equal((await billing.get()).budget.remaining,1);
 const result={...completed,id:'file-2',batch:{id:input.clientRequestId,index:1}};
 await jobs.markRecovered({...result,batch:{...result.batch,index:0}});
 assert.equal((await jobs.get(input.clientRequestId)).status,'error');
 await jobs.markRecovered(result);await jobs.markRecovered(result);
 const restored=await jobs.start(input);
 assert.equal(restored.status,'stopped');assert.equal(calls,2);
 assert.deepEqual(restored.batch.items.map(item=>item.status),['success','success','not_submitted']);
 assert.equal(restored.batch.items[1].result.id,'file-2');
});

test('restart does not reissue in-flight work or free an uncertain slot',async t=>{
 const {billing,usage}=await fixture(t);await billing.update({action:'startBudget',limit:4});
 const lease=await billing.reserve(4);await lease.begin();
 const recovered=createAnlas(usage);const {budget}=await recovered.get();
 assert.deepEqual([budget.queued,budget.running,budget.unknown,budget.remaining],[0,0,1,3]);
 await assert.rejects(recovered.reserve(4),{code:'budget_exceeded'});
 await recovered.update({action:'endBudget',id:budget.id,confirmUnknown:true});
 assert.equal((await recovered.get()).budget,null);
});

test('ABC is budgeted by the actual plan and concurrent duplicate IDs share one record',async t=>{
 const {root}=await fixture(t);const calls=[];
 const features=createFeatures({dataDir:root,generate:async(p,meta)=>{calls.push(meta);return completed;}});
 const api=(route,body)=>features.handle(new URL(route,'http://localhost/'),'POST',body);
 const {budget}=await api('/api/anlas',{action:'startBudget',limit:5});
 const body={state,config:{...comparisonDefaults(),enabled:true,mode:'ABC',rounds:2},clientRequestId:randomUUID(),pickSessionId:randomUUID(),cacheOnly:true};
 await assert.rejects(api('/api/comparisons',body),{code:'budget_exceeded'});assert.equal(calls.length,0);
 await api('/api/anlas',{action:'endBudget',id:budget.id});await api('/api/anlas',{action:'startBudget',limit:6});
 const [a,b]=await Promise.all([api('/api/comparisons',body),api('/api/comparisons',body)]);
 assert.equal(a.id,b.id);await until(()=>!features.comparisons.active);
 assert.equal(calls.length,6);assert.ok(calls.every(m=>m.cacheOnly&&m.pickSessionId===body.pickSessionId));
 assert.equal((await features.anlas.get()).budget.remaining,0);
 assert.equal((await api('/api/comparisons',body)).status,'complete');assert.equal(calls.length,6);
 await assert.rejects(api('/api/comparisons',{...body,state:{...state,prompt:'different'}}),{code:'idempotency_conflict'});
});

test('only complete, unique consumption IDs match and only a minimal receipt leaves the server',async t=>{
 const {billing,usage}=await fixture(t);
 let now=0,calls=0;const options=[];
 configure(billing,async(url,init)=>{
  calls++;options.push([url.href,init.method,init.redirect,init.body]);
  const rows=[{request_id:'abc-prefix-extra',quota:8888},{type:1,request_id:'abc-prefix',quota:9999},{request_id:'other-account-entry',quota:1111,content:'private contents'}];
  if(calls>1)rows.push({request_id:'abc-prefix',type:2,quota:50000},{request_id:'abc-prefix',type:2,quota:50000});
  return response(rows);
 },()=>now);
 for(const id of ['one','two'])await billing.record({id,batch:{id:'run'},aggregationRequestId:'abc-prefix'},payload);
 await billing.record({id:'missing',requestId:'other-account-entry',batch:{id:'run'}},payload);
 const first=await billing.reconcile('one');assert.equal(first.quota,null);assert.equal(first.pending,2);
 await assert.rejects(billing.reconcile('one'),{code:'billing_throttled'});
 now+=10001;const second=await billing.update({action:'reconcileGateway',id:'one'});
 assert.equal(second.quota,50000);assert.equal(second.matched,1);assert.equal(second.pending,1);
 assert.deepEqual(Object.keys(second).sort(),['checkedAt','matched','pending','quota','status']);
 assert.deepEqual(options[0],['https://example.invalid/api/log/token','GET','error',undefined]);
 assert.equal((await billing.reconcile('one')).status,'missing_id');assert.equal(calls,2);
 const ledger=await billing.get();assert.equal(ledger.gateway.quota,50000);
 assert.doesNotMatch(JSON.stringify(ledger),/abc-prefix|private contents|simulated-value/);
 assert.doesNotMatch(await readFile(path.join(usage,'ledger.json'),'utf8'),/other-account-entry|private contents|simulated-value/);
 assert.equal(matchReceipts([{request_id:'id',quota:5},{request_id:'id',quota:6}],new Set(['id'])).size,0);
});

test('unavailable or redirected logs never infer zero or expose upstream errors',async t=>{
 const {billing}=await fixture(t);
 await billing.record({id:'one',aggregationRequestId:'example'},payload);
 for(const fetch of [async()=>Response.redirect('https://example.invalid/other'),async()=>new Response('simulated-value',{status:403}),async()=>{throw Error('simulated-value');}]){
  configure(billing,fetch);const result=await billing.reconcile('one');
  assert.equal(result.status,'unavailable');assert.equal(result.quota,null);
  assert.doesNotMatch(JSON.stringify(result),/simulated-value/);
 }
});

test('an empty generation response stays unknown even when the local quote is zero',async t=>{
 const {billing}=await fixture(t);
 await billing.record({id:'empty',images:[],status:'success'},payload);
 const ledger=await billing.get();
 assert.equal(ledger.entries[0].status,'unknown');
 assert.equal(ledger.entries[0].billingUnknown,true);assert.equal(ledger.sessionUnknown,1);
 assert.equal(ledger.gateway.pending,1);assert.equal(ledger.gateway.quota,null);
});

test('one recovered image updates its original job and ledger without submitting again or inventing a charge',async t=>{
 const {billing,directory}=await fixture(t);let calls=0;
 const error={code:'local_save_failed',recoveryId:'saved-file',message:'disk full',billingUnknown:true};
 const jobs=createGenerationJobs({directory,billing,run:async()=>{
  calls++;
  await billing.record({id:error.recoveryId,status:'error',error},payload);
  throw Object.assign(Error(error.message),error);
 }});
 const input=accepted();await jobs.start(input);await until(()=>!jobs.active);
 const result={...completed,id:error.recoveryId};
 await jobs.markRecovered(result);await billing.markRecovered(result.id);
 assert.equal((await jobs.start(input)).status,'success');
 assert.equal((await jobs.get(input.clientRequestId)).result.id,result.id);
 assert.equal(calls,1);
 const ledger=await billing.get();assert.equal(ledger.entries.length,1);
 assert.equal(ledger.entries[0].status,'success');assert.equal(ledger.entries[0].actual,null);
 assert.equal(ledger.gateway.pending,1);assert.equal(ledger.gateway.quota,null);
});

test('ABC file recovery updates only the matching slot and leaves the stopped tail unsubmitted',async t=>{
 const {root}=await fixture(t);let calls=0;
 const features=createFeatures({dataDir:root,generate:async()=>{
  if(++calls===1)return completed;
  throw Object.assign(Error('disk full'),{code:'local_save_failed',recoveryId:'abc-file',billingUnknown:true});
 }});
 const config={...comparisonDefaults(),enabled:true,mode:'ABC',rounds:1};
 const group=await features.comparisons.start(state,config);
 await until(()=>!features.comparisons.active);
 const before=await features.comparisons.get(group.id);assert.equal(before.jobs[1].error.recoveryId,'abc-file');
 const result={...completed,id:'abc-file',comparison:{round:1,variant:'B',groupId:group.id}};
 await features.comparisons.markRecovered(result);
 const after=await features.comparisons.get(group.id);
 assert.deepEqual(after.jobs.map(j=>j.status),['success','success','not_submitted']);
 assert.equal(after.status,'stopped');assert.equal(calls,2);
 assert.equal((await features.comparisons.list())[0].jobs[1].result.id,'abc-file');
});

test('loopback API counts one frozen multi-sample call, blocks another tab and consults logs only on demand',async t=>{
 const requests=[];
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
  requests.push([url.pathname,init.method]);
  if(init.method==='GET')return response([{request_id:'exact-aggregate',quota:120},{request_id:'unrelated',quota:555}]);
  return Response.json({data:[{b64_json:PNG.toString('base64')},{b64_json:PNG.toString('base64')}]},
   {headers:{'x-request-id':'upstream','x-oneapi-request-id':'exact-aggregate'}});
 }});
 await f.request('/api/anlas',{action:'startBudget',limit:1});
 const input={...accepted(),payload:buildRequest({...state,n:2})};
 const [a,b]=await Promise.all([f.request('/api/generation-jobs',input),f.request('/api/generation-jobs',input)]);
 assert.equal(a.status,202);assert.equal(b.status,202);
 await until(async()=>!(await f.request('/api/status')).data.activeGeneration);
 const denied=await f.request('/api/generation-jobs',accepted());
 assert.equal(denied.status,409);assert.equal(denied.data.error.code,'budget_exceeded');
 const {data:ledger}=await f.request('/api/anlas');assert.equal(ledger.budget.remaining,0);
 assert.equal(ledger.entries.length,1);assert.equal(ledger.gateway.pending,1);assert.equal(ledger.gateway.quota,null);
 assert.equal(requests.length,1);
 const receipt=await f.request('/api/anlas',{action:'reconcileGateway',id:ledger.entries[0].id});
 assert.equal(receipt.data.quota,120);assert.equal(receipt.data.matched,1);
 const final=(await f.request('/api/anlas')).data;
 assert.equal(final.gateway.quota,120);
 assert.deepEqual(final.budget.gateway,{matched:1,pending:0,quota:120});
 assert.deepEqual(requests,[['/v1/images/generations','POST'],['/api/log/token','GET']]);
 assert.equal(f.requests,1);
});

test('only a manual reconciliation may read the exact compatible gateway and credential used for generation',async t=>{
 const calls=[];
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
  calls.push({url:url.href,method:init.method,redirect:init.redirect});
  if(init.method==='GET')return response([{type:2,request_id:'same-receipt',quota:25}]);
  return Response.json({data:[{b64_json:PNG.toString('base64')}]},{headers:{'x-oneapi-request-id':'same-receipt'}});
 }});
 const settings=async body=>assert.equal((await f.request('/api/settings',body)).status,200);
 const ledger=async()=>(await f.request('/api/anlas')).data;
 const reconcile=async id=>(await f.request('/api/anlas',{action:'reconcileGateway',id})).data;
 const generate=async()=>{
  const {data,status}=await f.request('/api/request',{payload});
  assert.equal(status,200);return data.id;
 };
 const previous=await generate();
 assert.equal((await ledger()).entries[0].hasGatewayId,true);
 await settings({provider:'openai',baseURL:'https://gateway.example/provider/v1',key:'new-fixture'});
 assert.equal((await ledger()).entries[0].hasGatewayId,false);
 assert.equal((await reconcile(previous)).status,'unavailable');
 const replaced=await generate();
 await settings({key:'replaced-fixture'});
 assert.equal((await reconcile(replaced)).status,'unavailable');
 const current=await generate();
 await settings({beginner:false});await f.restart();
 assert.equal((await ledger()).gatewayReconciliationAvailable,true);
 assert.equal(calls.length,3);
 assert.equal((await reconcile(current)).quota,25);
 assert.deepEqual(calls.at(-1),{url:'https://gateway.example/provider/api/log/token',method:'GET',redirect:'error'});
 const entries=(await ledger()).entries;
 assert.equal(entries[0].gatewayQuota,25);
 assert.ok(entries.slice(1).every(e=>e.gatewayQuota==null));
 assert.doesNotMatch(JSON.stringify(entries),/same-receipt|fixture|gatewayScope/);
 for(const profile of [
  {provider:'native',baseURL:'https://gateway.example/provider'},
  {provider:'official'},
  {provider:'openai',baseURL:'https://image.novelai.net/v1'},
 ]){
  await settings({...profile,key:'fixture-for-disabled'});
  const id=await generate();
  assert.equal((await ledger()).gatewayReconciliationAvailable,false);
  assert.equal((await reconcile(id)).status,'unavailable');
  assert.equal((await reconcile(current)).status,'unavailable');
 }
 assert.equal(calls.filter(c=>c.method==='GET').length,1);
});

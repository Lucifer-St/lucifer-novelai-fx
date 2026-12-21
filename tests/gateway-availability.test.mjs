import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {randomUUID} from 'node:crypto';
import {createGatewayAvailability} from '../server/gateway-availability.mjs';
import {createStudioServer} from '../server/index.mjs';
import {defaults,buildRequest} from '../src/lib/request.mjs';
import {comparisonDefaults} from '../src/lib/comparison.mjs';
import {studioFixture,PNG} from './fixtures/studio.mjs';

const state={...defaults(),prompt:'garden',seed:42};
const payload=buildRequest(state);
const until=async f=>{for(let i=0;i<200;i++){const x=await f();if(x)return x;await new Promise(r=>setTimeout(r,10));}throw Error('fixture timed out');};
async function folder(t,cleanup=true){const dir=await mkdtemp(path.join(os.tmpdir(),'fx-gateway-hold-'));if(cleanup)t.after(()=>rm(dir,{recursive:true,force:true}));return dir;}
test('busy and ambiguous cancellation persist across restart; elapsed cooldown does not claim upstream is free',async t=>{
 const directory=await folder(t);let tick=100000;let state=createGatewayAvailability({directory,now:()=>tick});await state.ready;
 await state.failure({code:'gateway_busy',retryAfter:'60',aggregationRequestId:'fixture'});assert.equal(state.view().retryAfterSeconds,60);await assert.rejects(state.assertAllowed(),e=>e.code==='gateway_cooldown'&&e.billingUnknown===false);
 state=createGatewayAvailability({directory,now:()=>tick});await state.ready;assert.equal(state.view().blocked,true);tick+=60001;await state.assertAllowed();assert.equal(state.view().state,'unconfirmed');assert.equal(state.view().reason,'busy');
 await state.success();assert.equal(state.view().state,'ready');await state.failure({code:'gateway_connect_timeout',billingUnknown:false});assert.equal(state.view().state,'ready');await state.failure({code:'request_cancelled',billingUnknown:true});assert.equal(state.view().reason,'uncertain');assert.equal(state.view().retryAfterSeconds,5);
});

test('a busy receipt blocks new jobs, comparisons and direct calls without dispatch until an explicit retry',async t=>{
 const dir=await folder(t,false);
 let now=Date.now(),generationCalls=0;
 const server=createStudioServer({
  root:dir,residentHost:false,vault:{seal:async x=>x,open:async x=>x},gatewayClock:()=>now,
  fetchImpl:async(url,init)=>{
   if(init.method==='GET')return Response.json({data:[{id:'nai-diffusion-5-full'}]});
   generationCalls++;
   return generationCalls===1?Response.json({error:{code:'gateway_busy',message:'Gateway busy'}},{status:429}):Response.json({data:[{b64_json:PNG.toString('base64')}]});
  }
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(dir,{recursive:true,force:true});});
 const base='http://127.0.0.1:'+server.address().port;
 const post=(p,v)=>fetch(base+p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(v)});
 const get=async path=>(await fetch(base+path)).json();
 await post('/api/settings',{provider:'openai',baseURL:'https://fixture.invalid',key:'test-only'});
 const id=randomUUID();
 assert.equal((await post('/api/generation-jobs',{clientRequestId:id,payload})).status,202);
 const ended=await until(async()=>{const j=await get('/api/generation-jobs/'+id);return j.status==='error'?j:null;});
 assert.equal(ended.error.code,'gateway_busy');
 assert.match(ended.error.message,/网关已有请求/);
 await until(async()=>!(await get('/api/status')).activeGeneration);
 assert.equal((await post('/api/generation-jobs',{clientRequestId:id,payload})).status,202);
 assert.equal((await post('/api/generation-jobs',{clientRequestId:randomUUID(),payload})).status,429);
 assert.equal((await post('/api/request',{payload})).status,429);
 assert.equal((await post('/api/comparisons',{state,config:{...comparisonDefaults(),enabled:true}})).status,429);
 assert.equal(generationCalls,1);
 await get('/api/models');
 assert.equal((await get('/api/status')).gatewayAvailability.blocked,true);
 now+=4999;
 assert.equal((await post('/api/generation-jobs',{clientRequestId:randomUUID(),payload})).status,429);
 assert.equal(generationCalls,1);
 now+=1;
 assert.equal((await get('/api/status')).gatewayAvailability.state,'unconfirmed');
 assert.equal(generationCalls,1);
 const next=randomUUID();
 assert.equal((await post('/api/generation-jobs',{clientRequestId:next,payload})).status,202);
 await until(async()=>(await get('/api/generation-jobs/'+next)).status==='success');
 assert.equal(generationCalls,2);
 assert.equal((await get('/api/status')).gatewayAvailability.state,'ready');
});

test('ambiguous resets survive restart without affecting a new token, native profile or official subscription',async t=>{
 const f=await studioFixture(t,{fetchImpl:async(_url,init)=>{
  if(init.method==='GET')return Response.json({active:true,tier:3,usage:{percent:50}});
  throw Object.assign(Error('reset'),{code:'ECONNRESET'});
 }});
 const status=async()=>(await f.request('/api/status')).data.gatewayAvailability;
 for(const [index,settings] of [
  {beginner:false},
  {key:'different-test-only'},
  {provider:'native',baseURL:'https://fixture.invalid',key:'native-test-only'},
  {provider:'official',key:'official-test-only'},
 ].entries()){
  assert.equal((await f.request('/api/settings',settings)).status,200);
  assert.equal((await status()).state,'ready');
  assert.equal((await f.request('/api/request',{payload})).status,502);
  assert.equal((await status()).reason,'uncertain');
  await f.restart();
  assert.equal((await status()).blocked,true);
  assert.equal((await f.request('/api/request',{payload})).status,429);
  assert.equal(f.requests,index+1);
 }
 assert.equal((await f.request('/api/connection/check',{})).status,200);
 assert.equal((await status()).blocked,true);
});

test('five-second cooldown respects longer gateway waits and ignores short or invalid hints',async t=>{
 const directory=await folder(t);
 let now=Date.UTC(2026,0,1);
 const state=createGatewayAvailability({directory,now:()=>now});
 for(const [retryAfter,expected] of [[undefined,5],['2',5],['invalid',5],[new Date(now+12000).toUTCString(),12]]){
  await state.failure({code:'gateway_busy',retryAfter});
  assert.equal(state.view().retryAfterSeconds,expected);
 }
 for(const code of ['gateway_timeout','gateway_connection_error','request_aborted']){
  await state.failure({code,billingUnknown:true});
  assert.equal(state.view().retryAfterSeconds,5);
  now+=4999;
  await assert.rejects(state.assertAllowed(),e=>e.code==='gateway_cooldown');
  now+=1;
  await state.assertAllowed();
  assert.equal(state.view().state,'unconfirmed');
 }
});

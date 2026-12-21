import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,readFile,readdir,rename,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {studioFixture,PNG,eventually} from './fixtures/studio.mjs';
import {createLocalStore} from '../server/local-store.mjs';
import {createGenerationJobs} from '../server/generation-jobs.mjs';
import {comparisonDefaults} from '../src/lib/comparison.mjs';
import {buildRequest,defaults} from '../src/lib/request.mjs';

async function run(fixture,options={}){
 const clientRequestId=crypto.randomUUID();
 const payload=buildRequest({...defaults(),seed:0,prompt:'synthetic test'});
 const {status,data}=await fixture.request('/api/generation-jobs',{clientRequestId,payload,...options});
 assert.equal(status,202,JSON.stringify(data.error));
 for(let i=0;i<200;i++){
   const {data:job}=await fixture.request('/api/generation-jobs/'+clientRequestId);
   if(!['queued','running','stopping'].includes(job.status))return job;
   await new Promise(resolve=>setTimeout(resolve,15));
 }
 throw Error('job did not finish');
}
test('round and cache option stay local, even on manual save, with actual seed zero',async t=>{
 let sent;
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
  sent=JSON.parse(init.body);
  return Response.json({data:[{b64_json:PNG.toString('base64')}]});
 }});
 const {data:session}=await f.request('/api/picks',{action:'create',name:'Fixture',revision:0});
 assert.ok(session.activeId);
 const job=await run(f,{cacheOnly:true,pickSessionId:session.activeId});
 assert.equal(job.status,'success',job.error?.message);
 const {id,images:[image]}=job.result;
 assert.equal(image.seed,0);
 assert.equal(image.outputName,undefined);
 assert.deepEqual(await readdir(f.outputDir).catch(()=>[]),[]);
 const {data:round}=await f.request('/api/picks?details=1');
 assert.deepEqual(round.session.images.map(i=>i.key),[id+':0']);
 assert.equal(round.history[0].id,id);
 const {data:saved}=await f.request('/api/save-result',{id,index:0});
 assert.equal(saved.image.seed,0);
 for(const content of [JSON.stringify(sent),JSON.stringify(job.result),(await readFile(saved.image.savedPath)).toString('latin1')]){
   assert.ok(!content.includes(session.activeId));
   assert.doesNotMatch(content,/cacheOnly|pickSessionId|fixture-only-key/);
 }
 assert.equal(f.requests,1);
});
test('deferred output is copied exactly once after directory repair',async t=>{
 const f=await studioFixture(t);
 await writeFile(f.outputDir,'unavailable');
 const job=await run(f);
 assert.equal(job.status,'success',job.error?.message);
 const {id,images:[image]}=job.result;
 assert.equal(image.outputDeferred,true);
 assert.equal((await f.request('/api/recover-output',{id,index:0})).status,507);
 await rename(f.outputDir,f.outputDir+'.old');
 const results=await Promise.all([1,2].map(()=>f.request('/api/recover-output',{id,index:0})));
 assert.ok(results.every(r=>r.data.image.outputPath===results[0].data.image.outputPath));
 assert.deepEqual(await readFile(results[0].data.image.outputPath),await readFile(image.outputPath));
 assert.equal((await readdir(f.outputDir)).length,1);
 assert.equal(f.requests,1);
});
test('history write failure after receiving bytes recovers locally without paying twice or duplicating output',async t=>{
 let directory;
 const f=await studioFixture(t,{fetchImpl:async()=>{
  await rename(directory,directory+'.old');
  await writeFile(directory,'unavailable');
  return Response.json({data:[{b64_json:PNG.toString('base64')}]});
 }});
 directory=path.join(f.dataDir,'history');
 await mkdir(directory,{recursive:true});
 const job=await run(f);
 assert.equal(job.error?.outcome,'save_failed',job.error?.message);
 const id=job.error.recoveryId;
 assert.ok(id);
 const status=(await f.request('/api/status')).data;
 assert.deepEqual(status.recoverableResults.map(r=>r.id),[id]);
 assert.equal((await f.request('/api/recover-result',{id})).status,507);
 await rename(directory,directory+'.broken');
 await rename(directory+'.old',directory);
 const recovered=await f.request('/api/recover-result',{id});
 assert.equal(recovered.status,200,JSON.stringify(recovered.data.error));
 assert.equal(recovered.data.images[0].seed,0);
 assert.deepEqual((await f.request('/api/status')).data.recoverableResults,[]);
 assert.equal((await f.request('/api/recover-result',{id})).data.id,id);
 assert.equal((await f.request('/api/generation-jobs/'+job.id)).data.result.id,id);
 assert.equal((await readdir(f.outputDir)).length,1);
 assert.equal(f.requests,1);
});

test('ABC and Opus append to the same explicit round, cache-only, including seed wrap and exact saves',async t=>{
 const sent=[];
 const f=await studioFixture(t,{fetchImpl:async(_url,init)=>{
  sent.push(init.body);
  return Response.json({data:[{b64_json:PNG.toString('base64')}]});
 }});
 await f.request('/api/anlas',{action:'pricingPolicy',value:'opus'});
 const {data:session}=await f.request('/api/picks',{action:'create',name:'Mixed',revision:0});
 const state={...defaults(),seed:34,width:832,height:1216,steps:28,prompt:'synthetic day'};
 const local={pickSessionId:session.activeId,cacheOnly:true};
 const config={...comparisonDefaults(),enabled:true,mode:'ABC',rounds:2,overrides:{B:{prompt:'synthetic night'},C:{prompt:'synthetic sunrise'}}};
 const body={...local,state,config,workbench:true,keepDuplicates:true,clientRequestId:crypto.randomUUID()};
 const accepted=await f.request('/api/comparisons',body);
 assert.equal(accepted.status,200,accepted.data.error?.message);
 let record;
 for(let n=0;n<200;n++){
  record=(await f.request('/api/comparisons/'+body.clientRequestId)).data;
  if(!['running','queued','stopping'].includes(record.status))break;
  await new Promise(resolve=>setTimeout(resolve,15));
 }
 assert.ok(record.jobs.every(j=>j.status==='success'));
 assert.equal(record.jobs.length,6);
 const secondB=record.jobs.find(j=>j.round===2&&j.variant==='B').result;
 // The final comparison result is visible before its reservation finishes closing.
 await eventually(()=>f.request('/api/status'),r=>r.status===200&&r.data.activeComparison===null);
 const batch=await run(f,{...local,opusBatch:true,payload:buildRequest({...state,prompt:'synthetic dusk',n:3,seed:4294967294})});
 assert.equal(batch.status,'success',batch.error?.message);
 const third=batch.batch.items[2].result;
 assert.equal(third.images[0].seed,0);
 const {data:round}=await f.request('/api/picks?details=1');
 const expected=[...record.jobs,...batch.batch.items].map(item=>item.result.id+':0');
 assert.deepEqual(round.session.images.map(item=>item.key),expected);
 assert.deepEqual(round.missing,[]);
 assert.deepEqual(await readdir(f.outputDir).catch(()=>[]),[]);
 for(const entry of [secondB,third]){
  const {data:save}=await f.request('/api/save-result',{id:entry.id,index:0});
  assert.equal(save.id,entry.id);assert.equal(save.image.seed,entry.images[0].seed);
  const png=await readFile(save.image.savedPath);
  assert.ok(!png.includes(session.activeId));
  assert.ok(!png.includes('cacheOnly'));
 }
 assert.ok(sent.every(text=>!text.includes(session.activeId)&&!text.includes('cacheOnly')));
 assert.equal(f.requests,9);
});

test('concurrent store scans return every entry and distinguish bad JSON from filesystem errors',async t=>{
 const f=await studioFixture(t);
 const root=path.join(f.root,'records');
 const store=createLocalStore(root);
 await mkdir(root);
 const ids=Array.from({length:128},(_,i)=>String(i).padStart(3,'0'));
 await Promise.all(ids.map(id=>store.write(id+'.json',{id})));
 for(const rows of await Promise.all([store.list(),store.list()])){
   assert.deepEqual(rows.map(row=>row.id).sort(),ids);
 }
 await mkdir(path.join(root,'folder.json'));
 await assert.rejects(store.list(),{code:'store_read_failed'});
 await rename(path.join(root,'folder.json'),path.join(root,'folder'));
 await writeFile(path.join(root,'corrupt.json'),'{');
 await assert.rejects(store.list(),{code:'store_corrupt'});
 let called=false;
 const jobs=createGenerationJobs({directory:root,run:()=>{called=true;}});
 await new Promise(resolve=>setTimeout(resolve,50));
 await assert.rejects(jobs.start({clientRequestId:crypto.randomUUID(),payload:buildRequest({...defaults(),prompt:'fixture',seed:1})}),{code:'store_corrupt'});
 assert.equal(called,false);
});

test('a full results folder after response still preserves decoded images for cache-only recovery',async t=>{
 let folder;
 const f=await studioFixture(t,{fetchImpl:async()=>{
  await rename(folder,folder+'.old');
  await writeFile(folder,'unavailable');
  return Response.json({data:[{b64_json:PNG.toString('base64')}]});
 }});
 folder=path.join(f.dataDir,'results');
 const job=await run(f,{cacheOnly:true});
 assert.equal(job.error?.outcome,'save_failed',job.error?.message);
 assert.ok(job.error.recoveryId);
 await rename(folder,folder+'.unavailable');
 await rename(folder+'.old',folder);
 const restored=await f.request('/api/recover-result',{id:job.error.recoveryId});
 assert.equal(restored.status,200);
 assert.equal(restored.data.images.length,1);
 assert.equal(restored.data.images[0].seed,0);
 assert.equal(restored.data.images[0].outputPath,undefined);
 assert.equal((await fetch(f.base+restored.data.images[0].url)).status,200);
 assert.equal(f.requests,1);
});

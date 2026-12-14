import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../src/lib/request.mjs';
import {comparisonDefaults,comparisonPreview,disarmedComparisonConfig,planComparison,variantDiff} from '../src/lib/comparison.mjs';
import {generationFingerprint} from '../server/generation-duplicate.mjs';
import {quoteAnlas} from '../src/lib/anlas.mjs';
import {studioFixture,eventually} from './fixtures/studio.mjs';

const base={...defaults(),prompt:'garden',seed:42};
const config={...comparisonDefaults(),enabled:true,rounds:2};
const endpoint='/api/comparisons';
function withVibes(count){
 const model='nai-diffusion-4-5-full';
 const vibes=Array.from({length:count},(_,i)=>({id:i,encoding:'YWFh',encodedModel:model,encodedInformation:1}));
 return {...defaults(model),prompt:'garden',referenceMode:'vibe',vibes};
}
function assertCounts(state,settings,expected){
 const plan=planComparison(state,settings,{seedFactory:()=>42});
 const distinct=new Set(plan.jobs.map(j=>generationFingerprint(j.payload,j.payload.novelai.endpoint)));
 assert.equal(plan.summary.combinations,expected);
 assert.equal(plan.summary.combinations,distinct.size);
 assert.equal(plan.summary.submissions,plan.jobs.length);
 assert.deepEqual(comparisonPreview(state,settings).summary,plan.summary);
 return plan;
}

test('default shares a fixed first seed, handles collisions and wrap-around, locking is explicit',()=>{
 assert.equal(config.locked,false);
 const plan=assertCounts(base,config,2);
 assert.deepEqual(plan.jobs.map(j=>j.seed),[42,42,42,43,43,43]);
 const random=planComparison({...base,seed:-1},{...config,mode:'AB',rounds:3},{seedFactory:()=>4294967295});
 assert.deepEqual(random.jobs.map(j=>j.seed),[4294967295,4294967295,0,0,1,1]);
 const locked={...config,locked:true};
 assert.ok(assertCounts(base,locked,1).jobs.every(j=>j.seed===42));
 assert.equal(comparisonDefaults(locked).locked,true);
 assert.equal(disarmedComparisonConfig(locked).locked,false);
});

test('effective variants ignore role notes, disabled characters, ignored fields and JSON ordering',()=>{
 const role={id:'one',name:'memo',prompt:'girl',negative:'',x:.5,y:.5};
 const state={...base,characters:[role],extraJSON:'{"scale":5,"cfg_rescale":0.1}'};
 const B={characters:[{...role,id:'other',name:'renamed'}, {...role,enabled:false,prompt:'ignored'}]};
 const C={scale:8,extraJSON:'{"cfg_rescale":0.1, "seed":10, "n_samples":2, "scale":5}'};
 const variants={...config,overrides:{B,C}};
 assert.deepEqual(variantDiff(state,variants,'B'),[]);
 assert.deepEqual(variantDiff(state,variants,'C'),[]);
 const plan=assertCounts(state,variants,2);
 assert.deepEqual(plan.summary.groups,[['A','B','C']]);
 assert.ok(plan.jobs.every(j=>j.diff.length===0));
 B.characters[0].prompt='girl, red hat';
 assert.deepEqual(assertCounts(state,variants,4).summary.groups,[['A','C'],['B']]);
 C.characters=B.characters;
 assert.deepEqual(assertCounts(state,variants,4).summary.groups,[['A'],['B','C']]);
 C.negative='fog';
 assertCounts(state,variants,6);
 assertCounts(state,{...variants,locked:true},3);
});

test('zero-only uses the full quote for every single-image job including V4.5 Vibe fees',()=>{
 const zero={...config,noAnlas:true};
 assert.ok(planComparison(withVibes(4),zero).jobs.every(j=>quoteAnlas(j.payload).amount===0));
 assert.ok(planComparison(withVibes(5),config).jobs.every(j=>quoteAnlas(j.payload).amount===2));
 assert.throws(()=>planComparison(withVibes(5),zero),/0 Anlas.*2 Anlas.*Vibe/);
 assert.throws(()=>planComparison(base,zero,{pricingPolicy:'paid'}),/0 Anlas.*付费/);
 const unknown={...zero,overrides:{B:{},C:{steps:29}}};
 assert.throws(()=>planComparison(withVibes(0),unknown),/方案 C.*0 Anlas/);
});

test('local API independently rejects nonzero fees, paid policy and unconfirmed workbench duplicates before dispatch',async t=>{
 const f=await studioFixture(t);
 const zero={...config,noAnlas:true};
 await f.request('/api/anlas',{action:'pricingPolicy',value:'opus'});
 const costly=await f.request(endpoint,{state:withVibes(5),config:zero,workbench:true,keepDuplicates:true});
 assert.equal(costly.status,400);
 assert.match(costly.data.error.message,/0 Anlas.*Vibe/);
 await f.request('/api/anlas',{action:'pricingPolicy',value:'paid'});
 const paid=await f.request(endpoint,{state:base,config:zero,pricingPolicy:'opus',keepDuplicates:true});
 assert.equal(paid.status,400);
 assert.match(paid.data.error.message,/付费/);
 const duplicate=await f.request(endpoint,{state:base,config,workbench:true});
 assert.equal(duplicate.status,409);
 assert.equal(duplicate.data.error.code,'comparison_confirmation_required');
 assert.match(duplicate.data.error.message,/6 次.*2 种/);
 assert.equal(f.requests,0);
 assert.deepEqual((await f.request(endpoint)).data.entries,[]);
});

test('explicitly kept duplicates and legacy direct plans run once each, browsing records dispatches nothing',async t=>{
 const f=await studioFixture(t);
 const ab={...config,rounds:1,mode:'AB'};
 for(const permissions of [{workbench:true,keepDuplicates:true},{}]){
  const started=await f.request(endpoint,{state:base,config:ab,...permissions});
  assert.equal(started.status,200);
  const id=started.data.id;
  const final=await eventually(()=>f.request(endpoint+'/'+id),r=>r.data.status==='complete');
  assert.equal(final.data.jobs.length,2);
  assert.ok(final.data.jobs.every(j=>j.status==='success'&&!j.payload&&!j.state));
  await eventually(()=>f.request(endpoint),r=>!r.data.active);
 }
 const records=(await f.request(endpoint)).data.entries;
 assert.equal(records.length,2);
 for(const record of records)assert.equal((await f.request(endpoint+'/'+record.id)).data.status,'complete');
 assert.equal(f.requests,4);
});

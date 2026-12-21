import test from 'node:test';import assert from 'node:assert/strict';
import {mergeHistory} from '../src/lib/history.mjs';
import {PNG} from 'pngjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';
import {buildRequest,defaults} from '../src/lib/request.mjs';
import {applyMetadata} from '../src/lib/metadata.mjs';
import {readResultImageMetadata,readResultRecipe,readResultSeed,applyResultSeed} from '../src/lib/result-recipe.mjs';
const entry=n=>({id:`${Date.UTC(2026,8,20)+n*1000}-test`,createdAt:new Date(Date.UTC(2026,8,20)+n*1000).toISOString(),n});
test('over 200 loaded entries cannot push the latest server results behind old records',()=>{
 const previous=Array.from({length:221},(_,i)=>entry(221-i)),incoming=Array.from({length:200},(_,i)=>entry(222-i));
 const result=mergeHistory(previous,incoming);assert.equal(result.length,222);assert.equal(result[0].n,222);assert.equal(result.at(-1).n,1);assert.equal(previous[0].n,221);
 assert.deepEqual(result.map(x=>x.n),Array.from({length:222},(_,i)=>222-i));
});
test('a stale history response preserves the result that arrived during its fetch and deduplicates IDs',()=>{
 const latest=entry(30),saved={...entry(20),saved:true};const result=mergeHistory([latest,entry(20),entry(10)],[saved,entry(10)]);
 assert.deepEqual(result.map(x=>x.n),[30,20,10]);assert.equal(result[1].saved,true);
});
test('late callbacks cannot reorder history by arrival; dates and legacy IDs sort across midnight',()=>{
 const newest=entry(90000),older=entry(2),legacy={id:entry(5).id};const result=mergeHistory([newest],[older,legacy]);
 assert.equal(result[0],newest);assert.ok(result.find(x=>x===legacy));assert.equal(mergeHistory([entry(4)],[entry(1)])[0].n,4);
});

const png=PNG.sync.write(new PNG({width:32,height:48}));
const asFile=bytes=>new File([bytes],'synthetic.png',{type:'image/png'});
const saved={requestUrl:'/api/results/batch-request.json',images:[{},null,{seed:0,requestUrl:'/api/results/single-request.json'},{}]};

test('result drags prefer original metadata and never look up a file by name alone',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected lookup');});
 const original=withStudioMetadata(png,{input:'Original image',parameters:{seed:73}});
 const imported=await readResultImageMetadata(asFile(original),saved,0);
 assert.equal(imported.prompt,'Original image');
 assert.equal(imported.seed,73);
 const plain=await readResultImageMetadata(asFile(png),{images:[{}]},0);
 assert.equal(plain.payload,null);
 assert.equal(fetch.mock.callCount(),0);
});

test('an untagged result falls back to its own local request without copying assets, raw data or a sibling seed',async t=>{
 const payload=buildRequest({...defaults(),prompt:'Synthetic garden',quality:false,seed:37,n:4,steps:18});
 Object.assign(payload.novelai.body.parameters,{image:'private-source',mask:'private-mask',director_reference_images:['private-reference'],unknown:'private-extra'});
 t.mock.method(globalThis,'fetch',async url=>Response.json(url===saved.requestUrl?payload:{payload}));
 const data=await readResultImageMetadata(asFile(png),saved,2);
 assert.equal(fetch.mock.calls[0].arguments[0],saved.images[2].requestUrl);
 assert.equal(data.raw,undefined);
 assert.doesNotMatch(JSON.stringify(data),/private-/);
 const restored=applyMetadata(defaults(),data);
 assert.equal(restored.prompt,'Synthetic garden');
 assert.equal(restored.steps,18);
 assert.equal(restored.n,1);
 assert.equal(restored.seed,0);
 const unknown=await readResultImageMetadata(asFile(png),saved,3);
 assert.equal(unknown.available.seed,false);
 assert.equal((await readResultImageMetadata(asFile(png),saved,0)).seed,37);
 assert.equal((await readResultRecipe(saved,3)).seed,-1);
 assert.equal((await readResultRecipe(saved,2)).seed,0);
});

test('history import never follows arbitrary links or looks up hidden and deleted images',async t=>{
 const fetch=t.mock.method(globalThis,'fetch',async()=>{throw Error('unexpected lookup');});
 for(const requestUrl of ['https://example.invalid/request.json','/api/results/../settings.json','/api/results/%2e%2e/request.json','/api/settings']){
  await assert.rejects(readResultImageMetadata(asFile(png),{...saved,requestUrl},0));
 }
 await assert.rejects(readResultImageMetadata(asFile(png),saved,1));
 await assert.rejects(readResultImageMetadata(asFile(png),{...saved,images:[{deletedAt:'removed'}]},0));
 assert.equal(fetch.mock.callCount(),0);
});

test('a partial original gains its recorded seed and missing originals still use saved requests',async t=>{
 const original=asFile(withStudioMetadata(png,{input:'actual',parameters:{steps:26}}));
 const fromHistory=await readResultImageMetadata(original,{images:[{seed:0}]},0);
 assert.equal(fromHistory.seed,0);
 assert.equal(fromHistory.prompt,'actual');
 assert.equal(applyMetadata(defaults(),fromHistory,{seed:true}).seed,0);
 const seedOnly=await readResultImageMetadata(asFile(png),{images:[{seed:23}]},0);
 assert.equal(seedOnly.available.seed,true);
 assert.equal(seedOnly.available.prompt,false);
 const payload=buildRequest({...defaults(),prompt:'fallback',quality:false,seed:999,n:3});
 t.mock.method(globalThis,'fetch',async()=>Response.json(payload));
 assert.equal((await readResultImageMetadata(null,saved,0)).prompt,'fallback');
 assert.equal((await readResultImageMetadata(original,saved,0)).seed,999);
 assert.equal((await readResultImageMetadata(original,saved,3)).available.seed,false);
 await assert.rejects(readResultSeed(saved,3),/独立 Seed/);
});
test('using a history seed clears only seed overrides, leaving prompts and manual extras intact',()=>{
 const base={...defaults(),prompt:'keep',seed:37,overrides:{seed:7,scale:4},extraJSON:'{"seed":8,"steps":21}'};
 const next=applyResultSeed(base,0);
 assert.equal(next.seed,0);
 assert.equal(next.prompt,'keep');
 assert.deepEqual(next.overrides,{scale:4});
 assert.deepEqual(JSON.parse(next.extraJSON),{steps:21});
 assert.equal(buildRequest(next).novelai.body.parameters.seed,0);
 assert.equal(base.overrides.seed,7);
});

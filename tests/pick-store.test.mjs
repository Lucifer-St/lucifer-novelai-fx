import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {createPickStore} from '../server/pick-store.mjs';

const id=n=>`${1800000000000+n}-abcde123`;
const key=n=>`${id(Math.floor(n/3))}:${n%3}`;
async function fixture(t){
 const dataDir=await mkdtemp(path.join(os.tmpdir(),'fx-picks-'));
 t.after(()=>rm(dataDir,{recursive:true,force:true}));
 const entries=new Map();
 for(let n=0;n<11;n++){
  entries.set(id(n),{id:id(n),createdAt:new Date(1800000000000+n).toISOString(),images:[0,1,2].map(i=>{
   const name=`${id(n)}-${i+1}.png`;
   return {name,url:'/api/results/'+name,seed:n*3+i};
  })});
 }
 const unavailable=new Set();
 const open=()=>createPickStore({dataDir,historyEntry:async id=>{
  if(!entries.has(id))throw Object.assign(Error(),{code:'ENOENT'});
  return entries.get(id);
 },imageSource:async image=>!unavailable.has(image.name)});
 const store=open();
 let state=await store.request({},'GET');
 const change=async (action,params={})=>state=await store.request({action,sessionId:state.activeId,revision:state.revision,...params},'POST');
 await change('create',{name:'潮汐'});
 return {open,change,store,entries,unavailable,get state(){return state;}};
}

test('T7: 30 images, exactly 13 selected across restarts, manual order, reusable series and undo',async t=>{
 const f=await fixture(t);
 const keys=Array.from({length:30},(_,i)=>key(i));
 await f.change('add',{keys:[...keys,keys[0]]});
 const order=[6,8,10,13,16,17,18,20,21,23,27,29,30].map(n=>key(n-1));
 for(const k of order)await f.change('patch',{key:k,mark:'picked'});
 await f.change('move',{key:order.at(-1),index:0});
 order.unshift(order.pop());
 await f.change('cover',{key:order[3]});
 await f.change('series',{name:'冬潮'});
 await f.change('series',{name:'夏潮'});
 const state=await f.open().request({details:'1'},'GET');
 assert.equal(state.session.images.length,30);
 assert.deepEqual(state.session.order,order);
 assert.equal(state.session.cover,order[3]);
 assert.deepEqual(state.session.series.map(x=>x.order),[order,order]);
 assert.equal(state.history.length,10);
 const changed=await f.change('patch',{key:order[3],mark:'skip'});
 assert.equal(changed.session.order.length,12);
 await f.change('patch',changed.undo);
 assert.deepEqual(f.state.session.order,order);
 assert.equal(f.state.session.cover,order[3]);
 await f.change('patch',{key:order[3],mark:'new'});
 assert.equal(f.state.session.order.length,12);
 assert.deepEqual(f.state.session.series[0].order,order);
 assert.ok(f.entries.get(id(2)).images.every(image=>!image.deletedAt));
});

test('background results honor frozen session, preserve sparse sibling indices, do not duplicate',async t=>{
 const f=await fixture(t);
 const original=f.state.activeId;
 const entry=f.entries.get(id(2));
 entry.images[1].deletedAt='2026-12-10';
 await f.change('end');
 await f.change('create',{name:'下一轮'});
 await f.store.attach(original,entry);
 await f.store.attach(original,entry);
 await f.store.attach('',f.entries.get(id(3)));
 const s=await f.open().request({},'GET');
 assert.equal(s.session.images.length,0);
 const ended=await f.store.request({action:'end',sessionId:s.activeId,revision:s.revision},'POST');
 await f.store.request({action:'resume',sessionId:original,revision:ended.revision},'POST');
 const latest=await f.open().request({details:'1'},'GET');
 assert.deepEqual(latest.session.images.map(i=>i.key),[key(6),key(8)]);
 assert.equal(latest.history[0].images[2].seed,8);
});

test('no stale tab overwrites, no identity alias, missing originals retain status, privacy and repair',async t=>{
 const f=await fixture(t);
 await f.change('add',{keys:[key(1)]});
 const previous=f.state;
 await f.change('patch',{key:key(1),mark:'picked',rating:'sfw',private:true,repair:{x:.4,y:.3,note:'袖口'}});
 await assert.rejects(f.store.request({action:'patch',revision:previous.revision,sessionId:previous.activeId,key:key(1),mark:'skip'},'POST'),{status:409});
 await assert.rejects(f.change('add',{keys:['../bad:0']}),{status:400});
 await assert.rejects(f.change('add',{keys:[id(0)+':01']}),{status:400});
 await assert.rejects(f.change('patch',{key:key(1),rating:'adult-ish'}),{status:400});
 await assert.rejects(f.change('patch',{key:key(1),repair:{x:-1,y:.1}}),{status:400});
 f.unavailable.add(f.entries.get(id(0)).images[1].name);
 let latest=await f.open().request({details:'1'},'GET');
 assert.deepEqual(latest.session.order,[key(1)]);
 assert.deepEqual(latest.missing,[key(1)]);
 assert.equal(latest.session.images[0].repair.note,'袖口');
 assert.equal(latest.session.images[0].private,true);
 assert.equal(latest.session.images[0].rating,'sfw');
 f.entries.clear();
 latest=await f.open().request({details:'1'},'GET');
 assert.deepEqual(latest.missing,[key(1)]);
 assert.equal(latest.session.images[0].filename,id(0)+'-2.png');
});

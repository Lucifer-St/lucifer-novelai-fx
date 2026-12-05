import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {atlasCachedImage,atlasResource} from '../server/atlas.mjs';
import {atlasFavorites,removeAtlasFavorite} from '../server/atlas-favorites.mjs';
import {createAtlasStorage} from '../server/atlas-storage.mjs';

const PNG_1X1=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=','base64');

test('atlasResource persists allowlisted JSON to disk cache and serves cached reads without extra network calls',async()=>{
 const cacheDir=await mkdtemp(path.join(os.tmpdir(),'fx-atlas-cache-'));
 const url='https://assets.quicktagcloud.com/data/objects/sha256/ab/abcdef1234567890.json';
 let calls=0;
 const payload=Buffer.from(JSON.stringify({entries:[{id:'1',title:'test'}]}));
 const fetchImpl=async(target,options)=>{
  calls++;
  assert.equal(target,url);
  assert.equal(options.redirect,'error');
  return new Response(payload,{headers:{'Content-Type':'application/json'}});
 };
 const first=await atlasResource(url,{fetchImpl,cacheDir});
 const second=await atlasResource(url,{fetchImpl,cacheDir});
 assert.deepEqual(first,payload);
 assert.deepEqual(second,payload);
 assert.equal(calls,1);
});

test('atlasCachedImage enforces allowlist, redirect:error, magic bytes, and disk cache reuse',async()=>{
 const cacheDir=await mkdtemp(path.join(os.tmpdir(),'fx-atlas-img-'));
 const url='https://assets.quicktagcloud.com/images/artist_nai5_personal/sample.png?v=1';
 let calls=0;
 const fetchImpl=async(target,options)=>{
  calls++;
  assert.equal(target,url);
  assert.equal(options.redirect,'error');
  return new Response(PNG_1X1,{headers:{'Content-Type':'image/png'}});
 };
 await assert.rejects(atlasCachedImage('https://example.com/a.png',{fetchImpl,cacheDir}),/不支持/);
 await assert.rejects(atlasCachedImage('https://assets.quicktagcloud.com/a.txt',{fetchImpl,cacheDir}),/不支持/);
 assert.equal(calls,0);

 const first=await atlasCachedImage(url,{fetchImpl,cacheDir});
 assert.equal(first.contentType,'image/png');
 assert.equal(first.cached,false);
 assert.deepEqual(first.bytes,PNG_1X1);

 const second=await atlasCachedImage(url,{fetchImpl,cacheDir});
 assert.equal(second.contentType,'image/png');
 assert.equal(second.cached,true);
 assert.deepEqual(second.bytes,PNG_1X1);
 assert.equal(calls,1);

 await assert.rejects(
  atlasCachedImage('https://assets.quicktagcloud.com/images/bad.png',{
   fetchImpl:async()=>new Response('<html>not-an-image</html>'),
   cacheDir,
  }),
  /有效图片/
 );
});

test('atlasFavorites supports quick snapshot mode, full codex enrichment, and offline fallback',async()=>{
 const cacheDir=await mkdtemp(path.join(os.tmpdir(),'fx-atlas-favs-'));
 const codexSha='11'.repeat(32),codexesSha='22'.repeat(32),mediaSha='33'.repeat(32);
 const fixtures={
  'https://assets.quicktagcloud.com/data/v2/current.json':{release:'r-test',manifest:'data/releases/r-test/manifest.json'},
  'https://assets.quicktagcloud.com/data/releases/r-test/manifest.json':{
   files:{
    'codexes.json':{sha256:codexesSha},
    'media.json':{sha256:mediaSha},
    'artist_nai5_personal.json':{sha256:codexSha},
   },
  },
  [`https://assets.quicktagcloud.com/data/objects/sha256/22/${codexesSha}.json`]:[
   {id:'artist_nai5_personal',title:'NovelAI v5画师词典',hasOriginal:true},
  ],
  [`https://assets.quicktagcloud.com/data/objects/sha256/33/${mediaSha}.json`]:{
   baseUrl:'https://assets.quicktagcloud.com',imagePrefix:'images',originalPrefix:'originals',
  },
  [`https://assets.quicktagcloud.com/data/objects/sha256/11/${codexSha}.json`]:{
   entries:[{
    id:'e1',title:'Artist Alpha',tags:'artist:alpha, masterpiece',negative:'lowres, bad anatomy',
    characterPrompts:[{label:'少女',prompt:'1girl, silver hair',negative:'short hair'}],
    note:'细腻厚涂',path:['画风','厚涂'],imageWidth:832,imageHeight:1216,assetRev:'r2',
    images:[{path:'a1.jpg',original:'a1.png'},{path:'a2.jpg',original:'a2.png'}],
   }],
  },
 };
 const seen=[];
 const fetchImpl=async url=>{
  seen.push(url);
  if(!(url in fixtures))return new Response('not found',{status:404});
  return new Response(JSON.stringify(fixtures[url]),{headers:{'Content-Type':'application/json'}});
 };
 const storageItems={
  'fadian-favs-v2':JSON.stringify({
   folders:[{id:'f-style',name:'画风',order:1}],
   items:[{key:'artist_nai5_personal:e1',addedAt:'2026-12-05T00:00:00Z',note:'常用',snap:{title:'Artist Alpha',tags:'artist:alpha',image:'a1.jpg',rev:'r2',w:832,h:1216}}],
   memberships:[{folderId:'f-style',itemKey:'artist_nai5_personal:e1'}],
  }),
 };

 const quick=await atlasFavorites({fetchImpl,storageItems,cacheDir,quick:true});
 assert.equal(quick.items.length,1);
 assert.equal(quick.items[0].partial,true);
 assert.equal(quick.items[0].negative,'');
 assert.deepEqual(quick.items[0].folders,['f-style']);
 assert.ok(!seen.some(u=>u.includes(codexSha)));

 const full=await atlasFavorites({fetchImpl,storageItems,cacheDir,quick:false});
 assert.equal(full.items.length,1);
 assert.equal(full.items[0].partial,false);
 assert.equal(full.items[0].negative,'lowres, bad anatomy');
 assert.equal(full.items[0].characterPrompts.length,1);
 assert.equal(full.items[0].images.length,2);
 assert.equal(full.items[0].images[0].original,'https://assets.quicktagcloud.com/originals/artist_nai5_personal/a1.png?v=r2');

 const offline=await atlasFavorites({
  fetchImpl:async()=>{throw new TypeError('offline');},
  storageItems,
  cacheDir:await mkdtemp(path.join(os.tmpdir(),'fx-atlas-offline-')),
  quick:false,
 });
 assert.equal(offline.items.length,1);
 assert.equal(offline.items[0].title,'Artist Alpha');
 assert.ok(offline.warnings.length>=1);
});

test('removeAtlasFavorite removes item, folder memberships, and legacy key cleanly',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'fx-atlas-rm-'));
 const storage=createAtlasStorage(dir);
 await storage.update({action:'set',key:'fadian-favs-v2',value:JSON.stringify({
  folders:[{id:'f1',name:'角色',order:0}],
  items:[{key:'c1:1',addedAt:'2026-01-01'},{key:'c1:2',addedAt:'2026-01-02'}],
  memberships:[{folderId:'f1',itemKey:'c1:1'},{folderId:'f1',itemKey:'c1:2'}],
 })});
 await storage.update({action:'set',key:'fadian-favs',value:JSON.stringify(['c1:1','c1:2'])});

 const result=await removeAtlasFavorite(storage,'c1:1');
 assert.deepEqual(result,{removed:true});
 const after=await storage.read();
 const lib=JSON.parse(after['fadian-favs-v2']);
 assert.deepEqual(lib.items.map(i=>i.key),['c1:2']);
 assert.deepEqual(lib.memberships.map(m=>m.itemKey),['c1:2']);
 assert.deepEqual(JSON.parse(after['fadian-favs']),['c1:2']);
});

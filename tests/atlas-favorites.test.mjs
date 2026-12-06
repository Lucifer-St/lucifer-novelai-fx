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
 assert.deepEqual(seen,[]);
 assert.equal(quick.items[0].images[0].thumb,'https://assets.quicktagcloud.com/images/artist_nai5_personal/a1.jpg?v=r2');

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
 assert.deepEqual(offline.items[0].images,quick.items[0].images);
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

test('concurrent removals persist together and an older frame cannot resurrect them',async()=>{
 const storage=createAtlasStorage(await mkdtemp(path.join(os.tmpdir(),'atlas-serial-')));
 const keys=['c:1','c:2','c:3'];
 await storage.update({action:'replace',items:{
  'fadian-favs':JSON.stringify(keys),
  'fadian-favs-v2':JSON.stringify({items:keys.map(key=>({key})),memberships:keys.map(itemKey=>({itemKey,folderId:'folder'}))}),
 }});
 const stale=await storage.snapshot();
 const results=await Promise.all(keys.slice(0,2).map(key=>removeAtlasFavorite(storage,key)));
 assert.deepEqual(results,[{removed:true},{removed:true}]);
 await storage.update({action:'set',key:'fadian-favs',value:JSON.stringify(keys),favoritesRevision:stale.favoritesRevision});
 await storage.update({action:'replace',items:{...stale.items,theme:'light'},favoritesRevision:stale.favoritesRevision});
 const saved=await storage.read(),library=JSON.parse(saved['fadian-favs-v2']);
 assert.deepEqual(JSON.parse(saved['fadian-favs']),['c:3']);
 assert.deepEqual(library.items,[{key:'c:3'}]);
 assert.deepEqual(library.memberships,[{itemKey:'c:3',folderId:'folder'}]);
 assert.equal(saved.theme,'light');
});

test('external codex enriches snapshots with supplied image paths, original and prompts',async()=>{
 const base='https://assets.quicktagcloud.com/data';
 const external='https://prompt-vault-gallery.pages.dev';
 const hash='ab'.repeat(32);
 const resources=new Map([
  [base+'/v2/current.json',{manifest:'data/releases/test/manifest.json'}],
  [base+'/releases/test/manifest.json',{files:{'codexes.json':{sha256:hash}}}],
  [base+'/objects/sha256/ab/'+hash+'.json',[{id:'mengshen_r18',assetBaseUrl:external,dataUrl:external+'/data/prompt-vault.json',hasOriginal:false}]],
  [external+'/data/prompt-vault.json',{entries:[{id:'one',title:'sample',negative:'negative',characterPrompts:[{prompt:'character'}],image:'images/a.png',original:'images/a.png',images:[{path:'images/a.png'},{path:'images/b.jpg'}]}]}],
 ]);
 const storageItems={'fadian-favs-v2':JSON.stringify({items:[{key:'mengshen_r18:one',snap:{image:'images/a.png'}}]})};
 const fetchImpl=async url=>{assert.ok(resources.has(url));return Response.json(resources.get(url));};
 const quick=await atlasFavorites({storageItems,quick:true,fetchImpl:()=>assert.fail('quick should not fetch')});
 assert.equal(quick.items[0].images[0].thumb,external+'/images/a.png');
 const {items:[full]}=await atlasFavorites({storageItems,fetchImpl});
 assert.equal(full.partial,false);assert.equal(full.negative,'negative');
 assert.equal(full.characterPrompts[0].prompt,'character');
 assert.deepEqual(full.images,[{thumb:external+'/images/a.png',original:external+'/images/a.png'},{thumb:external+'/images/b.jpg',original:''}]);
});

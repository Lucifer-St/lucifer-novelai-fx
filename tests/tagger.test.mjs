import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {taggerModelSpec,taggerRemoteFileUrl} from '../shared/tagger-catalog.mjs';
import {createTaggerStore} from '../server/tagger.mjs';
import {
 parseWdTagsCsv,
 parseCamieMetadata,
 preprocessRgbaToTensor,
 extractTopCandidates,
 filterCandidatesByThreshold,
 mergeDanbooruWithTagger
} from '../src/lib/tagger-core.mjs';

test('parses WD v3 CSV and Camie v2 metadata accurately',()=>{
 const wd=parseWdTagsCsv('tag_id,name,category,count\n0,general,9,100\n1,1girl,0,900\n2,"hatsune_miku",4,800\n');
 assert.deepEqual(wd,[
  {name:'general',category:'rating'},
  {name:'1girl',category:'general'},
  {name:'hatsune_miku',category:'character'}
 ]);
 const camie=parseCamieMetadata({
  dataset_info:{
   total_tags:3,
   tag_mapping:{
    idx_to_tag:{'0':'1girl','1':'starry_sky','2':'rating_general'},
    tag_to_category:{'1girl':'general','starry_sky':'general','rating_general':'rating'}
   }
  }
 });
 assert.deepEqual(camie,[
  {name:'1girl',category:'general'},
  {name:'starry_sky',category:'general'},
  {name:'rating_general',category:'rating'}
 ]);
});

test('preprocesses RGBA pixels into WD NHWC BGR and Camie NCHW ImageNet tensors',()=>{
 const rgba=new Uint8ClampedArray([255,128,0,255]);
 const wdSpec=taggerModelSpec('wd-vit-tagger-v3');
 const wdOut=preprocessRgbaToTensor(rgba,1,wdSpec);
 assert.deepEqual(wdOut.dims,[1,1,1,3]);
 assert.deepEqual([...wdOut.data],[0,128,255]);

 const camieSpec=taggerModelSpec('camie-tagger-v2');
 const camieOut=preprocessRgbaToTensor(rgba,1,camieSpec);
 assert.deepEqual(camieOut.dims,[1,3,1,1]);
 assert.ok(Math.abs(camieOut.data[0]-(1-0.485)/0.229)<1e-4);
 assert.ok(Math.abs(camieOut.data[1]-(128/255-0.456)/0.224)<1e-4);
 assert.ok(Math.abs(camieOut.data[2]-(0-0.406)/0.225)<1e-4);
});

test('extracts candidates, applies thresholds, and merges Danbooru tags cleanly',()=>{
 const tags=[
  {name:'general',category:'rating'},
  {name:'1girl',category:'general'},
  {name:'leaning_forward',category:'general'},
  {name:'hatsune_miku',category:'character'}
 ];
 const candidates=extractTopCandidates([0.99,0.95,0.62,0.88],tags,{applySigmoid:false,minScore:0.1});
 assert.equal(candidates.length,3);
 const filtered=filterCandidatesByThreshold(candidates,{generalThreshold:0.5,characterThreshold:0.85});
 assert.deepEqual(filtered.tags.general,['1girl','leaning_forward']);
 assert.deepEqual(filtered.tags.character,['hatsune_miku']);

 const orig={artist:['foo'],character:[],copyright:['vocaloid'],general:['1girl','blue_sky'],meta:['highres']};
 const merged=mergeDanbooruWithTagger(orig,filtered.tags,'merged');
 assert.deepEqual(merged.tags.artist,['foo']);
 assert.deepEqual(merged.tags.general,['1girl','blue_sky','leaning_forward']);
 assert.deepEqual(merged.tags.character,['hatsune_miku']);
 assert.equal(merged.addedKeys.has('general\x00leaning_forward'),true);
 assert.equal(merged.addedKeys.has('general\x001girl'),false);
 assert.equal(merged.addedKeys.has('character\x00hatsune_miku'),true);

 const onlyTagger=mergeDanbooruWithTagger(orig,filtered.tags,'tagger');
 assert.deepEqual(onlyTagger.tags.artist,[]);
 assert.deepEqual(onlyTagger.tags.general,['1girl','leaning_forward']);
});

test('tagger model store validates mirrors, enforces SHA-256 checksums, and rejects path traversal',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'lfx-tagger-test-'));
 try{
  const fakeBytes=Buffer.from('fake-onnx');
  const fakeCsv=Buffer.from('tag_id,name,category,count\n0,1girl,0,100\n');
  const store=createTaggerStore({
   dataDir:dir,
   fetchImpl:async url=>{
    const data=url.endsWith('.csv')?fakeCsv:fakeBytes;
    return new Response(data,{status:200,headers:{'content-length':String(data.length)}});
   }
  });
  const init=await store.status();
  assert.equal(init.models.length,3);
  assert.equal(init.models.every(m=>m.installed===false),true);
  await assert.rejects(()=>store.startDownload({modelId:'evil/../../x'}),/不支持的反推模型/);
  await assert.rejects(()=>store.openModelFile('wd-vit-tagger-v3','../../etc/passwd'),/不在白名单/);
  assert.match(taggerRemoteFileUrl(taggerModelSpec('wd-vit-tagger-v3'),taggerModelSpec('wd-vit-tagger-v3').files.model,'hf-mirror'),/^https:\/\/hf-mirror\.com\//);

  // Trigger download with mismatched SHA-256 -> should fail cleanly and leave model uninstalled
  await store.startDownload({modelId:'wd-vit-tagger-v3',mirror:'huggingface'});
  for(let i=0;i<30;i++){
   const st=await store.status();
   if(!st.downloading)break;
   await new Promise(r=>setTimeout(r,20));
  }
  const after=await store.status();
  assert.equal(after.models.find(m=>m.id==='wd-vit-tagger-v3').installed,false);
  assert.match(after.lastError,/SHA-256/);
  assert.ok(crypto.createHash('sha256').update(fakeBytes).digest('hex'));
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

test('reserves the only download slot before filesystem work begins',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'lfx-tagger-race-'));
 try{
  const store=createTaggerStore({dataDir:dir,fetchImpl:async()=>new Response('',{status:502})});
  const starts=await Promise.allSettled([
   store.startDownload({modelId:'wd-vit-tagger-v3'}),
   store.startDownload({modelId:'wd-swinv2-tagger-v3'})
  ]);
  assert.equal(starts[0].status,'fulfilled');
  assert.equal(starts[1].status,'rejected');
  assert.equal(starts[1].reason.code,'tagger_download_busy');
  for(let attempt=0;attempt<50&&(await store.status()).downloading;attempt++){
   await new Promise(resolve=>setTimeout(resolve,10));
  }
  assert.equal((await store.status()).downloading,false);
 }finally{
  await rm(dir,{recursive:true,force:true});
 }
});

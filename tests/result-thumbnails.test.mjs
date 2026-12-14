import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {PNG} from 'pngjs';
import {studioFixture} from './fixtures/studio.mjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';
import {createResultThumbnails} from '../server/result-thumbnails.mjs';
import {defaults,buildRequest} from '../src/lib/request.mjs';

function picture(color='#18726d',width=768,height=1152){
 const data=Buffer.alloc(width*height*4,Buffer.from(color.slice(1)+'ff','hex'));
 return PNG.sync.write({width,height,data});
}
async function generate(t,{internal=false,corruptMiddle=false,corruptLast=false}={}){
 const images=[picture(),withStudioMetadata(picture('#451428'),{parameters:{seed:0}}),picture('#dd9031')];
 if(corruptLast)images[2]=images[2].subarray(0,-12);
 if(corruptMiddle)images[1]=images[1].subarray(0,-12);
 const f=await studioFixture(t,{fetchImpl:async()=>Response.json({data:images.map(bytes=>({b64_json:bytes.toString('base64')}))})});
 if(internal)assert.equal((await f.request('/api/settings',{autoSaveOutput:false})).status,200);
 const {status,data:entry}=await f.request('/api/request',{payload:buildRequest({...defaults(),prompt:'synthetic fixture',seed:173,n:3})});
 assert.equal(status,200);assert.equal(entry.images.length,3);
 const image=entry.images[1],url=f.base+'/api/thumbnails/'+image.name;
 return {f,entry,image,url,source:image.outputPath||path.join(f.dataDir,'results',image.name)};
}

test('history preview is a real bounded PNG; originals and their metadata stay intact',async t=>{
 const {f,image,url,source}=await generate(t);
 const original=await readFile(source);
 const response=await fetch(url);
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-type'),'image/png');
 assert.match(response.headers.get('cache-control'),/no-store/);
 assert.equal(response.headers.get('cross-origin-resource-policy'),'same-origin');
 const bytes=Buffer.from(await response.arrayBuffer()),decoded=PNG.sync.read(bytes);
 assert.deepEqual([decoded.width,decoded.height],[213,320]);
 assert.ok(bytes.length<original.length);
 assert.equal(bytes.includes(Buffer.from('novelai_studio')),false);
 assert.ok(original.includes(Buffer.from('novelai_studio')));
 assert.deepEqual(Buffer.from(await(await fetch(f.base+image.url+'?download=1')).arrayBuffer()),original);
 assert.deepEqual(await readFile(source),original);
 assert.equal(f.requests,1);
});

test('internal-only history retains actual per-image seeds including zero; never invents a later seed',async t=>{
 const {f,entry}=await generate(t,{internal:true});
 assert.deepEqual(entry.images.map(item=>item.seed),[173,0,undefined]);
 const history=(await f.request('/api/history')).data.entries[0];
 assert.deepEqual(history.images.map(item=>item.seed),[173,0,undefined]);
 assert.ok(history.images.every(item=>!item.outputPath));
});

test('a broken PNG metadata block must not turn the request seed into a later sample seed',async t=>{
 const {entry}=await generate(t,{corruptMiddle:true});
 assert.equal(entry.images[1].seed,undefined);
 assert.match(entry.images[1].outputName,/-seedunknown-/);
});

test('metadata damage in the last sample preserves the request fingerprint and the saved receipt',async t=>{
 const {entry,f}=await generate(t,{corruptLast:true});
 assert.ok(entry.generationFingerprint.request);
 assert.equal(entry.generationFingerprint.image,null);
 assert.equal(entry.images[2].seed,undefined);
 assert.equal(f.requests,1);
});

test('thumbnail cache follows replacement and revocation even with an existing source file',async t=>{
 const {f,entry,url,source}=await generate(t,{internal:true});
 const preview=async()=>{const r=await fetch(url);assert.equal(r.status,200);return Buffer.from(await r.arrayBuffer());};
 const before=await preview();assert.deepEqual(await preview(),before);
 await writeFile(source,picture('#20e25a',96,64));
 const after=await preview();assert.notDeepEqual(after,before);
 assert.equal((PNG.sync.read(after)).width,96);
 const history=path.join(f.dataDir,'history',entry.id+'.json');
 entry.images[1].deletedAt=new Date().toISOString();
 await writeFile(history,JSON.stringify(entry));
 assert.equal((await fetch(url)).status,404);
 delete entry.images[1].deletedAt;
 await writeFile(history,JSON.stringify(entry));assert.deepEqual(await preview(),after);
 await unlink(source);assert.equal((await fetch(url)).status,404);
 await writeFile(source,picture());await unlink(history);
 assert.equal((await fetch(url)).status,404);
 assert.equal(f.requests,1);
});

test('thumbnail route only accepts an existing local result image from current history',async t=>{
 const {f,entry,image,url,source}=await generate(t);
 const prefix=f.base+'/api/thumbnails/';
 for(const name of [entry.id+'-request.json',entry.id+'-99.png','..%2Ffixture.key','https%3A%2F%2Fexample.invalid%2Fa.png',image.name+'?path=fixture.key']){
  assert.equal((await fetch(prefix+name)).status,404,name);
 }
 assert.equal((await fetch(url,{headers:{Origin:'https://example.invalid'}})).status,403);
 await writeFile(source,Buffer.from('<svg width="120" height="120"/>'));
 assert.equal((await fetch(url)).status,422);
 await writeFile(source,picture());assert.equal((await fetch(url)).status,200);
 assert.equal(f.requests,1);
});

test('thumbnail jobs merge duplicate reads, limit parallel work and evict by recency and bytes',{timeout:5000},async t=>{
 const f=await studioFixture(t);
 const resolveSource=name=>path.join(f.root,name);
 for(const name of ['aa','bb','cc','ddd'])await writeFile(resolveSource(name),name);
 let active=0,peak=0;
 const calls=[];
 const both=Promise.withResolvers(),resume=Promise.withResolvers();
 const preview=createResultThumbnails({resolveSource,maxEntries:2,maxBytes:4,concurrency:2,encode:async input=>{
  calls.push(input.toString());active++;peak=Math.max(peak,active);
  if(active===2)both.resolve();
  await resume.promise;active--;
  return input;
 }});
 const first=preview('aa');
 assert.equal(preview('aa'),first);
 const second=preview('bb'),third=preview('cc');
 await both.promise;assert.equal(calls.length,2);
 resume.resolve();await Promise.all([first,second,third]);
 assert.equal(peak,2);assert.equal(calls.length,3);
 // Populate in a deterministic order after the concurrent reads.
 await preview('aa');await preview('bb');await preview('aa');calls.length=0;
 await preview('cc');await preview('aa');await preview('bb');
 assert.deepEqual(calls,['cc','bb']);
 // Three bytes leave too little room for either of the two-byte entries.
 await preview('ddd');await preview('bb');assert.deepEqual(calls.slice(-2),['ddd','bb']);
 assert.equal(f.requests,0);
});

test('a file replaced during resizing cannot populate the cache with a stale thumbnail',async t=>{
 const f=await studioFixture(t),file=path.join(f.root,'source.png');
 await writeFile(file,'first');
 let calls=0;
 const preview=createResultThumbnails({resolveSource:()=>file,encode:async input=>{
  if(++calls===1)await writeFile(file,'replacement');
  return input;
 }});
 await assert.rejects(preview('source'),{status:404});
 assert.equal((await preview('source')).toString(),'replacement');
 assert.equal((await preview('source')).toString(),'replacement');
 assert.equal(calls,2);assert.equal(f.requests,0);
});

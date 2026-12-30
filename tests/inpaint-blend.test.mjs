import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdir,readFile,readdir,rename,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {crc32} from 'node:zlib';
import {PNG} from 'pngjs';
import {zipSync} from 'fflate';
import {studioFixture,eventually} from './fixtures/studio.mjs';
import {OFFICIAL} from '../server/configuration.mjs';
import {buildRequest,defaults,stateFromPayload} from '../src/lib/request.mjs';
import {quoteAnlas} from '../src/lib/anlas.mjs';
import {opusEstimate} from '../src/lib/opus-usage.mjs';
import {pngTextEntries,withStudioMetadata} from '../server/png-metadata.mjs';

const width=64,height=64;
const original=[10,60,250,255],generated=[220,220,15,255];
const at=(x,y)=>4*(x+y*width);
const pixel=(image,x,y)=>[...image.data.subarray(at(x,y),at(x,y)+4)];
const b64=bytes=>bytes.toString('base64');
function png(color,points=[],w=width,h=height){
 const data=Buffer.alloc(4*w*h,Buffer.from(color));
 for(const [x,y,value] of points)data.set(value,at(x,y));
 return PNG.sync.write({width:w,height:h,data});
}
const gray=v=>[v,v,v,255];
const source=png(original,[[0,0,[13,111,53,128]],[1,0,[14,11,22,0]]]);
const mask=png(gray(0),[[30,30,gray(255)],[31,30,gray(128)],[32,30,gray(1)]]);
const output=withStudioMetadata(png(generated),{parameters:{seed:0},note:'upstream'});
// A solid white 64 x 64 lossless WebP fixture.
const webp=Buffer.from('UklGRiQAAABXRUJQVlA4TBcAAAAvP8APAAfQ//73v/8BICH8f69F9D/1AwA=','base64');
function submission(options={}){
 const payload=buildRequest({...defaults(),mode:'infill',prompt:'fixture',source:b64(source),mask:b64(mask),width,height,seed:721,...options});
 return {clientRequestId:randomUUID(),payload,blendInpaint:true};
}
const jobs='/api/generation-jobs';
async function run(f,input){
 const accepted=await f.request(jobs,input);
 assert.equal(accepted.status,202,JSON.stringify(accepted.data.error));
 return eventually(async()=>(await f.request(jobs+'/'+input.clientRequestId)).data,
   job=>!['queued','running','stopping'].includes(job.status));
}
async function readResult(f,image){
 const response=await fetch(f.base+image.url);
 assert.equal(response.status,200);
 return Buffer.from(await response.arrayBuffer());
}

test('infill sends only a padded binary mask, restores the gray one and blends exact PNG pixels once',async t=>{
 let sent;
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
   sent=JSON.parse(init.body);
   return Response.json({data:[{b64_json:b64(output)}]});
 }});
 const input={...submission(),cacheOnly:true};
 const job=await run(f,input);
 assert.equal(job.status,'success',job.error?.message);
 const wire=sent.novelai.body.parameters;
 const model=PNG.sync.read(Buffer.from(wire.mask,'base64'));
 assert.ok(model.data.every((value,i)=>i%4===3?value===255:value===0||value===255));
 assert.deepEqual(pixel(model,22,30),gray(255));
 assert.deepEqual(pixel(model,40,30),gray(255));
 assert.deepEqual(pixel(model,60,30),gray(0));
 wire.mask=input.payload.novelai.body.parameters.mask;
 assert.deepEqual(sent,input.payload);
 assert.equal((await f.request('/api/status')).data.blendInpaint,true);
 assert.equal(job.blendInpaint,true);
 assert.equal(job.result.blendInpaint,true);
 const {id,requestUrl,images:[image]}=job.result;
 const recipe=(await f.request(requestUrl)).data;
 assert.deepEqual(recipe,input.payload);
 assert.equal(stateFromPayload(recipe).mask,'data:image/png;base64,'+b64(mask));
 assert.equal(image.outputPath,undefined);
 assert.equal(image.seed,0);
 const bytes=await readResult(f,image);
 const result=PNG.sync.read(bytes);
 assert.deepEqual(pixel(result,0,0),[13,111,53,128]);
 assert.deepEqual(pixel(result,1,0),[14,11,22,0]);
 assert.deepEqual(pixel(result,22,30),original);
 assert.deepEqual(pixel(result,30,30),generated);
 for(const [x,v] of [[31,128],[32,1]])assert.deepEqual(pixel(result,x,30),
   original.map((c,i)=>Math.round((c*(255-v)+generated[i]*v)/255)));
 const texts=pngTextEntries(bytes);
 assert.ok(texts.some(row=>row.text.includes('upstream')));
 const studio=JSON.parse(texts.at(-1).text);
 assert.equal(studio.parameters.seed,0);
 assert.equal(studio.parameters.image,undefined);
 assert.equal(studio.parameters.mask,undefined);
 assert.equal(studio.action,'infill');
 const saved=(await f.request('/api/save-result',{id,index:0})).data;
 assert.deepEqual(await readFile(saved.image.savedPath),bytes);
 await f.restart();
 assert.equal((await f.request(jobs,input)).data.result.id,id);
 assert.equal((await f.request(jobs,{...input,blendInpaint:false})).status,409);
 assert.equal(f.requests,1);
});

test('invalid masks, sources, sizes, modes and misplaced flags fail before any gateway submission',async t=>{
 const f=await studioFixture(t);
 const badSize=Buffer.from(mask);
 badSize.writeUInt32BE(0x7fffffff,16);
 const excessRaster=png(gray(255),[],width,height*2);
 excessRaster.writeUInt32BE(height,20);
 excessRaster.writeUInt32BE(crc32(excessRaster.subarray(12,29)),29);
 const duplicateHeader=Buffer.concat([mask.subarray(0,33),badSize.subarray(8,33),mask.subarray(33)]);
 const cases=[
   {mask:b64(png(gray(0)))},{mask:b64(png([255,255,255,0]))},{mask:b64(png([255,4,19,255]))},
   {source:b64(png(original,[],128,64))},{mask:b64(png(gray(255),[],64,128))},
   {mask:b64(badSize)},{mask:b64(mask.subarray(0,-12))},{mask:'not-base64'},{source:''},{width:4160},
   {mask:b64(excessRaster)},{source:b64(duplicateHeader)},
   {mode:'generate'},{mode:'img2img'},
 ];
 const misplaced=submission();
 misplaced.payload.novelai.body.parameters.blendInpaint=true;
 for(const input of [...cases.map(submission),{...submission(),blendInpaint:'yes'},misplaced]){
   const {status,data}=await f.request(jobs,input);
   assert.equal(status,400,JSON.stringify(data.error)||'unexpected job acceptance');
   assert.equal(data.error.billingUnknown,false);
 }
 assert.equal(f.requests,0);
});

test('duplicate guard compares the actual binary model request across restarts',async t=>{
 const f=await studioFixture(t,{fetchImpl:async()=>new Response(output)});
 const first=await run(f,{...submission(),preventDuplicate:true});
 assert.equal(first.status,'success',first.error?.message);
 await f.restart();
 const changed=png(gray(0),[[30,30,gray(123)],[32,30,gray(50)]]);
 const duplicate=await run(f,{...submission({mask:b64(changed)}),preventDuplicate:true});
 assert.equal(duplicate.error?.code,'duplicate_generation');
 assert.equal(duplicate.error?.outcome,'not_submitted');
 assert.equal(f.requests,1);
});

for(const provider of ['official','native']){
 test(provider+' receives the native binary-mask request and blends a ZIP response',async t=>{
   let sent,target;
   const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
     sent=JSON.parse(init.body);
     target=String(url);
     return new Response(zipSync({'image_0.png':output}),{headers:{'content-type':'application/zip'}});
   }});
   const baseURL='https://fixture.invalid/native';
   assert.equal((await f.request('/api/settings',{provider,baseURL,key:'fixture-only-key'})).status,200);
   const input=submission();
   const job=await run(f,input);
   assert.equal(job.status,'success',job.error?.message);
   assert.equal(target,(provider==='official'?OFFICIAL:baseURL)+'/ai/generate-image');
   assert.deepEqual(pixel(PNG.sync.read(Buffer.from(sent.parameters.mask,'base64')),31,30),gray(255));
   sent.parameters.mask=input.payload.novelai.body.parameters.mask;
   assert.deepEqual(sent,input.payload.novelai.body);
   const result=PNG.sync.read(await readResult(f,job.result.images[0]));
   assert.deepEqual(pixel(result,31,30),[115,140,132,255]);
   assert.deepEqual((await f.request(job.result.requestUrl)).data,input.payload);
   assert.equal(f.requests,1);
 });
}

test('WebP input from the gateway becomes a lossless local composite without changing the request format',async t=>{
 let sent;
 const f=await studioFixture(t,{fetchImpl:async(_url,init)=>{
   sent=JSON.parse(init.body);
   return new Response(webp,{headers:{'content-type':'image/webp'}});
 }});
 const job=await run(f,submission({extraJSON:'{"image_format":"webp"}'}));
 assert.equal(job.status,'success',job.error?.message);
 assert.equal(sent.novelai.body.parameters.image_format,'webp');
 const [image]=job.result.images;
 assert.match(image.name,/\.png$/);
 const result=PNG.sync.read(await readResult(f,image));
 assert.deepEqual(pixel(result,0,0),[13,111,53,128]);
 assert.deepEqual(pixel(result,30,30),gray(255));
 assert.equal(f.requests,1);
});

test('a mismatched WebP is preserved without resubmission',async t=>{
 const wrong=Buffer.from(webp);
 wrong.writeUInt32LE(0x0fffffff,21);
 const f=await studioFixture(t,{fetchImpl:async()=>new Response(wrong,{headers:{'content-type':'image/webp'}})});
 const job=await run(f,submission());
 assert.equal(job.status,'success',job.error?.message);
 assert.deepEqual(await readResult(f,job.result.images[0]),wrong);
 assert.ok(job.result.warnings.some(w=>/第 1 张.*合成.*保留/.test(w)));
 assert.equal(f.requests,1);
});

test('a broken PNG is retained unchanged with an explicit warning',async t=>{
 const broken=output.subarray(0,-12);
 const f=await studioFixture(t,{fetchImpl:async()=>new Response(broken,{headers:{'content-type':'image/png'}})});
 const job=await run(f,submission());
 assert.equal(job.status,'success',job.error?.message);
 assert.deepEqual(await readResult(f,job.result.images[0]),broken);
 assert.ok(job.result.warnings.some(w=>/第 1 张.*合成.*保留/.test(w)));
 assert.equal(f.requests,1);
});

test('legacy infill without the local option keeps the gateway request and output pixels intact',async t=>{
 let sent;
 const f=await studioFixture(t,{fetchImpl:async(_url,init)=>{
   sent=JSON.parse(init.body);
   return new Response(output,{headers:{'Content-Type':'image/png'}});
 }});
 const input=submission();
 delete input.blendInpaint;
 const job=await run(f,input);
 assert.equal(job.status,'success',job.error?.message);
 assert.deepEqual(sent,input.payload);
 const result=PNG.sync.read(await readResult(f,job.result.images[0]));
 assert.deepEqual(pixel(result,0,0),generated);
 assert.equal((await f.request(jobs,{...input,blendInpaint:true})).status,409);
 assert.equal(f.requests,1);
});

test('stream results blend separately and keep a mismatched image with a warning, without a second generation',async t=>{
 const wrong=png(generated,[],128,64);
 const f=await studioFixture(t,{fetchImpl:async()=>{
   const sse=[output,wrong].map((bytes,samp_ix)=>'data: '+JSON.stringify({event_type:'final',samp_ix,image:b64(bytes)})+'\n\n').join('');
   return new Response(sse,{headers:{'content-type':'text/event-stream'}});
 }});
 const job=await run(f,submission({stream:true,n:2}));
 assert.equal(job.status,'success',job.error?.message);
 const {images,warnings}=job.result;
 assert.equal(images.length,2);
 assert.equal(images[0].seed,0);
 assert.equal(images[1].seed,undefined);
 assert.deepEqual(pixel(PNG.sync.read(await readResult(f,images[0])),22,30),original);
 assert.equal(PNG.sync.read(await readResult(f,images[1])).width,128);
 assert.ok(warnings.some(w=>/第 2 张.*合成.*保留/.test(w)));
 assert.equal(f.requests,1);
});

test('save recovery retains the already blended bytes and actual seed',async t=>{
 let directory;
 const f=await studioFixture(t,{fetchImpl:async()=>{
   await rename(directory,directory+'.old');
   await writeFile(directory,'blocked');
   return new Response(output,{headers:{'Content-Type':'image/png'}});
 }});
 directory=path.join(f.dataDir,'history');
 await mkdir(directory,{recursive:true});
 const job=await run(f,submission());
 assert.equal(job.error?.outcome,'save_failed');
 await rename(directory,directory+'.broken');
 await rename(directory+'.old',directory);
 const recovered=await f.request('/api/recover-result',{id:job.error.recoveryId});
 assert.equal(recovered.status,200);
 const [image]=recovered.data.images;
 assert.equal(image.seed,0);
 const result=PNG.sync.read(await readFile(image.outputPath));
 assert.deepEqual(pixel(result,31,30),[115,140,132,255]);
 assert.equal((await readdir(f.outputDir)).length,1);
 assert.equal(f.requests,1);
});

test('small off-centre repair sends a native-resolution patch and restores full coordinates and recipe',async t=>{
 const w=832,h=1216,x=800,y=1194;
 const at=(x,y)=>4*(y*w+x);
 const image=Buffer.alloc(w*h*4,Buffer.from(original)),matte=Buffer.alloc(w*h*4,Buffer.from(gray(0)));
 image.set([10,11,12,255],at(x,y));matte.set(gray(255),at(x,y));matte.set(gray(128),at(x-1,y));
 const encode=data=>b64(PNG.sync.write({width:w,height:h,data}));
 const input=submission({width:w,height:h,source:encode(image),mask:encode(matte)});
 let sent,wire;
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
  wire=JSON.parse(init.body);
  sent=wire.novelai.body.parameters;
  const patch=PNG.sync.read(Buffer.from(sent.image,'base64'));
  const start=((y-(h-512))*512+x-(w-512))*4;
  const buffer=Buffer.alloc(512*512*4,Buffer.from(generated));
  buffer.set(patch.data.subarray(start,start+4),0);
  return new Response(PNG.sync.write({width:512,height:512,data:buffer}),{headers:{'x-oneapi-request-id':'fixture-crop'}});
 }});
 assert.equal((await f.request('/api/anlas',{action:'pricingPolicy',value:'opus'})).status,200);
 const job=await run(f,input);
 assert.equal(job.status,'success',job.error?.message);
 assert.deepEqual(job.result.inpaintRegion,{x:320,y:704,width:512,height:512});
 assert.deepEqual(job.inpaintRegion,job.result.inpaintRegion);
 assert.deepEqual([sent.width,sent.height],[512,512]);
 const [charge]=(await f.request('/api/anlas')).data.entries;
 assert.equal(charge.id,job.result.id);
 assert.equal(charge.hasGatewayId,true);
 assert.equal(charge.estimate,0);
 assert.equal(charge.paidFallback,quoteAnlas(wire).paidFallback);
 assert.notEqual(charge.paidFallback,quoteAnlas(input.payload).paidFallback);
 assert.equal(charge.opusPercent,opusEstimate(wire,'opus').percent);
 const cut=PNG.sync.read(Buffer.from(sent.image,'base64'));
 assert.deepEqual([...cut.data.subarray(((y-704)*512+x-320)*4,((y-704)*512+x-320)*4+4)],[10,11,12,255]);
 const bytes=await readResult(f,job.result.images[0]);
 const recipe=JSON.parse(pngTextEntries(bytes).at(-1).text);
 assert.deepEqual(recipe.studio_postprocess.inpaintRegion,job.inpaintRegion);
 assert.deepEqual([recipe.parameters.width,recipe.parameters.height],[w,h]);
 const received=PNG.sync.read(bytes);
 assert.deepEqual([received.width,received.height],[w,h]);
 image.set(generated,at(x,y));image.set(original.map((v,i)=>Math.round((v*127+generated[i]*128)/255)),at(x-1,y));
 assert.ok(received.data.equals(image));
 assert.deepEqual((await f.request(job.result.requestUrl)).data,input.payload);
 assert.equal(f.requests,1);
});

test('positioned characters, distant strokes and paid estimates retain full image context',async t=>{
 const width=768,height=1024,source=b64(png(original,[],width,height));
 const data=Buffer.alloc(width*height*4,Buffer.from(gray(0)));
 data.set(gray(255),0);
 const base={width,height,source,mask:b64(PNG.sync.write({width,height,data}))};
 const sizes=[];
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
  const p=JSON.parse(init.body).novelai.body.parameters;
  sizes.push([p.width,p.height]);
  return new Response(Buffer.from(source,'base64'));
 }});
 assert.equal((await f.request('/api/anlas',{action:'pricingPolicy',value:'opus'})).status,200);
 await run(f,submission({...base,characters:[{prompt:'traveller',negative:'',x:.5,y:.5}]}));
 data.set(gray(255),data.length-4);
 await run(f,submission({...base,mask:b64(PNG.sync.write({width,height,data}))}));
 await f.request('/api/anlas',{action:'pricingPolicy',value:'paid'});
 await run(f,submission(base));
 assert.deepEqual(sizes,Array(3).fill([width,height]));
});

test('plain upstream 504 is distinct from decoding and never triggers a second submission',async t=>{
 let wire;
 const f=await studioFixture(t,{fetchImpl:async(url,init)=>{
   wire=JSON.parse(init.body);
   return new Response('Gateway Timeout',{status:504,headers:{'Retry-After':'40','x-oneapi-request-id':'fixture-timeout'}});
 }});
 const width=768,height=1024,source=b64(png(original,[],width,height));
 const mask=b64(png(gray(0),[[0,0,gray(255)]],width,height));
 const input={...submission({width,height,source,mask}),reconnectBeforeSend:true,retryBeforeSend:true};
 assert.equal((await f.request('/api/anlas',{action:'pricingPolicy',value:'opus'})).status,200);
 const job=await run(f,input);
 assert.equal(job.status,'error');
 assert.equal(job.error.upstreamStatus,504);
 assert.equal(job.error.code,'gateway_timeout');
 assert.equal(job.error.failureStage,'gateway_response');
 assert.equal(job.error.billingUnknown,true);
 assert.equal(job.error.diagnostics.timedOut,false);
 assert.match(job.error.message,/HTTP 504.*未自动重发/);
 assert.deepEqual(job.inpaintRegion,{x:0,y:0,width:512,height:512});
 const [charge]=(await f.request('/api/anlas')).data.entries;
 assert.equal(charge.hasGatewayId,true);
 assert.equal(charge.billingUnknown,true);
 assert.equal(charge.actual,null);
 assert.equal(charge.paidFallback,quoteAnlas(wire).paidFallback);
 assert.notEqual(charge.paidFallback,quoteAnlas(input.payload).paidFallback);
 const status=(await f.request('/api/status')).data.gatewayAvailability;
 assert.ok(status.blocked && status.retryAfterSeconds>5);
 assert.equal((await f.request(jobs,input)).data.id,job.id);
 assert.equal((await f.request(jobs,submission())).status,429);
 assert.equal(f.requests,1);
});

test('a 504 during a connection check is a non-billable read without generation cooldown',async t=>{
 const f=await studioFixture(t,{fetchImpl:async()=>new Response('Gateway Timeout',{status:504})});
 const {status,data}=await f.request('/api/connection/check',{});
 assert.equal(status,504);
 assert.equal(data.error.code,'gateway_timeout');
 assert.equal(data.error.diagnostics.phase,'gateway_response');
 assert.equal(data.error.billingUnknown,false);
 assert.match(data.error.message,/未提交生图/);
 assert.equal((await f.request('/api/status')).data.gatewayAvailability.blocked,false);
 assert.equal((await f.request('/api/anlas')).data.entries.length,0);
 assert.equal(f.requests,0);
});

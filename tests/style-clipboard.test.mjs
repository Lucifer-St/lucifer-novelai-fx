import test from 'node:test';
import assert from 'node:assert/strict';
import {clipboardRecipe,fetchStyleImage,imageFingerprint,readStyleClipboard,rememberStyleImage,styleImageLink} from '../src/lib/style-clipboard.mjs';
import {readImageMetadata} from '../src/lib/metadata.mjs';

test('automatic clipboard reads only accept a single HTTPS image link',()=>{
 const auto=value=>styleImageLink(value,{automatic:true});
 assert.equal(auto('  https://EXAMPLE.org:443/IMAGE.JPEG?sig=ab%2Fcd#part  '),'https://example.org/IMAGE.JPEG?sig=ab%2Fcd');
 for(const value of [
  'https://example.org/user','http://example.org/x.png','https://example.org/?foo=x.png',
  'https://user:pass@example.org/x.jpg','https://example.org:8080/x.jpg','https://localhost/x.jpg',
  'https://127.1/x.png','https://[::1]/x.png','https://router.local/x.png',
  'https://example.org/a.jpg\nhttps://example.org/b.jpg','see https://example.org/a.jpg',
  'https://example.org/x.svg','file:///tmp/x.png','data:image/png;base64,123',
 ])assert.equal(auto(value),'',value);
 assert.equal(styleImageLink('https://example.org/raw?id=1'),'https://example.org/raw?id=1');
});

test('clipboard prioritizes image bytes over text and never extracts links from HTML',async()=>{
 const file=new Blob(['PNG content'],{type:'image/png'});
 const clip=await readStyleClipboard({read:async()=>[
  {types:['text/plain'],getType(){assert.fail('text was not needed');}},
  {types:['image/png'],getType:async()=>file},
 ]});
 assert.equal(clip.key,await imageFingerprint(file));
 assert.equal(await clip.file.text(),'PNG content');
 assert.equal(await readStyleClipboard({read:async()=>[{types:['text/html'],getType(){assert.fail();}}]}),null);
 assert.equal(await readStyleClipboard({readText:async()=>'ordinary note'}),null);
 const url='https://example.org/image.webp?v=1';
 assert.deepEqual(await readStyleClipboard({readText:async()=>url}),{url,key:url});
 await assert.rejects(readStyleClipboard({read:async()=>{throw new DOMException('Denied','NotAllowedError');}}),{name:'NotAllowedError'});
});

test('only the local proxy receives the manual request and its cancellation signal',async t=>{
 const url='https://example.org/file?id=1';
 const {signal}=new AbortController();
 const request=t.mock.method(globalThis,'fetch',async()=>new Response('bytes',{headers:{'Content-Type':'image/webp'}}));
 await assert.rejects(fetchStyleImage('https://localhost/image.png',signal),/HTTPS/);
 assert.equal(request.mock.callCount(),0);
 const file=await fetchStyleImage(url,signal);
 assert.equal(file.type,'image/webp');
 assert.equal(await file.text(),'bytes');
 const [path,options]=request.mock.calls[0].arguments;
 assert.equal(path,'/api/style-image');
 assert.equal(options.method,'POST');
 assert.equal(options.headers['X-FX-Action'],'style-image');
 assert.deepEqual(JSON.parse(options.body),{url});
 assert.equal(options.signal,signal);
 request.mock.mockImplementation(async()=>Response.json({error:{message:'图片太大'}},{status:413}));
 await assert.rejects(fetchStyleImage(url,signal),/图片太大/);
 request.mock.mockImplementation(async()=>new Response('<html/>',{headers:{'Content-Type':'text/html'}}));
 await assert.rejects(fetchStyleImage(url,signal),/PNG/);
});

test('history deduplicates by image data and bounds retained file bytes and count',async()=>{
 const a=new File(['111'],'1.png'),b=new File(['111'],'2.png'),c=new File(['112'],'1.png');
 assert.equal(await imageFingerprint(a),await imageFingerprint(b));
 assert.notEqual(await imageFingerprint(a),await imageFingerprint(c));
 const row=(id,mib=1)=>({id,file:{size:mib*1024*1024}});
 const list=[1,2,3,4,5,6].reduce((items,id)=>rememberStyleImage(items,row(id)),[]);
 assert.deepEqual(list.map(i=>i.id),[6,5,4,3,2]);
 assert.deepEqual(rememberStyleImage(list,row(4)).map(i=>i.id),[4,6,5,3,2]);
 assert.deepEqual(rememberStyleImage(list,row(7,63)).map(i=>i.id),[7,6]);
});

test('recipe preserves explicit zero values and keeps negative tags separate from positive characters',async()=>{
 const chunk=(name,value)=>{
  const data=Buffer.from(value);
  const length=Buffer.alloc(4);length.writeUInt32BE(data.length);
  return Buffer.concat([length,Buffer.from(name),data,Buffer.alloc(4)]);
 };
 const parameters={
  prompt:'1.2::artist:demo::, sky',uc:'artist:excluded',seed:0,steps:25,scale:0,sampler:'k_euler',
  v4_prompt:{caption:{base_caption:'artist:demo',char_captions:[{char_caption:'portrait, artist:second'}]}},
 };
 const file=new File([
  Uint8Array.of(137,80,78,71,13,10,26,10),
  chunk('IHDR',Uint8Array.of(0,0,0,1,0,0,0,1,8,6,0,0,0)),
  chunk('tEXt','Comment\0'+JSON.stringify(parameters)),chunk('IEND',''),
 ],'recipe.png',{type:'image/png'});
 const recipe=clipboardRecipe(await readImageMetadata(file));
 assert.equal(recipe.positive,'artist:demo');
 assert.deepEqual(recipe.characters,['portrait, artist:second']);
 assert.equal(recipe.negative,'artist:excluded');
 assert.deepEqual(Object.fromEntries(recipe.settings),{'步数':25,'种子':0,'引导':0,'采样':'k_euler'});
 assert.deepEqual(clipboardRecipe({prompt:{},characters:[null]}),{positive:'',negative:'',characters:[],settings:[]});
});

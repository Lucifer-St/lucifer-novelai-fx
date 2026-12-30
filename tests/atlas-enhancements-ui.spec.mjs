import {atlasDocument} from '../src/lib/atlas-embed.mjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';
import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';
import {test,expect} from '@playwright/test';
import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {defaults} from '../src/lib/request.mjs';

const PNG_1X1=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=','base64');

async function setup(page){
 const errors=[];
 await page.addInitScript(({state,version})=>{
  if(window!==window.top)return;
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
  localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
 }, {state:{...defaults(),prompt:'keep my prompt'},version:RELEASE_NOTES.version});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('Failed to load resource'))errors.push(m.text());});
 await page.route('**/api/**',route=>{
  const url=new URL(route.request().url());
  const p=url.pathname;
  const json=body=>route.fulfill({json:body});
  if(p==='/api/settings')return json({tutorialComplete:true,beginner:false});
  if(p==='/api/status')return json({keyConfigured:true,remoteTagsEnabled:false});
  if(p==='/api/models')return json({data:[{id:'nai-diffusion-5-full'}]});
  if(p==='/api/history'||p==='/api/library')return json({entries:[]});
  if(p==='/api/anlas')return json({pricingPolicy:'opus',calibrations:[]});
  if(p==='/api/comparisons')return json({entries:[],active:null});
  if(p==='/api/library/categories')return json({categories:['画风','其他']});
  if(p==='/api/atlas/image'){
   return route.fulfill({status:200,contentType:'image/png',body:PNG_1X1});
  }
  if(p==='/api/atlas/favorites'){
   const quick=url.searchParams.get('quick')==='1';
   return json({
    release:'r-fixture',
    warnings:[],
    folders:[{id:'f-style',name:'画风',order:1}],
    items:[{
     key:'artist_nai5_personal:101',
     codexId:'artist_nai5_personal',
     codexTitle:'NovelAI v5画师词典',
     entryId:'101',
     title:'Fixture Artist',
     tags:'artist:fixture_artist, anime coloring',
     negative:quick?'':'lowres, blurry',
     characterPrompts:[],
     note:'清晰线稿',
     rating:'safe',
     path:['高光二次元'],
     addedAt:'2026-12-05T00:00:00Z',
     userNote:'',
     w:832,h:1216,
     images:[{thumb:'https://assets.quicktagcloud.com/images/artist_nai5_personal/101.png',original:'https://assets.quicktagcloud.com/originals/artist_nai5_personal/101.png'}],
     partial:quick,
     folders:['f-style'],
    }],
   });
  }
  if(p==='/api/atlas/frame'){
   return route.fulfill({
    status:200,
    contentType:'text/html; charset=utf-8',
    body:`<!doctype html><html><body>Atlas fixture<button id="picture">打开例图</button><script>
      document.querySelector('#picture').onclick=()=>parent.postMessage({type:'lucifer-atlas-image-state',open:true},'*');
      parent.postMessage({type:'lucifer-atlas-ready'},'*');
      addEventListener('message',e=>{
        if(e.data?.type==='lucifer-atlas-entry-request'){
          parent.postMessage({
            type:'lucifer-atlas-entry-result',
            id:e.data.id,
            title:'Fixture Entry',
            positive:'artist:fixture_entry',
            negative:'lowres',
            thumb:'https://assets.quicktagcloud.com/images/artist_nai5_personal/101.png',
            original:'https://assets.quicktagcloud.com/originals/artist_nai5_personal/101.png'
          },'*');
        }
      });
    </script></body></html>`,
   });
  }
  return route.fulfill({status:200,json:{}});
 });
 await page.goto('/',{waitUntil:'domcontentloaded'});
 await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();
 return {errors};
}

test('independent favorites panel displays cards, closes detail only on Escape, and sends image to precise reference',async({page})=>{
 const {errors}=await setup(page);
 await openWorkbenchTool(page,'素材收藏');
 await expect(page.locator('.lfav-card')).toHaveCount(1);
 await page.locator('.lfav-card').first().click();
 const detail=page.locator('.lfav-detail');
 await expect(detail).toBeVisible();
 await expect(detail.getByText('lowres, blurry')).toBeVisible();

 await detail.getByRole('button',{name:'设为参考图',exact:true}).click();
 await expect(page.locator('.lfav-toast')).toContainText('已设为精准参考');

 await page.keyboard.press('Escape');
 await expect(detail).toHaveCount(0);
 await expect(page.locator('.lfav')).toBeVisible();

 await page.getByLabel('关闭功能面板').click();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('keep my prompt');
 await expect(page.getByText('参考图 1',{exact:true})).toBeVisible();
 expect(errors).toEqual([]);
});

test('atlas toolbar sends current entry image to precise reference without closing atlas',async({page})=>{
 const {errors}=await setup(page);
 await openWorkbenchTool(page,'法典图鉴');
 const dialog=page.getByRole('dialog',{name:'法典图鉴',exact:true});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'设为参考图',exact:true})).toHaveCount(0);
 await dialog.frameLocator('iframe').getByRole('button',{name:'打开例图'}).click();
 await expect(dialog.getByRole('button',{name:'设为参考图',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'设为参考图',exact:true}).click();
 await expect(dialog.locator('.atlas-note')).toContainText('已设为精准参考：Fixture Entry');
 await expect(dialog).toBeVisible();

 await dialog.getByLabel('关闭功能面板').click();
 await expect(page.getByText('参考图 1',{exact:true})).toBeVisible();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('keep my prompt');
 expect(errors).toEqual([]);
});

test('bundled atlas follows the active lightbox and imports only the selected original',async({page})=>{
 const {errors}=await setup(page);
 const requests=[],writes=[];
 const base='https://assets.quicktagcloud.com/originals/example/';
 const html=atlasDocument(`<html><head></head><body>
  <button id="show">Open</button><div id="lightbox" hidden>
   <h2 id="lightboxTitle">Example</h2><pre id="lightboxTags">artist:one</pre>
   <div id="lightboxCharacterPrompts"><section class="character-prompt">
    <div class="section-head"><span class="section-label">char1</span></div><pre>artist:two</pre>
    <div class="character-prompt-negative"><pre>unwanted</pre></div>
   </section></div>
   <pre id="lightboxNegative">blurry</pre>
   <img id="lightboxImg" src="data:image/png;base64,${PNG_1X1.toString('base64')}">
   <button id="viewOriginal">Original</button><button id="next">Next</button>
   <button id="unavailable">No original</button><button id="closeBox">Close</button>
  </div>
  <script type="module">
   let selected='first';
   const byId=id=>document.getElementById(id);
   byId('show').onclick=()=>byId('lightbox').hidden=false;
   byId('closeBox').onclick=()=>byId('lightbox').hidden=true;
   byId('viewOriginal').onclick=()=>window.open('${base}'+selected+'.png?v=123','_blank');
   byId('unavailable').onclick=()=>byId('viewOriginal').disabled=true;
   byId('next').onclick=()=>{selected='second';byId('viewOriginal').disabled=false};
  </script></body></html>`);
 await page.route('**/api/atlas/frame?**',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:html}));
 await page.route('**/api/atlas/original?**',route=>{
  requests.push(new URL(route.request().url()).searchParams.get('url'));
  const png=withStudioMetadata(PNG_1X1,{model:'nai-diffusion-5-full',input:'selected original',parameters:{width:832,height:1216,seed:123}});
  return route.fulfill({contentType:'image/png',body:png});
 });
 page.on('request',req=>{if(req.method()==='POST'&&/\/api\/(generation-jobs|generate|comparisons|batch)/.test(req.url()))writes.push(req.url());});
 await openWorkbenchTool(page,'法典图鉴');
 const dialog=page.getByRole('dialog',{name:'法典图鉴',exact:true});
 const frame=dialog.frameLocator('iframe');
 const button=dialog.getByRole('button',{name:'导入当前原图'});
 await expect(button).toHaveCount(0);
 await frame.locator('#show').click();
 await expect(button).toBeEnabled();
 const entry=await dialog.locator('iframe').evaluate(el=>new Promise(resolve=>{
  const id=crypto.randomUUID();
  function receive(e){if(e.source!==el.contentWindow||e.data?.id!==id)return;window.removeEventListener('message',receive);resolve(e.data);}
  window.addEventListener('message',receive);
  el.contentWindow.postMessage({type:'lucifer-atlas-entry-request',id,imageOnly:true,includeOriginal:true},'*');
 }));
 expect(entry).toMatchObject({positive:'artist:one\n\nchar1:\nartist:two',negative:'blurry',original:base+'first.png?v=123'});
 await frame.locator('#closeBox').click();
 await expect(button).toHaveCount(0);
 await frame.locator('#show').click();
 await frame.locator('#unavailable').click();
 await button.click();
 await expect(dialog.getByRole('alert')).toContainText('未提供原图');
 expect(requests).toEqual([]);
 await frame.locator('#next').click();
 await button.click();
 await expect(page.locator('.image-import-dialog .inspect-summary')).toContainText('selected original');
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('keep my prompt');
 expect(requests).toEqual([base+'second.png?v=123']);
 await page.getByRole('button',{name:'导入所选参数'}).click();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('selected original');
 expect(writes).toEqual([]);
 expect(errors).toEqual([]);
});

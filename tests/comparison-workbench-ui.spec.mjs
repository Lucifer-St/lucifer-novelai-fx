import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {defaults} from '../src/lib/request.mjs';
import {comparisonDefaults,planComparison} from '../src/lib/comparison.mjs';

const role={id:'local-role',name:'local name',prompt:'traveler',negative:'',x:0.5,y:0.5};
const base={...defaults(),prompt:'garden',characters:[role],seed:42};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64');

function complete(id,state,config){
 const plan=planComparison(state,config);
 return {...plan,id,status:'complete',createdAt:'2026-11-05T01:00:00Z',jobs:plan.jobs.map((job,i)=>({
  ...job,status:'success',result:{id:id+i,status:'success',createdAt:'2026-11-05T01:00:00Z',images:[{url:'/api/results/'+id+i+'.png'}]},
 }))};
}

async function setup(page,{records=[],state=base,config={},policy='opus'}={}){
 const writes=[],errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(({state,config})=>{
  if(window!==window.top)return;
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
  if(!localStorage.getItem('novelai-studio-v1')){
   localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
   localStorage.setItem('lucifer-comparisons-v1',JSON.stringify({version:1,locked:true,...config}));
  }
 },{state,config});
 await page.route('**/api/**',async route=>{
  const request=route.request(),path=new URL(request.url()).pathname;
  if(request.method()==='POST')writes.push({path,body:request.postDataJSON()});
  const send=json=>route.fulfill({json});
  if(path==='/api/status')return send({keyConfigured:true});
  if(path==='/api/models')return send({data:[{id:state.model}]});
  if(path==='/api/anlas')return send({pricingPolicy:policy,calibrations:[]});
  if(path==='/api/comparisons'){
   if(request.method()==='GET')return send({entries:records,active:null});
   const body=request.postDataJSON(),entry=complete('new-group',body.state,body.config);
   records.unshift(entry);
   return send(entry);
  }
  if(path.startsWith('/api/comparisons/'))return send(records.find(r=>r.id===path.split('/')[3]));
  if(path.endsWith('.png'))return route.fulfill({contentType:'image/png',body:png});
  return send({entries:[],active:null,available:false});
 });
 await page.goto('/');
 await expect(page.getByLabel('正面提示词',{exact:true})).toBeVisible();
 return {writes,errors};
}

test('duplicate ABC requires an explicit choice even via Ctrl+Enter, with local-only role edits',async({page})=>{
 const {writes,errors}=await setup(page,{config:{overrides:{B:{characters:[{...role,name:'note only'}]},C:{}}}});
 await page.getByLabel('开启 A/B/C 对照').check();
 const lock=page.getByLabel('全轮锁定 seed');
 await expect(lock).not.toBeChecked();
 await page.getByLabel('对照轮数').fill('2');
 await expect(page.locator('.variant-tabs button').nth(1)).toContainText('0 处差异');
 await expect(page.locator('.comparison-counts')).toContainText('提交 6 次，2 种不同组合');
 await page.keyboard.press('Control+Enter');
 const dialog=page.getByRole('dialog',{name:'对照中有重复请求'});
 await expect(dialog).toContainText('提交 6 次，2 种不同组合');
 await dialog.getByRole('button',{name:'保留重复并提交 6 次'}).focus();
 await page.keyboard.press('Control+Enter');
 await expect(dialog).toBeVisible();
 await dialog.getByRole('button',{name:'返回修改'}).click();
 await expect(dialog).toHaveCount(0);
 expect(writes).toEqual([]);
 await lock.check();
 await page.locator('.generate').click();
 await expect(dialog).toContainText('提交 6 次，1 种不同组合');
 await dialog.getByRole('button',{name:'保留重复并提交 6 次'}).click();
 await expect(page.locator('.comparison-board')).toContainText('6/6 完成');
 expect(writes).toHaveLength(1);
 expect(writes[0]).toMatchObject({path:'/api/comparisons',body:{workbench:true,keepDuplicates:true,config:{locked:true}}});
 expect(errors).toEqual([]);
});

test('reopen completed comparisons after refresh without arming, generating or stopping, with undo on explicit adoption',async({page})=>{
 const config={...comparisonDefaults(),enabled:true,mode:'AB',rounds:2,overrides:{B:{prompt:'winter lake'},C:{}}};
 const records=['group-1','group-2'].map(id=>complete(id,base,config));
 const {writes,errors}=await setup(page,{records});
 await page.reload();
 await page.getByRole('button',{name:'查看对照记录'}).click();
 await expect(page.getByLabel('开启 A/B/C 对照')).not.toBeChecked();
 await page.getByLabel('对照记录',{exact:true}).selectOption('group-2');
 await page.getByLabel('结果轮次').selectOption('2');
 await expect(page.getByAltText('方案 B 第 2 轮')).toHaveAttribute('src','/api/results/group-23.png');
 const input=page.getByLabel('正面提示词',{exact:true});
 await expect(input).toHaveValue('garden');
 await page.getByRole('button',{name:'采用 B'}).click();
 await expect(input).toHaveValue('winter lake');
 await page.getByRole('button',{name:'撤销应用'}).click();
 await expect(input).toHaveValue('garden');
 await page.reload();
 await expect(page.locator('.comparison-board')).toHaveCount(0);
 expect(writes).toEqual([]);
 expect(errors).toEqual([]);
});

test('zero-only mode rejects the V4.5 fifth Vibe before confirmation or submission',async({page})=>{
 const model='nai-diffusion-4-5-full';
 const vibes=Array.from({length:5},(_,i)=>({id:'vibe-'+i,encoding:'YWFh',encodedModel:model,encodedInformation:1,information:1}));
 const {writes,errors}=await setup(page,{state:{...defaults(model),prompt:'garden',referenceMode:'vibe',vibes}});
 await page.getByLabel('开启 A/B/C 对照').check();
 await page.getByLabel('0 Anlas 模式（Opus）').check();
 await page.locator('.generate').click();
 await expect(page.getByRole('alert')).toContainText('Vibe 附加费');
 await expect(page.getByRole('dialog')).toHaveCount(0);
 expect(writes).toEqual([]);
 expect(errors).toEqual([]);
});

test.beforeEach(async({page})=>{
 await page.addInitScript(version=>{
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
 },RELEASE_NOTES.version);
});

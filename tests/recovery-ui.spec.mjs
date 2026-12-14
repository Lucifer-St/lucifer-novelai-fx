import {RELEASE_CONFIG} from '../shared/release-config.mjs';
test.beforeEach(async({context})=>{
 await context.addInitScript(version=>{
  if(window.top!==window||location.protocol!=='http:')return;
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
 },RELEASE_CONFIG.version);
});
import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';
import {test,expect} from '@playwright/test';
import {defaults} from '../src/lib/request.mjs';
import {mkdir} from 'node:fs/promises';
const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=';
const old={id:'old',createdAt:'2026-09-21T00:00:00Z',prompt:'previous garden',images:[{url:PNG}]};
async function setup(page,{models,active=false,availability=null,state={...defaults(),prompt:'lake',seed:42}}={}){
 const calls=[],errors=[];let job=active?{id:'11111111-1111-4111-a111-111111111111',status:'running',phase:'waiting_result',createdAt:new Date(Date.now()-120000).toISOString(),width:832,height:1216,requestId:'upstream-old',receivedBytes:0,timeoutMs:600000}:null;
 page.on('pageerror',e=>errors.push(e.message));await page.addInitScript(s=>{localStorage.setItem('lucifer-tag-suggestions-v1','off');if(!localStorage.getItem('novelai-studio-v1'))localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state:s}));},state);
 await page.route('**/api/**',async r=>{const p=new URL(r.request().url()).pathname,method=r.request().method(),body=r.request().postDataJSON()||{};calls.push({p,method,body});const send=x=>r.fulfill({json:x});
  if(p==='/api/status')return send({keyConfigured:true,generationJobs:true,gatewayAvailability:availability,generationBusy:!!job&&['queued','running'].includes(job.status),activeGeneration:job&&['queued','running'].includes(job.status)?{id:job.id,status:job.status}:null});
  if(p==='/api/models')return models?models(r):send({data:[{id:'nai-diffusion-5-full'}]});
  if(p==='/api/history')return send({entries:job?.status==='success'?[job.result,old]:[old]});
  if(p==='/api/anlas')return send({pricingPolicy:'opus',calibrations:[]});if(p==='/api/library')return send({entries:[]});
  if(p==='/api/generation-jobs'&&method==='POST'){job={id:body.clientRequestId,status:'running',phase:'waiting_result',createdAt:new Date().toISOString(),width:832,height:1216,timeoutMs:600000,receivedBytes:1,requestId:'mock-receipt'};return send(job);}
  if(p.startsWith('/api/generation-jobs/')){if(p.endsWith('/stop')){job.status='error';job.error={code:'request_cancelled',message:'已停止本地接收；上游状态未知。',billingUnknown:true};}return send(job);}
  return r.fulfill({status:418,json:{error:{message:'Unexpected '+p}}});
 });await page.goto('/');await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();return {calls,errors,setAvailability(value){availability=value;},get job(){return job;},fail(error){job.status='error';job.error=error;if(error.code==='gateway_connect_timeout'){job.phase='connecting';job.receivedBytes=0;delete job.requestId;}},finish(){job.status='success';job.result={...old,id:'new',prompt:'new lake',createdAt:new Date().toISOString()};}};
}
for(const width of [1440,390])test(`V5 hidden sampling override is recovered before preview and mock generation at ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:900});
 const state={...defaults(),prompt:'keep my scene',negative:'keep my negative',seed:42,overrides:{skip_cfg_above_sigma:19,steps:18,cfg_rescale:.3}};
 const ctx=await setup(page,{state});
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue(state.prompt);
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('novelai-studio-v1')).state);
 await expect.poll(async()=>(await saved()).quarantinedParameters.skip_cfg_above_sigma?.value).toBe(19);
 expect((await saved()).overrides.skip_cfg_above_sigma).toBeUndefined();
 expect((await saved()).negative).toBe(state.negative);expect((await saved()).seed).toBe(42);
 const backup=await page.evaluate(()=>JSON.parse(localStorage.getItem('novelai-studio-before-model-parameter-recovery-v1')).state);
 expect(backup.overrides.skip_cfg_above_sigma).toBe(19);
 expect(ctx.calls.filter(c=>c.method==='POST')).toHaveLength(0);
 await openWorkbenchTool(page,'图像工具 / API');
 await page.getByRole('button',{name:'生成高级设置',exact:true}).click();
 await page.locator('.quarantined-parameters summary').click();
 await expect(page.locator('.quarantined-parameters')).toContainText('skip_cfg_above_sigma');
 await expect(page.locator('.quarantined-parameters')).toContainText('V5 Full');
 await expect(page.locator('.quarantined-parameters')).toContainText('19');
 await page.locator('.quarantined-parameters').scrollIntoViewIfNeeded();
 await page.screenshot({path:test.info().outputPath(`model-recovery-${width}.png`)});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await page.getByRole('button',{name:'创作',exact:true}).click();
 await page.locator('.generate').click();
 await expect.poll(()=>ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST').length).toBe(1);
 const wire=ctx.calls.find(c=>c.p==='/api/generation-jobs'&&c.method==='POST').body.payload.novelai.body;
 expect(wire.parameters.skip_cfg_above_sigma).toBeUndefined();expect(wire.parameters.steps).toBe(18);expect(wire.parameters.seed).toBe(42);expect(wire.input).toContain(state.prompt);
 ctx.finish();await expect(page.locator('.generate')).toBeEnabled();
 await page.reload();await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue(state.prompt);
 expect((await saved()).quarantinedParameters.skip_cfg_above_sigma.value).toBe(19);
 expect(ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST')).toHaveLength(1);
 expect(ctx.errors).toEqual([]);
});

test('switching models recovers an old inactive V5 draft while preserving V4.5 sampling',async({page})=>{
 const state={...defaults('nai-diffusion-4-5-full'),prompt:'lake',seed:42,overrides:{skip_cfg_above_sigma:19},modelDrafts:{'nai-diffusion-5-full':{overrides:{skip_cfg_above_sigma:19},extraJSON:'{}'}}};
 const ctx=await setup(page,{state});
 await page.getByLabel('图像模型',{exact:true}).selectOption('nai-diffusion-5-full');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('novelai-studio-v1')).state.quarantinedParameters.skip_cfg_above_sigma?.value)).toBe(19);
 await page.getByLabel('图像模型',{exact:true}).selectOption('nai-diffusion-4-5-full');
 await page.locator('.generate').click();
 await expect.poll(()=>ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST').length).toBe(1);
 expect(ctx.calls.find(c=>c.p==='/api/generation-jobs'&&c.method==='POST').body.payload.novelai.body.parameters.skip_cfg_above_sigma).toBe(19);
 expect(ctx.errors).toEqual([]);
});

test('stalled model discovery never hides loaded history/local readiness or locks fixed V5 generation',async({page})=>{
 let release;const gate=new Promise(r=>release=r);const ctx=await setup(page,{models:async r=>{await gate;try{await r.fulfill({json:{data:[{id:'nai-diffusion-5-full'}]}});}catch{}}});
 try{await expect(page.locator('.history-item')).toHaveCount(1);await expect(page.getByText('本地工作台 · V5 Full',{exact:true})).toBeVisible();await expect(page.locator('.generate')).toBeEnabled();await expect(page.getByText('检查网关中',{exact:true})).toBeVisible();expect(ctx.calls.some(c=>c.method==='POST')).toBe(false);}finally{release();}expect(ctx.errors).toEqual([]);
});
test('connection failure has an explicit read-only retry, without clearing history or auto-generating',async({page})=>{
 let count=0;const ctx=await setup(page,{models:r=>++count===1?r.fulfill({status:504,json:{error:{message:'模型检查超时'}}}):r.fulfill({json:{data:[{id:'nai-diffusion-5-full'}]}})});
 await expect(page.getByText('网关待确认',{exact:true})).toBeVisible();await expect(page.locator('.generate')).toBeEnabled();await page.getByLabel('重新检查连接',{exact:true}).click();await expect(page.getByText('API 已配置',{exact:true})).toBeVisible();await expect(page.locator('.history-item')).toHaveCount(1);expect(ctx.calls.filter(c=>c.method==='POST')).toHaveLength(0);expect(ctx.errors).toEqual([]);
});
test('refresh reconnects the same background job and completed results never steal an older image selection',async({page})=>{
 const ctx=await setup(page);await page.locator('.generate').click();await expect(page.getByLabel('生成请求状态',{exact:true})).toContainText('mock-receipt');const id=ctx.job.id;await page.reload();await expect(page.getByLabel('生成请求状态',{exact:true})).toContainText('mock-receipt');expect(ctx.job.id).toBe(id);expect(ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST')).toHaveLength(1);
 await page.getByRole('tab',{name:'历史',exact:true}).click();await page.locator('.history-item[title="previous garden"]').click();await expect(page.getByAltText('生成结果 1')).toBeVisible();ctx.finish();await expect(page.locator('.generate')).toBeEnabled();await expect(page.locator('.history-item.selected')).toHaveAttribute('title','previous garden');await expect(page.locator('.history-item')).toHaveCount(2);expect(ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST')).toHaveLength(1);expect(ctx.errors).toEqual([]);
});
test('an active server job is recovered without submitting again and explicit stop remains available',async({page})=>{
 const ctx=await setup(page,{active:true});await expect(page.getByLabel('生成请求状态',{exact:true})).toContainText('upstream-old');await expect(page.locator('.generate')).toBeDisabled();await expect(page.locator('.generate')).toContainText(/1[12]\d+s/);await mkdir('.local/recovery-qa',{recursive:true});await page.screenshot({path:'.local/recovery-qa/recovered-job.png'});await page.getByRole('button',{name:'停止接收（上游状态可能未知）',exact:true}).click();await expect(page.getByLabel('生成未完成',{exact:true})).toBeVisible();await expect(page.locator('.generate')).toBeEnabled();expect(ctx.calls.filter(c=>c.method==='POST')).toHaveLength(1);expect(ctx.calls.some(c=>c.p==='/api/generation-jobs')).toBe(false);expect(ctx.errors).toEqual([]);
});


test('connection failure clears stale green status and ended jobs do not promise ongoing waiting',async({page})=>{
 const ctx=await setup(page);await expect(page.getByText('API 已配置',{exact:true})).toBeVisible();await page.locator('.generate').click();await expect(page.getByLabel('生成请求状态',{exact:true})).toContainText('mock-receipt');
 ctx.fail({code:'gateway_connect_timeout',message:'未能在 30 秒内与网关建立连接；本次生图请求未发出，没有自动重试。',billingUnknown:false});
 await expect(page.getByText('网关待确认',{exact:true})).toBeVisible();await expect(page.getByLabel('生成请求状态',{exact:true})).toContainText('本次任务已结束');await expect(page.locator('.generate')).toBeEnabled();
 await page.screenshot({path:test.info().outputPath('connection-failure-desktop.png')});await page.setViewportSize({width:390,height:844});await expect(page.getByText('网关待确认',{exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);await page.locator('.mobile-tabs').getByRole('button',{name:'画布',exact:true}).click();await page.getByLabel('生成请求状态',{exact:true}).scrollIntoViewIfNeeded();await page.screenshot({path:test.info().outputPath('connection-failure-mobile.png')});
 await page.getByLabel('重新检查连接',{exact:true}).click();await expect(page.getByText('API 已配置',{exact:true})).toBeVisible();expect(ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST')).toHaveLength(1);expect(ctx.errors).toEqual([]);
});


test('a later explicit successful generation clears the transient connection warning without extra probes',async({page})=>{
 const ctx=await setup(page);await page.locator('.generate').click();await expect(page.getByLabel('生成请求状态',{exact:true})).toContainText('mock-receipt');ctx.fail({code:'gateway_connect_timeout',message:'请求未发出',billingUnknown:false});await expect(page.getByText('网关待确认',{exact:true})).toBeVisible();
 await page.locator('.generate').click();await expect.poll(()=>ctx.calls.filter(c=>c.p==='/api/generation-jobs').length).toBe(2);ctx.finish();await expect(page.getByText('API 已配置',{exact:true})).toBeVisible();expect(ctx.calls.filter(c=>c.p==='/api/models')).toHaveLength(1);expect(ctx.errors).toEqual([]);
});

test('remote busy cooldown survives refresh and model checks without generating or claiming recovery',async({page})=>{
 const ctx=await setup(page,{availability:{reason:'busy',state:'cooldown',blocked:true,retryAfterSeconds:30,message:'网关报告已有请求在处理；30 秒后可手动再试，不会自动提交。'}});
 await expect(page.getByText('网关忙',{exact:true})).toBeVisible();await expect(page.locator('.generate')).toBeDisabled();await expect(page.locator('.generate')).toContainText('等待 30 秒');
 await page.getByLabel('重新检查连接',{exact:true}).click();await expect(page.getByText('网关忙',{exact:true})).toBeVisible();await expect(page.locator('.generate')).toBeDisabled();await page.reload();await expect(page.locator('.generate')).toBeDisabled();
 await mkdir('.local/gateway-wait',{recursive:true});await page.screenshot({path:'.local/gateway-wait/cooldown-desktop.png'});
 ctx.setAvailability({reason:'busy',state:'unconfirmed',blocked:false,retryAfterSeconds:0,message:'等待间隔已结束，但网关是否空闲仍未确认。可手动尝试一次；不会自动提交。'});await expect(page.locator('.generate')).toBeEnabled();await expect(page.getByText('网关待确认',{exact:true})).toBeVisible();expect(ctx.calls.filter(c=>c.method==='POST')).toHaveLength(0);
 await page.setViewportSize({width:390,height:844});await page.screenshot({path:'.local/gateway-wait/unconfirmed-mobile.png'});expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await page.setViewportSize({width:1440,height:1000});await page.locator('.generate').click();await expect(page.getByLabel('生成请求状态',{exact:true})).toBeVisible();ctx.setAvailability({state:'ready',blocked:false,retryAfterSeconds:0});ctx.finish();await expect(page.getByText('API 已配置',{exact:true})).toBeVisible();expect(ctx.calls.filter(c=>c.p==='/api/generation-jobs'&&c.method==='POST')).toHaveLength(1);expect(ctx.errors).toEqual([]);
});

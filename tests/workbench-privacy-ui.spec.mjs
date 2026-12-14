import {RELEASE_CONFIG} from '../shared/release-config.mjs';
test.beforeEach(async({context},info)=>{
 if(info.title.startsWith('launch cover'))return;
 await context.addInitScript(version=>{
  if(window.top!==window||location.protocol!=='http:')return;
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
 },RELEASE_CONFIG.version);
});
import {test,expect} from '@playwright/test';
import {buildRequest,defaults} from '../src/lib/request.mjs';
import {PNG} from './fixtures/studio.mjs';
import {atlasParts} from '../src/lib/atlas-embed.mjs';
import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';

async function resume(page){
 await page.getByRole('button',{name:'时钟选项'}).click();
 await page.getByRole('button',{name:'恢复工作台'}).click();
}
async function fixture(context,late=false){
 const requests=[],errors=[];
 const old={id:'1720000000001-01234567',createdAt:'2026-05-05T10:01:02Z',images:[0,1,2].map(i=>({url:'/api/results/old-'+i+'.png',name:i+'.png',seed:2-i})),requestUrl:'/api/results/old.json'};
 const fresh={id:'1720000000002-abcdef12',createdAt:'2026-05-05T10:01:05Z',images:[{url:'/api/results/new.png',name:'new.png',seed:34}],requestUrl:'/api/results/new.json'};
 let job;
 context.on('weberror',event=>errors.push(event.error().message));
 await context.addInitScript(state=>{
   if(window.top!==window||location.protocol!=='http:')return;
   if(!localStorage.getItem('novelai-studio-v1'))localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
   localStorage.setItem('lucifer-tag-suggestions-v1','off');
 },{...defaults(),prompt:'editor test',seed:34});
 await context.route('**/api/**',route=>{
  const r=route.request(),p=new URL(r.url()).pathname;
  const send=json=>route.fulfill({json});
  const body=r.postDataJSON()||{};
  if(r.method()==='POST')requests.push({p,body});
  if(p==='/api/status')return send({picks:true,keyConfigured:true,generationJobs:true,retryBeforeSend:true});
  if(p==='/api/models')return send({data:[{id:'nai-diffusion-5-full'}]});
  if(p==='/api/picks')return send({version:1,activeId:'',revision:0,privateKeys:[],sessions:[]});
  if(p==='/api/history')return send({entries:job?.result?[fresh,old]:[old]});
  if(p==='/api/anlas')return send({pricingPolicy:'opus',entries:[],calibrations:[]});
  if(p==='/api/generation-jobs'){
   job={id:body.clientRequestId,status:'running',phase:'waiting_result',createdAt:new Date(Date.now()-(late?120000:0)).toISOString(),width:832,height:1216};
   return send(job);
  }
  if(p.startsWith('/api/generation-jobs/'))return send(job);
  if(p.endsWith('.png'))return route.fulfill({body:PNG,contentType:'image/png'});
  if(p==='/api/results/old.json')return send(buildRequest({...defaults(),prompt:'old picture',seed:2}));
  if(p==='/api/results/new.json')return send(buildRequest({...defaults(),prompt:'editor test',seed:34}));
  if(p==='/api/recover-result')return send(fresh);
  if(p==='/api/save-result')return send({...body,image:{...old.images[body.index],savedPath:'test.png',savedToLibrary:true}});
  if(p==='/api/atlas/frame')return route.fulfill({contentType:'text/html',body:atlasParts().bootstrap.replace('__LUCIFER_ATLAS_STORAGE__','{}')+'<input id="test">'});
  return send({entries:[],sessions:[],available:false,active:null});
 });
 return {requests,errors,finish(){job.status='success';job.result=fresh;},fail(){job.status='error';job.error={message:'已收图但暂未保存',outcome:'save_failed',code:'local_save_failed',recoveryId:fresh.id};}};
}
test('T3 browsing and saving the original third sample through background completion retains Seed 0',async({page,context})=>{
 const f=await fixture(context);
 await page.setViewportSize({width:1366,height:768});
 await page.goto('/');
 await page.locator('.generate').click();
 await expect(page.getByLabel('生成请求状态')).toBeVisible();
 await page.getByRole('tab',{name:'历史'}).click();
 await page.locator('[data-history-id]').first().click();
 await page.locator('.result-pages').getByRole('button',{name:'3',exact:true}).click();
 await expect(page.getByLabel('当前查看',{exact:true})).toContainText('Seed 0');
 await expect(page.locator('.fx-result-context')).toContainText('与编辑区');
 f.finish();
 await expect(page.locator('.fx-result-context')).toContainText('新到 1 张');
 await expect(page.getByAltText('生成结果 3')).toBeVisible();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('editor test');
 await page.keyboard.press('Control+s');
 await expect.poll(()=>f.requests.find(r=>r.p==='/api/save-result')?.body).toEqual({id:'1720000000001-01234567',index:2});
 await page.screenshot({path:test.info().outputPath('viewing.png')});
 await page.getByText(/查看最新/).click();
 await expect(page.getByAltText('生成结果 1')).toHaveAttribute('src','/api/results/new.png');
 expect(f.errors).toEqual([]);
});
test('T4 failed task keeps old image, local recovery makes no extra submission',async({page,context})=>{
 const f=await fixture(context);
 await page.goto('/');
 await page.getByRole('tab',{name:'历史'}).click();
 await page.locator('[data-history-id]').first().click();
 await page.locator('.generate').click();
 await expect(page.getByLabel('生成请求状态')).toBeVisible();
 f.fail();
 await expect(page.getByRole('button',{name:'仅补存文件'})).toBeVisible();
 await expect(page.getByAltText('生成结果 1')).toHaveAttribute('src','/api/results/old-0.png');
 await page.getByRole('button',{name:'仅补存文件'}).click();
 await expect(page.getByAltText('生成结果 1')).toHaveAttribute('src','/api/results/new.png');
 expect(f.requests.map(r=>r.p)).toEqual(['/api/generation-jobs','/api/recover-result']);
 expect(f.errors).toEqual([]);
});
test('T5 manual cover spans tabs, respects keyboard and native dialogs, no automatic uncover on completion',async({page,context})=>{
 const f=await fixture(context);await page.goto('/');
 await page.getByRole('button',{name:'更多工具'}).click();
 await page.getByRole('menuitem',{name:'隐私与遮挡'}).click();
 await page.getByLabel('启动时先遮挡').check();
 await page.getByLabel(/此标签页工作台/).check();
 await page.getByLabel('遮挡快捷键').selectOption('J');
 await page.getByRole('button',{name:'完成',exact:true}).click();
 const second=await context.newPage();await second.goto('/');
 const covered=p=>p.getByRole('dialog',{name:'桌面时钟'});
 await expect(covered(second)).toBeVisible();
 await resume(second);
 await second.getByRole('tab',{name:'历史'}).click();
 await second.getByText('新建本轮挑片').click();
 const dialog=second.locator('.pick-dialog');await expect(dialog).toBeVisible();
 await page.bringToFront();await page.locator('.generate').click();
 await expect(page.getByLabel('生成请求状态')).toBeVisible();
 expect(f.requests[0].body.cacheOnly).toBe(true);
 expect(f.requests[0].body.payload).not.toHaveProperty('cacheOnly');
 await page.keyboard.press('Control+Shift+j');
 await expect(covered(page)).toBeVisible();await expect(covered(second)).toBeVisible();
 await expect(dialog).toBeHidden();
 f.finish();
 await expect(page.locator('.canvas-column img[src="/api/results/new.png"]')).toHaveCount(1);
 await expect(page).toHaveTitle('时钟');
 await expect(covered(page)).not.toContainText(/工作台|生图|遮挡|隐私|任务|进行中|恢复/);
 await expect(covered(page).locator('time')).toHaveText(/^\d\d:\d\d$/);
 await expect(page.getByRole('button',{name:'恢复工作台'})).toHaveCount(0);
 await page.keyboard.press('Escape');await page.keyboard.press('Control+Enter');
 await expect(covered(page)).toBeVisible();
 await page.screenshot({path:test.info().outputPath('shield.png')});
 await resume(page);
 await expect(page.getByAltText('生成结果 1')).toBeVisible();
 await expect(covered(second)).toBeVisible();
 await resume(second);
 await expect(dialog).toBeVisible();
 expect(f.requests.length).toBe(1);expect(f.errors).toEqual([]);
});
test('T5 opaque atlas sandbox forwards the cover shortcut without giving it access to the workbench',async({page,context})=>{
 await fixture(context);
 await page.goto('/');await openWorkbenchTool(page,'法典图鉴');
 const frame=page.frameLocator('iframe[title="法典图鉴原站"]');
 await frame.locator('#test').press('Control+Shift+h');
 await expect(page.getByRole('dialog',{name:'桌面时钟'})).toBeVisible();
 await expect(page.getByTitle('法典图鉴原站')).toBeHidden();
});
for(const [width,height] of [[390,844],[1366,768],[1536,960]])test('T9 reachable shield and cost at '+width,async({page,context})=>{
 const f=await fixture(context);await page.setViewportSize({width,height});await page.goto('/');
 await expect(page.locator('.fx-quote-cost')).toBeVisible();
 await expect(page.getByText('API 已配置',{exact:true})).toBeVisible();
 const guard=page.getByRole('button',{name:'立即遮挡'});await expect(guard).toBeInViewport();
 const line=page.locator('.fx-quote-note');
 await expect(line).toContainText('网关另计');
 expect((await line.boundingBox()).height).toBeLessThanOrEqual(23);
 await page.screenshot({path:test.info().outputPath('layout-'+width+'.png')});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width);
 await guard.click();await expect(page.getByRole('button',{name:'时钟选项'})).toBeVisible();
 await page.screenshot({path:test.info().outputPath('clock-'+width+'.png')});
 await page.locator('.clock-reading').click();
 await expect(page.locator('.clock-face')).toBeVisible();
 await resume(page);
 await line.click();
 await expect(page.locator('.billing-plan')).toContainText('预计 0 Anlas（有条件）');
 expect(f.requests).toEqual([]);
 expect(f.errors).toEqual([]);
});

test('T5 idle, focus loss, reload and manual resume preserve the original zoom',async({page,context})=>{
 const f=await fixture(context);
 await page.clock.install();
 await page.goto('/');
 await page.getByRole('tab',{name:'历史'}).click();
 await page.locator('[data-history-id]').first().click();
 await page.getByRole('button',{name:'1:1',exact:true}).click();
 const zoom=page.locator('.canvas-toolbar').getByLabel('图片缩放比例');
 await expect(zoom).toHaveText('100%');
 await page.getByRole('button',{name:'更多工具'}).click();
 await page.getByRole('menuitem',{name:'隐私与遮挡'}).click();
 await page.getByLabel('闲置遮挡').selectOption('1');
 await page.getByLabel('切换标签页或窗口失焦时遮挡').check();
 await page.getByRole('button',{name:'完成',exact:true}).click();
 await page.clock.fastForward(61000);
 await resume(page);
 await expect(zoom).toHaveText('100%');
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
 await expect(page.getByRole('button',{name:'时钟选项'})).toBeVisible();
 await page.reload();
 await expect(page.getByRole('button',{name:'时钟选项'})).toBeVisible();
 await expect(page.getByLabel('正面提示词',{exact:true})).toBeHidden();
 expect(f.requests).toEqual([]);expect(f.errors).toEqual([]);
});
test('T4 reload can still recover server-held bytes without a new generation',async({page,context})=>{
 const f=await fixture(context);
 let recovered=false;
 await page.route('**/api/status',route=>route.fulfill({json:{keyConfigured:true,generationJobs:true,
  recoverableResults:recovered?[]:[{id:'1720000000002-abcdef12',createdAt:'2026-12-13T12:00:00Z',count:1}]}}));
 await page.goto('/');
 await expect(page.getByRole('button',{name:'仅补存文件'})).toBeVisible();
 await page.reload();
 const button=page.getByRole('button',{name:'仅补存文件'});
 await expect(button).toBeVisible();
 recovered=true;
 await button.click();
 await expect(button).toHaveCount(0);
 await expect(page.getByText('补存成功，未重新提交生成。')).toBeVisible();
 expect(f.requests.map(row=>row.p)).toEqual(['/api/recover-result']);
 expect(f.errors).toEqual([]);
});

test('book-contract single-line quote and delayed response do not trigger a retry',async({context,page})=>{
 const f=await fixture(context,true);
 await page.addInitScript(()=>localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:'book-contract',loadingSkin:'classic'})));
 await page.setViewportSize({width:1720,height:1200});
 await page.goto('/');
 await expect(page.locator('.fx-quote-cost')).toBeVisible();
 await page.getByRole('button',{name:'更多工具',exact:true}).click();
 await page.getByRole('menuitem',{name:'隐私与遮挡'}).click();
 await expect(page.getByText(/点击底部箭头/)).toBeVisible();
 await page.getByRole('button',{name:'完成',exact:true}).click();
 await page.locator('.generate-dock').screenshot({path:test.info().outputPath('book.png')});
 await page.route('**/api/generation-jobs/**',async route=>{
  const r=route.request();
  if(r.method()==='POST')return route.fallback();
  await route.fulfill({json:{id:r.url().split('/').at(-1),status:'running',phase:'connecting',createdAt:new Date(Date.now()-120000).toISOString(),receivedBytes:0,timeoutMs:600000}});
 });
 await page.locator('.generate').click();
 await expect(page.locator('.connection')).toContainText('响应偏慢');
 await expect(page.locator('.connection .connected')).toHaveCount(0);
 await expect(page.getByLabel('生成请求状态')).toContainText('未收到响应头');
 await expect(page.locator('.fx-quote-note')).toContainText('请勿重复提交');
 await page.locator('.generate-dock').screenshot({path:test.info().outputPath('book-wait.png')});
 expect(f.requests.map(r=>r.p)).toEqual(['/api/generation-jobs']);
 expect(f.errors).toEqual([]);
});

test('launch cover precedes the release notice and first-run configuration',async({page})=>{
 await page.addInitScript(()=>{
  if(location.protocol!=='http:')return;
  localStorage.removeItem('lucifer-share-release-seen-v1');
  localStorage.removeItem('lucifer-share-setup-seen-v1');
  localStorage.setItem('fx-privacy-v1',JSON.stringify({launch:true}));
 });
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  const json=path==='/api/settings'?{tutorialComplete:false,beginner:true,provider:'official'}:
   path==='/api/status'?{keyConfigured:false}:{data:[],entries:[],calibrations:[]};
  return route.fulfill({json});
 });
 await page.goto('/');
 await expect(page.getByRole('dialog',{name:'桌面时钟'})).toBeVisible();
 await resume(page);
 await page.getByRole('button',{name:'我知道了',exact:true}).click();
 await expect(page.getByLabel('API Token / Key',{exact:true})).toBeVisible();
});

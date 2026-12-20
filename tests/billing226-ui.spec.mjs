import {RELEASE_CONFIG} from '../shared/release-config.mjs';
test.beforeEach(async({context})=>{
 await context.addInitScript(version=>{
  if(window.top!==window||location.protocol!=='http:')return;
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
 },RELEASE_CONFIG.version);
});
import {test,expect} from '@playwright/test';
import {defaults} from '../src/lib/request.mjs';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function setup(page,{recovery=false,reset=false}={}){
 const writes=[],errors=[];
 const image={url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII='};
 const previous={id:'original',prompt:'old garden',createdAt:'2026-12-13T10:00:00Z',images:[image]};
 let failed,recovered;
 const ledger={gatewayReconciliationAvailable:true,pricingPolicy:'opus',calibrations:[],entries:[{id:'record-1',status:'error',actual:null,estimate:0,
  createdAt:'2026-12-13T10:00:00Z',hasGatewayId:true}],sessionTotal:0,sessionUnknown:1,gateway:{id:'record-1',matched:0,pending:1,quota:null}};
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(state=>{
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
  localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
 },{...defaults(),prompt:'garden',steps:28,width:832,height:1216});
 await page.route('**/api/**',route=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  const send=json=>route.fulfill({json});
  if(req.method()!=='GET')writes.push({p,body:req.postDataJSON()});
  if(p==='/api/status')return send({keyConfigured:true,generationJobs:true,opusBatch:true});
  if(p==='/api/models')return send({data:[{id:defaults().model}]});
  if(recovery||reset){
   if(p==='/api/history')return send({entries:recovered?[recovered,previous]:[previous]});
   if(p==='/api/generation-jobs'){
    failed={id:req.postDataJSON().clientRequestId,status:'error',phase:'saving',failureStage:'saving',elapsedMs:54049,networkMs:54027,queueMs:10,receivedBytes:125,
     error:{code:'local_save_failed',recoveryId:'fresh',outcome:'save_failed',message:'写入测试失败',billingUnknown:true,diagnostics:{phase:'saving',networkCode:'ENOSPC'}}};
    if(reset)failed={...failed,phase:'connecting',failureStage:'connecting',receivedBytes:0,
     error:{code:'gateway_connection_error',outcome:'unconfirmed',message:'连接中断',billingUnknown:true,diagnostics:{phase:'connecting',networkCode:'ECONNRESET'}}};
    return send(failed);
   }
   if(p.startsWith('/api/generation-jobs/'))return send(failed);
   if(p==='/api/recover-result'){
    recovered={...previous,id:'fresh',createdAt:new Date().toISOString()};
    return send(recovered);
   }
  }
  if(p==='/api/anlas'){
   const body=req.postDataJSON();
   if(body?.action==='startBudget')ledger.budget={id:'round-1',limit:body.limit,remaining:body.limit,queued:0,running:0,finished:0,unknown:0};
   if(body?.action==='endBudget')ledger.budget=null;
   if(body?.action==='reconcileGateway'){
    ledger.gateway={...ledger.gateway,matched:1,pending:0,quota:50000};
    ledger.entries[0].gatewayQuota=50000;
    return send({status:'matched',matched:1,pending:0,quota:50000});
   }
   return send(ledger);
  }
  return send({entries:[],items:[],categories:[]});
 });
 await page.goto('/');
 await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();
 return {writes,errors};
}

test('submission cap is explicit, receipt lookup only sends the local id, and failed amounts stay unknown',async({page})=>{
 const {writes,errors}=await setup(page);
 await page.getByLabel('生成数量',{exact:true}).fill('4');
 await page.getByLabel('Opus 0 Anlas 模式（多图限定）',{exact:true}).check();
 await page.getByRole('button',{name:/^Anlas Σ/}).click();
 await expect(page.locator('.billing-plan')).toContainText('逐张 · 4 次 × 1 张 · 预计 0 Anlas（有条件） · 网关另计');
 await expect(page.locator('.billing-plan')).toContainText('V5 用量额度');
 await expect(page.locator('.billing-controls')).toContainText('待核对 1 笔 · 实扣未知');
 await expect(page.locator('.usage-list')).toContainText('未知 Anlas');
 expect(writes).toEqual([]);
 await page.getByLabel('本轮最多提交次数').fill('3');
 await expect(page.getByText(/本次计划提交 4 次/)).toBeVisible();
 await button(page,'启用上限').click();
 await expect(page.getByText('还可提交 3 / 3 次')).toBeVisible();
 await button(page,'核对最近一组').click();
 await expect(page.locator('.billing-receipt')).toContainText('50,000 quota');
 await expect(page.locator('.usage-list')).toContainText('未知 Anlas');
 await page.screenshot({path:test.info().outputPath('billing-desktop.png')});
 await page.setViewportSize({width:390,height:844});
 await expect(button(page,'结束本轮')).toBeVisible();
 expect(await page.locator('.anlas-panel').evaluate(e=>e.scrollWidth-e.clientWidth)).toBeLessThanOrEqual(1);
 await page.screenshot({path:test.info().outputPath('billing-mobile.png')});
 await button(page,'结束本轮').click();await expect(button(page,'启用上限')).toBeVisible();
 expect(writes).toEqual([
  {p:'/api/anlas',body:{action:'startBudget',limit:3}},
  {p:'/api/anlas',body:{action:'reconcileGateway',id:'record-1'}},
  {p:'/api/anlas',body:{action:'endBudget',id:'round-1'}},
 ]);
 expect(errors).toEqual([]);
});

test('terminal save diagnostics expand and only the retained file is recovered',async({page})=>{
 const {writes,errors}=await setup(page,{recovery:true});
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await page.locator('.history-item').first().click();
 await page.getByRole('tab',{name:'参数',exact:true}).click();
 await page.locator('.generate').click();
 const progress=page.getByLabel('生成请求状态',{exact:true});
 await expect(progress).toContainText('已收到，保存异常');
 await expect(page.locator('.pending-image')).toHaveCount(0);
 await progress.locator('summary').click();
 await expect(progress).toContainText('网络 54.03 秒');
 await expect(progress).toContainText('排队 0.01 秒');
 await expect(progress).toContainText('ENOSPC');
 await page.screenshot({path:test.info().outputPath('billing-failure.png')});
 await button(page,'仅补存文件').click();
 await expect(progress).toHaveCount(0);
 expect(writes.map(w=>w.p)).toEqual(['/api/generation-jobs','/api/recover-result']);
 expect(writes[1].body).toEqual({id:'fresh'});
 expect(errors).toEqual([]);
});

test('reset with no headers or bytes stays uncertain and offers neither resend nor file recovery',async({page})=>{
 const {writes,errors}=await setup(page,{reset:true});
 await page.locator('.generate').click();
 const progress=page.getByLabel('生成请求状态',{exact:true});
 await expect(progress).toContainText('可能已发出，结果未知');
 await progress.locator('summary').click();
 await expect(progress).toContainText('已接收 0 字节');
 await expect(progress).toContainText('ECONNRESET');
 await expect(progress.getByRole('button')).toHaveCount(0);
 expect(writes.map(w=>w.p)).toEqual(['/api/generation-jobs']);
 expect(errors).toEqual([]);
});

test('opening and refreshing shows both balances including zero and never reuses stale numbers',async({page})=>{
 const {writes,errors}=await setup(page);
 let reads=0;
 await page.route('**/api/opus?*',route=>{
  reads++;
  const account={usage:{percent:reads===1?67:0},trainingStepsLeft:{fixedTrainingStepsLeft:reads===1?90:0,purchasedTrainingSteps:0}};
  return route.fulfill({json:reads>2?{error:'订阅读取失败'}:{source:'gateway',account}});
 });
 await page.getByRole('button',{name:/^Anlas Σ/}).click();
 const grid=page.locator('.share-opus-grid strong');
 await expect(grid).toHaveText(['90','67%']);
 await expect(page.locator('.share-opus')).toContainText('网关上游账户');
 await expect(page.locator('.anlas-counters')).toContainText('未校准');
 await button(page,'刷新余量').click();
 await expect(grid).toHaveText(['0','0%']);
 await button(page,'刷新余量').click();
 await expect(grid).toHaveText(['未提供','未提供']);
 await expect(page.locator('.share-opus')).toContainText('订阅读取失败');
 expect(reads).toBe(3);
 expect(writes.filter(w=>w.p.includes('generation')||w.p==='/api/anlas')).toEqual([]);
 expect(errors).toEqual([]);
});

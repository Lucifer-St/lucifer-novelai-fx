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
import {defaults,buildRequest} from '../src/lib/request.mjs';
import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const field=(p,name)=>p.getByLabel(name,{exact:true});
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mP8z8AARIQBAAoAAv+w4x8AAAAASUVORK5CYII=';
const image={name:'test.png',url:png};
const result=(id,images=[image])=>({id,images,prompt:'moon',createdAt:new Date().toISOString(),requestUrl:'/api/results/plan.json'});
const samples=result('multiple',[image,{...image,seed:0,savedToLibrary:true},image]);
const request=buildRequest({...defaults(),prompt:'moon',seed:123,n:3});
async function setup(page) {
 const errors=[],writes=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(state=>{
  if(!localStorage.getItem('novelai-studio-v1'))localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
 },{...defaults(),prompt:'unsaved text',width:832,height:1216,steps:28});
 const jobs=Array.from({length:6},(_,i)=>({variant:'ABC'[i%3],round:i<3?1:2,diff:[],seed:i<3?10:11,status:'success',result:result('id'+(i+1))}));
 const group={id:'group',status:'complete',mode:'ABC',rounds:2,createdAt:new Date().toISOString(),jobs};
 await page.route('**/api/**',route=>{
  const req=route.request(),p=new URL(req.url()).pathname;
  const send=json=>route.fulfill({json});
  if(req.method()!=='GET')writes.push({p,body:req.postDataJSON()});
  if(p==='/api/status')return send({keyConfigured:true,generationJobs:true,opusBatch:true});
  if(p==='/api/models')return send({data:[{id:defaults().model}]});
  if(p==='/api/history')return send({entries:[samples]});
  if(p===samples.requestUrl)return send(request);
  if(p==='/api/anlas')return send({pricingPolicy:'opus',calibrations:[],entries:[],sessionTotal:0});
  if(p==='/api/comparisons')return send(req.method()==='GET'?{entries:[group],active:null}:{...group,status:'running'});
  if(p==='/api/comparisons/group')return send(group);
  if(p==='/api/save-result')return send({image:{...image,savedToLibrary:true,savedPath:'fixture'}});
  return send({entries:[],categories:['其他'],items:[]});
 });
 await page.goto('/');
 await expect(field(page,'正面提示词')).toBeEditable();
 return {writes,errors};
}
async function selectHistory(page){
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await page.locator('.history-item').first().click();
 await page.getByRole('tab',{name:'参数',exact:true}).click();
}
test('per-image seed includes zero, unknown is not lockable, restore single/batch can undo',async({page})=>{
 const {writes,errors}=await setup(page);
 await selectHistory(page);
 const pages=page.locator('.result-pages'),seed=field(page,'随机种子 Seed');
 await button(pages,'2').click();await button(page,'配方速览').click();
 await expect(page.locator('.result-recipe-chips code')).toHaveText('0');
 await button(page,'锁定 Seed').click();await expect(seed).toHaveValue('0');
 await button(pages,'3').click();await button(page,'配方速览').click();
 await expect(page.locator('.result-recipe-chips code')).toHaveText('未知');
 await expect(button(page,'锁定 Seed')).toBeDisabled();await page.keyboard.press('Escape');
 await button(page,'复用参数').click();
 await expect(seed).toHaveValue('-1');await expect(field(page,'生成数量')).toHaveValue('1');
 await button(page,'撤销应用').click();await expect(field(page,'正面提示词')).toHaveValue('unsaved text');
 await expect(seed).toHaveValue('0');await button(page,'复用整批').click();
 await expect(seed).toHaveValue('123');await expect(field(page,'生成数量')).toHaveValue('3');
 await button(page,'撤销应用').click();await expect(field(page,'生成数量')).toHaveValue('1');
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});
test('popover remains inside viewport after layout changes; all controls are hit-testable',async({page})=>{
 const {errors}=await setup(page);await selectHistory(page);
 for(const width of [1440,1366,1024,390]){
  await page.setViewportSize({width,height:width===390?844:900});
  if(width===390)await button(page,'画布').click();
  await button(page,'配方速览').click();
  const panel=page.locator('.result-recipe-popover');
  await expect(panel.locator('code')).toHaveText('123');
  await expect.poll(()=>panel.evaluate(el=>{
   const b=el.getBoundingClientRect();
   return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight&&[...el.querySelectorAll('code,button')].every(n=>{
    const r=n.getBoundingClientRect();return n.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
   });
  })).toBe(true);
  await page.keyboard.press('Escape');await expect(button(page,'配方速览')).toBeFocused();
 }
 expect(errors).toEqual([]);
});
test('comparison board never saves a hidden result with Ctrl+S; the visible B card saves only that round',async({page})=>{
 const {writes,errors}=await setup(page);
 await page.getByLabel('开启 A/B/C 对照').check();
 await field(page,'对照轮数').fill('2');
 await page.locator('.generate').click();
 await button(page,'保留重复并提交 6 次').click();
 await expect(page.getByText('complete · 6/6 完成')).toBeVisible();
 await expect(field(page,'结果轮次')).toHaveValue('1');
 await expect(page.locator('.result-actions')).toHaveCount(0);
 await page.keyboard.press('Control+s');
 await expect(page.locator('.banner')).toContainText('对照图片下方');
 expect(writes.map(w=>w.p)).toEqual(['/api/comparisons']);
 await button(page.locator('.compare-grid article').nth(1),'保存').click();
 await expect.poll(()=>writes.at(-1).p).toBe('/api/save-result');
 expect(writes.at(-1).body).toEqual({id:'id2',index:0});
 expect(errors).toEqual([]);
});
test('serial estimate applies to ledger, reset is inside, no generation',async({page})=>{
 const {errors,writes}=await setup(page);
 await expect(page.locator('.opus-batch-controls')).toHaveCount(0);
 await field(page,'生成数量').fill('4');
 await expect(page.locator('.generation-cost-badge')).toHaveText('90');
 await field(page,'Opus 0 Anlas 模式（多图限定）').check();
 await expect(page.locator('.generation-cost-badge')).toHaveText('0');
 await button(page,'Anlas Σ 0').click();
 const card=page.locator('.anlas-counters>div').last();
 await expect(card.locator('strong')).toHaveText('0');
 await expect(card).toContainText('逐张 · 4 次 × 1 张');
 await button(page,'重置 Anlas 累计').click();await button(page,'取消').click();
 await expect(card).toBeVisible();expect(errors).toEqual([]);expect(writes).toEqual([]);
});
test('mobile actions fit; save on immediate reload, menu keyboard flow and desktop pin',async({page})=>{
 const {writes,errors}=await setup(page);
 await field(page,'正面提示词').fill('last edit');await page.reload();await expect(field(page,'正面提示词')).toHaveValue('last edit');
 await button(page,'素材库').click();await page.getByRole('menuitem',{name:'置顶法典图鉴'}).click();
 await page.keyboard.press('Escape');await expect(button(page,'法典图鉴')).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 await expect(page.locator('.generate')).toBeInViewport({ratio:1});
 await expect(page.locator('.right-panel')).toBeHidden();
 await button(page,'更多工具').click();await page.keyboard.press('ArrowDown');
 await expect(page.getByRole('menuitem',{name:'教程',exact:true})).toBeFocused();
 await page.keyboard.press('Escape');await expect(button(page,'更多工具')).toBeFocused();
 await openWorkbenchTool(page,'草稿');await expect(button(page,'保存当前草稿')).toBeVisible();
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});

test('asset pins keep legacy selection, persist independently and fit narrow screens',async({page})=>{
 const {writes,errors}=await setup(page);
 await page.evaluate(()=>localStorage.setItem('lucifer-pinned-gallery-v1','atlas'));
 await page.reload();
 const pins=page.locator('.studio-header .pinned-source');
 const toggle=name=>page.getByRole('menuitem',{name,exact:true}).click();
 await expect(pins).toHaveText(['法典图鉴']);
 await button(page,'素材库').click();
 await toggle('置顶D站图库');
 await expect(pins).toHaveText(['法典图鉴','D站图库']);
 await toggle('置顶素材收藏');await toggle('置顶生成图库');
 await page.reload();
 await expect(pins).toHaveText(['法典图鉴','素材收藏','D站图库','生成图库']);
 for(const width of [1440,1024,390,320]){
  await page.setViewportSize({width,height:844});
  for(const pin of await pins.all())await expect(pin).toBeInViewport({ratio:1});
  await expect(button(page,'皮肤与加载画面')).toBeInViewport({ratio:1});
  expect(await page.locator('.studio-header').evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 }
 await button(page,'素材库').click();await toggle('取消置顶法典图鉴');
 await page.reload();await expect(pins).toHaveText(['素材收藏','D站图库','生成图库']);
 await button(page,'素材库').click();
 for(const label of ['素材收藏','D站图库','生成图库'])await toggle('取消置顶'+label);
 await page.reload();await expect(button(page,'素材库')).toBeVisible();await expect(pins).toHaveCount(0);
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});

test('appearance is a permanent header action outside More',async({page})=>{
 const {writes,errors}=await setup(page);
 await expect(button(page,'皮肤与加载画面')).toBeVisible();
 await button(page,'更多工具').click();
 await expect(page.getByRole('menuitem',{name:'皮肤与加载画面'})).toHaveCount(0);
 await page.keyboard.press('Escape');
 await page.setViewportSize({width:390,height:844});
 await button(page,'皮肤与加载画面').click();
 await expect(page.getByRole('group',{name:'工作台皮肤',exact:true})).toBeVisible();
 expect(errors).toEqual([]);expect(writes).toEqual([]);
});

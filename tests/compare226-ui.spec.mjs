import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {PNG} from 'pngjs';
import {defaults} from '../src/lib/request.mjs';
import {comparisonDefaults,planComparison} from '../src/lib/comparison.mjs';

const state={...defaults(),prompt:'harbour',seed:0};
const long='silver ribbon, '.repeat(28);
const makeRow=(i,word,x=.28)=>({
 result_id:'gallery-'+i,image_index:i,filename:'scene-'+i+'.png',
 created_at:'2026-12-12T12:12:12Z',url:'/api/results/scene-'+i+'.png',hasFile:true,
 model:state.model,seed:'0',prompt:'harbour',metadata:{parameters:{
  v4_prompt:{caption:{char_captions:[{char_caption:long+word,centers:[{x,y:.5}]}]}},
  v4_negative_prompt:{caption:{char_captions:[{char_caption:'',centers:[{x,y:.5}]}]}},
 }},
});
function landscape(i){
 const width=i===2?1600:1280,image=new PNG({width,height:832});
 image.data.fill(Buffer.from(['425978ff','367968ff','633754ff'][i%3],'hex'));
 // Concentric reference marks give both views a shared centre.
 for(let y=0;y<832;y++)for(let x=0;x<width;x++){
  const distance=Math.sqrt((x-width/2)**2+(y-416)**2);
  if(distance<=338&&Math.abs(distance%42-21)>19.5)image.data.writeUInt32BE(0xb7d9f3ff,(y*width+x)*4);
 }
 return PNG.sync.write(image);
}
const png=[0,1,2].map(landscape);
async function setup(page,{privacyError=false,recovery=false}={}){
 const writes=[],errors=[],reads=[];
 const rows=[makeRow(0,'jacket'),makeRow(1,'jacket, torn sleeve'),makeRow(2,'jacket',.72),makeRow(3,'private')];
 const config={...comparisonDefaults(),enabled:true,rounds:2,overrides:{B:{prompt:'winter sea'},C:{prompt:'summer sky'}}};
 const plan=planComparison(state,config,{seedFactory:()=>7});
 const record={...plan,id:'group',createdAt:rows[0].created_at,status:'complete',jobs:plan.jobs.map((j,i)=>({...j,status:'success',result:{id:'abc-'+i,images:[{url:'/api/results/abc-'+i+'.png'}]}}))};
 if(recovery){
  record.status='failed';
  record.jobs[1]={...record.jobs[1],result:null,status:'error',error:{message:'模拟落盘失败',recoveryId:'abc-1'}};
  record.jobs[2]={...record.jobs[2],result:null,status:'unknown',error:{message:'未知'}};
 }
 const picks={version:1,revision:1,privateKeys:['gallery-3:3'],activeId:'round',sessions:[],session:{id:'round',name:'Synthetic',images:[],series:[],order:[]}};
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(state=>{
  localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
  localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:'classic',loadingSkin:'classic',motion:'off'}));
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value;}}});
 },state);
 await page.route('**/api/**',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,send=json=>route.fulfill({json});
  if(req.method()!=='GET')writes.push({path,body:req.postDataJSON()});
  else reads.push(path);
  if(path==='/api/picks'){
   if(privacyError)return route.fulfill({status:503,json:{error:{message:'模拟读取失败'}}});
   if(req.method()==='POST'){
    const {keys}=req.postDataJSON();picks.session.images=keys.map(key=>({key,mark:'new'}));picks.revision++;
   }
   return send(picks);
  }
  if(path==='/api/status')return send({keyConfigured:true});
  if(path==='/api/models')return send({data:[{id:state.model}]});
  if(path==='/api/comparisons')return send({entries:[record],active:null});
  if(path==='/api/comparisons/group')return send(url.searchParams.has('full')?record:{...record,jobs:record.jobs.map(({payload,state,...job})=>job)});
  if(path==='/api/save-result')return send({image:{savedToLibrary:true,savedPath:'mock.png'}});
  if(path==='/api/recover-result')return send({id:'abc-1',createdAt:rows[0].created_at,images:[{url:'/api/results/abc-1.png'}]});
  if(path==='/api/generated-library')return send({items:rows});
  if(path==='/api/generated-library/select')return send({items:rows});
  if(path==='/api/generated-library/item')return send(rows.find(row=>row.result_id===url.searchParams.get('id')));
  if(path==='/api/generated-library/cleanup/preview')return send({count:1,protectedCount:0,files:1,bytes:123,token:'test'});
  if(path.endsWith('.png'))return route.fulfill({contentType:'image/png',body:png[Number(path.match(/(\d+)\.png/)?.[1]||0)%3]});
  return send({entries:[],active:null,available:false});
 });
 await page.goto('/');
 await expect(page.getByLabel('正面提示词',{exact:true})).toBeVisible();
 return {writes,reads,errors};
}
async function gallery(page){
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await page.getByRole('button',{name:'搜索图库',exact:true}).click();
 await expect(page.locator('.gl-card-compare').first()).toBeVisible();
}

test('gallery shows changes beyond 120 characters and full fields, pans in sync and independently',async({page},info)=>{
 const {writes,errors}=await setup(page);
 await gallery(page);
 await page.locator('.gl-card-compare').first().click();await page.locator('.gl-card-compare').nth(1).click();
 await page.getByRole('button',{name:/展开对照/}).click();
 const changes=page.locator('.generated-library-differences');
 await expect(changes.locator('mark').last()).toContainText('torn sleeve');
 await changes.getByText('复制新增词').click();
 expect(await page.evaluate(()=>window.copied)).toBe('torn sleeve');
 await changes.locator('summary').click();
 await expect(changes.locator('.compare-original')).toContainText(long+'jacket, torn sleeve');
 await page.getByRole('button',{name:'大图对照'}).click();
 const viewer=page.getByRole('dialog',{name:'大图对照'}),images=viewer.locator('.compare-picture img');
 await expect(images).toHaveCount(2);
 await expect(images.last()).toBeVisible();
 await expect(images.first()).toHaveAttribute('draggable','true');
 await viewer.getByText('1:1',{exact:true}).click();
 await expect(images.last()).toHaveCSS('width','1280px');
 await viewer.getByRole('button',{name:'拖动',exact:true}).click();
 const before=await images.first().boundingBox(),rect=await viewer.locator('.compare-picture').first().boundingBox();
 await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();
 await page.mouse.move(rect.x+rect.width/2+85,rect.y+rect.height/2);await page.mouse.up();
 await expect.poll(async()=>Math.round((await images.first().boundingBox()).x-before.x)).toBe(85);
 expect(await images.first().evaluate(el=>el.style.transform)).toBe(await images.last().evaluate(el=>el.style.transform));
 await viewer.getByRole('button',{name:'同步缩放平移'}).click();
 await viewer.getByRole('button',{name:'放大原图'}).click();
 await expect(images.first()).toHaveCSS('width','1600px');
 await expect(images.last()).toHaveCSS('width','1280px');
 await viewer.getByRole('button',{name:'适应'}).click();
 await page.keyboard.press('ArrowRight');
 await expect(images.first()).toHaveAttribute('alt','scene-0.png');
 await expect(images.last()).toHaveAttribute('alt','scene-2.png');
 await viewer.locator('.compare-recipe > summary').click();
 await expect(viewer.locator('.compare-change')).toHaveCount(1);
 await expect(viewer.locator('.compare-change')).toContainText('0.28 → 0.72');
 await viewer.screenshot({path:info.outputPath('gallery.png')});
 await viewer.getByRole('button',{name:'独立调整'}).click();
 const widths=()=>images.evaluateAll(imgs=>imgs.map(img=>img.getBoundingClientRect().width));
 const fit=await widths();
 await viewer.getByRole('button',{name:'放大原图'}).click();
 (await widths()).forEach((width,i)=>expect(width/fit[i]).toBeCloseTo(1.25,2));
 await viewer.getByText('1:1',{exact:true}).click();
 const left=await images.first().boundingBox(),right=await images.last().boundingBox();
 await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.down();
 await page.mouse.move(rect.x+rect.width/2+64,rect.y+rect.height/2);await page.mouse.up();
 await expect.poll(async()=>Math.round((await images.first().boundingBox()).x-left.x)).toBe(64);
 await expect.poll(async()=>Math.round((await images.last().boundingBox()).x-right.x)).toBe(80);
 await viewer.getByRole('button',{name:'叠看'}).click();
 await expect(viewer.locator('.compare-panes')).toHaveAttribute('data-overlay','true');
 await page.keyboard.press('Escape');
 await expect(viewer).toHaveCount(0);
 await expect(page.locator('.generated-library')).toBeVisible();
 expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('ABC pinned B survives round switches, viewing a single image and choosing the exact result',async({page},info)=>{
 const {writes,errors}=await setup(page);
 await page.getByRole('button',{name:'查看对照记录'}).click();
 await page.getByRole('button',{name:'固定 B 对照'}).click();
 const viewer=page.getByRole('dialog',{name:'大图对照'}),images=viewer.locator('.compare-picture img');
 await viewer.getByRole('button',{name:'切换到方案 C · 第 1 轮'}).click();
 await expect(images.last()).toHaveAttribute('src','/api/results/abc-2.png');
 await viewer.getByLabel('大图候选').selectOption('2-C');
 await expect(images.first()).toHaveAttribute('src','/api/results/abc-1.png');
 await expect(images.last()).toHaveAttribute('src','/api/results/abc-5.png');
 await viewer.locator('.compare-recipe > summary').click();
 await expect(viewer.locator('.compare-changes')).toContainText('summer sky');
 await viewer.getByText('1:1',{exact:true}).click();
 await expect(images.last()).toHaveCSS('width','1600px');
 await viewer.getByRole('button',{name:'逐张看'}).click();
 await expect(images).toHaveCount(1);
 await viewer.getByRole('button',{name:'双图对照'}).click();
 await viewer.getByRole('button',{name:'适应'}).click();
 await page.setViewportSize({width:390,height:844});
 await expect.poll(()=>viewer.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
 await expect.poll(async()=>(await images.first().boundingBox()).width).toBeGreaterThan(300);
 await viewer.screenshot({path:info.outputPath('abc-mobile.png')});
 await viewer.getByRole('button',{name:'保存',exact:true}).last().click();
 await expect.poll(()=>writes).toEqual([{path:'/api/save-result',body:{id:'abc-5',index:0}}]);
 await viewer.getByRole('button',{name:'采用 C'}).click();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('summer sky');
 expect(errors).toEqual([]);
});

test('gallery batch membership and cleanup remain separate, hidden originals never load',async({page})=>{
 const {writes,errors,reads}=await setup(page);
 await gallery(page);
 await expect(page.locator('.gl-card-open')).toHaveCount(3);
 await page.getByRole('button',{name:'全选筛选结果'}).click();
 await page.getByRole('button',{name:'勾选图加入本轮'}).click();
 await expect(page.locator('.gl-batch-bar')).toHaveCount(0);
 expect(writes.find(write=>write.path==='/api/picks').body.keys).toEqual(['gallery-0:0','gallery-1:1','gallery-2:2']);
 await page.getByLabel('选择 scene-2.png',{exact:true}).check();
 await page.getByRole('button',{name:'批量删除…'}).click();
 await page.getByRole('button',{name:'取消',exact:true}).click();
 expect(writes.at(-1)).toEqual({path:'/api/generated-library/cleanup/preview',body:{keys:['gallery-2:2']}});
 expect(reads).not.toContain('/api/results/scene-3.png');expect(errors).toEqual([]);
});

test('failed initial privacy lookup prevents gallery and ABC originals loading',async({page})=>{
 const {reads,writes,errors}=await setup(page,{privacyError:true});
 await page.getByRole('button',{name:'查看对照记录'}).click();
 await expect(page.locator('.comparison-board')).toBeVisible();
 await expect(page.locator('.compare-image img')).toHaveCount(0);
 await expect(page.getByRole('button',{name:'大图对照'})).toBeDisabled();
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await page.getByRole('button',{name:'搜索图库',exact:true}).click();
 await expect(page.locator('.generated-library .pick-error')).toBeVisible();
 await expect(page.locator('.gl-card-open')).toHaveCount(0);
 expect(reads.some(path=>path.includes('/api/results/'))).toBe(false);
 expect(writes).toEqual([]);expect(errors).toEqual([]);
});

test('ABC recovery is scoped to the failed card, never resubmits a generation',async({page})=>{
 const {writes,errors}=await setup(page,{recovery:true});
 await page.getByRole('button',{name:'查看对照记录'}).click();
 const recovery=page.getByRole('button',{name:'仅补存文件',exact:true});
 await expect(recovery).toHaveCount(1);
 await expect(page.locator('.compare-grid article').nth(1)).toContainText('仅补存文件');
 expect(writes).toEqual([]);
 await recovery.click();
 await expect.poll(()=>writes).toEqual([{path:'/api/recover-result',body:{id:'abc-1'}}]);
 await expect(page.getByText('补存成功，未重新提交生成。')).toBeVisible();
 expect(errors).toEqual([]);
});

test.beforeEach(async({page})=>{
 await page.addInitScript(version=>{
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
 },RELEASE_NOTES.version);
});

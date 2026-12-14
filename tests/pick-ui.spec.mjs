import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {PNG} from 'pngjs';
import {readFile} from 'node:fs/promises';
import {unzipSync} from 'fflate';
import {createPickStore} from '../server/pick-store.mjs';
import {defaults} from '../src/lib/request.mjs';

const button=(parent,name)=>parent.getByRole('button',{name,exact:true});
const keys=[6,8,10,13,16,17,18,20,21,23,27,29,30];
const id=n=>(1800000000000+Math.floor((n-1)/3))+'-abcde123';
const key=n=>id(n)+':'+((n-1)%3);
async function mount(page,info){
 const dataDir=info.outputPath('isolated-data');
 const image=new PNG({width:220,height:320});
 const images=new Map(),entries=new Map(),items=[],errors=[],writes=[],reads=[];
 for(let n=1;n<=30;n++){
  const result_id=id(n),image_index=(n-1)%3,filename=result_id+'-'+(image_index+1)+'.png';
  const url='/api/results/'+filename;
  const entry=entries.get(result_id)||{id:result_id,createdAt:new Date(1800000000000+n).toISOString(),prompt:'fixture '+n,images:[]};
  entry.images.push({name:filename,url,seed:n});
  entries.set(result_id,entry);
  items.push({key:key(n),url,result_id,image_index,filename,hasFile:true,created_at:entry.createdAt});
  image.data.fill(Buffer.from([n*7, 255-n*7, n*3, 255]));
  images.set(filename,PNG.sync.write(image));
 }
 const backend=createPickStore({dataDir,historyEntry:async id=>entries.get(id),imageSource:async image=>images.has(image.name)});
 await page.addInitScript(state=>{
  localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
  localStorage.setItem('lucifer-inspector-tab-v1','history');
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
  localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:'classic',loadingSkin:'classic',motion:'off',characterIcons:true}));
 },{...defaults(),prompt:'unchanged'});
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,params=Object.fromEntries(url.searchParams);
  const send=json=>route.fulfill({json});
  if(req.method()!=='GET')writes.push(path);
  if(path==='/api/picks'){
   try{return await send(await backend.request(req.method()==='GET'?params:req.postDataJSON(),req.method()));}
   catch(e){return route.fulfill({status:e.status||500,json:{error:{message:e.message,code:e.code}}});}
  }
  if(path.startsWith('/api/results/')||path.startsWith('/api/thumbnails/')){
   const name=path.split('/').at(-1);reads.push(name);
   return images.has(name)?route.fulfill({contentType:'image/png',body:images.get(name)}):route.fulfill({status:404});
  }
  if(path==='/api/generated-library')return send({items:params.cursor?items.slice(15):items.slice(0,15),nextCursor:params.cursor?null:'second'});
  if(path==='/api/generated-library/item')return send(items.find(row=>row.result_id===params.id&&row.image_index===Number(params.index)));
  if(path==='/api/history')return send({entries:[...entries.values()].slice(0,1)});
  if(path==='/api/status')return send({keyConfigured:true,generationJobs:true,opusBatch:true});
  if(path==='/api/models')return send({data:[{id:defaults().model}]});
  return send({entries:[],active:null,items:[],categories:[],pricingPolicy:'opus',calibrations:[]});
 });
 await page.goto('/');
 const bar=page.locator('.history-sidebar .pick-bar'),dialog=page.getByRole('dialog',{name:'本轮挑片'});
 await button(bar,'新建本轮挑片').click();
 await dialog.getByLabel('本轮名称').fill('潮汐');
 await button(dialog,'开始本轮').click();
 await button(dialog,'归入历史图').click();
 await button(dialog,'选本页可见图 · 15').click();
 await button(dialog,'下一页历史').click();
 await button(dialog,'选本页可见图 · 15').click();
 await button(dialog,'加入本轮 · 30 张').click();
 await expect(dialog.locator('.pick-stage')).toHaveAttribute('data-current-pick',key(1));
 return {backend,bar,dialog,errors,writes,items,images,reads};
}

test('T7: staged multiple pages, keyboard 30 to 13, filter, reload, reorder, save series and remove without delete',async({page},info)=>{
 const {backend,bar,dialog,errors,writes}=await mount(page,info);
 await button(dialog,'逐张挑片 · 30').focus();
 for(let i=1;i<=30;i++){
  if(i!==1)await page.keyboard.press('ArrowRight');
  if(keys.includes(i))await page.keyboard.press('2');
 }
 await expect(button(dialog,'入选清单 · 13')).toBeVisible();
 await expect.poll(async()=>(await backend.request()).session.order).toEqual(keys.map(key));
 await dialog.getByLabel('筛选挑片标记').selectOption('new');
 await expect(dialog.getByText('已选 13 张，当前筛选可见 0 张')).toBeVisible();
 await button(dialog,'关闭挑片').click();
 await expect(page.locator('.history-item')).toHaveCount(10);
 await button(bar,'全部').click();
 await expect(page.locator('.history-item')).toHaveCount(1);
 await page.reload();
 await button(bar,'挑片 · 13').click();
 await button(dialog,'入选清单 · 13').click();
 const rows=dialog.locator('[data-pick-key]');
 const order=keys.map(key);
 await expect(rows).toHaveCount(13);
 await button(dialog,'上移第 13 张').click();
 order.splice(11,0,order.pop());
 await expect.poll(()=>rows.evaluateAll(nodes=>nodes.map(n=>n.dataset.pickKey))).toEqual(order);
 await rows.nth(1).getByText('设为封面').click();
 await dialog.getByLabel('系列名称').fill('潮汐画廊');
 await button(dialog,'保存本地系列').click();
 await expect(dialog.getByLabel('系列名称')).toHaveValue('');
 await button(dialog,'移出第 1 张').click();
 await expect(rows).toHaveCount(12);
 await button(dialog,'会话').click();
 await button(dialog,'结束本轮').click();
 await button(dialog,'继续 潮汐').click();
 await expect(button(dialog,'入选清单 · 12')).toBeVisible();
 const {session}=await backend.request();
 expect(session.order).toEqual(order.slice(1));
 expect(session.series[0].order).toEqual(order);
 expect(session.series[0].cover).toBe(order[1]);
 expect([...new Set(writes)]).toEqual(['/api/picks']);expect(errors).toEqual([]);
});

test('repair position, shortcut scope, pinned comparison and filtered clean export',async({page},info)=>{
 const {backend,dialog,errors,writes,items,reads}=await mount(page,info);
 await button(dialog,'固定当前图').click();
 await expect(dialog.locator('.pick-stage')).toHaveAttribute('data-current-pick',key(2));
 await page.keyboard.press('ArrowLeft');
 await expect(dialog.locator('.pick-stage')).toHaveAttribute('data-current-pick',key(30));
 await button(dialog,'取消固定').click();
 await button(dialog,'待修').click();
 await button(dialog,'标出待修位置').click({position:{x:45,y:80}});
 await dialog.getByLabel('待修说明').pressSequentially('123');
 await button(dialog,'保存待修').click();
 await expect(button(dialog,'查看待修')).toBeVisible();
 expect((await backend.request()).session.images.at(-1).repair.note).toBe('123');
 await button(dialog,'逐张挑片 · 30').focus();
 await page.keyboard.press('Control+2');
 await page.keyboard.press('1');
 await expect(button(dialog,'1 暂留')).toHaveAttribute('aria-pressed','true');
 await button(dialog,'撤销挑片标记').click();
 await expect(button(dialog,'0 清除')).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('2');
 await dialog.getByLabel('当前图人工分级').selectOption('sfw');
 await page.keyboard.press('ArrowRight');
 await page.keyboard.press('2');
 await page.keyboard.press('ArrowRight');
 await page.keyboard.press('2');
 await dialog.getByLabel('当前图人工分级').selectOption('sfw');
 await button(dialog,'设为私密').click();
 await expect(button(dialog,'显示私密')).toBeVisible();
 await button(dialog,'入选清单 · 3').click();
 await button(dialog,'仅 SFW').click();
 await expect(dialog.locator('[data-pick-key]')).toHaveCount(1);
 reads.length=0;
 await button(dialog,'本机预览').click();
 await expect(dialog.locator('.pick-preview img')).toHaveCount(2);
 await button(dialog,'返回清单').click();
 await button(dialog,'按序导出分享包 · 1').click();
 const link=page.getByRole('link',{name:/下载/});
 const [download]=await Promise.all([page.waitForEvent('download'),link.click()]);
 const zip=unzipSync(await readFile(await download.path()));
 expect(Object.keys(zip)).toHaveLength(1);
 expect(new Set(reads)).toEqual(new Set([items.at(-1).filename]));
 expect([...new Set(writes)]).toEqual(['/api/picks']);expect(errors).toEqual([]);
});

test('mobile bottom bar is reachable, appending does not jump, missing originals keep their place',async({page},info)=>{
 const {backend,dialog,images,items,errors}=await mount(page,info);
 await page.setViewportSize({width:390,height:844});
 const first=dialog.locator('.pick-stage');
 await expect(first).toHaveAttribute('data-current-pick',key(1));
 await button(dialog,'入选').click();
 await expect(button(dialog,'入选清单 · 1')).toBeVisible();
 expect(await dialog.evaluate(node=>node.scrollWidth<=node.clientWidth&&node.scrollHeight<=node.clientHeight)).toBeTruthy();
 await expect(button(dialog,'下一张作品')).toBeInViewport();
 await page.screenshot({path:info.outputPath('mobile.png')});
 await page.setViewportSize({width:1400,height:900});
 await page.screenshot({path:info.outputPath('desktop.png')});
 const {activeId}=await backend.request();
 await backend.attach(activeId,{id:id(31),images:[{name:id(31)+'-1.png'}]});
 await page.evaluate(()=>{
  const channel=new BroadcastChannel('fx-pick-sessions-v1');
  channel.postMessage(1);channel.close();
 });
 await expect(button(dialog,'逐张挑片 · 31')).toBeVisible();
 await expect(first).toHaveAttribute('data-current-pick',key(1));
 await button(dialog,'关闭挑片').click();
 images.delete(items[0].filename);
 await button(page,'挑片 · 1').click();
 await expect(button(dialog,'逐张挑片 · 31')).toBeVisible();
 await expect(first).toHaveAttribute('data-current-pick',key(1));
 await expect(button(dialog,'重新定位')).toBeVisible();
 expect((await backend.request()).session.order).toEqual([key(1)]);
 expect(errors).toEqual([]);
});

test('a stale tab cannot overwrite another mark and receives the persisted state',async({page},info)=>{
 const {backend,dialog}=await mount(page,info);
 const {activeId,revision}=await backend.request();
 await backend.request({action:'patch',revision,sessionId:activeId,key:key(1),mark:'skip'},'POST');
 await button(dialog,'逐张挑片 · 30').focus();
 await page.keyboard.press('2');
 await expect(dialog.getByRole('alert')).toContainText('另一窗口');
 await expect(button(dialog,'3 略过')).toHaveAttribute('aria-pressed','true');
 expect((await backend.request()).session.order).toEqual([]);
 await button(dialog,'刷新挑片').click();
 await expect(dialog.getByRole('alert')).toHaveCount(0);
});

test.beforeEach(async({page})=>{
 await page.addInitScript(version=>{
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
 },RELEASE_NOTES.version);
});

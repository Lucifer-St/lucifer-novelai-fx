import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {withStudioMetadata} from '../server/png-metadata.mjs';
import {PNG} from 'pngjs';
import {defaults,buildRequest} from '../src/lib/request.mjs';

// Every /api route is mocked locally; these flows must never submit generation.
const png=color=>{const image=new PNG({width:64,height:96});image.data.fill(255);const rgb=Number.parseInt(color.slice(1),16);for(let i=0;i<image.data.length;i+=4){image.data[i]=rgb>>16;image.data[i+1]=(rgb>>8)&255;image.data[i+2]=rgb&255;}return PNG.sync.write(image);};
const colors=['#37647d','#7d3746','#467d37','#7d6a37','#37407d','#6d377d'];
const entry=i=>({id:'h-'+i,status:'success',action:'',createdAt:new Date(1791100000000-i*60000).toISOString(),prompt:'History '+i,durationMs:9000,requestUrl:'/api/results/h-'+i+'-request.json',rawUrl:'/api/results/raw.json',images:[{name:'h-'+i+'-1.png',url:'/api/results/h-'+i+'-1.png',width:64,height:96,savedToLibrary:i===1||i===4}]});
const GENERATION=/\/api\/(request|generate|jobs|batch|comparisons\/.*run|images)/;
const cards=[
 {id:'c1',kind:'snippet',title:'月光',category:'场景',text:'moonlit beach, {{silver hair}}, starry sky',notes:'',revision:1},
 {id:'c2',kind:'snippet',title:'海边',category:'场景',text:'seaside, waves',notes:'',revision:1},
 {id:'c3',kind:'snippet',title:'水彩',category:'画风',text:'watercolor, soft edges',notes:'备注',revision:1},
 {id:'c4',kind:'preset',title:'整套',category:'其他',text:'1girl, garden',notes:'',revision:1},
];

async function setup(page,{mobile=false}={}){
 const writes=[],errors=[];
 await page.addInitScript(version=>{localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');localStorage.setItem('lucifer-share-setup-seen-v1','true');},RELEASE_NOTES.version);
 await page.addInitScript(state=>{localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));localStorage.setItem('lucifer-inspector-tab-v1','history');localStorage.setItem('lucifer-tag-suggestions-v1','off');localStorage.setItem('lucifer-share-setup-seen-v1','true');localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:'classic',loadingSkin:'classic',motion:'off',characterIcons:true}));},{...defaults(),prompt:'keep my prompt'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>{const req=r.request(),u=new URL(req.url()),p=u.pathname,send=v=>r.fulfill({json:v});if(req.method()!=='GET')writes.push(p);
  const png_=p.match(/^\/api\/results\/h-(\d+)-1\.png$/);if(png_)return r.fulfill({status:200,contentType:'image/png',body:png(colors[Number(png_[1])%colors.length])});
  const rq=p.match(/^\/api\/results\/h-(\d+)-request\.json$/);if(rq)return send({payload:buildRequest({...defaults(),prompt:'History '+rq[1],seed:9000+Number(rq[1])})});
  if(p==='/api/status')return send({keyConfigured:true});if(p==='/api/settings')return send({tutorialComplete:true,beginner:false});if(p==='/api/models')return send({data:[{id:'nai-diffusion-5-full'}]});
  if(p==='/api/history')return send({entries:Array.from({length:6},(_,i)=>entry(i)),nextCursor:null});
  if(p==='/api/library/categories')return send({categories:['画风','角色','场景','服装','其他']});
  if(p==='/api/library')return send({entries:cards});
  return send({entries:[],categories:[],active:null,pricingPolicy:'opus',calibrations:[],phase:'idle'});});
 if(mobile)await page.setViewportSize({width:390,height:844});
 await page.goto('/');if(mobile)await page.locator('.mobile-tabs').getByRole('button',{name:'历史',exact:true}).click();
 await expect(page.locator('.history-item')).toHaveCount(6);return {writes,errors};
}
const selectedTitle=page=>page.locator('.history-item.selected').getAttribute('title');

test('arrow keys flip through history in newest-first order and keep the selection',async({page})=>{
 const f=await setup(page);await page.locator('.history-item').first().click();await expect(page.locator('.history-item').first()).toHaveAttribute('aria-pressed','true');
 await page.locator('.history-item').first().focus();
 await page.keyboard.press('ArrowDown');await expect.poll(()=>selectedTitle(page)).toBe('History 1');await expect(page.locator('.history-item').nth(1)).toBeFocused();
 await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');await expect.poll(()=>selectedTitle(page)).toBe('History 3');
 await page.keyboard.press('ArrowUp');await expect.poll(()=>selectedTitle(page)).toBe('History 2');
 await page.keyboard.press('End');await expect.poll(()=>selectedTitle(page)).toBe('History 5');await page.keyboard.press('ArrowDown');await expect.poll(()=>selectedTitle(page)).toBe('History 5');
 await page.keyboard.press('Home');await expect.poll(()=>selectedTitle(page)).toBe('History 0');
 await expect(page.getByAltText('生成结果 1')).toBeVisible();
 // Ordering is unchanged by keyboard navigation.
 expect(await page.locator('.history-item').evaluateAll(n=>n.map(x=>x.title))).toEqual(['History 0','History 1','History 2','History 3','History 4','History 5']);
 expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);expect(f.errors).toEqual([]);
});

test('saved-only filter is view-only and keeps the current selection',async({page})=>{
 const f=await setup(page);await page.locator('.history-item').nth(2).click();
 const filter=page.getByRole('button',{name:'仅已保存'});await filter.click();await expect(filter).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.history-item')).toHaveCount(2);await expect(page.locator('.history-saved-mark')).toHaveCount(2);
 await expect(page.getByText('当前查看的图片未保存')).toBeVisible();await expect(page.getByAltText('生成结果 1')).toBeVisible();
 await expect(page.locator('.history-sidebar .section-label')).toContainText('已保存 2 / 已载入 6');
 await page.reload();await expect(page.getByRole('button',{name:'仅已保存'})).toHaveAttribute('aria-pressed','true');await expect(page.locator('.history-item')).toHaveCount(2);
 await page.getByRole('button',{name:'仅已保存'}).click();await expect(page.locator('.history-item')).toHaveCount(6);
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('saved siblings keep original indices for click, arrow keys and quick actions; only previews use small images',async({page})=>{
 const f=await setup(page),id='1800000000000-abcde123',reads=[];
 const images=Array.from({length:5},(_,i)=>{
  const name=`${id}-${i+1}.png`;
  return {name,url:'/api/results/'+name,savedToLibrary:i>=1&&i<=3,deletedAt:i===1?'2026-12-01':undefined,seed:i===2?0:undefined};
 });
 const batch={...entry(0),id,images};
 await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copiedSeed=value;}}}));
 await page.route('**/api/**',route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/api/history')return route.fulfill({json:{entries:[batch],nextCursor:null}});
  if(p==='/api/generated-library')return route.fulfill({json:{items:[4,3].map(i=>({
   result_id:id,image_index:i,created_at:batch.createdAt,filename:images[i].name,url:images[i].url,hasFile:true,
  }))}});
  const index=images.findIndex(image=>p===image.url||p==='/api/thumbnails/'+image.name);
  if(index<0)return route.fallback();
  reads.push(p);
  if(index===3&&p.startsWith('/api/thumbnails/'))return route.fulfill({status:422,body:''});
  return route.fulfill({contentType:'image/png',body:png(colors[index])});
 });
 await page.reload();
 const cells=page.locator('.history-cell'),items=page.locator('.history-item'),filter=page.getByRole('button',{name:'仅已保存'});
 await expect(items).toHaveCount(1);await items.first().click();
 await expect(page.locator('.history-saved-mark')).toHaveCount(0);
 await filter.click();
 await expect(items).toHaveCount(2);
 await expect(page.getByText('当前查看的图片未保存')).toBeVisible();
 await expect(page.locator('.history-item.selected')).toHaveCount(0);
 await expect(items.first().locator('img')).toHaveAttribute('src','/api/thumbnails/'+images[2].name);
 await expect(items.first().locator('img')).toHaveAttribute('loading','lazy');
 await expect(items.last().locator('img')).toHaveAttribute('src',images[3].url);
 expect(reads.some(p=>p.endsWith(images[1].name))).toBe(false);
 await items.first().click();
 await expect(page.getByAltText('生成结果 3')).toHaveAttribute('src',images[2].url);
 await items.first().press('ArrowDown');
 await expect(page.getByAltText('生成结果 4')).toHaveAttribute('src',images[3].url);
 await expect(items.last()).toHaveAttribute('aria-pressed','true');
 await cells.last().hover();
 await cells.last().getByRole('button',{name:/复制 Seed/}).click();
 await expect(page.getByText(/没有可确认的独立 Seed/).first()).toBeVisible();
 expect(await page.evaluate(()=>window.copiedSeed)).toBeUndefined();
 await cells.first().hover();await cells.first().getByRole('button',{name:/复制 Seed/}).click();
 await expect.poll(()=>page.evaluate(()=>window.copiedSeed)).toBe('0');
 await filter.click();
 await expect(items.first()).toHaveAttribute('data-image-index','3');
 await expect(page.locator('.history-saved-mark')).toHaveCount(1);
 await page.getByRole('button',{name:'搜索图库',exact:true}).click();
 const thumbs=page.locator('.generated-library-thumb img');
 await expect(thumbs.first()).toHaveAttribute('src','/api/thumbnails/'+images[4].name);
 await expect(thumbs.last()).toHaveAttribute('src',images[3].url);
 expect(reads).not.toContain(images[4].url);
 await page.locator('.gl-card-open').first().click();
 await expect(page.locator('.gl-detail-preview img')).toHaveAttribute('src',images[4].url);
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('hover quick actions set img2img source, add a precise reference and copy the seed without generating',async({page,context})=>{
 await context.grantPermissions(['clipboard-read','clipboard-write']);
 const f=await setup(page),cell=page.locator('.history-cell').nth(3),quick=cell.locator('.history-quick');
 await expect(quick).toHaveCSS('opacity','0');await cell.hover();await expect(quick).toHaveCSS('opacity','1');
 await quick.getByRole('button',{name:/复制 Seed/}).click();await expect(page.getByText('已复制 Seed 9003。')).toBeVisible();
 expect(await page.evaluate(()=>navigator.clipboard.readText())).toBe('9003');
 await cell.hover();await quick.getByRole('button',{name:/精准参考/}).click();await expect(page.getByText('已添加精准参考，生成尺寸保持不变。')).toBeVisible();
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await page.locator('.history-cell').nth(1).hover();await page.locator('.history-cell').nth(1).getByRole('button',{name:/设为图生图底图/}).click();
 await expect(page.getByText('已设为图生图底图，尚未提交生成。')).toBeVisible();await expect(page.locator('.canvas-toolbar')).toContainText('图生图');
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('keep my prompt');
 expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);expect(f.errors).toEqual([]);
});

test('a history image read from the img2img input does not remain in the external file tray',async({page})=>{
 const {errors}=await setup(page);
 const cell=page.locator('.history-cell').nth(1);
 await cell.hover();
 await cell.getByRole('button',{name:/设为图生图底图/}).click();
 await page.getByRole('button',{name:'读取源图像参数'}).click();
 const dialog=page.getByRole('dialog',{name:'从图片继续创作'});
 await expect(dialog.getByAltText('准备导入的图片')).toBeVisible();
 await dialog.getByRole('button',{name:'取消',exact:true}).click();
 await page.getByRole('button',{name:'移除源图像'}).click();
 const open=page.getByRole('button',{name:'导入图片',exact:true});
 await expect(open).toHaveText('导入图片');
 await Promise.all([page.waitForEvent('filechooser'),open.click()]);
 await expect(dialog).toHaveCount(0);
 expect(errors).toEqual([]);
});

test('history can reuse an unselected recipe directly and undo without generating',async({page})=>{
 const f=await setup(page),prompt=page.getByLabel('正面提示词',{exact:true});
 await page.locator('.history-item').first().click();
 const reuse=page.locator('.history-cell').nth(1).getByRole('button',{name:/使用此图的生成参数/});
 await expect(reuse).toBeVisible();
 await reuse.click();
 await expect(prompt).toHaveValue('History 1');
 await expect(page.getByLabel('随机种子 Seed',{exact:true})).toHaveValue('9001');
 expect(await selectedTitle(page)).toBe('History 0');
 await page.getByRole('button',{name:'撤销应用',exact:true}).click();
 await expect(prompt).toHaveValue('keep my prompt');
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('history thumbnail drag keeps native links, reads the original and previews the saved sibling recipe',async({page})=>{
 const f=await setup(page),id='1800000000000-abcde123',reads=[];
 const images=Array.from({length:3},(_,i)=>({
  name:id+'-'+(i+1)+'.png',url:'/api/results/'+id+'-'+(i+1)+'.png',savedToLibrary:true,
 }));
 images[1].deletedAt='2026-12-01';
 images[2].seed=0;
 images[2].requestUrl='/api/results/sibling-request.json';
 const batch={...entry(0),id,images};
 await page.route('**/api/**',route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/api/history')return route.fulfill({json:{entries:[batch],nextCursor:null}});
  if(p==='/api/picks')return route.fulfill({json:{privateKeys:[id+':0']}});
  if(!p.startsWith('/api/results/')&&!p.startsWith('/api/thumbnails/'))return route.fallback();
  reads.push(p);
  if(p===images[2].requestUrl)return route.fulfill({json:buildRequest({...defaults(),prompt:'Visible sibling',seed:999,n:3})});
  if(p.endsWith('.png'))return route.fulfill({contentType:'image/png',body:png(colors[0])});
  return route.fallback();
 });
 await page.reload();
 await page.getByRole('button',{name:'仅已保存'}).click();
 const thumb=page.locator('.history-thumbnail img'),prompt=page.getByLabel('正面提示词',{exact:true});
 await expect(thumb).toHaveAttribute('src','/api/thumbnails/'+images[2].name);
 await page.evaluate(()=>document.addEventListener('dragstart',event=>{
  const data=event.dataTransfer;
  window.nativeDrag={prevented:event.defaultPrevented,link:data.getData('text/uri-list'),download:data.getData('DownloadURL'),
   text:Array.from(data.types,type=>data.getData(type)).join(' ')};
 },{once:true}));
 await thumb.dragTo(prompt);
 const dialog=page.getByRole('dialog',{name:'从图片继续创作'});
 await expect(dialog).toContainText('本机历史请求');
 await expect(dialog).toContainText('Visible sibling');
 await expect(prompt).toHaveValue('keep my prompt');
 const transfer=await page.evaluate(()=>window.nativeDrag);
 expect(transfer.prevented).toBe(false);
 expect(transfer.link).toBe(new URL(images[2].url,page.url()).href);
 expect(transfer.download).toContain(images[2].url);
 expect(transfer.text).not.toMatch(/request\.json|Visible sibling/);
 expect(reads).toContain(images[2].url);
 expect(reads).toContain(images[2].requestUrl);
 expect(reads).not.toContain(batch.requestUrl);
 expect(reads).not.toContain(images[0].url);
 await dialog.getByRole('checkbox',{name:/^种子/}).check();
 await dialog.getByRole('button',{name:'导入所选参数',exact:true}).click();
 await expect(prompt).toHaveValue('Visible sibling');
 await expect(page.getByLabel('随机种子 Seed',{exact:true})).toHaveValue('0');
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('library shows used categories first with counts, folds empty ones and previews card text',async({page})=>{
 const f=await setup(page);await page.getByRole('button',{name:'卡片 / 预设',exact:true}).click();
 const pills=page.locator('.category-pills');await expect(page.locator('.library-card')).toHaveCount(3);
 expect(await pills.locator('button[aria-pressed]').evaluateAll(n=>n.map(b=>b.textContent))).toEqual(['全部3','场景2','画风1']);
 await pills.getByRole('button',{name:/^场景/}).click();await expect(page.locator('.library-card')).toHaveCount(2);
 await pills.getByRole('button',{name:/^更多/}).click();await expect(pills.getByRole('button',{name:/^角色/})).toBeVisible();await pills.getByRole('button',{name:/^角色/}).click();await expect(page.locator('.library-card')).toHaveCount(0);
 await pills.getByRole('button',{name:/^全部/}).click();
 const preview=page.locator('.library-card',{hasText:'月光'}).locator('.library-card-preview');await expect(preview).toHaveText('moonlit beach, {{silver hair}}, starry sky');
 await expect(page.locator('.library-card',{hasText:'月光'}).locator('.library-card-meta')).toHaveText('3 段 · 42 字');
 await expect(page.locator('.library-card',{hasText:'水彩'}).locator('.library-card-meta')).toContainText('有备注');
 await page.getByRole('button',{name:'完整预设',exact:true}).click();await expect.poll(()=>pills.locator('button[aria-pressed]').evaluateAll(n=>n.map(b=>b.textContent))).toEqual(['全部1','其他1']);
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('mobile keeps quick actions reachable and keyboard flipping does not leave the history tab',async({page})=>{
 const f=await setup(page,{mobile:true});await expect(page.locator('.history-cell').first().locator('.history-quick')).toHaveCSS('opacity',/0|1/);
 await page.locator('.history-item').first().focus();await page.keyboard.press('ArrowDown');await expect.poll(()=>selectedTitle(page)).toBe('History 1');await expect(page.locator('.history-item').nth(1)).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('library import previews before writing, can be cancelled and keeps conflicts local',async({page})=>{
 const f=await setup(page),requests=[];
 const summary={added:1,skipped:2,conflicts:1};
 const bundle={entries:cards};
 await page.route('**/api/library/import**',route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  requests.push({path,body:req.postDataJSON()});
  return route.fulfill({json:path.endsWith('/preview')?summary:{...summary,entries:[cards[0]]}});
 });
 await page.getByRole('button',{name:'卡片 / 预设',exact:true}).click();
 const choose=()=>page.locator('.library-toolbar input[type=file]').setInputFiles({
  name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle)),
 });
 await choose();
 const preview=page.getByRole('region',{name:'资料库导入预览'});
 await expect(preview).toContainText('同 ID 冲突保留本地 1 条');
 await preview.getByRole('button',{name:'取消导入'}).click();
 await expect(preview).toHaveCount(0);
 expect(requests).toEqual([{path:'/api/library/import/preview',body:bundle}]);
 await choose();
 await preview.getByRole('button',{name:'确认导入新增条目'}).click();
 await expect(page.locator('.library-workspace')).toContainText('实际新增 1 条，跳过 2 条，冲突保留 1 条');
 expect(requests.map(r=>r.path)).toEqual(['/api/library/import/preview','/api/library/import/preview','/api/library/import']);
 expect(requests.at(-1).body).toEqual(bundle);
 expect(f.writes).toEqual([]);expect(f.errors).toEqual([]);
});

test('drag an unselected legacy thumbnail onto the source area and use its embedded seed only',async({page})=>{
 const f=await setup(page);
 const id='1800000000000-abcdef10';
 const image={name:id+'-1.png',url:'/api/results/'+id+'-1.png'};
 const legacy={...entry(1),id,images:[image],requestUrl:null};
 const original=withStudioMetadata(png(colors[2]),{input:'older picture',parameters:{seed:0,steps:23}});
 const reads=[];
 await page.route('**/api/**',route=>{
  const p=new URL(route.request().url()).pathname;
  if(p==='/api/history')return route.fulfill({json:{entries:[entry(0),legacy]}});
  if(p==='/api/thumbnails/'+image.name)return route.fulfill({contentType:'image/png',body:png(colors[1])});
  if(p===image.url){reads.push(p);return route.fulfill({contentType:'image/png',body:original});}
  return route.fallback();
 });
 await page.reload();
 const main=page.locator('.history-item[data-history-id="h-0"]').locator('..');
 await main.hover();
 await main.getByRole('button',{name:/设为图生图底图/}).click();
 const thumb=page.locator('.history-item[data-history-id="'+id+'"] img');
 const input=page.locator('.source-workspace .image-input').first();
 await thumb.dragTo(input);
 const dialog=page.getByRole('dialog',{name:'从图片继续创作'});
 await expect(dialog.locator('.inspect-summary')).toHaveText('older picture');
 await dialog.getByRole('button',{name:'取消',exact:true}).click();
 const seedButton=page.getByRole('button',{name:/使用此图的种子/}).nth(1);
 await expect(seedButton).toBeVisible();
 await seedButton.click();
 await expect(page.getByLabel('随机种子 Seed',{exact:true})).toHaveValue('0');
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('keep my prompt');
 expect(reads.length).toBeGreaterThan(0);
 expect(f.errors).toEqual([]);
 expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);
});

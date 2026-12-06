import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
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
 await page.addInitScript(version=>{localStorage.setItem('lucifer-share-release-seen-v1',version);localStorage.setItem('lucifer-share-setup-seen-v1','true');},RELEASE_NOTES.version);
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

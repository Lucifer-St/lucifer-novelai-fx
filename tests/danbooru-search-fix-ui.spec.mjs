import {test,expect} from '@playwright/test';import {mkdir} from 'node:fs/promises';import path from 'node:path';
import {studioFixture} from './fixtures/studio.mjs';import {defaults} from '../src/lib/request.mjs';import pkg from '../package.json' with {type:'json'};
const evidence='.local/danbooru-search-20260929/ui';
async function setup(page,{skin='classic',policy='opus'}={}){
 let cleanup;const queries=[],errors=[];
 const fixture=await studioFixture({after:fn=>cleanup=fn},{distDir:process.env.FX_TEST_DIST_DIR||path.resolve('.local/danbooru-search-20260929/dist'),fetchImpl:async(url,init)=>{
  if(new URL(url).hostname==='danbooru.donmai.us'){const q=new URL(url).searchParams.get('tags');queries.push(q);if(q.includes('1girl 1boy')&&q.includes('order:'))return Response.json({error:'PostQuery::TagLimitError'},{status:422});return Response.json([{id:123,rating:'g',file_ext:'png',tag_string_general:'1girl 1boy'}]);}
  if(init.method!=='GET')throw Error('Unexpected generation');return Response.json({data:[{id:'nai-diffusion-5-full'}]});
 }});
 await fixture.request('/api/anlas',{action:'pricingPolicy',value:policy});
 await page.addInitScript(({version,state,skin})=>{localStorage.setItem('lucifer-share-release-seen-v1',version);localStorage.setItem('lucifer-share-setup-seen-v1','true');localStorage.setItem('lucifer-share-auto-update-check-v1','off');localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:skin,loadingSkin:'classic'}));},{version:pkg.version,state:{...defaults(),prompt:'test garden',seed:42,width:1024,height:1024,steps:28},skin});
 page.on('pageerror',e=>errors.push(e.message));await page.goto(fixture.base);await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();await mkdir(evidence,{recursive:true});return {fixture,queries,errors,cleanup};
}
for(const mobile of [false,true])test(`Chinese boy completion survives IME, chooses English and sends an actual two-tag query (${mobile})`,async({page})=>{
 const c=await setup(page,{skin:mobile?'precure-days':'classic'});try{
  if(mobile)await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'D站图库',exact:true}).click();await expect(page.getByRole('button',{name:'查看图片 #123',exact:true})).toBeVisible();await page.waitForTimeout(550);
  const input=page.getByLabel('Danbooru 搜索标签');await input.focus();
  await input.evaluate(el=>{el.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true,data:''}));Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'男孩');el.dispatchEvent(new InputEvent('input',{bubbles:true,data:'男孩',isComposing:true,inputType:'insertCompositionText'}));});
  await expect(input).toHaveAttribute('aria-expanded','false');await input.dispatchEvent('compositionend',{data:'男孩'});
  const boy=page.locator('.danbooru-completion [role=option]').filter({hasText:/^1boy/}).first();await expect(boy).toBeVisible();await page.screenshot({path:evidence+`/boy-${mobile}.png`});await boy.click();await expect(input).toHaveValue('1boy');expect(c.queries).toHaveLength(1);
  await input.fill('1girl,1boy');await page.locator('.danbooru-search-row').getByRole('button',{name:'搜索',exact:true}).click();await expect.poll(()=>c.queries.at(-1)).toBe('1girl 1boy rating:g');await expect(input).toHaveValue('1girl 1boy');await expect(page.getByRole('button',{name:'查看图片 #123',exact:true})).toBeVisible();
  await page.waitForTimeout(550);await page.getByLabel('Danbooru 排序').selectOption('score');await expect(page.getByRole('alert')).toContainText('排序占 1 项');await page.getByRole('button',{name:'改按最新排序',exact:true}).click();await expect(page.getByRole('button',{name:'查看图片 #123',exact:true})).toBeVisible();
  await input.fill('男孩');await page.locator('.danbooru-search-row').getByRole('button',{name:'搜索',exact:true}).click();await expect(page.getByRole('alert')).toContainText('选择英文标签');expect(c.queries.some(q=>q.includes('男孩'))).toBe(false);await input.focus();await expect(boy).toBeVisible();expect(c.errors).toEqual([]);
 }finally{await c.cleanup();}
});
test('missing Chinese match is visible and can be reopened with the keyboard',async({page})=>{
 const c=await setup(page);try{await page.getByRole('button',{name:'D站图库',exact:true}).click();const input=page.getByLabel('Danbooru 搜索标签');await input.fill('不存在的猫猫星球词语');await expect(page.locator('.danbooru-completion')).toContainText('暂未收录');await input.press('Escape');await expect(input).toHaveAttribute('aria-expanded','false');await input.press('ArrowDown');await expect(page.locator('.danbooru-completion')).toContainText('暂未收录');expect(c.errors).toEqual([]);}finally{await c.cleanup();}
});
test('failed local lexicon is reported and a new focus retries without a remote tag request',async({page})=>{
 const c=await setup(page);try{await page.route('**/tag-data/danbooru.json',r=>r.fulfill({status:503,body:'fixture unavailable'}));await page.getByRole('button',{name:'D站图库',exact:true}).click();const input=page.getByLabel('Danbooru 搜索标签');await input.fill('男孩');await expect(page.locator('.danbooru-completion')).toContainText('词库读取失败');await input.press('Tab');await page.unroute('**/tag-data/danbooru.json');await input.focus();await expect(page.locator('.danbooru-completion [role=option]').filter({hasText:/^1boy/}).first()).toBeVisible();expect(c.queries).toHaveLength(1);expect(c.errors).toEqual([]);}finally{await c.cleanup();}
});

test('detail tag actions, spaced phrases and Enter versus Tab',async({page})=>{
 const c=await setup(page);
 try{
  await page.getByRole('button',{name:'D站图库',exact:true}).click();
  const item=page.getByRole('button',{name:'查看图片 #123',exact:true});
  const input=page.getByLabel('Danbooru 搜索标签');
  await item.click();
  await page.getByRole('button',{name:'1girl',exact:true}).click();
  await page.getByRole('button',{name:'加入搜索框',exact:true}).click();
  await expect(input).toHaveValue('1girl');
  await input.fill('sunna (zenless zone zero), white background');
  await page.waitForTimeout(550);
  await input.press('Enter');
  await expect.poll(()=>c.queries.at(-1)).toBe('sunna_(zenless_zone_zero) white_background rating:g');
  await item.click();
  await page.getByRole('button',{name:'1boy',exact:true}).click();
  await page.waitForTimeout(550);
  await page.getByRole('button',{name:'搜索此标签',exact:true}).click();
  await expect.poll(()=>c.queries.at(-1)).toBe('1boy rating:g');
  await input.fill('white_backg');
  await expect(page.locator('.danbooru-completion [role=option]').first()).toBeVisible();
  await page.waitForTimeout(550);
  await input.press('Enter');
  await expect.poll(()=>c.queries.at(-1)).toBe('white_backg rating:g');
  await input.fill('sunna_');
  const first=page.locator('.danbooru-completion [role=option]').first();
  await expect(first).toBeVisible();
  const value=await first.locator('strong').innerText(),calls=c.queries.length;
  await input.press('Tab');
  await expect(input).toHaveValue(value);
  expect(c.queries).toHaveLength(calls);
 }finally{await c.cleanup();}
});

for (const width of [1440,390]) test('search history restores pages, filters and drops the forward branch at '+width, async({page})=>{
 const c=await setup(page);
 try{
  await page.setViewportSize({width,height:900});
  await page.route('**/api/danbooru/posts?*',route=>{
   const q=new URL(route.request().url()).searchParams;
   const id=(q.get('q')==='sky'?200:q.get('q')==='forest'?300:100)+Number(q.get('page'));
   return route.fulfill({json:{posts:[{id,rating:'g',tags:{general:['sky']}}],hasMore:true,page:Number(q.get('page'))}});
  });
  await page.getByRole('button',{name:'D站图库',exact:true}).click();
  const back=page.getByRole('button',{name:'上一次搜索结果',exact:true});
  const forward=page.getByRole('button',{name:'下一次搜索结果',exact:true});
  const input=page.getByLabel('Danbooru 搜索标签');
  await expect(back).toHaveAttribute('title','上一次搜索结果');
  await expect(forward).toHaveAttribute('title','下一次搜索结果');
  await expect(back).toBeDisabled();
  await page.getByRole('button',{name:'下一页',exact:true}).click();
  await page.getByRole('button',{name:'查看图片 #102'}).click();
  await page.getByRole('button',{name:'sky',exact:true}).click();
  await page.getByRole('button',{name:'搜索此标签'}).click();
  await expect(page.getByRole('button',{name:'查看图片 #201'})).toBeVisible();
  const period=page.getByLabel('Danbooru 上传时间');await period.selectOption('week');
  await back.click();await expect(period).toHaveValue('all');
  await back.click();await expect(page.getByRole('button',{name:'查看图片 #102'})).toBeVisible();
  await forward.click();await expect(input).toHaveValue('sky');
  await forward.click();await expect(period).toHaveValue('week');
  await back.click();await input.fill('forest');await input.press('Enter');
  await expect(page.getByRole('button',{name:'查看图片 #301'})).toBeVisible();
  await expect(forward).toBeDisabled();
 }finally{await c.cleanup();}
});

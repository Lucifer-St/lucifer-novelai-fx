import {test,expect} from '@playwright/test';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';
import {defaults} from '../src/lib/request.mjs';
test.beforeEach(async ({page})=>{
  await page.addInitScript(version=>{
    if(window!==window.top)return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('lucifer-share-auto-update-check-v1','off');
    localStorage.setItem('lucifer-share-release-seen-v1',version);
  },RELEASE_CONFIG.version);
});

async function setup(page,{handler,state={}}={}){
 const calls=[],errors=[],requests=[],library=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
 await page.addInitScript(s=>localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state:s})),{...defaults(),prompt:'',negative:'',...state});
 await page.route('**/api/**',async r=>{const p=new URL(r.request().url()).pathname,method=r.request().method(),body=r.request().postDataJSON()||{};calls.push({p,method,body});
  if(p==='/api/settings')return r.fulfill({json:{tutorialComplete:true,beginner:false}});
  if(p==='/api/status')return r.fulfill({json:{keyConfigured:true}});
  if(p==='/api/models')return r.fulfill({json:{data:[{id:'nai-diffusion-5-full'}]}});
  if(p==='/api/history')return r.fulfill({json:{entries:[]}});
  if(p==='/api/anlas')return r.fulfill({json:{pricingPolicy:'opus',calibrations:[]}});
  if(p==='/api/comparisons')return r.fulfill({json:{entries:[],active:null}});
  if(p==='/api/library'){if(method==='POST'){const e={...body,id:crypto.randomUUID(),revision:1};library.push(e);return r.fulfill({json:e});}return r.fulfill({json:{entries:library}});}
  if(p==='/api/library/categories')return r.fulfill({json:{categories:['画风','角色','其他']}});
  if(p==='/api/tags')return handler?handler(r,body):r.fulfill({json:{tags:[{tag:'blue hair',confidence:.75},{tag:'blue eyes',confidence:.6}]}});
  return r.fulfill({status:418,json:{error:{message:'Unexpected '+p}}});
 });await page.goto('/');await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();return {calls,errors,requests,library};
}
const positive=p=>p.getByLabel('正面提示词',{exact:true});
const option=(p,tag)=>p.locator('.tag-options .tag-option').filter({has:p.locator('strong').getByText(tag,{exact:true})});
async function caret(input,pos){await input.focus();await input.evaluate((el,p)=>el.setSelectionRange(p,p),pos);await input.press('ArrowLeft');await input.press('ArrowRight');}
test('Chinese candidates use bundled and personal meanings, refresh on edit, and insert only on choice',async({page})=>{
 await page.route('**/glossary/zh-cn.json',r=>r.fulfill({json:{version:1,license:'CC0-1.0',terms:{'long hair':'长发','silver hair':'银发'}}}));
 const ctx=await setup(page);const input=positive(page);
 await input.fill('1.2::长发::, sky');await caret(input,7);
  await expect(option(page,'long hair')).toContainText('中文 · 长发');await expect(option(page,'long hair')).toContainText('基础词典');await expect(option(page,'long hair').locator('span small')).toBeVisible();
 await expect(input).toHaveValue('1.2::长发::, sky');
 await input.press('Tab');await expect(input).toHaveValue('1.2::long hair::, sky');
 await input.press('Control+z');await expect(input).toHaveValue('1.2::长发::, sky');
 await input.fill('银发');await expect(option(page,'silver hair')).toContainText('中文 · 银发');
 await page.evaluate(()=>{localStorage.setItem('lucifer-zh-glossary-v1',JSON.stringify({'silver hair':'亮银发'}));window.dispatchEvent(new Event('lucifer-zh-glossary-changed'));});
 await expect(option(page,'silver hair')).toHaveCount(0);
 await input.fill('亮银发');await expect(option(page,'silver hair')).toContainText('我的词典');await expect(option(page,'silver hair')).toContainText('中文 · 亮银发');
 expect(ctx.calls.some(c=>c.p==='/api/tags'||c.p==='/api/request')).toBe(false);expect(ctx.errors).toEqual([]);
});
test('suggestions are lazy and never submit a remote tag; weighted completion and undo preserve the surrounding prompt',async({page})=>{
 const ctx=await setup(page);await expect(page.getByLabel('标签建议模式')).toHaveValue('local');expect(ctx.requests.some(u=>/tag-(client|worker)|tag-data/.test(u))).toBe(false);expect(ctx.calls.some(c=>c.p==='/api/tags')).toBe(false);
 const input=positive(page),text='private garden, 1.25::blue h::, quiet lake';await input.fill(text);await caret(input,text.indexOf('::, quiet'));await expect(option(page,'blue hair')).toBeVisible();
 expect(ctx.calls.filter(c=>c.p==='/api/tags').map(c=>c.body.prompt)).toEqual([]);const before=await page.locator('.prompt-editor').boundingBox();await input.press('Tab');await expect(input).toHaveValue('private garden, 1.25::blue hair::, quiet lake');await expect(input).toBeFocused();await expect(page.locator('.tag-suggestions')).toHaveCount(0);expect(await page.locator('.prompt-editor').boundingBox()).toEqual(before);await input.press('Control+z');await expect(input).toHaveValue(text);expect(ctx.errors).toEqual([]);
});
test('real local lexicon supplies aliases and artist tags while offline; mode off is persistent',async({page})=>{
 const ctx=await setup(page,{handler:r=>r.fulfill({status:503,json:{error:{message:'fixture offline'}}})});await positive(page).fill('blue h');await expect(option(page,'blue hair')).toBeVisible();
 await page.getByLabel('标签建议模式').selectOption('local');await positive(page).fill('sole female');await expect(page.getByRole('option',{name:/1girl/})).toBeVisible();await positive(page).fill('artist:rit');await expect(page.getByRole('listbox',{name:'候选标签'}).getByRole('option').first()).toContainText('artist:');await positive(page).press('Tab');await expect(positive(page)).toHaveValue(/^artist:/);
 expect(ctx.calls.filter(c=>c.p==='/api/tags')).toHaveLength(0);await page.getByLabel('开启关联词建议',{exact:false}).uncheck();await positive(page).fill('blue hair');await page.waitForTimeout(420);await expect(page.locator('.tag-suggestions')).toHaveCount(0);await page.reload();await expect(page.getByLabel('开启关联词建议',{exact:false})).not.toBeChecked();await page.getByLabel('开启关联词建议',{exact:false}).check();await expect(page.getByLabel('标签建议模式')).toHaveValue('local');expect(ctx.errors).toEqual([]);
});
test('legacy hybrid preferences migrate to local and forced refresh never invokes the gateway',async({page})=>{
 await page.addInitScript(()=>{localStorage.setItem('lucifer-tag-suggestions-v1','hybrid');localStorage.setItem('lucifer-tag-suggestion-source-v1','hybrid');});
 const ctx=await setup(page);await expect(page.getByLabel('标签建议模式')).toHaveValue('local');
 await positive(page).fill('blue h');await expect(option(page,'blue hair')).toBeVisible();
 await positive(page).press('Escape');await positive(page).press('Control+Space');await expect(option(page,'blue hair')).toBeVisible();
 await page.reload();await expect(page.getByLabel('标签建议模式')).toHaveValue('local');
 expect(await page.evaluate(()=>localStorage.getItem('lucifer-tag-suggestions-v1'))).toBe('local');
 expect(await page.evaluate(()=>localStorage.getItem('lucifer-tag-suggestion-source-v1'))).toBe('local');
 expect(ctx.calls.filter(c=>c.p==='/api/tags')).toHaveLength(0);expect(ctx.errors).toEqual([]);
});
test('IME, Enter, Esc and weight shortcuts retain their native meanings',async({page})=>{
 const ctx=await setup(page),input=positive(page);await input.focus();await input.dispatchEvent('compositionstart',{data:''});await input.fill('blue');await page.waitForTimeout(450);expect(ctx.calls.filter(c=>c.p==='/api/tags')).toHaveLength(0);await input.dispatchEvent('compositionend',{data:'blue'});await expect(option(page,'blue hair')).toBeVisible();
 await input.press('Enter');await expect(input).toHaveValue('blue\n');await expect(page.locator('.tag-suggestions')).toHaveCount(0);await input.fill('1.2::blue h::');await caret(input,10);await expect(page.locator('.tag-suggestions')).toBeVisible();await input.press('Control+ArrowUp');await expect(input).toHaveValue('1.25::blue h::');await input.press('Control+z');await expect(input).toHaveValue('1.2::blue h::');
 await input.fill('blue');await expect(page.locator('.tag-suggestions')).toBeVisible();await input.press('Escape');await expect(page.locator('.tag-suggestions')).toHaveCount(0);expect(ctx.calls.some(c=>c.p==='/api/request')).toBe(false);expect(ctx.errors).toEqual([]);
});
test('negative and character editors use the same suggestions without leaking across variant or tab changes',async({page})=>{
 const ctx=await setup(page,{state:{characters:[{id:'role-one',prompt:'',negative:'',x:.5,y:.5,enabled:true}]}});await page.getByRole('tab',{name:'负面 Undesired Content',exact:true}).click();await page.getByLabel('负面提示词',{exact:true}).fill('blue');await expect(option(page,'blue hair')).toBeVisible();await page.getByRole('tab',{name:/角色/}).click();await expect(page.locator('.tag-suggestions')).toHaveCount(0);
 const role=page.getByLabel('角色 1 正面提示词',{exact:true});await role.fill('blue');await expect(option(page,'blue hair')).toBeVisible();await option(page,'blue hair').click();await expect(role).toHaveValue('blue hair');await page.getByRole('tablist',{name:'角色 1 正负面提示词',exact:true}).getByRole('tab',{name:/负面/}).click();const negative=page.getByLabel('角色 1 负面提示词',{exact:true});await negative.fill('blue');await expect(option(page,'blue hair')).toBeVisible();await option(page,'blue eyes').click();await expect(negative).toHaveValue('blue eyes');await expect(role).toHaveValue('blue hair');await page.getByRole('tablist',{name:'角色 1 正负面提示词',exact:true}).getByRole('tab',{name:/正面/}).click();
 await page.getByLabel('开启 A/B/C 对照').check();await page.locator('.variant-tabs button').filter({hasText:/^B/}).click();await role.fill('blue h');await expect(page.locator('.tag-suggestions')).toBeVisible();await page.locator('.variant-tabs button').filter({hasText:/^A$/}).click();await expect(page.locator('.tag-suggestions')).toHaveCount(0);await expect(role).toHaveValue('blue hair');expect(ctx.errors).toEqual([]);
});
test('desktop and mobile candidates stay within the prompt column and keep the large editor unchanged',async({page})=>{
 const ctx=await setup(page),input=positive(page);const editor=await page.locator('.prompt-editor').boundingBox(),canvas=await page.locator('.canvas-column').boundingBox();await input.fill('blue');await expect(option(page,'blue hair')).toBeVisible();let box=await page.locator('.tag-suggestions').boundingBox();expect(box.x+box.width).toBeLessThan(canvas.x);expect(await page.locator('.prompt-editor').boundingBox()).toEqual(editor);await page.screenshot({path:test.info().outputPath('desktop.png')});
 await page.setViewportSize({width:390,height:844});
 // Wait for a distinct result before returning to blue, so the desktop
 // result cannot satisfy this check while the mobile query is pending.
 await input.fill('long h');
 await expect(option(page,'long hair')).toBeVisible();
 await input.fill('blue');
 await expect(option(page,'blue hair')).toBeVisible();
 await page.locator('#main-tag-suggestions').evaluate(el=>el.scrollIntoView({block:'center'}));
 box=await page.locator('.tag-suggestions').boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);expect(box.y+box.height).toBeLessThanOrEqual((await page.locator('.generate-dock').boundingBox()).y);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);await page.screenshot({path:test.info().outputPath('mobile.png')});await option(page,'blue hair').click();await expect(input).toHaveValue('blue hair');expect(ctx.errors).toEqual([]);
});

test('completion within a card keeps its removable span and native undo intact',async({page})=>{
 const ctx=await setup(page,{state:{prompt:'prefix, blue h, suffix',promptCards:[{instanceId:'card-span',presetId:'card-source',title:'蓝发',category:'角色',text:'blue h',start:8,end:14,detached:false}]}}),input=positive(page);
 await caret(input,14);await expect(option(page,'blue hair')).toBeVisible();await input.press('Tab');await expect(input).toHaveValue('prefix, blue hair, suffix');await page.getByLabel('移除卡片 蓝发',{exact:true}).click();await expect(input).toHaveValue('prefix, blue hair, suffix');await page.getByRole('button',{name:'移除卡片和改写文字'}).click();await expect(input).toHaveValue('prefix, , suffix');await input.press('Control+z');await expect(input).toHaveValue('prefix, blue hair, suffix');await expect(page.getByLabel('编辑已用卡片 蓝发')).toBeVisible();expect(ctx.errors).toEqual([]);
});

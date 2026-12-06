import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {defaults} from '../src/lib/request.mjs';
// Prompt editor keyboard/focus/feedback polish. Every /api route is mocked; no generation is possible.
const card={id:'kb-fixture',title:'Watercolor',text:'watercolor',kind:'style',revision:1};
async function setup(page,{suggestions='off'}={}){
 const errors=[],calls=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(version=>{localStorage.setItem('lucifer-share-release-seen-v1',version);localStorage.setItem('lucifer-share-setup-seen-v1','true');},RELEASE_NOTES.version);
 await page.addInitScript(({state,suggestions})=>{localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));localStorage.setItem('lucifer-tag-suggestions-v1',suggestions);},{suggestions,state:{...defaults(),prompt:'blue sky, garden',negative:'blur',seed:42}});
 await page.route('**/api/**',route=>{const p=new URL(route.request().url()).pathname;calls.push({p,method:route.request().method()});return route.fulfill({json:p==='/api/status'?{keyConfigured:true}:p==='/api/models'?{data:[{id:'nai-diffusion-5-full'}]}:p==='/api/library'?{entries:[card]}:{entries:[],active:null,available:false}});});
 await page.goto('/');await expect(page.getByLabel('正面提示词',{exact:true})).toBeVisible();return{errors,calls};
}
const noPaid=calls=>expect(calls.some(c=>c.method==='POST'&&/request|generation-jobs|batch|comparisons/.test(c.p))).toBe(false);

test('weight shortcut shows a transient status and keeps native undo',async({page},info)=>{
 const f=await setup(page),positive=page.getByLabel('正面提示词',{exact:true});
 await positive.focus();await positive.evaluate(el=>el.setSelectionRange(0,4));
 const editor=page.locator('.prompt-content>.prompt-editor');
 expect(await editor.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('solid');
 await positive.press('Control+ArrowUp');await expect(positive).toHaveValue('1.05::blue:: sky, garden');
 const note=page.locator('#positive-panel .prompt-weight-note');
 await expect(note).toHaveText('权重 1.05 · 强调 · 已包裹选区');await expect(note).toHaveAttribute('aria-live','polite');expect(await editor.getByRole('status').count()).toBe(0);
 expect(await note.evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');

 await positive.press('Control+ArrowDown');await positive.press('Control+ArrowDown');await expect(positive).toHaveValue('0.95::blue:: sky, garden');await expect(note).toHaveText('权重 0.95 · 弱化');
 await expect(note).toHaveText('',{timeout:3000});
 await positive.press('Control+z');await positive.press('Control+z');await positive.press('Control+z');await expect(positive).toHaveValue('blue sky, garden');
 await page.getByRole('tab',{name:/负面/}).first().focus();
 expect(await editor.evaluate(el=>getComputedStyle(el).outlineStyle)).toBe('none');
 expect(f.errors).toEqual([]);noPaid(f.calls);
});

test('prompt tabs keep roving keyboard focus inside the editor frame',async({page})=>{
 const f=await setup(page),tab=page.getByRole('tab',{name:'正面 Prompt',exact:true});
 await tab.focus();await page.keyboard.press('ArrowRight');
 const neg=page.getByRole('tab',{name:'负面 Undesired Content',exact:true});await expect(neg).toBeFocused();await expect(neg).toHaveAttribute('aria-selected','true');
 expect(await neg.evaluate(el=>getComputedStyle(el).outlineOffset)).toBe('-2px');
 await page.keyboard.press('Home');await expect(tab).toBeFocused();await expect(tab).toHaveAttribute('aria-selected','true');
 expect(f.errors).toEqual([]);noPaid(f.calls);
});

test('quick cards close with Escape and return focus to the toggle',async({page})=>{
 const f=await setup(page),toggle=page.getByRole('button',{name:'添加卡片'}).first();
 await toggle.click();const quick=page.getByRole('region',{name:'快捷卡片'});await expect(quick).toBeVisible();
 await page.getByRole('button',{name:'筛选常用卡片'}).click();const search=page.getByLabel('搜索快捷卡片');await expect(search).toBeFocused();
 await search.fill('water');await search.press('Escape');await expect(search).toHaveValue('');await expect(quick).toBeVisible();
 await search.press('Escape');await expect(quick).toHaveCount(0);await expect(page.getByRole('button',{name:'添加卡片'}).first()).toBeFocused();
 await page.getByRole('button',{name:'添加卡片'}).first().click();await page.getByRole('button',{name:'关闭快捷卡片'}).click();await expect(page.getByRole('button',{name:'添加卡片'}).first()).toBeFocused();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('blue sky, garden');
 expect(f.errors).toEqual([]);noPaid(f.calls);
});

test('keyboard-active tag suggestion is distinct from hover',async({page})=>{
 const f=await setup(page,{suggestions:'local'}),positive=page.getByLabel('正面提示词',{exact:true});
 await positive.fill('blue');const box=page.locator('.tag-suggestions');await expect(box).toBeVisible();
 const options=page.locator('.tag-option');await expect(options.nth(1)).toBeVisible();
 await options.nth(1).hover();
 const active=await page.locator('.tag-option.active').evaluate(el=>getComputedStyle(el).boxShadow),hover=await options.nth(1).evaluate(el=>getComputedStyle(el).boxShadow);
 expect(active).toContain('inset');expect(hover).toBe('none');

 await positive.press('Escape');await expect(box).toHaveCount(0);
 expect(f.errors).toEqual([]);noPaid(f.calls);
});

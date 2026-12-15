import {test,expect} from '@playwright/test';
import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';
import {APPEARANCE_KEY,GAL_SKINS} from '../src/lib/loading-skins.mjs';
import pkg from '../package.json' with {type:'json'};

async function setup(page){
 const errors=[],posts=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',r=>{if(r.url().includes('/assets/themes/gal/'))requests.push(r.url())});
 page.on('response',r=>{if(!r.ok()&&r.url().includes('/assets/themes/'))errors.push(r.url())});
 await page.addInitScript(({version,key})=>{
  if(window.top!==window||location.protocol!=='http:')return;
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({workbenchSkin:'classic',loadingSkin:'random',motion:'off'}));
 },{version:pkg.version,key:APPEARANCE_KEY});
 const result={id:'test-art',status:'success',createdAt:'2026-12-14T10:00:00Z',prompt:'landscape',images:[{url:'/api/results/landscape.png',seed:42}]};
 await page.route('**/api/**',r=>{
  const path=new URL(r.request().url()).pathname;
  if(r.request().method()!=='GET')posts.push(path);
  if(path==='/api/results/landscape.png')return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="800" height="960"><rect width="800" height="960" fill="#aec7da"/><circle cx="580" cy="320" r="109" fill="#ffe4ad"/><path d="M0 700L205 420L545 780L800 530V960H0Z" fill="#455d82"/></svg>'});
  const data={'/api/theme-art':{installed:GAL_SKINS.filter(s=>s.id!=='wings').map(s=>s.id)},'/api/settings':{beginner:false,tutorialComplete:true},'/api/status':{keyConfigured:true},'/api/models':{data:[{id:'nai-diffusion-5-full'}]},'/api/anlas':{entries:[],calibrations:[],pricingPolicy:'opus'},'/api/history':{entries:[result]}};
  return r.fulfill({json:data[path]||{entries:[],items:[],categories:[],sessions:[]}});
 });
 await page.goto('/');
 await expect(page.locator('.app')).toBeVisible();
 return {errors,posts,requests};
}
const choose=async(page,name)=>{
 await openWorkbenchTool(page,'皮肤与加载画面');
 const group=page.getByRole('group',{name:'工作台皮肤',exact:true});
 await expect(group.getByRole('radio').first()).toHaveValue('classic');
 await group.getByRole('radio',{name,exact:true}).check();
 await page.getByLabel('关闭功能面板',{exact:true}).click();
};
for(const {id,name} of GAL_SKINS)test(name+' switches real workbench artwork and preserves the selected result',async({page},info)=>{
 const {errors,posts,requests}=await setup(page);
 expect(requests).toEqual([]);
 const prompt=page.getByLabel('正面提示词',{exact:true});
 await prompt.fill('landscape, sunset, {clouds}');
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await page.locator('.history-item').first().click();
 await page.getByRole('tab',{name:'参数',exact:true}).click();
 const image=page.getByAltText('生成结果 1',{exact:true});
 await expect(image).toBeVisible();
 await choose(page,name);
 const app=page.locator('.app'),swap=page.getByRole('button',{name:'切换立绘',exact:true});
 await expect(app).toHaveAttribute('data-gal',id);
 await expect(page.getByRole('combobox',{name:'图像模型',exact:true})).toBeVisible();
 const bg=()=>page.locator('.model-chooser').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
 const original=await bg();
 expect(original).toContain('/assets/themes/');
 await expect(page.locator('.canvas.has-artwork')).toHaveCSS('background-color','rgb(36, 36, 36)');
 await expect(image).toHaveAttribute('src','/api/results/landscape.png');
 await expect(image).toHaveCSS('filter','none');
 await page.screenshot({path:info.outputPath(id+'.png')});
 await swap.click();
 await expect(swap).toHaveAttribute('aria-pressed','true');
 expect(await bg()).not.toBe(original);
 await expect(prompt).toHaveValue('landscape, sunset, {clouds}');
 await page.reload();
 await expect(swap).toHaveAttribute('aria-pressed','true');
 await expect(prompt).toHaveValue('landscape, sunset, {clouds}');
 await expect(page.locator('.inspector-settings-content')).toBeVisible();
 await page.getByRole('tab',{name:'历史',exact:true}).click();
 await expect(page.locator('.inspector-settings-content')).toBeHidden();
 await page.setViewportSize({width:390,height:844});
 await page.locator('.mobile-tabs button').first().click();
 await expect(swap).toBeVisible();await swap.click();
 await expect(swap).toHaveAttribute('aria-pressed','false');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);
 await page.screenshot({path:info.outputPath(id+'-mobile.png')});
 await choose(page,'经典版');
 await expect(swap).toHaveCount(0);
 expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),APPEARANCE_KEY)).toMatchObject({loadingSkin:'random',motion:'off'});
 expect(posts).toEqual([]);expect(errors).toEqual([]);
});

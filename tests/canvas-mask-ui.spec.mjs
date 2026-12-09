import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {PNG} from 'pngjs';
import {defaults} from '../src/lib/request.mjs';

// All API routes are mocked locally; no generation request may leave the page.
const png=(w,h,color)=>{const image=new PNG({width:w,height:h}); image.data.fill(255); const rgb=Number.parseInt(color.slice(1),16); for(let i=0;i<image.data.length;i+=4){image.data[i]=rgb>>16;image.data[i+1]=(rgb>>8)&255;image.data[i+2]=rgb&255;} return PNG.sync.write(image);};
const imageBytes=png(832,1216,'#37647d');
const entry=(i,action='')=>({id:'canvas-'+i,status:'success',action,createdAt:new Date(1791100000000-i*60000).toISOString(),prompt:'Canvas '+i,durationMs:9000,requestUrl:'/api/results/fixture.json',rawUrl:'/api/results/raw.json',images:[{url:'/api/results/canvas-'+i+'.png',width:832,height:1216}]});
const GENERATION=/\/api\/(request|generate|jobs|batch|comparisons\/.*run|images)/;

async function setup(page,{action='img2img'}={}){
 const writes=[],errors=[];
 await page.addInitScript(version=>{localStorage.setItem('lucifer-share-release-seen-v1',version);localStorage.setItem('lucifer-share-setup-seen-v1','true');},RELEASE_NOTES.version);
 await page.addInitScript(state=>{localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));localStorage.setItem('lucifer-inspector-tab-v1','history');localStorage.setItem('lucifer-tag-suggestions-v1','off');localStorage.setItem('lucifer-share-setup-seen-v1','true');localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:'classic',loadingSkin:'classic',motion:'off',characterIcons:true}));},{...defaults(),prompt:'A landscape preview'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>{const req=r.request(),u=new URL(req.url()),p=u.pathname,send=v=>r.fulfill({json:v});if(req.method()!=='GET')writes.push(p);
  if(p==='/api/status')return send({keyConfigured:true});if(p==='/api/settings')return send({tutorialComplete:true,beginner:false});if(p==='/api/models')return send({data:[{id:'nai-diffusion-5-full'}]});
  if(p.startsWith('/api/results/canvas-'))return r.fulfill({status:200,contentType:'image/png',body:imageBytes});
  if(p==='/api/history')return send({entries:[entry(0,action),entry(1)],nextCursor:null});
  return send({entries:[],categories:[],active:null,pricingPolicy:'opus',calibrations:[],phase:'idle'});});
 await page.goto('/');await expect(page.locator('.history-item')).toHaveCount(2);await page.locator('.history-item').first().click();await expect(page.getByAltText('生成结果 1')).toBeVisible();
 return {writes,errors};
}
const scale=page=>page.getByLabel('图片缩放比例');
const imgBox=page=>page.getByAltText('生成结果 1').boundingBox();

test('pointer mode: Space temporarily pans, Ctrl+wheel zooms, plain wheel and typing stay native',async({page})=>{
 const f=await setup(page),img=page.getByAltText('生成结果 1');
 await expect(page.getByRole('button',{name:'鼠标模式',exact:true})).toHaveAttribute('aria-pressed','true');
 let b=await imgBox(page);await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
 const before=await scale(page).textContent();await page.mouse.wheel(0,120);await page.waitForTimeout(100);await expect(scale(page)).toHaveText(before);
 await page.keyboard.down('Control');await page.mouse.wheel(0,-200);await page.keyboard.up('Control');
 await expect.poll(async()=>parseInt(await scale(page).textContent())).toBeGreaterThan(parseInt(before));
 // Panning is bounded per axis. Enlarge until the image actually overflows horizontally.
 const viewport=page.locator('.image-viewport');
 for(let n=0;n<12&&(await imgBox(page)).width<(await viewport.boundingBox()).width+150;n++){
  await page.getByRole('button',{name:'放大',exact:true}).click();
 }
 b=await imgBox(page);const cx=b.x+b.width/2,cy=b.y+b.height/2;await page.mouse.move(cx,cy);
 await page.keyboard.down(' ');await expect(img).toHaveAttribute('draggable','false');await expect(page.locator('.image-viewport.is-space-pan')).toHaveCount(1);
 await page.mouse.down();await page.mouse.move(cx+60,cy+40,{steps:4});await page.mouse.up();await page.keyboard.up(' ');
 const after=await imgBox(page);expect(after.x-b.x).toBeGreaterThan(5);expect(after.x-b.x).toBeLessThanOrEqual(60.5);
 await expect(img).toHaveAttribute('draggable','true');await expect(page.locator('.image-viewport.is-space-pan')).toHaveCount(0);
 const prompt=page.getByLabel('正面提示词',{exact:true});await prompt.click();await prompt.press('End');await page.mouse.move(cx,cy);await page.keyboard.type(' sea');
 await expect(prompt).toHaveValue('A landscape preview sea');await expect(page.locator('.image-viewport.is-space-pan')).toHaveCount(0);
 expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);expect(f.errors).toEqual([]);
});

test('image-mode result offers a source/result split slider with keyboard control',async({page})=>{
 const f=await setup(page);await expect(page.getByRole('button',{name:'源图对比'})).toHaveCount(0);
 await page.locator('.result-actions').getByRole('button',{name:'图生图',exact:true}).click();
 await page.getByRole('button',{name:'查看结果',exact:true}).click();
 const toggle=page.getByRole('button',{name:'源图对比'});await expect(toggle).toHaveAttribute('aria-pressed','false');await toggle.click();
 await expect(toggle).toHaveAttribute('aria-pressed','true');const range=page.getByLabel('当前源图与结果分割位置');await expect(range).toHaveValue('50');
 const layer=page.locator('.image-compare-layer');await expect(layer).toHaveAttribute('style',/inset\(0px 50% 0px 0px\)|inset\(0 50% 0 0\)/);
 await range.focus();await page.keyboard.press('ArrowRight');await expect(range).toHaveValue('51');
 const host=await page.locator('.image-viewport').boundingBox(),handle=await page.locator('.image-compare-handle').boundingBox();
 await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);await page.mouse.down();await page.mouse.move(host.x+host.width*0.25,handle.y+handle.height/2,{steps:4});await page.mouse.up();
 await expect.poll(async()=>Number(await range.inputValue())).toBeLessThan(30);
 await page.getByAltText('生成结果 1').click({button:'right'});await page.keyboard.press('Escape');
 await toggle.click();await expect(page.locator('.image-compare-layer')).toHaveCount(0);
 await page.locator('.history-item').nth(1).click();await expect(page.getByRole('button',{name:'源图对比'})).toHaveCount(0);
 expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);expect(f.errors).toEqual([]);
});

// Mask painting moved into the photo editor (full shortcut coverage lives in photo-editor-ui.spec.mjs).
test('infill keeps only a compact mask card on the main canvas; prompt keys stay native beside it',async({page})=>{
 const f=await setup(page);await page.locator('.result-actions').getByRole('button',{name:'局部重绘',exact:true}).click();
 const shell=page.getByTestId('photo-editor-shell');await expect(shell).toBeVisible();
 const canvas=page.getByRole('img',{name:/局部重绘蒙版画布/});await expect(canvas).toBeVisible();
 const c=await canvas.boundingBox();await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.mouse.down();await page.mouse.move(c.x+c.width/2+30,c.y+c.height/2+10,{steps:3});await page.mouse.up();
 await page.locator('[data-pe-action=apply-inpaint]').click();await expect(shell).toHaveCount(0);
 await expect(page.locator('.source-workspace .mask-editor')).toHaveCount(0);
 const card=page.getByTestId('inpaint-handoff-card');await expect(card).toContainText('蒙版已就绪');await expect(card.getByRole('button',{name:'在修图工坊中编辑蒙版'})).toBeEnabled();
 const prompt=page.getByLabel('正面提示词',{exact:true});await prompt.click();await prompt.press('End');const b=await card.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
 await page.keyboard.type(' [be]');await expect(prompt).toHaveValue('A landscape preview [be]');
 await page.keyboard.press('Control+z');await expect(prompt).not.toHaveValue('A landscape preview [be]');
 await expect(card).toContainText('蒙版已就绪');await expect(page.getByTestId('photo-editor-shell')).toHaveCount(0);
 expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);expect(f.errors).toEqual([]);
});

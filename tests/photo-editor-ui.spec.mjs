import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {test,expect} from '@playwright/test';
import {PNG} from 'pngjs';
import {defaults} from '../src/lib/request.mjs';
import {pngChunkTypes} from '../src/lib/photo-editor-engine.mjs';

// 修图工坊 UI：所有 /api/** 都在页面内模拟，不会发出任何生成请求；另存接口也只是模拟响应。
const png=(w,h,color)=>{const image=new PNG({width:w,height:h}),rgb=Number.parseInt(color.slice(1),16);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4,inner=x>=w/4&&x<w*3/4&&y>=h/4&&y<h*3/4;image.data[i]=inner?255:rgb>>16;image.data[i+1]=inner?255:(rgb>>8)&255;image.data[i+2]=inner?255:rgb&255;image.data[i+3]=255;}return PNG.sync.write(image);};
const imageBytes=png(832,1216,'#37647d');
const entry=i=>({id:'edit-'+i,status:'success',createdAt:new Date(1791100000000-i*60000).toISOString(),prompt:'Edit '+i,durationMs:9000,requestUrl:'/api/results/fixture.json',images:[{url:'/api/results/edit-'+i+'.png',width:832,height:1216,name:'edit-'+i+'.png'}]});
const GENERATION=/\/api\/(request|generate|jobs|batch|comparisons\/.*run|images|native)/;
const LIBRARY=[
 {id:'card-sun',kind:'snippet',title:'夕阳光',category:'场景',text:'sunset lighting, golden hour'},
 {id:'card-neg',kind:'negative',title:'去水印',category:'其他',text:'watermark, logo'},
 {id:'preset-x',kind:'preset',title:'完整预设',category:'其他',text:'should not be listed'},
];

async function setup(page,{saveStatus=200}={}){
 const writes=[],errors=[],saves=[],libraryReads=[];
 await page.addInitScript(version=>{localStorage.setItem('lucifer-share-release-seen-v1',version);localStorage.setItem('lucifer-share-setup-seen-v1','true');},RELEASE_NOTES.version);
 await page.addInitScript(state=>{localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));localStorage.setItem('lucifer-inspector-tab-v1','history');localStorage.setItem('lucifer-tag-suggestions-v1','off');localStorage.setItem('lucifer-share-setup-seen-v1','true');localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:'classic',loadingSkin:'classic',motion:'off',characterIcons:true}));},{...defaults(),prompt:'A landscape preview'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>{const req=r.request(),u=new URL(req.url()),p=u.pathname,send=v=>r.fulfill({json:v});if(req.method()!=='GET')writes.push(p);
  if(p==='/api/status')return send({keyConfigured:true,saveDirectory:'D:\\FX\\userdata\\saved'});if(p==='/api/settings')return send({tutorialComplete:true,beginner:false});if(p==='/api/models')return send({data:[{id:'nai-diffusion-5-full'}]});
  if(p.startsWith('/api/results/edit-'))return r.fulfill({status:200,contentType:'image/png',body:imageBytes});
  if(p==='/api/history')return send({entries:[entry(0),entry(1)],nextCursor:null});
  if(p==='/api/save-edited-image'){const body=req.postDataJSON();saves.push(body);
   if(saveStatus===404)return r.fulfill({status:404,json:{error:{code:'not_found',message:'接口不存在。'}}});
   return send({saved:true,savedName:'edit-0-edited.png',savedPath:'D:\\FX\\userdata\\saved\\edit-0-edited.png',saveDirectory:'D:\\FX\\userdata\\saved',bytes:1234,mime:'image/png'});}
  if(p==='/api/generated-library')return send({items:[{result_id:'edit-0',image_index:0,url:'/api/results/edit-0.png',hasFile:true,filename:'edit-0.png',created_at:new Date(1791100000000).toISOString(),model:'nai-diffusion-5-full',seed:7,tags:[],favorite:false,prompt:'Library fixture'}],nextCursor:null,index:{}});
  if(p==='/api/library'){libraryReads.push(p);return send({entries:LIBRARY});}
  return send({entries:[],items:[],categories:[],active:null,pricingPolicy:'opus',calibrations:[],phase:'idle'});});
 await page.goto('/');await expect(page.locator('.history-item')).toHaveCount(2);await page.locator('.history-item').first().click();await expect(page.getByAltText('生成结果 1')).toBeVisible();
 return {writes,errors,saves,libraryReads};
}
const editor=page=>page.getByTestId('photo-editor-shell');
const outputSize=page=>page.getByTestId('photo-editor-output-size');
const noGeneration=f=>{expect(f.writes.filter(p=>GENERATION.test(p))).toEqual([]);expect(f.errors).toEqual([]);};

test('result action opens the lazy editor; save writes a stripped copy through the backend and explains an old server',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();
 await expect(editor(page)).toBeVisible();await expect(outputSize(page)).toHaveText('832 × 1216');
 const brightness=page.locator('#pe-adjust-brightness');await brightness.focus();for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight');await expect(brightness).toHaveValue('5');
 await page.locator('[data-pe-mode=crop]').click();await page.locator('[data-pe-aspect="1:1"]').click();await expect(page.locator('.pe-crop-badge')).toHaveText('832 × 832');
 await page.locator('[data-pe-mode=adjust]').click();await expect(outputSize(page)).toHaveText('832 × 832');
 await page.locator('[data-pe-action=save-library]').click();
 await expect(page.locator('.pe-save-toast.is-success')).toContainText('saved\\edit-0-edited.png');
 expect(f.saves).toHaveLength(1);expect(f.saves[0].filename).toBe('edit-0-edited.png');
 const saved=Buffer.from(f.saves[0].dataUrl.split(',')[1],'base64');const types=pngChunkTypes(saved);
 expect(types).not.toBeNull();expect(types.some(t=>['tEXt','iTXt','zTXt','eXIf'].includes(t))).toBe(false);
 expect(saved.readUInt32BE(16)).toBe(832);expect(saved.readUInt32BE(20)).toBe(832);
 await page.getByRole('button',{name:'关闭功能面板'}).click();await expect(editor(page)).toHaveCount(0);
 await page.unroute('**/api/save-edited-image');await page.route('**/api/save-edited-image',r=>{f.saves.push('old');return r.fulfill({status:404,json:{error:{code:'not_found',message:'接口不存在。'}}});});
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();await expect(outputSize(page)).toHaveText('832 × 1216');
 await page.locator('[data-pe-action=save-library]').click();await expect(page.locator('.pe-save-toast.is-error')).toContainText('重启一次 FX 服务');
 noGeneration(f);
});

test('inpainting lives in the photo editor: shortcuts, apply back, compact card and re-edit with the same mask',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'局部重绘',exact:true}).click();
 await expect(editor(page)).toBeVisible();await expect(page.locator('[data-pe-mode=inpaint]')).toHaveAttribute('aria-selected','true');
 const canvas=page.getByRole('img',{name:/局部重绘蒙版画布/});await expect(canvas).toBeVisible();
 // The main workbench no longer hosts its own mask canvas behind the dialog.
 await expect(page.locator('.source-workspace .mask-editor')).toHaveCount(0);
 const brush=page.getByLabel('笔刷大小'),size=async()=>Number(await brush.inputValue());await expect(brush).toHaveValue('48');
 const apply=page.locator('[data-pe-action=apply-inpaint]');await expect(apply).toBeDisabled();
 let c=await canvas.boundingBox();await page.mouse.move(c.x+c.width/2-5,c.y+c.height/2);await page.mouse.move(c.x+c.width/2,c.y+c.height/2);
 const ring=page.locator('.mask-brush-cursor');await expect(ring).toBeVisible();let r=await ring.boundingBox();expect(Math.abs(r.width-48*c.width/832)).toBeLessThan(2.5);
 await page.keyboard.press(']');await expect.poll(size).toBe(55);await page.keyboard.press('[');await expect.poll(size).toBeLessThan(55);
 await page.keyboard.press('e');await expect(page.getByRole('button',{name:/橡皮/}).first()).toHaveAttribute('aria-pressed','true');
 await page.keyboard.press('b');await expect(page.getByRole('button',{name:/画笔/}).first()).toHaveAttribute('aria-pressed','true');
 const maskUndo=page.locator('.mask-toolbar').getByRole('button',{name:/撤销/});await expect(maskUndo).toBeDisabled();
 await page.mouse.down();await page.mouse.move(c.x+c.width/2+40,c.y+c.height/2+20,{steps:4});await page.mouse.up();await expect(maskUndo).toBeEnabled();await expect(apply).toBeEnabled();
 await page.keyboard.press('Control+z');await expect(maskUndo).toBeDisabled();
 // Photo-edit history is not touched by mask shortcuts.
 await expect(page.locator('.pe-top-actions').getByRole('button',{name:'撤销',exact:true})).toBeDisabled();
 await page.mouse.move(c.x+c.width*0.3,c.y+c.height*0.3);await page.keyboard.down('Control');await page.mouse.wheel(0,-400);await page.keyboard.up('Control');
 await expect.poll(async()=>parseInt(await page.getByLabel('蒙版画布缩放比例').textContent())).toBeGreaterThan(150);
 await page.getByTestId('photo-editor-inpaint').getByRole('button',{name:'适应',exact:true}).click();
 c=await canvas.boundingBox();await page.mouse.move(c.x+c.width*0.4,c.y+c.height*0.4);await page.mouse.down();await page.mouse.move(c.x+c.width*0.6,c.y+c.height*0.5,{steps:4});await page.mouse.up();
 // Typing into the export name keeps keys native even with the pointer resting on the mask.
 const name=page.getByLabel('另存文件名');const before=await size();await name.click();await name.press('End');await page.mouse.move(c.x+c.width/2,c.y+c.height/2);await page.keyboard.type('[be]');
 await expect(name).toHaveValue(/\[be\]$/);expect(await size()).toBe(before);
 await apply.click();await expect(editor(page)).toHaveCount(0);
 const card=page.getByTestId('inpaint-handoff-card');await expect(card).toContainText('蒙版已就绪');await expect(card).toContainText('832 × 1216');await expect(page.getByTestId('inpaint-handoff-mask')).toHaveCount(1);
 await expect(page.getByText(/已把修图底图和蒙版送回局部重绘/)).toBeVisible();
 await card.getByRole('button',{name:'在修图工坊中编辑蒙版'}).click();
 await expect(page.locator('[data-pe-mode=inpaint]')).toHaveAttribute('aria-selected','true');await expect(page.locator('[data-pe-action=apply-inpaint]')).toBeEnabled();
 // Changing the crop invalidates the mask instead of stretching it.
 await page.locator('[data-pe-mode=crop]').click();await page.locator('[data-pe-aspect="1:1"]').click();await page.locator('[data-pe-mode=inpaint]').click();
 await expect(page.getByText('原蒙版对不上新画面，已清空')).toBeVisible();await expect(page.locator('[data-pe-action=apply-inpaint]')).toBeDisabled();
 await expect(page.getByTestId('photo-editor-shell').locator('.pe-stage-status')).toContainText('送回尺寸 832 × 832');
 await page.keyboard.press('Escape');await expect(editor(page)).toHaveCount(0);await expect(card).toContainText('蒙版已就绪');
 noGeneration(f);
});

test('history and generated-library entries open the editor; paste and drop stay inside it; img2img handoff aligns to 64',async({page})=>{
 const f=await setup(page);
 const cell=page.locator('.history-cell').nth(1);await cell.hover();await cell.getByRole('button',{name:/^修图 /}).click();
 await expect(editor(page)).toBeVisible();await expect(outputSize(page)).toHaveText('832 × 1216');
 const makeFile=(w,h,color,name)=>page.evaluate(async([w,h,color,name])=>{const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,w,h);const blob=await new Promise(r=>c.toBlob(r,'image/png'));window.__peFile=new File([blob],name,{type:'image/png'});},[w,h,color,name]);
 await makeFile(640,480,'#a04070','pasted.png');
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(window.__peFile);document.querySelector('[data-testid=photo-editor-shell]').dispatchEvent(new ClipboardEvent('paste',{clipboardData:dt,bubbles:true,cancelable:true}));});
 await expect(outputSize(page)).toHaveText('640 × 480');
 await makeFile(500,300,'#2050a0','dropped.png');
 await page.evaluate(()=>{const dt=new DataTransfer();dt.items.add(window.__peFile);const stage=document.querySelector('.pe-stage-viewport');for(const type of ['dragenter','dragover','drop'])stage.dispatchEvent(new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true}));});
 await expect(outputSize(page)).toHaveText('500 × 300');
 await expect(page.locator('.drop-screen')).toHaveCount(0);await expect(page.getByRole('dialog',{name:/读取|导入/})).toHaveCount(0);
 await page.locator('[data-pe-action=send-img2img]').click();await expect(editor(page)).toHaveCount(0);
 await expect(page.getByText('已把修图结果设为图生图底图（512 × 320）')).toBeVisible();
 await page.locator('.history-actions').getByRole('button',{name:'搜索图库'}).click();
 await page.getByRole('button',{name:/查看详情/}).first().click();
 await page.locator('.gl-detail-actions').getByRole('button',{name:'修图'}).click();
 await expect(editor(page)).toBeVisible();await expect(outputSize(page)).toHaveText('832 × 1216');
 await page.keyboard.press('Escape');await expect(editor(page)).toHaveCount(0);await expect(page.locator('.gl-detail-actions')).toBeVisible();
 noGeneration(f);
});

test('inline text editing stays legible for dark text colours and keeps the real colour as a swatch',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();await expect(editor(page)).toBeVisible();
 await page.locator('[data-pe-mode=text]').click();await page.locator('[data-pe-action=add-text]').click();
 await page.getByRole('group',{name:'字色',exact:true}).getByRole('button',{name:'字色 #111111'}).click();
 await page.locator('.pe-text-box.is-selected').dblclick();
 const inline=page.getByRole('textbox',{name:'编辑文字'});await expect(inline).toBeFocused();
 const look=await inline.evaluate(e=>{const s=getComputedStyle(e);return {color:s.color,caret:s.caretColor,bg:s.backgroundColor};});
 expect(look.color).toBe('rgb(255, 255, 255)');expect(look.caret).toBe('rgb(255, 255, 255)');expect(look.bg).toMatch(/^rgba\(16, 20, 32, 0\.7/);
 await expect(page.getByTestId('photo-editor-inline-swatch')).toHaveCSS('background-color','rgb(17, 17, 17)');
 await inline.fill('黑色文字');await page.keyboard.press('Escape');
 await expect(page.getByTestId('photo-editor-inline-swatch')).toHaveCount(0);await expect(editor(page)).toBeVisible();
 await expect(page.getByLabel('文字内容')).toHaveValue('黑色文字');
 noGeneration(f);
});

test('v2 canvas gestures: plain wheel zooms at the pointer, middle/left drag pans, hand tool suspends drawing tools',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();await expect(editor(page)).toBeVisible();
 const zoom=page.locator('.pe-zoom-output'),pct=async()=>parseInt(await zoom.textContent());
 const viewport=page.locator('.pe-stage-viewport');await expect(viewport).toHaveClass(/is-pan-ready/);
 await expect(page.getByTestId('photo-editor-stage-hint')).toContainText('滚轮缩放');
 const canvas=page.getByTestId('photo-editor-canvas');let c=await canvas.boundingBox();
 const before=await pct();await page.mouse.move(c.x+c.width*0.3,c.y+c.height*0.3);await page.mouse.wheel(0,-300);
 await expect.poll(pct).toBeGreaterThan(before*1.3);await page.mouse.wheel(0,-300);await expect.poll(pct).toBeGreaterThan(before*2.2);
 // The parameter column keeps native scrolling and never zooms.
 const zoomed=await pct();const body=page.locator('.pe-inspector-body');const b=await body.boundingBox();await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.wheel(0,300);await page.waitForTimeout(120);
 expect(await pct()).toBe(zoomed);expect(await body.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
 const scroll=()=>viewport.evaluate(e=>[e.scrollLeft,e.scrollTop]);const v=await viewport.boundingBox();
 let s0=await scroll();await page.mouse.move(v.x+v.width/2,v.y+v.height/2);await page.mouse.down({button:'middle'});await page.mouse.move(v.x+v.width/2-60,v.y+v.height/2-50,{steps:4});await page.mouse.up({button:'middle'});
 let s1=await scroll();expect(s1[0]-s0[0]).toBeGreaterThan(30);expect(s1[1]-s0[1]).toBeGreaterThan(20);
 await page.mouse.move(v.x+v.width/2,v.y+v.height/2);await page.mouse.down();await page.mouse.move(v.x+v.width/2+40,v.y+v.height/2+30,{steps:4});await page.mouse.up();
 const s2=await scroll();expect(s1[0]-s2[0]).toBeGreaterThan(20);
 // Crop mode: left drag draws a crop, the hand tool (H) pans instead and middle still pans.
 await page.locator('[data-pe-mode=crop]').click();await page.locator('.pe-btn[aria-pressed]').first().waitFor();
 await expect(viewport).not.toHaveClass(/is-pan-ready/);
 await page.keyboard.press('h');await expect(page.locator('[data-pe-action=hand]')).toHaveAttribute('aria-pressed','true');await expect(viewport).toHaveClass(/is-pan-ready/);
 c=await canvas.boundingBox();const badge=page.locator('.pe-crop-badge');const full=await badge.textContent();
 await page.mouse.move(c.x+c.width*0.5,c.y+c.height*0.5);await page.mouse.down();await page.mouse.move(c.x+c.width*0.5+50,c.y+c.height*0.5+50,{steps:3});await page.mouse.up();
 await expect(badge).toHaveText(full);
 await page.keyboard.press('h');await expect(page.locator('[data-pe-action=hand]')).toHaveAttribute('aria-pressed','false');
 noGeneration(f);
});

test('v2 adjust: filters with strength, histogram, new detail sliders, split wipe and hold compare',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();await expect(editor(page)).toBeVisible();
 await expect.poll(()=>page.getByTestId('photo-editor-histogram').getAttribute('data-samples').then(Number)).toBeGreaterThan(1000);
 const pixel=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=photo-editor-canvas]');return [...c.getContext('2d').getImageData(Math.floor(c.width*0.1),Math.floor(c.height*0.1),1,1).data];});
 const p0=await pixel();
 await page.locator('[data-pe-filter=mono-contrast]').click();await expect(page.locator('[data-pe-filter=mono-contrast]')).toHaveAttribute('aria-pressed','true');
 await expect.poll(async()=>{const p=await pixel();return Math.abs(p[0]-p[2]);}).toBeLessThan(3);
 const strength=page.locator('#pe-filter-strength');await expect(strength).toHaveValue('100');await strength.fill('0');
 await expect.poll(async()=>(await pixel()).join()).toBe(p0.join());
 for(const id of ['hue','sharpen','clarity','grain'])await expect(page.locator('#pe-adjust-'+id)).toBeVisible();
 await page.locator('#pe-adjust-hue').fill('120');await expect.poll(async()=>(await pixel()).join()).not.toBe(p0.join());
 await page.locator('[data-pe-action=split]').click();const divider=page.getByRole('slider',{name:'分屏对比分隔位置'});await expect(divider).toHaveAttribute('aria-valuenow','50');
 const beforePx=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=photo-editor-split-before]');return [...c.getContext('2d').getImageData(Math.floor(c.width*0.1),Math.floor(c.height*0.1),1,1).data].join();});
 await expect.poll(beforePx).toBe(p0.join());
 await divider.focus();await page.keyboard.press('ArrowLeft');await expect(divider).toHaveAttribute('aria-valuenow','48');
 const d=await divider.boundingBox(),cv=await page.getByTestId('photo-editor-canvas').boundingBox();
 await page.mouse.move(d.x+d.width/2,d.y+d.height/2);await page.mouse.down();await page.mouse.move(cv.x+cv.width*0.8,d.y+d.height/2,{steps:4});await page.mouse.up();
 await expect.poll(async()=>Number(await divider.getAttribute('aria-valuenow'))).toBeGreaterThan(70);
 await expect(page.getByTestId('photo-editor-split-before')).toHaveCSS('clip-path',/inset/);
 // Hold compare still works and hides the split overlay while held.
 const cmp=await page.locator('[data-pe-action=compare]').boundingBox();await page.mouse.move(cmp.x+5,cmp.y+5);await page.mouse.down();
 await expect(page.locator('.pe-compare-badge')).toBeVisible();await expect(page.getByTestId('photo-editor-split')).toHaveCount(0);await page.mouse.up();
 await expect(page.getByTestId('photo-editor-split')).toBeVisible();
 await page.keyboard.press('Control+z');await expect(page.locator('#pe-adjust-hue')).toHaveValue('0');
 noGeneration(f);
});

test('v2 annotate: arrow and shapes follow undo/redo, survive rotation and bake into the saved copy',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();await expect(editor(page)).toBeVisible();
 await page.locator('[data-pe-mode=annotate]').click();await page.locator('[data-pe-annotate=arrow]').click();
 await page.getByRole('group',{name:'标注颜色'}).getByRole('button',{name:'标注颜色 #ff3b5c'}).click();
 const canvas=page.getByTestId('photo-editor-canvas');const c=await canvas.boundingBox();
 await page.mouse.move(c.x+c.width*0.1,c.y+c.height*0.1);await page.mouse.down();await page.mouse.move(c.x+c.width*0.4,c.y+c.height*0.1,{steps:5});await page.mouse.up();
 await page.locator('[data-pe-annotate=rect]').click();
 await page.mouse.move(c.x+c.width*0.1,c.y+c.height*0.7);await page.mouse.down();await page.mouse.move(c.x+c.width*0.3,c.y+c.height*0.9,{steps:5});await page.mouse.up();
 await expect(page.getByText('已画 2 笔')).toBeVisible();
 const red=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=photo-editor-canvas]');const d=c.getContext('2d').getImageData(0,0,c.width,Math.floor(c.height*0.2)).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>220&&d[i+1]<90&&d[i+2]<120)n++;return n;});
 await expect.poll(red).toBeGreaterThan(200);
 await page.keyboard.press('Control+z');await expect(page.getByText('已画 1 笔')).toBeVisible();await page.keyboard.press('Control+y');await expect(page.getByText('已画 2 笔')).toBeVisible();
 await page.locator('[data-pe-mode=crop]').click();await page.getByRole('button',{name:'右转 90°'}).click();await page.locator('[data-pe-mode=annotate]').click();
 await expect(outputSize(page)).toHaveText('1216 × 832');
 // After rotating clockwise the arrow (top band of the source) is now on the right edge.
 const rightRed=()=>page.evaluate(()=>{const c=document.querySelector('[data-testid=photo-editor-canvas]');const x0=Math.floor(c.width*0.8);const d=c.getContext('2d').getImageData(x0,0,c.width-x0,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>220&&d[i+1]<90&&d[i+2]<120)n++;return n;});
 await expect.poll(rightRed).toBeGreaterThan(200);
 await page.locator('[data-pe-action=save-library]').click();await expect(page.locator('.pe-save-toast.is-success')).toBeVisible();
 const saved=Buffer.from(f.saves[0].dataUrl.split(',')[1],'base64');expect(saved.readUInt32BE(16)).toBe(1216);expect(saved.readUInt32BE(20)).toBe(832);
 const bakedRed=await page.evaluate(async url=>{const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);const x0=Math.floor(c.width*0.8);const d=x.getImageData(x0,0,c.width-x0,c.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>220&&d[i+1]<90&&d[i+2]<120)n++;return n;},f.saves[0].dataUrl);
 expect(bakedRed).toBeGreaterThan(500);
 noGeneration(f);
});

test('#34 inpaint page: presets append/replace without touching user words, lazy cards, mask grow/feather and full handoff',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'局部重绘',exact:true}).click();
 await expect(page.locator('[data-pe-mode=inpaint]')).toHaveAttribute('aria-selected','true');
 const positive=page.getByLabel('重绘正面提示词'),negative=page.getByLabel('重绘负面提示词');
 await expect(positive).toHaveValue('A landscape preview');
 await positive.fill('A landscape preview, Detailed Hands');
 await page.locator('[data-pe-preset=hands]').click();
 await expect(positive).toHaveValue(/five fingers/);await expect(negative).toHaveValue(/bad hands/);
 expect((await positive.inputValue()).toLowerCase().split(', ').filter(t=>t==='detailed hands')).toHaveLength(1);
 await expect(page.locator('#pe-inpaint-strength')).toHaveValue('0.62');
 // Default "replace previous" swaps only the words the hands preset added.
 await page.locator('[data-pe-preset=feet]').click();
 let text=await positive.inputValue();
 expect(text).toContain('A landscape preview');expect(text).toContain('Detailed Hands');expect(text).toContain('detailed feet');expect(text).not.toContain('five fingers');
 await expect(negative).not.toHaveValue(/fused fingers/);await expect(negative).toHaveValue(/extra toes/);
 await page.getByRole('group',{name:'预设写入方式'}).getByRole('button',{name:'叠加'}).click();
 await page.locator('[data-pe-preset=face]').click();
 text=await positive.inputValue();expect(text).toContain('detailed feet');expect(text).toContain('detailed face');
 await expect(page.locator('#pe-inpaint-strength')).toHaveValue('0.5');
 // The card library is only read when the drawer opens; preset-type entries are not offered.
 expect(f.libraryReads).toEqual([]);
 await page.locator('.pe-inpaint-card-drawer > summary').click();
 await expect(page.locator('[data-pe-card=card-sun]')).toBeVisible();expect(f.libraryReads).toHaveLength(1);
 await expect(page.locator('[data-pe-card=preset-x]')).toHaveCount(0);
 await page.getByLabel('搜索卡片').fill('水印');await expect(page.locator('[data-pe-card=card-sun]')).toHaveCount(0);
 await page.locator('[data-pe-card=card-neg]').click();await expect(negative).toHaveValue(/deformed face, watermark$/);expect((await negative.inputValue()).split(', ').filter(t=>t==='logo')).toHaveLength(1);
 await page.getByLabel('搜索卡片').fill('');await positive.focus();await page.locator('[data-pe-card=card-sun]').click();
 await expect(positive).toHaveValue(/sunset lighting, golden hour$/);
 await page.locator('#pe-inpaint-grow').fill('8');await page.locator('#pe-inpaint-feather').fill('12');await page.locator('#pe-inpaint-opacity').fill('30');
 const canvas=page.getByRole('img',{name:/局部重绘蒙版画布/});const c=await canvas.boundingBox();
 await page.mouse.move(c.x+c.width*0.4,c.y+c.height*0.4);await page.mouse.down();await page.mouse.move(c.x+c.width*0.6,c.y+c.height*0.45,{steps:5});await page.mouse.up();
 await page.locator('[data-pe-action=apply-inpaint]').click();await expect(editor(page)).toHaveCount(0);
 await expect(page.getByText(/已把修图底图和蒙版送回局部重绘（832 × 1216），并更新了正面提示词、负面提示词、强度 0\.50/)).toBeVisible();
 const main=page.getByLabel('正面提示词',{exact:true});await expect(main).toHaveValue(/detailed face/);await expect(main).toHaveValue(/^A landscape preview, Detailed Hands/);
 // The returned mask is opaque, target sized and has a feathered gray edge.
 const maskUrl=await page.getByTestId('inpaint-handoff-mask').evaluate(e=>getComputedStyle(e).maskImage||getComputedStyle(e).webkitMaskImage);
 const stats=await page.evaluate(async css=>{const url=css.slice(css.indexOf('(')+2,css.lastIndexOf(')')-1);const img=new Image();img.src=url;await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;const x=c.getContext('2d');x.drawImage(img,0,0);const d=x.getImageData(0,0,c.width,c.height).data;let white=0,gray=0,clear=0;for(let i=0;i<d.length;i+=4){if(d[i+3]<255)clear++;if(d[i]>235)white++;else if(d[i]>20)gray++;}return {w:img.width,h:img.height,white,gray,clear};},maskUrl);
 expect([stats.w,stats.h,stats.clear]).toEqual([832,1216,0]);expect(stats.white).toBeGreaterThan(5000);expect(stats.gray).toBeGreaterThan(300);
 noGeneration(f);
});

test('#34 enhance moved into the editor: tiers, 64px sizes with Opus area badge, img2img handoff, no ComfyUI entry',async({page})=>{
 const f=await setup(page);
 const row=page.locator('.result-actions');await expect(row.getByRole('button',{name:'增强',exact:true})).toHaveCount(0);
 await row.getByRole('button',{name:'修图'}).click();await page.locator('[data-pe-mode=enhance]').click();
 const size=page.getByTestId('photo-editor-enhance-size'),badge=page.getByTestId('photo-editor-opus-badge');
 await expect(page.locator('[data-pe-tier=light]')).toHaveAttribute('aria-pressed','true');
 await expect(size).toContainText('832 × 1216 → 832 × 1216');await expect(badge).toHaveClass(/is-free/);
 await expect(page.locator('.pe-stage-viewport')).toHaveClass(/is-pan-ready/);
 await page.locator('[data-pe-tier=hd]').click();await expect(size).toContainText('→ 1280 × 1856');await expect(badge).toHaveClass(/is-paid/);
 await expect(page.locator('#pe-enhance-strength')).toHaveValue('0.32');
 await page.getByRole('group',{name:'放大倍率'}).getByRole('button',{name:'1.25×'}).click();await expect(size).toContainText('→ 1024 × 1536');await expect(badge).toHaveClass(/is-paid/);
 await page.getByRole('group',{name:'放大倍率'}).getByRole('button',{name:'1×'}).click();await expect(badge).toHaveClass(/is-free/);
 await page.locator('#pe-enhance-strength').fill('0.4');await expect(page.locator('[data-pe-tier=custom]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('.pe-comfy-fold')).toHaveCount(0);
 await page.locator('[data-pe-action=apply-enhance]').click();await expect(editor(page)).toHaveCount(0);
 await expect(page.getByText(/已按画质增强方案设为图生图（832 × 1216），并更新了正面提示词、强度 0\.40、噪声 0\.05/)).toBeVisible();
 await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('A landscape preview, very aesthetic, best quality, highres, detailed');
 noGeneration(f);
});

test('#43 slider micro-controls appear only when active, support reset and inline input without closing dialog on Escape',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();
 await expect(editor(page)).toBeVisible();
 const expRow=page.locator('[data-pe-slider="pe-adjust-exposure"]');
 const conRow=page.locator('[data-pe-slider="pe-adjust-contrast"]');
 await expect(page.locator('.pe-slider-controls')).toHaveCount(0);
 await expRow.locator('label').click();
 await expect(expRow.locator('.pe-slider-controls')).toBeVisible();
 await expect(conRow.locator('.pe-slider-controls')).toHaveCount(0);
 const resetBtn=expRow.locator('[data-pe-slider-action="reset"]');
 await expect(resetBtn).toBeDisabled();
 await expRow.locator('[data-pe-slider-action="inc"]').click();
 await expect(page.locator('#pe-adjust-exposure')).toHaveValue('1');
 await expect(resetBtn).toBeEnabled();
 await expRow.locator('[data-pe-slider-action="inc"]').click();
 await expect(page.locator('#pe-adjust-exposure')).toHaveValue('2');
 await expRow.locator('[data-pe-slider-action="dec"]').click();
 await expect(page.locator('#pe-adjust-exposure')).toHaveValue('1');
 await resetBtn.click();
 await expect(page.locator('#pe-adjust-exposure')).toHaveValue('0');
 await expect(resetBtn).toBeDisabled();
 await expRow.locator('[data-pe-slider-value="pe-adjust-exposure"]').click();
 const numInput=expRow.locator('input.pe-slider-num-input');
 await expect(numInput).toBeVisible();
 await numInput.fill('150');
 await numInput.press('Enter');
 await expect(page.locator('#pe-adjust-exposure')).toHaveValue('100');
 await expRow.locator('[data-pe-slider-value="pe-adjust-exposure"]').click();
 await expRow.locator('input.pe-slider-num-input').fill('-50');
 await expRow.locator('input.pe-slider-num-input').press('Escape');
 await expect(editor(page)).toBeVisible();
 await expect(page.locator('#pe-adjust-exposure')).toHaveValue('100');
 await conRow.locator('label').click();
 await expect(expRow.locator('.pe-slider-controls')).toHaveCount(0);
 await expect(conRow.locator('.pe-slider-controls')).toBeVisible();
 await page.locator('[data-pe-mode=enhance]').click();
 const enhRow=page.locator('[data-pe-slider="pe-enhance-strength"]');
 await enhRow.locator('label').click();
 await enhRow.locator('[data-pe-slider-action="inc"]').click();
 await expect(page.locator('#pe-enhance-strength')).toHaveValue('0.21');
 noGeneration(f);
});

test('#43 Camera Raw curve, 8-band HSL, split toning and 390px narrow overflow check',async({page})=>{
 const f=await setup(page);
 await page.locator('.result-actions').getByRole('button',{name:'修图'}).click();
 await expect(editor(page)).toBeVisible();
 await expect(page.locator('#pe-adjust-whites')).toBeVisible();
 await expect(page.locator('#pe-adjust-blacks')).toBeVisible();
 await expect(page.locator('#pe-adjust-vibrance')).toBeVisible();
 await expect(page.locator('#pe-adjust-dehaze')).toBeVisible();
 const curveFold=page.locator('[data-pe-cr="curve"]');
 await curveFold.locator('summary').click();
 const canvas=page.getByTestId('photo-editor-curve-canvas');
 const box=await canvas.boundingBox();
 await page.mouse.click(box.x+box.width*0.5,box.y+box.height*0.25);
 await expect(curveFold.locator('.pe-cr-dot')).toBeVisible();
 const hslFold=page.locator('[data-pe-cr="hsl"]');
 await hslFold.locator('summary').click();
 await hslFold.locator('[data-pe-hsl-band="orange"]').click();
 await page.locator('#pe-hsl-orange-s').fill('25');
 await expect(hslFold.locator('.pe-cr-dot')).toBeVisible();
 const stFold=page.locator('[data-pe-cr="split-tone"]');
 await stFold.locator('summary').click();
 await page.locator('#pe-split-hi-sat').fill('35');
 await expect(stFold.locator('.pe-cr-dot')).toBeVisible();
 await page.setViewportSize({width:390,height:844});
 await page.locator('[data-pe-slider="pe-split-hi-sat"] label').click();
 const overflow=await page.locator('.pe-workspace').evaluate(el=>({sw:el.scrollWidth,cw:el.clientWidth}));
 expect(overflow.sw).toBeLessThanOrEqual(overflow.cw+1);
 await page.locator('[data-pe-panel="adjust"]').getByRole('button',{name:'全部复位'}).click();
 await expect(curveFold.locator('.pe-cr-dot')).toHaveCount(0);
 await expect(hslFold.locator('.pe-cr-dot')).toHaveCount(0);
 await expect(stFold.locator('.pe-cr-dot')).toHaveCount(0);
 noGeneration(f);
});

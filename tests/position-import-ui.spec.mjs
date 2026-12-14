import {test,expect} from '@playwright/test';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';
import {defaults} from '../src/lib/request.mjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';
const PNG=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64');
const characters=[{id:'a',prompt:'silver hair',negative:'hat',x:.4,y:.5,enabled:true},{id:'b',prompt:'black hair',negative:'coat',x:.6,y:.5,enabled:true}];
test.beforeEach(async ({page})=>{
  await page.addInitScript(version=>{
    if(window!==window.top)return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('lucifer-share-auto-update-check-v1','off');
    localStorage.setItem('lucifer-share-release-seen-v1',version);
  },RELEASE_CONFIG.version);
});

async function setup(page,{mode='off',state={}}={}){
 const calls=[],errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(({s,mode})=>{if(!localStorage.getItem('novelai-studio-v1'))localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state:s}));if(!localStorage.getItem('lucifer-tag-suggestions-v1'))localStorage.setItem('lucifer-tag-suggestions-v1',mode);},{s:{...defaults(),prompt:'a garden',coords:true,characters,...state},mode});
 await page.route('**/api/**',async r=>{const p=new URL(r.request().url()).pathname,method=r.request().method(),body=r.request().postDataJSON()||{};calls.push({p,method,body});const send=v=>r.fulfill({json:v});
  if(p==='/api/settings')return r.fulfill({json:{tutorialComplete:true,beginner:false}});
  if(p==='/api/status')return send({keyConfigured:true});if(p==='/api/models')return send({data:[{id:'nai-diffusion-5-full'}]});if(p==='/api/history'||p==='/api/library')return send({entries:[]});if(p==='/api/anlas')return send({pricingPolicy:'opus',calibrations:[]});if(p==='/api/comparisons')return send({entries:[],active:null});if(p==='/api/tags')return send({tags:[{tag:'garden',confidence:.8},{tag:'scenery',confidence:.7}]});if(p==='/api/request')return send({id:'fixture',images:[]});return r.fulfill({status:418,json:{error:{message:'Unexpected '+p}}});});await page.goto('/');await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();return{calls,errors};
}
async function openPositions(page){await page.getByRole('tab',{name:/角色/}).click();await page.getByRole('button',{name:'在画布中定位',exact:true}).click();await expect(page.getByRole('group',{name:'角色定位画布'})).toBeVisible();}
test('disabling the suggestions row moves the card rack up without resizing a short prompt',async({page},info)=>{
 const ctx=await setup(page,{mode:'hybrid'});await page.setViewportSize({width:1700,height:1308});const input=page.getByLabel('正面提示词',{exact:true});await input.fill('gard');await expect(page.getByRole('option').filter({has:page.locator('strong').filter({hasText:/^garden$/})})).toBeVisible();
 const editor=page.locator('.prompt-content > .prompt-editor');
 const rack=page.getByRole('region',{name:'本次正面卡片',exact:true});
 const before=await editor.boundingBox(),shelf=await page.locator('#main-tag-suggestions').boundingBox(),cards=await rack.boundingBox();
 expect((await input.boundingBox()).height).toBe(220);
 expect(shelf.y).toBeGreaterThanOrEqual(before.y+before.height);
 expect(cards.y).toBeGreaterThanOrEqual(shelf.y+shelf.height);
 expect(await page.locator('.tag-suggestions').evaluate(e=>getComputedStyle(e).position)).toBe('static');
 await expect(page.locator('.generate-dock').getByLabel('自动添加质量标签')).toBeVisible();
 await expect(page.locator('.left-scroll').getByLabel('自动添加质量标签')).toHaveCount(0);
 await page.screenshot({path:info.outputPath('inline-suggestions.png')});
 await page.getByLabel('开启关联词建议',{exact:false}).uncheck();
 await expect(page.locator('#main-tag-suggestions')).toHaveCount(0);
 // Short prompts fit their content. Closing the shelf frees space below the
 // editor, so measure the rack relative to it, independent of document scroll.
 const after=await editor.boundingBox(),moved=await rack.boundingBox();
 const released=(cards.y-before.y)-(moved.y-after.y);
 expect(released).toBeGreaterThan(100);
 expect(released).toBeGreaterThanOrEqual(shelf.height);
 expect(moved.y).toBeGreaterThanOrEqual(after.y+after.height);
 expect(after.height).toBe(before.height);
 expect((await input.boundingBox()).height).toBe(220);
 await page.reload();
 await expect(page.getByLabel('开启关联词建议',{exact:false})).not.toBeChecked();
 expect(ctx.errors).toEqual([]);
});
test('image import remembers selections across cancellation, missing fields and reload, without all-selected defaults',async({page})=>{
 const ctx=await setup(page);const metadata={model:'nai-diffusion-5-full',input:'imported garden',parameters:{width:832,height:1216,steps:25,seed:12,negative_prompt:'blur',v4_prompt:{use_coords:true,caption:{base_caption:'imported garden',char_captions:[{char_caption:'blue hair',centers:[{x:.2,y:.4}]}]}}}};
 const upload=async data=>{await page.getByLabel('上传图片读取参数',{exact:true}).setInputFiles({name:'import.png',mimeType:'image/png',buffer:withStudioMetadata(PNG,data)});const dialog=page.getByRole('dialog',{name:'从图片继续创作'});await expect(dialog.locator('.image-import-options')).toHaveAttribute('aria-busy','false');return dialog;};
 let dialog=await upload(metadata);await expect(dialog.getByRole('checkbox',{name:/^正面提示词/})).toBeChecked();for(const name of [/^负面提示词/,/^角色与位置/,/^生成设置与扩展参数/,/^种子/])await expect(dialog.getByRole('checkbox',{name})).not.toBeChecked();
 await dialog.getByRole('checkbox',{name:/^负面提示词/}).check();await dialog.getByRole('checkbox',{name:/^角色与位置/}).check();await dialog.getByLabel('追加提示词与角色',{exact:false}).check();await dialog.getByRole('button',{name:'取消',exact:true}).click();
 dialog=await upload({model:'nai-diffusion-5-full',input:'only prompt',parameters:{}});await expect(dialog.getByRole('checkbox',{name:/^负面提示词/})).toBeDisabled();await dialog.getByRole('button',{name:'取消',exact:true}).click();await page.reload();dialog=await upload(metadata);await expect(dialog.getByRole('checkbox',{name:/^负面提示词/})).toBeChecked();await expect(dialog.getByRole('checkbox',{name:/^角色与位置/})).toBeChecked();await expect(dialog.getByRole('checkbox',{name:/^种子/})).not.toBeChecked();await expect(dialog.getByLabel('追加提示词与角色',{exact:false})).toBeChecked();await page.screenshot({path:test.info().outputPath('remember-import.png')});await dialog.getByRole('button',{name:'导入所选参数',exact:true}).click();await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue(/a garden.*imported garden/s);await expect(page.getByLabel('随机种子 Seed',{exact:true})).toHaveValue('-1');expect(ctx.calls.some(c=>c.p==='/api/request')).toBe(false);expect(ctx.errors).toEqual([]);
});
test('dragging roles uses current canvas ratio and maps precise paired coordinates to the request',async({page})=>{
 const ctx=await setup(page,{state:{width:1216,height:832}});await openPositions(page);const stage=page.getByRole('group',{name:'角色定位画布'});let box=await stage.boundingBox();expect(box.width/box.height).toBeCloseTo(1216/832,2);
 const dot=page.getByLabel('拖动角色 1',{exact:true}),start=await dot.boundingBox();await page.mouse.move(start.x+start.width/2,start.y+start.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width*.28,box.y+box.height*.68,{steps:8});await page.mouse.up();await expect(page.getByLabel('选中角色 X',{exact:true})).toHaveValue('0.28');await expect(page.getByLabel('选中角色 Y',{exact:true})).toHaveValue('0.68');await expect(page.getByLabel('角色 2 X',{exact:true})).toHaveValue('0.6');
 await page.getByLabel('选中角色 X',{exact:true}).fill('0.325');await page.getByLabel('选中角色 Y',{exact:true}).fill('0.675');await dot.focus();await dot.press('Shift+ArrowRight');await expect(page.getByLabel('角色 1 X',{exact:true})).toHaveValue('0.326');await page.screenshot({path:test.info().outputPath('position-desktop.png')});
 await page.getByLabel('宽度',{exact:true}).fill('832');await page.getByLabel('高度',{exact:true}).fill('1216');await expect.poll(async()=>{const r=await stage.boundingBox();return Number((r.width/r.height).toFixed(3));}).toBeCloseTo(832/1216,2);await page.getByRole('button',{name:'完成定位',exact:true}).click();await expect(stage).toHaveCount(0);await page.locator('.generate').click();await expect.poll(()=>ctx.calls.filter(c=>c.p==='/api/request').length).toBe(1);const p=ctx.calls.find(c=>c.p==='/api/request').body.payload.novelai.body.parameters;expect(p.v4_prompt.caption.char_captions[0].centers[0]).toEqual({x:.326,y:.675});expect(p.v4_negative_prompt.caption.char_captions[0].centers[0]).toEqual({x:.326,y:.675});expect(ctx.errors).toEqual([]);
});
test('overlapping roles are selectable; variant coordinates remain isolated and mobile drag stays inside the image',async({page})=>{
 const ctx=await setup(page,{state:{characters:characters.map(c=>({...c,x:.5,y:.5}))}});await page.getByLabel('开启 A/B/C 对照').check();await page.locator('.variant-tabs button').filter({hasText:/^B/}).click();await openPositions(page);await page.getByRole('group',{name:'选择定位角色'}).getByRole('button',{name:'2 角色 2'}).click();await page.getByLabel('选中角色 X',{exact:true}).fill('0.72');await page.locator('.variant-tabs button').filter({hasText:/^A$/}).click();await expect(page.getByLabel('选中角色 X',{exact:true})).toHaveValue('0.5');await page.locator('.variant-tabs button').filter({hasText:/^B/}).click();await expect(page.getByLabel('选中角色 X',{exact:true})).toHaveValue('0.72');
 await page.setViewportSize({width:390,height:844});await page.locator('.mobile-tabs').getByRole('button',{name:'画布',exact:true}).click();const stage=page.getByRole('group',{name:'角色定位画布'});
 // ResizeObserver fits the stage to the new phone viewport after the tab switches.
 await stage.click({trial:true});
 const box=await stage.boundingBox();
 await stage.click({position:{x:box.width*.35,y:box.height*.55}});await expect(page.getByLabel('选中角色 X',{exact:true})).toHaveValue('0.35');expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);await page.screenshot({path:test.info().outputPath('position-mobile.png'),fullPage:true});await page.getByRole('button',{name:'完成定位',exact:true}).click();expect(ctx.errors).toEqual([]);
});

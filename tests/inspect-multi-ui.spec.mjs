import {test,expect} from '@playwright/test';
import {PNG} from 'pngjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';

function fixture(name,input,seed){
 const image=new PNG({width:32,height:32});
 image.data.fill(215);
 const raw=PNG.sync.write(image);
 const buffer=input==null?raw:withStudioMetadata(raw,{
  model:'nai-diffusion-5-full',input,parameters:{seed,steps:23,scale:5,width:832,height:1216}
 });
 return {name,mimeType:'image/png',buffer};
}

async function setup(page){
 const errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(version=>{
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-share-release-seen-v1',version);
 },RELEASE_CONFIG.version);
 await page.route('**/api/**',route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(req.method()!=='GET')writes.push(path);
  const json=path==='/api/status'?{keyConfigured:false}:path==='/api/settings'?{tutorialComplete:true,beginner:false}
   :{data:[],entries:[],items:[],categories:[],calibrations:[],privateKeys:[],active:null};
  return route.fulfill({json});
 });
 await page.goto('/');
 const prompt=page.getByLabel('正面提示词',{exact:true});
 await prompt.fill('original draft');
 const dialog=page.getByRole('dialog',{name:'从图片继续创作'});
 return {dialog,prompt,errors,writes,button:name=>dialog.getByRole('button',{name,exact:true})};
}

test('multi-image comparison toggles baseline, tags and raw data, then applies only the chosen image',async({page})=>{
 const {dialog,prompt,button,errors,writes}=await setup(page);
 await page.getByLabel('上传图片读取参数').setInputFiles([
  fixture('sea.png','sea, blue sky',606),fixture('sea.png','sea, red sky',0),fixture('plain.png')
 ]);
 await expect(dialog.locator('.inspect-slot').last()).toContainText('无生成参数');
 await expect(dialog.locator('.inspect-table')).toContainText('606');
 await expect(dialog.locator('td ins').first()).toHaveText('red sky');
 await dialog.getByLabel('基准图').selectOption({index:1});
 await button('按文字').click();
 await expect(dialog.locator('td ins').first()).toHaveText('blue');
 await expect(dialog.locator('td del').first()).toHaveText('red');
 await button('移除图片 C').click();
 await expect(dialog.locator('.inspect-table')).not.toContainText('步数');
 await dialog.getByLabel('只看差异').uncheck();
 await expect(dialog.locator('.inspect-table')).toContainText('步数');
 await button('查看 B 的参数').click();
 await expect(dialog.locator('.inspect-main-image')).toBeVisible();
 await button('下一张图片').click();
 await expect(dialog.locator('.inspect-summary')).toHaveText('sea, blue sky');
 await page.keyboard.press('ArrowLeft');
 await expect(dialog.locator('.inspect-summary')).toHaveText('sea, red sky');
 await button('对比').click();
 await expect(dialog.getByLabel('基准图').locator('option:checked')).toContainText('B ·');
 await expect(button('按文字')).toHaveAttribute('aria-pressed','true');
 await button('参数').click();
 await button('原始数据').click();
 await expect(dialog.locator('.inspect-raw')).toContainText('red sky');
 await button('参数').click();
 await expect(prompt).toHaveValue('original draft');
 await dialog.getByRole('checkbox',{name:/^种子/}).check();
 await button('导入所选参数').click();
 await expect(prompt).toHaveValue('sea, red sky');
 await expect(page.getByLabel('随机种子 Seed',{exact:true})).toHaveValue('0');
 await page.getByRole('button',{name:'导入图片',exact:true}).click();
 await expect(dialog.locator('.inspect-slot')).toHaveCount(2);
 await button('清空').click();
 await expect(dialog).toHaveCount(0);
 expect(writes.filter(p=>/request|generation|native/.test(p))).toEqual([]);
 expect(errors).toEqual([]);
});

test('drop and paste append without losing a valid image, errors are isolated and clear cancels pending reads',async({page})=>{
 const {dialog,button,errors,prompt}=await setup(page);
 await page.setViewportSize({width:390,height:844});
 const source=fixture('valid.png','garden',20);
 await page.locator('.app').first().evaluate((el,bytes)=>{
  const transfer=new DataTransfer();
  transfer.items.add(new File([new Uint8Array(bytes)],'garden.png',{type:'image/png'}));
  transfer.items.add(new File(['not an image'],'broken.png',{type:'image/png'}));
  el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer}));
 },[...source.buffer]);
 await expect(dialog.locator('.inspect-slot').last()).toContainText('读取失败');
 await dialog.evaluate((el,bytes)=>{
  const transfer=new DataTransfer();
  transfer.items.add(new File([new Uint8Array(bytes)],'pasted.png',{type:'image/png'}));
  el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:transfer}));
 },[...fixture('plain.png').buffer]);
 await expect(dialog).toContainText('这张图片没有可导入的生成参数');
 await expect(dialog.locator('.inspect-main-image')).toBeVisible();
 expect((await dialog.locator('.inspect-main-image').boundingBox()).width).toBeGreaterThan(225);
 await dialog.getByRole('button',{name:/查看图片 A/}).click();
 await expect(dialog.locator('.inspect-summary')).toContainText('garden');
 await button('对比').click();
 expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
 await dialog.getByLabel('继续添加图片').setInputFiles(Array.from({length:7},()=>source));
 await expect(dialog.locator('.inspect-slot')).toHaveCount(8);
 await expect(dialog).toContainText('最多暂存 8 张');
 await button('清空').click();
 await expect(dialog).toHaveCount(0);
 await page.getByLabel('上传图片读取参数').setInputFiles(source);
 // One image fills the main viewer without a duplicate thumbnail strip.
 await expect(dialog.locator('.inspect-main-image')).toBeVisible();
 await expect(dialog.locator('figcaption')).toContainText('A · valid.png');
 await expect(button('对比')).toBeDisabled();
 await expect(dialog.locator('.inspect-slot')).toHaveCount(0);
 await expect(dialog.locator('.inspect-summary')).toContainText('garden');
 await button('取消').click();
 await expect(prompt).toHaveValue('original draft');
 expect(errors).toEqual([]);
});

test('switching images during reference preparation cancels the old selection',async({page})=>{
 const {button,dialog,errors}=await setup(page);
 await page.getByLabel('上传图片读取参数').setInputFiles([fixture('first.png','garden',1),fixture('second.png','lake',2)]);
 await expect(dialog.locator('.inspect-slot').last()).toContainText('Seed 2');
 await button('参数').click();
 // Hold the two model-specific reference decodes until another image is selected.
 await page.evaluate(()=>{
  const Original=window.Image, pending=[];
  window.Image=class extends Original {
   set src(value){pending.push(()=>{super.src=value;});}
  };
  window.finishReferences=()=>{window.Image=Original;pending.forEach(start=>start());return pending.length;};
 });
 await button('设为精准参考').click();
 await expect(button('正在准备参考图…')).toBeDisabled();
 await button('下一张图片').click();
 expect(await page.evaluate(()=>window.finishReferences())).toBe(2);
 await expect(button('设为精准参考')).toBeEnabled();
 await expect(dialog.locator('.inspect-summary')).toHaveText('lake');
 expect(await page.getByText('已添加精准参考，生成尺寸保持不变。').count()).toBe(0);
 await button('设为精准参考').click();
 await expect(dialog).toHaveCount(0);
 await expect(page.getByText('已添加精准参考，生成尺寸保持不变。')).toBeVisible();
 expect(errors).toEqual([]);
});

test('unexpected structured fields in one file do not break the inspector or discard the draft',async({page})=>{
 const {dialog,button,prompt,errors}=await setup(page);
 const bad=fixture('mixed.png');
 bad.buffer=withStudioMetadata(bad.buffer,{model:{version:'5'},input:'forest',parameters:{sampler:{id:'k_euler'},seed:12}});
 await page.getByLabel('上传图片读取参数').setInputFiles(bad);
 await expect(dialog.locator('.image-import-options')).toHaveAttribute('aria-busy','false');
 await expect(dialog.getByRole('alert')).toContainText('生成设置格式异常');
 expect(errors).toEqual([]);
 await button('取消').click();
 await expect(prompt).toHaveValue('original draft');
});

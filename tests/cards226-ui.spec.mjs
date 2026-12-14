import {test,expect} from '@playwright/test';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';
import {defaults} from '../src/lib/request.mjs';
import {insertCard} from '../src/lib/prompt-cards.mjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';

const style={id:'style-fixture',title:'水彩',kind:'style',text:'watercolor',revision:2};
const negative={id:'negative-fixture',title:'旧负面',kind:'negative',text:'blur, old tag, grain, old tag, border',revision:6};
const newer={...negative,text:'blur, grain, border',revision:7};

test.beforeEach(async ({page})=>{
  await page.addInitScript(version=>{
    if(window!==window.top)return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('lucifer-share-auto-update-check-v1','off');
    localStorage.setItem('lucifer-share-release-seen-v1',version);
  },RELEASE_CONFIG.version);
});

async function setup(page,patch={},entries=[style,newer]){
 const errors=[],writes=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(state=>{
  if(window!==window.top)return;
  if(!localStorage.getItem('novelai-studio-v1'))localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
  localStorage.setItem('lucifer-tag-suggestions-v1','off');
  localStorage.setItem('lucifer-prompt-layout-v1',JSON.stringify({version:1,mode:'classic'}));
 },{...defaults(),prompt:'',quality:false,negative:'',seed:0,...patch});
 await page.route('**/api/**',route=>{
  const path=new URL(route.request().url()).pathname;
  const send=json=>route.fulfill({json});
  if(route.request().method()!=='GET'){
   writes.push(path);
   return route.fulfill({status:418,json:{error:{message:'Blocked test write'}}});
  }
  if(path==='/api/settings')return send({tutorialComplete:true,beginner:false});
  if(path==='/api/status')return send({keyConfigured:true});
  if(path==='/api/models')return send({data:[{id:'nai-diffusion-5-full'}]});
  if(path==='/api/anlas')return send({pricingPolicy:'opus',calibrations:[],entries:[]});
  if(path==='/api/library')return send({entries});
  if(path==='/api/library/categories')return send({categories:['画风']});
  if(path.startsWith('/api/library/'))return send(entries.find(e=>e.id===path.split('/').at(-1)));
  return send({entries:[],active:null,available:false});
 });
 await page.goto('/');
 const positive=page.getByLabel('正面提示词',{exact:true});
 await expect(positive).toBeEditable();
 return {positive,check(){expect(errors).toEqual([]);expect(writes).toEqual([]);}};
}
const button=(root,name)=>root.getByRole('button',{name,exact:true});
const persisted=page=>page.evaluate(()=>JSON.parse(localStorage.getItem('novelai-studio-v1')).state);
async function preview(page){
 const text=await page.locator('.json-dialog pre').textContent();
 expect(text).not.toMatch(/instanceId|presetId|textDigest|originalText|promptCards|negativeCards/);
 return JSON.parse(text).novelai.body;
}

test('T1 empty field, replace all, review before deleting edits, restore, native undo and local edit',async({page},info)=>{
 const {positive,check}=await setup(page);
 await button(page,'添加卡片').click();
 await button(page,'使用卡片 水彩').click();
 await expect(positive).toHaveValue(style.text);
 await button(page,'收起卡片').click();
 const slot=page.locator('.hanging-card-slot');
 await expect(slot).toContainText('原样');
 await positive.press('Control+a');
 await page.keyboard.insertText('ordinary scene');
 await expect(slot).toContainText('已改写');
 expect((await preview(page)).input).toBe('ordinary scene');
 await button(page,'移除卡片 水彩').click();
 await expect(positive).toHaveValue('ordinary scene');
 const details=page.getByRole('region',{name:'卡片详情 水彩'});
 await expect(details).toContainText(style.text);
 await expect(details).toContainText('ordinary scene');
 await expect(button(details,'移除卡片和改写文字')).toBeVisible();
 await details.screenshot({path:info.outputPath('edited.png')});
 await button(details,'保留改写').click();
 await expect(positive).toHaveValue('ordinary scene');
 await slot.getByText('查看变化').click();
 await button(details,'恢复原卡').click();
 await expect(positive).toHaveValue(style.text);
 await expect(slot).toContainText('原样');
 await positive.press('Control+z');
 await expect(positive).toHaveValue('ordinary scene');
 await expect(slot).toContainText('已改写');
 await positive.press('Control+z');
 await expect(positive).toHaveValue(style.text);
 await expect(slot).toContainText('原样');
 await button(page,'编辑已用卡片 水彩').click();
 await expect(button(details,'编辑库卡')).toBeVisible();
 await button(details,'只改本次').click();
 const local=details.getByLabel('本次卡片文字',{exact:true});
 await local.fill('1.3::watercolor::');
 await local.press('Control+Enter');
 await button(details,'应用到本次').click();
 await expect(positive).toHaveValue('1.3::watercolor::');
 await expect(slot).toContainText('已改写');
 await button(page,'清空正面提示词').click();
 await expect(slot).toHaveCount(0);
 await positive.press('Control+z');
 await expect(slot).toContainText('已改写');
 await expect(positive).toHaveValue('1.3::watercolor::');
 check();
});

test('T1 repeated cards with shared prefix paste detach together, unlink retains prompt and can be undone',async({page})=>{
 const first=insertCard('',0,0,style);
 const pair=insertCard(first.text,first.text.length,first.text.length,style,first.cards);
 const {positive,check}=await setup(page,{prompt:pair.text,promptCards:pair.cards});
 const slots=page.locator('.hanging-card-slot');
 await expect(slots).toHaveCount(2);
 await positive.press('Control+a');
 await page.keyboard.insertText('watercolor, night');
 await expect(page.locator('.hanging-card-slot.detached')).toHaveCount(2);
 await positive.press('Control+z');
 await expect(positive).toHaveValue(pair.text);
 await expect(slots.getByText('原样')).toHaveCount(2);
 await positive.press('Control+Shift+z');
 await expect(slots.getByText('已脱离')).toHaveCount(2);
 await button(page,'移除卡片 水彩').first().click();
 await expect(slots).toHaveCount(1);
 await expect(positive).toHaveValue('watercolor, night');
 await button(page,'撤销应用').click();
 await expect(slots.getByText('已脱离')).toHaveCount(2);
 expect((await preview(page)).input).toBe('watercolor, night');
 check();
});

test('T2 old negative versions stay unchanged until reviewed, can be updated and undone, including on mobile',async({page},info)=>{
 const old=insertCard('',0,0,negative,[],'negative');
 const {check}=await setup(page,{prompt:'garden',negative:old.text,negativeCards:old.cards});
 await page.getByRole('tab',{name:/负面 Undesired/}).click();
 const input=page.getByLabel('负面提示词',{exact:true});
 const slot=page.locator('.hanging-card-slot');
 await expect(slot).toContainText('库有新版');
 await expect(slot).toContainText('原样');
 await expect(input).toHaveValue(old.text);
 await slot.getByText('查看变化').click();
 const details=page.getByRole('region',{name:'卡片详情 旧负面'});
 await expect(details).toContainText('第 6 版');
 await expect(details).toContainText('卡库第 7 版');
 await expect(details.locator('mark').filter({hasText:'old tag'})).toHaveCount(2);
 await button(details,'保留旧词').click();
 expect((await preview(page)).parameters.negative_prompt).toBe(old.text);
 await input.press('Control+a');
 await page.keyboard.insertText('local edits');
 await expect(slot).toContainText('已改写');
 await expect(slot).toContainText('库有新版');
 await page.setViewportSize({width:390,height:844});
 await slot.getByText('查看变化').click();
 await expect(details).toContainText('local edits');
 await expect(details).toContainText(old.text);
 await expect(details).toContainText(newer.text);
 const dock=await page.locator('.generate-dock').boundingBox();
 const actions=await details.locator('footer').boundingBox();
 expect(actions.y+actions.height).toBeLessThanOrEqual(dock.y);
 await details.screenshot({path:info.outputPath('version-mobile.png')});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
 await button(details,'更新本次').click();
 await expect(input).toHaveValue(newer.text);
 await expect(slot).toContainText('原样');
 await expect(slot).not.toContainText('库有新版');
 await expect.poll(async()=>(await persisted(page)).negativeCards[0].revision).toBe(7);
 await input.press('Control+z');
 await expect(input).toHaveValue('local edits');
 await expect(slot).toContainText('库有新版');
 await expect(slot).toContainText('已改写');
 check();
});

test('T2 missing revision stays unknown and PNG with library text cannot manufacture a link',async({page})=>{
 const legacy={instanceId:'legacy',presetId:style.id,title:style.title,text:'edited',start:0,end:6,edited:true};
 const {positive,check}=await setup(page,{prompt:'edited',promptCards:[legacy]});
 const slot=page.locator('.hanging-card-slot');
 await expect(slot).toContainText('来源版本未知');
 await expect(slot).not.toContainText('库有新版');
 await slot.getByText('查看变化').click();
 await expect(page.getByText(/旧草稿没有保存挂卡原文/)).toBeVisible();
 await expect(button(page,'恢复原卡')).toHaveCount(0);
 await button(page,'保留改写').click();
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=','base64');
 const buffer=withStudioMetadata(png,{model:'nai-diffusion-5-full',input:style.text,parameters:{}});
 await page.getByLabel('上传图片读取参数',{exact:true}).setInputFiles({name:'fixture.png',mimeType:'image/png',buffer});
 const dialog=page.getByRole('dialog',{name:'从图片继续创作'});
 await expect(dialog.locator('.image-import-options')).toHaveAttribute('aria-busy','false');
 await button(dialog,'导入所选参数').click();
 await expect(positive).toHaveValue(style.text);
 await expect(slot).toHaveCount(0);
 check();
});

test('T1 role card keeps its stable ID after reorder, composition and disabling',async({page})=>{
 const role=id=>({id,prompt:'',negative:'',enabled:true,x:.5,y:.5});
 const {check}=await setup(page,{prompt:'sky',characters:[role('a'),role('b')]});
 await page.getByRole('tab',{name:/^角色/}).click();
 const rack=page.getByRole('region',{name:'角色 2 正面卡片'});
 await button(rack,'添加卡片').click();
 await button(rack,'使用卡片 水彩').click();
 await expect(rack).toContainText('原样');
 await button(page,'上移角色 2').click();
 const input=page.getByLabel('角色 1 正面提示词',{exact:true});
 await expect(input).toHaveValue(style.text);
 await input.focus();
 await input.evaluate(el=>el.setSelectionRange(0,5));
 const cdp=await page.context().newCDPSession(page);
 await cdp.send('Input.imeSetComposition',{text:'shui',selectionStart:4,selectionEnd:4});
 await cdp.send('Input.insertText',{text:'水'});
 await cdp.detach();
 await expect(input).toHaveValue('水color');
 const first=page.getByRole('region',{name:'角色 1 正面卡片'});
 await expect(first).toContainText('已改写');
 await page.getByLabel('启用角色 1',{exact:true}).uncheck();
 await button(first,'编辑已用卡片 水彩').click();
 await expect(first).toContainText('角色已停用');
 const captions=(await preview(page)).parameters.v4_prompt.caption.char_captions;
 expect(captions.map(c=>c.char_caption)).toEqual(['']);
 await expect.poll(async()=>(await persisted(page)).characters[0].promptCards?.[0]?.characterId).toBe('b');
 check();
});

test('T2 metadata-only update can be undone, local edits keep delimiters and opening the library reads its own text',async({page})=>{
 const initial=insertCard('sky',3,3,style);
 const {positive,check}=await setup(page,{prompt:initial.text,promptCards:initial.cards},[{...style,revision:3}]);
 const slot=page.locator('.hanging-card-slot');
 await expect(slot).toContainText('库有新版');
 await slot.getByText('查看变化').click();
 await expect(page.getByText('库卡文字与本次相同。')).toBeVisible();
 await button(page,'更新本次').click();
 await expect(slot).not.toContainText('库有新版');
 await expect(positive).toHaveValue('sky, watercolor');
 await button(page,'撤销应用').click();
 await expect(slot).toContainText('库有新版');
 await slot.getByText('查看变化').click();
 await button(page,'只改本次').click();
 const local=page.getByLabel('本次卡片文字',{exact:true});
 await expect(local).toHaveValue('watercolor');
 await local.fill('oil paint');
 await button(page,'应用到本次').click();
 await expect(positive).toHaveValue('sky, oil paint');
 await button(page,'编辑已用卡片 水彩').click();
 await button(page,'编辑库卡').click();
 await expect(page.getByLabel('预设提示词',{exact:true})).toHaveValue('watercolor');
 await button(page,'关闭功能面板').click();
 await expect(positive).toHaveValue('sky, oil paint');
 check();
});

test('T1 a character preset instantiates new owners without detaching either card',async({page})=>{
 const main=insertCard('',0,0,style,[],'character:original:prompt');
 const old=insertCard('',0,0,negative,[],'character:original:negative');
 const role={id:'original',prompt:main.text,promptCards:main.cards,negative:old.text,negativeCards:old.cards,enabled:true,x:.5,y:.5};
 const preset={id:'role-fixture',kind:'character',title:'双卡角色',payload:{characters:[role]}};
 const {check}=await setup(page,{prompt:'garden'},[style,newer,preset]);
 await button(page,'卡片 / 预设').click();
 await button(page.locator('.library-card').filter({hasText:'双卡角色'}),'应用角色').click();
 const positive=page.getByRole('region',{name:'角色 1 正面卡片'});
 await expect(positive).toContainText('原样');
 await page.getByRole('tablist',{name:'角色 1 正负面提示词'}).getByRole('tab',{name:/负面/}).click();
 const rack=page.getByRole('region',{name:'角色 1 负面卡片'});
 await expect(rack).toContainText('原样');
 await expect(rack).toContainText('库有新版');
 await rack.getByText('查看变化').click();
 await button(rack,'更新本次').click();
 await expect(page.getByLabel('角色 1 负面提示词',{exact:true})).toHaveValue(newer.text);
 await expect.poll(async()=>(await persisted(page)).characters[0]?.negativeCards?.[0]?.revision).toBe(7);
 const [saved]=(await persisted(page)).characters;
 expect(saved.id).not.toBe(role.id);
 expect(saved.negativeCards[0].characterId).toBe(saved.id);
 expect(saved.promptCards[0].characterId).toBe(saved.id);
 check();
});

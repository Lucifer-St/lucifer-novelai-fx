import {test,expect} from '@playwright/test';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';
import {defaults} from '../src/lib/request.mjs';
import {PROMPT_LAYOUT_KEY} from '../src/lib/prompt-layout.mjs';

const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mP8z8AARIQBAAoAAv+w4x8AAAAASUVORK5CYII=','base64');
const roles=Array.from({length:6},(_,i)=>({
  id:`role-${i}`, name:i===1?'银发女主':'长备注名'.repeat(7),
  enabled:i!==1, prompt:'silver hair, '.repeat(65), negative:`avoid ${i}`, x:.3, y:.7,
  promptCards:i===1?[{instanceId:'hair',presetId:'silver',title:'发色',start:0,end:11,text:'silver hair'}]:[],
}));

test.beforeEach(async ({page})=>{
  await page.addInitScript(version=>{
    if(window!==window.top)return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('lucifer-share-auto-update-check-v1','off');
    localStorage.setItem('lucifer-share-release-seen-v1',version);
  },RELEASE_CONFIG.version);
});

async function setup(page,merged=false,beginner=false){
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({state,layoutKey,merged})=>{
    localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
    localStorage.setItem('lucifer-tag-suggestions-v1','off');
    localStorage.setItem(layoutKey,JSON.stringify({version:1,mode:merged?'merged':'classic',characters:{'role-1':true}}));
  },{state:{...defaults(),prompt:'garden, '.repeat(100),characters:roles},layoutKey:PROMPT_LAYOUT_KEY,merged});
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    const send=json=>route.fulfill({json});
    if(path==='/api/settings'){
      if(route.request().method()==='POST')beginner=route.request().postDataJSON().beginner;
      return send({tutorialComplete:true,beginner});
    }
    if(path==='/api/status')return send({keyConfigured:true,generationJobs:true,opusBatch:true});
    if(path==='/api/models')return send({data:[{id:'nai-diffusion-5-full'},{id:'nai-diffusion-4-5-full'}]});
    if(path==='/api/anlas')return send({pricingPolicy:'opus',calibrations:[],entries:[]});
    return send({entries:[],active:null,available:false});
  });
  await page.goto('/');
  await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();
  return errors;
}

for(const merged of [false,true])test(`role shortcuts preserve text, selection and disabled roles (${merged?'merged':'classic'})`,async({page})=>{
  const errors=await setup(page,merged);
  const jumps=page.getByRole('group',{name:'角色直达'});
  const role=page.getByLabel('角色 2 正面提示词',{exact:true});
  const first=page.getByLabel('正面提示词',{exact:true});
  const original=await first.elementHandle();
  if(!merged)await expect(page.getByRole('tab',{name:/^角色/})).toContainText('启用 5 / 6');
  await jumps.getByRole('button',{name:/跳到角色 2.*银发女主.*停用/}).click();
  await expect(role).toBeFocused();
  await expect(role).toBeInViewport();
  await expect(page.getByLabel('启用角色 2',{exact:true})).not.toBeChecked();
  await role.evaluate(el=>el.setSelectionRange(7,11));
  await jumps.getByRole('button',{name:/跳到角色 6/}).click();
  await expect(page.getByLabel('角色 6 正面提示词',{exact:true})).toBeInViewport();
  await expect(jumps).toBeInViewport();
  await jumps.getByRole('button',{name:/跳到角色 2/}).click();
  expect(await role.evaluate(el=>[el.selectionStart,el.selectionEnd])).toEqual([7,11]);
  await page.getByLabel('启用角色 2',{exact:true}).check();
  if(merged)await page.getByRole('button',{name:'返回主提示词',exact:true}).click();
  else await page.getByRole('tab',{name:'提示词',exact:true}).click();
  await expect(first).toBeInViewport();
  expect(await original.evaluate(el=>el.isConnected)).toBe(true);
  if(!merged)await expect(page.getByRole('tab',{name:/^角色/})).toContainText('启用 6 / 6');
  expect(errors).toEqual([]);
});

test('mobile shortcuts sit between the workspace tabs and generation dock in a long merged prompt',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const errors=await setup(page,true);
  await page.getByRole('button',{name:/跳到角色 6/}).click();
  const rect=selector=>page.locator(selector).boundingBox();
  const [tabs,bar,field,dock]=await Promise.all([
    rect('.mobile-tabs'),rect('.prompt-navigation'),
    page.getByLabel('角色 6 正面提示词',{exact:true}).boundingBox(),rect('.generate-dock'),
  ]);
  expect(bar.y).toBeGreaterThanOrEqual(tabs.y+tabs.height);
  expect(field.y).toBeGreaterThan(bar.y+bar.height);
  expect(field.y).toBeLessThan(dock.y);
  expect(dock.y+dock.height).toBeLessThanOrEqual(845);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});

test('copy and remove are separated and undo restores the original role, cards and coordinates',async({page})=>{
  const errors=await setup(page);
  await page.getByRole('button',{name:/跳到角色 2/}).click();
  await page.getByLabel('使用角色位置坐标',{exact:true}).check();
  const copy=page.getByLabel('复制角色 2',{exact:true});
  const remove=page.getByLabel('移除角色 2',{exact:true});
  const left=await copy.boundingBox(),right=await remove.boundingBox();
  expect(right.x-left.x-left.width).toBeGreaterThanOrEqual(left.width);
  await copy.click();
  await expect(page.getByLabel('角色 3 备注名',{exact:true})).toHaveValue('银发女主 副本');
  await remove.click();
  await expect(page.getByLabel('角色 2 备注名',{exact:true})).toHaveValue('银发女主 副本');
  await page.getByRole('button',{name:'撤销移除',exact:true}).click();
  await expect(page.getByLabel('角色 2 备注名',{exact:true})).toHaveValue('银发女主');
  await expect(page.getByLabel('启用角色 2',{exact:true})).not.toBeChecked();
  await expect(page.getByLabel('角色 2 X',{exact:true})).toHaveValue('0.3');
  await expect(page.getByLabel('角色 2 Y',{exact:true})).toHaveValue('0.7');
  await expect(page.getByLabel('角色 2 正面提示词',{exact:true})).toHaveValue(roles[1].prompt);
  const rack=page.getByRole('region',{name:'角色 2 正面卡片',exact:true});
  await expect(rack.getByLabel('编辑已用卡片 发色',{exact:true})).toBeVisible();
  await page.getByRole('tablist',{name:'角色 2 正负面提示词'}).getByRole('tab',{name:/负面/}).click();
  await expect(page.getByLabel('角色 2 负面提示词',{exact:true})).toHaveValue(roles[1].negative);
  expect(errors).toEqual([]);
});

test('common settings precede reference panels and new references reopen collapsed panels',async({page})=>{
  const errors=await setup(page);
  const precise=page.locator('.v5-precise:not(.reference-panel)');
  await expect(precise).toHaveJSProperty('open',false);
  const ordered=[
    ...['宽度','生成数量','随机种子 Seed','采样步数 Steps','引导强度 Guidance','采样器 Sampler'].map(label=>page.getByLabel(label,{exact:true})),
    page.locator('.comparison-controls'),precise,
  ];
  const top=await Promise.all(ordered.map(control=>control.evaluate(el=>el.getBoundingClientRect().top)));
  expect(top).toEqual([...top].sort((a,b)=>a-b));
  const upload=()=>precise.locator('input[type=file]').setInputFiles({name:'ref.png',mimeType:'image/png',buffer:png});
  await upload();
  await expect(precise).toHaveJSProperty('open',true);
  await expect(precise.locator('summary')).toContainText('1 张启用');
  await precise.locator('summary').click();
  await page.getByLabel('随机种子 Seed',{exact:true}).fill('123');
  await expect(precise).toHaveJSProperty('open',false);
  await upload();
  await expect(precise.locator('summary')).toContainText('2 张启用');
  await expect(precise).toHaveJSProperty('open',true);
  await page.getByLabel('图像模型',{exact:true}).selectOption('nai-diffusion-4-5-full');
  const vibe=page.locator('.reference-panel');
  await expect(vibe).toHaveJSProperty('open',false);
  await vibe.locator('summary').click();
  await vibe.getByRole('button',{name:'添加 Vibe 参考图'}).click();
  await expect(precise.locator('summary')).toContainText('已暂停');
  await expect(vibe.locator('summary')).toContainText('0/1 张已编码');
  await vibe.getByRole('checkbox',{name:/用于本次生成/}).uncheck();
  await expect(vibe).toHaveJSProperty('open',true);
  await expect(vibe.locator('summary')).toContainText('已暂停');
  expect(errors).toEqual([]);
});

test('share beginner mode keeps references and local suggestions, expanding restores existing settings',async({page})=>{
  const errors=await setup(page,false,true);
  const field=label=>page.getByLabel(label,{exact:true});
  const seed=field('随机种子 Seed');
  const steps=field('采样步数 Steps');
  await expect(field('宽度')).toBeVisible();
  await expect(seed).toBeHidden();
  await expect(steps).toBeHidden();
  await expect(page.locator('.v5-precise summary')).toBeVisible();
  await page.getByLabel('开启关联词建议').check();
  await expect(field('标签建议模式')).toHaveValue('local');
  await expect(page.locator('.suggestion-settings')).toContainText('分享版使用随包本地词表');
  await page.getByRole('button',{name:'展开高级参数'}).click();
  await expect(seed).toBeVisible();
  await expect(steps).toBeVisible();
  await seed.fill('321');
  await page.getByRole('button',{name:'更多工具',exact:true}).click();
  await page.getByRole('menuitem',{name:'切换新手与完整模式'}).click();
  await expect(seed).toBeHidden();
  await page.getByRole('button',{name:'展开高级参数'}).click();
  await expect(seed).toHaveValue('321');
  expect(errors).toEqual([]);
});

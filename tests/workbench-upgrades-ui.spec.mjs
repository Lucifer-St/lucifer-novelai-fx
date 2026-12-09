import {test,expect} from '@playwright/test';
import {defaults} from '../src/lib/request.mjs';
import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';

const PNG_B64='iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mP8z8AARIQBAAoAAv+w4x8AAAAASUVORK5CYII=';
const PNG=`data:image/png;base64,${PNG_B64}`;
const PNG_BUF=Buffer.from(PNG_B64,'base64');

async function setup(page,{skin='classic',state={}}={}){
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({s,skin,version})=>{
    localStorage.setItem('lucifer-share-release-seen-v1',version);
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state:s}));
    localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:skin,loadingSkin:'claire-noire',motion:'off',characterDecorations:true}));
    localStorage.setItem('lucifer-tag-suggestions-v1','local');
  },{s:{...defaults(),prompt:'1girl, silver hair, silver hair',seed:-1,...state},skin,version:RELEASE_NOTES.version});

  const historyEntry={
    id:'res-1',
    createdAt:'2026-12-09T01:00:00Z',
    prompt:'1girl, moonlight, serene',
    requestUrl:'/api/results/res-1/request.json',
    images:[{url:PNG,name:'res-1.png'}],
  };

  await page.route('**/api/**',route=>{
    const p=new URL(route.request().url()).pathname;
    if(p==='/api/status')return route.fulfill({json:{keyConfigured:true,generationJobs:true,opusBatch:true}});
    if(p==='/api/settings')return route.fulfill({json:{tutorialComplete:true,beginner:false}});
    if(p==='/api/models')return route.fulfill({json:{data:[{id:'nai-diffusion-5-full'},{id:'nai-diffusion-4-5-full'},{id:'nai-diffusion-4-5-curated'},{id:'nai-diffusion-5-curated'}]}});
    if(p==='/api/history')return route.fulfill({json:{entries:[historyEntry]}});
    if(p==='/api/results/res-1/request.json')return route.fulfill({json:{
      model:'nai-diffusion-5-full',
      novelai:{
        endpoint:'/ai/generate-image',
        body:{
          model:'nai-diffusion-5-full',
          input:'1girl, moonlight, serene',
          action:'generate',
          parameters:{width:832,height:1216,steps:25,scale:5.5,cfg_rescale:0.15,sampler:'k_euler_ancestral',seed:987654321,negative_prompt:'lowres'},
        },
      },
    }});
    if(p==='/api/anlas')return route.fulfill({json:{pricingPolicy:'opus',calibrations:[],sessionTotal:0}});
    if(p==='/api/library')return route.fulfill({json:{entries:[{id:'c1',kind:'snippet',title:'夜色卡',category:'氛围',text:'moonlight, night sky'}]}});
    if(p==='/api/comparisons')return route.fulfill({json:{entries:[],active:null}});
    if(p==='/api/danbooru/favorites')return route.fulfill({json:{entries:[]}});
    return route.fulfill({json:{entries:[]}});
  });
  await page.route('**/glossary/zh-cn.json',r=>r.fulfill({json:{version:1,terms:{'silver hair':'银发'}}}));
  await page.goto('/');
  await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();
  return {errors};
}

test('V4.5 uses unified precise reference UI and retains reference images across model switches',async({page})=>{
  const {errors}=await setup(page);
  const fileInput=page.locator('.v5-precise input[type="file"]');
  await fileInput.setInputFiles({name:'ref.png',mimeType:'image/png',buffer:PNG_BUF});
  await expect(page.getByText('参考图 1',{exact:true})).toBeVisible();
  await expect(page.getByLabel('参考图 1 类型',{exact:true})).toBeVisible();

  await page.getByLabel('图像模型',{exact:true}).selectOption('nai-diffusion-4-5-full');
  await expect(page.getByText('参考图 1',{exact:true})).toBeVisible();
  await expect(page.getByLabel('参考图 1 强度 Strength',{exact:true})).toBeVisible();
  await expect(page.getByLabel('参考图 1 保真度 Fidelity',{exact:true})).toBeVisible();
  await expect(page.locator('.v5-precise.reference-panel')).toBeVisible();

  await page.getByLabel('图像模型',{exact:true}).selectOption('nai-diffusion-5-full');
  await expect(page.getByText('参考图 1',{exact:true})).toBeVisible();
  await expect(page.getByLabel('尽量保留原服装',{exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('dark skins paint dark quick cards and ExS-TiA Magica uses purple accent',async({page})=>{
  const {errors}=await setup(page,{skin:'exstia-magica'});
  const statusBorder=await page.locator('.statusbar').evaluate(el=>getComputedStyle(el).borderBottomColor);
  expect(statusBorder).toBe('rgb(124, 88, 196)');

  await page.getByRole('button',{name:'添加卡片',exact:true}).first().click();
  const quickCardBg=await page.locator('.quick-card').first().evaluate(el=>getComputedStyle(el).backgroundColor);
  expect(quickCardBg).not.toBe('rgb(255, 255, 255)');
  expect(errors).toEqual([]);
});

test('recipe quick-view locks seed without clobbering prompt, Opus ratios fit inspector, and prompt/character tools work',async({page})=>{
  await page.setViewportSize({width:1440,height:960});
  const {errors}=await setup(page);

  await page.getByRole('button',{name:'更多工具',exact:true}).click();
  await expect(page.getByRole('menuitem',{name:'快捷键速查'})).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('tab',{name:'历史',exact:true}).click();
  await page.locator('.history-item').first().click();
  await page.getByRole('tab',{name:'参数',exact:true}).click();
  await page.getByRole('button',{name:'配方速览'}).click();
  await expect(page.getByRole('region',{name:'当前图片配方速览'})).toContainText('987654321');
  await page.getByRole('button',{name:'锁定 Seed'}).click();
  await expect(page.getByLabel('随机种子 Seed',{exact:true})).toHaveValue('987654321');
  await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('1girl, silver hair, silver hair');

  await expect(page.locator('#positive-panel .prompt-metrics')).toContainText('t');
  await page.getByLabel('整理正面提示词',{exact:true}).click();
  await page.getByRole('menuitem',{name:'去除重复标签',exact:true}).click();
  await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('1girl, silver hair');
  await page.getByLabel('正面提示词',{exact:true}).press('Control+z');
  await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('1girl, silver hair, silver hair');

  await page.getByRole('button',{name:'添加角色',exact:true}).click();
  await page.getByRole('button',{name:'添加角色',exact:true}).click();
  await page.getByLabel('角色 1 备注名',{exact:true}).fill('银发女主');
  await page.getByLabel('下移角色 1',{exact:true}).click();
  await expect(page.getByLabel('角色 2 备注名',{exact:true})).toHaveValue('银发女主');

  await page.getByRole('button',{name:'16:9',exact:true}).click();
  await expect(page.getByLabel('宽度',{exact:true})).toHaveValue('1344');
  await expect(page.getByLabel('高度',{exact:true})).toHaveValue('768');
  const overflow=await page.locator('.inspector-settings-content').evaluate(el=>el.scrollWidth>el.clientWidth);
  expect(overflow).toBe(false);

  await page.locator('.canvas-heading').click();
  await page.keyboard.press('?');
  await expect(page.getByRole('heading',{name:'快捷键速查'})).toBeVisible();
  expect(errors).toEqual([]);
});

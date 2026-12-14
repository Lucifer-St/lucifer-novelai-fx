import {RELEASE_CONFIG} from '../shared/release-config.mjs';
import {test,expect} from '@playwright/test';

test.beforeEach(async ({page})=>{
  await page.addInitScript(version=>{
    if(window!==window.top)return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('lucifer-share-auto-update-check-v1','off');
    localStorage.setItem('lucifer-share-release-seen-v1',version);
  },RELEASE_CONFIG.version);
});

import {defaults} from '../src/lib/request.mjs';
import {withStudioMetadata} from '../server/png-metadata.mjs';

const fixture=withStudioMetadata(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mP8z8AARIQBAAoAAv+w4x8AAAAASUVORK5CYII=','base64'),
  {model:'nai-diffusion-5-full',input:'cityscape, 1.2::artist:moon42::, 0.8::artist:ink::',parameters:{seed:1008,negative_prompt:'bad hands',steps:24,width:832,height:1216}});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function capture(page,name){
  if(process.env.FX_STYLE_EVIDENCE){
    await page.waitForTimeout(500);
    await page.screenshot({path:process.env.FX_STYLE_EVIDENCE+'/'+name+'.png'});
  }
}

async function setup(page,skin='classic'){
  const calls=[],errors=[],cards=[],links=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addInitScript(({state,skin})=>{
    if(!localStorage.getItem('novelai-studio-v1'))localStorage.setItem('novelai-studio-v1',JSON.stringify({version:1,state}));
    localStorage.setItem('lucifer-fx-appearance-v1',JSON.stringify({version:1,workbenchSkin:skin,loadingSkin:'claire-noire',motion:'off',characterDecorations:true}));
    window.fixtureClip='';
    Object.defineProperty(navigator,'clipboard',{value:{readText:async()=>window.fixtureClip,writeText:async text=>{window.fixtureClip=text;}}});
  },{state:{...defaults(),prompt:'cityscape, blue sky',negative:'lowres'},skin});
  await page.route('**/api/**',route=>{
    const request=route.request(),url=new URL(request.url()),p=url.pathname;
    const json=data=>route.fulfill({json:data});
    if(p==='/api/atlas/image')return route.fulfill({contentType:'image/png',body:fixture});
    if(p==='/api/atlas/artists'){
      const model=url.searchParams.get('model'),name=url.searchParams.get('name');
      const names=['amber','blue','moon42','ink',...Array.from({length:12},(_,i)=>'studio '+i)];
      const artists=names.map((name,i)=>({name,count:2,style:i<4?'细线日系插画':'环境光插画',group:'薄涂',
        thumb:'https://assets.quicktagcloud.com/images/'+model+'/'+i+'.jpg',post:163+i,
        score:model==='n5'?'像':null,styleModel:'n5',weight:0.8,
        ...(i===1?{aliases:['old blue'],aliasThumbs:['https://assets.quicktagcloud.com/images/'+model+'/alias.jpg']}:{}),
      }));
      if(!name)return json({model,artists,version:'test'});
      const found=artists.find(a=>a.name===name||a.aliases?.includes(name))||artists[0];
      return json({model,...found,description:'测试分类描述',weightCount:3,relatedSource:'atlas',
        images:[{thumb:found.thumb,source:'样张一'},{thumb:found.aliasThumbs?.[0]||found.thumb+'?v=2',source:'样张二'}],
        related:artists.filter(a=>a!==found).slice(0,3)});
    }
    if(p==='/api/settings')return json({tutorialComplete:true,beginner:true});
    if(p==='/api/style-image'){
      expect(request.headers()['x-fx-action']).toBe('style-image');
      links.push(request.postDataJSON().url);
      return route.fulfill({contentType:'image/png',body:fixture});
    }
    if(p==='/api/library'){
      if(request.method()==='POST'){cards.push(request.postDataJSON());return json({...cards.at(-1),id:'saved'});}
      return json({entries:cards});
    }
    if(request.method()==='POST')calls.push({p,body:request.postDataJSON()});
    if(p==='/api/status')return json({keyConfigured:true,generationJobs:true,opusBatch:true});
    if(p==='/api/models')return json({data:[{id:'nai-diffusion-5-full'}]});
    if(p==='/api/anlas')return json({pricingPolicy:'opus',calibrations:[],sessionTotal:0});
    if(p==='/api/atlas/favorites')return json({items:[{tags:'artist:studio a, artist:studio b, garden'}]});
    if(p==='/api/comparisons'&&request.method()==='POST')return json({id:'comparison-1',rounds:1,jobs:[],status:'running'});
    if(p==='/api/comparisons/comparison-1')return json({id:'comparison-1',rounds:1,jobs:[],status:'success'});
    return json({entries:[],active:null});
  });
  await page.goto('/');
  await expect(page.getByLabel('正面提示词',{exact:true})).toBeEditable();
  const open=async()=>{
    await button(page,'画风抽卡').click();
    await expect(page.locator('.sd-card').first()).toBeVisible({timeout:12000});
  };
  return {open,calls,errors,cards,links};
}

test('draw, lock exact slot, branch, recall, mix, save and apply without generating',async({page})=>{
  const {open,calls,errors,cards}=await setup(page);
  await capture(page,'studio');
  await open();
  const all=page.locator('.sd-card'),a=all.first();
  await expect(all).toHaveCount(3);
  await expect(page.locator('.sd-dialog')).toHaveJSProperty('open',true);
  await expect(page.locator('.sd-dialog')).toBeVisible();
  await capture(page,'draw');
  await page.keyboard.press('Control+Enter');
  const first=a.locator('.sd-row').first();
  const name=await first.locator('.sd-name').innerText();
  await first.getByRole('spinbutton').fill('1.77');
  await first.getByRole('button',{name:/A 锁定/}).click();
  await expect(first.getByRole('button',{name:/A 只换/})).toBeDisabled();
  await button(page,'收藏配方 A').click();
  await button(a,'变体').click();
  for(const card of await all.all()){
    await expect(card.locator('.sd-name').first()).toHaveText(name);
    await expect(card.getByRole('spinbutton').first()).toHaveValue('1.77');
  }
  await expect(button(page,'上一轮')).toHaveCount(0);
  await expect(button(page,'下一轮')).toHaveCount(0);
  await page.getByLabel('选择配方 A').check();
  await page.getByLabel('选择配方 B').check();
  await button(page,'混合').click();
  await expect(page.locator('.sd-toolbar')).toContainText('混合成 C');
  await button(page,'收藏').click();
  await expect(page.locator('.sd-liked article')).toHaveCount(1);
  await button(page,'放回抽卡台').click();
  await button(page,'保存卡片').click();
  await expect.poll(()=>cards.length).toBe(1);
  expect(cards[0]).toMatchObject({category:'画风',kind:'snippet'});
  const firstText=await page.locator('#sd-recipe').inputValue();
  await button(a,'用此画风').click();
  const editor=page.getByLabel('正面提示词',{exact:true});
  await expect(editor).toHaveValue('cityscape, blue sky, '+firstText);
  await open();
  await button(page,'再抽一组').click();
  const secondText=await page.locator('#sd-recipe').inputValue();
  expect(firstText).not.toBe(secondText);
  await button(a,'用此画风').click();
  await expect(editor).toHaveValue('cityscape, blue sky, '+secondText);
  await editor.press('Control+z');
  await expect(editor).toHaveValue('cityscape, blue sky, '+firstText);
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('prepares AB and ABC without spending, restores, then submits a single explicit mock comparison',async({page})=>{
  const {open,calls,errors}=await setup(page);
  await open();
  await page.getByLabel('选择配方 B').check();
  await page.getByLabel('选择配方 C').check();
  await page.locator('.sd-compare').click();
  await expect(page.getByLabel('对照模式')).toHaveValue('AB');
  await button(page,'撤销应用').click();
  await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('cityscape, blue sky');
  await open();
  await page.locator('.sd-compare').click();
  await expect(page.getByLabel('对照模式')).toHaveValue('ABC');
  expect(calls).toEqual([]);
  await page.getByRole('button',{name:/生成 ABC/}).click();
  await expect.poll(()=>calls.length).toBe(1);
  expect(calls[0].p).toBe('/api/comparisons');
  const {config,state}=calls[0].body;
  expect(config).toMatchObject({rounds:1,locked:false,mode:'ABC'});
  const prompts=[state.prompt,config.overrides.B.prompt,config.overrides.C.prompt];
  expect(new Set(prompts).size).toBe(3);
  expect(prompts.every(s=>s.startsWith('cityscape, blue sky, '))).toBeTruthy();
  expect(errors).toEqual([]);
});

test('single-artist weight study, collection reload, and custom-pool redraw',async({page})=>{
  const {open,calls,errors}=await setup(page);
  await page.setViewportSize({width:1366,height:768});
  await open();
  await capture(page,'laptop');
  const third=page.locator('.sd-card').nth(2);
  const names=await third.locator('.sd-name span').allTextContents();
  await third.locator('.sd-name').first().click();
  await page.getByRole('button',{name:/三档对照/}).click();
  const study=page.locator('.sd-card');
  const values=[];
  for(const card of await study.all()){
    expect(await card.locator('.sd-name span').allTextContents()).toEqual(names);
    values.push(await card.getByRole('spinbutton').first().inputValue());
  }
  expect(new Set(values).size).toBe(3);
  await button(page,'收藏配方 C').click();
  await page.reload();
  await open();
  await button(page,'收藏').click();
  await expect(page.locator('.sd-liked article')).toHaveCount(1);
  await button(page,'抽卡台').click();
  await page.getByLabel('画师来源').selectOption('custom');
  await expect(page.getByLabel('画师来源').locator('option')).toHaveCount(5);
  const search=page.getByLabel('自选画师搜索');
  await search.fill('stu');
  await expect(page.locator('.sd-picklist img').first()).toBeVisible();
  for(const n of [0,1,2,3,4])await button(page,'自选 studio '+n).click();
  await search.fill('old bl');
  await button(page,'自选 blue').click();
  await expect(button(page,'自选 blue')).toHaveAttribute('aria-pressed','true');
  await capture(page,'custom-search');
  await button(page,'再抽一组').click();
  await expect(study).toHaveCount(3);
  const before=await study.first().locator('.sd-name span').allTextContents();
  await study.first().getByRole('button',{name:/只换/}).first().click();
  const after=await study.first().locator('.sd-name span').allTextContents();
  expect(before[0]).not.toBe(after[0]);
  expect(before.slice(1)).toEqual(after.slice(1));
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('clipboard with a synthetic PNG, opt-in, hidden suspension, custom pool, mobile geometry',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {open,errors,calls,links,cards}=await setup(page,'exstia-magica');
  await open();
  await capture(page,'mobile');
  const viewport=page.locator('.sd-dialog');
  expect(await viewport.evaluate(e=>e.scrollWidth<=e.clientWidth+1)).toBeTruthy();
  await expect(viewport.getByRole('button',{name:'剪贴板读图'})).toHaveCount(0);
  await button(page,'关闭画风抽卡').click();
  await button(page,'剪贴板读图').click();
  const watch=page.getByRole('switch',{name:'监听剪贴板'});
  await expect(watch).toHaveAttribute('aria-checked','false');
  await page.evaluate(()=>window.fixtureClip='https://example.com/picture.png?token=fixture');
  await watch.click();
  await expect(page.locator('.sc-artists')).toContainText('moon42');
  await expect(page.locator('.sc-artists .sa-frame img')).toHaveCount(2);
  await expect(page.locator('.sc-prompts')).toContainText('bad hands');
  await capture(page,'clip-mobile');
  await page.setViewportSize({width:1366,height:820});
  await capture(page,'clip');
  await button(page,'存为画风卡').click();
  await expect.poll(()=>cards.length).toBe(1);
  expect(cards[0].text).not.toContain('cityscape');
  await button(page,'加入卡池').click();
  await expect(page.locator('.sd-row')).toHaveCount(2);
  await expect(page.locator('.sd-row').first().getByRole('spinbutton')).toHaveValue('1.2');
  await page.evaluate(()=>window.fixtureClip='https://example.com/second.png');
  await page.waitForTimeout(2200);
  expect(links.length).toBe(1);
  await button(page,'关闭画风抽卡').click();
  await button(page,'剪贴板读图').click();
  await expect(watch).toHaveAttribute('aria-checked','false');
  await watch.click();
  await expect.poll(()=>links.length).toBe(2);
  await expect(page.locator('.sc-artists')).toContainText('moon42');
  await watch.click();
  await button(page,'导入原图参数').click();
  await expect(viewport).toHaveCount(0);
  await expect(page.locator('dialog[open]').first()).toContainText('1008');
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('model-specific samples, known alias and missing artist in one role recipe stay visually distinct',async({page})=>{
  const {open,calls,errors}=await setup(page);
  await open();
  await expect(page.getByLabel('画师来源')).toHaveValue('codex');
  await expect(page.locator('.sd-portrait img')).toHaveCount(12);
  await button(page,'拆解画风').click();
  await page.getByLabel('待拆解的画风串').fill('city, {{artist:amber}}, [artist:old_blue], artist:absent');
  const items=page.locator('.sa-inspect .sa-tile');
  await expect(items).toHaveCount(3);
  await expect(items.first()).toContainText('×1.1');
  await expect(items.nth(1)).toContainText('×0.95');
  await expect(items.nth(1).locator('img')).toHaveAttribute('src',/alias.jpg/);
  await expect(items.last()).toContainText('暂无样张');
  await items.nth(1).click();
  await expect(page.locator('.sa-info')).toContainText('词典别名 · blue');
  await expect(page.locator('.sa-artwork img')).toHaveAttribute('src',/alias.jpg/);
  await button(page,'双版并排').click();
  const pair=page.locator('.sa-dual .sa-artwork img');
  await expect(pair).toHaveCount(2);
  await expect(pair.first()).toHaveAttribute('src',/n45/);
  await expect(pair.last()).toHaveAttribute('src',/n5/);
  await button(page,'返回详情').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sd-dialog')).toBeVisible();
  await button(page,'V4.5').click();
  await expect(items.first().locator('img')).toHaveAttribute('src',/n45/);
  await expect(page.locator('.sd-status')).toContainText('工作台仍使用 V5');
  await button(page,'关闭画风抽卡').click();
  await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('cityscape, blue sky');
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('artist gallery selection, drill down, zoom, related swap preserve the original hand and weight',async({page})=>{
  const {open,calls,errors}=await setup(page);
  await open();await button(page,'画师图鉴').click();
  await page.getByLabel('法典画风分类').selectOption('细线日系插画');
  await expect(page.locator('.sa-catalog article')).toHaveCount(4);
  await page.getByLabel('在法典中搜索').fill('amber');
  await button(page,'从结果抽卡').click();
  const a=page.locator('.sd-card').first(),weight=await a.getByRole('spinbutton').inputValue();
  await button(a,'查看样张 amber').click();
  await expect(page.locator('.sa-metrics')).toContainText('163');
  await button(page,'下一张参考图').click();
  await expect(page.locator('.sa-credit')).toContainText('样张二');
  await button(page,'放大画师样张').click();
  await expect(page.locator('.sa-lightbox img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sd-artist')).toBeVisible();
  await button(page,'查看相近画师 blue').click();
  await page.getByRole('button',{name:/替换 amber/}).click();
  const b=page.locator('.sd-card').nth(1);
  await expect(a.locator('.sd-name')).toHaveText('amber');
  await expect(b.locator('.sd-name')).toHaveText('blue');
  await expect(b.getByRole('spinbutton')).toHaveValue(weight);
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('1girl testing keeps all draft fields intact, binds the real job and uses one common seed',async({page})=>{
  const {open,calls,errors}=await setup(page);
  const jobs=[],prompt=page.getByLabel('正面提示词',{exact:true});
  let pending=true;
  const png='/api/results/style-proof.png';
  await page.route('**/api/results/style-proof.png',r=>r.fulfill({body:fixture,contentType:'image/png'}));
  await page.route('**/api/generation-jobs**',route=>{
    const req=route.request();
    if(req.method()==='POST')jobs.push(req.postDataJSON());
    const {clientRequestId:id}=jobs.at(-1);
    return route.fulfill({json:{id,status:pending?'running':'success',createdAt:new Date().toISOString(),
      result:pending?null:{id:'style-proof',images:[{url:png}],createdAt:new Date().toISOString()}}});
  });
  await prompt.fill('cityscape, rainy street');
  await open();
  const recipe=await page.locator('#sd-recipe').inputValue();
  await button(page,'A 1girl 测试').click();
  const panel=page.getByRole('region',{name:'A 试画区'});
  await expect(page.locator('.sd-dialog dialog[open]')).toHaveCount(0);
  await expect(panel).toContainText('832 × 1216');
  await expect(panel).toContainText('1girl, '+recipe);
  await capture(page,'test-preview');
  expect(jobs).toHaveLength(0);
  const send=panel.getByRole('button',{name:/生成 1 张/});
  await send.click();
  await expect(panel).toContainText('正在试画');
  expect(jobs.length).toBe(1);
  const first=jobs[0].payload.novelai.body;
  expect(first.input).toBe('1girl, '+recipe+', very aesthetic, masterpiece, no text');
  expect(first.parameters).toMatchObject({width:832,height:1216,n_samples:1});
  expect(first.parameters.v4_prompt.caption.char_captions).toEqual([]);
  expect(jobs[0].opusBatch).toBeUndefined();
  pending=false;
  await expect(panel.getByAltText('1girl 测试结果')).toBeVisible();
  await panel.getByRole('button',{name:'放大试画结果'}).click();
  await expect(page.locator('.sd-enlarged')).toBeVisible();
  await button(page,'退出试画大图').click();
  await page.locator('.sd-toolbar').getByLabel('一键试画').check();
  expect(jobs.length).toBe(1);
  await button(page,'B 1girl 测试').click();
  await expect(page.getByRole('region',{name:'B 试画区'}).getByAltText('1girl 测试结果')).toBeVisible();
  await expect(page.locator('.sd-output img')).toHaveCount(2);
  await capture(page,'inline-result');
  expect(jobs.length).toBe(2);
  expect(jobs[1].payload.novelai.body.parameters.seed).toBe(first.parameters.seed);
  await button(page,'B 1girl 测试').click();await button(page,'B 1girl 测试').click();
  await button(page,'关闭画风抽卡').click();
  await expect(page.locator('img[src="/api/results/style-proof.png"]')).toHaveCount(0);
  await page.reload();await open();
  await expect(page.locator('.sd-toolbar').getByLabel('一键试画')).toBeChecked();
  await page.locator('.sd-toolbar').getByLabel('一键试画').uncheck();
  await button(page,'C 1girl 测试').click();
  await expect(page.getByRole('button',{name:/生成 1 张/})).toBeVisible();
  expect(jobs.length).toBe(2);
  await button(page,'关闭画风抽卡').click();
  await expect(prompt).toHaveValue('cityscape, rainy street');
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('saving ABC is explicit, keeps order, weights and locks, and never persists recent hands',async({page})=>{
  const {open,errors,calls}=await setup(page);
  const key='lucifer-style-draw-v1';
  await page.evaluate(key=>{
    const hand=[{name:'blue',weight:1.5}];
    localStorage.setItem(key,JSON.stringify({settings:{source:'codex',stars:['blue'],pins:[],custom:[],blocked:[]},history:[{hands:[hand]}],cursor:0,liked:[hand]}));
  },key);
  const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
  const snapshot=()=>page.locator('.sd-card').evaluateAll(cards=>cards.map(card=>Array.from(card.querySelectorAll('.sd-row'),row=>[row.querySelector('.sd-name').textContent,row.querySelector('input').value,row.querySelector('[aria-pressed]').getAttribute('aria-pressed')])));
  await open();
  await expect(page.locator('.sd-card')).toHaveCount(3);
  const migrated=await stored();
  expect(migrated.liked[0][0].name).toBe('blue');
  expect(migrated.settings.stars).toEqual(['blue']);
  expect(migrated.history).toBeUndefined();expect(migrated.cursor).toBeUndefined();
  await page.locator('.sd-card').first().getByRole('spinbutton').first().fill('1.71');
  await page.getByRole('button',{name:/A 锁定/}).first().click();
  const original=await snapshot();
  await button(page,'收藏整组').click();
  await expect(button(page,'已收藏整组')).toBeDisabled();
  const saved=await stored();expect(saved.sets).toHaveLength(1);
  await page.locator('.sd-card').first().getByRole('spinbutton').first().fill('1.22');
  await button(page,'再抽一组').click();await button(page,'再抽一组').click();
  expect(await stored()).toEqual(saved);
  await page.reload();await open();
  await button(page,'收藏').click();
  await expect(page.locator('.sd-set-grid > div')).toHaveCount(3);
  await capture(page,'favorite-set');
  await button(page,'载入整组').click();
  expect(await snapshot()).toEqual(original);
  await button(page,'收藏').click();await button(page,'取消整组收藏').click();
  expect((await stored()).sets).toHaveLength(0);
  expect((await stored()).liked).toHaveLength(1);
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

test('one-click pending test can be stopped inside the drawer, without repeat dispatch after failure',async({page})=>{
  const {open,calls,errors}=await setup(page);
  let submitted=0,stops=0,id;
  await page.route('**/api/generation-jobs**',route=>{
    const req=route.request();
    const path=new URL(req.url()).pathname;
    if(path.endsWith('/stop')){
      expect(req.postDataJSON().cancelCurrent).toBe(true);
      expect(path).toContain(id);
      stops++;
    }else if(req.method()==='POST'){
      id=req.postDataJSON().clientRequestId;submitted++;
    }
    return route.fulfill({json:{id,status:stops?'failed':'running',createdAt:new Date().toISOString(),
      error:stops?{message:'已中止测试'}:null}});
  });
  await open();
  await page.getByLabel('一键试画',{exact:true}).check();
  await button(page,'A 1girl 测试').click();
  await expect(button(page,'停止试画')).toBeVisible();
  await button(page,'停止试画').click();
  await expect(page.locator('.sd-test [role=alert]')).toContainText('已中止测试');
  await button(page,'A 1girl 测试').click();await button(page,'A 1girl 测试').click();
  expect(stops).toBe(1);expect(submitted).toBe(1);
  expect(calls).toEqual([]);expect(errors).toEqual([]);
});

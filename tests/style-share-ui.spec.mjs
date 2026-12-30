import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';
import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';

const evidence='.local/atlas-share-check';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAADklEQVR42mP8z8AARIQBAAoAAv+w4x8AAAAASUVORK5CYII=','base64');
const mockBook=(model)=>Array.from({length:24},(_,index)=>{
 const name='studio '+index;
 return {name,post:500+index,count:1,group:'测试组',style:'测试风格',styleModel:'n5',thumb:'https://assets.quicktagcloud.com/images/'+model+'/sample-'+index+'.jpg'};
});
async function routeSamples(route){
 const url=new URL(route.request().url());
 if(url.pathname==='/api/atlas/image')return route.fulfill({contentType:'image/png',body:png});
 if(url.pathname!=='/api/atlas/artists')return route.fallback();
 const model=url.searchParams.get('model'),name=url.searchParams.get('name');
 const artists=mockBook(model),version='fixture-'+model;
 if(!name)return route.fulfill({json:{model,version,artists}});
 const entry=artists.find(a=>a.name===name);
 if(!entry)return route.fulfill({status:404,json:{error:{code:'atlas_artist_missing',message:'未收录'}}});
 return route.fulfill({json:{model,version,...entry,description:'测试画风',images:[{thumb:entry.thumb,source:'本地样例',tag:'artist:'+name}],related:artists.filter(a=>a.name!==name).slice(0,2),relatedSource:'atlas'}});
}
test.beforeEach(async ({page})=>{
  await mkdir(evidence,{recursive:true});
  await page.addInitScript(()=>{
    if(window!==window.top)return;
    localStorage.setItem('lucifer-share-setup-seen-v1','true');
    localStorage.setItem('lucifer-share-auto-update-check-v1','off');
    localStorage.setItem('lucifer-tag-suggestions-v1','off');
  });
  await page.route('https://**/*',r=>r.abort());
  await page.route('**/api/atlas/**',routeSamples);
});

test('drawing styles in beginner mode keeps the prompt and exposes all pending comparison costs without sending jobs',async({page})=>{
  const errors=[],submissions=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',async route=>{
    const req=route.request(),path=new URL(req.url()).pathname;
    if(req.method()==='POST'&&/generat|compar|batch|native/.test(path)){
      submissions.push(path);
      return route.fulfill({status:403,json:{error:{message:'Synthetic test only'}}});
    }
    return route.fallback();
  });
  await page.goto('/');
  const notes=page.getByRole('dialog',{name:'更新说明'});
  await expect(notes).toContainText(RELEASE_CONFIG.version);
  await expect(notes).toContainText(RELEASE_NOTES.features[0].title);
  await notes.getByRole('button',{name:'我知道了'}).click();
  const prompt=page.locator('#positive');
  const base='rain, violet umbrella';
  await prompt.fill(base);
  await expect(page.locator('.app')).toHaveClass(/share-basic/);
  const open=page.getByRole('button',{name:'画风抽卡',exact:true});
  await open.click();
  const panel=page.getByRole('dialog',{name:'画风抽卡',exact:true});
  await expect(panel.locator('.sd-card')).toHaveCount(3);
  await expect(panel.getByLabel('画师来源')).toHaveValue('codex');
  await expect(panel.locator('.sd-pool strong+small')).toHaveText('24 位');
  await expect(panel.locator('.sd-portrait img')).toHaveCount(12);
  await panel.locator('.sd-card').first().getByRole('button',{name:/^A 锁定/}).first().click();
  const locked=await panel.locator('.sd-card').first().locator('.sd-name').first().textContent();
  await panel.locator('.sd-card').first().getByText('变体',{exact:true}).click();
  for(const card of await panel.locator('.sd-card').all())await expect(card.locator('.sd-name').first()).toHaveText(locked);
  await panel.getByRole('button',{name:'收藏配方 A'}).click();
  await panel.getByRole('button',{name:'保存卡片'}).click();
  await expect(panel.getByRole('status')).toContainText('画风');
  const text=await panel.locator('#sd-recipe').inputValue();
  expect(text).toContain('artist:');
  const library=await (await page.request.get('/api/library')).json();
  expect(library.entries.some(entry=>entry.category==='画风'&&entry.text===text)).toBe(true);
  await panel.locator('.sd-card').first().getByText('用此画风').click();
  await expect(prompt).toHaveValue(base+', '+text);
  await open.click();
  await panel.getByRole('checkbox',{name:'选择配方 A'}).check();
  await panel.getByRole('checkbox',{name:'选择配方 B'}).check();
  await panel.getByRole('button',{name:'同种子对照 2'}).click();
  const toggle=page.locator('.comparison-enable input');
  await expect(toggle).toBeChecked();
  await expect(page.locator('.comparison-controls')).toBeVisible();
  await expect(page.getByLabel('对照模式')).toHaveValue('AB');
  await expect(page.getByText('撤销应用',{exact:true})).toBeVisible();
  await page.getByText('撤销应用',{exact:true}).click();
  await expect(page.locator('.comparison-controls')).toBeHidden();
  await expect(prompt).toHaveValue(base+', '+text);
  await page.reload();
  await open.click();
  await panel.getByRole('button',{name:'收藏',exact:true}).click();
  await expect(panel.locator('.sd-liked')).toContainText(text);
  await panel.getByRole('button',{name:'关闭画风抽卡'}).click();
  await page.getByRole('button',{name:'剪贴板读图'}).click();
  const clipboard=page.getByRole('dialog',{name:'剪贴板读图'});
  await expect(clipboard.getByRole('switch',{name:'监听剪贴板'})).toHaveAttribute('aria-checked','false');
  await clipboard.getByLabel('HTTPS 图片直链').fill('https://127.0.0.1/sample.png');
  await clipboard.getByRole('button',{name:'读取直链'}).click();
  await expect(clipboard.getByRole('alert')).toContainText(/公网|公开/);
  expect(errors).toEqual([]);
  expect(submissions).toEqual([]);
});

test('style drawer fits a phone and a desktop window', async ({page})=>{
  await page.addInitScript(version=>localStorage.setItem('lucifer-share-release-seen-v1',version),RELEASE_CONFIG.version);
  await page.goto('/');
  await page.getByRole('button',{name:'画风抽卡',exact:true}).click();
  const panel=page.locator('dialog.sd-dialog');
  await expect(panel.locator('.sd-card')).toHaveCount(3);
  for(const [width,height] of [[1440,940],[390,844]]){
    await page.setViewportSize({width,height});
    await panel.evaluate(async el=>{await Promise.allSettled(el.getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations===1).map(a=>a.finished));});
    await page.screenshot({path:evidence+'/style-'+width+'.png'});
    const values=await panel.evaluate(el=>({dialog:el.scrollWidth-el.clientWidth,body:document.documentElement.scrollWidth-window.innerWidth}));
    expect(values.dialog).toBeLessThanOrEqual(1);
    expect(values.body).toBeLessThanOrEqual(1);
  }
  await panel.getByRole('button',{name:'画师池',exact:true}).click();
  await expect(panel.getByLabel('画师来源')).toBeVisible();
});

test('a pack opens as individual artist references with independent model switching and no edit until apply',async({page})=>{
  await page.addInitScript(version=>localStorage.setItem('lucifer-share-release-seen-v1',version),RELEASE_CONFIG.version);
  await page.route('**/api/atlas/frame**',r=>r.fulfill({contentType:'text/html',body:`
    <!DOCTYPE html><html><body>
    <button id="open">打开例图</button>
    <script>
      parent.postMessage({type:'lucifer-atlas-ready'},'*');
      document.querySelector('#open').onclick=()=>parent.postMessage({type:'lucifer-atlas-image-state',open:true},'*');
      addEventListener('message',e=>{
        if(e.data?.type==='lucifer-atlas-entry-request')parent.postMessage({
          type:'lucifer-atlas-entry-result',id:e.data.id,title:'示例图包',
          positive:'sky, 1.2::artist:studio_2::, artist:studio_3, artist:unknown',
          negative:'artist:studio_9'
        },'*');
      });
    </script>
    </body></html>`}));
  await page.goto('/');
  const prompt=page.locator('#positive');
  await prompt.fill('keep me');
  await openWorkbenchTool(page,'法典图鉴');
  await page.frameLocator('.atlas-dialog iframe').locator('#open').click();
  await page.locator('.atlas-dialog').getByRole('button',{name:'拆解画风',exact:true}).click();
  const panel=page.locator('dialog.sd-dialog');
  const inspect=panel.locator('.sa-inspect');
  await expect(inspect.locator('.sa-tile')).toHaveCount(3);
  await expect(inspect.locator('img.sa-image')).toHaveCount(2);
  await expect(inspect).toContainText('×1.2');
  await expect(inspect).toContainText('unknown');
  await expect(inspect).not.toContainText('studio 9');
  await inspect.getByRole('button',{name:'查看画师 studio 2',exact:true}).click();
  const profile=panel.locator('dialog.sd-artist');
  await expect(profile.locator('.sa-near button')).toHaveCount(2);
  await expect(profile.locator('.sa-metrics')).toContainText('502');
  await profile.getByRole('button',{name:'V4.5',exact:true}).click();
  await expect(profile.locator('.sa-artwork img')).toHaveAttribute('src',/n45/);
  await profile.locator('.sa-artwork').click();
  await expect(profile.locator('dialog.sa-lightbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profile.locator('dialog.sa-lightbox')).toBeHidden();
  await expect(profile).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profile).toBeHidden();
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button',{name:'V5',exact:true})).toHaveAttribute('aria-pressed','true');
  await expect(prompt).toHaveValue('keep me');
  await inspect.getByRole('button',{name:'只用画师串'}).click();
  await expect(prompt).toHaveValue(/^keep me, 1\.2::artist:studio 2/);
  await expect(prompt).not.toHaveValue(/sky|studio 9/);
});

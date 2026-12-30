import {openWorkbenchTool} from './fixtures/workbench-nav.mjs';
import {test,expect} from '@playwright/test';
import {RELEASE_CONFIG} from '../shared/release-config.mjs';
import {mkdir} from 'node:fs/promises';
async function fixture(page,{unread=false,automatic=true}={}){
 let response={status:'update_available',currentVersion:RELEASE_CONFIG.version,latestVersion:'9.0.0'},calls=0;
 await page.addInitScript(({unread,automatic,version})=>{
  if(!localStorage.getItem('lucifer-share-release-seen-v1'))localStorage.setItem('lucifer-share-release-seen-v1',unread?'1.28.0':version);
  localStorage.setItem('lucifer-share-setup-seen-v1','true');localStorage.setItem('lucifer-share-auto-update-check-v1',automatic?'on':'off');
 },{unread,automatic,version:RELEASE_CONFIG.version});
 await page.route('**/api/**',route=>{const p=new URL(route.request().url()).pathname;
  if(p==='/api/check-updates'){calls++;return route.fulfill({json:response});}
  return route.fulfill({json:p==='/api/status'?{keyConfigured:false}:p==='/api/settings'?{tutorialComplete:true,beginner:false}:p==='/api/models'?{data:[{id:'nai-diffusion-5-full'}]}:p==='/api/anlas'?{entries:[],calibrations:[]}:p==='/api/release-info'?{status:'not_checked',currentVersion:RELEASE_CONFIG.version,links:{}}:{entries:[],supported:false}});
 });
 return {reply:value=>{response=value},calls:()=>calls};
}
test('automatic notification survives network failure, rechecks online and announces a later release independently',async({page})=>{
 await page.clock.install();const f=await fixture(page);await page.goto('/');await page.clock.runFor(3100);
 const note=page.getByRole('status',{name:'新版本通知'});await expect(note).toContainText('9.0.0');expect(f.calls()).toBe(1);
 await page.getByLabel('正面提示词',{exact:true}).fill('unfinished draft');await note.getByLabel('稍后提醒本版本').click();await expect(note).toHaveCount(0);
 f.reply({status:'network_error',currentVersion:RELEASE_CONFIG.version});await page.clock.fastForward(6*60*60*1000+1000);await expect.poll(f.calls).toBe(2);await page.getByLabel('更多工具',{exact:true}).click();await expect(page.getByLabel('更新 / 反馈',{exact:true})).toContainText('9.0.0');await page.keyboard.press('Escape');
 f.reply({status:'update_available',currentVersion:RELEASE_CONFIG.version,latestVersion:'9.1.0'});await page.clock.fastForward(61000);await page.evaluate(()=>window.dispatchEvent(new Event('online')));await expect(note).toContainText('9.1.0');expect(f.calls()).toBe(3);await expect(page.getByLabel('正面提示词',{exact:true})).toHaveValue('unfinished draft');
 await mkdir('.local/exstia-qa',{recursive:true});await page.screenshot({path:'.local/exstia-qa/update-notification.png'});
 await note.getByRole('button',{name:'查看更新',exact:true}).click();await expect(page.getByRole('dialog',{name:'更新与反馈'})).toBeVisible();await expect(page.getByRole('button',{name:'下载并校验更新'})).toHaveCount(0);
});
test('new installed version opens its announcement once, persists acknowledgement and allows reopening',async({page})=>{
 await fixture(page,{unread:true,automatic:false});await page.goto('/');
 const dialog=page.getByRole('dialog',{name:'更新说明',exact:true});
 await expect(dialog).toBeVisible();await expect(dialog).toContainText('v'+RELEASE_CONFIG.version);
 for(const text of ["法典图鉴恢复原图导入","素材库可同时置顶多个栏目","皮肤移到顶栏"])await expect(dialog).toContainText(text);
 await page.keyboard.press('ArrowLeft');await expect(dialog).toContainText('v1.28.0');
 for(const text of ["在修图工坊直接重绘","重跑或接着修","柔化笔刷边缘","小选区减少传输","超时保留蒙版"])await expect(dialog).toContainText(text);
 await page.keyboard.press('ArrowLeft');await expect(dialog).toContainText('v1.27.2');
 for(const text of ['默认等待缩短到 5 秒','按网关提示倒计时','不会自动重试'])await expect(dialog).toContainText(text);
 await page.keyboard.press('ArrowLeft');
 await expect(dialog).toContainText('v1.27.1');
 for(const text of ['历史图一键用种子','从历史图直接读参','找回旧图记录'])await expect(dialog).toContainText(text);
 await page.keyboard.press('ArrowLeft');
 await expect(dialog).toContainText('v1.27.0');
 for(const text of ['多图读参','基准图','只看差异','导入所选参数'])await expect(dialog).toContainText(text);
 await page.keyboard.press('ArrowLeft');
 await expect(dialog).toContainText('v1.26.1');
 for(const text of ['恢复账户余量','刷新余量','使用此图的生成参数','未校准'])await expect(dialog).toContainText(text);
 await page.keyboard.press('ArrowLeft');
 await expect(dialog).toContainText('v1.26.0');
 for(const text of ['作品主题','下载作品插画','切换立绘','乾纱凪','爱弥斯'])await expect(dialog).toContainText(text);
 await expect(dialog).not.toContainText('把一轮图挑成一组');
 await page.keyboard.press('ArrowLeft');
 await expect(dialog).toContainText('v1.25.0');await expect(dialog).toContainText('2026-12-13');
 await expect(dialog).toContainText('把一轮图挑成一组');await expect(dialog).not.toContainText('作品主题');
 await page.keyboard.press('ArrowLeft');
 await expect(dialog).toContainText('v1.24.0');await expect(dialog).toContainText('2026-12-12');
 await expect(dialog).toContainText('画风抽卡，先看样张再选人');await expect(dialog).not.toContainText('把一轮图挑成一组');
 const next=dialog.getByRole('button',{name:/下一期/});
 await next.click();await expect(dialog).toContainText('v1.25.0');
 await page.keyboard.press('ArrowRight');await expect(dialog).toContainText('v1.26.0');
 await page.keyboard.press('ArrowRight');await expect(dialog).toContainText('v1.26.1');
 await page.keyboard.press('ArrowRight');await expect(dialog).toContainText('v1.27.0');
 await page.keyboard.press('ArrowRight');await expect(dialog).toContainText('v1.27.1');
 await page.keyboard.press('ArrowRight');await expect(dialog).toContainText('v1.27.2');
 await page.keyboard.press('ArrowRight');await expect(dialog).toContainText('v1.28.0');
 await page.keyboard.press('ArrowRight');await expect(next).toBeDisabled();
 await expect(dialog).toContainText('v'+RELEASE_CONFIG.version);await expect(dialog).toContainText('法典图鉴恢复原图导入');
 await page.screenshot({path:'.local/exstia-qa/update-announcement.png'});
 await dialog.getByRole('button',{name:'我知道了',exact:true}).click();await page.reload();await expect(dialog).toHaveCount(0);await openWorkbenchTool(page,'本次更新说明');await expect(dialog).toBeVisible();
});
test('disabled automatic checks stay disabled and do not perform background requests',async({page})=>{
 await page.clock.install();const f=await fixture(page,{automatic:false});await page.goto('/');await page.clock.fastForward(7*3600000);await page.evaluate(()=>window.dispatchEvent(new Event('online')));expect(f.calls()).toBe(0);await expect(page.getByRole('status',{name:'新版本通知'})).toHaveCount(0);
});

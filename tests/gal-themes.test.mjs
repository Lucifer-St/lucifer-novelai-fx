import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GAL_SKINS,normalizeAppearance,swapPortrait} from '../src/lib/loading-skins.mjs';
test('portrait selection is independent for each title and keeps the legacy preference shape',()=>{
 const base=normalizeAppearance({loadingSkin:'random',motion:'off',characterDecorations:false});
 assert.equal('alternatePortraits' in base,false);
 let current=base;
 for(const {id} of GAL_SKINS){
  current={...current,workbenchSkin:id};
  current=normalizeAppearance({...current,...swapPortrait(current)});
 }
 assert.deepEqual(current.alternatePortraits,GAL_SKINS.map(s=>s.id));
 assert.deepEqual(normalizeAppearance({...base,alternatePortraits:['tsuki','tsuki','junk',{}]}).alternatePortraits,['tsuki']);
 assert.deepEqual(normalizeAppearance({...base,alternatePortraits:'all'}),base);
 for(const {id} of GAL_SKINS){
  current={...current,workbenchSkin:id};
  current=normalizeAppearance({...current,...swapPortrait(current)});
 }
 assert.deepEqual(normalizeAppearance({...current,workbenchSkin:'classic'}),base);
});

import {createThemeArt} from '../server/theme-art.mjs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('art stays offline until requested, deduplicates installs and rejects changed files',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'fx-art-'));
 try{
  const requests=[];
  const art=createThemeArt(dir,async url=>{requests.push(url);return Buffer.from('invalid');});
  assert.deepEqual(await art.status(),{installed:[]});
  assert.equal(await art.read('../other'),null);
  assert.equal(requests.length,0);
  await Promise.all([art.install(),art.install()]);
  assert.equal(requests.length,21);
  assert.ok(requests.every(url=>url.startsWith('https://')));
  assert.deepEqual(await art.status(),{installed:[]});
 }finally{await rm(dir,{recursive:true,force:true});}
});

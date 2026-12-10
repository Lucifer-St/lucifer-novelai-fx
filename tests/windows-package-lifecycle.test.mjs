import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,stat,rm,symlink,realpath} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {zipSync} from 'fflate';
import {createOwnedStage,publishWindowsPackage,verifyWindowsArchive} from '../scripts/windows-package-lifecycle.mjs';

const hash=b=>createHash('sha256').update(b).digest('hex');
async function fixture(t,{aliasParent=false}={}){
 const root=await mkdtemp(path.join(os.tmpdir(),'fx-package-lifecycle-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 let stageParent=root;
 if(aliasParent){
  stageParent=path.join(root,'alias');
  const actualParent=path.join(root,'actual');
  await mkdir(actualParent);
  await symlink(actualParent,stageParent,process.platform==='win32'?'junction':'dir');
 }
 const ownedStage=await createOwnedStage(path.join(stageParent,'build'),'2026-10-16-test');
 const payload=Buffer.from('packaged application'),manifest={version:'test',node:'test',files:[{path:'app.bin',bytes:payload.length,sha256:hash(payload)}]};
 await writeFile(path.join(ownedStage.stage,'app.bin'),payload);
 await writeFile(path.join(ownedStage.stage,'manifest.json'),JSON.stringify(manifest));
 const bytes=zipSync({'app.bin':payload,'manifest.json':Buffer.from(JSON.stringify(manifest))});
 return{root,ownedStage,manifest,bytes,zip:path.join(root,'release','test.zip'),receiptPath:path.join(root,'receipts','package.json'),backupDir:path.join(root,'backups')};
}
test('a verified durable archive and receipt replace only the owned temporary stage',async t=>{
 const f=await fixture(t),result=await publishWindowsPackage(f);
 assert.equal(result.stageRemoved,true);
 await assert.rejects(stat(f.ownedStage.stage),{code:'ENOENT'});
 assert.equal(verifyWindowsArchive(await readFile(f.zip),f.manifest),result.sha256);
 assert.deepEqual(JSON.parse(await readFile(f.receiptPath,'utf8')),result);
});
test('invalid archive preserves stage and previous formal archive',async t=>{
 const f=await fixture(t);await mkdir(path.dirname(f.zip));await writeFile(f.zip,'previous formal archive');
 await assert.rejects(publishWindowsPackage({...f,bytes:Buffer.from('invalid zip')}));
 assert.equal(await readFile(f.zip,'utf8'),'previous formal archive');
 assert.ok(await stat(f.ownedStage.stage));
});
test('unexpected unique file is retained, never swept up in recursive cleanup',async t=>{
 const f=await fixture(t);await writeFile(path.join(f.ownedStage.stage,'unique-user-data.txt'),'keep');
 await assert.rejects(publishWindowsPackage(f),/Unexpected stage file/);
 assert.equal(await readFile(path.join(f.ownedStage.stage,'unique-user-data.txt'),'utf8'),'keep');
});
test('failed receipt persistence retains the stage for diagnosis',async t=>{
 const f=await fixture(t);await mkdir(f.receiptPath,{recursive:true});
 await assert.rejects(publishWindowsPackage(f));
 assert.ok(await stat(f.ownedStage.stage));
 assert.equal(verifyWindowsArchive(await readFile(f.zip),f.manifest),hash(f.bytes));
});
test('a different same-version archive is kept in a verified backup',async t=>{
 const f=await fixture(t);await mkdir(path.dirname(f.zip));const previous=Buffer.from('older exact bytes');await writeFile(f.zip,previous);
 const result=await publishWindowsPackage(f);
 assert.deepEqual(await readFile(result.previousArchive),previous);
});
test('wrong ownership or root never authorizes deletion',async t=>{
 const f=await fixture(t);
 await assert.rejects(publishWindowsPackage({...f,ownedStage:{...f.ownedStage,owner:'not-this-run'}}),/ownership/);
 await assert.rejects(publishWindowsPackage({...f,ownedStage:{...f.ownedStage,buildRoot:f.root}}),/outside/);
 assert.ok(await stat(f.ownedStage.stage));
});
test('explicit keep-stage leaves a verified inspectable runtime',async t=>{
 const f=await fixture(t),result=await publishWindowsPackage({...f,keepStage:true});
 assert.equal(result.stageRemoved,false);assert.equal(result.stageRetention,'requested');
 assert.ok(await stat(f.ownedStage.stage));
});
test('receipt cannot overwrite the only durable archive',async t=>{
 const f=await fixture(t);
 await assert.rejects(publishWindowsPackage({...f,receiptPath:f.zip}),/must be different/);
 assert.ok(await stat(f.ownedStage.stage));
});

test('publishes and cleans only its own stage when the build parent uses an alias',async t=>{
 const f=await fixture(t,{aliasParent:true});
 const result=await publishWindowsPackage(f);
 assert.equal(path.dirname(result.stage),await realpath(path.join(f.root,'actual','build')));
 assert.equal(result.stageRemoved,true);
 await assert.rejects(stat(result.stage),{code:'ENOENT'});
 assert.equal(verifyWindowsArchive(await readFile(f.zip),f.manifest),result.sha256);
});

test('rejects a receipt inside the stage through an aliased parent',async t=>{
 const f=await fixture(t,{aliasParent:true});
 const receiptPath=path.join(f.root,'alias','build',path.basename(f.ownedStage.stage),'receipt.json');
 await assert.rejects(publishWindowsPackage({...f,receiptPath}),/Durable output must be outside/);
 await assert.rejects(stat(receiptPath),{code:'ENOENT'});
 assert.ok(await stat(f.ownedStage.stage));
});

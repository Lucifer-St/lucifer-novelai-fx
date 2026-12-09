import {mkdir,open,readFile,writeFile,readdir,lstat,realpath,rename,rm,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {unzipSync} from 'fflate';

export const STAGE_OWNER_FILE='.fx-stage-owner';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const inside=(parent,child)=>{const rel=path.relative(parent,child);return rel!==''&&!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel);};
const safeMember=name=>typeof name==='string'&&name!==''&&!name.includes('\\')&&!name.includes('\0')&&!name.includes(':')&&!name.startsWith('/')&&name.split('/').every(p=>p!==''&&p!=='.'&&p!=='..');

export async function createOwnedStage(buildRoot,stamp){
 const root=path.resolve(buildRoot);
 await mkdir(root,{recursive:true});
 if((await lstat(root)).isSymbolicLink())throw Error('Build root must not be a link');
 const canonicalRoot=await realpath(root);
 const stage=path.join(canonicalRoot,`windows-${stamp}-${randomUUID().slice(0,8)}`),owner=randomUUID();
 await mkdir(stage); // Never reuse a previous run's directory.
 await writeFile(path.join(stage,STAGE_OWNER_FILE),owner,{flag:'wx'});
 return{stage,owner,buildRoot:canonicalRoot};
}

export function verifyWindowsArchive(bytes,manifest){
 const files=unzipSync(bytes),embedded=JSON.parse(Buffer.from(files['manifest.json']??[]).toString('utf8'));
 if(!isDeepStrictEqual(embedded,manifest))throw Error('Archive manifest differs from build manifest');
 const expected=new Set(['manifest.json']);
 for(const entry of manifest.files){
  if(!safeMember(entry.path)||entry.path===STAGE_OWNER_FILE||expected.has(entry.path))throw Error('Unsafe or duplicate manifest entry');
  expected.add(entry.path);
  const data=files[entry.path];
  if(!data||data.length!==entry.bytes||hash(data)!==entry.sha256)throw Error(`Archive checksum mismatch: ${entry.path}`);
 }
 for(const name of Object.keys(files))if(!expected.has(name))throw Error(`Unmanifested archive entry: ${name}`);
 return hash(bytes);
}

async function durableWrite(file,bytes){
 const handle=await open(file,'wx');
 try{await handle.writeFile(bytes);await handle.sync();}finally{await handle.close();}
}
async function receiptWrite(file,receipt){
 await mkdir(path.dirname(file),{recursive:true});
 const pending=`${file}.${randomUUID()}.tmp`,bytes=JSON.stringify(receipt,null,2);
 await durableWrite(pending,bytes);
 await rename(pending,file);
 const reread=JSON.parse(await readFile(file,'utf8'));
 if(!isDeepStrictEqual(reread,receipt))throw Error('Package receipt readback mismatch');
}

async function verifyOwnedStage({stage,owner,buildRoot},manifest){
 const resolved=path.resolve(stage),root=await realpath(buildRoot);
 if(path.relative(root,path.dirname(resolved))!==''||!/^windows-[\w.-]+$/.test(path.basename(resolved))||!inside(root,resolved))throw Error('Stage is outside the owned build root');
 if((await lstat(resolved)).isSymbolicLink()||path.relative(await realpath(resolved),resolved)!=='')throw Error('Stage must be a real directory');
 if(await readFile(path.join(resolved,STAGE_OWNER_FILE),'utf8')!==owner)throw Error('Stage ownership mismatch');
 const expected=new Map(manifest.files.map(e=>[e.path,e]));
 expected.set('manifest.json',null);
 async function walk(dir){
  for(const item of await readdir(dir,{withFileTypes:true})){
   const file=path.join(dir,item.name),rel=path.relative(resolved,file).replaceAll('\\','/');
   if(item.isSymbolicLink())throw Error(`Stage link retained: ${rel}`);
   if(item.isDirectory()){await walk(file);continue;}
   if(rel===STAGE_OWNER_FILE)continue;
   if(!expected.has(rel))throw Error(`Unexpected stage file retained: ${rel}`);
   const e=expected.get(rel),bytes=await readFile(file);
   if(e?(bytes.length!==e.bytes||hash(bytes)!==e.sha256):!isDeepStrictEqual(JSON.parse(bytes),manifest))throw Error(`Changed stage file retained: ${rel}`);
   expected.delete(rel);
  }
 }
 await walk(resolved);
 if(expected.size)throw Error('Missing stage content; retain diagnostics');
}

async function canonicalOutputPath(file){
 try{return await realpath(file);}
 catch(error){
  const parent=path.dirname(file);
  if(error.code!=='ENOENT'||parent===file)throw error;
  return path.join(await canonicalOutputPath(parent),path.basename(file));
 }
}

export async function publishWindowsPackage({ownedStage,manifest,bytes,zip,receiptPath,backupDir,keepStage=false}){
 zip=path.resolve(zip);receiptPath=path.resolve(receiptPath);backupDir=path.resolve(backupDir);
 await verifyOwnedStage(ownedStage,manifest);
 const [archiveTarget,receiptTarget,backupTarget]=await Promise.all([zip,receiptPath,backupDir].map(canonicalOutputPath));
 if(path.relative(archiveTarget,receiptTarget)==='')throw Error('Archive and receipt paths must be different');
 if([archiveTarget,receiptTarget,backupTarget].some(p=>inside(ownedStage.stage,p)||path.relative(ownedStage.stage,p)===''))throw Error('Durable output must be outside the temporary stage');
 const digest=verifyWindowsArchive(bytes,manifest);
 await mkdir(path.dirname(zip),{recursive:true});
 const pending=`${zip}.${randomUUID()}.tmp`;
 await durableWrite(pending,bytes);
 if(verifyWindowsArchive(await readFile(pending),manifest)!==digest)throw Error('Written archive readback mismatch; stage retained');
 let previous=null;
 try{previous=await readFile(zip);}catch(e){if(e.code!=='ENOENT')throw e;}
 let previousArchive=null;
 if(previous&&hash(previous)!==digest){
  await mkdir(backupDir,{recursive:true});
  previousArchive=path.join(backupDir,`windows-previous-${hash(previous)}.zip`);
  try{await copyFile(zip,previousArchive,constants.COPYFILE_EXCL);}catch(e){if(e.code!=='EEXIST')throw e;}
  if(hash(await readFile(previousArchive))!==hash(previous))throw Error('Previous version backup verification failed');
 }
 if(previous&&hash(previous)===digest)await rm(pending);else await rename(pending,zip);
 if(verifyWindowsArchive(await readFile(zip),manifest)!==digest)throw Error('Published archive readback mismatch; stage retained');
 const receipt={stage:ownedStage.stage,zip,sha256:digest,files:manifest.files.length,node:manifest.node,previousArchive,archiveVerified:true,stageRemoved:false,stageRetention:keepStage?'requested':'pending_cleanup'};
 await receiptWrite(receiptPath,receipt);
 if(!keepStage){
  if(hash(await readFile(zip))!==digest)throw Error('Archive changed after receipt; stage retained');
  // Recheck after publication so unmanifested/changed files are never swept up.
  await verifyOwnedStage(ownedStage,manifest);
  await rm(ownedStage.stage,{recursive:true});
  receipt.stageRemoved=true;receipt.stageRetention='removed_after_verified_archive_and_receipt';
  await receiptWrite(receiptPath,receipt);
 }
 return receipt;
}

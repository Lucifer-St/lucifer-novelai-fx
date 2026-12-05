import {atlasResource} from './atlas.mjs';

const DATA_BASE='https://assets.quicktagcloud.com/data';
const codexMemo=new Map();

async function fetchJson(url,{fetchImpl,cacheDir}){
 return JSON.parse((await atlasResource(url,{fetchImpl,cacheDir})).toString('utf8'));
}

async function loadRelease({fetchImpl,cacheDir}){
 const current=await fetchJson(`${DATA_BASE}/v2/current.json`,{fetchImpl,cacheDir});
 const manifest=await fetchJson(`https://assets.quicktagcloud.com/${current.manifest}`,{fetchImpl,cacheDir});
 const objectUrl=logical=>{
  const meta=manifest.files?.[logical];
  if(!meta?.sha256)return null;
  return `${DATA_BASE}/objects/sha256/${meta.sha256.slice(0,2)}/${meta.sha256}.json`;
 };
 return {release:current.release||'',objectUrl};
}

async function loadCodexIndex(url,{fetchImpl,cacheDir}){
 const memoKey=`${cacheDir||''}\0${url}`;
 if(cacheDir&&codexMemo.has(memoKey))return codexMemo.get(memoKey);
 const data=await fetchJson(url,{fetchImpl,cacheDir});
 const byId=new Map();
 for(const entry of data.entries||[]){
  byId.set(String(entry.id),{
   id:entry.id,title:entry.title,tags:entry.tags,negative:entry.negative,
   characterPrompts:entry.characterPrompts,note:entry.note,rating:entry.rating,
   path:entry.path,image:entry.image,original:entry.original,images:entry.images,
   assetRev:entry.assetRev,assetCodexId:entry.assetCodexId,
   imageWidth:entry.imageWidth,imageHeight:entry.imageHeight,
  });
 }
 const aliases=data.entryAliases&&typeof data.entryAliases==='object'?data.entryAliases:{};
 const index={byId,aliases};
 if(cacheDir){
  codexMemo.set(memoKey,index);
  if(codexMemo.size>6)codexMemo.delete(codexMemo.keys().next().value);
 }
 return index;
}

function resolveAssetUrl(media,meta,entry,file,kind){
 if(!file)return '';
 if(/^https?:\/\//i.test(file))return file;
 const encodePath=p=>String(p).split('/').map(encodeURIComponent).join('/');
 let url;
 if(meta?.assetPathMode==='relative'||meta?.dataUrl){
  url=`${String(meta.assetBaseUrl||'').replace(/\/+$/,'')}/${encodePath(file)}`;
 }else{
  const prefix=kind==='original'?media.originalPrefix||'originals':media.imagePrefix||'images';
  const base=String(media.baseUrl||'https://assets.quicktagcloud.com').replace(/\/+$/,'');
  url=`${base}/${[prefix,entry.assetCodexId||meta?.id||''].map(encodeURIComponent).join('/')}/${encodePath(file)}`;
 }
 return entry.assetRev?`${url}${url.includes('?')?'&':'?'}v=${encodeURIComponent(entry.assetRev)}`:url;
}

export async function atlasFavorites({fetchImpl=fetch,storageItems={},cacheDir,quick=false}={}){
 let library={};
 try{library=JSON.parse(storageItems['fadian-favs-v2']||'{}');}catch{library={};}
 const rawItems=Array.isArray(library.items)?library.items:[];
 const memberships=Array.isArray(library.memberships)?library.memberships:[];
 const folders=(Array.isArray(library.folders)?library.folders:[])
  .map(folder=>({id:folder.id,name:folder.name,order:folder.order??0}))
  .sort((a,b)=>a.order-b.order);
 const warnings=[];
 let release='',codexes=[],media={};
 if(rawItems.length>0){
  try{
   const rel=await loadRelease({fetchImpl,cacheDir});
   release=rel.release;
   const codexUrl=rel.objectUrl('codexes.json');
   if(codexUrl)codexes=await fetchJson(codexUrl,{fetchImpl,cacheDir});
   const mediaUrl=rel.objectUrl('media.json');
   if(mediaUrl)media=await fetchJson(mediaUrl,{fetchImpl,cacheDir});
   const groups=new Map();
   for(const item of rawItems){
    const sep=String(item.key||'').indexOf(':');
    if(sep<0)continue;
    const codexId=item.key.slice(0,sep),entryId=item.key.slice(sep+1);
    if(!groups.has(codexId))groups.set(codexId,[]);
    groups.get(codexId).push({item,entryId});
   }
   const findMeta=id=>codexes.find(c=>c.id===id)||codexes.find(c=>Array.isArray(c.aliases)&&c.aliases.includes(id))||null;
   const items=[];
   for(const [codexId,list] of groups){
    const meta=findMeta(codexId);
    let index=null;
    const codexDataUrl=meta&&!meta.dataUrl?rel.objectUrl(`${meta.id}.json`):null;
    if(!quick&&codexDataUrl){
     try{index=await loadCodexIndex(codexDataUrl,{fetchImpl,cacheDir});}
     catch(error){warnings.push(`${meta.title||codexId}：${error.message}`);}
    }
    for(const {item,entryId} of list){
     const snap=item.snap||{};
     let entry=index?.byId.get(entryId)||(index?.aliases?.[entryId]?index.byId.get(String(index.aliases[entryId])):null);
     const partial=!entry;
     if(!entry){
      entry={id:entryId,title:snap.title,tags:snap.tags,image:snap.image,assetRev:snap.rev,rating:snap.rating,imageWidth:snap.w,imageHeight:snap.h};
     }
     const rawImages=Array.isArray(entry.images)&&entry.images.length?entry.images:entry.image?[{path:entry.image,original:entry.original||''}]:[];
     const images=rawImages.map(img=>{
      const thumbPath=typeof img==='string'?img:img.path;
      const origPath=typeof img==='string'?'':img.original||'';
      const canOriginal=Boolean(meta?.hasOriginal&&origPath);
      return {
       thumb:resolveAssetUrl(media,meta||{id:codexId},entry,thumbPath,'image'),
       original:canOriginal?resolveAssetUrl(media,meta,entry,origPath,'original'):'',
      };
     });
     items.push({
      key:item.key,
      codexId:meta?.id||codexId,
      codexTitle:meta?.selectorTitle||meta?.title||snap.srcTitle||codexId,
      entryId,
      title:entry.title||snap.title||entryId,
      tags:entry.tags||'',
      negative:entry.negative||'',
      characterPrompts:Array.isArray(entry.characterPrompts)?entry.characterPrompts:[],
      note:entry.note||'',
      rating:entry.rating||snap.rating||'',
      path:Array.isArray(entry.path)?entry.path:[],
      addedAt:item.addedAt||'',
      userNote:item.note||'',
      w:Number(entry.imageWidth||snap.w)||0,
      h:Number(entry.imageHeight||snap.h)||0,
      images,
      partial,
      folders:memberships.filter(m=>m.itemKey===item.key).map(m=>m.folderId),
     });
    }
   }
   items.sort((a,b)=>String(b.addedAt).localeCompare(String(a.addedAt)));
   return {items,folders,warnings,release};
  }catch(error){
   warnings.push(`未能读取远端法典索引，已显示本地快照：${error.message}`);
  }
 }
 // Empty library or offline snapshot-only fallback
 const fallbackItems=rawItems.map(item=>{
  const sep=String(item.key||'').indexOf(':');
  const codexId=sep>=0?item.key.slice(0,sep):'';
  const entryId=sep>=0?item.key.slice(sep+1):String(item.key||'');
  const snap=item.snap||{};
  return {
   key:item.key,codexId,codexTitle:snap.srcTitle||codexId,entryId,
   title:snap.title||entryId,tags:snap.tags||'',negative:'',characterPrompts:[],
   note:'',rating:snap.rating||'',path:[],addedAt:item.addedAt||'',userNote:item.note||'',
   w:Number(snap.w)||0,h:Number(snap.h)||0,images:[],partial:true,
   folders:memberships.filter(m=>m.itemKey===item.key).map(m=>m.folderId),
  };
 }).sort((a,b)=>String(b.addedAt).localeCompare(String(a.addedAt)));
 return {items:fallbackItems,folders,warnings,release};
}

export async function removeAtlasFavorite(storage,key){
 const targetKey=String(key||'');
 if(!targetKey)throw Error('缺少要移除的收藏键。');
 const all=await storage.read();
 let library={};
 try{library=JSON.parse(all['fadian-favs-v2']||'{}');}catch{library={};}
 if(!Array.isArray(library.items))return {removed:false};
 const before=library.items.length;
 library.items=library.items.filter(item=>item.key!==targetKey);
 if(Array.isArray(library.memberships)){
  library.memberships=library.memberships.filter(m=>m.itemKey!==targetKey);
 }
 if(library.items.length===before)return {removed:false};
 library.updatedAt=new Date().toISOString();
 await storage.update({action:'set',key:'fadian-favs-v2',value:JSON.stringify(library)});
 try{
  const legacy=JSON.parse(all['fadian-favs']||'[]');
  if(Array.isArray(legacy)){
   await storage.update({action:'set',key:'fadian-favs',value:JSON.stringify(legacy.filter(k=>k!==targetKey))});
  }
 }catch{}
 return {removed:true};
}

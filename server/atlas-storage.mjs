import {createLocalStore,FeatureError} from './local-store.mjs';
const MAX_VALUE=2*1024*1024,MAX_TOTAL=8*1024*1024;
function validKey(key){return typeof key==='string'&&key.length>0&&key.length<=256&&!['__proto__','prototype','constructor'].includes(key);}
function validate(items){
 if(!items||typeof items!=='object'||Array.isArray(items)||Object.keys(items).length>256)throw new FeatureError('图鉴设置格式无效。');
 for(const [key,value]of Object.entries(items))if(!validKey(key)||typeof value!=='string'||Buffer.byteLength(value)>MAX_VALUE)throw new FeatureError('图鉴设置项无效或过大。');
 if(Buffer.byteLength(JSON.stringify(items))>MAX_TOTAL)throw new FeatureError('图鉴设置超过 8 MiB，请先导出并整理图鉴收藏。');return items;
}
export function createAtlasStorage(directory){
 const store=createLocalStore(directory);
 const file='browser-storage.json';
 async function snapshot(){
  const record=await store.read(file,{items:{}});
  return {items:validate(record.items),favoritesRevision:record.favoritesRevision||0};
 }
 const read=async()=>(await snapshot()).items;
 async function removeFavorite(key){
  return store.serial(async()=>{
   const {items,favoritesRevision}=await snapshot();
   const library=JSON.parse(items['fadian-favs-v2']||'{}');
   if(!library.items?.some(item=>item.key===key))return {removed:false};
   library.items=library.items.filter(item=>item.key!==key);
   if(Array.isArray(library.memberships))library.memberships=library.memberships.filter(m=>m.itemKey!==key);
   library.updatedAt=new Date().toISOString();
   items['fadian-favs-v2']=JSON.stringify(library);
   if(items['fadian-favs']){
    const legacy=JSON.parse(items['fadian-favs']);
    if(Array.isArray(legacy))items['fadian-favs']=JSON.stringify(legacy.filter(k=>k!==key));
   }
   await store.write(file,{version:1,favoritesRevision:favoritesRevision+1,items:validate(items)});
   return {removed:true};
  });
 }
 return {read,snapshot,removeFavorite,update:operation=>store.serial(async()=>{
  if(!operation||typeof operation!=='object')throw new FeatureError('图鉴设置操作无效。');
  const current=await snapshot();
  const favoriteKeys=['fadian-favs','fadian-favs-v2'];
  const stale=operation.favoritesRevision!=null && operation.favoritesRevision!==current.favoritesRevision;
  if(stale && favoriteKeys.includes(operation.key))return {saved:false,stale:true};
  let items=Object.assign(Object.create(null),current.items);
  if(operation.action==='replace')items=Object.assign(Object.create(null),validate(operation.items));
  else if(operation.action==='clear')items=Object.create(null);
  else if(['set','remove'].includes(operation.action)&&validKey(operation.key)){
   if(operation.action==='set')items[operation.key]=operation.value;else delete items[operation.key];
  }else throw new FeatureError('图鉴设置操作无效。');
  if(stale){
   for(const key of favoriteKeys){
    if(Object.hasOwn(current.items,key))items[key]=current.items[key];
    else delete items[key];
   }
  }
  validate(items);await store.write(file,{version:1,favoritesRevision:current.favoritesRevision,items});return {saved:true,stale};
 })};
}

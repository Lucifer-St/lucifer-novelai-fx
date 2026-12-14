import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {createLocalStore,FeatureError} from './local-store.mjs';

// Kept outside generated-library: rebuilding the search index must never reset a round.
const FILE='sessions-v1.json';
const MARKS=['new','hold','picked','skip'];
const RATINGS=['unknown','sfw','sensitive','adult'];
const bad=message=>{throw new FeatureError(message,'invalid_pick');};
const conflict=()=>{throw new FeatureError('本轮已在另一窗口更新。已停止写入，请核对最新清单后再操作。','revision_conflict',409);};
function title(value){
 if(typeof value!=='string'||!value.trim()||value.trim().length>80)bad('名称需要 1–80 个字符。');
 return value.trim();
}
function splitKey(key){
 const match=typeof key==='string'&&/^(\d+-[a-f0-9]{8}):(0|[1-9]\d?)$/.exec(key);
 if(!match)bad('请选择有效的历史图片。');
 return [match[1],Number(match[2])];
}
function descriptor(entry,i){
 const image=entry.images?.[i];
 if(!image||image.deletedAt||!image.name)bad('找不到原始图片记录。');
 const key=entry.id+':'+i;
 splitKey(key);
 return {key,filename:image.outputName||image.name,mark:'new'};
}
function addRows(session,rows){
 const seen=new Set(session.images.map(row=>row.key));
 const before=seen.size;
 for(const row of rows)if(!seen.has(row.key)){session.images.push(row);seen.add(row.key);}
 return seen.size-before;
}
async function mapLimited(values,work){
 const results=new Array(values.length);
 let cursor=0;
 await Promise.all(Array.from({length:Math.min(8,values.length)},async()=>{
  while(cursor<values.length){const i=cursor++;results[i]=await work(values[i]);}
 }));
 return results;
}
function patchImage(data,session,input){
 const row=session.images.find(item=>item.key===input.key);
 if(!row)bad('这张图尚未加入本轮。');
 const traits=data.traits[input.key]||{};
 const undo={key:row.key};
 if(input.mark!==undefined){
  if(!MARKS.includes(input.mark))bad('挑片标记无效。');
  undo.mark=row.mark;
  const index=session.order.indexOf(row.key);
  if(index!==-1)undo.index=index;
  if(row.key===session.cover)undo.cover=true;
  if(input.mark==='picked'){
   if(index===-1){
    const to=input.index??session.order.length;
    if(!Number.isInteger(to)||to<0||to>session.order.length)bad('目标顺序无效。');
    session.order.splice(to,0,row.key);
   }
   if(input.cover===true)session.cover=row.key;
  }else{
   if(index!==-1)session.order.splice(index,1);
   if(row.key===session.cover)session.cover='';
  }
  row.mark=input.mark;
 }
 if(input.repair!==undefined){
  undo.repair=row.repair||null;
  if(input.repair===null)delete row.repair;
  else{
   const {x,y,note=''}=input.repair||{};
   if(![x,y].every(v=>Number.isFinite(v)&&v>=0&&v<=1)||typeof note!=='string'||note.length>200)bad('请在图内标明待修位置，说明限 200 字。');
   row.repair={x,y,note};
  }
 }
 if(input.rating!==undefined){
  if(!RATINGS.includes(input.rating))bad('内容分级无效。');
  undo.rating=traits.rating||'unknown';
  traits.rating=input.rating;
 }
 if(input.private!==undefined){
  if(typeof input.private!=='boolean')bad('私密开关无效。');
  undo.private=!!traits.private;
  traits.private=input.private;
 }
 if(Object.keys(undo).length===1)bad('请选择要修改的标记。');
 if(input.rating!==undefined||input.private!==undefined)data.traits[row.key]=traits;
 return undo;
}
function snapshot(data){
 const current=data.sessions.find(s=>s.id===data.activeId);
 return {
  version:1,revision:data.revision,activeId:data.activeId,
  privateKeys:Object.keys(data.traits).filter(key=>data.traits[key].private),
  sessions:data.sessions.map(({id,name,createdAt,endedAt,images,order})=>({id,name,createdAt,endedAt,count:images.length,picked:order.length})),
  session:current?{...current,images:current.images.map(row=>({rating:'unknown',private:false,...row,...data.traits[row.key]}))}:null,
 };
}

export function createPickStore({dataDir,historyEntry,imageSource}){
 const store=createLocalStore(path.join(dataDir,'picks'));
 async function read(){
  const state=await store.read(FILE,{version:1,revision:0,sessions:[],activeId:'',traits:{}});
  if(state?.version!==1||!Array.isArray(state.sessions)||!state.traits||!Number.isSafeInteger(state.revision))throw new FeatureError('无法读取挑片记录，请保留原文件并检查版本。','store_corrupt',500);
  return state;
 }
 async function lookup(id){
  try{return await historyEntry(id);}
  catch(error){if(error.code==='ENOENT'||error.status===404)return null;throw error;}
 }
 async function details(session){
  if(!session)return {history:[],missing:[]};
  const ids=[...new Set(session.images.map(row=>splitKey(row.key)[0]))];
  const history=(await mapLimited(ids,lookup)).filter(Boolean);
  const entries=new Map(history.map(h=>[h.id,h]));
  const missing=(await mapLimited(session.images,async row=>{
   const [id,index]=splitKey(row.key),image=entries.get(id)?.images?.[index];
   if(image&&!image.deletedAt&&image.url&&await imageSource(image))return null;
   return row.key;
  })).filter(Boolean);
  return {history,missing};
 }
 async function fromKeys(keys){
  if(!Array.isArray(keys)||!keys.length||keys.length>10000)bad('请一次归入 1 至 10000 张历史图。');
  const refs=[...new Set(keys)].map(splitKey);
  const ids=[...new Set(refs.map(([id])=>id))];
  const entries=new Map(await mapLimited(ids,async id=>[id,await lookup(id)]));
  return refs.map(([id,index])=>{
   const entry=entries.get(id);
   if(!entry)bad('历史记录已失效，请重新选择。');
   return descriptor(entry,index);
  });
 }
 // Generation workers append to the round bound at submission, even if since ended.
 // An append cannot invalidate a user's per-key edits or change the existing order.
 async function attach(sessionId,entry){
  if(!sessionId||!entry?.images?.length)return false;
  return store.serial(async()=>{
   const state=await read(),session=state.sessions.find(s=>s.id===sessionId);
   if(!session)bad('此次生成所属的创作会话不存在。');
   const rows=entry.images.flatMap((image,i)=>image&&!image.deletedAt?[descriptor(entry,i)]:[]);
   if(!addRows(session,rows))return false;
   await store.write(FILE,state);
   return true;
  });
 }
 async function mutate(input){
  const state=await read();
  if(input.revision!==state.revision)conflict();
  const current=state.sessions.find(s=>s.id===state.activeId);
  const now=new Date().toISOString();
  let undo=null;
  if(input.action==='create'){
   if(current)bad('请先结束本轮，再新建创作会话。');
   const id=randomUUID();
   state.sessions.unshift({id,name:title(input.name),createdAt:now,endedAt:null,images:[],order:[],cover:'',series:[]});
   state.activeId=id;
  }else if(input.action==='resume'){
   const old=state.sessions.find(s=>s.id===input.sessionId);
   if(!old||current)bad('请先结束本轮，再继续已有会话。');
   old.endedAt=null;
   state.activeId=old.id;
  }else{
   if(!current||input.sessionId!==current.id)conflict();
   switch(input.action){
    case 'end': current.endedAt=now;state.activeId='';break;
    case 'add': addRows(current,await fromKeys(input.keys));break;
    case 'patch': undo=patchImage(state,current,input);break;
    case 'cover':
     if(!current.order.includes(input.key))bad('请从入选图中选择封面。');
     current.cover=input.key;break;
    case 'move': {
     const at=current.order.indexOf(input.key);
     if(at<0||!Number.isInteger(input.index)||input.index<0||input.index>=current.order.length)bad('请指定入选图及有效位置。');
     current.order.splice(at,1);current.order.splice(input.index,0,input.key);break;
    }
    case 'series':
     if(!current.order.length)bad('入选后才能保存系列。');
     current.series.unshift({id:randomUUID(),name:title(input.name),createdAt:now,order:[...current.order],cover:current.cover||current.order[0]});
     break;
    default:bad('无法识别的挑片操作。');
   }
  }
  state.revision++;
  await store.write(FILE,state);
  return {...snapshot(state),undo};
 }
 async function request(input={},method='GET'){
  if(method==='POST')return store.serial(()=>mutate(input||{}));
  if(method!=='GET')bad('不支持的请求方法。');
  const info=snapshot(await read());
  if(input.details==='1')Object.assign(info,await details(info.session));
  return info;
 }
 return {request,attach};
}

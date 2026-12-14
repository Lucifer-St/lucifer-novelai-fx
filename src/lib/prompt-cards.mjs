import {characterField} from './prompt-targets.mjs';

export const CARD_CATEGORIES=['画风','角色','场景','服装','其他'];
export function categoryFor(entry){return entry.category||({style:'画风',character:'角色'}[entry.kind])||'其他';}
export function cardType(entry){return entry.kind==='draft'?'draft':entry.kind==='preset'?'preset':entry.kind==='parameters'?'parameters':'snippet';}

function ownerOf(field){
 const role=/^character:(.+):(prompt|negative)$/.exec(field);
 return {field:role?.[2]||field,characterId:role?.[1]??null};
}
const revisionOf=entry=>Number.isSafeInteger(entry?.revision)&&entry.revision>0?entry.revision:null;
// Local change hint only. Identity always comes from the ID, never this digest or a title.
function textDigest(text){
 let hash=2166136261;
 for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
 return (hash>>>0).toString(16).padStart(8,'0');
}
function source(entry,originalText,leading='',trailing=''){
 return {presetId:entry.id,title:entry.title||entry.text?.trim().slice(0,24)||'未命名卡片',
  category:categoryFor(entry),revision:revisionOf(entry),textDigest:textDigest(entry.text??originalText),
  originalText,leading,trailing};
}
export function cardSnapshot(entry,start,end,text,field=entry.kind==='negative'?'negative':'prompt',leading='',trailing=''){
 return {instanceId:crypto.randomUUID(),...source(entry,text,leading,trailing),...ownerOf(field),
  start,end,text,detached:false,edited:false};
}
// An edited legacy span only knows its current text. Do not invent a historical original.
export function cardOriginal(card){
 if(typeof card.originalText==='string')return card.originalText;
 return card.edited||typeof card.text!=='string'?null:card.text;
}
export function cardVersion(card,entry){
 if(card.styleDraw&&!card.presetId)return 'local';
 if(!card.presetId||!revisionOf(card))return 'unknown';
 if(entry?.id!==card.presetId||!revisionOf(entry))return 'unavailable';
 if(entry.revision>card.revision)return 'newer';
 if(entry.revision<card.revision)return 'older';
 if(card.textDigest&&textDigest(entry.text||'')!==card.textDigest)return 'conflict';
 return 'current';
}

export function validCards(cards,text,field){
 const owner=field&&ownerOf(field);
 return (Array.isArray(cards)?cards:[]).filter(c=>c&&typeof c.instanceId==='string').map(c=>{
  const correctOwner=!owner||!c.field||(owner.field===c.field&&owner.characterId===(c.characterId??null));
  const reliable=!c.detached&&correctOwner&&Number.isInteger(c.start)&&Number.isInteger(c.end)&&
   c.start>=0&&c.end<=text.length&&c.end>c.start&&text.slice(c.start,c.end)===c.text;
  const edited=typeof c.originalText==='string'?c.originalText!==c.text:!!c.edited;
  if(reliable===!c.detached&&edited===!!c.edited)return c;
  return {...c,detached:!reliable,edited};
 });
}

// Applying a character preset creates a new owner and instances, not a new
// library revision. Validate against the old owner before assigning the new ID.
export function cloneCharacterWithCards(character){
 const clone={...character,id:crypto.randomUUID()};
 for(const key of ['prompt','negative']){
  const list=key+'Cards';
  if(!Array.isArray(character[list]))continue;
  const cards=validCards(character[list],character[key]||'',characterField(character.id,key));
  clone[list]=cards.map(card=>({...card,instanceId:crypto.randomUUID(),field:key,characterId:clone.id}));
 }
 return clone;
}

function changedCard(card,text){
 const originalText=cardOriginal(card);
 return {...card,originalText,end:card.start+text.length,text,edited:text!==originalText};
}
// Prefer the actual selection for paste, duplicate words and edits sharing a prefix.
// The fallback handles changes from tools and browsers without a usable beforeinput.
export function changedRange(before,after,range){
 if(range?.before===before){
  let {start,end}=range;
  const delta=after.length-before.length;
  if(start===end&&delta<0){
   if(range.inputType?.endsWith('Backward'))start+=delta;
   if(range.inputType?.endsWith('Forward'))end-=delta;
  }
  if(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<=end&&end<=before.length&&end+delta>=start&&
    after.startsWith(before.slice(0,start))&&after.endsWith(before.slice(end)))return {start,end,newEnd:end+delta};
 }
 let start=0;
 while(start<before.length&&start<after.length&&before[start]===after[start])start++;
 let end=before.length,newEnd=after.length;
 while(end>start&&newEnd>start&&before[end-1]===after[newEnd-1]){end--;newEnd--;}
 return {start,end,newEnd};
}
export function rebaseCards(before,after,cards,range){
 const normalized=validCards(cards,before);
 if(!normalized.length||before===after)return normalized;
 const {start,end,newEnd}=changedRange(before,after,range);
 const delta=newEnd-end;
 return normalized.flatMap(card=>{
  if(card.detached)return [card];
  if(end<=card.start)return [{...card,start:card.start+delta,end:card.end+delta}];
  if(start>=card.end)return [card];
  if(start>=card.start&&end<=card.end){
   const text=after.slice(card.start,card.end+delta);
   return text?[changedCard(card,text)]:[];
  }
  if(start<=card.start&&end>=card.end&&newEnd===start)return [];
  // A replacement spanning multiple cards or crossing a boundary has no safe owner.
  return [{...card,detached:true}];
 });
}
export function insertCard(before,start,end,entry,cards=[],field=entry.kind==='negative'?'negative':'prompt'){
 start=Math.max(0,Math.min(before.length,start));end=Math.max(start,Math.min(before.length,end));
 const text=String(entry.text||''),left=before.slice(0,start),right=before.slice(end);
 const leading=left&&!/[\s,]$/.test(left)?', ':'',trailing=right&&!/^[\s,]/.test(right)?', ':'';
 const inserted=leading+text+trailing,after=left+inserted+right;
 const survivors=validCards(cards,before,field).flatMap(card=>{
  if(card.detached||end<=card.start||start>=card.end)return [card];
  if(start<=card.start&&end>=card.end)return [];
  // A new card inside another must not let the outer card later delete it.
  return [{...card,detached:true}];
 });
 const others=rebaseCards(before,after,survivors,{before,start,end});
 const added=cardSnapshot(entry,start,start+inserted.length,inserted,field,leading,trailing);
 return {text:after,start,end,inserted,cards:[...others,added]};
}
export function replaceRangeCards(before,after,cards,start,end){
 return rebaseCards(before,after,cards,{before,start,end});
}

export function removeCard(text,cards,id){
 const normalized=validCards(cards,text),target=normalized.find(c=>c.instanceId===id),remaining=normalized.filter(c=>c.instanceId!==id);
 if(!target||target.detached)return {text,cards:remaining,detached:true};
 const {start,end}=target;
 const after=text.slice(0,start)+text.slice(end);
 return {text:after,cards:rebaseCards(text,after,remaining,{before:text,start,end}),start,end,inserted:'',detached:false};
}

// Preserve only delimiters inserted by the shelf. Older cards did not record them.
export function libraryFragment(card,entry){
 if(!card.presetId||entry?.id!==card.presetId||typeof entry.text!=='string'||!entry.text.trim())return null;
 const original=cardOriginal(card);
 const leading=card.leading??(original?.startsWith(', ')?', ':'');
 const trailing=card.trailing??(original?.endsWith(', ')?', ':'');
 return {text:leading+entry.text+trailing,leading,trailing};
}

// Return a single native textarea edit. Metadata-only changes use the workbench undo path.
export function changeCard(before,cards,id,field,action){
 const normalized=validCards(cards,before,field);
 const card=normalized.find(c=>c.instanceId===id);
 if(!card)return null;
 if(action.type==='unlink')return {before,text:before,cards:normalized.filter(c=>c!==card)};
 if(card.detached)return null;
 let inserted,updated=card;
 if(action.type==='restore')inserted=cardOriginal(card);
 if(action.type==='edit')inserted=action.text;
 if(action.type==='update'){
  const fragment=libraryFragment(card,action.entry);
  if(!fragment||cardVersion(card,action.entry)==='older')return null;
  inserted=fragment.text;
  updated={...card,...source(action.entry,inserted,fragment.leading,fragment.trailing),...ownerOf(field)};
 }
 if(typeof inserted!=='string'||!inserted.trim())return null;
 const {start,end}=card,text=before.slice(0,start)+inserted+before.slice(end);
 const next=rebaseCards(before,text,normalized,{before,start,end}).map(c=>c.instanceId===id?changedCard(updated,inserted):c);
 return {before,text,start,end,inserted,cards:next};
}

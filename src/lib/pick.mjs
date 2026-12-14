import {mergeHistory} from './history.mjs';

export const pickKey=item=>item.key||item.result_id+':'+item.image_index;
export const pickMarks={new:'未看',hold:'暂留',picked:'入选',skip:'略过'};
export const pickRatings={unknown:'未分级',sfw:'SFW',sensitive:'敏感',adult:'成人'};
export const pickShortcuts={'0':'new','1':'hold','2':'picked','3':'skip'};

export function pickRows(session,entries,missing){
 return (session?.images||[]).map((item,i)=>{
  const [result_id,index]=item.key.split(':'),image_index=Number(index);
  const entry=entries.get(result_id),image=entry?.images?.[image_index];
  const hasFile=!!image?.url&&!image.deletedAt&&!missing.has(item.key);
  return {...item,entry,result_id,image_index,url:hasFile?image.url:'',hasFile,
   width:image?.width,height:image?.height,label:'第 '+(i+1)+' 张',position:i+1};
 });
}

export function pickHistory(entries,keys,privateKeys){
 const result=[];
 for(const h of entries.values()){
  const images=h.images.map((image,i)=>{
   const key=h.id+':'+i;
   return keys.has(key)&&!privateKeys.has(key)&&!image?.deletedAt?image:null;
  });
  if(images.some(Boolean))result.push({...h,images});
 }
 return mergeHistory([],result);
}

export function visiblePicks(rows,privateKeys,mark,rating){
 return rows.filter(row=>!privateKeys.has(row.key)&&
  (!mark||(mark==='repair'?row.repair:row.mark===mark))&&(!rating||rating===row.rating));
}

// An allowlist is applied before any previews or downloads are constructed.
// Unknown ratings are never eligible for a safe-only preview.
export function pickOutput(order,byKey,safeOnly){
 return order.flatMap(key=>{
  const row=byKey.get(key);
  return row&&!row.private&&(!safeOnly||row.rating==='sfw')?[row]:[];
 });
}

export function pickShortcut(event){
 if(event.defaultPrevented||event.isComposing||event.nativeEvent?.isComposing||event.keyCode===229||
  event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||event.target.isContentEditable||
  event.target.closest?.('input,textarea,select,[role="textbox"],[role="slider"],[contenteditable="true"]'))return '';
 if(['ArrowLeft','ArrowRight'].includes(event.key))return event.key;
 return !event.repeat&&Object.hasOwn(pickShortcuts,event.key)?pickShortcuts[event.key]:'';
}

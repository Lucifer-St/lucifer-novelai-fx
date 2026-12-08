import {useState,useSyncExternalStore} from 'react';
import {Star} from 'lucide-react';

const prefix='lucifer-danbooru-favorite-v1:';
const listeners=new Set();
let cached;
function invalidate(){
 cached=undefined;
 for(const notify of listeners)notify();
}
window.addEventListener('storage',event=>{
 if(!event.key||event.key.startsWith(prefix))invalidate();
});
function snapshot(){
 if(cached)return cached;
 const rows=[];
 try{
  for(const key of Object.keys(localStorage)){
   if(!key.startsWith(prefix))continue;
   try{
    const value=JSON.parse(localStorage.getItem(key));
    if(value?.post?.id)rows.push(value);
   }catch{/* Ignore an unreadable entry without hiding other posts. */}
  }
 }catch{/* Browsing still works when local storage is unavailable. */}
 cached=rows.sort((a,b)=>b.at-a.at).map(row=>row.post);
 return cached;
}
function subscribe(notify){listeners.add(notify);return ()=>listeners.delete(notify);}
export const useDanFavorites=()=>useSyncExternalStore(subscribe,snapshot);

export function DanFavoriteButton({post,referenceName}){
 const items=useDanFavorites();
 const [busy,setBusy]=useState(false);
 const legacyId=referenceName?.match(/^Danbooru #([1-9]\d*)$/)?.[1];
 const id=post?.id??Number(legacyId);
 if(!id)return null;
 const saved=items.some(item=>item.id===id);
 async function toggle(){
  try{
   const key=prefix+id;
   if(saved)localStorage.removeItem(key);
   else{
    let source=post;
    if(!source){
     setBusy(true);
     const params=new URLSearchParams({q:'id:'+id,rating:'all',sort:'latest'});
     const response=await fetch('/api/danbooru/posts?'+params);
     const result=await response.json();
     source=result.posts?.find(row=>row.id===id);
     if(!response.ok||!source)throw Error(result.error?.message||'原帖暂不可用，请稍后再试。');
    }
    localStorage.setItem(key,JSON.stringify({at:Date.now(),post:source}));
   }
   invalidate();
  }catch(error){window.alert(error.name==='QuotaExceededError'?'本地收藏空间不足。':error.message||'收藏未能保存。');}
  finally{setBusy(false);}
 }
 return <button type="button" className="dan-favorite-action" disabled={busy} aria-pressed={saved} title={saved?'取消收藏此 D 站图片':'收藏此 D 站图片'} onClick={toggle}><Star size={15} fill={saved?'currentColor':'none'}/>{busy?'读取中…':saved?'已收藏':'收藏图片'}</button>;
}

export const ATLAS_URL='https://novelai.quicktagcloud.com/?c=artist_nai5_personal';
export const ATLAS_ORIGIN=new URL(ATLAS_URL).origin;
// Remote code runs in an opaque sandbox, with no FX cookies, DOM or API access.
export function atlasParts(favoritesRevision=0){
 const bootstrap=`<base href="${ATLAS_ORIGIN}/"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://novelai.quicktagcloud.com; style-src 'unsafe-inline' https://novelai.quicktagcloud.com; img-src data: blob: https://novelai.quicktagcloud.com https://assets.quicktagcloud.com; connect-src https://novelai.quicktagcloud.com https://assets.quicktagcloud.com; font-src https://novelai.quicktagcloud.com; media-src https://assets.quicktagcloud.com; object-src 'none'; frame-src 'none'; form-action 'none'"><style id="lucifer-no-intro">#introStage,.intro-stage{display:none!important}</style>
<script>
(()=>{
 const saved=__LUCIFER_ATLAS_STORAGE__,localValues=new Map(Object.entries(saved));
 const favoritesRevision=${Number(favoritesRevision)||0};
 const change=operation=>parent.postMessage({type:'lucifer-atlas-storage-change',operation:{...operation,favoritesRevision}},'*');
 for(const name of ['localStorage','sessionStorage']){const values=name==='localStorage'?localValues:new Map(),persistent=name==='localStorage';const storage={getItem:k=>values.get(String(k))??null,setItem:(k,v)=>{k=String(k);v=String(v);if(values.get(k)===v)return;values.set(k,v);if(persistent)change({action:'set',key:k,value:v});},removeItem:k=>{k=String(k);if(values.delete(k)&&persistent)change({action:'remove',key:k});},clear:()=>{values.clear();if(persistent)change({action:'clear'});},key:i=>[...values.keys()][i]??null,get length(){return values.size}};Object.defineProperty(window,name,{value:storage});}
 addEventListener('message',event=>{if(event.source===parent&&event.data?.type==='lucifer-atlas-storage-snapshot-request')parent.postMessage({type:'lucifer-atlas-storage-snapshot',id:event.data.id,favoritesRevision,items:Object.fromEntries(localValues)},event.origin);});
 const originalFetch=window.fetch.bind(window),requests=new Map();
 addEventListener('message',event=>{if(event.source!==parent||event.data?.type!=='lucifer-atlas-resource-result')return;const task=requests.get(event.data.id);if(!task)return;requests.delete(event.data.id);clearTimeout(task.timer);event.data.error?task.reject(Error(event.data.error)):task.resolve(new Response(event.data.bytes,{headers:{'Content-Type':'application/json'}}));});
 const relay=url=>new Promise((resolve,reject)=>{const id=crypto.randomUUID(),timer=setTimeout(()=>{requests.delete(id);reject(Error('图鉴数据读取超时'));},120000);requests.set(id,{resolve,reject,timer});parent.postMessage({type:'lucifer-atlas-resource-request',id,url},'*');});
 window.fetch=async(url,options={})=>{let target=typeof url==='string'?new URL(url,document.baseURI).href:url;
 const dataURL=typeof target==='string'?new URL(target):null;
 const response=dataURL&&['novelai.quicktagcloud.com','assets.quicktagcloud.com'].includes(dataURL.hostname)&&(dataURL.pathname.startsWith('/data/')||dataURL.pathname==='/data-source.json')?await relay(target):await originalFetch(target,{...options,credentials:'omit'});
 if(typeof target==='string'&&target.endsWith('/media.json')&&response.ok){const media=await response.json();return new Response(JSON.stringify({...media,localFallback:false}),{headers:{'Content-Type':'application/json'}});}return response;};
 for(const method of ['pushState','replaceState']){const native=history[method].bind(history);history[method]=(state,title)=>{try{native(state,title)}catch{}};}
 if(typeof window.open==='function'){const atlasHosts=['novelai.quicktagcloud.com','assets.quicktagcloud.com'],nativeOpen=window.open.bind(window);window.open=(u,...rest)=>{try{const t=new URL(String(u),document.baseURI),p=t.pathname.toLowerCase();if(atlasHosts.includes(t.hostname)&&['.png','.jpg','.jpeg','.webp'].some(x=>p.endsWith(x))){parent.postMessage({type:'lucifer-atlas-view-original',url:t.href},'*');return null;}}catch{}return nativeOpen(u,...rest);};}
 const notifyCopy=text=>{try{if(typeof dispatchEvent==='function'&&typeof CustomEvent==='function')dispatchEvent(new CustomEvent('lucifer-atlas-copied',{detail:String(text??'')}));}catch{}};
 try{const clip=typeof navigator!=='undefined'?navigator.clipboard:null;if(clip&&typeof clip.writeText==='function'){const w=clip.writeText.bind(clip);Object.defineProperty(clip,'writeText',{configurable:true,value:async t=>{const r=await w(t);notifyCopy(t);return r;}});}}catch{}
 if(typeof document.execCommand==='function'){const nativeExec=document.execCommand.bind(document);document.execCommand=(cmd,...a)=>{const ok=nativeExec(cmd,...a);if(ok&&String(cmd).toLowerCase()==='copy'){const el=document.activeElement;notifyCopy(el&&'value' in el?el.value:'');}return ok;};}
})();
</script>`;
 const bridge=`<script type="module">
import {state} from '${ATLAS_ORIGIN}/assets/app/state.js';
import {imageItemUrl,entryImages} from '${ATLAS_ORIGIN}/assets/app/media.js';
import {entryImageCanUseOriginal} from '${ATLAS_ORIGIN}/assets/app/original-capability.js';
import {isFav,toggleFav} from '${ATLAS_ORIGIN}/assets/app/favorites.js';
import {entryPromptText} from '${ATLAS_ORIGIN}/assets/app/copy.js';
let lastCard=null,copyFav=false;
const lbOpen=()=>document.documentElement.classList.contains('lightbox-open');
const abs=u=>u?new URL(u,document.baseURI).href:'';
addEventListener('click',ev=>{const n=ev.target&&ev.target.closest?ev.target.closest('[data-index]'):null;if(n&&n.querySelector('.fav-btn')){const entry=state.list[Number(n.dataset.index)];if(entry)lastCard={entry,node:n,at:Date.now()};return;}if(!lbOpen()&&lastCard)lastCard={...lastCard,at:0};},true);
const current=()=>{if(lbOpen()){const box=state.lightbox,entry=box&&box.entry,item=box&&box.images?box.images[box.index]:null;if(entry)return {entry,item,from:'lightbox'};}
 if(lastCard){const item=entryImages(lastCard.entry)[0];return {entry:lastCard.entry,item,from:'card'};}return null;};
addEventListener('message',event=>{
 if(event.source!==parent)return;
 if(event.data?.type==='lucifer-atlas-open-favorites'){let n=0;const go=()=>{const cb=document.querySelector('#onlyFav');if(!cb||!state.codex){if(++n<40)setTimeout(go,250);return;}if(state.favoritesView)return;cb.checked=true;cb.dispatchEvent(new Event('change',{bubbles:true}));};go();return;}
 if(event.data?.type==='lucifer-atlas-config'){copyFav=Boolean(event.data.copyFav);document.documentElement.classList.toggle('lucifer-copyfav',copyFav);return;}
 if(typeof event.data?.id!=='string')return;
 const type=event.data.type;
 if(type==='lucifer-atlas-import-request'){const reply={type:'lucifer-atlas-import-result',id:event.data.id};
  try{const cur=current();if(!cur||!cur.item)throw Error('请先在图鉴里点一下或点开一张例图，再导入原图。');
   if(!entryImageCanUseOriginal(cur.entry,cur.item))throw Error('这张例图未提供原图，无法读取完整生成参数。');
   reply.url=abs(imageItemUrl('original',cur.entry,cur.item));}catch(e){reply.error=e.message;}
  parent.postMessage(reply,event.origin);return;}
 if(type==='lucifer-atlas-entry-request'){const reply={type:'lucifer-atlas-entry-result',id:event.data.id};
  try{const cur=current();if(!cur)throw Error('请先在图鉴里点一下或点开一张例图。');const en=cur.entry;
   reply.title=String(en.title||'');reply.positive=entryPromptText(en,{sdMode:false});reply.negative=String(en.negative||'');
   if(cur.item){reply.thumb=abs(imageItemUrl('image',en,cur.item));if(entryImageCanUseOriginal(en,cur.item))reply.original=abs(imageItemUrl('original',en,cur.item));}
   reply.faved=isFav(en);reply.from=cur.from;}catch(x){reply.error=x.message;}
  parent.postMessage(reply,event.origin);}
});
addEventListener('lucifer-atlas-copied',async ev=>{
 if(!copyFav)return;const text=String(ev.detail||'').trim();if(!text||text.startsWith('http'))return;
 const lb=lbOpen();let entry=null,btn=null;
 if(lb){entry=state.lightbox&&state.lightbox.entry;btn=document.querySelector('#favoriteLightbox');}
 else if(lastCard&&Date.now()-lastCard.at<5000){entry=lastCard.entry;btn=lastCard.node.querySelector('.fav-btn');}
 if(!entry||isFav(entry))return;
 try{const r=await toggleFav(entry,btn||document.createElement('button'),lb?{deferViewRefresh:true}:{});if(r&&r.ok!==false)parent.postMessage({type:'lucifer-atlas-autofav',title:String(entry.title||'')},'*');}catch{}
});
parent.postMessage({type:'lucifer-atlas-ready'},'*');
</script>`;
 return {bootstrap,bridge};
}
export function atlasDocument(html,items={},favoritesRevision=0){
 const parts=atlasParts(favoritesRevision),bootstrap=parts.bootstrap.replace('__LUCIFER_ATLAS_STORAGE__',()=>JSON.stringify(items).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')),bridge=parts.bridge;
 let value=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,tag=>tag.includes('cloudflareinsights')||tag.includes('window.__atlasBoot')?'':tag);
 value=value.replace(/@font-face\s*\{[^}]*\}/gi,'');
 value=value.replace(/<base\b[^>]*>/gi,'').replace(/<link\b[^>]*rel=["']manifest["'][^>]*>/gi,'');
 value=value.replace(/(src|href)=(['"])\/(?!\/)/g,`$1=$2${ATLAS_ORIGIN}/`);
 value=value.split("h.classList.add('intro-arm');").join("h.classList.add('intro-done');");
 return value.replace(/<head[^>]*>/i,match=>match+bootstrap).replace(/<\/body>/i,bridge+'</body>');
}


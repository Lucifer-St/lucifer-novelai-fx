export const ATLAS_URL='https://novelai.quicktagcloud.com/?c=artist_nai5_personal';
export const ATLAS_ORIGIN=new URL(ATLAS_URL).origin;
// Remote code runs in an opaque sandbox, with no FX cookies, DOM or API access.
export function atlasParts(favoritesRevision=0){
 const bootstrap=`<base href="${ATLAS_ORIGIN}/"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' https://novelai.quicktagcloud.com; style-src 'unsafe-inline' https://novelai.quicktagcloud.com; img-src data: blob: https://novelai.quicktagcloud.com https://assets.quicktagcloud.com; connect-src https://novelai.quicktagcloud.com https://assets.quicktagcloud.com; font-src https://novelai.quicktagcloud.com; media-src https://assets.quicktagcloud.com; object-src 'none'; frame-src 'none'; form-action 'none'"><style id="lucifer-no-intro">#introStage,.intro-stage{display:none!important}</style>
<script>
(()=>{
 addEventListener('keydown',event=>{
   if((event.ctrlKey||event.metaKey)&&event.shiftKey&&!event.altKey&&/^Key[HJKY]$/.test(event.code)){
     parent.postMessage({type:'lucifer-atlas-cover',code:event.code},'*');
   }
 },true);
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
})();
</script>`;
 const bridge=String.raw`<script type="module">
// The site's bundled lightbox does not share state with standalone app modules.
// Read the selected image at action time, including after arrow/thumbnail changes.
const byId=id=>document.getElementById(id);
const text=el=>el?.textContent?.trim()||'';
const abs=value=>value?new URL(value,document.baseURI).href:'';
const box=byId('lightbox');
const image=byId('lightboxImg');
const originalButton=()=>byId('viewOriginal');
function imageOpen(){
 if(!box||box.hidden||box.getAttribute('aria-hidden')==='true'||box.classList.contains('no-image-reader'))return false;
 return Boolean(image&&!image.hidden&&(image.getAttribute('src')||originalButton()?.matches(':enabled')));
}
function reportImageState(){
 parent.postMessage({type:'lucifer-atlas-image-state',open:imageOpen()},'*');
}
const observer=new MutationObserver(reportImageState);
for(const el of [box,image,originalButton()]){
 if(el)observer.observe(el,{attributes:true,attributeFilter:['class','hidden','aria-hidden','src','disabled']});
}
reportImageState();

function originalUrl(){
 const button=originalButton();
 if(button){
  if(button.hidden||button.disabled||button.getAttribute('aria-disabled')==='true')return '';
  if(button.getAttribute('href'))return abs(button.getAttribute('href'));
  // Use the site's own selected URL, even while only a thumbnail has loaded.
  // Capture this synchronous open only. Direct clicks still use FX's viewer.
  const open=window.open;
  let url='';
  try{
   window.open=value=>{url=abs(value);return null;};
   button.click();
  }finally{window.open=open;}
  if(url)return url;
 }
 const src=abs(image?.getAttribute('src'));
 return src&&new URL(src).pathname.startsWith('/originals/')?src:'';
}
const positive=(tags,characters)=>[tags,...(Array.isArray(characters)?characters:[]).map((item,i)=>
 item.prompt?(item.label||'char'+(i+1))+':\n'+item.prompt:'')].filter(Boolean).join('\n\n');
function readLightbox(){
 const characters=Array.from(box.querySelectorAll('#lightboxCharacterPrompts .character-prompt'),section=>({
  label:text(section.querySelector(':scope > .section-head .section-label')),
  prompt:text(section.querySelector(':scope > pre')),
 }));
 return {from:'lightbox',title:text(byId('lightboxTitle')),
  positive:positive(text(byId('lightboxTags')),characters),negative:text(byId('lightboxNegative')),
  thumb:abs(image.getAttribute('src'))};
}
let lastCard=null;
addEventListener('click',event=>{
 const card=event.target.closest?.('[data-index]');
 if(!card?.querySelector('.fav-btn'))return;
 const entry=card._words||card._entry;
 lastCard={from:'card',title:text(card.querySelector('.card-title'))||entry?.title||'',
  positive:positive(entry?.tags||text(card.querySelector('.card-tags')),entry?.characterPrompts),
  negative:entry?.negative||''};
},true);
addEventListener('message',event=>{
 if(event.source!==parent||typeof event.data?.id!=='string')return;
 const {type,id,imageOnly,includeOriginal=imageOnly}=event.data;
 const importing=type==='lucifer-atlas-import-request';
 if(!importing&&type!=='lucifer-atlas-entry-request')return;
 const reply={type:importing?'lucifer-atlas-import-result':'lucifer-atlas-entry-result',id};
 try{
  const open=imageOpen();
  if(!open&&(importing||imageOnly||!lastCard))throw Error('请先在图鉴里点开一张例图。');
  if(importing){
   reply.url=originalUrl();
   if(!reply.url)throw Error('这张例图未提供原图，无法读取完整生成参数。');
  }else{
   Object.assign(reply,open?readLightbox():lastCard);
   if(open&&includeOriginal)reply.original=originalUrl();
  }
 }catch(error){reply.error=error.message;}
 parent.postMessage(reply,event.origin);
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


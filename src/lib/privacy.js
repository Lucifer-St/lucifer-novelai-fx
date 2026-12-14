// Installed before React mounts so a restored draft never paints before its cover.
const prefsKey='fx-privacy-v1';
const coveredKey='fx-screen-covered';
const signalKey='fx-screen-cover-signal';
const read=(storage,key)=>{try{return storage.getItem(key)}catch{return null}};
function put(storage,key,value){try{storage.setItem(key,value);return true}catch{return false}}
function preferences(){
  let saved;
  try{saved=JSON.parse(read(localStorage,prefsKey))}catch{}
  return {
    launch:!!saved?.launch, blur:!!saved?.blur,
    idle:[1,5,10,15,30].includes(saved?.idle)?saved.idle:0,
    shortcut:['H','J','K','Y'].includes(saved?.shortcut)?saved.shortcut:'H',
    covers:!!saved?.covers, thumbs:!!saved?.thumbs
  };
}
const html=document.documentElement, title=document.title;
const listeners=new Set();
let state={prefs:preferences(),covered:false,cacheOnly:read(sessionStorage,'fx-no-output')==='1'};
export const privacyState=()=>state;
export const privacySubscribe=fn=>{listeners.add(fn);return()=>listeners.delete(fn)};
let idleTimer,lastActivity=0;
function activity(){
  const time=Date.now();
  if(!state.prefs.idle||state.covered)return;
  lastActivity=time;
  if(!idleTimer)idleTimer=setTimeout(checkIdle,state.prefs.idle*60000);
}
function checkIdle(){
  idleTimer=null;
  if(!state.prefs.idle||state.covered)return;
  const wait=state.prefs.idle*60000-(Date.now()-lastActivity);
  if(wait>0)idleTimer=setTimeout(checkIdle,wait);
  else coverScreen();
}
function publish(change){
  state={...state,...change};
  html.dataset.fxShield=state.covered?'on':'off';
  html.toggleAttribute('data-fx-hide-covers',state.prefs.covers);
  html.toggleAttribute('data-fx-hide-thumbs',state.prefs.thumbs);
  document.title=state.covered?'时钟':title;
  clearTimeout(idleTimer);idleTimer=null;activity();
  for(const notify of listeners)notify();
}
export function changePrivacy(patch){
  const prefs={...state.prefs,...patch};
  publish({prefs});
  return put(localStorage,prefsKey,JSON.stringify(prefs));
}
export function setCacheOnly(cacheOnly){
  publish({cacheOnly});
  put(sessionStorage,'fx-no-output',cacheOnly?'1':'0');
}
export function coverScreen(broadcast=true){
  if(state.covered)return;
  put(sessionStorage,coveredKey,'1');
  publish({covered:true});
  window.dispatchEvent(new CustomEvent('fx-shield',{detail:true}));
  if(broadcast)put(localStorage,signalKey,crypto.randomUUID());
}
export function uncover(){
  put(sessionStorage,coveredKey,'0');
  publish({covered:false});
  window.dispatchEvent(new CustomEvent('fx-shield',{detail:false}));
}
if(state.prefs.launch||read(sessionStorage,coveredKey)==='1')coverScreen(false);
else publish({});
window.addEventListener('storage',e=>{
  if(e.key===signalKey&&e.newValue)coverScreen(false);
  if(e.key===prefsKey)publish({prefs:preferences()});
});
for(const event of ['pointerdown','pointermove','wheel','keydown','touchstart']){
  window.addEventListener(event,activity,{passive:true,capture:true});
}
window.addEventListener('blur',()=>{if(state.prefs.blur)coverScreen(false)});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&state.prefs.blur)coverScreen(false)});
window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.shiftKey&&!e.altKey&&e.code==='Key'+state.prefs.shortcut){
    e.preventDefault();e.stopImmediatePropagation();coverScreen();return;
  }
  if(!state.covered)return;
  if(['Tab','Enter',' ','ArrowDown','ArrowUp','ArrowLeft','ArrowRight'].includes(e.key)&&
      !e.ctrlKey&&!e.metaKey&&!e.altKey&&e.target?.closest?.('.fx-guard'))return;
  e.preventDefault();e.stopImmediatePropagation();
},true);
for(const event of ['copy','cut','paste','dragstart','drop','contextmenu']){
  window.addEventListener(event,e=>{
    if(state.covered){e.preventDefault();e.stopImmediatePropagation()}
  },true);
}

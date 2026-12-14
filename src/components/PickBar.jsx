import {isAndroid} from '../lib/platform.mjs';
import {Eye,EyeOff,ListChecks} from 'lucide-react';
import {pickKey} from '../lib/pick.mjs';
import './pick.css';

export function PickVisibility({picks}){
 if(!picks.allPrivateKeys.size)return null;
 return <button type="button" className="pick-visibility" aria-pressed={picks.revealed}
  title="切换本窗口的历史、图库和挑片显示。开启遮挡会重新隐藏私密图。"
  onClick={()=>picks.setRevealed(!picks.revealed)}>
  {picks.revealed?<EyeOff size={14}/>:<Eye size={14}/>}{picks.revealed?'隐藏私密':'显示私密'}
 </button>;
}

export default function PickBar({picks,gallery=false,items=[],active}){
 if(!picks||isAndroid())return null;
 const session=picks.session;
 const selected=gallery&&session?new Set(session.order):null;
 const count=selected?items.filter(row=>selected.has(pickKey(row))&&!picks.privateKeys.has(pickKey(row))).length:0;
 const open=()=>picks.setOpened(true);
 const current=active&&items.find(row=>pickKey(row)===pickKey(active));
 return <div className="pick-bar" role="group" aria-label="本轮挑片">
  {!gallery&&<button type="button" aria-pressed={!picks.roundOnly} onClick={()=>picks.setRoundOnly(false)}>全部</button>}
  {session?<>
   {!gallery&&<button type="button" title={session.name} aria-pressed={picks.roundOnly} onClick={()=>picks.setRoundOnly(true)}>本轮 {session.images.length}</button>}
   <button type="button" className="pick-main" onClick={open} title={session.name}><ListChecks size={14}/>挑片 · {session.order.length}</button>
   {gallery&&<span>已选 {session.order.length} 张，当前筛选可见 {count} 张</span>}
   {gallery&&current&&!picks.privateKeys.has(pickKey(current))&&<button type="button" disabled={!picks.ready||picks.busy||picks.keys.has(pickKey(current))}
    onClick={()=>picks.add([current])}>{picks.keys.has(pickKey(current))?'已在本轮':'当前图加入本轮'}</button>}
  </>:<button type="button" className="pick-main" onClick={open}><ListChecks size={14}/>{picks.sessions.length?'新建 / 继续本轮':'新建本轮挑片'}</button>}
  {picks.ready&&<PickVisibility picks={picks}/>}
  {picks.error&&<button type="button" className="pick-error" onClick={picks.retry} title={picks.error}>刷新挑片</button>}
 </div>;
}

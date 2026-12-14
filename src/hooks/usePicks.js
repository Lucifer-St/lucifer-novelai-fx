import {isAndroid} from '../lib/platform.mjs';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {api} from '../lib/api.mjs';
import {pickHistory,pickKey,pickRows} from '../lib/pick.mjs';

const EMPTY={revision:0,activeId:'',sessions:[],session:null,privateKeys:[],history:[],missing:[]};
const CLEAR=new Set();

export function usePicks(){
 const [info,setInfo]=useState(EMPTY),[ready,setReady]=useState(false),[error,setError]=useState('');
 const [opened,setOpened]=useState(false),[roundOnly,setRoundOnly]=useState(false),[revealed,setRevealed]=useState(false);
 const [busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false),[canUndo,setCanUndo]=useState(false);
 const state=useRef(EMPTY),undoList=useRef([]),tail=useRef(Promise.resolve()),epoch=useRef(0);
 const details=useRef(false),updates=useRef(null);
 details.current=opened||roundOnly;

 const enqueue=useCallback(work=>{
  const promise=tail.current.catch(()=>{}).then(work);
  tail.current=promise;
  return promise;
 },[]);
 const clearUndo=useCallback(()=>{
  undoList.current=[];setCanUndo(false);
 },[]);
 const receive=useCallback((data,external)=>{
  const previous=state.current;
  if(external&&previous.revision!==(data.revision??0)){epoch.current++;clearUndo();}
  const switched=previous.activeId!==data.activeId;
  if(switched){clearUndo();setRevealed(false);setLoaded(false);}
  const next={...EMPTY,...data,history:data.history||(!switched?previous.history:[]),missing:data.missing||(!switched?previous.missing:[])};
  state.current=next;setInfo(next);setReady(true);
  if(Array.isArray(data.history))setLoaded(true);
  if(!next.activeId)setRoundOnly(false);
 },[clearUndo]);
 const load=useCallback(async()=>{
  if(isAndroid()){setReady(true);return true;}
  try{
   const data=await api('/api/picks'+(details.current?'?details=1':''),{signal:AbortSignal.timeout(30000)});
   receive(data,true);
   return true;
  }catch(e){
   setReady(false);setRevealed(false);setLoaded(false);
   setError(e.message||'挑片记录暂不可用。');
   return false;
  }
 },[receive]);
 const refresh=useCallback(()=>enqueue(load),[enqueue,load]);
 const retry=useCallback(()=>{setError('');return refresh();},[refresh]);
 useEffect(()=>{
  void refresh();
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('fx-pick-sessions-v1'):null;
  updates.current=channel;
  if(channel)channel.onmessage=()=>{void refresh();};
  const shield=event=>{if(event.detail)setRevealed(false);};
  window.addEventListener('fx-shield',shield);
  return ()=>{channel?.close();updates.current=null;window.removeEventListener('fx-shield',shield);};
 },[refresh]);
 useEffect(()=>{if(opened||roundOnly)void refresh();},[opened,roundOnly,refresh]);

 const change=useCallback((action,params={})=>{
  const sessionId=state.current.activeId,expectedEpoch=epoch.current;
  const pending=enqueue(async()=>{
   if(expectedEpoch!==epoch.current){
    setError('挑片清单已更新。未写入排队中的修改，请核对当前清单。');
    return false;
   }
   const before=state.current,isUndo=action==='undo';
   if(isUndo&&!undoList.current.length)return false;
   if(before.activeId!==sessionId){setError('当前会话已切换，请核对后再操作。');return false;}
   setBusy(true);
   try{
    const body={action:isUndo?'patch':action,revision:before.revision,sessionId,...(isUndo?undoList.current.at(-1):params)};
    const data=await api('/api/picks',{method:'POST',body,signal:AbortSignal.timeout(30000)});
    if(data.version!==1||!Number.isInteger(data.revision))throw Error('未收到挑片保存回执。');
    receive(data,false);
    if(isUndo)undoList.current.pop();
    else if(data.undo){
     undoList.current.push(data.undo);
     if(undoList.current.length>100)undoList.current.shift();
    }else clearUndo();
    setCanUndo(!!undoList.current.length);setError('');
    updates.current?.postMessage(data.revision);
    if(details.current&&data.activeId&&(before.activeId!==data.activeId||before.session?.images.length!==data.session?.images.length))await load();
    return true;
   }catch(error){
    epoch.current++;clearUndo();
    await load();
    setError(error.message||'挑片未保存，请重新核对。');
    return false;
   }finally{setBusy(false);}
  });
  return pending;
 },[clearUndo,enqueue,load,receive]);

 const add=useCallback(items=>change('add',{keys:items.map(pickKey)}),[change]);
 const allPrivateKeys=useMemo(()=>new Set(info.privateKeys),[info.privateKeys]);
 const privateKeys=revealed?CLEAR:allPrivateKeys;
 const keys=useMemo(()=>new Set(info.session?.images.map(row=>row.key)),[info.session]);
 const entries=useMemo(()=>new Map(info.history.map(entry=>[entry.id,entry])),[info.history]);
 const entryFor=useCallback(id=>entries.get(id),[entries]);
 const history=useMemo(()=>pickHistory(entries,keys,privateKeys),[entries,keys,privateKeys]);
 const rows=useMemo(()=>pickRows(info.session,entries,new Set(info.missing)),[info.session,entries,info.missing]);
 return useMemo(()=>({
  activeId:info.activeId,sessions:info.sessions,session:info.session,ready,busy,loaded,error,keys,rows,history,entryFor,
  privateKeys,allPrivateKeys,revealed,setRevealed,roundOnly,setRoundOnly,opened,setOpened,
  refresh,retry,change,add,canUndo,
 }),[info,ready,busy,loaded,error,keys,rows,history,entryFor,privateKeys,allPrivateKeys,revealed,roundOnly,opened,refresh,retry,change,add,canUndo]);
}

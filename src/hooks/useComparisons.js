import {isAndroid} from '../lib/platform.mjs';
import {changeGenerationMode,cleanComparisonMode} from '../lib/generation-mode.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import {comparisonDefaults,disarmedComparisonConfig,variantState,COMPARISON_FIELDS,planComparison,comparisonRequestState} from '../lib/comparison.mjs';
import {api} from '../lib/api.mjs';
import {recoverParameterState} from '../lib/parameter-policy.mjs';
import {buildRequest,validateRequest,stateFromPayload} from '../lib/request.mjs';
import {resizeSource} from '../lib/image.mjs';

const isActive=record=>['queued','running','stopping'].includes(record.status);
export function useComparisons(base,setBase,{onResult,onError,onAdopt,onShowBoard,pricingPolicy,calibrations,pickSessionId,cacheOnly}){
 const [config,setConfig]=useState(()=>{
  try{
   const saved=JSON.parse(localStorage.getItem('lucifer-comparisons-v1')||'{}');
   // The old autosave always wrote locked:true, even without a user choice.
   return cleanComparisonMode(comparisonDefaults({...saved,locked:false}),base.mode);
  }catch{return comparisonDefaults();}
 }),[variant,setVariant]=useState('A'),[record,setRecord]=useState(null),[records,setRecords]=useState([]),[busy,setBusy]=useState(false),[submitting,setSubmitting]=useState(false);
 const [confirmation,setConfirmation]=useState(null),[reading,setReading]=useState(false);
 const runningRef=useRef(false),readSequence=useRef(0);
 const enabledRef=useRef(config.enabled),activeRef=useRef(null),delivered=useRef(new Set()),callbacks=useRef({});
 callbacks.current={onResult,onError,onAdopt,onShowBoard};enabledRef.current=config.enabled;
 const effective=useMemo(()=>config.enabled?variantState(base,config,variant):base,[base,config,variant]);
 useEffect(()=>{try{localStorage.setItem('lucifer-comparisons-v1',JSON.stringify({...config,enabled:false}));}catch{}},[config]);
 useEffect(()=>{if(!busy||!activeRef.current)return;let alive=true;const refresh=async()=>{try{const r=await api(`/api/comparisons/${activeRef.current}`);if(!alive)return;setRecord(r);setRecords(items=>[r,...items.filter(x=>x.id!==r.id)].slice(0,20));for(const j of r.jobs)if(j.result&&!delivered.current.has(j.result.id)){delivered.current.add(j.result.id);callbacks.current.onResult?.(j.result);}if(!['queued','running','stopping'].includes(r.status)){setBusy(false);activeRef.current=null;}}catch(e){if(alive)callbacks.current.onError(e.message);}};refresh();const timer=setInterval(refresh,900);return()=>{alive=false;clearInterval(timer);};},[busy]);
 useEffect(()=>{if(isAndroid())return;const close=()=>{if(activeRef.current)navigator.sendBeacon(`/api/comparisons/${activeRef.current}/stop`,new Blob(['{}'],{type:'application/json'}));};window.addEventListener('pagehide',close);return()=>window.removeEventListener('pagehide',close);},[]);
 const setEffective=change=>{
  const next=typeof change==='function'?change(effective):change;
  const modeChanged=next.mode!==effective.mode;
  if(modeChanged)setConfig(c=>cleanComparisonMode(c,next.mode));
  if(!config.enabled||variant==='A'){setBase(next);return;}
  const shared=Object.fromEntries(Object.entries(next).filter(([k,v])=>!COMPARISON_FIELDS.includes(k)&&JSON.stringify(v)!==JSON.stringify(effective[k])));
  const nextBase=modeChanged?changeGenerationMode({...base,...shared},next.mode):{...base,...shared};
  if(Object.keys(shared).length)setBase(s=>modeChanged?changeGenerationMode({...s,...shared},next.mode):({...s,...shared}));
  const overrides={...config.overrides[variant]};for(const key of COMPARISON_FIELDS)if(JSON.stringify(next[key])!==JSON.stringify(effective[key])){if(JSON.stringify(next[key])===JSON.stringify(nextBase[key]))delete overrides[key];else overrides[key]=next[key];}
  setConfig(c=>({...c,overrides:{...c.overrides,[variant]:overrides}}));
 };
 async function stop(){enabledRef.current=false;if(activeRef.current){try{setRecord(await api(`/api/comparisons/${activeRef.current}/stop`,{method:'POST',body:{}}));}catch(e){onError(e.message);}}}
 function disarm(){
  enabledRef.current=false;
  setConfig(disarmedComparisonConfig);setVariant('A');
  if(busy)return stop();
 }
 async function enable(value){
  if(!value)return disarm();
  setConfig(c=>({...c,enabled:true}));
  try{
   const d=await api('/api/comparisons');
   if(!enabledRef.current||runningRef.current||activeRef.current)return;
   setRecords(d.entries||[]);
   if(d.active){activeRef.current=d.active.id;setBusy(true);}
  }catch(e){onError(e.message);}
 }
 async function run(){
  if(busy||activeRef.current||runningRef.current||!enabledRef.current)return;
  runningRef.current=true;
  readSequence.current++;setReading(false);
  try{
   const snapshot=structuredClone(recoverParameterState(base).state),settings=structuredClone(config);
   if(snapshot.mode!=='generate'&&snapshot.source){
    setSubmitting(true);
    const source=comparisonRequestState(snapshot,settings,'A',0);
    const p=validateRequest(source,buildRequest(source)).novelai.body.parameters;
    snapshot.source=(await resizeSource(snapshot.source,p.width,p.height)).dataURL;
    if(snapshot.mode==='infill'&&snapshot.mask)snapshot.mask=(await resizeSource(snapshot.mask,p.width,p.height)).dataURL;
    setSubmitting(false);
   }
   if(!enabledRef.current)return;
   const plan=planComparison(snapshot,settings,{pricingPolicy,calibrations});
   const {summary}=plan;
   const body={state:snapshot,config:settings,workbench:true,clientRequestId:crypto.randomUUID(),...(pickSessionId?{pickSessionId}:{}),...(cacheOnly?{cacheOnly:true}:{})};
   // The native Android service still accepts a client-built plan.
   if(isAndroid())body.plan=plan;
   if(summary.submissions>summary.combinations){
    const keep=await new Promise(resolve=>setConfirmation({...summary,locked:settings.locked,rounds:settings.rounds,resolve}));
    setConfirmation(null);
    if(!keep||!enabledRef.current)return;
    body.keepDuplicates=true;
   }
   setSubmitting(true);
   let r;
   try{r=await api('/api/comparisons',{method:'POST',body,signal:AbortSignal.timeout(20000)});}
   catch(error){
    if(error.status>=400&&error.status<500)throw error;
    // The acceptance reply may be lost after jobs have started. Never re-POST.
    r=await api('/api/comparisons/'+body.clientRequestId,{signal:AbortSignal.timeout(8000)}).catch(()=>null);
    if(r?.id!==body.clientRequestId||!Array.isArray(r.jobs))
     throw Error('对照任务回执未确认，请先核对对照记录和账单。未自动重发。');
   }
   activeRef.current=r.id;setRecord(r);setBusy(true);
   callbacks.current.onShowBoard?.({started:true});
   if(!enabledRef.current)await stop();
  }catch(e){onError(e.message);}finally{runningRef.current=false;setSubmitting(false);}
 }
 // Browsing never attaches the queue poller, delivers results or arms pagehide /stop.
 async function load(id){
  if(busy||runningRef.current||activeRef.current)return;
  const sequence=++readSequence.current;
  setReading(true);
  try{
   if(!id){
    const {entries=[]}=await api('/api/comparisons');
    if(sequence!==readSequence.current)return;
    const past=entries.filter(item=>!isActive(item));
    setRecords(past);
    id=(past.find(item=>['complete','completed'].includes(item.status))||past[0])?.id;
    if(!id)throw Error('暂无可回看的对照记录。');
   }
   const entry=await api(`/api/comparisons/${encodeURIComponent(id)}`);
   if(sequence!==readSequence.current||activeRef.current)return;
   if(isActive(entry))throw Error('请等这一组对照结束后再回看。');
   setRecord(entry);
   callbacks.current.onShowBoard?.({started:false});
  }catch(e){if(sequence===readSequence.current)onError(e.message);}
  finally{if(sequence===readSequence.current)setReading(false);}
 }
 async function adopt(job){
  try{
   const full=await api(`/api/comparisons/${record.id}?full=1`);
   const original=full.jobs.find(j=>j.round===job.round&&j.variant===job.variant);
   if(!original)throw Error('未找到这一轮的对照参数。');
   const next=stateFromPayload(original.payload);
   if(callbacks.current.onAdopt)callbacks.current.onAdopt(next,job.result);
   else{setBase(next);disarm();}
  }catch(e){onError(e.message);}
 }
 function createB(state){const overrides=Object.fromEntries(COMPARISON_FIELDS.filter(k=>JSON.stringify(state[k])!==JSON.stringify(base[k])).map(k=>[k,state[k]]));setConfig(c=>({...c,enabled:true,mode:'AB',rounds:1,locked:false,overrides:{...c.overrides,B:overrides}}));setVariant('B');}
 return {config,setConfig,variant,setVariant,effective,setEffective,enable,run,stop,load,reading,confirmation,adopt,createB,record,records,busy:busy||submitting,disarm};
}

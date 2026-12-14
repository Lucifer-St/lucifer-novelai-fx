import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Dices,FlaskConical,Maximize2,X} from 'lucide-react';
import {planStyleTest} from '../lib/style-test.mjs';

export function QuickTestSwitch({checked,onChange}){
  return <label className="sd-quick" title="开启后点 1girl 测试会立即生成 1 张，可能消耗额度。">
    <input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)}/>一键试画
  </label>;
}

function Progress({trial,result}){
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    const tick=()=>setSeconds(Math.max(0,Math.floor((Date.now()-result.started)/1000)));
    tick();const timer=setInterval(tick,1000);
    return()=>clearInterval(timer);
  },[result.started]);
  return <>
    <div className="sd-testing" role="status">
      <FlaskConical size={32}/>{result.stopping?'正在停止…':'正在试画…'} {seconds}s
      <small>{trial.reconnecting}</small>
    </div>
    <button disabled={result.stopping} onClick={trial.stop}>停止试画</button>
  </>;
}

// Submission is always a click handler. Rendering, checking the preference,
// restoring a collection, or recovering a job can never dispatch a test.
export function useStyleTest(text,trial,label){
  const {model,effort,anlas,blocked,records,submit,seed,quick}=trial;
  const [panel,setPanel]=useState(null),[enlarged,setEnlarged]=useState(false);
  const guard=useRef(false);
  const key=JSON.stringify([text,model,effort,seed]);
  const result=records.find(r=>r.model===model&&r.effort===effort&&r.text===text&&r.seed===seed);
  const current=panel?.key===key?panel:null;
  const visible=current?current.open:Boolean(result);
  const close=()=>{setEnlarged(false);setPanel({key,open:false});};
  async function start(plan){
    if(blocked||guard.current||result)return;
    guard.current=true;
    setPanel({key,open:true,waiting:true,plan});
    try{
      await submit(plan.payload,plan.meta);
      setPanel(old=>old?.key===key&&old.waiting?null:old);
    }
    catch(error){setPanel({key,open:true,error:error.message});}
    finally{guard.current=false;}
  }
  function click(){
    if(visible){close();return;}
    if(result){setPanel({key,open:true});return;}
    try{
      const plan=planStyleTest(text,model,effort,seed,anlas);
      if(quick&&!blocked)void start(plan);
      else setPanel({key,open:true,plan});
    }catch(error){setPanel({key,open:true,error:error.message});}
  }
  const button=<button className="sd-try" aria-label={label+' 1girl 测试'} aria-description={quick&&!result&&!blocked?'点击立即生成 1 张，可能消耗额度。':'查看试画参数或结果。'} aria-expanded={visible} onClick={click}
    title={quick?'一键生成 1 张，可能消耗额度':'查看测试参数与预计消耗'}>
    <FlaskConical size={14}/>{visible?'返回配方':result?.running?'测试中…':result?.url?'查看测试图':result?.error?'查看失败原因':quick&&!blocked?'立即生成 1 张':'预览试画'}
  </button>;
  if(!visible)return {button,panel:null};
  const plan=current?.plan;
  const body=plan?.payload.novelai.body,p=body?.parameters;
  const error=result?.error||current?.error;
  const content=<section className="sd-test" aria-label={label+' 试画区'}>
    {result?.url?<button className="sd-output" aria-label="放大试画结果" onClick={e=>setEnlarged(e.currentTarget.closest("dialog.sd-dialog"))}>
      <img src={result.url} alt="1girl 测试结果"/><Maximize2 size={17}/>
    </button>:result?.running?<Progress trial={trial} result={result}/>:error?
      <p role="alert">{error}</p>:current?.waiting?<p role="status">{trial.reconnecting||'正在提交…'}</p>:plan&&<>
        <strong>1girl 测试</strong>
        <small>{body.model} · {p.width} × {p.height} · {p.steps} 步</small>
        <p className="sd-test-input">{body.input}</p>
        <small>勾选上方「一键试画」后，下次点击直接生成。0 Anlas 也可能消耗账号额度。</small>
        {blocked&&<small>{blocked}</small>}
        <button className="sd-main" disabled={!!blocked} onClick={()=>start(plan)}>生成 1 张 · 预计 {plan.amount??'未知'} Anlas</button>
      </>}
    <div className="sd-line"><small>种子 {seed}</small>
      <button disabled={trial.running||current?.waiting&&!result} title="为整组更换共用种子" onClick={trial.reseed}><Dices size={14}/>换种子</button>
    </div>
    {enlarged&&result?.url&&createPortal(<div className="sd-enlarged" onClick={()=>setEnlarged(false)}>
      <img src={result.url} alt="试画大图"/>
      <button autoFocus aria-label="退出试画大图" onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setEnlarged(false);}}}><X/></button>
    </div>,enlarged)}
  </section>;
  return {button,panel:content};
}

export function FavoriteTest({text,trial}){
  const test=useStyleTest(text,trial,'收藏');
  return <div className="sd-liked-test">{test.button}{test.panel}</div>;
}

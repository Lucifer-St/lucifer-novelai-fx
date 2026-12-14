import {DanFavoriteButton} from './DanFavoriteButton';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronDown,ScanFace,Trash2} from 'lucide-react';
import {createPreciseReference,ensurePreciseReferenceVariants} from '../lib/image.mjs';
import {isV45,MAX_PRECISE_REFERENCES,supportsPreciseReference} from '../lib/model-policy.mjs';
import {changeReferenceMode} from '../lib/reference-drafts.mjs';
import {Select,Slider,Toggle} from './Fields';
import ImageInput from './ImageInput';
import './v5-precise.css';

const v5Types=[
  {value:'character',label:'角色'},
  {value:'style',label:'风格'},
  {value:'character&style',label:'角色与风格'},
  {value:'costume',label:'衣装'},
];
const v45Types=[
  {value:'character',label:'角色'},
  {value:'style',label:'风格'},
  {value:'character&style',label:'角色与风格'},
];

// Let native details remember manual toggles until a new image or slot arrives.
export function ReferenceDisclosure({count,children,...props}){
  const panel=useRef(null);
  const previous=useRef(count);
  useLayoutEffect(()=>{
    if(count>previous.current)panel.current.open=true;
    previous.current=count;
  },[count]);
  return <details {...props} ref={panel} open={count>0}>{children}</details>;
}

export default function V5PreciseReference({state,setState}){
  const refs=state.precise||[];
  const v45=isV45(state.model);
  const enabled=state.referenceMode==='precise';
  const allowed=supportsPreciseReference(state.model,state.mode);
  const count=refs.filter(ref=>ref.enabled!==false&&(v45?(ref.imageV45||ref.image):(ref.imageV5||ref.image))).length;
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const preparing=useRef(false);
  const backfilling=useRef(new Set());

  // Lazily prepare the alternate model copy (V5 crop / V4.5 letterbox) for legacy or imported refs.
  useEffect(()=>{
    const missing=refs.filter(ref=>(ref.originalImage||ref.image)&&(!ref.imageV5||!ref.imageV45)&&!backfilling.current.has(ref.id));
    if(!missing.length)return;
    let alive=true;
    for(const ref of missing)backfilling.current.add(ref.id);
    Promise.all(missing.map(ref=>ensurePreciseReferenceVariants(ref).catch(()=>ref))).then(updated=>{
      if(!alive)return;
      const byId=new Map(updated.map(item=>[item.id,item]));
      setState(old=>({...old,precise:(old.precise||[]).map(item=>{
        const next=byId.get(item.id);
        return next?{...item,imageV5:item.imageV5||next.imageV5,imageV45:item.imageV45||next.imageV45}:item;
      })}));
    });
    return()=>{alive=false;};
  },[refs,setState]);

  async function addImage(image,details){
    if(!image||preparing.current)return;
    preparing.current=true;
    setBusy(true);
    setError('');
    try{
      const ref=await createPreciseReference(image,{v5:!v45,name:details?.name});
      setState(old=>{
        if((old.precise||[]).length>=MAX_PRECISE_REFERENCES)return old;
        const next=old.referenceMode==='precise'?old:changeReferenceMode(old,'precise');
        return {...next,precise:[...(next.precise||[]),ref]};
      });
    }catch(cause){
      setError(cause.message||'无法准备这张参考图。');
    }finally{
      preparing.current=false;
      setBusy(false);
    }
  }
  const edit=(id,patch)=>setState(old=>({...old,precise:(old.precise||[]).map(ref=>ref.id===id?{...ref,...patch}:ref)}));
  const remove=id=>setState(old=>({...old,precise:(old.precise||[]).filter(ref=>ref.id!==id)}));
  let status=v45?'未添加 · 角色与风格':'未添加 · 角色、风格与衣装';
  if(!allowed)status=refs.length?`局部重绘暂停使用 · 保留 ${refs.length} 张`:'局部重绘暂停使用';
  else if(count&&enabled)status=`${count} 张启用 · 每张生成 +${count*5} Anlas`;
  else if(refs.length)status=`已暂停 · 保留 ${refs.length} 张`;

  return <ReferenceDisclosure className="v5-precise" count={refs.length}>
    <summary>
      <span className="v5-precise-icon"><ScanFace size={18} aria-hidden="true"/></span>
      <span><strong>精准参考</strong><small>{status}</small></span>
      <ChevronDown size={16} className="v5-precise-chevron" aria-hidden="true"/>
    </summary>
    <div className="v5-precise-body">
      {!allowed?<p className="hint">V5 局部重绘暂不支持精准参考。切回文生图、图生图或 V4.5 即可继续使用，已添加的图片已保留。</p>:<>
        {!!refs.length&&<Toggle label="用于本次生成" checked={enabled}
          onChange={checked=>setState(old=>changeReferenceMode(old,checked?'precise':'off'))}
          help={v45&&state.referenceMode==='vibe'?'开启精准参考将暂停 Vibe Transfer（图片保留）。':undefined}/>}
        {refs.map((ref,index)=>{
          const rawType=ref.type||(v45?'character':'character&style');
          const costumeOnV45=v45&&rawType==='costume';
          const effectiveType=costumeOnV45?'character':rawType;
          const label=`参考图 ${index+1}`;
          const rawStrength=Number(ref.strength??1);
          const v45Strength=Math.max(-1,Math.min(1,rawStrength));
          return <article className="v5-precise-card" key={ref.id}>
            <header>
              <img src={ref.originalImage||ref.image||ref.imageV5||ref.imageV45} alt="" />
              <div className="v5-precise-card-title"><strong>{label}</strong><small title={ref.name}>{ref.name||'已导入图片'}</small></div>
              <div className="v5-precise-card-actions">
                <DanFavoriteButton post={ref.danbooruPost} referenceName={ref.name}/>
                <label className="v5-precise-enable" title={`启用${label}`}>
                  <input type="checkbox" aria-label={`启用${label}`} checked={ref.enabled!==false} onChange={e=>edit(ref.id,{enabled:e.target.checked})}/>
                </label>
                <button type="button" aria-label={`移除${label}`} onClick={()=>remove(ref.id)}><Trash2 size={15}/></button>
              </div>
            </header>
            <Select label={`${label} 类型`} value={effectiveType} options={v45?v45Types:v5Types}
              onChange={type=>edit(ref.id,{type})}/>
            {costumeOnV45&&<small className="hint">V4.5 不支持单独「衣装」，提交时按「角色」发送；切回 V5 仍保留原设置。</small>}
            {v45?<>
              <Slider label={`${label} 强度 Strength`} value={v45Strength} min={-1} max={1} step={.05}
                onChange={strength=>edit(ref.id,{strength:Math.max(-1,Math.min(1,strength))})}/>
              {rawStrength>1&&<small className="hint">原 V5 强度 {rawStrength}，V4.5 自动按 1.0 提交。</small>}
              <Slider label={`${label} 保真度 Fidelity`} value={ref.fidelity??1} min={-1} max={1} step={.05}
                onChange={fidelity=>edit(ref.id,{fidelity:Math.max(-1,Math.min(1,fidelity))})}/>
            </>:<>
              <Slider label={`${label} 强度`} value={rawStrength} min={0} max={5} step={.05}
                onChange={strength=>edit(ref.id,{strength:Math.max(-5,Math.min(5,strength))})}/>
              {(rawType==='character'||rawType==='character&style')&&<Toggle label="尽量保留原服装" checked={ref.sameOutfit}
                onChange={sameOutfit=>edit(ref.id,{sameOutfit})}/>}
            </>}
          </article>;
        })}
        <p className="v5-precise-fee">每张启用的参考图，为每张生成图附加 5 Anlas；切换 V5 / V4.5 时保留参考图并自动匹配对应预处理格式。</p>
        {refs.length<MAX_PRECISE_REFERENCES&&!busy&&<ImageInput label="新增精准参考图" value="" onChange={addImage}
          help="图片先保存在本机，点生成时才会随请求发送。"/>}
        {busy&&<p role="status">正在准备参考图…</p>}
        {error&&<p role="alert" className="field-error">{error}</p>}
      </>}
    </div>
  </ReferenceDisclosure>;
}

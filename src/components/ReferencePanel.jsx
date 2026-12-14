import {useRef,useState} from 'react';
import {ChevronDown,Layers,Plus,Trash2} from 'lucide-react';
import ImageInput from './ImageInput';
import {ReferenceDisclosure} from './V5PreciseReference';
import {Slider,Toggle} from './Fields';
import {isV45} from '../lib/model-policy.mjs';
import {changeReferenceMode} from '../lib/reference-drafts.mjs';
import {api} from '../lib/api.mjs';
import './reference-panel.css';

export default function ReferencePanel({state:s,setState}){
 const [error,setError]=useState(''),[working,setWorking]=useState('');
 const sequence=useRef(new Map());
 if(!isV45(s.model))return null;
 const enabled=s.referenceMode==='vibe',refs=s.vibes||[];
 const update=(id,patch)=>setState(old=>({...old,vibes:(old.vibes||[]).map(ref=>ref.id===id?{...ref,...patch}:ref)}));
 async function imageChanged(ref,image){
  const token=crypto.randomUUID();sequence.current.set(ref.id,token);setError('');
  if(!image){update(ref.id,{name:'',image:'',originalImage:'',encoding:'',encodingRequestId:null});return;}
  if(sequence.current.get(ref.id)===token)update(ref.id,{name:'',image,originalImage:image,encoding:'',encodingRequestId:null});
 }
 async function encode(ref){
  const requestId=ref.encodingRequestId||crypto.randomUUID(),model=s.model,information=Number(ref.information??1);
  update(ref.id,{encodingRequestId:requestId});setWorking(ref.id);setError('');
  try{
   const result=await api('/api/reference/encode',{method:'POST',body:{model,image:ref.image,information,requestId}});
   if(result.status!=='completed')throw Error('编码结果尚不明确，可能已扣费；保留原任务 ID，请再次查询同一任务，不要重新上传重复编码。');
   setState(old=>({...old,vibes:(old.vibes||[]).map(item=>item.id===ref.id&&item.image===ref.image&&Number(item.information??1)===information?{...item,encoding:result.encoding,encodedModel:model,encodedInformation:information}:item)}));
  }catch(e){setError(e.message);}finally{setWorking('');}
 }
 const encodedCount=refs.filter(ref=>ref.encoding&&ref.encodedModel===s.model&&ref.encodedInformation===Number(ref.information??1)).length;
 const status=!refs.length?'未添加 · 仅 V4.5 支持':enabled?`${encodedCount}/${refs.length} 张已编码`:`已暂停 · ${refs.length} 张草稿`;
 return <ReferenceDisclosure className="v5-precise reference-panel" aria-label="V4.5 Vibe Transfer" count={refs.length}>
  <summary>
   <span className="v5-precise-icon"><Layers size={18} aria-hidden="true"/></span>
   <span><strong>Vibe Transfer · V4.5</strong><small>{status}</small></span>
   <ChevronDown size={16} className="v5-precise-chevron" aria-hidden="true"/>
  </summary>
  <div className="v5-precise-body">
   <Toggle label="用于本次生成" checked={enabled}
    onChange={checked=>{setError('');setState(old=>changeReferenceMode(old,checked?'vibe':'off'));}}
    help="与精准参考互斥；开启后精准参考图仍会保留。"/>
   <p className="hint">编码通常另计 2 Anlas；修改信息量或模型需要重新编码。超过 4 张参考图还有附加费；网关实际费用以其账单为准。</p>
   {refs.map((ref,i)=><div className="reference-card" key={ref.id}>
    <div className="section-label"><strong>Vibe {i+1}</strong><button type="button" aria-label={`删除参考图 ${i+1}`} onClick={()=>{sequence.current.set(ref.id,'removed');setState(old=>({...old,vibes:(old.vibes||[]).filter(item=>item.id!==ref.id)}));}}><Trash2 size={15}/></button></div>
    <ImageInput label={`Vibe 参考图 ${i+1}`} value={ref.originalImage||ref.image} onChange={image=>imageChanged(ref,image)} help="图片只在点击编码时发送；编码和生成是两个独立操作。"/>
    <Slider label={`参考图 ${i+1} 信息量`} value={ref.information??1} onChange={information=>update(ref.id,{information,encodingRequestId:null})}/>
    <Slider label={`参考图 ${i+1} 强度`} value={ref.strength??.6} onChange={strength=>update(ref.id,{strength})}/>
    {ref.encoding&&ref.encodedModel===s.model&&ref.encodedInformation===Number(ref.information??1)?<small>已编码 · 本次无需重新编码</small>:<button type="button" className="wide" disabled={!ref.image||!!working} onClick={()=>encode(ref)}>{working===ref.id?'处理中…':ref.encodingRequestId?'查询原编码任务':'编码此图 · 通常 2 Anlas'}</button>}
   </div>)}
   <button type="button" className="wide" disabled={refs.length>=16||!!working} onClick={()=>setState(old=>{const next=old.referenceMode==='vibe'?old:changeReferenceMode(old,'vibe');return {...next,vibes:[...(next.vibes||[]),{id:crypto.randomUUID(),image:'',strength:.6,information:1}]};})}><Plus size={14}/>添加 Vibe 参考图</button>
   {refs.length>0&&<Toggle label="归一化 Vibe 强度" checked={s.normalize} onChange={normalize=>setState(old=>({...old,normalize}))}/>}
   {error&&<p role="alert" className="field-error">{error}</p>}
  </div>
 </ReferenceDisclosure>;
}

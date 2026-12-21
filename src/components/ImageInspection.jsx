import {useEffect,useMemo,useRef} from 'react';
import {ArrowUpRight,ChevronDown,Columns2,FileImage,FileJson,ImagePlus,ScanEye,Trash2,X,SlidersHorizontal,TextQuote,FileText} from 'lucide-react';
import {comparisonRows,promptDiff} from '../lib/inspect-comparison.mjs';
import './image-inspection.css';

export const letter=index=>String.fromCharCode(65+index);

export function InspectorBar({inspector}){
 const {items,mode,close,modeChange}=inspector;
 const picker=useRef(null);
 return <>
  <div className="inspect-modes">
   <button type="button" aria-pressed={mode==='single'} onClick={()=>modeChange('single')}><ScanEye size={16}/>参数</button>
   <button type="button" disabled={items.length<2} aria-pressed={mode==='compare'} onClick={()=>modeChange('compare')}><Columns2 size={16}/>对比</button>
   <button type="button" aria-pressed={mode==='raw'} onClick={()=>modeChange('raw')}><FileJson size={16}/>原始数据</button>
  </div>
  <div className="inspect-commands">
   <button type="button" title="添加图片，也可以直接拖入或粘贴" onClick={()=>picker.current.click()} disabled={items.length>=8}><ImagePlus size={16}/>添加图片</button>
   <input type="file" multiple hidden ref={picker} accept="image/png,image/jpeg,image/webp" aria-label="继续添加图片"
    onChange={event=>{inspector.files(event.target.files);event.target.value='';}}/>
   <button type="button" className="inspect-clear" title="清空本页暂存" aria-label="清空" onClick={()=>close(true)}><Trash2 size={16}/></button>
  </div>
 </>;
}

export function InspectorStrip({inspector,baseId}){
 const {items,active,mode,select,remove}=inspector;
 const strip=useRef(null),large=mode==='compare';
 useEffect(()=>{
  const box=strip.current,slot=box?.querySelector('[data-active=true]');
  if(slot)box.scrollLeft=slot.offsetLeft-(box.clientWidth-slot.offsetWidth)/2;
 },[active,large]);
 return <div ref={strip} className={'inspect-strip'+(large?' is-gallery':'')} role="group" aria-label="暂存图片">
  {items.map((item,i)=>{
   const url=item.preview||item.dataURL;
   const status=item.loading?'读取中…':item.error?'读取失败':!item.metadata?.payload?'无生成参数':item.metadata?.available?.seed?'Seed '+item.metadata.seed:'有生成参数';
   return <div key={item.id} className="inspect-slot" data-active={item.id===active} data-base={item.id===baseId}>
    <button type="button" onClick={()=>select(item.id,mode==='raw'?'raw':'single')}
      aria-label={'查看图片 '+letter(i)+' '+item.name} title={item.name+' · '+status}>
     <span className="inspect-art">
      {url?<>{large&&<img className="inspect-wash" src={url} alt="" draggable={false}/>}
       <img className="inspect-art-image" src={large?item.dataURL:url} alt="" draggable={false}/></>:<FileImage size={25}/>}
     </span>
     <span className="inspect-letter">{letter(i)}{large&&baseId===item.id&&<small>基准</small>}</span>
     <span className="inspect-caption"><b>{item.name}</b><small>{status}</small>{large&&<ArrowUpRight size={15}/>}</span>
    </button>
    <button type="button" aria-label={'移除图片 '+letter(i)} onClick={()=>remove(item.id)}><X size={14}/></button>
   </div>;
  })}
 </div>;
}

function DiffValue({value,base,kind,mode}){
 if(value==null)return <span className="inspect-missing">未记录</span>;
 if(kind==='value'||base==null||value===base)return value||'（空）';
 const parts=promptDiff(base,value,mode);
 if(mode==='tags'){
  const changes=type=>parts.filter(part=>part.type===type).flatMap(part=>part.text.split(/[,，\n]/)).map(tag=>tag.trim()).filter(Boolean);
  const add=changes('add'),remove=changes('remove');
  if(add.length+remove.length>0&&add.length+remove.length<=150)return <div className="inspect-changes">
   {add.map((tag,i)=><ins key={'add'+i}>{tag}</ins>)}
   {remove.map((tag,i)=><del key={'del'+i}>{tag}</del>)}
  </div>;
 }
 return parts.map(({type,text},i)=>type==='add'?<ins key={i}>{text}</ins>:type==='remove'?<del key={i}>{text}</del>:text);
}

export function ImageComparison({inspector,options,setOptions}){
 const {items,select}=inspector;
 const {baseId,all,mode}=options;
 const baseIndex=Math.max(0,items.findIndex(item=>item.id===baseId));
 const base=items[baseIndex];
 const rows=useMemo(()=>comparisonRows(items,{all}),[items,all]);
 const textRows=rows.filter(row=>row.kind!=='value');
 const settings=rows.filter(row=>row.kind==='value');
 const groups=Array.from(new Set(settings.map(row=>row.group)));
 const change=patch=>setOptions(prev=>({...prev,...patch}));
 return <section className="inspect-comparison" aria-label="图片参数对比">
  <InspectorStrip inspector={inspector} baseId={base.id}/>
  <div className="inspect-filters">
   <label>基准图 <select aria-label="基准图" value={base.id} onChange={e=>change({baseId:e.target.value})}>
    {items.map((item,i)=><option key={item.id} value={item.id}>{letter(i)} · {item.name}</option>)}
   </select></label>
   <label><input type="checkbox" checked={!all} onChange={e=>change({all:!e.target.checked})}/>只看差异</label>
   <small>点击图片可查看并导入参数</small>
  </div>
  <div className="inspect-table">
   <section className="inspect-copy">
    <header><h3><TextQuote size={17}/>提示词</h3>
     <div className="inspect-modes">
      <button type="button" aria-pressed={mode==='tags'} onClick={()=>change({mode:'tags'})}>按标签</button>
      <button type="button" aria-pressed={mode==='text'} onClick={()=>change({mode:'text'})}>按文字</button>
     </div>
    </header>
    {!textRows.length&&<p className="inspect-muted">没有发现提示词差异</p>}
    {textRows.map(({kind,values,label})=><table key={label} aria-label={label}>
     {textRows.length>1&&<caption>{label}</caption>}
     <tbody>{[baseIndex,...items.map((_,i)=>i).filter(i=>i!==baseIndex)].map(i=>
      <tr key={items[i].id} data-base={i===baseIndex}>
       <th scope="row"><span className="inspect-key">{letter(i)}</span></th>
       <td>{items[i].loading?'读取中…':<DiffValue base={values[baseIndex]} value={values[i]} kind={kind} mode={mode}/>}</td>
      </tr>)}</tbody>
    </table>)}
   </section>
   <section className="inspect-numbers">
    {!groups.length&&<p className="inspect-muted">没有发现设置差异</p>}
    {groups.map(group=>{
     const files=group==='文件信息';
     const Block=files?'details':'section';
     return <Block key={group} className={files?'inspect-files':undefined}>
     {files?<summary><FileText size={16}/>{group}<ChevronDown size={16}/></summary>
       :<header><h3><SlidersHorizontal size={16}/>{group}</h3></header>}
     <div className="inspect-matrix" tabIndex={0}>
      <table style={{'--count':items.length}}>
       <thead><tr><th scope="col">项目</th>{items.map((item,i)=>
        <th scope="col" key={item.id} data-base={i===baseIndex}>
         <button type="button" className="inspect-key" aria-label={group==='文件信息'?'从文件查看 '+letter(i):group==='生成设置'?'查看 '+letter(i)+' 的参数':group+' '+letter(i)} title={item.name} onClick={()=>select(item.id)}>{letter(i)}</button>
        </th>)}</tr></thead>
       <tbody>{settings.filter(row=>row.group===group).map(({label,values,changed})=>
        <tr key={label}><th scope="row">{label}</th>
         {items.map((item,i)=><td key={item.id} data-different={changed&&values[i]!==values[baseIndex]}>
          {item.loading?'…':values[i]??<span className="inspect-missing">未记录</span>}
         </td>)}</tr>)}</tbody>
      </table>
     </div>
    </Block>;})}
   </section>
  </div>
 </section>;
}

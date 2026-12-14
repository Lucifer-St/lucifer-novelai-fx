import {copyText} from '../lib/platform.mjs';
import {useState} from 'react';
import {changeContext,formatField} from '../lib/compare-images.mjs';

function Change({row}){
 const [notice,setNotice]=useState(''),[expanded,setExpanded]=useState(false);
 async function copy(words){
  try{await copyText(words.join(', '));setNotice('已复制');}
  catch{setNotice('复制失败，请展开全文手动复制。');}
 }
 const text=!!row.added;
 return <article className="compare-change">
  <div className="compare-change-head">
   <strong>{row.title}</strong><small>{row.kind}</small>
   {row.warning&&<b role="alert">{row.warning}</b>}
   {!text&&<span>{formatField(row.before)} → {formatField(row.after)}</span>}
  </div>
  {text&&<div className="compare-snippets">
   {changeContext(row.before,row.after).map(({prefix,change,suffix},i)=><span key={i}><small>{i?'当前':'基准'}</small> {prefix}<mark>{change}</mark>{suffix}</span>)}
  </div>}
  {text&&[row.removed,row.added].map((words,i)=>words.length>0&&<div className="compare-words" key={i}>
   <button type="button" onClick={()=>copy(words)}>复制{i?'新增词':'删减词'}</button>
   <span>{words.join(', ')}</span>
  </div>)}
  {notice&&<span role="status">{notice}</span>}
  <details onToggle={event=>setExpanded(event.currentTarget.open)}>
   <summary>展开全文 · 查看原始字段{row.fields.length>1?' × '+row.fields.length:''}</summary>
   {expanded&&row.fields.map(field=><div className="compare-original" key={field.key}>
    <code>{field.key}</code><div>基准　{formatField(field.before)}</div><div>当前　{formatField(field.after)}</div>
   </div>)}
  </details>
 </article>;
}

export default function ComparisonChanges({rows}){
 return <div className="compare-changes">
  {rows.map(row=><Change key={row.key} row={row}/>)}
  <p>{rows.length?'其余已记录的参数与提示词相同。':'已记录的参数与提示词相同。'}</p>
 </div>;
}

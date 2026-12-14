import {useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import {cardOriginal,cardVersion,changedRange,libraryFragment} from '../lib/prompt-cards.mjs';

// Highlight individual comma-separated changes, including repeated tags. Bound the
// LCS table for very long cards, where we only mark the changed middle span.
function MarkChanges({text,against}){
 if(typeof text!=='string')return '未记录';
 if(!against||text===against)return text;
 const a=text.split(/(?<=[,\n])/),b=against.split(/(?<=[,\n])/);
 if(a.length*b.length>65536||Math.max(a.length,b.length)>1024){
  const {start,end}=changedRange(text,against);
  return <>{text.slice(0,start)}<mark>{text.slice(start,end)}</mark>{text.slice(end)}</>;
 }
 const matches=Array.from({length:a.length+1},()=>new Uint32Array(b.length+1));
 for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
  matches[i][j]=a[i]===b[j]?1+matches[i+1][j+1]:Math.max(matches[i+1][j],matches[i][j+1]);
 }
 let j=0;
 return a.map((part,i)=>{
  while(j<b.length&&part!==b[j]&&matches[i][j+1]>matches[i+1][j])j++;
  if(part===b[j]){j++;return part;}
  return <mark key={i}>{part}</mark>;
 });
}
function Fragment({label,text,against}){
 return <div className="card-fragment"><b>{label}</b><pre><MarkChanges text={text} against={against}/></pre></div>;
}
function localDraft(card){
 // An edit in this panel changes the words, without discarding auto-inserted separators.
 const leading=card.leading&&card.text.startsWith(card.leading)?card.leading:'';
 const trailing=card.trailing&&card.text.endsWith(card.trailing)?card.trailing:'';
 return {before:card.text,leading,trailing,text:card.text.slice(leading.length,card.text.length-trailing.length)};
}

export default function PromptCardReview({card,entry,paused,loading,error,onChange,onClose,onEdit,onRemove}){
 const panel=useRef(null);
 const [draft,setDraft]=useState(null);
 const version=cardVersion(card,entry),original=cardOriginal(card);
 const library=libraryFragment(card,entry);
 const compare=library&&version!=='current';
 const canUpdate=!card.detached&&compare&&version!=='older'&&!loading&&!error;
 const versionLabel=version==='local'?'本地片段':version==='unknown'?'来源版本未知':`第 ${card.revision} 版`;
 const replacement=draft&&draft.leading+draft.text+draft.trailing;
 useEffect(()=>{
  panel.current?.focus({preventScroll:true});
  panel.current?.scrollIntoView({block:'nearest'});
 },[]);
 function keyDown(e){
  if(e.nativeEvent.isComposing||e.keyCode===229)return;
  if((e.ctrlKey||e.metaKey)&&['Enter','s'].includes(e.key)){e.preventDefault();e.stopPropagation();}
  if(e.key!=='Escape')return;
  e.stopPropagation();e.preventDefault();
  if(draft)setDraft(null);else onClose();
 }
 return <section className="prompt-card-review" role="region" aria-label={`卡片详情 ${card.title}`} ref={panel} tabIndex={-1} onKeyDown={keyDown}>
  <header><strong>{card.title} · {versionLabel}</strong><button type="button" aria-label="关闭卡片详情" onClick={onClose}><X size={14}/></button></header>
  {paused&&<p>角色已停用，本次不提交该角色的提示词。</p>}
  {card.detached?<p>已脱离，无法确认这张卡对应的文字。解除关联会保留全部提示词。</p>:
   <p>本次范围为第 {card.start+1}–{card.end} 个字符，修改后可在提示词框按 Ctrl / ⌘ + Z 撤销。</p>}
  {error&&<p role="alert">无法核对库卡，已保留本次文字。{error}</p>}
  {card.presetId&&!loading&&!error&&!entry&&<p>库中未找到这张卡，保留本地记录。</p>}
  {version==='older'&&<p>库卡版本早于这份草稿，已保留当前版本。</p>}
  {version==='conflict'&&<p>同一版本的文字与本地快照不符，请核对后再更新。</p>}
  {draft?<>
   <label>只改本次，库卡不变<textarea aria-label="本次卡片文字" autoFocus rows={4} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
   {draft.before!==card.text&&<p role="alert">提示词已改变，请取消后重新编辑。</p>}
   <footer>
    <button type="button" onClick={()=>setDraft(null)}>取消</button>
    <button type="button" className="primary" disabled={!draft.text.trim()||replacement===card.text||card.detached||draft.before!==card.text} onClick={()=>onChange({type:'edit',text:replacement})}>应用到本次</button>
   </footer>
  </>:<>
   {card.edited&&!original&&<p>旧草稿没有保存挂卡原文，无法还原。</p>}
   {card.edited&&original&&<Fragment label="挂卡原文" text={original} against={card.text}/>}
   <Fragment label={card.detached?'脱离前的片段':'本次文字'} text={card.text} against={compare?library.text:original}/>
   {compare&&<Fragment label={entry.revision?`卡库第 ${entry.revision} 版`:'当前库卡'} text={library.text} against={card.text}/>}
   {compare&&library.text===card.text&&<p>库卡文字与本次相同。</p>}
   <footer>
    {!card.detached&&<button type="button" onClick={()=>setDraft(localDraft(card))}>只改本次</button>}
    {card.edited&&!card.detached&&original&&<button type="button" onClick={()=>onChange({type:'restore'})}>恢复原卡</button>}
    {!card.detached&&(card.edited||compare)&&<button type="button" onClick={onClose}>{card.edited?'保留改写':'保留旧词'}</button>}
    {canUpdate&&<button type="button" className="primary" onClick={()=>onChange({type:'update',entry})}>更新本次</button>}
    <button type="button" onClick={()=>onChange({type:'unlink'})}>解除关联</button>
    {card.edited&&!card.detached&&<button type="button" className="card-remove-edit" onClick={onRemove}>移除卡片和改写文字</button>}
   </footer>
   {entry&&<div className="card-library-action"><span>编辑库卡会影响今后挂卡</span><button type="button" onClick={()=>onEdit(card)}>编辑库卡</button></div>}
  </>}
 </section>;
}

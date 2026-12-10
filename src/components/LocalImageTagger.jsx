import {useEffect,useMemo,useRef,useState} from 'react';
import {Bookmark,Copy,Image as ImageIcon,Upload} from 'lucide-react';
import {DANBOORU_GROUPS,danbooruTagKey,selectedDanbooruTags} from '../lib/danbooru.mjs';
import {filterCandidatesByThreshold} from '../lib/tagger-core.mjs';
import {copyText} from '../lib/platform.mjs';
import TaggerControls from './TaggerControls';

export default function LocalImageTagger({onCollect}){
 const [file,setFile]=useState(null);
 const [previewUrl,setPreviewUrl]=useState('');
 const [result,setResult]=useState(null);
 const [generalThreshold,setGeneralThreshold]=useState(0.35);
 const [characterThreshold,setCharacterThreshold]=useState(0.85);
 const [selection,setSelection]=useState(new Set());
 const [novelai,setNovelai]=useState(true);
 const [notice,setNotice]=useState('');
 const inputRef=useRef(null);
 const seen=useRef({result:null,keys:new Set()});

 useEffect(()=>{
  if(!file){setPreviewUrl('');return;}
  const url=URL.createObjectURL(file);
  setPreviewUrl(url);
  return()=>URL.revokeObjectURL(url);
 },[file]);

 useEffect(()=>{
  const onPaste=event=>{
   const items=event.clipboardData?.items||[];
   for(const item of items){
    if(item.type?.startsWith('image/')){
     const blob=item.getAsFile();
     if(blob){setFile(blob);setResult(null);setSelection(new Set());setNotice('');break;}
    }
   }
  };
  window.addEventListener('paste',onPaste);
  return()=>window.removeEventListener('paste',onPaste);
 },[]);

 const filtered=useMemo(()=>filterCandidatesByThreshold(result?.candidates||[],{generalThreshold,characterThreshold}),[result,generalThreshold,characterThreshold]);
 const syntheticPost=useMemo(()=>({id:'local',tags:filtered.tags}),[filtered]);

 useEffect(()=>{
  if(!result){seen.current={result:null,keys:new Set()};return;}
  const reset=seen.current.result!==result;
  if(reset)seen.current={result,keys:new Set()};
  const unseen=[];
  for(const [group] of DANBOORU_GROUPS){
   for(const tag of filtered.tags[group]||[]){
    const key=danbooruTagKey(group,tag);
    if(seen.current.keys.has(key))continue;
    seen.current.keys.add(key);
    if(group!=='meta')unseen.push(key);
   }
  }
  if(reset||unseen.length)setSelection(previous=>new Set([...(reset?[]:previous),...unseen]));
 },[result,filtered]);

 const text=result?selectedDanbooruTags(syntheticPost,selection,novelai):'';

 function handlePick(picked){
  if(!picked)return;
  setFile(picked);
  setResult(null);
  setSelection(new Set());
  setNotice('');
 }

 function toggleTag(group,tag){
  const key=danbooruTagKey(group,tag);
  setSelection(prev=>{const next=new Set(prev);next.has(key)?next.delete(key):next.add(key);return next;});
  setNotice('');
 }

 function toggleGroup(group,on){
  setSelection(prev=>{
   const next=new Set(prev);
   for(const tag of filtered.tags[group]||[]){
    const key=danbooruTagKey(group,tag);
    on?next.add(key):next.delete(key);
   }
   return next;
  });
  setNotice('');
 }

 async function copyOutput(){
  if(!text)return;
  try{await copyText(text);setNotice('已复制到剪贴板。');}
  catch{setNotice('剪贴板不可用，请手动复制下方文本框内容。');}
 }

 return <div className="local-tagger-layout" data-local-image-drop="tagger"
  onDragOver={event=>{
   if(event.dataTransfer.types.includes('Files')){
    event.preventDefault();
    event.dataTransfer.dropEffect='copy';
   }
  }}
  onDrop={event=>{
   if(!event.dataTransfer.files.length)return;
   event.preventDefault();
   const image=Array.from(event.dataTransfer.files).find(file=>file.type.startsWith('image/'));
   if(image)handlePick(image);
  }}>
  <section className="local-tagger-dropzone">
   <input ref={inputRef} type="file" accept="image/*" hidden onChange={e=>{handlePick(e.target.files?.[0]);e.target.value='';}}/>
   {previewUrl?(
    <div className="local-tagger-preview">
     <img src={previewUrl} alt="待反推本地图片"/>
     <button type="button" onClick={()=>inputRef.current?.click()}><Upload size={14}/>更换图片</button>
    </div>
   ):(
    <button type="button" className="local-tagger-empty" onClick={()=>inputRef.current?.click()}>
     <ImageIcon size={32}/>
     <strong>点击选择图片、拖拽到此处，或直接 Ctrl+V 粘贴图片</strong>
     <small>全程在浏览器本地反推，图片不会上传到任何服务器</small>
    </button>
   )}
  </section>
  <aside className="local-tagger-panel">
   <TaggerControls
    defaultOpen
    showSourceModes={false}
    imageSource={file}
    result={result}
    generalThreshold={generalThreshold}
    characterThreshold={characterThreshold}
    onGeneralThresholdChange={setGeneralThreshold}
    onCharacterThresholdChange={setCharacterThreshold}
    onResult={(out,model)=>{
     setResult(out);
     if(model){setGeneralThreshold(model.defaultGeneralThreshold);setCharacterThreshold(model.defaultCharacterThreshold);}
     setNotice('');
    }}
   />
   {result&&<>
    <div className="danbooru-tag-toolbar">
     <strong>反推标签结果</strong>
     <button type="button" onClick={()=>setSelection(new Set(DANBOORU_GROUPS.flatMap(([g])=>(filtered.tags[g]||[]).map(t=>danbooruTagKey(g,t)))))}>全选</button>
     <button type="button" onClick={()=>setSelection(new Set())}>清空</button>
    </div>
    <div className="danbooru-tag-groups">
     {DANBOORU_GROUPS.map(([group,label])=>{
      const tags=filtered.tags[group]||[];
      if(!tags.length)return null;
      const count=tags.filter(t=>selection.has(danbooruTagKey(group,t))).length;
      return <section key={group} className={'danbooru-tag-group group-'+group}>
       <div><strong>{label} <small>{count}/{tags.length}</small></strong><button type="button" onClick={()=>toggleGroup(group,count!==tags.length)}>{count===tags.length?'取消整组':'选择整组'}</button></div>
       <div className="danbooru-tag-chips">
        {tags.map(tag=>{
         const score=filtered.scores[tag];
         const pct=score!==undefined?`${Math.round(score*100)}%`:'';
         return <button key={tag} type="button" aria-pressed={selection.has(danbooruTagKey(group,tag))} title={pct?`${tag} · 置信度 ${pct}`:tag} onClick={()=>toggleTag(group,tag)}>{tag.replace(/_/g,' ')}{pct&&<span className="tagger-score-pill" aria-hidden="true">{pct}</span>}</button>;
        })}
       </div>
      </section>;
     })}
    </div>
    <label className="danbooru-format"><input type="checkbox" checked={novelai} onChange={e=>setNovelai(e.target.checked)}/>NovelAI 格式：下划线转空格，画师加 artist:</label>
    <textarea aria-label="本地反推待复制标签" readOnly value={text} rows={3}/>
    <div className="danbooru-copy-actions">
     <button type="button" className="primary" disabled={!text} onClick={copyOutput}><Copy size={14}/>复制所选标签</button>
     {onCollect&&<button type="button" disabled={!text} onClick={()=>onCollect({kind:'favorite',title:`本地反推 (${result.modelName})`,category:'其他',text,notes:`由 ${result.modelName} 本地反推生成。`,sourceUrl:'',cover:'',payload:null})}><Bookmark size={14}/>存为卡片</button>}
    </div>
    {notice&&<p className="danbooru-copy-notice" role="status">{notice}</p>}
   </>}
  </aside>
 </div>;
}

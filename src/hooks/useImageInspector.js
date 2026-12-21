import {useRef,useState} from 'react';
import {readImageFile,resultBlob,makeThumbnail} from '../lib/image.mjs';
import {readImageMetadata} from '../lib/metadata.mjs';
import {readResultImageMetadata} from '../lib/result-recipe.mjs';

const maxItems=8, maxBytes=96*1024*1024;

async function readCandidate({file,entry,index}){
 try{
  if(entry){
   const image=entry.images[index];
   if(!/^\/api\/results\/[\w.-]+\.(?:png|jpe?g|webp|gif)$/i.test(image.url)&&!image.url.startsWith('data:image/'))
    throw Error('历史原图地址无效。');
   const blob=await resultBlob(image.url);
   file=new File([blob],image.name||'generated.png',{type:blob.type||'image/png'});
  }
  const picture=await readImageFile(file);
  const preview=await makeThumbnail(picture.dataURL,320).catch(()=>null);
  try{
   const metadata=entry?await readResultImageMetadata(file,entry,index):await readImageMetadata(file);
   // Embedded values may be structured even when the field should be scalar.
   // Keep a malformed recipe out of the renderer and the editor, not the other images.
   const p=metadata.parameters||{};
   const fields=[metadata.sourceModel,p.width,p.height,p.steps,p.scale,p.sampler,p.noise_schedule,p.seed];
   if(fields.some(value=>value!==null&&typeof value==='object'))
    throw Error('这张图的模型或生成设置格式异常，已跳过参数导入。');
   return {file,...picture,preview,metadata};
  }catch(error){return {file,...picture,preview,error:error.message};}
 }catch(error){return {error:error.message};}
}

// Keep the group in this workbench tab only. Decode one image at a time and
// discard results belonging to items removed or cleared during an async read.
export default function useImageInspector(){
 const [state,setState]=useState({items:[],active:null,open:false,mode:'single',warning:''});
 const current=useRef(state),serial=useRef(Promise.resolve()),revision=useRef(0);
 function update(change){
  const next={...current.current,...change};
  current.current=next;
  setState(next);
 }
 function add(sources){
  if(!sources.length)return;
  const old=current.current.items;
  const added=sources.slice(0,maxItems-old.length).map(source=>({
   id:crypto.randomUUID(),name:source.file?.name||source.entry?.images[source.index]?.name||'图片',
   temporary:!!source.entry||source.temporary,loading:true
  }));
  const warning=added.length<sources.length?'最多暂存 8 张，超出的图片未添加。请先移除部分图片。':'';
  revision.current++;
  update({items:[...old,...added],open:true,warning,active:added[0]?.id??current.current.active,
   mode:added.length>1?'compare':'single'});
  added.forEach(({id},i)=>{
   const input=sources[i];
   serial.current=serial.current.then(async()=>{
    if(!current.current.items.some(item=>item.id===id))return;
    let result=await readCandidate(input);
    const items=current.current.items;
    if(!items.some(item=>item.id===id))return;
    if(items.reduce((total,item)=>total+(item.size||0),0)+(result.size||0)>maxBytes)
     result={error:'本组原图总大小超过 96 MiB。请移除部分图片再添加。'};
    update({items:items.map(item=>item.id===id?{...item,...result,loading:false}:item)});
   });
  });
 }
 function files(list){add(Array.from(list,file=>({file})));}
 function inspectInput(file,{temporary=false}={}){add([{file,temporary}]);}
 function inspectImage(file,entry,index){if(file||entry)add([{file,entry,index}]);}
 function select(id,mode='single'){
  revision.current++;
  update({active:id,mode,open:true});
 }
 function remove(id){
  const old=current.current;
  const items=old.items.filter(item=>item.id!==id);
  revision.current++;
  update({items,open:!!items.length,active:old.active===id?items[0]?.id:old.active,
   mode:items.length<2?'single':old.mode,warning:''});
 }
 function close(clear=false){
  revision.current++;
  // History items follow the workbench's visibility rules and may become
  // private while the inspector is closed. Do not cache them across closes.
  const items=clear===true?[]:current.current.items.filter(item=>!item.temporary);
  const active=items.find(item=>item.id===current.current.active)||items[0];
  update({items,active:active?.id,open:false,warning:'',mode:items.length<2?'single':current.current.mode});
 }
 return {...state,revision,files,inspectInput,inspectImage,select,remove,close,
  candidate:state.open?state.items.find(item=>item.id===state.active):null,
  reopen:()=>update({open:true}),modeChange:mode=>update({mode})};
}

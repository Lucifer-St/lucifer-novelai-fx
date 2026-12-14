import {useEffect,useMemo,useState} from 'react';
import {imageSeed} from '../../shared/image-seed.mjs';
import {readResultRecipe,resultRequestUrl} from '../lib/result-recipe.mjs';
import {buildRequest} from '../lib/request.mjs';

function signature(state){
  try{
    const request=buildRequest({...state,n:1,seed:0});
    return JSON.stringify(request.novelai.body);
  }catch{return null;}
}
export default function ResultContext({entry,index,image,editor,variant,running,arrivals,onLatest}){
  const url=resultRequestUrl(entry,index);
  const [source,setSource]=useState(null);
  useEffect(()=>{
    if(!url)return;
    let current=true;
    const timer=setTimeout(()=>readResultRecipe(entry,index).then(recipe=>{
      if(current)setSource({value:signature(recipe),seed:recipe.seed});
    }).catch(()=>{if(current)setSource({value:null})}),120);
    return ()=>{current=false;clearTimeout(timer)};
  },[url,index,entry.id]);
  const different=useMemo(()=>!!source?.value&&(source.value!==signature(editor)||
    (editor.seed>=0&&source.seed>=0&&Number(editor.seed)!==source.seed)),[source,editor]);
  const seed=imageSeed(image,index,source?.seed);
  const label=seed==null||seed<0?'Seed 未知':'Seed '+seed;
  const info=entry.comparison;
  return <div className="fx-result-context" aria-label="当前查看" title={'结果 '+entry.id+' · 第 '+(index+1)+' 张'}>
    <span>查看 {info?.variant?info.variant+' · ':''}{entry.images.length>1?'第 '+(index+1)+' 张 · ':''}{label}
      {different?' · 与编辑区'+(variant?' '+variant:'')+' 不同，生成使用编辑区':!url||source&&!source.value?' · 配方无法核对':''}
      {running?' · 后台生成中':''}</span>
    {arrivals&&<button onClick={onLatest}>新到 {arrivals.count} 张 · 查看最新</button>}
  </div>;
}

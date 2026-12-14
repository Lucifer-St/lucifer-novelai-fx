import {copyText} from '../lib/platform.mjs';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Copy,FileText,GitCompareArrows,Hash,X} from 'lucide-react';
import {readResultRecipe,resultRequestUrl} from '../lib/result-recipe.mjs';
import {modelSpec} from '../lib/model-policy.mjs';
import './result-recipe.css';

export default function ResultRecipePopover({selected,index,onLockSeed,onCreateB,onNotice,onError}){
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [recipe,setRecipe]=useState(null);
  const host=useRef(null);
  const flyout=useRef(null);
  const trigger=useRef(null);
  const url=resultRequestUrl(selected,index);

  useEffect(()=>{
    if(!open||!url)return;
    let alive=true;
    setLoading(true);
    readResultRecipe(selected,index).then(parsed=>{
      if(!alive)return;
      const {effort,width,height,steps,scale,cfg_rescale,sampler,prompt,negative,characters}=parsed;
      setRecipe({model:modelSpec(parsed.model).name.replace(/^NovelAI Diffusion\s+/,''),effort,
        width,height,steps,scale,cfg_rescale,sampler,prompt,negative,characters,
        seed:parsed.seed===-1?null:parsed.seed});
    }).catch(error=>{if(alive){setRecipe(null);onError?.(error.message);}})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;};
  },[open,url,selected,index]);

  // Top layer keeps the active theme while escaping the canvas clipping region.
  useLayoutEffect(()=>{
    if(!open)return;
    const panel=flyout.current;
    panel.showPopover?.();
    function position(){
      const box=trigger.current.getBoundingClientRect();
      const w=document.documentElement.clientWidth,h=window.innerHeight;
      const mobile=w<=640;
      const {width,height}=panel.getBoundingClientRect();
      const x=mobile?(w-width)/2:Math.min(w-width-10,Math.max(10,box.right-width));
      const y=mobile?h-height-10:box.top>=height+18?box.top-height-8:Math.min(h-height-10,box.bottom+8);
      panel.style.left= Math.max(8,x)+'px';
      panel.style.top= Math.max(8,y)+'px';
    }
    position();
    const observer=new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(host.current.closest('.canvas-column')||trigger.current);
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,true);
    return()=>{
      observer.disconnect();
      window.removeEventListener('resize',position);
      window.removeEventListener('scroll',position,true);
    };
  },[open]);

  useEffect(()=>{
    if(!open)return;
    const onPointer=event=>{if(host.current&&!host.current.contains(event.target))setOpen(false);};
    const onKey=event=>{
      if(event.key==='Escape'&&!event.defaultPrevented){
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus({preventScroll:true});
      }
    };
    document.addEventListener('pointerdown',onPointer,true);
    document.addEventListener('keydown',onKey,true);
    return()=>{
      document.removeEventListener('pointerdown',onPointer,true);
      document.removeEventListener('keydown',onKey,true);
    };
  },[open]);

  async function copyPrompt(text,label){
    try{
      await copyText(text);
      onNotice?.(`已复制${label}。`);
    }catch{
      onError?.('剪贴板不可用，请手动选中复制。');
    }
  }

  if(!url)return null;

  return (
    <div className="result-recipe-anchor" ref={host}>
      <button
        type="button"
        ref={trigger}
        className={`result-recipe-toggle${open?' is-open':''}`}
        aria-expanded={open}
        title="查看当前图片的生成参数、Seed 与提示词（不会改动当前编辑器）"
        onClick={()=>setOpen(v=>!v)}
      >
        <FileText size={14} aria-hidden="true"/> 配方速览
      </button>
      {open&&(
        <section ref={flyout} popover="manual" className="result-recipe-popover" role="region" aria-label="当前图片配方速览">
          <header>
            <strong>配方速览{selected.images?.length>1?` · 第 ${index+1} 张`:''}</strong>
            {selected.rawUrl&&<a href={selected.rawUrl} download>原始响应</a>}
            <button type="button" aria-label="关闭配方速览" onClick={()=>setOpen(false)}><X size={14}/></button>
          </header>
          {loading&&!recipe?<p className="hint">正在读取配方…</p>:recipe?(
            <>
              <div className="result-recipe-chips">
                <span><b>模型</b>{recipe.model}{recipe.effort==='medium'?' · Medium':''}</span>
                <span><b>尺寸</b>{recipe.width} × {recipe.height}</span>
                <span><b>Steps</b>{recipe.steps}</span>
                <span><b>Guidance</b>{recipe.scale}</span>
                {Number.isFinite(recipe.cfg_rescale)&&<span><b>PGR</b>{recipe.cfg_rescale}</span>}
                <span><b>Sampler</b>{recipe.sampler}</span>
                <span><b>Seed</b><code>{recipe.seed??'未知'}</code></span>
              </div>
              {recipe.seed===null&&<small>缺少这张图的独立 Seed。复用时将使用随机种子。</small>}
              <div className="result-recipe-actions">
                <button type="button" disabled={recipe.seed===undefined||recipe.seed===null} onClick={()=>{onLockSeed?.(recipe.seed);setOpen(false);}}>
                  <Hash size={13}/> 锁定 Seed
                </button>
                <button type="button" disabled={!recipe.prompt} onClick={()=>copyPrompt(recipe.prompt,'正面提示词')}>
                  <Copy size={13}/> 复制正面词
                </button>
                {onCreateB&&(
                  <button type="button" onClick={()=>{onCreateB();setOpen(false);}}>
                    <GitCompareArrows size={13}/> 设为对照 B
                  </button>
                )}
              </div>
              <a href={url} download title="此请求记录可能包含参考图和私密提示词">下载原请求 JSON</a>
              <div className="result-recipe-prompts">
                <div>
                  <small>正面提示词</small>
                  <p>{recipe.prompt||'（空）'}</p>
                </div>
                {recipe.negative&&(
                  <div>
                    <small>负面提示词</small>
                    <p>{recipe.negative}</p>
                  </div>
                )}
                {recipe.characters.length>0&&(
                  <div>
                    <small>角色提示词（{recipe.characters.length}）</small>
                    {recipe.characters.map((c,i)=><p key={i}><b>#{i+1}</b> {c.prompt||'（空）'}</p>)}
                  </div>
                )}
              </div>
            </>
          ):<p className="hint">暂无可显示的配方信息。</p>}
        </section>
      )}
    </div>
  );
}

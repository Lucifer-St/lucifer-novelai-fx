import {useEffect,useRef,useState} from 'react';
import {Copy,FileText,GitCompareArrows,Hash,X} from 'lucide-react';
import {api} from '../lib/api.mjs';
import {stateFromPayload} from '../lib/request.mjs';
import {modelSpec} from '../lib/model-policy.mjs';
import './result-recipe.css';

const recipeCache=new Map();

export default function ResultRecipePopover({selected,onLockSeed,onCreateB,onNotice,onError}){
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [recipe,setRecipe]=useState(null);
  const host=useRef(null);
  const trigger=useRef(null);

  useEffect(()=>{
    setOpen(false);
    setRecipe(selected?.id&&recipeCache.has(selected.id)?recipeCache.get(selected.id):null);
  },[selected?.id]);

  useEffect(()=>{
    if(!open||!selected?.requestUrl)return;
    if(recipeCache.has(selected.id)){setRecipe(recipeCache.get(selected.id));return;}
    let alive=true;
    setLoading(true);
    api(selected.requestUrl)
      .then(payload=>{
        if(!alive)return;
        const parsed=stateFromPayload(payload);
        const body=payload?.novelai?.body||{};
        const p=body.parameters||{};
        const data={
          model:modelSpec(parsed.model).name.replace(/^NovelAI Diffusion\s+/,''),
          effort:parsed.effort,
          width:p.width??parsed.width,
          height:p.height??parsed.height,
          steps:p.steps??parsed.steps,
          scale:p.scale??parsed.scale,
          cfg_rescale:p.cfg_rescale??parsed.cfg_rescale,
          sampler:p.sampler??parsed.sampler,
          seed:p.seed??parsed.seed,
          prompt:parsed.prompt||'',
          negative:parsed.negative||'',
          characters:parsed.characters||[],
        };
        recipeCache.set(selected.id,data);
        while(recipeCache.size>60)recipeCache.delete(recipeCache.keys().next().value);
        setRecipe(data);
      })
      .catch(e=>{if(alive)onError?.(e.message||'无法读取本次配方。');})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;};
  },[open,selected?.id,selected?.requestUrl]);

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
      await navigator.clipboard.writeText(text);
      onNotice?.(`已复制${label}。`);
    }catch{
      onError?.('剪贴板不可用，请手动选中复制。');
    }
  }

  if(!selected?.requestUrl)return null;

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
        <section className="result-recipe-popover" role="region" aria-label="当前图片配方速览">
          <header>
            <strong>配方速览</strong>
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
                <span><b>Seed</b><code>{recipe.seed}</code></span>
              </div>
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

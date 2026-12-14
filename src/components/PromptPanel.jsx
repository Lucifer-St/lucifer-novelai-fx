import {validCards} from '../lib/prompt-cards.mjs';
import {isV45,modelSpec,isMediumEffort,requestModel,snapCharacterCoordinate} from '../lib/model-policy.mjs';
import {characterField,promptElementId} from '../lib/prompt-targets.mjs';
import TagSuggestionSlot from './TagSuggestionSlot';
import PromptCardStrip from './PromptCardStrip';
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Plus, Trash2, Move, ChevronDown, ChevronRight, ArrowUp, ArrowDown, Copy, Sparkles } from "lucide-react";
import { Toggle, NumberField } from "./Fields";
import {applyNegativePreset,negativePresets,qualityPresets,splitNegativePreset} from '../lib/official-presets.mjs';
import {bracketsToNumericWeights,cleanPromptText,convertSdToNovelAI,dedupePromptTags,estimatePromptTokens} from '../lib/prompt-tools.mjs';
import WeightedPromptInput from "./WeightedPromptInput";
import "../prompt-layout.css";
import "./character-navigation.css";
export default function PromptPanel({ state: s, update, tab, setTab,cardSelection,savingCard,onSaveCard,onRemoveCard,onCardLibrary,onEditCard,onPickCard,onApplyCardChange,libraryRevision,onReplacePromptRange,suggestionMode,onPosition,appearanceKey="classic", active=true, layout={mode:"classic",characters:{}}, onToggleMain, onToggleCharacter, onToggleField, onRemoveCharacter }) {
  const [selectedPromptMode, setPromptMode] = useState("positive");
  const medium=isMediumEffort(s);
  const promptMode=medium?"positive":selectedPromptMode;
  const roleMode=id=>medium?'prompt':(characterModes[id]||'prompt');
  const [characterModes,setCharacterModes]=useState({});
  const [composingField,setComposingField]=useState(null);
  const [toolsField,setToolsField]=useState(null);
  const toolsHost=useRef(null);
  // Native beforeinput includes paste and composition, which React's synthetic
  // beforeinput may omit. Never cancel it or rewrite the browser's selection.
  const pendingInput=useRef(null);
  useEffect(()=>{
    const capture=({target,inputType})=>{
      if(!target.dataset?.promptField)return;
      pendingInput.current={target,inputType,before:target.value,start:target.selectionStart,end:target.selectionEnd};
    };
    document.addEventListener('beforeinput',capture,true);
    return ()=>document.removeEventListener('beforeinput',capture,true);
  },[]);
  function changePrompt(event){
    const el=event.target,inputType=event.nativeEvent?.inputType;
    const snapshot=pendingInput.current;
    pendingInput.current=null;
    const range=snapshot?.target===el&&snapshot.inputType===inputType?snapshot:undefined;
    update(el.dataset.promptField,el.value,inputType,range);
  }
  useEffect(()=>{
    if(!toolsField)return;
    const onPointer=event=>{if(toolsHost.current&&!toolsHost.current.contains(event.target))setToolsField(null);};
    const onKey=event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setToolsField(null);}};
    document.addEventListener('pointerdown',onPointer,true);
    document.addEventListener('keydown',onKey,true);
    return()=>{document.removeEventListener('pointerdown',onPointer,true);document.removeEventListener('keydown',onKey,true);};
  },[toolsField]);
  function replaceFieldText(field,nextText){
    const input=document.getElementById(promptElementId(field));
    if(!input||input.disabled||input.readOnly||composingField===field)return;
    const before=input.value;
    if(nextText===before)return;
    onReplacePromptRange?.(field,{before,start:0,end:before.length,inserted:nextText});
    input.focus({preventScroll:true});input.setSelectionRange(0,before.length);
    // Keep this as one native edit, including the existing card-range undo path.
    if(!document.execCommand('insertText',false,nextText)){input.setRangeText(nextText,0,before.length,'end');update(field,nextText,nextText?'insertText':'deleteContentBackward');}
  }
  function clearPrompt(field){
    const input=document.getElementById(promptElementId(field));
    if(!input||!input.value)return;
    replaceFieldText(field,'');
  }
  const fieldActions=(field,label,text)=>{
    const tok=estimatePromptTokens(text);
    const open=toolsField===field;
    return <>
      <small className={`prompt-metrics${tok.level!=='ok'?' token-'+tok.level:''}`} title={`约 ${tok.tokens} / ${tok.budget} token（本机估算，仅供防截断参考）`}>
        {text.length}字·~{tok.tokens}t
      </small>
      <div className="prompt-tools-anchor" ref={open?toolsHost:null}>
        <button type="button" className={`prompt-tools-button${open?' is-open':''}`} aria-label={`整理${label}`} aria-haspopup="menu" aria-expanded={open} title={`整理${label}（清理逗号、去重、转换权重；可撤销）`} disabled={!text||composingField===field} onMouseDown={e=>e.preventDefault()} onClick={()=>setToolsField(v=>v===field?null:field)}><Sparkles size={13}/></button>
        {open&&<div className="prompt-tools-menu" role="menu" aria-label={`${label}整理工具`}>
          <button type="button" role="menuitem" onMouseDown={e=>e.preventDefault()} onClick={()=>{setToolsField(null);replaceFieldText(field,cleanPromptText(text));}}>清理逗号与空格</button>
          <button type="button" role="menuitem" onMouseDown={e=>e.preventDefault()} onClick={()=>{setToolsField(null);replaceFieldText(field,dedupePromptTags(text));}}>去除重复标签</button>
          <button type="button" role="menuitem" onMouseDown={e=>e.preventDefault()} onClick={()=>{setToolsField(null);replaceFieldText(field,convertSdToNovelAI(text));}}>SD 权重转 NovelAI</button>
          <button type="button" role="menuitem" onMouseDown={e=>e.preventDefault()} onClick={()=>{setToolsField(null);replaceFieldText(field,bracketsToNumericWeights(text));}}>{'{} / [] 转数值::权重'}</button>
        </div>}
      </div>
      <button type="button" className="prompt-clear" aria-label={`清空${label}`} title={`清空${label}（Ctrl/⌘+Z 可撤销）`} disabled={!text||composingField===field} onMouseDown={e=>e.preventDefault()} onClick={()=>clearPrompt(field)}><Trash2 size={14}/></button>
    </>;
  };
  const merged=layout.mode==='merged',mainOpen=!merged||!layout.mainCollapsed;
  const enabledCount=s.characters.filter(c=>c.enabled!==false).length;
  const maxCharacters=modelSpec(requestModel(s)).webCapabilities.maxCharacters;
  const [focusedRole,setFocusedRole]=useState(null);
  const [jump,setJump]=useState(null);
  function jumpToEditor(id){
    if(!merged)setTab(id?'characters':'prompt');
    else if(id&&layout.characters?.[id])onToggleCharacter?.(id);
    else if(!id&&!mainOpen)onToggleMain?.();
    const roleField=merged?'prompt':roleMode(id);
    const mainField=!merged&&promptMode==='negative'?'negative':'prompt';
    setJump({field:id?characterField(id,roleField):mainField});
  }
  // Wait until React has revealed the existing textarea. Keep its native selection and undo stack.
  useLayoutEffect(()=>{
    if(!jump)return;
    const input=document.getElementById(promptElementId(jump.field));
    input?.focus({preventScroll:true});
    input?.closest('.character, .prompt-content')?.scrollIntoView({block:'start',inline:'nearest'});
  },[jump]);
  const negativePreset=splitNegativePreset(s.negative,s.model).preset;
  const cardStrip = (owner, field, key, label) => {
    const visible=owner===s
      ? mainOpen&&(merged||tab==='prompt'&&promptMode===(key==='prompt'?'positive':'negative'))
      : merged?!layout.characters?.[owner.id]:tab==='characters'&&roleMode(owner.id)===key;
    return <PromptCardStrip key={field} field={field} label={label} text={owner[key]||''}
      cards={validCards(owner[key+'Cards'],owner[key]||'',field)} paused={owner.enabled===false}
      selection={cardSelection} saving={savingCard} onSave={onSaveCard} onRemove={onRemoveCard}
      onLibrary={onCardLibrary} onEdit={onEditCard} onPick={onPickCard} onApplyChange={onApplyCardChange}
      libraryRevision={libraryRevision} active={active&&visible&&!(medium&&key==='negative')&&!(merged&&layout.fields?.[field])}/>;
  };
  function switchPromptTab(event) {
    if (medium || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === "Home"
        ? "positive"
        : event.key === "End"
          ? "negative"
          : promptMode === "positive"
            ? "negative"
            : "positive";
    setPromptMode(next);
    event.currentTarget.parentElement.querySelector(`#${next}-tab`)?.focus();
  }
  const charUpdate = (id, k, v) =>
    update(
      "characters",
      s.characters.map((c) => (c.id === id ? { ...c, [k]: v } : c)),
    );
  const moveChar = (index, delta) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= s.characters.length) return;
    const copy = [...s.characters];
    const [moved] = copy.splice(index, 1);
    copy.splice(nextIndex, 0, moved);
    update("characters", copy);
  };
  const duplicateChar = (c, index) => {
    if (s.characters.length >= maxCharacters) return;
    const copy = [...s.characters];
    const id=crypto.randomUUID();
    copy.splice(index + 1, 0, {
      ...c,
      id,
      name: c.name ? `${c.name} 副本` : "",
      promptCards: undefined,
      negativeCards: undefined,
    });
    update("characters", copy);
    jumpToEditor(id);
  };
  const count=s.characters.length>0&&<span className="count">启用 {enabledCount} / {s.characters.length}</span>;
  return (
    <>
      <div className="tabs prompt-navigation" hidden={merged&&!s.characters.length}>
        <div role="tablist" aria-label="提示内容" hidden={merged}>
          <button type="button" role="tab" aria-selected={tab==='prompt'} onClick={()=>jumpToEditor(null)}>提示词</button>
          <button type="button" role="tab" aria-selected={tab==='characters'} onClick={()=>setTab('characters')}>角色{count}</button>
        </div>
        {merged&&<button type="button" className="prompt-return" aria-label="返回主提示词" onClick={()=>jumpToEditor(null)}>主词</button>}
        {merged&&count}
        {s.characters.length>0&&<div className="character-jumps" role="group" aria-label="角色直达">
          {s.characters.map((c,i)=>{
            const name=c.name?.trim();
            const paused=c.enabled===false;
            const label=`跳到角色 ${i+1}${name?' · '+name:''}${paused?' · 已停用':''}`;
            return <button key={c.id} type="button" title={label} aria-label={label}
              className={paused?'is-paused':''}
              aria-current={(merged||tab==='characters')&&focusedRole===c.id?'true':undefined}
              onClick={()=>jumpToEditor(c.id)}>
              <b>{i+1}</b>{name&&s.characters.length<=2&&<span>{name}</span>}
            </button>;
          })}
        </div>}
      </div>
      <div className="prompt-content prompt-layout-section" hidden={!merged&&tab!=="prompt"} onFocusCapture={()=>setFocusedRole(null)}>
          <div className="prompt-layout-heading" hidden={!merged}><button type="button" aria-expanded={mainOpen} aria-controls="main-prompt-editor main-prompt-extras" onClick={onToggleMain}>{mainOpen?<ChevronDown size={16}/>:<ChevronRight size={16}/>}主提示词</button><small>正面 / 负面</small></div>
          <div id="main-prompt-editor" className="prompt-editor" hidden={!mainOpen} title="提示词随内容伸缩，也可拖动输入框右下角调整">
            <div
              className="prompt-mode-tabs"
              role="tablist"
              aria-label="正负面提示词"
              hidden={merged}
            >
              <button
                id="positive-tab"
                role="tab"
                aria-selected={promptMode === "positive"}
                aria-controls="positive-panel"
                tabIndex={promptMode === "positive" ? 0 : -1}
                onKeyDown={switchPromptTab}
                onClick={() => setPromptMode("positive")}
              >
                正面 <span>Prompt</span>
              </button>
              <button
                id="negative-tab"
                hidden={medium}
                role="tab"
                aria-selected={promptMode === "negative"}
                aria-controls="negative-panel"
                tabIndex={promptMode === "negative" ? 0 : -1}
                onKeyDown={switchPromptTab}
                onClick={() => setPromptMode("negative")}
              >
                负面 <span>Undesired Content</span>
              </button>
            </div>
            {/* Keep both editors mounted so switching preserves caret and scroll. */}
            <div
              id="positive-panel"
              role="tabpanel"
              aria-labelledby="positive-tab"
              hidden={!merged&&promptMode !== "positive"}
            >
              <h4 className="merged-prompt-label" hidden={!merged}>主正面 Prompt</h4>
              <WeightedPromptInput
                autoResize resizeKey={appearanceKey+':'+layout.mode} active={active&&mainOpen&&(merged||tab==='prompt'&&promptMode==='positive')}
                id="positive"
                onCompositionStart={()=>setComposingField('prompt')} onCompositionEnd={()=>setComposingField(null)}
                onReplaceRange={edit=>onReplacePromptRange?.('prompt',edit)}
                suggestionMode={active&&mainOpen&&(merged||tab==='prompt')?suggestionMode:'off'}
                suggestionTarget="main-tag-suggestions"
                data-prompt-field="prompt"
                aria-label="正面提示词"
                className="positive"
                rows={8}
                placeholder={
                  "描述你想要的画面…\n\n人物、场景、构图、光线与风格，\n也可以拖入图片，继续已有的创作。"
                }
                value={s.prompt}
                spellCheck="false"
                onChange={changePrompt}
              />
              <div className="prompt-editor-footer">
                <label className="official-preset-control">官方正面预设<select aria-label="官方正面预设" value={qualityPresets(s.model).includes(s.qualityPreset)?s.qualityPreset:'standard'} disabled={!s.quality} onChange={e=>update('qualityPreset',e.target.value)}><option value="standard">Standard · 标准</option>{qualityPresets(s.model).includes('light')&&<option value="light">Light · 轻量</option>}</select></label>
                <small
                  className="prompt-weight-guide"
                  title="蓝色：弱化（小于 1）；琥珀色：强调（大于 1）；绿色：权重边界。支持 0.7::内容::、1.2::内容::、{强调} 和 [弱化]。仅标色，不改变提示词。Ctrl/⌘+↑↓ 按 0.05 调整选区或光标所在权重，可撤销。"
                >
                  0.7::弱化:: · 1.2::强调::
                </small>
                {fieldActions('prompt','正面提示词',s.prompt)}
              </div>
            </div>
            <div
              id="negative-panel"
              className={merged&&layout.fields?.negative?"prompt-field-folded":""}
              role="tabpanel"
              aria-labelledby="negative-tab"
              hidden={medium||(!merged&&promptMode !== "negative")}
            >
              <h4 className="merged-prompt-label" hidden={!merged}><button type="button" aria-expanded={!layout.fields?.negative} aria-controls="negative" onClick={()=>onToggleField?.("negative")}>{layout.fields?.negative?<ChevronRight size={14}/>:<ChevronDown size={14}/>}主负面 Undesired Content</button></h4>
              <WeightedPromptInput
                autoResize resizeKey={appearanceKey+':'+layout.mode} active={active&&mainOpen&&!(merged&&layout.fields?.negative)&&(merged||tab==='prompt'&&promptMode==='negative')}
                id="negative"
                onCompositionStart={()=>setComposingField('negative')} onCompositionEnd={()=>setComposingField(null)}
                onReplaceRange={edit=>onReplacePromptRange?.('negative',edit)}
                suggestionMode={active&&mainOpen&&!(merged&&layout.fields?.negative)&&(merged||tab==='prompt')?suggestionMode:'off'}
                suggestionTarget="main-tag-suggestions"
                data-prompt-field="negative"
                aria-label="负面提示词"
                className="negative"
                rows={8}
                placeholder="描述你希望避免出现的内容…"
                value={s.negative}
                spellCheck="false"
                onChange={changePrompt}
              />
              <div className="prompt-editor-footer">
                <div className="prompt-presets official-preset-controls">
                  <label className="official-preset-control">官方负面预设<select aria-label="官方负面预设" value={negativePreset} onChange={e=>update('negative',applyNegativePreset(s.negative,s.model,e.target.value))} title="替换完整的官方预设前缀，保留后面的自写词；已改写的预设按自写词保留。"><option value="none">None · 仅自写</option>{Object.keys(negativePresets(s.model)).map(id=><option key={id} value={id}>{{heavy:'Heavy · 强',light:'Light · 轻',human:'Human Focus · 人物',furry:'Furry Focus · 兽人'}[id]}</option>)}</select></label>
                </div>
                {fieldActions('negative','负面提示词',s.negative)}
              </div>
            </div>
          </div>
          <div id="main-prompt-extras" className="main-prompt-extras" hidden={!mainOpen}>
          <TagSuggestionSlot id="main-tag-suggestions" mode={suggestionMode}/>
          {['prompt','negative'].map(key=><div key={key} hidden={(medium&&key==='negative')||(merged?!!layout.fields?.[key]:promptMode!==(key==='prompt'?'positive':'negative'))}>
            {cardStrip(s,key,key,merged?(key==='prompt'?'本次正面卡片':'本次负面卡片'):undefined)}
          </div>)}
          </div>
        </div>
        <div className="characters prompt-layout-section" hidden={!merged&&tab!=="characters"}>
          <p className="hint">
            每个角色独立描述外观与动作。开启坐标后，在中间画布拖动编号即可定位。
          </p>
          <Toggle
            label="使用角色位置坐标"
            checked={s.coords}
            onChange={(v) => update("coords", v)}
          />
          {s.coords&&<button className="wide character-position-entry" onClick={()=>onPosition(s.characters[0]?.id)}><Move size={15}/>在画布中定位</button>}
          {s.characters.map((c, i) => (
            <section className="character" key={c.id} onFocusCapture={()=>setFocusedRole(c.id)}>
              <div className="section-label character-head-row">
                <button type="button" className="character-fold-button" hidden={!merged} aria-expanded={!layout.characters?.[c.id]} aria-controls={`character-body-${c.id}`} onClick={()=>onToggleCharacter?.(c.id)}>{layout.characters?.[c.id]?<ChevronRight size={15}/>:<ChevronDown size={15}/>}角色 {i+1}</button>
                <strong hidden={merged} className="character-index-badge">角色 {i + 1}</strong>
                <input
                  type="text"
                  className="character-alias-input"
                  aria-label={`角色 ${i + 1} 备注名`}
                  placeholder="备注名（仅本地显示）"
                  maxLength={28}
                  value={c.name || ""}
                  onChange={(e) => charUpdate(c.id, "name", e.target.value)}
                />
                <div className="character-head-actions">
                  <button type="button" title={`复制角色 ${i + 1}`} aria-label={`复制角色 ${i + 1}`} disabled={s.characters.length >= maxCharacters} onClick={() => duplicateChar(c, i)}><Copy size={14} /></button>
                  <button type="button" title={`上移角色 ${i + 1}`} aria-label={`上移角色 ${i + 1}`} disabled={i === 0} onClick={() => moveChar(i, -1)}><ArrowUp size={13} /></button>
                  <button type="button" title={`下移角色 ${i + 1}`} aria-label={`下移角色 ${i + 1}`} disabled={i === s.characters.length - 1} onClick={() => moveChar(i, 1)}><ArrowDown size={13} /></button>
                  <button
                    type="button"
                    className="character-remove"
                    title={`移除角色 ${i + 1}`}
                    aria-label={`移除角色 ${i + 1}`}
                    onClick={() => onRemoveCharacter
                      ? onRemoveCharacter(c.id)
                      : update("characters",s.characters.filter(x=>x.id!==c.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
              <Toggle
                label={`启用角色 ${i + 1}`}
                checked={c.enabled!==false}
                onChange={(v) => charUpdate(c.id, "enabled", v)}
              />
              <div id={`character-body-${c.id}`} className="character-body" hidden={merged&&!!layout.characters?.[c.id]}>
              <div className="prompt-editor character-prompt-editor">
                <div className="prompt-mode-tabs" role="tablist" aria-label={`角色 ${i+1} 正负面提示词`} hidden={merged}>
                  {(medium?['prompt']:['prompt','negative']).map(mode=><button key={mode} id={`role-${c.id}-${mode}-tab`} role="tab" aria-selected={roleMode(c.id)===mode} aria-controls={`role-${c.id}-${mode}-panel`} tabIndex={roleMode(c.id)===mode?0:-1} onClick={()=>setCharacterModes(m=>({...m,[c.id]:mode}))} onKeyDown={event=>{if(medium||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const next=event.key==='Home'?'prompt':event.key==='End'?'negative':mode==='prompt'?'negative':'prompt';setCharacterModes(m=>({...m,[c.id]:next}));document.getElementById(`role-${c.id}-${next}-tab`)?.focus();}}>{mode==='prompt'?<>正面 <span>Prompt</span></>:<>负面 <span>Undesired Content</span></>}</button>)}
                </div>
                {['prompt','negative'].map(mode=><div key={mode} id={`role-${c.id}-${mode}-panel`} className={merged&&layout.fields?.[characterField(c.id,mode)]?"prompt-field-folded":""} role="tabpanel" aria-labelledby={`role-${c.id}-${mode}-tab`} hidden={(medium&&mode==='negative')||(!merged&&roleMode(c.id)!==mode)}>
                  <h4 className="merged-prompt-label" hidden={!merged}>{mode==='prompt'?'正面 Prompt':<button type="button" aria-label={`角色 ${i+1} 负面折叠`} aria-expanded={!layout.fields?.[characterField(c.id,mode)]} aria-controls={promptElementId(characterField(c.id,mode))} onClick={()=>onToggleField?.(characterField(c.id,mode))}>{layout.fields?.[characterField(c.id,mode)]?<ChevronRight size={14}/>:<ChevronDown size={14}/>}负面 Undesired Content</button>}</h4>
                  <WeightedPromptInput autoResize active={active&&(!merged?tab==='characters':!layout.characters?.[c.id]&&!layout.fields?.[characterField(c.id,mode)])&&(merged||roleMode(c.id)===mode)} id={promptElementId(characterField(c.id,mode))} onCompositionStart={()=>setComposingField(characterField(c.id,mode))} onCompositionEnd={()=>setComposingField(null)} onReplaceRange={edit=>onReplacePromptRange?.(characterField(c.id,mode),edit)} suggestionMode={active&&(!merged?tab==='characters':!layout.characters?.[c.id]&&!layout.fields?.[characterField(c.id,mode)])?suggestionMode:'off'} suggestionTarget={`role-${c.id}-suggestions`} data-prompt-field={characterField(c.id,mode)} aria-label={`角色 ${i+1} ${mode==='prompt'?'正面':'负面'}提示词`} rows={3} placeholder={mode==='prompt'?'描述这个角色的外观、服装与动作…':'描述这个角色需要避免出现的内容…'} value={c[mode]} onChange={changePrompt}/>
                  <div className="prompt-editor-footer"><small>随内容伸缩 · 也可拖动调整</small>{fieldActions(characterField(c.id,mode),`角色 ${i+1} ${mode==='prompt'?'正面':'负面'}提示词`,c[mode])}</div>
                </div>)}
              </div>
              <TagSuggestionSlot id={`role-${c.id}-suggestions`} mode={suggestionMode} compact/>
              {['prompt','negative'].map(mode=><div key={mode} hidden={(medium&&mode==='negative')||(merged?!!layout.fields?.[characterField(c.id,mode)]:roleMode(c.id)!==mode)}>{cardStrip(c,characterField(c.id,mode),mode,`角色 ${i+1} ${mode==='negative'?'负面':'正面'}卡片`)}</div>)}
              {s.coords && <div className="character-position-fine">
                <button className="wide" onClick={()=>onPosition(c.id)}><Move size={14}/>在画布中定位角色 {i+1}</button>
                {isV45(requestModel(s))?<div className="coordinate-fields">{['x','y'].map(axis=><label key={axis}>{`角色 ${i+1} ${axis.toUpperCase()}`}<select aria-label={`角色 ${i+1} ${axis.toUpperCase()}`} value={snapCharacterCoordinate(c[axis])} onChange={e=>charUpdate(c.id,axis,Number(e.target.value))}>{[.1,.3,.5,.7,.9].map(value=><option key={value} value={value}>{value}</option>)}</select></label>)}</div>:<div className="coordinate-fields"><NumberField label={`角色 ${i+1} X`} value={c.x} min={0} max={1} step={.001} onChange={v=>charUpdate(c.id,'x',Math.max(0,Math.min(1,Number(v)||0)))}/><NumberField label={`角色 ${i+1} Y`} value={c.y} min={0} max={1} step={.001} onChange={v=>charUpdate(c.id,'y',Math.max(0,Math.min(1,Number(v)||0)))}/></div>}
              </div>}
              </div>
            </section>
          ))}
          <button
            className="wide"
            disabled={enabledCount>=maxCharacters}
            onClick={() => {
              const id=crypto.randomUUID();
              update("characters",[...s.characters,{id,prompt:"",negative:"",x:.5,y:.5,enabled:true}]);
              jumpToEditor(id);
            }}
          >
            <Plus size={16} /> 添加角色
          </button>
        </div>
    </>
  );
}

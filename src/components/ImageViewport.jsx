import {forwardRef, useEffect, useImperativeHandle, useRef, useState} from 'react';
import {ZoomIn, ZoomOut, MousePointer2, Hand, Columns2} from 'lucide-react';
import {fitImage, boundPan, anchoredZoom} from '../lib/image-viewport.mjs';
import './image-viewport.css';

// Space is a temporary pan modifier only when it cannot mean typing or adjusting a field.
// A focused button (e.g. the history thumbnail just clicked) is allowed; its Space activation is suppressed while panning.
export function spacePanAllowed(target) {
  if (!target || !target.closest || target === document.body || target === document.documentElement) return true;
  if (target.closest('textarea,select,[contenteditable=""],[contenteditable="true"],[role="textbox"],[role="slider"],[role="combobox"],[role="option"]')) return false;
  const input = target.closest('input');
  return !input || ['button','checkbox','radio','submit','reset'].includes(input.type);
}

// A mounted viewer owns only display state. It never changes image bytes or requests.
const ImageViewport = forwardRef(function ImageViewport({src, alt, onScaleChange, interaction='pointer', onImageDragStart, onImageDragEnd, compareSrc='', compareLabel='源图'}, ref) {
  const host = useRef(null), natural = useRef(null), drag = useRef(null), hovered = useRef(false), split = useRef(null);
  const current = useRef({scale: 1, x: 0, y: 0, fit: true});
  const [view, setView] = useState(current.current), [loaded, setLoaded] = useState(false), [failed, setFailed] = useState(false), [dragging, setDragging] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false), [position, setPosition] = useState(50), spaceRef = useRef(false);
  const scaleCallback = useRef(onScaleChange); scaleCallback.current = onScaleChange;
  const interactionRef = useRef(interaction); interactionRef.current = interaction;
  const panning = interaction === 'pan' || spaceHeld;
  function size() { return {width: host.current?.clientWidth || 1, height: host.current?.clientHeight || 1}; }
  function commit(next) {current.current = next; setView(next); scaleCallback.current?.(next.scale);}
  function fit() {if(natural.current) commit({scale: fitImage(size(), natural.current), x: 0, y: 0, fit: true});}
  function zoom(scale, point = {x: 0, y: 0}) {if(natural.current) commit(anchoredZoom(current.current, scale, point, size(), natural.current));}
  function point(event) {const rect = host.current.getBoundingClientRect(); return {x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2};}
  useImperativeHandle(ref, () => ({fit, original: () => zoom(1), zoomBy: factor => zoom(current.current.scale * factor)}));
  useEffect(() => {
    const el = host.current;
    const resize = new ResizeObserver(() => {if(!natural.current || !el.clientWidth || !el.clientHeight)return; if(current.current.fit)fit(); else commit({...current.current, ...boundPan(current.current, current.current.scale, size(), natural.current)});});
    resize.observe(el);
    // Plain wheel keeps native page behaviour in pointer mode; Ctrl/⌘+wheel (and trackpad pinch) zooms the image instead of the page.
    const wheel = event => {if(!natural.current)return; if(interactionRef.current!=='pan'&&!event.ctrlKey&&!event.metaKey)return; event.preventDefault(); const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1); zoom(current.current.scale * Math.exp(-delta * 0.0015), point(event));};
    el.addEventListener('wheel', wheel, {passive: false});
    return () => {resize.disconnect(); el.removeEventListener('wheel', wheel);};
  }, []);
  useEffect(() => {
    const down = event => {
      if(event.code !== 'Space' && event.key !== ' ')return;
      if(event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.keyCode === 229 || event.defaultPrevented)return;
      const el = host.current;if(!el || !natural.current)return;
      const focusedHere = el.contains(document.activeElement);
      if(!hovered.current && !focusedHere)return;
      if(!spacePanAllowed(event.target))return;
      if(!hovered.current && event.target !== el && !spaceRef.current)return;
      const dialog = document.querySelector('dialog[open]');if(dialog && !dialog.contains(el))return;
      event.preventDefault();
      if(!spaceRef.current){spaceRef.current = true;setSpaceHeld(true);}
    };
    const up = event => {if((event.code === 'Space' || event.key === ' ') && spaceRef.current){event.preventDefault();spaceRef.current = false;setSpaceHeld(false);}};
    const reset = () => {spaceRef.current = false;setSpaceHeld(false);};
    window.addEventListener('keydown', down);window.addEventListener('keyup', up);window.addEventListener('blur', reset);
    return () => {window.removeEventListener('keydown', down);window.removeEventListener('keyup', up);window.removeEventListener('blur', reset);};
  }, []);
  function endDrag() {drag.current = null; setDragging(false);}
  function moveSplit(event) {const rect = host.current.getBoundingClientRect(); setPosition(Math.max(0, Math.min(100, Math.round((event.clientX - rect.left) / rect.width * 1000) / 10)));}
  const transform = `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.scale})`;
  const dims = {width:natural.current?.width, height:natural.current?.height};
  const comparing = Boolean(compareSrc && loaded);
  return <div ref={host} className={'image-stage image-viewport' + (panning?' image-pan-mode':' image-pointer-mode') + (spaceHeld?' is-space-pan':'') + (dragging ? ' is-dragging' : '') + (comparing?' is-comparing':'')} tabIndex={0} role="region" aria-label="图片查看器" aria-description={interaction==='pan'?'拖动平移，滚轮缩放。双击切换适应画布和原始尺寸。':'图片可使用浏览器右键菜单，也可拖出或拖入提示词区域读取参数。按住空格拖动平移，Ctrl 加滚轮缩放。'}
    onPointerEnter={()=>{hovered.current=true;}} onPointerLeave={()=>{hovered.current=false;}}
    onPointerDown={event => {if(!panning||event.button !== 0 || !natural.current || !event.isPrimary)return; event.preventDefault(); host.current.focus({preventScroll:true}); host.current.setPointerCapture(event.pointerId); drag.current = {id:event.pointerId, x:event.clientX, y:event.clientY, view:current.current}; setDragging(true);}}
    onPointerMove={event => {const d=drag.current; if(!d || d.id!==event.pointerId)return; commit({...current.current, ...boundPan({x:d.view.x+event.clientX-d.x, y:d.view.y+event.clientY-d.y}, current.current.scale, size(), natural.current)});}}
    onPointerUp={endDrag} onPointerCancel={endDrag} onLostPointerCapture={endDrag}
    onDoubleClick={event => {if(interaction!=='pan')return;if(current.current.fit)zoom(1, point(event)); else fit();}}
    onKeyDown={event => {if(event.target!==event.currentTarget||interaction!=='pan'||event.ctrlKey || event.metaKey || event.altKey)return; const key=event.key;if(['+','=','-','0','1','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(key))event.preventDefault();else return;
      if(key==='0')fit();else if(key==='1')zoom(1);else if(key==='+'||key==='=')zoom(current.current.scale*1.25);else if(key==='-')zoom(current.current.scale/1.25);else if(natural.current)commit({...current.current,...boundPan({x:current.current.x+(key==='ArrowLeft'?40:key==='ArrowRight'?-40:0),y:current.current.y+(key==='ArrowUp'?40:key==='ArrowDown'?-40:0)},current.current.scale,size(),natural.current)});
    }}>
    <img src={src} alt={alt} draggable={!panning} onDragStart={event=>{if(panning){event.preventDefault();return;}onImageDragStart?.(event);}} onDragEnd={onImageDragEnd} onLoad={event => {natural.current={width:event.currentTarget.naturalWidth,height:event.currentTarget.naturalHeight};setLoaded(true);setFailed(false);fit();}} onError={()=>{setFailed(true);setLoaded(false);scaleCallback.current?.(null);}}
      style={{visibility:loaded?'visible':'hidden',...dims,transform}}/>
    {comparing&&<>
      {/* The source is shown at the result's pixel box because image modes resize the source to the target size before submission. */}
      <div className="image-compare-layer" aria-hidden="true" style={{clipPath:`inset(0 ${100-position}% 0 0)`}}><img src={compareSrc} alt="" draggable={false} style={{...dims,transform}}/></div>
      <div className="image-compare-divider" style={{left:`${position}%`}}>
        <span className="image-compare-handle" aria-hidden="true"
          onPointerDown={event=>{if(event.button!==0)return;event.preventDefault();event.stopPropagation();event.currentTarget.setPointerCapture(event.pointerId);split.current=event.pointerId;moveSplit(event);}}
          onPointerMove={event=>{if(split.current===event.pointerId)moveSplit(event);}}
          onPointerUp={event=>{if(split.current===event.pointerId)split.current=null;}} onPointerCancel={()=>{split.current=null;}} onLostPointerCapture={()=>{split.current=null;}}/>
      </div>
      <span className="image-compare-tag is-left" aria-hidden="true">{compareLabel}</span><span className="image-compare-tag is-right" aria-hidden="true">结果</span>
      <input className="image-compare-range" type="range" min="0" max="100" step="1" value={Math.round(position)} aria-label={`${compareLabel}与结果分割位置`} aria-valuetext={`左侧${compareLabel} ${Math.round(position)}%`} onChange={event=>setPosition(Number(event.target.value))} onPointerDown={event=>event.stopPropagation()}/>
    </>}
    {failed&&<p role="alert">图片未能加载，请从历史记录重新选择。</p>}
  </div>;
});
export default ImageViewport;
export function ImageViewControls({viewer, scale, enabled, focused, onFocus, interaction, onInteraction, compareAvailable=false, comparing=false, onCompare}) {
  return <div className="image-view-controls">
    <div className="image-scale-controls" aria-label="图片缩放">
      <button type="button" title="缩小（Ctrl+滚轮）" aria-label="缩小" disabled={!enabled} onClick={()=>viewer.current?.zoomBy(0.8)}><ZoomOut size={15}/></button>
      <output aria-label="图片缩放比例">{enabled&&scale?`${Math.round(scale*100)}%`:'—'}</output>
      <button type="button" title="放大（Ctrl+滚轮）" aria-label="放大" disabled={!enabled} onClick={()=>viewer.current?.zoomBy(1.25)}><ZoomIn size={15}/></button>
      <div className="image-interaction-tools" role="group" aria-label="图片鼠标操作">
        <button type="button" title="鼠标模式：图片右键菜单与拖放；按住空格临时平移，Ctrl+滚轮缩放" aria-label="鼠标模式" aria-pressed={interaction==='pointer'} onClick={()=>onInteraction('pointer')}><MousePointer2 size={14}/><span>鼠标</span></button>
        <button type="button" title="拖动模式：拖动平移与滚轮缩放" aria-label="拖动模式" aria-pressed={interaction==='pan'} onClick={()=>onInteraction('pan')}><Hand size={14}/><span>拖动</span></button>
      </div>
      <button type="button" title="适合画布" disabled={!enabled} onClick={()=>viewer.current?.fit()}>适应</button>
      <button type="button" title="原始尺寸（1:1）" disabled={!enabled} onClick={()=>viewer.current?.original()}>1:1</button>
      {compareAvailable&&<button type="button" className="image-compare-toggle" title="左右滑动对比当前源图与结果" aria-label="源图对比" aria-pressed={comparing} disabled={!enabled} onClick={onCompare}><Columns2 size={14}/><span>对比源图</span></button>}
    </div>
    <button type="button" className="image-focus-toggle" aria-pressed={focused} onClick={onFocus}>{focused?'退出专注 · Esc':'专注看图'}</button>
  </div>;
}

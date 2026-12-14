import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Hand,Pin,PinOff,ZoomIn,ZoomOut,X} from 'lucide-react';
import {api} from '../lib/api.mjs';
import {anchoredZoom,boundPan,clampScale,fitImage} from '../lib/image-viewport.mjs';
import {imageDifferences} from '../lib/compare-images.mjs';
import ComparisonChanges from './ComparisonChanges';
import ResultThumbnail from './ResultThumbnail';
import './comparison-panel.css';

// x/y are offsets from the centre as fractions of the image, not of the screen.
// Each pane clips its own pan independently when the aspect ratios differ.
const fit={scale:null,factor:1,x:0,y:0};
function Picture({item,view,change,pan,controls}){
 const host=useRef(null),drag=useRef(null);
 const [image,setImage]=useState(null),[size,setSize]=useState(null),[failed,setFailed]=useState(false);
 useLayoutEffect(()=>{
  const node=host.current;
  const measure=()=>setSize({width:node.clientWidth,height:node.clientHeight});
  const resize=new ResizeObserver(measure);resize.observe(node);measure();
  return ()=>resize.disconnect();
 },[]);
 const ready=image&&size;
 const fitted=ready?fitImage(size,image):1;
 const scale=view.scale??clampScale(fitted*view.factor);
 const width=image?.width*scale,height=image?.height*scale;
 const offset=ready?boundPan({x:view.x*width,y:view.y*height},scale,size,image):{x:0,y:0};
 function zoom(factor,event,original=false){
  if(!ready)return;
  const rect=host.current.getBoundingClientRect();
  const point=event?{x:event.clientX-rect.left-rect.width/2,y:event.clientY-rect.top-rect.height/2}:{x:0,y:0};
  const next=anchoredZoom({...offset,scale},scale*factor,point,size,image);
  // Wheel and +/- preserve a common multiple of fit across unequal images.
  // Only 1:1 switches to absolute scale, using natural pixels on both sides.
  const scaleMode=view.scale===null&&!original?{scale:null,factor:next.scale/fitted}:{scale:next.scale};
  change({...scaleMode,x:next.x/(image.width*next.scale),y:next.y/(image.height*next.scale)});
 }
 useLayoutEffect(()=>{
  const node=host.current;
  controls.current=zoom;
  function wheel(event){
   if(!ready||(!pan&&!event.ctrlKey&&!event.metaKey))return;
   event.preventDefault();
   zoom(Math.exp(-event.deltaY*(event.deltaMode===1?16:1)*.0015),event);
  }
  node.addEventListener('wheel',wheel,{passive:false});
  return ()=>{node.removeEventListener('wheel',wheel);controls.current=null;};
 });
 function start(event){
  if(!ready||!pan||event.button!==0||!event.isPrimary)return;
  event.preventDefault();
  host.current.setPointerCapture(event.pointerId);
  drag.current={id:event.pointerId,x:event.clientX-offset.x,y:event.clientY-offset.y};
 }
 function move(event){
  const origin=drag.current;
  if(!pan||event.pointerId!==origin?.id)return;
  const next=boundPan({x:event.clientX-origin.x,y:event.clientY-origin.y},scale,size,image);
  change({...view,x:next.x/width,y:next.y/height});
 }
 return <div ref={host} className="compare-picture" data-pan={pan}
  onPointerDown={start} onPointerMove={move} onLostPointerCapture={()=>{drag.current=null;}}
  onDoubleClick={event=>{if(pan&&ready)view.scale===null?zoom(1/scale,event,true):change(fit);}}>
  {item.url&&!failed?<img src={item.url} alt={item.label} draggable={!pan}
   onLoad={e=>setImage({width:e.currentTarget.naturalWidth,height:e.currentTarget.naturalHeight})}
   onError={()=>setFailed(true)}
   style={ready?{width,height,transform:'translate(-50%,-50%) translate('+offset.x+'px,'+offset.y+'px)'}:{visibility:'hidden'}}/>:<span>原件不可用</span>}
  {ready&&!failed&&<output>{image.width} × {image.height} · {Math.round(scale*100)}%</output>}
 </div>;
}

// Pick sessions store only the image identity. Fetch recipe data on demand,
// aborting superseded requests when a user flips through the candidates.
function useRecipe(item){
 const [receipt,setReceipt]=useState(null);
 const id=item?.result_id,index=item?.image_index,key=item?.key;
 const load=!item?.detail&&!!id&&Number.isInteger(index);
 useEffect(()=>{
  if(!load)return;
  const controller=new AbortController();
  api('/api/generated-library/item?'+new URLSearchParams({id,index}),{signal:controller.signal})
   .then(detail=>{
    if(!controller.signal.aborted)setReceipt({key,detail:detail?.result_id===id&&detail.image_index===index?detail:null});
   }).catch(()=>{if(!controller.signal.aborted)setReceipt({key,detail:null});});
  return ()=>controller.abort();
 },[load,key,id,index]);
 return item?.detail??(load?(receipt?.key===key?receipt.detail:undefined):null);
}
function RecipeChanges({left,right}){
 const a=useRecipe(left),b=useRecipe(right);
 const rows=useMemo(()=>a&&b?imageDifferences(a,b):null,[a,b]);
 return <details className="compare-recipe">
  <summary>{rows?'参数差异 · '+rows.length+' 处':a===null||b===null?'参数记录不可用':'正在读取参数…'}</summary>
  {rows&&<ComparisonChanges key={left.key+'|'+right.key} rows={rows}/>}
 </details>;
}

function adjacent(items,key,skip,delta){
 const index=items.findIndex(item=>item.key===key);
 for(let i=1;i<=items.length;i++){
  const item=items[(index+i*delta+items.length)%items.length];
  if(item.key!==skip&&item.key!==key)return item.key;
 }
 return '';
}

export default function ComparisonViewer({items,currentKey,onChange,pinnedKey,onPin,pinnedItem,actions,children}){
 const [views,setViews]=useState([fit,fit]),[sync,setSync]=useState(true),[pan,setPan]=useState(false);
 const [single,setSingle]=useState(false),[active,setActive]=useState(1),[overlay,setOverlay]=useState(false);
 const leftZoom=useRef(null),rightZoom=useRef(null);
 const current=items.find(item=>item.key===currentKey);
 const pinned=items.find(item=>item.key===pinnedKey)||(pinnedItem?.key===pinnedKey?pinnedItem:null);
 const pair=pinned&&pinned.key!==currentKey&&!single;
 const side=pair&&!sync?active:1;
 function change(i,view){
  setViews(old=>sync?[view,view]:old.map((value,index)=>index===i?view:value));
  setActive(i);
 }
 function togglePin(){
  if(pinned){onPin('');setSingle(false);setOverlay(false);return;}
  const next=adjacent(items,currentKey,'',1);
  if(!next)return;
  setSingle(false);onPin(currentKey);onChange(next);
 }
 function swap(){
  if(!items.some(item=>item.key===pinnedKey))return;
  onPin(currentKey);onChange(pinnedKey);setViews(old=>[old[1],old[0]]);
 }
 const prev=adjacent(items,currentKey,pinnedKey,-1),next=adjacent(items,currentKey,pinnedKey,1);
 const zoom=side===0?leftZoom:rightZoom;
 if(!current)return <p>当前图片不可用。</p>;
 return <section className="compare-viewer" aria-label="原图查看器">
  <div className="compare-toolbar">
   <div className="compare-nav">
    <button type="button" aria-label="上一张候选" disabled={!prev} onClick={()=>onChange(prev)}><ChevronLeft size={17}/></button>
    <span>{items.indexOf(current)+1} / {items.length}</span>
    <button type="button" aria-label="下一张候选" disabled={!next} onClick={()=>onChange(next)}><ChevronRight size={17}/></button>
   </div>
   <button type="button" disabled={!pinned&&items.length<2} aria-pressed={!!pinned} onClick={togglePin}>{pinned?<><PinOff size={13}/>取消固定</>:<><Pin size={13}/>固定当前图</>}</button>
   {pinned&&<button type="button" onClick={()=>{setSingle(!single);setOverlay(false);}}>{single?'双图对照':'逐张看'}</button>}
   {pair&&<>
    <button type="button" aria-pressed={sync} title="同步缩放与平移，关闭后可独立调整" onClick={()=>{if(!sync)setViews([views[active],views[active]]);setSync(!sync);}}>{sync?'同步缩放平移':'独立调整'}</button>
    <button type="button" aria-pressed={overlay} onClick={()=>setOverlay(!overlay)}>{overlay?'并排看':'叠看'}</button>
   </>}
   <div className="compare-zoom">
    <button type="button" onClick={()=>setViews([fit,fit])}>适应</button>
    <button type="button" title="原尺寸显示" onClick={()=>change(side,{...fit,scale:1})}>1:1</button>
    <button type="button" aria-label="缩小原图" onClick={()=>zoom.current?.(.8)}><ZoomOut size={15}/></button>
    <button type="button" aria-label="放大原图" onClick={()=>zoom.current?.(1.25)}><ZoomIn size={15}/></button>
    <button type="button" title="拖动平移，滚轮缩放，双击切换原尺寸" aria-pressed={pan} onClick={()=>setPan(!pan)}><Hand size={13}/>拖动</button>
   </div>
   {children}
  </div>
  <div className="compare-panes" data-pair={!!pair} data-overlay={!!pair&&overlay}>
   {[pair?pinned:null,current].map((item,i)=>item&&<section key={i} className="compare-pane" data-active={side===i} onPointerDown={()=>setActive(i)}>
    <div className="compare-pane-title">
     {pair&&!sync&&<button type="button" aria-pressed={side===i} onClick={()=>setActive(i)}>{i?'调整当前':'调整基准'}</button>}
     <strong title={item.label}>{!i?'基准 · ':''}{item.label}</strong>
     {pair&&i===1&&items.some(other=>other.key===pinnedKey)&&<button type="button" onClick={swap}>改为基准</button>}
     {actions?.(item)}
    </div>
    <Picture key={item.key} item={item} view={views[i]} pan={pan} controls={i?rightZoom:leftZoom} change={value=>change(i,value)}/>
   </section>)}
  </div>
  {pair&&<RecipeChanges left={pinned} right={current}/>}
 </section>;
}

// The pick workspace embeds the same viewer in its own keyboard scope.
export function ComparisonLightbox({items,initialKey,initialPin='',onClose,actions}){
 const [currentKey,setCurrent]=useState(initialKey),[pin,setPin]=useState(initialPin);
 const dialog=useRef(null);
 const current=items.find(item=>item.key===currentKey);
 useEffect(()=>{
  const node=dialog.current,previous=document.activeElement;
  node.showModal();
  return ()=>{node.close();previous?.focus?.({preventScroll:true});};
 },[]);
 function keyDown(event){
  if(document.documentElement.dataset.fxShield==='on'||event.defaultPrevented||event.nativeEvent.isComposing||event.keyCode===229||event.ctrlKey||event.altKey||event.metaKey||event.shiftKey)return;
  if(event.target.closest('input,textarea,select,[contenteditable="true"]')||event.target.closest('dialog')!==dialog.current)return;
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  event.preventDefault();event.stopPropagation();
  setCurrent(key=>adjacent(items,key,pin,event.key==='ArrowLeft'?-1:1)||key);
 }
 return <dialog ref={dialog} className="compare-lightbox" aria-label="大图对照"
  onCancel={e=>{e.stopPropagation();e.preventDefault();onClose();}} onKeyDown={keyDown}>
  <button type="button" className="compare-close" aria-label="关闭大图对照" onClick={onClose}><X size={18}/></button>
  <ComparisonViewer items={items} currentKey={currentKey} pinnedKey={pin} onChange={setCurrent} onPin={setPin} actions={actions}>
   {current?.round&&<>
    <select aria-label="大图候选" value={currentKey} onChange={event=>setCurrent(event.target.value)}>
     {items.map(item=><option key={item.key} value={item.key} disabled={item.key===pin}>{item.label}</option>)}
    </select>
    {items.filter(item=>item.round===current.round&&item.key!==currentKey&&item.key!==pin).map(item=>
     <button type="button" className="compare-candidate" key={item.key} aria-label={'切换到'+item.label} onClick={()=>setCurrent(item.key)}>
      <ResultThumbnail src={item.url} alt=""/>{item.job.variant}
     </button>)}
   </>}
  </ComparisonViewer>
 </dialog>;
}

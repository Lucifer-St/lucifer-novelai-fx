import {useEffect,useRef,useState,Suspense,lazy} from 'react';
import {Maximize2,Minimize2,X} from 'lucide-react';
const AtlasPanel=lazy(()=>import('./AtlasPanel'));
export default function AtlasWorkspace({open,onClose,onCollect,onImport,onUseReference,onDraw}){
 const [full,setFull]=useState(()=>{try{return localStorage.getItem('lucifer-atlas-size')==='full';}catch{return false;}});
 function toggleSize(){
  const next=!full;
  setFull(next);
  try{localStorage.setItem('lucifer-atlas-size',next?'full':'window');}catch{}
 }
 const [revision,setRevision]=useState(0);
 useEffect(()=>{
  const reload=()=>setRevision(value=>value+1);
  window.addEventListener('atlas-favorite-removed',reload);
  return ()=>window.removeEventListener('atlas-favorite-removed',reload);
 },[]);
 const [visited,setVisited]=useState(false),ref=useRef(null);
 useEffect(()=>{if(open)setVisited(true);},[open]);
 useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open&&!dialog.open)dialog.showModal();if(!open&&dialog.open)dialog.close();},[open,visited]);
 if(!visited)return null;
 return <dialog ref={ref} className="feature-dialog atlas-dialog" data-size={full?'full':'window'} aria-label="法典图鉴" onCancel={e=>{e.preventDefault();onClose();}}><header className="feature-dialog-header"><h2>法典图鉴</h2><div className="atlas-window-controls"><button type="button" onClick={toggleSize} title={full?'切换为窗口':'铺满工作台'}>{full?<Minimize2 size={15}/>:<Maximize2 size={15}/>} {full?'窗口':'全屏'}</button><button aria-label="关闭功能面板" onClick={onClose}><X size={20}/></button></div></header><Suspense fallback={<div className="feature-loading">正在打开图鉴…</div>}><AtlasPanel key={revision} active={open} onCollect={onCollect} onImport={onImport} onUseReference={onUseReference} onDraw={onDraw}/></Suspense></dialog>;
}

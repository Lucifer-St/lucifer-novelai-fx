import {useLayoutEffect,useRef,useState} from 'react';
import {EyeOff,BookOpen,Bot,Download,Keyboard,MoreHorizontal,RefreshCw,RotateCcw,Upload} from 'lucide-react';
import {Images,Layers,Shirt,Image,Star,Pin,SlidersHorizontal,NotebookPen,ChevronDown} from 'lucide-react';
import {Settings,GraduationCap,Layers2,Mail,MessageSquare} from 'lucide-react';
import AtlasIcon from './AtlasIcon';
import {ExstiaSkinBadge} from './ExstiaTheme';
import './topbar-more.css';

function Menu({label,title,icon,children,extraClass=''}){
  const panel=useRef(null);
  const [open,setOpen]=useState(false);
  const host=useRef(null);
  const trigger=useRef(null);

  const items=()=>[...panel.current.querySelectorAll('[role=menuitem]:not(:disabled)')];
  useLayoutEffect(()=>{
    if(!open)return;
    const el=panel.current;
    el.showPopover?.();
    const place=()=>{
      const r=trigger.current.getBoundingClientRect();
      const maxX=document.documentElement.clientWidth-el.offsetWidth-10;
      el.style.left=Math.max(10,Math.min(r.right-el.offsetWidth,maxX))+'px';
      el.style.top=Math.max(8,Math.min(r.bottom+6,window.innerHeight-el.offsetHeight-8))+'px';
    };
    place();
    items()[0]?.focus({preventScroll:true});
    const closeOutside=e=>{if(!host.current.contains(e.target))setOpen(false);};
    document.addEventListener('pointerdown',closeOutside,true);
    document.addEventListener('focusin',closeOutside,true);
    window.addEventListener('resize',place);
    window.addEventListener('scroll',place,true);
    return()=>{
      document.removeEventListener('pointerdown',closeOutside,true);
      document.removeEventListener('focusin',closeOutside,true);
      window.removeEventListener('resize',place);
      window.removeEventListener('scroll',place,true);
    };
  },[open]);

  function run(action){
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
    action?.();
  }
  function navigate(event){
    if(!open){
      if(['ArrowDown','ArrowUp'].includes(event.key)){event.preventDefault();setOpen(true);}
      return;
    }
    if(event.key==='Escape'){
      event.preventDefault();event.stopPropagation();run();return;
    }
    const list=items(),current=list.indexOf(document.activeElement);
    const to={ArrowDown:(current+1)%list.length,ArrowUp:(current+list.length-1)%list.length,Home:0,End:list.length-1}[event.key];
    if(typeof to==='number'){event.preventDefault();list[to].focus();}
  }
  return <div className={`topbar-more ${extraClass}`} ref={host} onKeyDown={navigate}>
    <button type="button" ref={trigger} className={`topbar-more-trigger${open?' is-open':''}`}
      aria-label={label} aria-haspopup="menu" aria-expanded={open} title={title}
      onClick={()=>setOpen(v=>!v)}>{icon}<span>{label==='更多工具'?'更多':label}</span>
      {extraClass&&<ChevronDown size={13}/>}</button>
    {open&&<div ref={panel} popover="manual" role="menu" className="topbar-more-menu" aria-label={title}>
      {children(run)}
    </div>}
  </div>;
}

const sources=[
  ['atlas','法典图鉴',AtlasIcon],['atlas-favorites','素材收藏',Star],
  ['danbooru','D站图库',Image],['generated-library','生成图库',Images],
];
const pinsKey='lucifer-pinned-galleries-v2';
function readPins(){
  try{
    const saved=localStorage.getItem(pinsKey);
    const ids=saved===null?[localStorage.getItem('lucifer-pinned-gallery-v1')]:JSON.parse(saved);
    if(Array.isArray(ids))return sources.map(([id])=>id).filter(id=>ids.includes(id));
  }catch{}
  return [];
}

export function AssetMenu({onFeature}){
  const [pins,setPins]=useState(readPins);
  function togglePin(id){
    const next=pins.includes(id)?pins.filter(pin=>pin!==id):[...pins,id];
    setPins(next);
    try{localStorage.setItem(pinsKey,JSON.stringify(next));}catch{}
  }
  return <>
    <Menu label="素材库" title="画师、素材和生成图库" icon={<Layers size={16}/>} extraClass="asset-menu">
      {run=>sources.map(([id,label,Icon])=>{
        const pinned=pins.includes(id);
        return <div className="asset-choice" key={id}>
          <button type="button" role="menuitem" onClick={()=>run(()=>onFeature(id))}><Icon size={16}/>{label}</button>
          <button type="button" role="menuitem" className="pin-gallery" aria-label={(pinned?'取消置顶':'置顶')+label}
            title={pinned?'取消置顶':'置顶到顶栏，可同时置顶多个'} data-pinned={pinned}
            onClick={()=>togglePin(id)}><Pin size={14}/></button>
        </div>;
      })}
    </Menu>
    {sources.filter(([id])=>pins.includes(id)).map(([id,label])=>
      <button type="button" key={id} className="pinned-source" onClick={()=>onFeature(id)}>{label}</button>
    )}
  </>;
}

export function SkinButton({skin,onClick}){
  return <button type="button" className="skin-button" title="皮肤与加载画面" aria-label="皮肤与加载画面" onClick={onClick}>
    <ExstiaSkinBadge skin={skin}/><Shirt size={16}/><span>皮肤</span>
  </button>;
}

export default function TopbarMoreMenu({page,comparisonBusy,onFeature,onTools,onGlossary,onAgent,
  onSettings,onTutorial,onToggleBasic,basicMode,onReleaseCenter,onReleaseNotes,updateVersion,
  onPrivacy,onShortcuts,onResetLayout,onResetParams,onExportPreset,onImportPreset}){
  return <Menu label="更多工具" title="更多工作台工具" icon={<><MoreHorizontal size={17}/>{updateVersion&&<i className="fx-new-version" title={"发现新版 "+updateVersion}/>}</>}>
    {run=><>
          <button type="button" role="menuitem" onClick={()=>run(onSettings)}><Settings size={16}/>应用设置</button>
          <button type="button" role="menuitem" onClick={()=>run(onTutorial)}><GraduationCap size={16}/>教程</button>
          <button type="button" role="menuitem" aria-label="切换新手与完整模式" onClick={()=>run(onToggleBasic)}><Layers2 size={16}/>{basicMode?'展开完整功能':'回到新手模式'}</button>
          <button type="button" role="menuitem" aria-label="更新 / 反馈" onClick={()=>run(onReleaseCenter)}><MessageSquare size={16}/>{updateVersion?'发现新版 '+updateVersion:'更新 / 反馈'}</button>
          <button type="button" role="menuitem" aria-label="本次更新说明" onClick={()=>run(onReleaseNotes)}><Mail size={16}/>本次更新说明</button>
          <hr/>
          <button type="button" role="menuitem" onClick={()=>run(()=>onFeature('drafts'))}><NotebookPen size={16}/>草稿</button>
          <button type="button" role="menuitem" onClick={()=>run(onTools)}><SlidersHorizontal size={16}/>图像工具 / API</button>
          <hr/>
          <button type="button" role="menuitem" onClick={()=>run(onGlossary)}>
            <BookOpen size={15} aria-hidden="true"/><span>中文词典</span>
          </button>
          <button type="button" role="menuitem" onClick={()=>run(onAgent)}>
            <Bot size={15} aria-hidden="true"/><span>Agent / MCP 配置助手</span>
          </button>
          <button type="button" role="menuitem" onClick={()=>run(onPrivacy)}><EyeOff size={15}/><span>隐私与遮挡</span></button>
          <button type="button" role="menuitem" onClick={()=>run(onShortcuts)}>
            <Keyboard size={15} aria-hidden="true"/><span>快捷键速查</span><kbd>?</kbd>
          </button>
          {page==='studio'&&(
            <>
              <hr/>
              <button type="button" role="menuitem" className="layout-reset" onClick={()=>run(onResetLayout)}>
                <RotateCcw size={15} aria-hidden="true"/><span>恢复布局</span>
              </button>
              <button type="button" role="menuitem" className="params-reset" disabled={comparisonBusy} title={comparisonBusy?'对照任务执行中，暂不可重置参数':'重置提示词、角色与全部生图参数（可撤销应用）'} onClick={()=>run(onResetParams)}>
                <RefreshCw size={15} aria-hidden="true"/><span>重置参数</span>
              </button>
            </>
          )}
          <hr/>
          <button type="button" role="menuitem" title="导出配方（不包含上传图像）" onClick={()=>run(onExportPreset)}>
            <Download size={15} aria-hidden="true"/><span>导出配方（JSON）</span>
          </button>
          <button type="button" role="menuitem" title="导入配方" onClick={()=>run(onImportPreset)}>
            <Upload size={15} aria-hidden="true"/><span>导入配方（JSON）</span>
          </button>
    </>}
  </Menu>;
}

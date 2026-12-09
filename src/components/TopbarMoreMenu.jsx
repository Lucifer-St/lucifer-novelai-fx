import {useEffect,useRef,useState} from 'react';
import {BookOpen,Bot,Download,Keyboard,MoreHorizontal,RefreshCw,RotateCcw,Upload} from 'lucide-react';
import './topbar-more.css';

export default function TopbarMoreMenu({
  page,
  comparisonBusy,
  onGlossary,
  onAgent,
  onShortcuts,
  onResetLayout,
  onResetParams,
  onExportPreset,
  onImportPreset,
}){
  const [open,setOpen]=useState(false);
  const host=useRef(null);
  const trigger=useRef(null);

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

  function run(action){
    setOpen(false);
    action?.();
  }

  return (
    <div className="topbar-more" ref={host}>
      <button
        type="button"
        ref={trigger}
        className={`topbar-more-trigger${open?' is-open':''}`}
        aria-label="更多工具"
        aria-haspopup="menu"
        aria-expanded={open}
        title="更多工具：词典、MCP、布局与配方导入导出"
        onClick={()=>setOpen(v=>!v)}
      >
        <MoreHorizontal size={17} aria-hidden="true"/>
        <span>更多</span>
      </button>
      {open&&(
        <div className="topbar-more-menu" role="menu" aria-label="更多工作台工具">
          <button type="button" role="menuitem" onClick={()=>run(onGlossary)}>
            <BookOpen size={15} aria-hidden="true"/><span>中文词典</span>
          </button>
          <button type="button" role="menuitem" onClick={()=>run(onAgent)}>
            <Bot size={15} aria-hidden="true"/><span>Agent / MCP 配置助手</span>
          </button>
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
        </div>
      )}
    </div>
  );
}

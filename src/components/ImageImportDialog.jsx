import {InspectorBar,InspectorStrip,ImageComparison,letter} from './ImageInspection';
import { useEffect, useId, useRef, useState } from "react";
import {loadImportOptions,storeImportOptions,availableImportOptions} from '../lib/import-options.mjs';
import {
  AlertCircle,
  ArrowDownToLine,
  FileImage,
  ImagePlus,
  ScanLine,
  Crosshair,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  X,
} from "lucide-react";

const GROUPS = [
  ["prompt", "正面提示词", "Prompt"],
  ["negative", "负面提示词", "Undesired Content"],
  ["characters", "角色与位置", "Characters"],
  ["settings", "生成设置与扩展参数", "Settings"],
  ["seed", "种子", "Seed"],
];

const NON_SETTINGS = new Set([
  "prompt",
  "input",
  "negative_prompt",
  "uc",
  "seed",
  "v4_prompt",
  "v4_negative_prompt",
  "image",
  "mask",
]);

function settingsPreview(parameters = {}) {
  return Object.fromEntries(
    Object.entries(parameters).filter(
      ([key]) =>
        !NON_SETTINGS.has(key) &&
        !/^(reference_|director_reference_)/.test(key),
    ),
  );
}

function displayValue(value) {
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2) ?? "";
}

function groupPreview(group, metadata) {
  const parameters = metadata.parameters || {};
  const body = metadata.payload?.novelai?.body || {};
  switch (group) {
    case "prompt":
      return (
        metadata.prompt ??
        parameters.v4_prompt?.caption?.base_caption ??
        body.input ??
        parameters.prompt ??
        ""
      );
    case "negative":
      return (
        metadata.negative ??
        parameters.v4_negative_prompt?.caption?.base_caption ??
        parameters.negative_prompt ??
        parameters.uc ??
        ""
      );
    case "characters":
      return {
        positive:
          parameters.v4_prompt?.caption?.char_captions ||
          metadata.characters ||
          [],
        negative: parameters.v4_negative_prompt?.caption?.char_captions || [],
        use_coords: parameters.v4_prompt?.use_coords ?? false,
      };
    case "settings":
      return settingsPreview(parameters);
    case "seed":
      return metadata.seed ?? parameters.seed;
    default:
      return "";
  }
}

export default function ImageImportDialog({
  candidate,
  inspector,
  onClose,
  onApply,
  onUseImage,
  onUseReference,
}) {
  const dialogRef = useRef(null);
  const isOpen = !!candidate;
  const titleId = useId();
  const [selected, setSelected] = useState(loadImportOptions);
  const [referenceBusy,setReferenceBusy]=useState(false);
  const [referenceError,setReferenceError]=useState('');
  async function addReference(){
    setReferenceBusy(true);
    setReferenceError('');
    try{await onUseReference(candidate);}
    catch(error){setReferenceError(error.message);}
    finally{setReferenceBusy(false);}
  }
  const [options,setOptions]=useState({baseId:null,all:false,mode:'tags'});
  const activeIndex=inspector.items.findIndex(item=>item.id===candidate?.id);
  function step(delta){
    const index=(activeIndex+delta+inspector.items.length)%inspector.items.length;
    inspector.select(inspector.items[index].id,inspector.mode);
  }
  const comparing=inspector.mode==='compare';
  const rawView=inspector.mode==='raw';
  useEffect(()=>{
    setReferenceError('');
    dialogRef.current?.querySelectorAll('.image-import-options,.inspect-comparison,.image-import-body').forEach(el=>{el.scrollTop=0;});
  },[candidate?.id,inspector.mode]);
  const metadata = candidate?.metadata;
  const available = metadata?.available || {};
  const loading = !!candidate?.loading;
  const hasImportable = GROUPS.some(([key]) => !!available[key]);
  const canApply =
    !loading &&
    !candidate?.error &&
    GROUPS.some(([key]) => available[key] && selected[key]);
  const sourceModel =
    metadata?.sourceModel ||
    metadata?.payload?.model ||
    metadata?.payload?.novelai?.body?.model;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const previousFocus = document.activeElement;
    if (!dialog.open) {
      dialog.showModal();
      dialog.querySelector('h2')?.focus({preventScroll:true});
    }
    return () => {
      if (dialog.open) dialog.close();
      if (previousFocus?.isConnected)
        previousFocus.focus({ preventScroll: true });
    };
  }, [isOpen]);

  if (!candidate) return null;

  function updateSelection(key, checked) {
    const next={...selected,[key]:checked};setSelected(next);storeImportOptions(next);
  }

  function closeOnBackdrop(event) {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      className={'image-import-dialog inspect-dialog'+(comparing?' inspecting-many':'')}
      data-local-image-drop=""
      onDragOver={event=>event.preventDefault()}
      onDrop={event=>{event.preventDefault();event.stopPropagation();inspector.files(event.dataTransfer.files);}}
      onPaste={event=>{
        const images=Array.from(event.clipboardData.files).filter(file=>file.type.startsWith('image/'));
        if(images.length){event.preventDefault();event.stopPropagation();inspector.files(images);}
      }}
      onKeyDown={event=>{
        if(comparing||inspector.items.length<2||event.target.closest('input,select,textarea,pre')||event.metaKey||event.ctrlKey||event.altKey)return;
        if(['ArrowLeft','ArrowRight'].includes(event.key)){
          event.preventDefault();
          event.stopPropagation();
          step(event.key==='ArrowLeft'?-1:1);
        }
      }}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={closeOnBackdrop}
    >
      <header className="image-import-header">
        <h2 id={titleId} className="inspect-dialog-title" tabIndex={-1}><ScanLine size={23} strokeWidth={2.1}/>从图片继续创作</h2>
        <InspectorBar inspector={inspector}/>
        <button
          type="button"
          className="icon-button"
          aria-label="关闭图片导入"
          title="关闭"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>

      {inspector.warning&&<p role="status" className="inspect-warning">{inspector.warning}</p>}
      {comparing?<ImageComparison inspector={inspector} options={options} setOptions={setOptions}/>:<div className="image-import-body">
        <figure className="image-import-preview">
          <div className="inspect-focus">
            {candidate.dataURL?<><img className="inspect-wash" src={candidate.preview||candidate.dataURL} alt="" draggable={false}/>
              <img className="inspect-main-image" src={candidate.dataURL} alt="准备导入的图片" /></>:<FileImage size={40}/>}
            {inspector.items.length>1&&<>
              <button type="button" aria-label="上一张图片" onClick={()=>step(-1)}><ChevronLeft size={20}/></button>
              <button type="button" aria-label="下一张图片" onClick={()=>step(1)}><ChevronRight size={20}/></button>
            </>}
          </div>
          <figcaption>
            <strong>{letter(activeIndex)} · {candidate.name || metadata?.filename || "导入图片"}</strong>
            {candidate.width&&<span>{candidate.width} × {candidate.height} · {Math.ceil(candidate.size/1024)} KB</span>}
          </figcaption>
          {inspector.items.length>1&&<InspectorStrip inspector={inspector}/>}
        </figure>

        <div className="image-import-options" aria-busy={loading}>
          {loading ? (
            <p role="status">正在读取图片元数据…</p>
          ) : candidate.error ? (
            <div className="import-notice" role="alert">
              <AlertCircle size={18} />
              <p>
                {candidate.error}
                <br />
                {candidate.dataURL?"仍可将图片用作图生图。":"可以移除此项并继续查看其他图片。"}
              </p>
            </div>
          ) : rawView ? (
            <div className="inspect-raw">
             <h3>原始元数据</h3>
             {metadata?.raw&&Object.keys(metadata.raw).length
              ?<pre>{displayValue(metadata.raw)}</pre>
              :<p>没有可展示的原始元数据。</p>}
            </div>
          ) : !hasImportable ? (
            <div className="import-empty">
              <FileImage size={28} />
              <h3>这张图片没有可导入的生成参数</h3>
              <p>
                图片可能没有保存元数据，或元数据已在转存时被移除。无法仅凭画面还原原始提示词和设置。
              </p>
              <p>你仍可以将它用作图生图的原图。</p>
            </div>
          ) : (
            <>
              <div className="inspect-overview">
                <h3>选择要导入的内容</h3>
                <span>{metadata.format||'图片元数据'}</span>
              </div>
              <div className="inspect-source">{sourceModel} {metadata.source&&<small>{metadata.source}</small>}</div>
              <div className="import-group-list">
                {GROUPS.map(([key, label, english]) => (
                  <section
                    className={`import-group${available[key] ? "" : " unavailable"}`}
                    key={key}
                  >
                    <label className="import-group-label">
                      <input
                        type="checkbox"
                        checked={!!selected[key] && !!available[key]}
                        disabled={!available[key]}
                        onChange={(event) =>
                          updateSelection(key, event.target.checked)
                        }
                      />
                      <span>
                        {label}
                        <small>{english}</small>
                      </span>
                      {!available[key] && <em>图片中未记录</em>}
                    </label>
                    {available[key]&&(
                      key==='settings'||key==='characters'?<>
                        {key==='settings'&&<div className="inspect-facts">{[
                          metadata.parameters?.width&&metadata.parameters?.height?metadata.parameters.width+' × '+metadata.parameters.height:null,
                          metadata.parameters?.steps!=null?metadata.parameters.steps+' 步':null,
                          metadata.parameters?.scale!=null?'CFG '+metadata.parameters.scale:null,metadata.parameters?.sampler,
                          metadata.parameters?.noise_schedule
                        ].filter(Boolean).map((text,i)=><span key={i}>{text}</span>)}</div>}
                        <details className="import-group-preview">
                          <summary>{key==='settings'?'查看完整设置':'查看角色与坐标'}</summary>
                          <pre>{displayValue(groupPreview(key,metadata))}</pre>
                        </details>
                      </>:<div className={key==='prompt'?'inspect-summary':'inspect-value'}>{displayValue(groupPreview(key,metadata))||'（已记录为空）'}</div>
                    )}
                  </section>
                ))}
              </div>

              <label className="toggle import-append">
                <input
                  type="checkbox"
                  checked={!!selected.append}
                  onChange={(event) =>
                    updateSelection("append", event.target.checked)
                  }
                />
                <span>
                  追加提示词与角色
                  <small>
                    勾选时保留已有内容；生成设置与种子始终按所选内容替换。
                  </small>
                </span>
              </label>
            </>
          )}

          {!rawView && metadata?.warnings?.length > 0 && (
            <ul className="import-warnings">
              {metadata.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          )}
          {referenceError&&<p className="field-error" role="alert">{referenceError}</p>}
        </div>
      </div>}

      <footer className="image-import-footer">
        <div className="inspect-other">
          {comparing?<span><ShieldCheck size={15}/>仅本机读取，刷新页面清空暂存</span>:<>
            <button type="button" disabled={!candidate.dataURL||loading} onClick={()=>onUseImage(candidate)}>
             <ImagePlus size={16}/>仅用作图生图
            </button>
            {onUseReference&&<button type="button" disabled={!candidate.dataURL||loading||referenceBusy} onClick={addReference}>
              <Crosshair size={16}/>{referenceBusy?'正在准备参考图…':'设为精准参考'}
            </button>}
          </>}
        </div>
        <div>
          <button type="button" onClick={onClose}>
            取消
          </button>
          {comparing||rawView?<button type="button" className="primary" onClick={()=>inspector.modeChange('single')}>
            查看 {letter(activeIndex)} 的导入选项
          </button>:<button
            type="button"
            className="primary"
            disabled={!canApply}
            onClick={() => onApply(availableImportOptions(selected,available))}
          >
            <ArrowDownToLine size={16} /> 导入所选参数
          </button>}
        </div>
      </footer>
    </dialog>
  );
}

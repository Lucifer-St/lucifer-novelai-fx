import { isAndroid, saveBlob } from "../lib/platform.mjs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, GripVertical, ShieldCheck, X } from "lucide-react";
import { prepareShareExport } from "../lib/share-export.mjs";
import "./share-export.css";

const shielded = () => document.documentElement.dataset.fxShield === "on";

export default function ShareExport({ image, images, label, className, disabled }) {
  const [request, setRequest] = useState(null);
  const batch = Array.isArray(images);
  const blocked = disabled || !(batch ? images.length : image);
  useEffect(() => {
    if (blocked) setRequest(null);
  }, [blocked]);
  function open() {
    if (!blocked && !shielded()) setRequest(batch ? images.slice() : image);
  }
  return <>
    <button type="button" className={className} disabled={blocked}
      onClick={open} title="先在本机检查去参数副本，不会上传或发布">
      <ShieldCheck size={14} />
      <span>{label || (batch ? "对外图片包" : "导出分享副本")}</span>
    </button>
    {request && !blocked && createPortal(<SharePreview targets={request} onClose={() => setRequest(null)} />, document.body)}
  </>;
}

function SharePreview({ targets, onClose }) {
  const dialog = useRef(null);
  const [result, setResult] = useState(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const batch = Array.isArray(targets);
  const title = batch ? "对外图片包" : "导出分享副本";

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let url;
    prepareShareExport(targets, { signal, onProgress: setProgress })
      .then(({ file, previews }) => {
        if (signal.aborted) return;
        url = URL.createObjectURL(file);
        setResult({ file, previews, url });
      })
      .catch(err => {
        if (!signal.aborted) setError(err.message || "图片读取或检查失败。");
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [targets]);

  function drag(event) {
    event.stopPropagation();
    const transfer = event.dataTransfer;
    if (!result || shielded() || !transfer) return event.preventDefault();
    try {
      transfer.items.clear();
      transfer.items.add(result.file);
      transfer.setData("DownloadURL", `${result.file.type}:${result.file.name}:${result.url}`);
      transfer.effectAllowed = "copy";
    } catch {
      event.preventDefault();
      setError("浏览器不支持拖出文件，请使用下载。");
    }
  }

  return <dialog ref={dialog} className="share-export-dialog" aria-label={title} data-local-image-drop="share"
    onCancel={event => { event.preventDefault(); event.stopPropagation(); onClose(); }}
    onDragEnter={event => event.stopPropagation()}
    onDragOver={event => { event.preventDefault(); event.stopPropagation(); }}
    onDrop={event => { event.preventDefault(); event.stopPropagation(); }}>
    <header>
      <h2>{title}</h2>
      <button type="button" onClick={onClose} aria-label="关闭分享预览"><X size={18} /></button>
    </header>
    <div className="share-export-body">
      {result ? <>
        <div className={batch ? "share-export-grid" : "share-export-single"}>
          {result.previews.map(({ name, width, height, thumbnail }) =>
            <figure key={name}>
              <img src={thumbnail || result.url} alt={name} draggable={false} />
              <figcaption>{name} · {width} × {height}</figcaption>
            </figure>)}
        </div>
        <p role="status"><ShieldCheck size={16} /> {batch ? `${result.previews.length} 张 PNG 和 ZIP 清单已核验` : "PNG 已核验"} · 已去参数并检查已知隐写</p>
        <p>{batch && "压缩包只含按序命名的图片。"}{targets.render ? targets.description : "未额外裁剪或打码。"}画面中的文字和水印仍会保留。</p>
        <p>保存到浏览器下载目录或按提示选择位置。原图不变，不会自动上传。</p>
      </> : !error && <p role="status">正在本机生成并检查分享副本…{batch && ` ${progress} / ${targets.length}`}</p>}
      {error && <p role="alert">{error}{!result && " 已停止导出，原图未改动。"}</p>}
    </div>
    <footer>
      {!batch && <button type="button" disabled={!result} draggable={!!result} onDragStart={drag}
        title="拖到支持文件的应用。若不支持，请下载后再使用。">
        <GripVertical size={16} /> 拖出分享副本
      </button>}
      {result ? <a className="button primary" href={result.url} download={result.file.name} draggable={false}
        onClick={event => {
          if (shielded()) return event.preventDefault();
          if (isAndroid()) {
            event.preventDefault();
            saveBlob(result.file, result.file.name).catch(err => setError(err.message || "保存失败。"));
          }
        }}>
        <Download size={16} /> 下载 {result.file.name}
      </a> : <button type="button" disabled>下载{batch ? " ZIP" : "分享副本"}</button>}
    </footer>
  </dialog>;
}

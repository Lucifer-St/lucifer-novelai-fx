import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Eraser,
  FlipHorizontal,
  Paintbrush,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { loadImage } from "../lib/image.mjs";
import "./mask-editor.css";

const MAX_UNDO_STEPS = 20;
const MIN_BRUSH = 1;
const MAX_BRUSH = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const clampBrush = (value) => Math.max(MIN_BRUSH, Math.min(MAX_BRUSH, Math.round(value)));
const clampZoom = (value) => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value));

// Shortcuts never fire while typing: text inputs, textareas, selects and editable regions keep native keys (including Ctrl+Z).
export function maskShortcutAllowed(target) {
  if (!target || !target.closest) return true;
  if (target.closest('textarea,select,[contenteditable=""],[contenteditable="true"],[role="textbox"]')) return false;
  const input = target.closest("input");
  return !input || ["range", "checkbox", "radio", "button"].includes(input.type);
}

export function nextBrushSize(size, direction) {
  const step = Math.max(1, Math.round(size * 0.15));
  return clampBrush(size + direction * step);
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function targetDimension(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 1024;
}

export default function MaskEditor({ image, mask, onChange, width, height, handTool = false, overlayOpacity = 0.56, preview, locked = false }) {
  const sizeId = useId();
  const canvasRef = useRef(null);
  const paintRef = useRef(null);
  const overlayRef = useRef(null);
  const sourceRef = useRef(null);
  const strokeRef = useRef(null);
  const historyRef = useRef([]);
  const lastEmittedRef = useRef(undefined);
  const previousInputsRef = useRef(null);
  const changeRef = useRef(onChange);
  const operationRef = useRef(0);
  const [brush, setBrush] = useState(48);
  const [erasing, setErasing] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const editorRef = useRef(null);
  const wrapRef = useRef(null);
  const hoverRef = useRef(false);
  const panRef = useRef(null);
  const spaceRef = useRef(false);
  const zoomAnchorRef = useRef(null);
  const actionsRef = useRef({});
  const opacityRef = useRef(overlayOpacity);
  opacityRef.current = overlayOpacity;
  const targetWidth = targetDimension(width);
  const targetHeight = targetDimension(height);
  changeRef.current = onChange;

  const render = useCallback(() => {
    const canvas = canvasRef.current;
    const paint = paintRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !paint || !overlay) return;
    const context = canvas.getContext("2d");
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#10121b";
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (sourceRef.current)
      context.drawImage(sourceRef.current, 0, 0, canvas.width, canvas.height);
    const tint = overlay.getContext("2d");
    tint.clearRect(0, 0, overlay.width, overlay.height);
    tint.globalCompositeOperation = "source-over";
    tint.drawImage(paint, 0, 0);
    tint.globalCompositeOperation = "source-in";
    tint.fillStyle = "#ba9aff";
    tint.fillRect(0, 0, overlay.width, overlay.height);
    tint.globalCompositeOperation = "source-over";
    context.globalAlpha = opacityRef.current;
    context.drawImage(overlay, 0, 0);
    context.globalAlpha = 1;
  }, []);

  const publish = useCallback(() => {
    const paint = paintRef.current;
    if (!paint) return;
    const exported = makeCanvas(paint.width, paint.height);
    const context = exported.getContext("2d");
    context.fillStyle = "#000";
    context.fillRect(0, 0, exported.width, exported.height);
    context.drawImage(paint, 0, 0);
    const pixels = context.getImageData(0, 0, paint.width, paint.height).data;
    let painted = false;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] > 127) { painted = true; break; }
    }
    const dataURL = painted ? exported.toDataURL("image/png") : "";
    lastEmittedRef.current = dataURL;
    changeRef.current(dataURL);
  }, []);

  useEffect(() => {
    const previous = previousInputsRef.current;
    const sourceChanged =
      !previous ||
      previous.image !== image ||
      previous.width !== targetWidth ||
      previous.height !== targetHeight;
    previousInputsRef.current = {
      image,
      width: targetWidth,
      height: targetHeight,
    };
    // Publishing a completed stroke must not reset its canvas or undo history.
    if (
      !sourceChanged &&
      lastEmittedRef.current !== undefined &&
      mask === lastEmittedRef.current
    )
      return;
    const operation = ++operationRef.current;
    let cancelled = false;
    strokeRef.current = null;
    setReady(false);
    setError("");
    historyRef.current = [];
    setUndoCount(0);
    sourceRef.current = null;
    paintRef.current = makeCanvas(targetWidth, targetHeight);
    overlayRef.current = makeCanvas(targetWidth, targetHeight);
    render();

    async function initialize() {
      try {
        const [source, incoming] = await Promise.all([
          image ? loadImage(image) : null,
          mask ? loadImage(mask) : null,
        ]);
        if (cancelled || operation !== operationRef.current) return;
        sourceRef.current = source;
        const paint = paintRef.current;
        if (incoming) {
          const context = paint.getContext("2d", { willReadFrequently: true });
          context.drawImage(incoming, 0, 0, targetWidth, targetHeight);
          const pixels = context.getImageData(0, 0, targetWidth, targetHeight);
          for (let index = 0; index < pixels.data.length; index += 4) {
            const luminance =
              (pixels.data[index] +
                pixels.data[index + 1] +
                pixels.data[index + 2]) /
              3;
            pixels.data[index + 3] = Math.round(
              (luminance * pixels.data[index + 3]) / 255,
            );
            pixels.data[index] = 255;
            pixels.data[index + 1] = 255;
            pixels.data[index + 2] = 255;
          }
          context.putImageData(pixels, 0, 0);
        }
        render();
        setReady(Boolean(source));
        // Resizing an existing mask must also resize its submitted PNG.
        if (
          incoming &&
          (incoming.naturalWidth !== targetWidth ||
            incoming.naturalHeight !== targetHeight)
        )
          publish();
      } catch (cause) {
        if (!cancelled && operation === operationRef.current)
          setError(cause.message || "无法载入蒙版。");
      }
    }
    initialize();
    return () => {
      cancelled = true;
    };
  }, [image, mask, targetWidth, targetHeight, render, publish]);

  function remember() {
    historyRef.current.push(paintRef.current.toDataURL("image/png"));
    if (historyRef.current.length > MAX_UNDO_STEPS) historyRef.current.shift();
    setUndoCount(historyRef.current.length);
  }

  function pointerPosition(event) {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * targetWidth) / rect.width,
      y: ((event.clientY - rect.top) * targetHeight) / rect.height,
    };
  }

  function draw(from, to) {
    const context = paintRef.current.getContext("2d");
    context.globalCompositeOperation = erasing
      ? "destination-out"
      : "source-over";
    context.fillStyle = "#fff";
    context.strokeStyle = "#fff";
    context.lineCap = "round";
    context.lineJoin = "round";
    context.lineWidth = brush;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
    context.beginPath();
    context.arc(to.x, to.y, brush / 2, 0, Math.PI * 2);
    context.fill();
    context.globalCompositeOperation = "source-over";
    render();
  }

  function startStroke(event) {
    if (
      locked || preview || !ready ||
      strokeRef.current ||
      (event.pointerType === "mouse" && event.button !== 0)
    )
      return;
    event.preventDefault();
    remember();
    const position = pointerPosition(event);
    strokeRef.current = { ...position, pointerId: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    draw(position, position);
  }

  function moveStroke(event) {
    const previous = strokeRef.current;
    if (!previous || previous.pointerId !== event.pointerId) return;
    event.preventDefault();
    const position = pointerPosition(event);
    draw(previous, position);
    strokeRef.current = { ...position, pointerId: event.pointerId };
  }

  function finishStroke(event) {
    if (strokeRef.current?.pointerId !== event.pointerId) return;
    strokeRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    publish();
  }

  function clearMask() {
    remember();
    const paint = paintRef.current;
    paint.getContext("2d").clearRect(0, 0, paint.width, paint.height);
    render();
    publish();
  }

  function invertMask() {
    remember();
    const paint = paintRef.current;
    const context = paint.getContext("2d");
    context.globalCompositeOperation = "xor";
    context.fillStyle = "#fff";
    context.fillRect(0, 0, paint.width, paint.height);
    context.globalCompositeOperation = "source-over";
    render();
    publish();
  }

  async function undo() {
    const previous = historyRef.current.pop();
    if (!previous) return;
    const operation = ++operationRef.current;
    setReady(false);
    try {
      const restored = await loadImage(previous);
      if (operation !== operationRef.current) return;
      const paint = paintRef.current;
      const context = paint.getContext("2d");
      context.clearRect(0, 0, paint.width, paint.height);
      context.drawImage(restored, 0, 0, paint.width, paint.height);
      setUndoCount(historyRef.current.length);
      render();
      publish();
    } catch (cause) {
      setError(cause.message || "撤销失败。");
    } finally {
      if (operation === operationRef.current)
        setReady(Boolean(sourceRef.current));
    }
  }

  function changeZoom(next, anchor) {
    const wrap = wrapRef.current;
    const value = clampZoom(Math.round(next * 100) / 100);
    if (!wrap || value === zoom) return;
    const rect = wrap.getBoundingClientRect();
    const point = anchor
      ? { x: anchor.clientX - rect.left, y: anchor.clientY - rect.top }
      : { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 };
    zoomAnchorRef.current = {
      point,
      ratio: value / zoom,
      left: wrap.scrollLeft,
      top: wrap.scrollTop,
    };
    setZoom(value);
  }

  // Keep the image point under the cursor (or the centre) fixed while zooming.
  useLayoutEffect(() => {
    const anchor = zoomAnchorRef.current;
    const wrap = wrapRef.current;
    zoomAnchorRef.current = null;
    if (!anchor || !wrap) return;
    wrap.scrollLeft = (anchor.left + anchor.point.x) * anchor.ratio - anchor.point.x;
    wrap.scrollTop = (anchor.top + anchor.point.y) * anchor.ratio - anchor.point.y;
    setCursor(null);
  }, [zoom]);

  // Overlay opacity is display-only; it never changes the exported mask.
  useEffect(() => {
    render();
  }, [overlayOpacity, render]);

  actionsRef.current = { brush, zoom, undoCount, ready, undo, changeZoom };

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    // Plain wheel zooms around the pointer (Ctrl/⌘+wheel keeps working); only over the mask canvas.
    const wheel = (event) => {
      if (!event.deltaY) return;
      event.preventDefault();
      const { zoom: current, changeZoom: apply } = actionsRef.current;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
      apply(current * Math.exp(Math.max(-0.5, Math.min(0.5, -event.deltaY * unit * 0.0025))), event);
    };
    wrap.addEventListener("wheel", wheel, { passive: false });
    return () => wrap.removeEventListener("wheel", wheel);
  }, []);

  useEffect(() => {
    const active = (event) => {
      const editor = editorRef.current;
      if (!editor || editor.dataset.readonly === 'true') return false;
      if (!hoverRef.current && !editor.contains(document.activeElement)) return false;
      const dialog = document.querySelector("dialog[open]");
      if (dialog && !dialog.contains(editor)) return false;
      return maskShortcutAllowed(event.target);
    };
    const down = (event) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      if (!active(event)) return;
      const { brush: size, undoCount: undoable, ready: canEdit, undo: runUndo } = actionsRef.current;
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (modifier && !event.altKey && !event.shiftKey && key === "z") {
        event.preventDefault();
        if (undoable && canEdit) runUndo();
        return;
      }
      if (modifier || event.altKey) return;
      if (event.key === "[" || event.key === "]") {
        event.preventDefault();
        setBrush(nextBrushSize(size, event.key === "]" ? 1 : -1));
      } else if (key === "b") {
        event.preventDefault();
        setErasing(false);
      } else if (key === "e") {
        event.preventDefault();
        setErasing(true);
      } else if (event.code === "Space" || event.key === " ") {
        if (!hoverRef.current && !spaceRef.current) return;
        if (event.target.closest?.('input[type="range"]')) return;
        event.preventDefault();
        if (!spaceRef.current) {
          spaceRef.current = true;
          setSpaceHeld(true);
        }
      }
    };
    const up = (event) => {
      if ((event.code === "Space" || event.key === " ") && spaceRef.current) {
        event.preventDefault();
        spaceRef.current = false;
        setSpaceHeld(false);
      }
    };
    const reset = () => {
      spaceRef.current = false;
      setSpaceHeld(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, []);

  function trackCursor(event) {
    if (event.pointerType && event.pointerType !== "mouse" && event.pointerType !== "pen") {
      setCursor(null);
      return;
    }
    const rect = canvasRef.current.getBoundingClientRect();
    setCursor({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      ratio: rect.width / targetWidth,
    });
  }

  function startPan(event) {
    const wrap = wrapRef.current;
    if (!wrap) return false;
    const middle = event.pointerType === "mouse" && event.button === 1;
    if (!middle && !((spaceHeld || handTool || preview) && event.button === 0)) return false;
    event.preventDefault();
    wrap.setPointerCapture(event.pointerId);
    panRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: wrap.scrollLeft,
      top: wrap.scrollTop,
    };
    setPanning(true);
    return true;
  }

  function movePan(event) {
    const pan = panRef.current;
    const wrap = wrapRef.current;
    if (!pan || pan.id !== event.pointerId || !wrap) return false;
    wrap.scrollLeft = pan.left - (event.clientX - pan.x);
    wrap.scrollTop = pan.top - (event.clientY - pan.y);
    return true;
  }

  function endPan(event) {
    if (panRef.current?.id !== event.pointerId) return;
    panRef.current = null;
    setPanning(false);
  }

  const cursorSize = cursor ? Math.max(2, brush * cursor.ratio) : 0;
  const zoomPercent = Math.round(zoom * 100);

  return (
    <div className="mask-editor" ref={editorRef} data-readonly={Boolean(locked || preview)}>
      {preview ? preview.controls : <div className="mask-toolbar" aria-label="蒙版工具" inert={locked}>
        <button
          type="button"
          className={`mask-tool${!erasing ? " active" : ""}`}
          aria-pressed={!erasing}
          title="画笔（B）"
          aria-keyshortcuts="B"
          onClick={() => setErasing(false)}
        >
          <Paintbrush size={15} />
          画笔
        </button>
        <button
          type="button"
          className={`mask-tool${erasing ? " active" : ""}`}
          aria-pressed={erasing}
          title="橡皮（E）"
          aria-keyshortcuts="E"
          onClick={() => setErasing(true)}
        >
          <Eraser size={15} />
          橡皮
        </button>
        <button
          type="button"
          className="mask-tool"
          disabled={!ready || !undoCount}
          onClick={undo}
          title="撤销最近一次修改（Ctrl+Z）"
          aria-keyshortcuts="Control+Z"
        >
          <RotateCcw size={15} />
          撤销
        </button>
        <button
          type="button"
          className="mask-tool"
          disabled={!ready}
          onClick={invertMask}
        >
          <FlipHorizontal size={15} />
          反选
        </button>
        <button
          type="button"
          className="mask-tool"
          disabled={!ready}
          onClick={clearMask}
        >
          <Trash2 size={15} />
          清空
        </button>
      </div>}
      <div className="mask-brush-control">
        <label htmlFor={sizeId}>笔刷大小</label>
        <input
          id={sizeId}
          type="range"
          min={MIN_BRUSH}
          max={MAX_BRUSH}
          value={brush}
          aria-keyshortcuts="[ ]"
          title="[ 缩小 · ] 放大"
          onChange={(event) => setBrush(Number(event.target.value))}
        />
        <output htmlFor={sizeId}>{brush} px</output>
        <div className="mask-zoom-control" role="group" aria-label="蒙版画布缩放">
          <button
            type="button"
            className="mask-tool"
            aria-label="缩小蒙版画布"
            title="缩小（滚轮）"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => changeZoom(zoom / 1.5)}
          >
            <ZoomOut size={14} />
          </button>
          <output aria-label="蒙版画布缩放比例">{zoomPercent}%</output>
          <button
            type="button"
            className="mask-tool"
            aria-label="放大蒙版画布"
            title="放大（滚轮）"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => changeZoom(zoom * 1.5)}
          >
            <ZoomIn size={14} />
          </button>
          <button
            type="button"
            className="mask-tool"
            disabled={zoom === MIN_ZOOM}
            onClick={() => changeZoom(MIN_ZOOM)}
          >
            适应
          </button>
        </div>
      </div>
      <div
        ref={wrapRef}
        className={`mask-canvas-wrap${zoom > 1 ? " is-zoomed" : ""}${spaceHeld || handTool ? " is-space-pan" : ""}${panning ? " is-panning" : ""}`}
        style={{
          position: "relative",
          aspectRatio: `${targetWidth} / ${targetHeight}`,
        }}
        onPointerEnter={() => {
          hoverRef.current = true;
        }}
        onPointerLeave={() => {
          hoverRef.current = false;
          setCursor(null);
        }}
        onPointerDownCapture={(event) => {
          if (startPan(event)) event.stopPropagation();
        }}
        onPointerMove={(event) => {
          if (movePan(event)) setCursor(null);
        }}
        onPointerUp={endPan}
        onPointerCancel={endPan}
        onLostPointerCapture={endPan}
        onAuxClick={(event) => {
          if (event.button === 1) event.preventDefault();
        }}
      >
        <div
          className="mask-canvas-stage"
          style={{
            position: "relative",
            width: `${zoom * 100}%`,
            aspectRatio: `${targetWidth} / ${targetHeight}`,
          }}
        >
        <canvas
          ref={canvasRef}
          width={targetWidth}
          height={targetHeight}
          role="img"
          aria-hidden={preview ? true : undefined}
          aria-label="局部重绘蒙版画布，紫色区域将被重新生成"
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            touchAction: "none",
            cursor: !ready ? "default" : spaceHeld || handTool || panning ? undefined : cursor ? "none" : "crosshair",
          }}
          onPointerDown={startStroke}
          onPointerMove={(event) => {
            trackCursor(event);
            moveStroke(event);
          }}
          onPointerLeave={() => setCursor(null)}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
          onLostPointerCapture={finishStroke}
        />
        {preview && <img className="pe-inpaint-preview" src={preview.url} alt={preview.label} draggable={false} />}
        {!preview && !locked && ready && cursor && !spaceHeld && !handTool && !panning && (
          <span
            className={`mask-brush-cursor${erasing ? " is-eraser" : ""}`}
            aria-hidden="true"
            style={{
              left: cursor.x,
              top: cursor.y,
              width: cursorSize,
              height: cursorSize,
            }}
          />
        )}
        </div>
        {!image && (
          <span
            className="mask-placeholder"
            style={{
              position: "absolute",
              inset: 0,
              display: "grid",
              placeItems: "center",
              pointerEvents: "none",
            }}
          >
            请先上传需要重绘的原图
          </span>
        )}
      </div>
      <p className="field-help">
        紫色区域将重新生成。原图按 {targetWidth} × {targetHeight}{" "}
        对齐；导出蒙版为同尺寸 PNG，白色为重绘区域，黑色为保留区域。
      </p>
      <p className="field-help">
        支持鼠标、触控笔和触屏绘制；撤销保留最近 {MAX_UNDO_STEPS} 步。
        快捷键（鼠标在画布上或焦点在蒙版工具内）：[ / ] 调笔刷，B 画笔，E 橡皮，Ctrl+Z 撤销，滚轮缩放，按住空格或中键拖动平移。
      </p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

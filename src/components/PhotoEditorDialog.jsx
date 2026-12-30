import { saveBlob } from "../lib/platform.mjs";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  SlidersHorizontal,
  Crop,
  Eraser,
  Type,
  Brush,
  Undo2,
  Redo2,
  Eye,
  Upload,
  Download,
  Save,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Sparkles,
  ImagePlus,
  Crosshair,
  CornerDownLeft,
  PenLine,
  Hand,
  Columns2,
  WandSparkles,
  Image as ImageIcon,
} from "lucide-react";
import FeatureDialog from "./FeatureDialog";
import ShareExport from "./ShareExport";
import MaskEditor from "./MaskEditor";
import { ActiveSliderContext, AdjustPanel, AnnotatePanel, CropPanel, EnhancePanel, InpaintPanel, MosaicPanel, TextPanel } from "./PhotoEditorInspector";
import { api } from "../lib/api.mjs";
import { resizeSource } from "../lib/image.mjs";
import { workshopPlan, workshopRequest } from "../lib/workshop-inpaint.mjs";
import InpaintActions from "./InpaintActions";
import * as E from "../lib/photo-editor-engine.mjs";
import "./photo-editor.css";
import "./photo-editor-wiring.css";

/**
 * Photo Editor ("修图工坊") — lazy-loaded local, non-destructive editor.
 *
 * Engine (src/lib/photo-editor-engine.mjs): adjustments with luminance curves, crop/rotate/flip,
 * independent erasable mosaic/blur/solid layer, draggable/scalable/rotatable text layers, undo/redo,
 * hold-to-compare and full-resolution local export with stealth stripping.
 *
 * Inpaint mask editing lives only here (the `inpaint` tab reuses MaskEditor on the baked edit).
 * Handoff callbacks fill local inputs. Only an explicit workshop run submits a generation job.
 * Save uses `POST /api/save-edited-image`, which writes a new file and never overwrites originals.
 * Drop/paste stay inside this dialog (`data-local-image-drop`), never the global metadata import.
 *
 * @typedef {Object} PhotoEditorSource
 * @property {string} [dataUrl]
 * @property {string} [url]
 * @property {number} [width]
 * @property {number} [height]
 * @property {string} [name]
 *
 * @typedef {Object} PhotoEditorProps
 * @property {PhotoEditorSource | null} [initialImage]
 * @property {boolean} [shareBlocked] The initial image is marked private in the picker.
 * @property {'adjust' | 'crop' | 'mosaic' | 'text' | 'annotate' | 'inpaint' | 'enhance'} [initialMode]
 * @property {string | null} [initialMask]
 * @property {{width:number,height:number} | null} [initialTarget] workbench width/height used while geometry is untouched
 * @property {() => void} onClose
 * @property {(result: { imageDataUrl: string, maskDataUrl: string, width: number, height: number, name?: string }) => void} [onApplyInpaint]
 * @property {(result: { imageDataUrl: string, width: number, height: number, name?: string }) => void} [onSendToImg2Img]
 * @property {(result: { imageDataUrl: string, width: number, height: number, name?: string }) => void | Promise<void>} [onSendToReference]
 * @property {(saved: { saved: boolean, savedName: string, savedPath: string, saveDirectory: string, bytes: number, mime: string }) => void} [onSavedToLibrary]
 */

export const PHOTO_EDITOR_MODES = Object.freeze([
  { id: "adjust", label: "调色光影", Icon: SlidersHorizontal },
  { id: "crop", label: "裁剪变换", Icon: Crop },
  { id: "mosaic", label: "打码马赛克", Icon: Eraser },
  { id: "text", label: "文字", Icon: Type },
  { id: "annotate", label: "标注画笔", Icon: PenLine },
  { id: "inpaint", label: "局部重绘", Icon: Brush },
  { id: "enhance", label: "画质增强", Icon: WandSparkles },
]);

export const PHOTO_EDITOR_ASPECT_PRESETS = E.CROP_ASPECT_PRESETS;

const ACCEPTED_TYPES = ["image/png", "image/jpeg", "image/webp"];
const INTERACTIVE_MAX_SIDE = 900;
const IDLE_MAX_SIDE = 1800;
const ZOOM_MIN = 0.05;
const ZOOM_MAX = 8;
const STAGE_PADDING = 44;
const MASK_PREVIEW_MAX_SIDE = 1600;
const MASK_CHROME_FALLBACK = 120;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const createCanvas = (width, height) => {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
};
let measureContext = null;
const getMeasureContext = () => (measureContext ||= createCanvas(1, 1).getContext("2d"));

function isTypingTarget(target) {
  return Boolean(
    target?.closest?.(
      'textarea, select, [contenteditable="true"], input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="color"]):not([type="button"])',
    ),
  );
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("无法读取导出的图片。"));
    reader.readAsDataURL(blob);
  });
}

function hasFiles(dataTransfer) {
  return Boolean(dataTransfer?.types && [...dataTransfer.types].includes("Files"));
}

function geometryPristine(geometry) {
  return !geometry.rotation && !geometry.flipH && !geometry.flipV && !geometry.crop;
}

/** NovelAI handoff size: the workbench target while geometry is untouched, otherwise the 64-aligned output size. */
export function handoffTargetFor(doc, targetHint) {
  if (geometryPristine(doc.geometry) && targetHint?.width > 0 && targetHint?.height > 0) {
    const hint = E.alignmentHint(targetHint.width, targetHint.height);
    return { width: hint.snappedWidth, height: hint.snappedHeight };
  }
  const size = E.outputSize(doc);
  const hint = E.alignmentHint(size.width, size.height);
  return { width: hint.snappedWidth, height: hint.snappedHeight };
}

function maskBasisFor(doc, target) {
  const g = doc.geometry;
  const crop = g.crop ? `${g.crop.x},${g.crop.y},${g.crop.width},${g.crop.height}` : "-";
  return `${g.rotation}|${g.flipH ? 1 : 0}|${g.flipV ? 1 : 0}|${crop}|${target.width}x${target.height}`;
}

function saveErrorMessage(err) {
  if (err?.status === 404 && err?.code === "not_found")
    return "当前运行的本地服务还没有加载「另存到保存目录」接口，需要重启一次 FX 服务后再试；可以先用「下载副本」。";
  return err?.message || "另存失败，原图未受影响。";
}

async function decodeImage(url) {
  const image = new Image();
  image.decoding = "async";
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error("图片无法解码，请换用 PNG / JPEG / WebP。");
  }
  if (!image.naturalWidth || !image.naturalHeight) throw new Error("图片尺寸为空，无法修图。");
  return image;
}

function normalizedCrop(rect, width, height) {
  if (!rect) return null;
  const clamped = E.clampCrop(rect, width, height, 1);
  return E.isFullCrop(clamped, width, height) ? null : clamped;
}

function rectFromOutputPoints(a, b, square, width, height) {
  let x0 = clamp(a[0], 0, width),
    y0 = clamp(a[1], 0, height),
    x1 = clamp(b[0], 0, width),
    y1 = clamp(b[1], 0, height);
  if (square) {
    const side = Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0));
    x1 = x0 + Math.sign(x1 - x0 || 1) * side;
    y1 = y0 + Math.sign(y1 - y0 || 1) * side;
  }
  return { x: Math.min(x0, x1), y: Math.min(y0, y1), width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) };
}

/** @param {PhotoEditorProps} props */
export default function PhotoEditorDialog({
  initialImage = null,
  shareBlocked = false,
  initialMode = "adjust",
  initialMask = null,
  initialTarget = null,
  initialPrompt = "",
  initialNegative = "",
  initialParams = null,
  workshop,
  onClose,
  onApplyEnhance,
  onApplyInpaint,
  onSendToImg2Img,
  onSendToReference,
  onSavedToLibrary,
}) {
  const [mode, setMode] = useState(PHOTO_EDITOR_MODES.some((item) => item.id === initialMode) ? initialMode : "adjust");
  const [format, setFormat] = useState("image/png");
  const [filename, setFilename] = useState(initialImage?.name || "");
  const [stripMetadata, setStripMetadata] = useState(true);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const [activeSliderId, setActiveSliderId] = useState(null);
  const sliderEscapeGuardRef = useRef(0);
  const handleDialogClose = useCallback(() => {
    if (sliderEscapeGuardRef.current > Date.now() || document.activeElement?.classList?.contains("pe-slider-num-input")) return;
    onClose?.();
  }, [onClose]);

  const [source, setSource] = useState(null); // { image, width, height, name, url, revoke }
  const [history, setHistory] = useState(null);
  const [pendingReplace, setPendingReplace] = useState(null);

  const [zoom, setZoom] = useState("fit");
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [interactive, setInteractive] = useState(false);
  const [compare, setCompare] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);

  const [aspectId, setAspectId] = useState("free");
  const [mosaicSettings, setMosaicSettings] = useState({ style: "pixelate", tool: "brush", color: "#111111", sizes: { pixelate: 20, blur: 16 } });
  const [brushSize, setBrushSize] = useState(48);
  const [liveOp, setLiveOp] = useState(null);
  const [marquee, setMarquee] = useState(null);
  const [cursor, setCursor] = useState(null);

  const [selectedTextId, setSelectedTextId] = useState(null);
  const [editingTextId, setEditingTextId] = useState(null);

  // v2: 手型工具、分屏对比、直方图与标注
  const [handTool, setHandTool] = useState(false);
  const [split, setSplit] = useState({ on: false, ratio: 0.5 });
  const [histogram, setHistogram] = useState(null);
  const [annotateSettings, setAnnotateSettings] = useState({ tool: "arrow", color: E.ANNOTATION_COLORS[0], width: null, opacity: 100 });
  const [liveNote, setLiveNote] = useState(null);
  const beforeCanvasRef = useRef(null);

  const [mask, setMask] = useState("");
  const [maskPreview, setMaskPreview] = useState("");
  const [result, setResult] = useState(null);
  const [view, setView] = useState("mask");
  const [runError, setRunError] = useState("");
  const [adoptedId, setAdoptedId] = useState(null);
  const job = workshop?.job;
  const running = ["submitting", "queued", "running", "stopping"].includes(job?.status);
  const locked = running || busy === "run" || busy === "adopt";
  const lastJob = useRef(null);
  useEffect(() => {
    if (!job || running || (job.id && lastJob.current === job.id)) return;
    lastJob.current = job.id;
    if (job.status === "success" && job.result?.images?.[0]?.url) {
      setResult(job.result);
      setView("result");
      setRunError(job.result.warnings?.join(" · ") || "");
    } else {
      const detail = job.error;
      setRunError([detail?.message || "未取得重绘结果，请先核对历史。",
        detail?.requestId, detail?.billingUnknown && "计费状态未确认，请勿重复提交。",
        detail?.recoveryId && "关闭工坊后可在主画布补存文件。"].filter(Boolean).join(" · "));
    }
  }, [job, running]);
  const [inpaintNotice, setInpaintNotice] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [maskChrome, setMaskChrome] = useState(MASK_CHROME_FALLBACK);

  // #34：局部重绘提示词 / 预设 / 参数，画质增强档位
  const [inpaintPrompt, setInpaintPrompt] = useState(initialPrompt || "");
  const [inpaintNegative, setInpaintNegative] = useState(initialNegative || "");
  const [presetMode, setPresetMode] = useState("replace");
  const [activePreset, setActivePreset] = useState(null);
  const presetAddedRef = useRef({ positive: [], negative: [] });
  const focusFieldRef = useRef("positive");
  const [inpaintParams, setInpaintParams] = useState(() => ({
    strength: Number.isFinite(Number(initialParams?.strength)) ? Number(initialParams.strength) : 0.7,
    noise: Number.isFinite(Number(initialParams?.noise)) ? Number(initialParams.noise) : 0,
    grow: 0,
    feather: initialMask ? 0 : 12,
    opacity: 56,
  }));
  const [enhanceTier, setEnhanceTier] = useState("light");
  const [enhanceSettings, setEnhanceSettings] = useState(() => {
    const light = E.ENHANCE_TIERS[0];
    return { scale: light.scale, strength: light.strength, noise: light.noise, words: light.words, appendWords: true };
  });
  const inpaintStageRef = useRef(null);
  const targetHintRef = useRef(null);
  const originalDataUrlRef = useRef("");
  const maskBasisRef = useRef(null);
  const maskRef = useRef("");
  maskRef.current = mask;

  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const anchorRef = useRef(null);
  const frameRef = useRef(0);
  const sourceRef = useRef(null);

  const doc = history?.present || null;
  const applyCrop = mode !== "crop";

  const pipeline = useMemo(
    () => (source ? E.createRenderPipeline({ source: source.image, width: source.width, height: source.height, createCanvas }) : null),
    [source],
  );

  /* ------------------------------ 载入图片 ------------------------------ */

  const loadSource = useCallback(async ({ url, name = "", revoke = null, dataUrl = "", targetHint = null, initialMask: incomingMask = "", resultId = null }) => {
    try {
      const image = await decodeImage(url);
      const nextDoc = E.createPhotoDocument({ width: image.naturalWidth, height: image.naturalHeight });
      sourceRef.current?.revoke?.();
      const next = { image, width: nextDoc.width, height: nextDoc.height, name, url, revoke };
      sourceRef.current = next;
      targetHintRef.current = targetHint;
      originalDataUrlRef.current = dataUrl;
      maskBasisRef.current = maskBasisFor(nextDoc, handoffTargetFor(nextDoc, targetHint));
      setMask(incomingMask || "");
      setAdoptedId(resultId);
      setResult(null);
      setView("mask");
      setRunError("");
      if (!incomingMask && initialMask) setInpaintParams(current => ({ ...current, feather: 12 }));
      setMaskPreview("");
      setInpaintNotice("");
      setToast(null);
      setSource(next);
      setHistory(E.createHistory(nextDoc));
      setSelectedTextId(null);
      setEditingTextId(null);
      setLiveOp(null);
      setZoom("fit");
      setAspectId("free");
      if (name) setFilename(name);
      setError("");
    } catch (err) {
      revoke?.();
      setError(err.message || "图片载入失败。");
    }
  }, []);

  useEffect(() => {
    const url = initialImage?.dataUrl || initialImage?.url;
    if (url)
      loadSource({
        url,
        name: initialImage?.name || "",
        dataUrl: initialImage?.dataUrl || "",
        targetHint: initialTarget,
        initialMask: initialMask || "",
      });
    return () => sourceRef.current?.revoke?.();
    // The dialog is keyed per opening; later prop identity changes must not reset edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialImage?.dataUrl, initialImage?.url, loadSource]);

  function openLocalFile(file) {
    if (!file || locked) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      setError("只支持 PNG / JPEG / WebP 图片。");
      return;
    }
    const url = URL.createObjectURL(file);
    const request = { url, name: file.name, revoke: () => URL.revokeObjectURL(url) };
    if ((doc && !E.isPristineDocument(doc)) || maskRef.current) setPendingReplace(request);
    else loadSource(request);
  }

  /* ------------------------------ 历史 ------------------------------ */

  const commit = useCallback((updater, key = null) => {
    setHistory((h) => {
      if (!h) return h;
      const next = typeof updater === "function" ? updater(h.present) : updater;
      return E.commitHistory(h, next, { key });
    });
  }, []);
  const seal = useCallback(() => setHistory((h) => (h ? E.sealHistory(h) : h)), []);
  const undo = useCallback(() => {
    setEditingTextId(null);
    setHistory((h) => (h ? E.undoHistory(h) : h));
  }, []);
  const redo = useCallback(() => {
    setEditingTextId(null);
    setHistory((h) => (h ? E.redoHistory(h) : h));
  }, []);

  // 撤销后被选中的文字若已不存在，取消选中
  useEffect(() => {
    if (selectedTextId && !doc?.texts.some((t) => t.id === selectedTextId)) {
      setSelectedTextId(null);
      setEditingTextId(null);
    }
  }, [doc, selectedTextId]);

  /* ------------------------------ 视图几何 ------------------------------ */

  const out = doc ? E.outputSize(doc, { applyCrop }) : null;
  const oriented = doc ? E.orientedSize(doc.width, doc.height, doc.geometry.rotation) : null;
  const fitScale = out && viewport.width
    ? clamp(Math.min((viewport.width - STAGE_PADDING) / out.width, (viewport.height - STAGE_PADDING) / out.height), ZOOM_MIN, 2)
    : 1;
  const displayScale = zoom === "fit" ? fitScale : zoom;
  const viewM = useMemo(() => (doc ? E.viewMatrix(doc.width, doc.height, doc.geometry, { applyCrop }) : null), [doc, applyCrop]);
  const invView = useMemo(() => (viewM ? E.invertMatrix(viewM) : null), [viewM]);

  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element) return undefined;
    const update = () => {
      const style = getComputedStyle(element);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) || 0;
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) || 0;
      setViewport({ width: element.clientWidth, height: element.clientHeight, innerWidth: element.clientWidth - padX, innerHeight: element.clientHeight - padY });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // 以光标为锚点缩放后修正滚动位置
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    const canvas = canvasRef.current;
    const element = viewportRef.current;
    if (!anchor || !canvas || !element) return;
    anchorRef.current = null;
    const rect = canvas.getBoundingClientRect();
    element.scrollLeft += rect.left + anchor.fx * rect.width - anchor.cx;
    element.scrollTop += rect.top + anchor.fy * rect.height - anchor.cy;
  }, [displayScale]);

  const latest = useRef({});
  latest.current = { displayScale, mode, selectedTextId, editingTextId, doc };

  // 滚轮档位：触控板的小步长按指数换算，鼠标一格约 ±15%。
  const wheelFactor = (event) => {
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 400 : 1;
    return Math.exp(clamp(-event.deltaY * unit * 0.0015, -0.5, 0.5));
  };

  const zoomTo = useCallback((next, anchor = null) => {
    const canvas = canvasRef.current;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const cx = anchor ? anchor.x : rect.left + rect.width / 2;
      const cy = anchor ? anchor.y : rect.top + rect.height / 2;
      anchorRef.current = { fx: (cx - rect.left) / rect.width, fy: (cy - rect.top) / rect.height, cx, cy };
    }
    setZoom(clamp(next, ZOOM_MIN, ZOOM_MAX));
  }, []);

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return undefined;
    // 滚轮直接以光标为锚点缩放（不需要 Ctrl）；只挂在画布视口上，右侧参数栏与输入框保持原生滚动。
    // 局部重绘页由 MaskEditor 自己处理滚轮。
    const onWheel = (event) => {
      if (latest.current.mode === "inpaint" || !latest.current.doc || event.defaultPrevented) return;
      if (!event.deltaY) return;
      event.preventDefault();
      zoomTo(latest.current.displayScale * wheelFactor(event), { x: event.clientX, y: event.clientY });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoomTo]);

  /* ------------------------------ 渲染 ------------------------------ */

  const renderDoc = useMemo(() => {
    if (!doc) return null;
    let next = liveOp ? { ...doc, mosaic: [...doc.mosaic, liveOp] } : doc;
    if (liveNote) next = { ...next, annotations: [...(next.annotations || []), liveNote] };
    return next;
  }, [doc, liveOp, liveNote]);

  const splitActive = split.on && !compare && mode !== "crop" && mode !== "inpaint";

  useEffect(() => {
    if (!pipeline || !renderDoc || !canvasRef.current) return undefined;
    cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const size = E.outputSize(renderDoc, { applyCrop });
      const maxDim = Math.max(size.width, size.height);
      const dpr = window.devicePixelRatio || 1;
      const scale = interactive
        ? Math.min(1, INTERACTIVE_MAX_SIDE / maxDim)
        : Math.min(1, Math.max(IDLE_MAX_SIDE / maxDim, displayScale * dpr));
      try {
        const result = pipeline.render(renderDoc, {
          target: canvas,
          scale,
          applyCrop,
          skipTextId: editingTextId,
          showAdjustments: !compare,
          showMosaic: !compare,
          showAnnotations: !compare,
          showText: !compare,
          histogram: mode === "adjust" && !compare,
        });
        if (result.histogram) setHistogram(result.histogram);
        // 分屏对比：左侧「原图」画布与成品同尺寸、同方向/裁剪，只是不带任何修改。
        const before = beforeCanvasRef.current;
        if (splitActive && before)
          pipeline.render(renderDoc, { target: before, scale, applyCrop, showAdjustments: false, showMosaic: false, showAnnotations: false, showText: false });
      } catch (err) {
        setError(err.message || "预览渲染失败。");
      }
    });
    return () => cancelAnimationFrame(frameRef.current);
  }, [pipeline, renderDoc, applyCrop, interactive, compare, editingTextId, displayScale, mode, splitActive]);

  /* ------------------------------ 局部重绘 ------------------------------ */

  const target = doc ? handoffTargetFor(doc, targetHintRef.current) : null;
  const plan = useMemo(() => mode === "inpaint" && target && workshop
    ? workshopPlan(workshop.base, workshop.ledger, target, inpaintPrompt, inpaintNegative, inpaintParams.strength, inpaintParams.noise)
    : null, [mode, target?.width, target?.height, workshop?.base, workshop?.ledger,
      inpaintPrompt, inpaintNegative, inpaintParams.strength, inpaintParams.noise]);

  // Entering the inpaint tab bakes the current edit as the mask backdrop. A changed crop/orientation/size
  // would misalign an existing mask, so that mask is cleared with a visible notice instead of stretched.
  useEffect(() => {
    if (mode !== "inpaint" || !pipeline || !doc) return undefined;
    const basis = maskBasisFor(doc, handoffTargetFor(doc, targetHintRef.current));
    if (maskBasisRef.current !== basis) {
      if (maskRef.current) {
        setMask("");
        setInpaintNotice("裁剪、旋转、翻转或尺寸已变化，原蒙版对不上新画面，已清空，请重新涂抹。");
      }
      maskBasisRef.current = basis;
    }
    let cancelled = false;
    const frame = requestAnimationFrame(() => {
      if (cancelled) return;
      try {
        const canvas = createCanvas(1, 1);
        pipeline.render(doc, { target: canvas, scale: E.previewScaleFor(doc, MASK_PREVIEW_MAX_SIDE) });
        setMaskPreview(canvas.toDataURL("image/png"));
      } catch (err) {
        setError(err.message || "无法生成重绘底图预览。");
      }
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [mode, pipeline, doc]);

  /* ------------------------------ 指针工具 ------------------------------ */

  const beginDrag = useCallback(
    (event, { move, end, keepInteractive = false }) => {
      event.preventDefault();
      const pointerId = event.pointerId;
      const onMove = (ev) => {
        if (ev.pointerId === pointerId) move?.(ev);
      };
      const onUp = (ev) => {
        if (ev.pointerId !== pointerId) return;
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        if (!keepInteractive) setInteractive(false);
        end?.(ev);
        seal();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      if (!keepInteractive) setInteractive(true);
    },
    [seal],
  );

  function outputPoint(event, rect, scale) {
    return [(event.clientX - rect.left) / scale, (event.clientY - rect.top) / scale];
  }

  function startPan(event) {
    const element = viewportRef.current;
    if (!element) return;
    const sx = event.clientX,
      sy = event.clientY,
      left = element.scrollLeft,
      top = element.scrollTop;
    setPanning(true);
    beginDrag(event, {
      keepInteractive: true,
      move: (ev) => {
        element.scrollLeft = left - (ev.clientX - sx);
        element.scrollTop = top - (ev.clientY - sy);
      },
      end: () => setPanning(false),
    });
  }

  // 捕获阶段统一处理平移：中键任何模式随时平移；空格 / 手型工具 / 调色页（无绘图工具）左键拖动平移。
  // 这样裁剪框、文字框等子元素不会吞掉中键或手型拖动。局部重绘页由 MaskEditor 自己处理。
  const leftPans = handTool || spaceHeld || mode === "adjust" || mode === "enhance";
  function onViewportPointerDownCapture(event) {
    if (!doc || mode === "inpaint") return;
    const middle = event.button === 1;
    const left = event.button === 0 && leftPans;
    if (!middle && !left) return;
    if (left && event.target.closest?.(".pe-split-divider, .pe-empty-stage")) return;
    event.stopPropagation();
    startPan(event);
  }

  function onCanvasPointerDown(event) {
    if (!doc || compare || event.button !== 0 || spaceHeld || handTool) return;
    if (mode === "crop") startCropDraw(event);
    else if (mode === "mosaic") startMosaic(event);
    else if (mode === "annotate") startAnnotation(event);
    else if (mode === "text") {
      setSelectedTextId(null);
      setEditingTextId(null);
    }
  }

  function onCanvasDoubleClick(event) {
    if (mode !== "text" || !doc) return;
    const rect = canvasRef.current.getBoundingClientRect();
    addText(E.applyMatrix(invView, ...outputPoint(event, rect, displayScale)));
  }

  /* ---- 裁剪 ---- */

  const activeRatio = oriented ? E.resolveAspectRatio(E.CROP_ASPECT_PRESETS.find((p) => p.id === aspectId), oriented.width, oriented.height) : null;
  const cropRect = doc && oriented ? doc.geometry.crop || { x: 0, y: 0, width: oriented.width, height: oriented.height } : null;

  function setCrop(rect, key = null) {
    commit((d) => {
      const size = E.orientedSize(d.width, d.height, d.geometry.rotation);
      return { ...d, geometry: { ...d.geometry, crop: normalizedCrop(rect, size.width, size.height) } };
    }, key);
  }

  function startCropHandle(event, handle) {
    event.stopPropagation();
    if (event.button !== 0 || spaceHeld) {
      if (spaceHeld) startPan(event);
      return;
    }
    const start = cropRect,
      sx = event.clientX,
      sy = event.clientY,
      scale = displayScale;
    const bounds = { boundsWidth: oriented.width, boundsHeight: oriented.height, ratio: activeRatio };
    beginDrag(event, {
      move: (ev) => setCrop(E.resizeCrop(start, handle, (ev.clientX - sx) / scale, (ev.clientY - sy) / scale, bounds), "crop-drag"),
    });
  }

  function startCropDraw(event) {
    const rect = canvasRef.current.getBoundingClientRect(),
      scale = displayScale;
    const a = outputPoint(event, rect, scale);
    const start = { x: clamp(a[0], 0, oriented.width - 1), y: clamp(a[1], 0, oriented.height - 1), width: 1, height: 1 };
    const bounds = { boundsWidth: oriented.width, boundsHeight: oriented.height, ratio: activeRatio, minSize: 8 };
    beginDrag(event, {
      move: (ev) => {
        const b = outputPoint(ev, rect, scale);
        const dx = b[0] - a[0],
          dy = b[1] - a[1];
        if (Math.hypot(dx, dy) * scale < 4) return;
        const handle = `${dy < 0 ? "n" : "s"}${dx < 0 ? "w" : "e"}`;
        setCrop(E.resizeCrop(start, handle, dx, dy, bounds), "crop-draw");
      },
    });
  }

  function chooseAspect(id) {
    setAspectId(id);
    const preset = E.CROP_ASPECT_PRESETS.find((p) => p.id === id);
    const ratio = E.resolveAspectRatio(preset, oriented.width, oriented.height);
    if (ratio) setCrop(E.fitAspectCrop(oriented.width, oriented.height, ratio, cropRect));
  }

  /* ---- 打码 ---- */

  const mosaicEffect = useMemo(
    () => E.normalizeMosaicEffect({
      style: mosaicSettings.style,
      size: mosaicSettings.sizes[mosaicSettings.style],
      color: mosaicSettings.color,
    }),
    [mosaicSettings],
  );
  const brushTool = mode === "mosaic" && (mosaicSettings.tool === "brush" || mosaicSettings.tool === "erase");

  function startMosaic(event) {
    const rect = canvasRef.current.getBoundingClientRect(),
      scale = displayScale,
      inv = invView,
      bounds = out;
    const tool = mosaicSettings.tool;
    if (tool === "brush" || tool === "erase") {
      const radius = brushSize / 2;
      let op = {
        id: E.createId("mosaic"),
        kind: "brush",
        mode: tool === "erase" ? "erase" : "paint",
        effect: tool === "erase" ? null : mosaicEffect,
        radius,
        points: [E.applyMatrix(inv, ...outputPoint(event, rect, scale))],
      };
      setLiveOp(op);
      beginDrag(event, {
        move: (ev) => {
          const q = E.applyMatrix(inv, ...outputPoint(ev, rect, scale));
          const last = op.points[op.points.length - 1];
          if (Math.hypot(q[0] - last[0], q[1] - last[1]) < Math.max(1, radius * 0.18)) return;
          op = { ...op, points: [...op.points, q] };
          setLiveOp(op);
        },
        end: () => {
          setLiveOp(null);
          commit((d) => ({ ...d, mosaic: [...d.mosaic, op] }));
        },
      });
      return;
    }
    const a = outputPoint(event, rect, scale);
    let op = null;
    beginDrag(event, {
      move: (ev) => {
        const outRect = rectFromOutputPoints(a, outputPoint(ev, rect, scale), ev.shiftKey, bounds.width, bounds.height);
        setMarquee({ ...outRect, ellipse: tool === "ellipse" });
        op = outRect.width >= 2 && outRect.height >= 2
          ? { id: E.createId("mosaic"), kind: tool, mode: "paint", effect: mosaicEffect, rect: E.mapRect(inv, outRect) }
          : null;
        setLiveOp(op);
      },
      end: () => {
        setMarquee(null);
        setLiveOp(null);
        if (op) commit((d) => ({ ...d, mosaic: [...d.mosaic, op] }));
      },
    });
  }

  function trackCursor(event) {
    if (!brushTool || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    setCursor({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  }

  /* ---- 标注 ---- */

  const annotationWidth = annotateSettings.width ?? (doc ? E.defaultAnnotationWidth(doc.width, doc.height) : 4);

  function startAnnotation(event) {
    const rect = canvasRef.current.getBoundingClientRect(),
      scale = displayScale,
      inv = invView,
      bounds = out;
    const kind = annotateSettings.tool;
    const toSource = (pt) => E.applyMatrix(inv, clamp(pt[0], 0, bounds.width), clamp(pt[1], 0, bounds.height));
    const a = outputPoint(event, rect, scale);
    let note = E.normalizeAnnotation({
      id: E.createId("note"),
      kind,
      points: [toSource(a)],
      color: annotateSettings.color,
      width: annotationWidth,
      opacity: annotateSettings.opacity / 100,
    });
    setLiveNote(note);
    beginDrag(event, {
      move: (ev) => {
        let b = outputPoint(ev, rect, scale);
        if (kind === "brush") {
          const q = toSource(b);
          const last = note.points[note.points.length - 1];
          if (Math.hypot(q[0] - last[0], q[1] - last[1]) < Math.max(0.75, note.width * 0.25)) return;
          note = { ...note, points: [...note.points, q] };
        } else {
          if (ev.shiftKey) {
            const dx = b[0] - a[0],
              dy = b[1] - a[1];
            if (kind === "rect" || kind === "ellipse") {
              const side = Math.max(Math.abs(dx), Math.abs(dy));
              b = [a[0] + Math.sign(dx || 1) * side, a[1] + Math.sign(dy || 1) * side];
            } else {
              const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4),
                length = Math.hypot(dx, dy);
              b = [a[0] + Math.cos(angle) * length, a[1] + Math.sin(angle) * length];
            }
          }
          note = { ...note, points: [note.points[0], toSource(b)] };
        }
        setLiveNote(note);
      },
      end: () => {
        setLiveNote(null);
        if (E.isDrawableAnnotation(note)) commit((d) => ({ ...d, annotations: [...(d.annotations || []), note] }));
      },
    });
  }

  /* ---- 分屏对比 ---- */

  function startSplitDrag(event) {
    if (event.button !== 0) return;
    event.stopPropagation();
    const rect = canvasRef.current.getBoundingClientRect();
    const update = (ev) => setSplit((s) => ({ ...s, ratio: clamp((ev.clientX - rect.left) / rect.width, 0, 1) }));
    beginDrag(event, { keepInteractive: true, move: update });
  }

  /* ---- 文字 ---- */

  function addText(at = null) {
    if (!doc) return;
    let point = at;
    if (!point) {
      const size = E.outputSize(doc, { applyCrop });
      point = E.applyMatrix(invView, size.width / 2, size.height / 2);
    }
    const base = Math.min(out.width, out.height);
    const layer = E.createTextLayer({ x: point[0], y: point[1], fontSize: Math.round(clamp(base * 0.07, 16, 400)), strokeWidth: Math.max(2, Math.round(base * 0.005)) });
    commit((d) => ({ ...d, texts: [...d.texts, layer] }));
    setSelectedTextId(layer.id);
    setEditingTextId(null);
  }

  const updateText = useCallback(
    (id, patch, key = null) => {
      commit(
        (d) => ({ ...d, texts: d.texts.map((t) => (t.id === id ? E.normalizeTextLayer({ ...t, ...patch }) : t)) }),
        key ? `text:${id}:${key}` : null,
      );
    },
    [commit],
  );

  const deleteText = useCallback(
    (id) => {
      commit((d) => ({ ...d, texts: d.texts.filter((t) => t.id !== id) }));
      setEditingTextId((current) => (current === id ? null : current));
      setSelectedTextId((current) => (current === id ? null : current));
    },
    [commit],
  );

  function textBoxes() {
    if (!doc || !viewM) return [];
    const ctx = getMeasureContext();
    return doc.texts.map((layer) => {
      const box = E.measureTextLayer(ctx, layer);
      const [cx, cy] = E.applyMatrix(viewM, layer.x, layer.y);
      return {
        layer,
        cx: cx * displayScale,
        cy: cy * displayScale,
        width: box.width * displayScale,
        height: box.height * displayScale,
        angle: E.textDisplayAngle(layer, doc.geometry),
      };
    });
  }

  function startTextMove(event, layer) {
    event.stopPropagation();
    if (event.button !== 0) return;
    if (spaceHeld) {
      startPan(event);
      return;
    }
    setSelectedTextId(layer.id);
    if (editingTextId === layer.id) return;
    const sx = event.clientX,
      sy = event.clientY,
      scale = displayScale,
      inv = invView,
      start = { x: layer.x, y: layer.y };
    beginDrag(event, {
      move: (ev) => {
        const ox = (ev.clientX - sx) / scale,
          oy = (ev.clientY - sy) / scale;
        updateText(layer.id, { x: start.x + inv[0] * ox + inv[2] * oy, y: start.y + inv[1] * ox + inv[3] * oy }, "move");
      },
    });
  }

  function boxCenterClient(box) {
    const rect = canvasRef.current.getBoundingClientRect();
    return [rect.left + box.cx, rect.top + box.cy];
  }

  function startTextResize(event, box) {
    event.stopPropagation();
    const [cx, cy] = boxCenterClient(box);
    const startDistance = Math.max(4, Math.hypot(event.clientX - cx, event.clientY - cy));
    const startSize = box.layer.fontSize;
    beginDrag(event, {
      move: (ev) => updateText(box.layer.id, { fontSize: Math.round(startSize * (Math.hypot(ev.clientX - cx, ev.clientY - cy) / startDistance)) }, "resize"),
    });
  }

  function startTextRotate(event, box) {
    event.stopPropagation();
    const [cx, cy] = boxCenterClient(box);
    const geometry = doc.geometry;
    beginDrag(event, {
      move: (ev) => {
        let display = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
        if (ev.shiftKey) display = Math.round(display / 15) * 15;
        updateText(box.layer.id, { rotation: E.textLayerAngleFromDisplay(display, geometry) }, "rotate");
      },
    });
  }

  /* ------------------------------ 键盘 ------------------------------ */

  useEffect(() => {
    const down = (event) => {
      if (event.target?.closest?.(".share-export-dialog")) return;
      const state = latest.current;
      const typing = isTypingTarget(event.target);
      if (!typing && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "h" && !event.repeat && state.doc) {
        event.preventDefault();
        setHandTool((value) => !value);
        return;
      }
      // The inpaint tab's MaskEditor owns [ ] B E Ctrl+Z and Space there.
      if (state.mode === "inpaint") return;
      if (event.key === "Escape" && !typing && state.mode === "text" && (state.selectedTextId || state.editingTextId)) {
        event.preventDefault();
        setEditingTextId(null);
        setSelectedTextId(null);
        return;
      }
      if (typing) return;
      const mod = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (mod) return;
      if (state.mode === "mosaic" && (event.key === "[" || event.key === "]")) {
        event.preventDefault();
        setBrushSize((size) => E.stepBrushSize(size, event.key === "]" ? 1 : -1));
        return;
      }
      if (state.mode === "text" && state.selectedTextId && (event.key === "Delete" || event.key === "Backspace")) {
        event.preventDefault();
        deleteText(state.selectedTextId);
        return;
      }
      if ((event.code === "Space" || event.key === " ") && !event.target?.closest?.("button, a, [role='option'], [role='tab']")) {
        event.preventDefault();
        setSpaceHeld(true);
      }
    };
    const up = (event) => {
      if (event.code === "Space" || event.key === " ") setSpaceHeld(false);
    };
    const reset = () => {
      setSpaceHeld(false);
      setCompare(false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", reset);
    };
  }, [undo, redo, deleteText]);

  /* ------------------------------ 导出 ------------------------------ */

  async function downloadCopy() {
    if (!pipeline || !doc) return;
    setBusy(true);
    setToast(null);
    try {
      const { blob, width, height } = await E.exportPhotoDocument(pipeline, doc, { createCanvas, mime: format, stripStealth: stripMetadata });
      const name = E.exportFileName(filename || source?.name, format);
      await saveBlob(blob, name);
      setToast({ kind: "success", text: `已生成本地副本 ${name}（${width} × ${height}），原图未改动。对外使用请选「导出分享副本」。` });
    } catch (err) {
      setToast({ kind: "error", text: err.message || "导出失败。" });
    } finally {
      setBusy(false);
    }
  }

  async function bakeForHandoff() {
    if (E.isPristineDocument(doc) && originalDataUrlRef.current) return originalDataUrlRef.current;
    const { blob } = await E.exportPhotoDocument(pipeline, doc, { createCanvas, mime: "image/png", stripStealth: false });
    return blobToDataUrl(blob);
  }

  async function runAction(action, work) {
    if (!pipeline || !doc || busy) return;
    setBusy(action);
    setToast(null);
    try {
      await work();
    } catch (err) {
      setToast({ kind: "error", text: action === "save" ? saveErrorMessage(err) : err?.message || "操作失败。" });
    } finally {
      setBusy(false);
    }
  }

  function saveToLibrary() {
    return runAction("save", async () => {
      const { blob, width, height } = await E.exportPhotoDocument(pipeline, doc, { createCanvas, mime: format, stripStealth: stripMetadata });
      const dataUrl = await blobToDataUrl(blob);
      const saved = await api("/api/save-edited-image", {
        method: "POST",
        body: { dataUrl, filename: E.exportFileName(filename || source?.name, format) },
      });
      setToast({ kind: "success", text: `已另存 ${width} × ${height} 副本：${saved.savedPath}（新文件，原图与 output 未改动）。` });
      onSavedToLibrary?.(saved);
    });
  }

  function sendTo(kind) {
    return runAction(kind, async () => {
      const imageDataUrl = await bakeForHandoff();
      const name = E.exportFileName(filename || source?.name, "image/png");
      if (kind === "img2img") await onSendToImg2Img?.({ imageDataUrl, width: target.width, height: target.height, name });
      else await onSendToReference?.({ imageDataUrl, width: target.width, height: target.height, name });
    });
  }

  async function finalMask() {
    const { grow, feather } = inpaintParams;
    if (!grow && !feather) return mask;
    const image = await decodeImage(mask);
    const canvas = createCanvas(target.width, target.height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, target.width, target.height);
    const pixels = ctx.getImageData(0, 0, target.width, target.height);
    E.processMask(pixels, { grow, feather });
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL("image/png");
  }

  function runInpaint() {
    if (locked || !mask || !plan?.draft || workshop.blocked) return;
    return runAction("run", async () => {
      setRunError("");
      const [base, matte] = await Promise.all([bakeForHandoff(), finalMask()]);
      const { dataURL } = await resizeSource(base, target.width, target.height);
      if (!inpaintStageRef.current) return;
      await workshop.run(workshopRequest(plan.draft, dataURL, matte));
    });
  }

  function adoptResult() {
    const image = result.images[0];
    return runAction("adopt", () => loadSource({ url: image.url,
      name: image.outputName || image.name || "inpaint.png", resultId: result.id }));
  }

  function applyInpaint() {
    return runAction("inpaint", async () => {
      if (!mask) throw new Error("还没有涂蒙版：紫色区域会被重绘。");
      const [imageDataUrl, maskDataUrl] = await Promise.all([bakeForHandoff(), finalMask()]);
      await onApplyInpaint?.({
        imageDataUrl,
        maskDataUrl,
        width: target.width,
        height: target.height,
        prompt: inpaintPrompt,
        negative: inpaintNegative,
        strength: inpaintParams.strength,
        noise: inpaintParams.noise,
        name: E.exportFileName(filename || source?.name, "image/png"),
      });
    });
  }

  function choosePreset(preset) {
    const remove = presetMode === "replace" ? presetAddedRef.current : { positive: [], negative: [] };
    const basePositive = E.mergePromptTags(inpaintPrompt, [], remove.positive);
    const baseNegative = E.mergePromptTags(inpaintNegative, [], remove.negative);
    const added = { positive: E.presetAddedTags(basePositive, preset, "positive"), negative: E.presetAddedTags(baseNegative, preset, "negative") };
    setInpaintPrompt(E.mergePromptTags(basePositive, added.positive));
    setInpaintNegative(E.mergePromptTags(baseNegative, added.negative));
    presetAddedRef.current =
      presetMode === "replace"
        ? added
        : { positive: [...presetAddedRef.current.positive, ...added.positive], negative: [...presetAddedRef.current.negative, ...added.negative] };
    setActivePreset(preset.id);
    setInpaintParams((current) => ({ ...current, strength: preset.strength, noise: preset.noise }));
  }

  function insertCard(entry) {
    const field = entry.kind === "negative" ? "negative" : focusFieldRef.current;
    if (field === "negative") setInpaintNegative((text) => E.mergePromptTags(text, entry.text));
    else setInpaintPrompt((text) => E.mergePromptTags(text, entry.text));
  }

  function syncInpaintFromMain() {
    setInpaintPrompt(initialPrompt || "");
    setInpaintNegative(initialNegative || "");
    presetAddedRef.current = { positive: [], negative: [] };
    setActivePreset(null);
  }

  const enhanceTarget = out ? E.enhanceTarget(out.width, out.height, enhanceSettings.scale) : null;

  function chooseEnhanceTier(tier) {
    setEnhanceTier(tier.id);
    if (tier.strength == null) return;
    setEnhanceSettings((current) => ({ ...current, scale: tier.scale, strength: tier.strength, noise: tier.noise, words: tier.words }));
  }

  function applyEnhance() {
    return runAction("enhance", async () => {
      const imageDataUrl = await bakeForHandoff();
      const words = enhanceSettings.appendWords ? enhanceSettings.words.trim() : "";
      await onApplyEnhance?.({
        imageDataUrl,
        width: enhanceTarget.width,
        height: enhanceTarget.height,
        strength: enhanceSettings.strength,
        noise: enhanceSettings.noise,
        prompt: words ? E.mergePromptTags(initialPrompt || "", words) : undefined,
        name: E.exportFileName(filename || source?.name, "image/png"),
      });
    });
  }

  // Fit the whole mask canvas in the stage: measure the MaskEditor toolbars (they wrap on narrow stages).
  useLayoutEffect(() => {
    const editor = inpaintStageRef.current?.querySelector(".mask-editor");
    const wrap = editor?.querySelector(".mask-canvas-wrap");
    if (!editor || !wrap) return;
    const chrome = Math.ceil(editor.getBoundingClientRect().height - wrap.getBoundingClientRect().height);
    if (chrome > 0 && Math.abs(chrome - maskChrome) > 2) setMaskChrome(chrome);
  });

  /* ------------------------------ 拖入 / 粘贴 ------------------------------ */

  const openLocalFileRef = useRef(openLocalFile);
  openLocalFileRef.current = openLocalFile;
  useEffect(() => {
    const paste = (event) => {
      if (isTypingTarget(event.target) || event.target?.closest?.(".share-export-dialog")) return;
      const file = [...(event.clipboardData?.files || [])].find((item) => item.type.startsWith("image/"));
      if (!file) return;
      event.preventDefault();
      openLocalFileRef.current(file);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);

  const dropHandlers = {
    onDragEnter: (event) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      setDragOver(true);
    },
    onDragOver: (event) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      setDragOver(true);
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragOver(false);
    },
    onDrop: (event) => {
      if (!hasFiles(event.dataTransfer)) return;
      event.preventDefault();
      event.stopPropagation();
      setDragOver(false);
      const files = [...event.dataTransfer.files];
      if (files.length !== 1) {
        setError("每次请拖入一张图片。");
        return;
      }
      openLocalFile(files[0]);
    },
  };

  /* ------------------------------ 视图 ------------------------------ */

  const modeLabel = PHOTO_EDITOR_MODES.find((item) => item.id === mode)?.label;
  const hasImage = Boolean(doc);
  const privateSource = (shareBlocked && (adoptedId || source?.url === (initialImage?.dataUrl || initialImage?.url)))
    || (adoptedId && workshop?.isPrivate(adoptedId));
  const boxes = mode === "text" ? textBoxes() : [];
  const displayWidth = out ? out.width * displayScale : 0;
  const displayHeight = out ? out.height * displayScale : 0;
  const hint = out ? E.alignmentHint(out.width, out.height) : null;

  const inpaint = mode === "inpaint";
  useLayoutEffect(() => {
    if (inpaint) viewportRef.current?.closest(".photo-editor-shell")?.querySelector("[data-pe-mode=inpaint]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [inpaint, viewport.width]);
  const viewing = result && view !== "mask";
  const preview = viewing ? {
    url: view === "result" ? result.images[0].url : maskPreview,
    label: view === "result" ? "本次重绘结果" : "重绘前底图",
    controls: <div className="pe-segment" role="group" aria-label="对比重绘效果">
      <button type="button" aria-pressed={view === "base"} onClick={() => setView("base")}>底图</button>
      <button type="button" aria-pressed={view === "result"} onClick={() => setView("result")}>重绘结果</button>
      <button type="button" disabled={locked} onClick={() => setView("mask")}>改蒙版</button>
    </div>,
  } : null;
  const maskBoxWidth = target && viewport.width
    ? Math.max(80, Math.min(viewport.innerWidth - 4, ((viewport.innerHeight - maskChrome - 4) * target.width) / target.height))
    : 0;
  const stageHint = !hasImage
    ? ""
    : inpaint
      ? `滚轮缩放 · 中键/空格拖动${handTool ? " · 手型：左键拖动" : ""}`
      : handTool
        ? "手型工具：左键拖动 · 滚轮缩放 · H 退出"
        : mode === "adjust" || mode === "enhance"
          ? "滚轮缩放 · 左键/中键拖动平移"
          : "滚轮缩放 · 中键/空格拖动 · H 手型";
  const viewportClass = [
    "pe-stage-viewport",
    dragOver ? "is-drag-over" : "",
    spaceHeld && !panning ? "is-space-pan" : "",
    !spaceHeld && !panning && !inpaint && hasImage && (handTool || mode === "adjust" || mode === "enhance") ? "is-pan-ready" : "",
    panning ? "is-panning" : "",
    brushTool && !spaceHeld && !handTool ? "is-brush-active" : "",
  ].filter(Boolean).join(" ");

  return (
    <FeatureDialog title="修图工坊" icon={<Sparkles size={18} />} onClose={handleDialogClose} error={error} onClearError={() => setError("")}>
      <div className="photo-editor-shell" data-testid="photo-editor-shell" data-local-image-drop="photo-editor" {...dropHandlers}>
        <div className="pe-topbar">
          <div className="pe-mode-tabs" role="tablist" aria-label="修图工具模式">
            {PHOTO_EDITOR_MODES.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                className={`pe-mode-btn${mode === id ? " is-active" : ""}`}
                aria-selected={mode === id}
                data-pe-mode={id}
                disabled={locked}
                onClick={(event) => {
                  event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
                  seal();
                  // Remount the mask editor only after the current edit is re-baked, so a stale backdrop/mask
                  // can never publish an outdated mask over a cleared one.
                  if (id !== mode) {
                    setMaskPreview("");
                    setView("mask");
                    setResult(null);
                    setRunError("");
                  }
                  setMode(id);
                  setActiveSliderId(null);
                  setEditingTextId(null);
                  setCursor(null);
                }}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="pe-top-actions">
            <div className="pe-action-group" role="group" aria-label="历史操作">
              <button type="button" className="pe-icon-btn" title="撤销 (Ctrl+Z)" aria-label="撤销" disabled={inpaint || !history || !E.canUndo(history)} onClick={undo}>
                <Undo2 size={14} />
              </button>
              <button type="button" className="pe-icon-btn" title="重做 (Ctrl+Y / Ctrl+Shift+Z)" aria-label="重做" disabled={inpaint || !history || !E.canRedo(history)} onClick={redo}>
                <Redo2 size={14} />
              </button>
              <button
                type="button"
                className="pe-btn"
                title="按住对比原图"
                aria-pressed={compare}
                disabled={!hasImage || inpaint}
                data-pe-action="compare"
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture?.(event.pointerId);
                  setCompare(true);
                }}
                onPointerUp={() => setCompare(false)}
                onPointerCancel={() => setCompare(false)}
                onLostPointerCapture={() => setCompare(false)}
                onKeyDown={(event) => {
                  if (event.key === " " || event.key === "Enter") {
                    event.preventDefault();
                    setCompare(true);
                  }
                }}
                onKeyUp={() => setCompare(false)}
                onBlur={() => setCompare(false)}
              >
                <Eye size={14} />
                <span>对比原图</span>
              </button>
              <button
                type="button"
                className="pe-btn"
                title="分屏前后对比：拖动中间分隔线查看修改前后"
                aria-pressed={split.on}
                disabled={!hasImage || inpaint || mode === "crop"}
                data-pe-action="split"
                onClick={() => setSplit((s) => ({ ...s, on: !s.on }))}
              >
                <Columns2 size={14} />
                <span>分屏</span>
              </button>
            </div>

            <div className="pe-action-group" role="group" aria-label="画布缩放">
              <button
                type="button"
                className="pe-icon-btn"
                title="手型工具（H）：左键拖动画布"
                aria-label="手型工具"
                aria-pressed={handTool}
                disabled={!hasImage}
                data-pe-action="hand"
                onClick={() => setHandTool((value) => !value)}
              >
                <Hand size={14} />
              </button>
              <button type="button" className="pe-icon-btn" title="缩小（滚轮）" aria-label="缩小" disabled={!hasImage || inpaint} onClick={() => zoomTo(displayScale / 1.25)}>
                <ZoomOut size={14} />
              </button>
              <output className="pe-zoom-output" aria-label="当前缩放">{inpaint ? "—" : `${Math.round(displayScale * 100)}%`}</output>
              <button type="button" className="pe-icon-btn" title="放大（滚轮）" aria-label="放大" disabled={!hasImage || inpaint} onClick={() => zoomTo(displayScale * 1.25)}>
                <ZoomIn size={14} />
              </button>
              <button type="button" className="pe-icon-btn" title="适配画布" aria-label="适配画布" aria-pressed={zoom === "fit"} disabled={!hasImage || inpaint} onClick={() => setZoom("fit")}>
                <Maximize2 size={14} />
              </button>
            </div>

            <button type="button" className="pe-btn" data-pe-action="open-local" disabled={locked} onClick={() => fileInputRef.current?.click()}>
              <Upload size={14} />
              <span>打开本地图</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              hidden
              aria-hidden="true"
              tabIndex={-1}
              onChange={(event) => {
                openLocalFile(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </div>
        </div>

        <div className="pe-workspace">
          <div className="pe-stage-wrap" data-local-image-drop="photo-editor">
            <div
              ref={viewportRef}
              className={viewportClass}
              style={{ justifyContent: "flex-start", alignItems: "flex-start" }}
              onPointerDownCapture={onViewportPointerDownCapture}
              onMouseDown={(event) => {
                // 阻止浏览器中键自动滚屏图标
                if (event.button === 1) event.preventDefault();
              }}
              onAuxClick={(event) => {
                if (event.button === 1) event.preventDefault();
              }}
            >
              {hasImage && inpaint ? (
                <div className="pe-inpaint-stage" ref={inpaintStageRef} data-testid="photo-editor-inpaint" style={{ width: Math.max(360, maskBoxWidth), "--mask-width": maskBoxWidth + "px" }}>
                  {maskPreview ? (
                    <MaskEditor image={maskPreview} mask={mask} onChange={setMask} locked={locked} preview={preview} width={target.width} height={target.height} handTool={handTool} overlayOpacity={inpaintParams.opacity / 100} />
                  ) : (
                    <p className="pe-align-note">正在准备重绘底图…</p>
                  )}
                </div>
              ) : hasImage ? (
                <div
                  className="pe-stage-frame"
                  data-pe-stage-mode={mode}
                  style={{ margin: "auto", width: displayWidth, height: displayHeight }}
                  onPointerMove={trackCursor}
                  onPointerLeave={() => setCursor(null)}
                >
                  <canvas
                    ref={canvasRef}
                    className="pe-canvas"
                    data-testid="photo-editor-canvas"
                    style={{
                      width: displayWidth,
                      height: displayHeight,
                      maxWidth: "none",
                      maxHeight: "none",
                      ...(mode === "annotate" && !handTool && !spaceHeld && !panning ? { cursor: "crosshair" } : {}),
                    }}
                    onPointerDown={onCanvasPointerDown}
                    onDoubleClick={onCanvasDoubleClick}
                  />

                  {splitActive ? (
                    <>
                      <canvas
                        ref={beforeCanvasRef}
                        className="pe-canvas pe-split-before"
                        data-testid="photo-editor-split-before"
                        aria-hidden="true"
                        style={{
                          position: "absolute",
                          left: 0,
                          top: 0,
                          width: displayWidth,
                          height: displayHeight,
                          maxWidth: "none",
                          maxHeight: "none",
                          pointerEvents: "none",
                          zIndex: 7,
                          clipPath: `inset(0 ${(1 - split.ratio) * 100}% 0 0)`,
                        }}
                      />
                      <div className="pe-split-overlay" data-testid="photo-editor-split">
                        <span className="pe-split-label is-before">原图</span>
                        <span className="pe-split-label is-after">修图后</span>
                        <div
                          className="pe-split-divider"
                          role="slider"
                          tabIndex={0}
                          aria-label="分屏对比分隔位置"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={Math.round(split.ratio * 100)}
                          aria-valuetext={`左侧原图占 ${Math.round(split.ratio * 100)}%`}
                          style={{ left: `${split.ratio * 100}%` }}
                          onPointerDown={startSplitDrag}
                          onKeyDown={(event) => {
                            const step = event.shiftKey ? 0.1 : 0.02;
                            const next = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : null;
                            if (event.key === "Home" || event.key === "End") {
                              event.preventDefault();
                              setSplit((s) => ({ ...s, ratio: event.key === "Home" ? 0 : 1 }));
                            } else if (next !== null) {
                              event.preventDefault();
                              setSplit((s) => ({ ...s, ratio: clamp(s.ratio + next, 0, 1) }));
                            }
                          }}
                        >
                          <span className="pe-split-handle" aria-hidden="true">⇆</span>
                        </div>
                      </div>
                    </>
                  ) : null}

                  {mode === "crop" && cropRect && !compare ? (
                    <div className="pe-crop-layer">
                      <div
                        className="pe-crop-box"
                        data-testid="photo-editor-crop-box"
                        style={{
                          left: cropRect.x * displayScale,
                          top: cropRect.y * displayScale,
                          width: cropRect.width * displayScale,
                          height: cropRect.height * displayScale,
                        }}
                        onPointerDown={(event) => startCropHandle(event, "move")}
                      >
                        <div className="pe-crop-grid" />
                        <span className="pe-crop-badge">{cropRect.width} × {cropRect.height}</span>
                        {["nw", "n", "ne", "e", "se", "s", "sw", "w"].map((handle) => (
                          <span key={handle} className="pe-crop-handle" data-handle={handle} onPointerDown={(event) => startCropHandle(event, handle)} />
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {marquee ? (
                    <div
                      className={`pe-shape-marquee${marquee.ellipse ? " is-ellipse" : ""}`}
                      style={{ left: marquee.x * displayScale, top: marquee.y * displayScale, width: marquee.width * displayScale, height: marquee.height * displayScale }}
                    />
                  ) : null}

                  {brushTool && cursor && !spaceHeld ? (
                    <div
                      className={`pe-brush-cursor${mosaicSettings.tool === "erase" ? " is-eraser" : ""}`}
                      data-testid="photo-editor-brush-cursor"
                      style={{ left: cursor.x, top: cursor.y, width: brushSize * displayScale, height: brushSize * displayScale }}
                    />
                  ) : null}

                  {mode === "text" && !compare ? (
                    <div className="pe-text-layer">
                      {boxes.map((box) => {
                        const selected = box.layer.id === selectedTextId;
                        const editing = box.layer.id === editingTextId;
                        return (
                          <div
                            key={box.layer.id}
                            className={`pe-text-box${selected ? " is-selected" : ""}`}
                            data-pe-text-id={box.layer.id}
                            style={{
                              left: box.cx - box.width / 2,
                              top: box.cy - box.height / 2,
                              width: box.width,
                              height: box.height,
                              transform: `rotate(${box.angle}deg)`,
                            }}
                            onPointerDown={(event) => startTextMove(event, box.layer)}
                            onDoubleClick={(event) => {
                              event.stopPropagation();
                              setSelectedTextId(box.layer.id);
                              setEditingTextId(box.layer.id);
                            }}
                          >
                            {editing ? (
                              <>
                              {/* 编辑时统一用深色半透明底 + 白字白光标，任何字色（含黑色）都看得清；实际字色用左上角色块提示，成品仍按原字色渲染。 */}
                              <span
                                className="pe-text-inline-swatch"
                                data-testid="photo-editor-inline-swatch"
                                title={`当前字色 ${box.layer.color}`}
                                aria-hidden="true"
                                style={{
                                  position: "absolute",
                                  left: -7,
                                  top: -7,
                                  zIndex: 2,
                                  width: 14,
                                  height: 14,
                                  borderRadius: "50%",
                                  background: box.layer.color,
                                  border: "2px solid #ffffff",
                                  boxShadow: "0 0 0 1px rgba(12, 16, 26, 0.85)",
                                  pointerEvents: "none",
                                }}
                              />
                              <textarea
                                className="pe-text-inline-editor"
                                aria-label="编辑文字"
                                aria-description={`当前字色 ${box.layer.color}，编辑框统一以白字显示`}
                                autoFocus
                                value={box.layer.text}
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  font: E.textFont(box.layer, displayScale),
                                  lineHeight: 1.25,
                                  textAlign: "center",
                                  color: "#ffffff",
                                  caretColor: "#ffffff",
                                  background: "rgba(16, 20, 32, 0.78)",
                                }}
                                onPointerDown={(event) => event.stopPropagation()}
                                onChange={(event) => updateText(box.layer.id, { text: event.target.value }, "inline")}
                                onBlur={() => {
                                  setEditingTextId(null);
                                  seal();
                                }}
                                onKeyDown={(event) => {
                                  if (event.key === "Escape" || (event.key === "Enter" && (event.ctrlKey || event.metaKey))) {
                                    event.preventDefault();
                                    event.stopPropagation();
                                    event.currentTarget.blur();
                                  }
                                }}
                              />
                              </>
                            ) : null}
                            {selected && !editing ? (
                              <>
                                <span className="pe-text-handle-rotate" title="拖动旋转（Shift 吸附 15°）" onPointerDown={(event) => startTextRotate(event, box)} />
                                <span className="pe-text-handle-resize" title="拖动缩放" onPointerDown={(event) => startTextResize(event, box)} />
                                <button
                                  type="button"
                                  className="pe-text-delete-btn"
                                  aria-label="删除文字"
                                  onPointerDown={(event) => event.stopPropagation()}
                                  onClick={() => deleteText(box.layer.id)}
                                >
                                  ×
                                </button>
                              </>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  ) : null}

                  {compare ? <span className="pe-compare-badge">原图（保留当前方向与裁剪）</span> : null}
                </div>
              ) : (
                <div className="pe-empty-stage" style={{ margin: "auto" }}>
                  <ImageIcon size={28} />
                  <h3>载入图片开始修图</h3>
                  <p>点击右上角「打开本地图」、把图片拖进来或按 Ctrl+V 粘贴（PNG / JPEG / WebP）；本地编辑不改动原图。{workshop ? "点击生成重绘或再跑时，底图、蒙版和提示词会发送到你配置的服务。" : ""}</p>
                </div>
              )}
            </div>
            <div className="pe-stage-status" aria-live="polite">
              <span>{modeLabel}</span>
              {out && (!inpaint || target.width !== out.width || target.height !== out.height) ? <span data-testid="photo-editor-output-size">{out.width} × {out.height}</span> : null}
              {inpaint && target ? <span>重绘尺寸 {target.width} × {target.height}</span> : null}
              {hint && !hint.aligned && mode !== "crop" && !inpaint ? <span title={`送回 NovelAI 时会对齐为 ${hint.snappedWidth} × ${hint.snappedHeight}`}>非 64 倍数</span> : null}
              {brushTool ? <span>笔刷 {brushSize}px</span> : null}
            </div>
            {stageHint ? <div className="pe-stage-hint" data-testid="photo-editor-stage-hint">{stageHint}</div> : null}
          </div>

          <aside className="pe-inspector" aria-label="修图参数面板">
            <ActiveSliderContext.Provider
              value={{
                activeId: activeSliderId,
                setActiveId: setActiveSliderId,
                onEscapeGuard: () => {
                  sliderEscapeGuardRef.current = Date.now() + 150;
                },
                onStepCommit: seal,
              }}
            >
            <div className="pe-inspector-body" onPointerUp={seal} onBlur={seal} onClick={() => setActiveSliderId(null)}>
              {!hasImage ? (
                <section className="pe-section">
                  <div className="pe-section-head">
                    <h3>{modeLabel}</h3>
                  </div>
                  <p className="pe-align-note">先载入一张图片。</p>
                </section>
              ) : mode === "adjust" ? (
                <AdjustPanel
                  adjustments={doc.adjustments}
                  filter={doc.filter}
                  grading={doc.grading}
                  histogram={histogram}
                  onChange={(key, value) => commit((d) => ({ ...d, adjustments: E.normalizeAdjustments({ ...d.adjustments, [key]: value }) }), `adjust:${key}`)}
                  onFilter={(id) => commit((d) => ({ ...d, filter: E.normalizeFilter({ id, strength: d.filter?.strength ?? 100 }) }))}
                  onFilterStrength={(strength) => commit((d) => ({ ...d, filter: d.filter ? { ...d.filter, strength } : null }), "filter:strength")}
                  onCurveChange={(ch, pts) =>
                    commit(
                      (d) => ({
                        ...d,
                        grading: E.normalizeGrading({
                          ...d.grading,
                          curve: { ...E.normalizeCurve(d.grading?.curve), [ch]: pts },
                        }),
                      }),
                      `curve:${ch}`,
                    )
                  }
                  onCurveResetChannel={(ch) =>
                    commit((d) => ({
                      ...d,
                      grading: E.normalizeGrading({
                        ...d.grading,
                        curve: { ...E.normalizeCurve(d.grading?.curve), [ch]: [[0, 0], [255, 255]] },
                      }),
                    }))
                  }
                  onCurveResetAll={() =>
                    commit((d) => ({
                      ...d,
                      grading: E.normalizeGrading({ ...d.grading, curve: E.DEFAULT_CURVE }),
                    }))
                  }
                  onHslChange={(bandId, patch) =>
                    commit(
                      (d) => {
                        const prevHsl = E.normalizeHsl(d.grading?.hsl);
                        return {
                          ...d,
                          grading: E.normalizeGrading({
                            ...d.grading,
                            hsl: { ...prevHsl, [bandId]: { ...prevHsl[bandId], ...patch } },
                          }),
                        };
                      },
                      `hsl:${bandId}:${Object.keys(patch).join(",")}`,
                    )
                  }
                  onHslResetBand={(bandId) =>
                    commit((d) => {
                      const prevHsl = E.normalizeHsl(d.grading?.hsl);
                      return {
                        ...d,
                        grading: E.normalizeGrading({
                          ...d.grading,
                          hsl: { ...prevHsl, [bandId]: { h: 0, s: 0, l: 0 } },
                        }),
                      };
                    })
                  }
                  onHslResetAll={() =>
                    commit((d) => ({
                      ...d,
                      grading: E.normalizeGrading({ ...d.grading, hsl: E.DEFAULT_HSL }),
                    }))
                  }
                  onSplitToneChange={(patch) =>
                    commit(
                      (d) => ({
                        ...d,
                        grading: E.normalizeGrading({
                          ...d.grading,
                          splitTone: { ...E.normalizeSplitTone(d.grading?.splitTone), ...patch },
                        }),
                      }),
                      `splitTone:${Object.keys(patch).join(",")}`,
                    )
                  }
                  onSplitToneReset={() =>
                    commit((d) => ({
                      ...d,
                      grading: E.normalizeGrading({ ...d.grading, splitTone: E.DEFAULT_SPLIT_TONE }),
                    }))
                  }
                  onResetAll={() => commit((d) => ({ ...d, adjustments: { ...E.DEFAULT_ADJUSTMENTS }, filter: null, grading: E.normalizeGrading() }))}
                  onDragState={setInteractive}
                />
              ) : mode === "crop" ? (
                <CropPanel
                  geometry={doc.geometry}
                  orientedWidth={oriented.width}
                  orientedHeight={oriented.height}
                  aspectId={aspectId}
                  onAspect={chooseAspect}
                  onRotate={(delta) => commit((d) => ({ ...d, geometry: E.rotateGeometry(d.geometry, d.width, d.height, delta) }))}
                  onFlip={(axis) => commit((d) => ({ ...d, geometry: E.flipGeometry(d.geometry, d.width, d.height, axis) }))}
                  onSnap64={() => setCrop(E.snapCropTo64(cropRect, oriented.width, oriented.height))}
                  onResetCrop={() => setCrop(null)}
                  onResetGeometry={() => commit((d) => ({ ...d, geometry: { ...E.DEFAULT_GEOMETRY } }))}
                />
              ) : mode === "mosaic" ? (
                <MosaicPanel
                  settings={mosaicSettings}
                  onSettings={(patch) => setMosaicSettings((s) => ({ ...s, ...patch }))}
                  brushSize={brushSize}
                  onBrushSize={setBrushSize}
                  opCount={doc.mosaic.length}
                  onClear={() => commit((d) => ({ ...d, mosaic: [] }))}
                />
              ) : mode === "annotate" ? (
                <AnnotatePanel
                  settings={annotateSettings}
                  width={annotationWidth}
                  defaultWidth={doc ? E.defaultAnnotationWidth(doc.width, doc.height) : 6}
                  onSettings={(patch) => setAnnotateSettings((current) => ({ ...current, ...patch }))}
                  count={(doc.annotations || []).length}
                  onUndoLast={() => commit((d) => ({ ...d, annotations: (d.annotations || []).slice(0, -1) }))}
                  onClear={() => commit((d) => ({ ...d, annotations: [] }))}
                />
              ) : mode === "text" ? (
                <TextPanel
                  texts={doc.texts}
                  selectedId={selectedTextId}
                  onSelect={setSelectedTextId}
                  onAdd={() => addText()}
                  onUpdate={updateText}
                  onDelete={deleteText}
                  onDragState={setInteractive}
                />
              ) : mode === "enhance" ? (
                <EnhancePanel
                  tierId={enhanceTier}
                  onTier={chooseEnhanceTier}
                  settings={enhanceSettings}
                  onSettings={(patch, toCustom) => {
                    setEnhanceSettings((current) => ({ ...current, ...patch }));
                    if (toCustom) setEnhanceTier("custom");
                  }}
                  source={out}
                  target={enhanceTarget}
                  canApply={hasImage}
                  applying={busy === "enhance"}
                  onApply={onApplyEnhance ? applyEnhance : null}
                />
              ) : (
                <InpaintPanel
                  prompt={inpaintPrompt}
                  negative={inpaintNegative}
                  onPrompt={setInpaintPrompt}
                  onNegative={setInpaintNegative}
                  presetMode={presetMode}
                  onPresetMode={setPresetMode}
                  activePreset={activePreset}
                  onPreset={choosePreset}
                  onSyncMain={syncInpaintFromMain}
                  onInsertCard={insertCard}
                  onFocusField={(field) => {
                    focusFieldRef.current = field;
                  }}
                  params={inpaintParams}
                  onParams={(patch) => setInpaintParams((current) => ({ ...current, ...patch }))}
                  target={target}
                  notice={inpaintNotice}
                  canApply={Boolean(mask) && !locked && !viewing && !pendingReplace}
                  medium={plan?.medium}
                  applying={busy === "inpaint"}
                  onApply={onApplyInpaint ? applyInpaint : null}
                />
              )}
            </div>
            </ActiveSliderContext.Provider>

            <footer className="pe-inspector-footer">
              {pendingReplace ? (
                <div className="pe-save-toast is-error" role="alert">
                  <span>当前修改尚未导出，换图会清空全部修改（原图不受影响）。</span>
                  <div className="pe-footer-actions" style={{ marginTop: 6 }}>
                    <button
                      type="button"
                      className="pe-btn pe-btn-danger"
                      onClick={() => {
                        const request = pendingReplace;
                        setPendingReplace(null);
                        loadSource(request);
                      }}
                    >
                      换图并清空
                    </button>
                    <button
                      type="button"
                      className="pe-btn"
                      onClick={() => {
                        pendingReplace.revoke?.();
                        setPendingReplace(null);
                      }}
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : null}
              {toast ? (
                <div className={`pe-save-toast is-${toast.kind}`} role={toast.kind === "error" ? "alert" : "status"}>
                  {toast.text}
                </div>
              ) : null}
              {inpaint && hasImage && workshop ? (
                <InpaintActions workshop={workshop} plan={plan} result={result} viewing={viewing}
                  onView={() => setView("result")} onAdopt={adoptResult} onRun={runInpaint}
                  running={running} busy={busy} error={runError} painted={Boolean(mask)}
                  ready={Boolean(maskPreview && !pendingReplace)} />
              ) : <>
              <div className="pe-export-row">
                <select aria-label="导出格式" value={format} onChange={(event) => setFormat(event.target.value)}>
                  {E.EXPORT_FORMATS.map((item) => (
                    <option key={item.mime} value={item.mime}>{item.label}</option>
                  ))}
                </select>
                <input type="text" aria-label="另存文件名" placeholder="留空自动生成文件名" value={filename} onChange={(event) => setFilename(event.target.value)} />
              </div>

              <label className="pe-privacy-toggle" title={stripMetadata ? undefined : "PNG 文字元数据因重新编码本来就不会带出；关闭后只保留像素中的隐写位。"}>
                <input type="checkbox" checked={stripMetadata} onChange={(event) => setStripMetadata(event.target.checked)} />
                <span>本地另存和下载时清理隐写（分享副本始终去参数并核验）</span>
              </label>

              <div className="pe-footer-actions">
                <button
                  type="button"
                  className="pe-btn pe-btn-primary"
                  data-pe-action="save-library"
                  disabled={!hasImage || Boolean(busy)}
                  title="另存为保存目录目录里的新文件，不覆盖原图"
                  onClick={saveToLibrary}
                >
                  <Save size={14} />
                  <span>{busy === "save" ? "保存中…" : "另存到保存目录"}</span>
                </button>
                <button type="button" className="pe-btn" data-pe-action="download" disabled={!hasImage || Boolean(busy)} onClick={downloadCopy}>
                  <Download size={14} />
                  <span>{busy === true ? "导出中…" : "下载副本"}</span>
                </button>
                <ShareExport
                  className="pe-btn pe-btn-wide"
                  disabled={Boolean(busy) || privateSource}
                  label={privateSource ? "私密原图 · 已停用分享" : undefined}
                  image={pipeline && doc && {
                    ...E.outputSize(doc),
                    render: canvas => pipeline.render(doc, { target: canvas, scale: 1 }),
                    description: `修图结果 · ${doc.geometry.crop ? "已裁剪" : "未裁剪"} · ${doc.mosaic.length ? "请核对打码区域" : "未打码"}。`,
                  }}
                />
                {onSendToImg2Img ? (
                  <button type="button" className="pe-btn" data-pe-action="send-img2img" disabled={!hasImage || Boolean(busy)} title="把当前修图结果设为图生图底图（不会提交生成）" onClick={() => sendTo("img2img")}>
                    <ImagePlus size={14} />
                    <span>设为图生图底图</span>
                  </button>
                ) : null}
                {onSendToReference ? (
                  <button type="button" className="pe-btn" data-pe-action="send-reference" disabled={!hasImage || Boolean(busy)} title="把当前修图结果添加为精准参考（不会提交生成）" onClick={() => sendTo("reference")}>
                    <Crosshair size={14} />
                    <span>添加为精准参考</span>
                  </button>
                ) : null}
              </div>
              </>}
            </footer>
          </aside>
        </div>
      </div>
    </FeatureDialog>
  );
}

import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  RotateCcw,
  Undo2,
  Brush,
  Minus,
  MoveUpRight,
  Square,
  Circle,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2,
  Plus,
  Trash2,
  Bold,
  Grid2x2Check,
  Eraser,
  CornerDownLeft,
  RefreshCw,
  Search,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { api } from "../lib/api.mjs";
import {
  ADJUSTMENT_FIELDS,
  ADJUSTMENT_GROUPS,
  FILTER_PRESETS,
  ANNOTATION_TOOLS,
  ANNOTATION_COLORS,
  CURVE_CHANNELS,
  HSL_BANDS,
  DEFAULT_CURVE,
  DEFAULT_CURVE_POINTS,
  DEFAULT_HSL,
  DEFAULT_SPLIT_TONE,
  DEFAULT_GRADING,
  buildCurveLut,
  normalizeCurvePoints,
  normalizeGrading,
  isNeutralCurve,
  isNeutralCurvePoints,
  isNeutralHsl,
  isNeutralSplitTone,
  isNeutralGrading,
  normalizeFilter,
  CROP_ASPECT_PRESETS,
  MOSAIC_STYLES,
  MOSAIC_TOOLS,
  BRUSH_LIMITS,
  TEXT_FONTS,
  alignmentHint,
  isNeutralAdjustments,
  INPAINT_PRESETS,
  ENHANCE_TIERS,
  ENHANCE_SCALES,
  OPUS_FREE_AREA,
} from "../lib/photo-editor-engine.mjs";

const SOLID_SWATCHES = ["#111111", "#ffffff", "#7f7f7f", "#e04848", "#f3b63f", "#3d7be0"];
const TEXT_SWATCHES = ["#ffffff", "#111111", "#ff5a7a", "#ffd23f", "#4fd1c5", "#5b8cff"];

export const ActiveSliderContext = createContext({
  activeId: null,
  setActiveId: () => {},
  onEscapeGuard: () => {},
  onStepCommit: () => {},
});

function stepDecimals(step) {
  const s = String(step);
  const dot = s.indexOf(".");
  return dot === -1 ? 0 : s.length - dot - 1;
}

function snapValue(raw, min, max, step) {
  const clamped = Math.min(max, Math.max(min, raw));
  const decimals = stepDecimals(step);
  const snapped = Math.round((clamped - min) / step) * step + min;
  const bounded = Math.min(max, Math.max(min, snapped));
  return decimals > 0 ? Number(bounded.toFixed(decimals)) : Math.round(bounded);
}

function Slider({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  defaultValue,
  onChange,
  onReset,
  onDragState,
  format,
  className = "",
}) {
  const { activeId, setActiveId, onEscapeGuard, onStepCommit } = useContext(ActiveSliderContext);
  const isActive = activeId === id;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const inputRef = useRef(null);
  const valueBtnRef = useRef(null);
  const resolvedDefault = defaultValue !== undefined ? defaultValue : (min <= 0 && max >= 0 ? 0 : min);
  const decimals = stepDecimals(step);
  const isDefault = Math.abs(Number(value) - Number(resolvedDefault)) < 1e-6;
  const displayText = format ? format(value) : `${value > 0 && min < 0 ? "+" : ""}${value}${unit}`;

  useEffect(() => {
    if (!isActive && editing) setEditing(false);
  }, [isActive, editing]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const openNumberEdit = (event) => {
    event.stopPropagation();
    setActiveId(id);
    setDraft(decimals > 0 ? Number(value).toFixed(decimals) : String(Math.round(Number(value))));
    setEditing(true);
  };

  const commitDraft = () => {
    const parsed = Number(String(draft).trim().replace(/[°%px\s]+$/gi, ""));
    setEditing(false);
    if (Number.isFinite(parsed)) {
      const next = snapValue(parsed, min, max, step);
      if (Math.abs(next - Number(value)) >= 1e-6) {
        onChange(next);
        onStepCommit?.();
      }
    }
  };

  const cancelDraft = () => {
    onEscapeGuard?.();
    setEditing(false);
    requestAnimationFrame(() => valueBtnRef.current?.focus?.());
  };

  const stepBy = (dir, event) => {
    event.stopPropagation();
    setActiveId(id);
    const next = snapValue(Number(value) + dir * step, min, max, step);
    if (Math.abs(next - Number(value)) >= 1e-6) {
      onChange(next);
      onStepCommit?.();
    }
  };

  const handleReset = (event) => {
    event?.stopPropagation?.();
    setActiveId(id);
    if (onReset) onReset();
    else onChange(resolvedDefault);
    onStepCommit?.();
  };

  return (
    <div
      className={`pe-slider-row${isActive ? " is-active" : ""}${className ? ` ${className}` : ""}`}
      data-pe-slider={id}
      data-pe-slider-active={isActive ? "true" : "false"}
      onClick={(event) => {
        event.stopPropagation();
        if (!isActive) setActiveId(id);
      }}
    >
      <div className="pe-slider-meta">
        <label htmlFor={id} onDoubleClick={handleReset} title="点击展开微调，双击复位">
          {label}
        </label>
        <div className="pe-slider-meta-right">
          {isActive ? (
            <div className="pe-slider-controls" role="group" aria-label={`${label} 微调`}>
              <button
                type="button"
                className="pe-slider-step-btn"
                data-pe-slider-action="dec"
                aria-label={`微调减少 ${label}`}
                title={`减少 ${step}${unit}`}
                disabled={Number(value) <= min + 1e-6}
                onClick={(event) => stepBy(-1, event)}
              >
                <ChevronLeft size={12} />
              </button>
              <button
                type="button"
                className="pe-slider-step-btn"
                data-pe-slider-action="reset"
                aria-label={`还原 ${label}`}
                title="一键还原默认值"
                disabled={isDefault}
                onClick={handleReset}
              >
                <RotateCcw size={11} />
              </button>
              <button
                type="button"
                className="pe-slider-step-btn"
                data-pe-slider-action="inc"
                aria-label={`微调增加 ${label}`}
                title={`增加 ${step}${unit}`}
                disabled={Number(value) >= max - 1e-6}
                onClick={(event) => stepBy(1, event)}
              >
                <ChevronRight size={12} />
              </button>
            </div>
          ) : null}
          {editing ? (
            <input
              ref={inputRef}
              type="text"
              inputMode="decimal"
              className="pe-slider-num-input"
              aria-label={`输入 ${label} 数值`}
              value={draft}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={commitDraft}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  event.stopPropagation();
                  commitDraft();
                  requestAnimationFrame(() => valueBtnRef.current?.focus?.());
                } else if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  cancelDraft();
                }
              }}
            />
          ) : (
            <button
              ref={valueBtnRef}
              type="button"
              className="pe-slider-value"
              data-pe-slider-value={id}
              title="点击直接输入数值"
              onClick={openNumberEdit}
            >
              {displayText}
            </button>
          )}
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onFocus={() => setActiveId(id)}
        onChange={(event) => onChange(Number(event.target.value))}
        onPointerDown={() => {
          setActiveId(id);
          onDragState?.(true);
        }}
        onPointerUp={() => onDragState?.(false)}
        onPointerCancel={() => onDragState?.(false)}
        onDoubleClick={handleReset}
      />
    </div>
  );
}

function Segment({ label, items, value, onChange }) {
  return (
    <div className="pe-segment" role="group" aria-label={label}>
      {items.map((item) => (
        <button key={item.id} type="button" aria-pressed={value === item.id} onClick={() => onChange(item.id)}>
          {item.label}
        </button>
      ))}
    </div>
  );
}

function Swatches({ label, colors, value, onChange }) {
  return (
    <div className="pe-swatch-row" role="group" aria-label={label}>
      {colors.map((color) => (
        <button
          key={color}
          type="button"
          className={`pe-swatch${value === color ? " is-active" : ""}`}
          style={{ background: color }}
          aria-label={`${label} ${color}`}
          aria-pressed={value === color}
          onClick={() => onChange(color)}
        />
      ))}
      <input type="color" aria-label={`${label}自定义`} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  );
}

function HistogramCard({ histogram }) {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !histogram?.count) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)),
      h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    // 用平方根压缩峰值，避免纯色背景把其他区间压成一条线
    let peak = 1;
    for (const channel of [histogram.r, histogram.g, histogram.b]) for (let i = 1; i < 255; i++) peak = Math.max(peak, Math.sqrt(channel[i]));
    const draw = (channel, color) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i < 256; i++) ctx.lineTo((i / 255) * w, h - Math.min(1, Math.sqrt(channel[i]) / peak) * (h - 2));
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    ctx.globalCompositeOperation = "screen";
    draw(histogram.r, "rgba(255, 70, 80, 0.55)");
    draw(histogram.g, "rgba(70, 220, 120, 0.55)");
    draw(histogram.b, "rgba(80, 140, 255, 0.55)");
    ctx.globalCompositeOperation = "source-over";
  }, [histogram]);
  const shadowClip = histogram?.count ? (histogram.l[0] + histogram.l[1]) / histogram.count : 0;
  const highlightClip = histogram?.count ? (histogram.l[254] + histogram.l[255]) / histogram.count : 0;
  return (
    <div className="pe-histogram-card" data-testid="photo-editor-histogram" data-samples={histogram?.count || 0}>
      <div className="pe-histogram-head">
        <span>直方图（RGB）</span>
        <span title="纯黑 / 纯白像素占比，过高说明暗部或高光细节丢失">
          暗部溢出 {(shadowClip * 100).toFixed(1)}% · 高光溢出 {(highlightClip * 100).toFixed(1)}%
        </span>
      </div>
      <canvas ref={canvasRef} className="pe-histogram-canvas" role="img" aria-label="当前预览的 RGB 直方图" />
    </div>
  );
}

const CURVE_STROKE = { rgb: "#4d8bf5", r: "#e5484d", g: "#46a758", b: "#3b82f6" };

function ToneCurveEditor({ curve, histogram, onChange, onResetChannel, onResetAll, onDragState }) {
  const [channel, setChannel] = useState("rgb");
  const canvasRef = useRef(null);
  const dragRef = useRef(null);
  const points = useMemo(() => normalizeCurvePoints(curve?.[channel]), [curve, channel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(120, canvas.clientWidth || 220);
    const cssH = Math.max(100, canvas.clientHeight || 150);
    const w = Math.round(cssW * dpr), h = Math.round(cssH * dpr);
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    const pad = 8 * dpr;
    const gw = w - pad * 2, gh = h - pad * 2;
    const toX = (x) => pad + (x / 255) * gw;
    const toY = (y) => pad + ((255 - y) / 255) * gh;

    ctx.strokeStyle = "rgba(130, 148, 175, 0.24)";
    ctx.lineWidth = 1 * dpr;
    for (let k = 1; k < 4; k++) {
      const gx = pad + (gw * k) / 4;
      const gy = pad + (gh * k) / 4;
      ctx.beginPath(); ctx.moveTo(gx, pad); ctx.lineTo(gx, pad + gh); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(pad, gy); ctx.lineTo(pad + gw, gy); ctx.stroke();
    }
    ctx.setLineDash([3 * dpr, 3 * dpr]);
    ctx.beginPath(); ctx.moveTo(toX(0), toY(0)); ctx.lineTo(toX(255), toY(255)); ctx.stroke();
    ctx.setLineDash([]);

    const histChan = channel === "rgb" ? histogram?.l : histogram?.[channel];
    if (histChan && histogram?.count) {
      let peak = 1;
      for (let i = 1; i < 255; i++) peak = Math.max(peak, Math.sqrt(histChan[i]));
      ctx.beginPath();
      ctx.moveTo(toX(0), toY(0));
      for (let i = 0; i < 256; i++) {
        const ratio = Math.min(1, Math.sqrt(histChan[i]) / peak);
        ctx.lineTo(toX(i), pad + gh * (1 - ratio * 0.72));
      }
      ctx.lineTo(toX(255), toY(0));
      ctx.closePath();
      ctx.fillStyle = "rgba(130, 148, 175, 0.16)";
      ctx.fill();
    }

    const lut = buildCurveLut(points);
    ctx.strokeStyle = CURVE_STROKE[channel] || CURVE_STROKE.rgb;
    ctx.lineWidth = 2 * dpr;
    ctx.beginPath();
    for (let x = 0; x < 256; x++) {
      const px = toX(x), py = toY(lut[x]);
      if (x === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    for (const [cx, cy] of points) {
      ctx.beginPath();
      ctx.arc(toX(cx), toY(cy), 4.2 * dpr, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 1.8 * dpr;
      ctx.strokeStyle = CURVE_STROKE[channel] || CURVE_STROKE.rgb;
      ctx.stroke();
    }
  }, [points, channel, histogram]);

  const toCurveCoords = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const pad = 8;
    const gw = Math.max(1, rect.width - pad * 2);
    const gh = Math.max(1, rect.height - pad * 2);
    const x = Math.round(Math.min(255, Math.max(0, ((event.clientX - rect.left - pad) / gw) * 255)));
    const y = Math.round(Math.min(255, Math.max(0, (1 - (event.clientY - rect.top - pad) / gh) * 255)));
    return [x, y];
  };

  const findNearPoint = (x, y, maxDist = 18) => {
    let best = -1, bestD = maxDist;
    points.forEach(([px, py], i) => {
      const d = Math.hypot(px - x, py - y);
      if (d < bestD) { best = i; bestD = d; }
    });
    return best;
  };

  const handlePointerDown = (event) => {
    if (event.button === 2) return;
    event.preventDefault();
    const [x, y] = toCurveCoords(event);
    const near = findNearPoint(x, y);
    let working = points.map((p) => [...p]);
    let idx = near;
    if (idx === -1) {
      if (working.length >= 16) return;
      working.push([x, y]);
      working.sort((a, b) => a[0] - b[0]);
      idx = working.findIndex((p) => p[0] === x && p[1] === y);
      onChange(channel, working);
    }
    dragRef.current = { idx, working };
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onDragState?.(true);
  };

  const handlePointerMove = (event) => {
    if (!dragRef.current) return;
    const [x, y] = toCurveCoords(event);
    const { idx, working } = dragRef.current;
    const next = working.map((p) => [...p]);
    if (idx === 0) {
      next[0] = [0, y];
    } else if (idx === next.length - 1) {
      next[idx] = [255, y];
    } else {
      const minX = next[idx - 1][0] + 2;
      const maxX = next[idx + 1][0] - 2;
      next[idx] = [Math.min(maxX, Math.max(minX, x)), y];
    }
    dragRef.current.working = next;
    onChange(channel, next);
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onDragState?.(false);
  };

  const removePointAt = (event) => {
    event.preventDefault();
    const [x, y] = toCurveCoords(event);
    const idx = findNearPoint(x, y, 22);
    if (idx > 0 && idx < points.length - 1) {
      const next = points.filter((_, i) => i !== idx);
      onChange(channel, next);
    }
  };

  const channelNeutral = isNeutralCurvePoints(points);
  const allNeutral = isNeutralCurve(curve);

  return (
    <details className="pe-cr-fold" data-pe-cr="curve">
      <summary>
        <span>色调曲线</span>
        {!allNeutral ? <span className="pe-cr-dot" aria-label="已调整" /> : null}
      </summary>
      <div className="pe-cr-body">
        <div className="pe-curve-channels" role="group" aria-label="曲线通道">
          {CURVE_CHANNELS.map((ch) => (
            <button
              key={ch.id}
              type="button"
              className="pe-btn"
              aria-pressed={channel === ch.id}
              data-pe-curve-channel={ch.id}
              onClick={() => setChannel(ch.id)}
            >
              {ch.label}
            </button>
          ))}
        </div>
        <canvas
          ref={canvasRef}
          className="pe-curve-canvas"
          data-testid="photo-editor-curve-canvas"
          aria-label="RGB 色调曲线画布，单击加点拖动，双击或右键删点"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onDoubleClick={removePointAt}
          onContextMenu={removePointAt}
        />
        <div className="pe-cr-actions">
          <button type="button" className="pe-btn" disabled={channelNeutral} onClick={() => onResetChannel(channel)}>
            <RotateCcw size={11} />
            <span>重置本通道</span>
          </button>
          <button type="button" className="pe-btn" disabled={allNeutral} onClick={onResetAll}>
            <span>重置全部曲线</span>
          </button>
        </div>
        <p className="pe-align-note">单击曲线空白处加点并拖动，双击或右键删除中间控制点；采用单调样条编译为 256 级 LUT。</p>
      </div>
    </details>
  );
}

function HslMixer({ hsl, onChange, onResetBand, onResetAll, onDragState }) {
  const [bandId, setBandId] = useState("red");
  const band = HSL_BANDS.find((b) => b.id === bandId) || HSL_BANDS[0];
  const val = hsl?.[band.id] || { h: 0, s: 0, l: 0 };
  const bandNeutral = !val.h && !val.s && !val.l;
  const allNeutral = isNeutralHsl(hsl);

  return (
    <details className="pe-cr-fold" data-pe-cr="hsl">
      <summary>
        <span>HSL 混色器（8 色）</span>
        {!allNeutral ? <span className="pe-cr-dot" aria-label="已调整" /> : null}
      </summary>
      <div className="pe-cr-body">
        <div className="pe-hsl-bands" role="group" aria-label="HSL 色域选择">
          {HSL_BANDS.map((b) => {
            const cur = hsl?.[b.id];
            const edited = Boolean(cur?.h || cur?.s || cur?.l);
            return (
              <button
                key={b.id}
                type="button"
                className={`pe-hsl-pill${bandId === b.id ? " is-active" : ""}${edited ? " is-edited" : ""}`}
                aria-pressed={bandId === b.id}
                data-pe-hsl-band={b.id}
                onClick={() => setBandId(b.id)}
              >
                <span className="pe-hsl-swatch" style={{ background: b.swatch }} aria-hidden="true" />
                <span>{b.label}</span>
              </button>
            );
          })}
        </div>
        <Slider
          id={`pe-hsl-${band.id}-h`}
          label={`${band.label} · 色相`}
          value={val.h}
          min={-100}
          max={100}
          defaultValue={0}
          onChange={(v) => onChange(band.id, { h: v })}
          onReset={() => onChange(band.id, { h: 0 })}
          onDragState={onDragState}
        />
        <Slider
          id={`pe-hsl-${band.id}-s`}
          label={`${band.label} · 饱和度`}
          value={val.s}
          min={-100}
          max={100}
          defaultValue={0}
          onChange={(v) => onChange(band.id, { s: v })}
          onReset={() => onChange(band.id, { s: 0 })}
          onDragState={onDragState}
        />
        <Slider
          id={`pe-hsl-${band.id}-l`}
          label={`${band.label} · 明度`}
          value={val.l}
          min={-100}
          max={100}
          defaultValue={0}
          onChange={(v) => onChange(band.id, { l: v })}
          onReset={() => onChange(band.id, { l: 0 })}
          onDragState={onDragState}
        />
        <div className="pe-cr-actions">
          <button type="button" className="pe-btn" disabled={bandNeutral} onClick={() => onResetBand(band.id)}>
            <RotateCcw size={11} />
            <span>重置{band.label}色</span>
          </button>
          <button type="button" className="pe-btn" disabled={allNeutral} onClick={onResetAll}>
            <span>重置全部 HSL</span>
          </button>
        </div>
      </div>
    </details>
  );
}

function SplitTonePanel({ splitTone, onChange, onReset, onDragState }) {
  const st = splitTone || DEFAULT_SPLIT_TONE;
  const neutral = isNeutralSplitTone(st);
  return (
    <details className="pe-cr-fold" data-pe-cr="split-tone">
      <summary>
        <span>颜色分级（分离色调）</span>
        {!neutral ? <span className="pe-cr-dot" aria-label="已调整" /> : null}
      </summary>
      <div className="pe-cr-body">
        <div className="pe-split-tone-preview" aria-hidden="true">
          <span style={{ background: `hsl(${st.shadowHue}, ${Math.max(18, st.shadowSat)}%, 42%)` }}>阴影 {st.shadowHue}°</span>
          <span style={{ background: `hsl(${st.highlightHue}, ${Math.max(18, st.highlightSat)}%, 56%)` }}>高光 {st.highlightHue}°</span>
        </div>
        <Slider
          id="pe-split-hi-hue"
          label="高光色相"
          className="pe-hue-slider"
          value={st.highlightHue}
          min={0}
          max={360}
          unit="°"
          defaultValue={DEFAULT_SPLIT_TONE.highlightHue}
          onChange={(v) => onChange({ highlightHue: v })}
          onReset={() => onChange({ highlightHue: DEFAULT_SPLIT_TONE.highlightHue })}
          onDragState={onDragState}
        />
        <Slider
          id="pe-split-hi-sat"
          label="高光饱和度"
          value={st.highlightSat}
          min={0}
          max={100}
          defaultValue={0}
          onChange={(v) => onChange({ highlightSat: v })}
          onReset={() => onChange({ highlightSat: 0 })}
          onDragState={onDragState}
        />
        <Slider
          id="pe-split-sh-hue"
          label="阴影色相"
          className="pe-hue-slider"
          value={st.shadowHue}
          min={0}
          max={360}
          unit="°"
          defaultValue={DEFAULT_SPLIT_TONE.shadowHue}
          onChange={(v) => onChange({ shadowHue: v })}
          onReset={() => onChange({ shadowHue: DEFAULT_SPLIT_TONE.shadowHue })}
          onDragState={onDragState}
        />
        <Slider
          id="pe-split-sh-sat"
          label="阴影饱和度"
          value={st.shadowSat}
          min={0}
          max={100}
          defaultValue={0}
          onChange={(v) => onChange({ shadowSat: v })}
          onReset={() => onChange({ shadowSat: 0 })}
          onDragState={onDragState}
        />
        <Slider
          id="pe-split-balance"
          label="高光/阴影平衡"
          value={st.balance}
          min={-100}
          max={100}
          defaultValue={0}
          onChange={(v) => onChange({ balance: v })}
          onReset={() => onChange({ balance: 0 })}
          onDragState={onDragState}
        />
        <div className="pe-cr-actions">
          <button type="button" className="pe-btn" disabled={neutral} onClick={onReset}>
            <RotateCcw size={11} />
            <span>重置分级</span>
          </button>
        </div>
      </div>
    </details>
  );
}

export function AdjustPanel({
  adjustments,
  filter,
  grading,
  histogram,
  onChange,
  onFilter,
  onFilterStrength,
  onCurveChange,
  onCurveResetChannel,
  onCurveResetAll,
  onHslChange,
  onHslResetBand,
  onHslResetAll,
  onSplitToneChange,
  onSplitToneReset,
  onResetAll,
  onDragState,
}) {
  const active = normalizeFilter(filter);
  const activeId = active?.id || "none";
  const normGrading = normalizeGrading(grading);
  const allNeutral = isNeutralAdjustments(adjustments) && !active && isNeutralGrading(normGrading);
  return (
    <>
      <section className="pe-section" data-pe-panel="adjust">
        <div className="pe-section-head">
          <h3>风格滤镜</h3>
          <button type="button" className="pe-btn" onClick={onResetAll} disabled={allNeutral}>
            <RotateCcw size={12} />
            <span>全部复位</span>
          </button>
        </div>
        <HistogramCard histogram={histogram} />
        <div className="pe-filter-grid" role="group" aria-label="风格滤镜">
          {FILTER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className={`pe-filter-chip${activeId === preset.id ? " is-active" : ""}`}
              aria-pressed={activeId === preset.id}
              data-pe-filter={preset.id}
              onClick={() => onFilter(preset.id)}
            >
              <span className="pe-filter-swatch" style={{ background: preset.swatch }} aria-hidden="true" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
        {active ? (
          <Slider
            id="pe-filter-strength"
            label="滤镜强度"
            value={active.strength}
            min={0}
            max={100}
            defaultValue={100}
            unit="%"
            onChange={onFilterStrength}
            onReset={() => onFilterStrength(100)}
            onDragState={onDragState}
          />
        ) : null}
      </section>
      {ADJUSTMENT_GROUPS.map((group) => (
        <section className="pe-section" key={group.id} data-pe-adjust-group={group.id}>
          <div className="pe-section-head">
            <h3>{group.label}</h3>
          </div>
          {ADJUSTMENT_FIELDS.filter((field) => field.group === group.id).map((field) => (
            <Slider
              key={field.key}
              id={`pe-adjust-${field.key}`}
              label={field.label}
              value={adjustments[field.key] ?? 0}
              min={field.min}
              max={field.max}
              step={field.step}
              defaultValue={0}
              unit={field.unit}
              onChange={(value) => onChange(field.key, value)}
              onReset={() => onChange(field.key, 0)}
              onDragState={onDragState}
            />
          ))}
        </section>
      ))}
      <section className="pe-section" data-pe-panel="camera-raw">
        <div className="pe-section-head">
          <h3>专业调色（Camera Raw）</h3>
        </div>
        <ToneCurveEditor
          curve={normGrading.curve}
          histogram={histogram}
          onChange={onCurveChange}
          onResetChannel={onCurveResetChannel}
          onResetAll={onCurveResetAll}
          onDragState={onDragState}
        />
        <HslMixer
          hsl={normGrading.hsl}
          onChange={onHslChange}
          onResetBand={onHslResetBand}
          onResetAll={onHslResetAll}
          onDragState={onDragState}
        />
        <SplitTonePanel
          splitTone={normGrading.splitTone}
          onChange={onSplitToneChange}
          onReset={onSplitToneReset}
          onDragState={onDragState}
        />
      </section>
      <p className="pe-align-note">点击任意参数行展开微调与还原键，点击数字可直接输入；滤镜与专业调色均支持撤销、分屏对比与全分辨率导出。</p>
    </>
  );
}

const ANNOTATION_ICONS = { brush: Brush, line: Minus, arrow: MoveUpRight, rect: Square, ellipse: Circle };

export function AnnotatePanel({ settings, width, defaultWidth = 6, onSettings, count, onUndoLast, onClear }) {
  return (
    <>
      <section className="pe-section" data-pe-panel="annotate">
        <div className="pe-section-head">
          <h3>标注工具</h3>
          <button type="button" className="pe-btn pe-btn-danger" onClick={onClear} disabled={!count}>
            <Trash2 size={12} />
            <span>清空标注</span>
          </button>
        </div>
        <div className="pe-annotate-tools" role="group" aria-label="标注工具">
          {ANNOTATION_TOOLS.map((tool) => {
            const Icon = ANNOTATION_ICONS[tool.id];
            return (
              <button key={tool.id} type="button" className="pe-btn" aria-pressed={settings.tool === tool.id} data-pe-annotate={tool.id} onClick={() => onSettings({ tool: tool.id })}>
                <Icon size={15} />
                <span>{tool.label}</span>
              </button>
            );
          })}
        </div>
        <div className="pe-field">
          <span>颜色</span>
          <Swatches label="标注颜色" colors={ANNOTATION_COLORS} value={settings.color} onChange={(value) => onSettings({ color: value })} />
        </div>
        <Slider id="pe-annotate-width" label="线宽（原图像素）" value={width} min={1} max={120} defaultValue={defaultWidth} unit="px" onChange={(value) => onSettings({ width: value })} onReset={() => onSettings({ width: null })} />
        <Slider id="pe-annotate-opacity" label="不透明度" value={settings.opacity} min={5} max={100} defaultValue={100} unit="%" onChange={(value) => onSettings({ opacity: value })} onReset={() => onSettings({ opacity: 100 })} />
      </section>
      <section className="pe-section">
        <div className="pe-section-head">
          <h3>已画 {count} 笔</h3>
          <button type="button" className="pe-btn" onClick={onUndoLast} disabled={!count}>
            <Undo2 size={12} />
            <span>删掉最后一笔</span>
          </button>
        </div>
        <p className="pe-align-note">在画面上拖动绘制；按住 Shift 让直线 / 箭头吸附 45°、矩形 / 椭圆保持正方 / 正圆。标注是独立矢量层，跟随裁剪与旋转，可撤销；导出时烘焙进像素。</p>
      </section>
    </>
  );
}

export function CropPanel({ geometry, orientedWidth, orientedHeight, aspectId, onAspect, onRotate, onFlip, onSnap64, onResetCrop, onResetGeometry }) {
  const crop = geometry.crop || { x: 0, y: 0, width: orientedWidth, height: orientedHeight };
  const hint = alignmentHint(crop.width, crop.height);
  const changed = geometry.rotation || geometry.flipH || geometry.flipV || geometry.crop;
  return (
    <>
      <section className="pe-section" data-pe-panel="crop">
        <div className="pe-section-head">
          <h3>裁剪比例</h3>
          <button type="button" className="pe-btn" onClick={onResetCrop} disabled={!geometry.crop}>
            <RotateCcw size={12} />
            <span>清除裁剪</span>
          </button>
        </div>
        <div className="pe-ratio-grid" role="group" aria-label="裁剪比例预设">
          {CROP_ASPECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="pe-btn"
              aria-pressed={aspectId === preset.id}
              data-pe-aspect={preset.id}
              onClick={() => onAspect(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <p className="pe-align-note" data-pe-align={hint.aligned ? "aligned" : "unaligned"}>
          裁剪尺寸 {hint.width} × {hint.height}
          {hint.aligned
            ? "，已是 64 的倍数，可直接送回 NovelAI。"
            : `，不是 64 的倍数；送回 NovelAI 时会对齐为 ${hint.snappedWidth} × ${hint.snappedHeight}。`}
        </p>
        <button type="button" className="pe-btn" onClick={onSnap64} disabled={hint.aligned || orientedWidth < 64 || orientedHeight < 64}>
          <Grid2x2Check size={14} />
          <span>裁剪框对齐到 64 倍数</span>
        </button>
      </section>
      <section className="pe-section">
        <div className="pe-section-head">
          <h3>旋转与翻转</h3>
          <button type="button" className="pe-btn" onClick={onResetGeometry} disabled={!changed}>
            <RotateCcw size={12} />
            <span>全部复位</span>
          </button>
        </div>
        <div className="pe-field-grid">
          <button type="button" className="pe-btn" onClick={() => onRotate(-90)}>
            <RotateCcw size={14} />
            <span>左转 90°</span>
          </button>
          <button type="button" className="pe-btn" onClick={() => onRotate(90)}>
            <RotateCw size={14} />
            <span>右转 90°</span>
          </button>
          <button type="button" className="pe-btn" aria-pressed={geometry.flipH} onClick={() => onFlip("horizontal")}>
            <FlipHorizontal2 size={14} />
            <span>水平翻转</span>
          </button>
          <button type="button" className="pe-btn" aria-pressed={geometry.flipV} onClick={() => onFlip("vertical")}>
            <FlipVertical2 size={14} />
            <span>垂直翻转</span>
          </button>
        </div>
        <p className="pe-align-note">在画面上拖动可重新框选；拖动框内移动、拖动八个手柄调整。离开裁剪页后画面按裁剪结果显示，打码与文字跟随画面内容。</p>
      </section>
    </>
  );
}

export function MosaicPanel({ settings, onSettings, brushSize, onBrushSize, opCount, onClear }) {
  const style = MOSAIC_STYLES.find((item) => item.id === settings.style) || MOSAIC_STYLES[0];
  const usesBrush = settings.tool === "brush" || settings.tool === "erase";
  return (
    <>
      <section className="pe-section" data-pe-panel="mosaic">
        <div className="pe-section-head">
          <h3>打码样式</h3>
          <button type="button" className="pe-btn pe-btn-danger" onClick={onClear} disabled={!opCount}>
            <Trash2 size={12} />
            <span>清空打码</span>
          </button>
        </div>
        <Segment label="打码样式" items={MOSAIC_STYLES} value={settings.style} onChange={(value) => onSettings({ style: value })} />
        {style.sizeLabel ? (
          <Slider
            id="pe-mosaic-size"
            label={style.sizeLabel}
            value={settings.sizes[style.id]}
            min={style.min}
            max={style.max}
            defaultValue={style.defaultSize}
            unit="px"
            onChange={(value) => onSettings({ sizes: { ...settings.sizes, [style.id]: value } })}
            onReset={() => onSettings({ sizes: { ...settings.sizes, [style.id]: style.defaultSize } })}
          />
        ) : (
          <Swatches label="遮挡颜色" colors={SOLID_SWATCHES} value={settings.color} onChange={(value) => onSettings({ color: value })} />
        )}
      </section>
      <section className="pe-section">
        <div className="pe-section-head">
          <h3>涂抹方式</h3>
        </div>
        <Segment label="打码工具" items={MOSAIC_TOOLS} value={settings.tool} onChange={(value) => onSettings({ tool: value })} />
        {usesBrush ? (
          <Slider
            id="pe-brush-size"
            label="笔刷直径"
            value={brushSize}
            min={BRUSH_LIMITS.min}
            max={BRUSH_LIMITS.max}
            defaultValue={48}
            unit="px"
            onChange={onBrushSize}
            onReset={() => onBrushSize(48)}
          />
        ) : null}
        <p className="pe-align-note">
          {settings.tool === "erase" ? (
            <>
              <Eraser size={12} /> 橡皮只擦掉已涂的打码，不会改动底图。
            </>
          ) : settings.tool === "brush" ? (
            "按 [ / ] 调整笔刷大小，圆形光标即实际涂抹范围。"
          ) : (
            "在画面上拖出选区；按住 Shift 约束为正方形 / 正圆。"
          )}{" "}
          打码以独立图层保存、可撤销；导出时烘焙为真实像素，无法从成品还原。当前 {opCount} 笔。
        </p>
      </section>
    </>
  );
}

export function TextPanel({ texts, selectedId, onSelect, onAdd, onUpdate, onDelete, onDragState }) {
  const layer = texts.find((item) => item.id === selectedId) || null;
  return (
    <>
      <section className="pe-section" data-pe-panel="text">
        <div className="pe-section-head">
          <h3>文字图层</h3>
          <button type="button" className="pe-btn pe-btn-primary" onClick={onAdd} data-pe-action="add-text">
            <Plus size={12} />
            <span>添加文字</span>
          </button>
        </div>
        {texts.length ? (
          <div className="pe-layer-list" role="listbox" aria-label="文字图层">
            {texts.map((item, index) => (
              <div
                key={item.id}
                role="option"
                tabIndex={0}
                aria-selected={item.id === selectedId}
                className={`pe-layer-item${item.id === selectedId ? " is-selected" : ""}`}
                onClick={() => onSelect(item.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(item.id);
                  }
                }}
              >
                <span>{item.text.trim() ? item.text.split(/\r?\n/)[0] : `空白文字 ${index + 1}`}</span>
                <button type="button" className="pe-icon-btn" aria-label="删除这条文字" onClick={(event) => { event.stopPropagation(); onDelete(item.id); }}>
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="pe-align-note">点「添加文字」或在画面上双击放置文字；拖动移动，右下角圆点缩放，上方圆点旋转，双击改字，Delete 删除。</p>
        )}
      </section>
      {layer ? (
        <section className="pe-section" data-pe-panel="text-style">
          <div className="pe-section-head">
            <h3>文字样式</h3>
          </div>
          <textarea aria-label="文字内容" rows={3} value={layer.text} onChange={(event) => onUpdate(layer.id, { text: event.target.value }, "text")} />
          <div className="pe-field-grid">
            <label className="pe-field">
              <span>字体</span>
              <select value={layer.font} onChange={(event) => onUpdate(layer.id, { font: event.target.value }, "font")}>
                {TEXT_FONTS.map((font) => (
                  <option key={font.id} value={font.id}>{font.label}</option>
                ))}
              </select>
            </label>
            <label className="pe-field">
              <span>字号（原图像素）</span>
              <input type="number" min={6} max={1200} value={layer.fontSize} onChange={(event) => onUpdate(layer.id, { fontSize: Number(event.target.value) }, "fontSize")} />
            </label>
          </div>
          <button type="button" className="pe-btn" aria-pressed={layer.bold} onClick={() => onUpdate(layer.id, { bold: !layer.bold })}>
            <Bold size={14} />
            <span>加粗</span>
          </button>
          <div className="pe-field">
            <span>字色</span>
            <Swatches label="字色" colors={TEXT_SWATCHES} value={layer.color} onChange={(value) => onUpdate(layer.id, { color: value }, "color")} />
          </div>
          <div className="pe-field">
            <span>描边颜色</span>
            <Swatches label="描边颜色" colors={TEXT_SWATCHES} value={layer.strokeColor} onChange={(value) => onUpdate(layer.id, { strokeColor: value }, "strokeColor")} />
          </div>
          <Slider id="pe-text-stroke" label="描边粗细" value={layer.strokeWidth} min={0} max={40} step={0.5} defaultValue={4} unit="px" onChange={(value) => onUpdate(layer.id, { strokeWidth: value }, "strokeWidth")} onReset={() => onUpdate(layer.id, { strokeWidth: 4 })} onDragState={onDragState} />
          <label className="pe-privacy-toggle">
            <input type="checkbox" checked={layer.background} onChange={(event) => onUpdate(layer.id, { background: event.target.checked })} />
            <span>文字底框</span>
          </label>
          {layer.background ? (
            <>
              <Swatches label="底框颜色" colors={["#000000", "#ffffff", "#1d2a44", "#ff5a7a", "#ffd23f"]} value={layer.backgroundColor} onChange={(value) => onUpdate(layer.id, { backgroundColor: value }, "backgroundColor")} />
              <Slider id="pe-text-bg-opacity" label="底框不透明度" value={Math.round(layer.backgroundOpacity * 100)} min={0} max={100} defaultValue={55} unit="%" onChange={(value) => onUpdate(layer.id, { backgroundOpacity: value / 100 }, "backgroundOpacity")} onReset={() => onUpdate(layer.id, { backgroundOpacity: 0.55 })} onDragState={onDragState} />
            </>
          ) : null}
          <Slider id="pe-text-opacity" label="不透明度" value={Math.round(layer.opacity * 100)} min={5} max={100} defaultValue={100} unit="%" onChange={(value) => onUpdate(layer.id, { opacity: value / 100 }, "opacity")} onReset={() => onUpdate(layer.id, { opacity: 1 })} onDragState={onDragState} />
          <Slider id="pe-text-rotation" label="旋转" value={layer.rotation} min={-180} max={180} defaultValue={0} unit="°" onChange={(value) => onUpdate(layer.id, { rotation: value }, "rotation")} onReset={() => onUpdate(layer.id, { rotation: 0 })} onDragState={onDragState} />
        </section>
      ) : null}
    </>
  );
}

/* ------------------------------ 局部重绘（#34） ------------------------------ */

// 只取可直接拼进提示词的片段类卡片。
const INPAINT_CARD_KINDS = ["snippet", "style", "starter", "character", "negative", "favorite"];

function CardDrawer({ onInsert }) {
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  // 只在第一次展开时读取本地资料库，不展开不发请求。
  useEffect(() => {
    if (!open || entries) return undefined;
    let alive = true;
    api("/api/library")
      .then((data) => {
        if (alive) setEntries((data.entries || []).filter((entry) => INPAINT_CARD_KINDS.includes(entry.kind) && String(entry.text || "").trim()));
      })
      .catch((err) => {
        if (alive) setError(err.message || "卡片库读取失败。");
      });
    return () => {
      alive = false;
    };
  }, [open, entries]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries || [];
    return (q ? list.filter((entry) => `${entry.title || ""} ${entry.text || ""} ${entry.category || ""}`.toLowerCase().includes(q)) : list).slice(0, 60);
  }, [entries, query]);
  return (
    <details className="pe-inpaint-card-drawer" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>从卡片库插入</summary>
      <input type="search" aria-label="搜索卡片" placeholder="搜索卡片名称或内容…" value={query} onChange={(event) => setQuery(event.target.value)} />
      {error ? <p className="pe-save-toast is-error" role="alert">{error}</p> : null}
      {!entries && !error ? <small className="pe-field">正在读取本地卡片库…</small> : null}
      {entries && !shown.length ? <small className="pe-field">{entries.length ? "没有匹配的卡片。" : "卡片库里还没有片段卡片。"}</small> : null}
      <div className="pe-inpaint-card-list" role="list">
        {shown.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="listitem"
            className="pe-inpaint-card-item"
            title={entry.text}
            data-pe-card={entry.id}
            onClick={() => onInsert(entry)}
          >
            <strong>{entry.title || "未命名卡片"}</strong>
            <small>{entry.kind === "negative" ? "负面 · " : ""}{String(entry.text).slice(0, 60)}</small>
          </button>
        ))}
      </div>
    </details>
  );
}

export function InpaintPanel({
  prompt,
  negative,
  onPrompt,
  onNegative,
  presetMode,
  onPresetMode,
  activePreset,
  onPreset,
  onSyncMain,
  onInsertCard,
  onFocusField,
  params,
  onParams,
  target,
  notice,
  canApply,
  applying,
  medium,
  onApply,
}) {
  return (
    <>
      <section className="pe-section" data-pe-panel="inpaint">
        <div className="pe-section-head">
          <h3>一键修复预设</h3>
        </div>
        <div className="pe-segment" role="group" aria-label="预设写入方式">
          <button type="button" aria-pressed={presetMode === "append"} onClick={() => onPresetMode("append")} title="保留之前预设加入的词，继续追加">叠加</button>
          <button type="button" aria-pressed={presetMode === "replace"} onClick={() => onPresetMode("replace")} title="只替换上一个预设加入的词，你自己写的词不动">替换上一个</button>
        </div>
        <div className="pe-inpaint-presets" role="group" aria-label="修复预设">
          {INPAINT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="pe-inpaint-preset-chip"
              aria-pressed={activePreset === preset.id}
              data-pe-preset={preset.id}
              onClick={() => onPreset(preset)}
            >
              <strong>{preset.label}</strong>
              <small>{preset.hint} · 强度 {preset.strength}</small>
            </button>
          ))}
        </div>
        {notice ? <p className="pe-save-toast is-error" role="status">{notice}</p> : null}
      </section>

      <section className="pe-section">
        <div className="pe-inpaint-prompt-box">
          <div className="pe-inpaint-prompt-head">
            <h3>重绘提示词</h3>
            <span className="pe-inpaint-prompt-actions">
              <button type="button" className="pe-btn" onClick={onSyncMain} title="重新读取主画布当前的正面 / 负面提示词">
                <RefreshCw size={12} />
                <span>同步主画布</span>
              </button>
            </span>
          </div>
          <textarea
            aria-label="重绘正面提示词"
            rows={4}
            value={prompt}
            placeholder="描述蒙版区域要画成什么…"
            onFocus={() => onFocusField("positive")}
            onChange={(event) => onPrompt(event.target.value)}
          />
          <textarea
            aria-label="重绘负面提示词"
            rows={3}
            value={negative}
            placeholder="不希望出现的内容…"
            onFocus={() => onFocusField("negative")}
            onChange={(event) => onNegative(event.target.value)}
          />
        </div>
        <CardDrawer onInsert={onInsertCard} />
        <small className="pe-field">{medium ? "Medium 使用固定负面词，编辑的负面词仅供返回主画布。" : "工坊生成保留主画布原提示词。选择「应用并返回」才会写回。"}</small>
      </section>

      <section className="pe-section">
        <div className="pe-section-head">
          <h3>重绘参数</h3>
        </div>
        <Slider id="pe-inpaint-strength" label="重绘强度 Strength" value={params.strength} min={0.01} max={1} step={0.01} defaultValue={1} format={(v) => v.toFixed(2)} onChange={(v) => onParams({ strength: v })} onReset={() => onParams({ strength: 1 })} />
        <small className="pe-field">1.00 重新生成选区。降低强度可保留更多原有细节。</small>
        <Slider id="pe-inpaint-noise" label="噪声 Noise" value={params.noise} min={0} max={0.99} step={0.01} defaultValue={0} format={(v) => v.toFixed(2)} onChange={(v) => onParams({ noise: v })} onReset={() => onParams({ noise: 0 })} />
        <Slider id="pe-inpaint-grow" label="蒙版扩展" value={params.grow} min={0} max={64} defaultValue={0} unit="px" onChange={(v) => onParams({ grow: v })} onReset={() => onParams({ grow: 0 })} />
        <Slider id="pe-inpaint-feather" label="边缘羽化" value={params.feather} min={0} max={48} defaultValue={12} unit="px" onChange={(v) => onParams({ feather: v })} onReset={() => onParams({ feather: 12 })} />
        <Slider id="pe-inpaint-opacity" label="蒙版显示不透明度" value={params.opacity} min={10} max={90} defaultValue={56} unit="%" onChange={(v) => onParams({ opacity: v })} onReset={() => onParams({ opacity: 56 })} />
        <p className="pe-align-note">
          紫色显示原始笔触。扩展会向外增加重绘范围，羽化会在边界两侧柔和混合底图和结果。显示不透明度只影响预览。
        </p>
      </section>

      <section className="pe-section">
        <p className="pe-align-note">快捷键（鼠标在蒙版画布上或焦点在蒙版工具里）：[ / ] 调笔刷，B 画笔，E 橡皮，Ctrl+Z 撤销蒙版，滚轮缩放，空格或中键拖动，H 手型。修图其他页的改动会带进底图；之后再改裁剪或旋转会清空蒙版。</p>
        {onApply ? (
          <>
            <button type="button" className="pe-btn" data-pe-action="apply-inpaint" disabled={!canApply || applying} onClick={onApply}>
              <CornerDownLeft size={14} />
              <span>{applying ? "正在准备…" : "应用并返回主画布"}</span>
            </button>
            <small className="pe-field">只填入局部重绘的底图、蒙版、提示词、强度 / 噪声和 {target.width} × {target.height}，不会自动生成。</small>
          </>
        ) : null}
      </section>
    </>
  );
}

/* ------------------------------ 画质增强（#34） ------------------------------ */

export function EnhancePanel({ tierId, onTier, settings, onSettings, source, target, onApply, applying, canApply }) {
  const free = target.area <= OPUS_FREE_AREA;
  return (
    <>
      <section className="pe-section" data-pe-panel="enhance">
        <div className="pe-section-head">
          <h3>增强档位</h3>
        </div>
        <div className="pe-enhance-tiers" role="group" aria-label="增强档位">
          {ENHANCE_TIERS.map((tier) => (
            <button key={tier.id} type="button" className="pe-enhance-tier-card" aria-pressed={tierId === tier.id} data-pe-tier={tier.id} onClick={() => onTier(tier)}>
              <strong>{tier.label}</strong>
              <small>{tier.hint}{tier.strength != null ? ` · ${tier.scale}× · 强度 ${tier.strength}` : ""}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="pe-section">
        <div className="pe-section-head">
          <h3>输出尺寸</h3>
        </div>
        <div className="pe-segment" role="group" aria-label="放大倍率">
          {ENHANCE_SCALES.map((scale) => (
            <button key={scale} type="button" aria-pressed={settings.scale === scale} onClick={() => onSettings({ scale })}>
              {scale}×
            </button>
          ))}
        </div>
        <p className="pe-align-note" data-testid="photo-editor-enhance-size">
          {source.width} × {source.height} → <strong>{target.width} × {target.height}</strong>（64 的倍数）{target.limited ? "，已限制在单边 4096 内" : ""}
        </p>
        <span className={`pe-opus-badge ${free ? "is-free" : "is-paid"}`} data-testid="photo-editor-opus-badge">
          {free
            ? `面积 ${target.area.toLocaleString()} ≤ ${OPUS_FREE_AREA.toLocaleString()}：Opus 条件免费范围（还需步数 ≤ 28 等条件，不保证 0 Anlas）`
            : `面积 ${target.area.toLocaleString()} 超过 ${OPUS_FREE_AREA.toLocaleString()}：会按付费计算 Anlas`}
        </span>
      </section>

      <section className="pe-section">
        <div className="pe-section-head">
          <h3>增强参数</h3>
        </div>
        <Slider
          id="pe-enhance-strength"
          label="变化强度 Strength"
          value={settings.strength}
          min={0.01}
          max={0.99}
          step={0.01}
          defaultValue={ENHANCE_TIERS.find((t) => t.id === tierId)?.strength ?? 0.2}
          format={(v) => v.toFixed(2)}
          onChange={(v) => onSettings({ strength: v }, true)}
          onReset={() => onSettings({ strength: ENHANCE_TIERS.find((t) => t.id === tierId)?.strength ?? 0.2 })}
        />
        <Slider
          id="pe-enhance-noise"
          label="噪声 Noise"
          value={settings.noise}
          min={0}
          max={0.99}
          step={0.01}
          defaultValue={ENHANCE_TIERS.find((t) => t.id === tierId)?.noise ?? 0}
          format={(v) => v.toFixed(2)}
          onChange={(v) => onSettings({ noise: v }, true)}
          onReset={() => onSettings({ noise: ENHANCE_TIERS.find((t) => t.id === tierId)?.noise ?? 0 })}
        />
        <label className="pe-field">
          <span>增强词（追加到主提示词末尾，已有的词不重复）</span>
          <textarea aria-label="增强词" rows={2} value={settings.words} onChange={(event) => onSettings({ words: event.target.value }, true)} />
        </label>
        <label className="pe-privacy-toggle">
          <input type="checkbox" checked={settings.appendWords} onChange={(event) => onSettings({ appendWords: event.target.checked })} />
          <span>应用时把增强词写进主提示词</span>
        </label>
        {onApply ? (
          <>
            <button type="button" className="pe-btn pe-btn-primary" data-pe-action="apply-enhance" disabled={!canApply || applying} onClick={onApply}>
              <Sparkles size={14} />
              <span>{applying ? "正在准备…" : "应用到主画布（图生图）"}</span>
            </button>
            <small className="pe-field">把当前修图结果设为图生图底图，宽高 {target.width} × {target.height}，填入强度 / 噪声；不会自动生成。</small>
          </>
        ) : null}
      </section>

    </>
  );
}

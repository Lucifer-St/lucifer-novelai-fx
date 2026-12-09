// 修图工坊（Photo Editor）纯本地、非破坏式引擎。
//
// 文档模型只保存「怎么改」：调色参数、方向/裁剪、打码操作与文字层，原图字节从不改写。
// 每次预览或导出都从原图重新烘焙：原图 → 方向/裁剪 → 调色（含滤镜预设、锐化/清晰度/颗粒）→ 打码 → 标注 → 文字 →（可选）剥离隐写。
// 坐标约定：
//   source   原图像素坐标（打码、标注与文字层都存这里，旋转/翻转/裁剪后仍跟随画面内容）
//   oriented 旋转+翻转后的整幅坐标（裁剪框存这里，与裁剪页看到的画面一致）
//   output   oriented 减去裁剪偏移，再乘预览缩放 scale（画布像素）
// 像素处理函数只依赖 {data,width,height}，可在 Node 中直接单测；Canvas 相关函数接收注入的 canvas 工厂。

export const PHOTO_EDITOR_MAX_PIXELS = 40_000_000;
export const HISTORY_LIMIT = 100;

/* ------------------------------------------------------------------ */
/* 调色                                                                */
/* ------------------------------------------------------------------ */

export const ADJUSTMENT_GROUPS = Object.freeze([
  Object.freeze({ id: "light", label: "光影" }),
  Object.freeze({ id: "color", label: "色彩" }),
  Object.freeze({ id: "detail", label: "质感" }),
]);

export const ADJUSTMENT_FIELDS = Object.freeze([
  { key: "exposure", label: "曝光", group: "light" },
  { key: "brightness", label: "亮度", group: "light" },
  { key: "contrast", label: "对比度", group: "light" },
  { key: "highlights", label: "高光", group: "light" },
  { key: "shadows", label: "阴影", group: "light" },
  { key: "whites", label: "白色色阶", group: "light" },
  { key: "blacks", label: "黑色色阶", group: "light" },
  { key: "vibrance", label: "自然饱和度", group: "color" },
  { key: "saturation", label: "饱和度", group: "color" },
  { key: "hue", label: "色相", group: "color", min: -180, max: 180, unit: "°" },
  { key: "temperature", label: "色温", group: "color" },
  { key: "tint", label: "色调", group: "color" },
  { key: "sharpen", label: "锐化", group: "detail", min: 0 },
  { key: "clarity", label: "清晰度", group: "detail" },
  { key: "dehaze", label: "去朦胧", group: "detail" },
  { key: "grain", label: "颗粒", group: "detail", min: 0 },
  { key: "vignette", label: "暗角", group: "detail" },
].map((field) => Object.freeze({ min: -100, max: 100, step: 1, unit: "", ...field })));

export const DEFAULT_ADJUSTMENTS = Object.freeze(
  Object.fromEntries(ADJUSTMENT_FIELDS.map(({ key }) => [key, 0])),
);

const clamp = (value, min, max) => (value < min ? min : value > max ? max : value);
const clamp01 = (value) => clamp(value, 0, 1);

export function normalizeAdjustments(input = {}) {
  const out = {};
  for (const { key, min, max } of ADJUSTMENT_FIELDS) {
    const value = Number(input?.[key]);
    out[key] = Number.isFinite(value) ? Math.round(clamp(value, min, max)) : 0;
  }
  return out;
}

export function isNeutralAdjustments(adjustments) {
  return ADJUSTMENT_FIELDS.every(({ key }) => !adjustments?.[key]);
}

export function adjustmentsKey(adjustments) {
  return ADJUSTMENT_FIELDS.map(({ key }) => adjustments?.[key] || 0).join(",");
}

/* ---- 一键风格滤镜：预设是一组调色增量，按强度叠加在手动调色之上，手动滑块值保持不变 ---- */

export const FILTER_PRESETS = Object.freeze([
  { id: "none", label: "原图", swatch: "linear-gradient(90deg,#8a8f98,#c9ccd2)", adjustments: {} },
  { id: "airy", label: "日系清透", swatch: "linear-gradient(90deg,#d8ecf4,#fdf6ee)", adjustments: { exposure: 10, brightness: 14, contrast: -12, highlights: -15, shadows: 22, saturation: -12, temperature: -8, tint: 3 } },
  { id: "teal-orange", label: "电影青橙", swatch: "linear-gradient(90deg,#1f5f6b,#e08a3c)", adjustments: { contrast: 22, highlights: -18, shadows: 8, saturation: 14, temperature: 12, tint: -10, clarity: 15, vignette: 18 } },
  { id: "film-warm", label: "胶片暖调", swatch: "linear-gradient(90deg,#7a4b2a,#f1c98a)", adjustments: { contrast: -6, shadows: 14, saturation: -10, temperature: 22, tint: 4, grain: 32, vignette: 14 } },
  { id: "pink-haze", label: "柔和粉雾", swatch: "linear-gradient(90deg,#f3c6d3,#fbeef2)", adjustments: { brightness: 12, contrast: -20, highlights: -12, shadows: 24, saturation: -14, tint: 18, temperature: 4 } },
  { id: "mono-contrast", label: "高对比黑白", swatch: "linear-gradient(90deg,#111,#f2f2f2)", adjustments: { saturation: -100, contrast: 42, clarity: 24, grain: 14, vignette: 10 } },
  { id: "night-blue", label: "暗夜冷蓝", swatch: "linear-gradient(90deg,#0e1a3a,#5b7fb8)", adjustments: { exposure: -10, contrast: 16, highlights: -10, saturation: -10, temperature: -32, tint: 4, vignette: 30 } },
  { id: "cyber-neon", label: "赛博霓虹", swatch: "linear-gradient(90deg,#3a0f6b,#ff3fb4,#29e3ff)", adjustments: { contrast: 24, saturation: 42, temperature: -16, tint: 26, clarity: 20, vignette: 22 } },
  { id: "vintage", label: "怀旧复古", swatch: "linear-gradient(90deg,#5d4a33,#d8c39a)", adjustments: { contrast: -10, saturation: -34, hue: 8, temperature: 18, tint: 6, grain: 38, vignette: 34 } },
].map((preset) => Object.freeze({ ...preset, adjustments: Object.freeze({ ...preset.adjustments }) })));

export function normalizeFilter(filter) {
  if (!filter) return null;
  const preset = FILTER_PRESETS.find((item) => item.id === filter.id);
  if (!preset || preset.id === "none") return null;
  const strength = Number(filter.strength);
  return { id: preset.id, strength: Number.isFinite(strength) ? Math.round(clamp(strength, 0, 100)) : 100 };
}

/** 手动调色 + 滤镜预设 × 强度，夹在各字段范围内。 */
export function effectiveAdjustments(adjustments, filter = null) {
  const f = normalizeFilter(filter);
  if (!f || !f.strength) return normalizeAdjustments(adjustments);
  const preset = FILTER_PRESETS.find((item) => item.id === f.id).adjustments;
  const k = f.strength / 100;
  const merged = {};
  for (const { key } of ADJUSTMENT_FIELDS) merged[key] = (Number(adjustments?.[key]) || 0) + (preset[key] || 0) * k;
  return normalizeAdjustments(merged);
}

export function documentAdjustments(doc) {
  return effectiveAdjustments(doc?.adjustments, doc?.filter);
}

/** CSS hue-rotate 同款保亮度色相旋转矩阵（行主序 3×3）。 */
export function hueMatrix(degrees) {
  const a = ((Number(degrees) || 0) * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  return [
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ];
}

/** 单通道三次盒式模糊（近似高斯），返回新数组。 */
export function blurChannel(values, width, height, radius) {
  const r = Math.max(0, Math.round(radius));
  let a = Float32Array.from(values),
    b = new Float32Array(values.length);
  if (!r) return a;
  const pass = (src, dst, horizontal) => {
    const outer = horizontal ? height : width,
      inner = horizontal ? width : height,
      stride = horizontal ? 1 : width,
      lineStep = horizontal ? width : 1,
      norm = 1 / (r + r + 1);
    for (let line = 0; line < outer; line++) {
      const base = line * lineStep;
      const at = (k) => src[base + (k < 0 ? 0 : k >= inner ? inner - 1 : k) * stride];
      let acc = 0;
      for (let k = -r; k <= r; k++) acc += at(k);
      for (let k = 0; k < inner; k++) {
        dst[base + k * stride] = acc * norm;
        acc += at(k + r + 1) - at(k - r);
      }
    }
  };
  for (let i = 0; i < 3; i++) {
    pass(a, b, true);
    pass(b, a, false);
  }
  return a;
}

/** 确定性颗粒噪声，范围约 [-1, 1]。 */
export function grainNoise(x, y) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0xffff) / 32767.5 - 1;
}

const lumaOf = (data, i) => 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];

/** 锐化（小半径反锐化）、清晰度（大半径中间调局部对比）、去朦胧局部反差与颗粒；原地修改，只改 RGB。scale 为预览缩放。 */
export function applyDetail(image, input, { scale = 1 } = {}) {
  const a = normalizeAdjustments(input);
  if (!a.sharpen && !a.clarity && !a.dehaze && !a.grain) return image;
  const { data, width, height } = image;
  const n = width * height;
  const luma = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) luma[p] = lumaOf(data, i);
  const fine = a.sharpen ? blurChannel(luma, width, height, 1) : null;
  const broad = a.clarity || a.dehaze ? blurChannel(luma, width, height, Math.max(2, Math.round(Math.min(width, height) * 0.02))) : null;
  const sharpK = (a.sharpen / 100) * 1.6,
    clarityK = (a.clarity / 100) * 0.9 + (a.dehaze / 100) * 0.35,
    grainK = (a.grain / 100) * 34,
    step = 1 / Math.max(1e-6, scale);
  for (let y = 0, p = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, p++, i += 4) {
      const l = luma[p];
      let delta = 0;
      if (fine) delta += (l - fine[p]) * sharpK;
      if (broad && clarityK) {
        const mid = 1 - Math.abs(l / 127.5 - 1); // 中间调权重
        delta += (l - broad[p]) * clarityK * (0.35 + 0.65 * mid);
      }
      if (grainK) {
        const mid = 1 - Math.abs(l / 127.5 - 1);
        delta += grainNoise(Math.floor(x * step), Math.floor(y * step)) * grainK * (0.4 + 0.6 * mid);
      }
      if (!delta) continue;
      for (let c = 0; c < 3; c++) {
        const v = data[i + c] + delta;
        data[i + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
      }
    }
  return image;
}

/** 直方图（R/G/B/亮度 各 256 桶），按步长抽样控制开销。 */
export function computeHistogram(image, maxSamples = 160_000) {
  const { data, width, height } = image;
  const total = width * height;
  const stride = Math.max(1, Math.floor(Math.sqrt(total / Math.max(1, maxSamples))));
  const r = new Uint32Array(256), g = new Uint32Array(256), b = new Uint32Array(256), l = new Uint32Array(256);
  let count = 0;
  for (let y = 0; y < height; y += stride)
    for (let x = 0; x < width; x += stride) {
      const i = (y * width + x) * 4;
      if (data[i + 3] === 0) continue;
      r[data[i]]++;
      g[data[i + 1]]++;
      b[data[i + 2]]++;
      l[Math.round(lumaOf(data, i))]++;
      count++;
    }
  return { r, g, b, l, count };
}

/* ---- Camera Raw 风格专业调色：RGB 色调曲线 / 8 色 HSL 混色 / 分离色调 ---- */

export const CURVE_CHANNELS = Object.freeze([
  Object.freeze({ id: "rgb", label: "RGB" }),
  Object.freeze({ id: "r", label: "红" }),
  Object.freeze({ id: "g", label: "绿" }),
  Object.freeze({ id: "b", label: "蓝" }),
]);

export const DEFAULT_CURVE_POINTS = Object.freeze([
  Object.freeze([0, 0]),
  Object.freeze([255, 255]),
]);

export const DEFAULT_CURVE = Object.freeze({
  rgb: DEFAULT_CURVE_POINTS,
  r: DEFAULT_CURVE_POINTS,
  g: DEFAULT_CURVE_POINTS,
  b: DEFAULT_CURVE_POINTS,
});

export const HSL_BANDS = Object.freeze([
  Object.freeze({ id: "red", label: "红", hue: 0, swatch: "#e5484d" }),
  Object.freeze({ id: "orange", label: "橙", hue: 30, swatch: "#f08536" }),
  Object.freeze({ id: "yellow", label: "黄", hue: 60, swatch: "#e5c130" }),
  Object.freeze({ id: "green", label: "绿", hue: 120, swatch: "#46a758" }),
  Object.freeze({ id: "aqua", label: "青", hue: 180, swatch: "#2fb8c6" }),
  Object.freeze({ id: "blue", label: "蓝", hue: 240, swatch: "#3b82f6" }),
  Object.freeze({ id: "purple", label: "紫", hue: 285, swatch: "#8b5cf6" }),
  Object.freeze({ id: "magenta", label: "品红", hue: 330, swatch: "#ec4899" }),
]);

export const DEFAULT_HSL = Object.freeze(
  Object.fromEntries(HSL_BANDS.map(({ id }) => [id, Object.freeze({ h: 0, s: 0, l: 0 })])),
);

export const DEFAULT_SPLIT_TONE = Object.freeze({
  highlightHue: 45,
  highlightSat: 0,
  shadowHue: 220,
  shadowSat: 0,
  balance: 0,
});

export const DEFAULT_GRADING = Object.freeze({
  curve: DEFAULT_CURVE,
  hsl: DEFAULT_HSL,
  splitTone: DEFAULT_SPLIT_TONE,
});

export function normalizeCurvePoints(points) {
  if (!Array.isArray(points) || points.length < 2) return [[0, 0], [255, 255]];
  const cleaned = points
    .map((pt) => [Math.round(clamp(Number(pt?.[0]) || 0, 0, 255)), Math.round(clamp(Number(pt?.[1]) || 0, 0, 255))])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .sort((a, b) => a[0] - b[0]);
  const dedup = [];
  for (const pt of cleaned) {
    if (!dedup.length || pt[0] - dedup[dedup.length - 1][0] >= 1) dedup.push(pt);
    else dedup[dedup.length - 1] = pt;
    if (dedup.length >= 16) break;
  }
  return dedup.length >= 2 ? dedup : [[0, 0], [255, 255]];
}

export function isNeutralCurvePoints(points) {
  const pts = normalizeCurvePoints(points);
  return pts.length === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 255 && pts[1][1] === 255;
}

export function normalizeCurve(input) {
  return {
    rgb: normalizeCurvePoints(input?.rgb),
    r: normalizeCurvePoints(input?.r),
    g: normalizeCurvePoints(input?.g),
    b: normalizeCurvePoints(input?.b),
  };
}

export function isNeutralCurve(curve) {
  if (!curve) return true;
  return CURVE_CHANNELS.every(({ id }) => isNeutralCurvePoints(curve[id]));
}

/** Fritsch-Carlson 单调三次样条插值，编译为 256 级 1D LUT（单调不振铃）。 */
export function buildCurveLut(points) {
  const pts = normalizeCurvePoints(points);
  const lut = new Uint8ClampedArray(256);
  const n = pts.length;
  if (n === 2 && pts[0][0] === 0 && pts[0][1] === 0 && pts[1][0] === 255 && pts[1][1] === 255) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }
  const dx = new Float64Array(n - 1);
  const dy = new Float64Array(n - 1);
  const slope = new Float64Array(n - 1);
  for (let i = 0; i < n - 1; i++) {
    dx[i] = Math.max(1e-6, pts[i + 1][0] - pts[i][0]);
    dy[i] = pts[i + 1][1] - pts[i][1];
    slope[i] = dy[i] / dx[i];
  }
  const m = new Float64Array(n);
  m[0] = slope[0];
  m[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) m[i] = 0;
    else m[i] = (slope[i - 1] + slope[i]) / 2;
  }
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
    } else {
      const a = m[i] / slope[i];
      const b = m[i + 1] / slope[i];
      const h = Math.hypot(a, b);
      if (h > 3) {
        const t = 3 / h;
        m[i] = t * a * slope[i];
        m[i + 1] = t * b * slope[i];
      }
    }
  }
  let seg = 0;
  for (let x = 0; x < 256; x++) {
    if (x <= pts[0][0]) {
      lut[x] = pts[0][1];
      continue;
    }
    if (x >= pts[n - 1][0]) {
      lut[x] = pts[n - 1][1];
      continue;
    }
    while (seg < n - 2 && x > pts[seg + 1][0]) seg++;
    const t = (x - pts[seg][0]) / dx[seg];
    const t2 = t * t;
    const t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;
    const y = h00 * pts[seg][1] + h10 * dx[seg] * m[seg] + h01 * pts[seg + 1][1] + h11 * dx[seg] * m[seg + 1];
    lut[x] = Math.round(clamp(y, 0, 255));
  }
  return lut;
}

export function normalizeHsl(input) {
  const out = {};
  for (const { id } of HSL_BANDS) {
    const band = input?.[id];
    const h = Number(band?.h), s = Number(band?.s), l = Number(band?.l);
    out[id] = {
      h: Number.isFinite(h) ? Math.round(clamp(h, -100, 100)) : 0,
      s: Number.isFinite(s) ? Math.round(clamp(s, -100, 100)) : 0,
      l: Number.isFinite(l) ? Math.round(clamp(l, -100, 100)) : 0,
    };
  }
  return out;
}

export function isNeutralHsl(hsl) {
  if (!hsl) return true;
  return HSL_BANDS.every(({ id }) => !hsl[id]?.h && !hsl[id]?.s && !hsl[id]?.l);
}

export function normalizeSplitTone(input) {
  const hh = Number(input?.highlightHue);
  const hs = Number(input?.highlightSat);
  const sh = Number(input?.shadowHue);
  const ss = Number(input?.shadowSat);
  const bal = Number(input?.balance);
  return {
    highlightHue: Number.isFinite(hh) ? Math.round(((hh % 360) + 360) % 360) : DEFAULT_SPLIT_TONE.highlightHue,
    highlightSat: Number.isFinite(hs) ? Math.round(clamp(hs, 0, 100)) : 0,
    shadowHue: Number.isFinite(sh) ? Math.round(((sh % 360) + 360) % 360) : DEFAULT_SPLIT_TONE.shadowHue,
    shadowSat: Number.isFinite(ss) ? Math.round(clamp(ss, 0, 100)) : 0,
    balance: Number.isFinite(bal) ? Math.round(clamp(bal, -100, 100)) : 0,
  };
}

export function isNeutralSplitTone(st) {
  if (!st) return true;
  return !st.highlightSat && !st.shadowSat;
}

export function normalizeGrading(input) {
  return {
    curve: normalizeCurve(input?.curve),
    hsl: normalizeHsl(input?.hsl),
    splitTone: normalizeSplitTone(input?.splitTone),
  };
}

export function isNeutralGrading(grading) {
  if (!grading) return true;
  return isNeutralCurve(grading.curve) && isNeutralHsl(grading.hsl) && isNeutralSplitTone(grading.splitTone);
}

export function gradingKey(grading) {
  if (isNeutralGrading(grading)) return "0";
  const g = normalizeGrading(grading);
  const ck = isNeutralCurve(g.curve)
    ? "0"
    : CURVE_CHANNELS.map(({ id }) => g.curve[id].map(([x, y]) => `${x}.${y}`).join("_")).join("|");
  const hk = isNeutralHsl(g.hsl)
    ? "0"
    : HSL_BANDS.map(({ id }) => `${g.hsl[id].h},${g.hsl[id].s},${g.hsl[id].l}`).join("|");
  const sk = isNeutralSplitTone(g.splitTone)
    ? "0"
    : `${g.splitTone.highlightHue},${g.splitTone.highlightSat},${g.splitTone.shadowHue},${g.splitTone.shadowSat},${g.splitTone.balance}`;
  return `${ck};${hk};${sk}`;
}

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = rn > gn ? (rn > bn ? rn : bn) : (gn > bn ? gn : bn);
  const min = rn < gn ? (rn < bn ? rn : bn) : (gn < bn ? gn : bn);
  const l = (max + min) * 0.5;
  const d = max - min;
  if (d < 1e-6) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

function hueToChannel(p, q, t) {
  let u = t;
  if (u < 0) u += 1;
  if (u > 1) u -= 1;
  if (u < 1 / 6) return p + (q - p) * 6 * u;
  if (u < 1 / 2) return q;
  if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  if (s <= 1e-6) {
    const v = l * 255;
    return [v, v, v];
  }
  const hn = (((h % 360) + 360) % 360) / 360;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    hueToChannel(p, q, hn + 1 / 3) * 255,
    hueToChannel(p, q, hn) * 255,
    hueToChannel(p, q, hn - 1 / 3) * 255,
  ];
}

const HSL_ANCHORS = HSL_BANDS.map((b) => b.hue);

/** 逐通道单调曲线：曝光 → 色温/色调偏移 → 亮度（中间调伽马，黑白场不动）→ 去朦胧黑场 → 对比度 →（可选）色调曲线。 */
export function buildChannelLuts(input, curve = null) {
  const a = normalizeAdjustments(input);
  const gain = 2 ** ((a.exposure / 100) * 2); // ±2 EV
  const t = a.temperature / 100,
    tint = a.tint / 100;
  const shift = [t * 0.12 + tint * 0.035, -tint * 0.09, -t * 0.12 + tint * 0.035];
  const gamma = 2 ** (-(a.brightness / 100) * 1.25);
  const c = a.contrast / 100 + (a.dehaze / 100) * 0.18;
  const contrast = c >= 0 ? 1 + c * 1.6 : 1 + Math.max(-0.92, c * 0.85);
  const dh = (a.dehaze / 100) * 0.14;
  const hasCurve = !isNeutralCurve(curve);
  const cNorm = hasCurve ? normalizeCurve(curve) : null;
  const rgbCurve = hasCurve ? buildCurveLut(cNorm.rgb) : null;
  const chCurves = hasCurve ? [buildCurveLut(cNorm.r), buildCurveLut(cNorm.g), buildCurveLut(cNorm.b)] : null;
  return shift.map((offset, chIdx) => {
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      let x = (i / 255) * gain + offset;
      x = clamp01(x);
      x = x ** gamma;
      if (dh > 0) x = clamp01((x - dh) / (1 - dh));
      else if (dh < 0) x = clamp01(x * (1 + dh) - dh);
      x = (x - 0.5) * contrast + 0.5;
      let out = Math.round(clamp01(x) * 255);
      if (hasCurve) out = chCurves[chIdx][rgbCurve[out]];
      lut[i] = out;
    }
    return lut;
  });
}

/** 高光/阴影/白色色阶/黑色色阶：按亮度区间加权的像素曲线，返回 0..255 亮度的目标增量。 */
export function buildToneDeltaLut(input) {
  const a = normalizeAdjustments(input);
  const s = a.shadows / 100,
    h = a.highlights / 100,
    bl = a.blacks / 100,
    wh = a.whites / 100;
  const lut = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    const l = i / 255;
    const ws = clamp01(1 - l / 0.6) ** 2; // 暗部权重
    const whigh = clamp01((l - 0.4) / 0.6) ** 2; // 亮部权重
    const wbl = clamp01(1 - l / 0.35) ** 2.4; // 极暗黑场权重
    const wwh = clamp01((l - 0.65) / 0.35) ** 2.4; // 极亮白场权重
    let target = l + s * ws * 0.42 + h * whigh * 0.42 + bl * wbl * 0.28 + wh * wwh * 0.28;
    target = clamp01(target);
    lut[i] = (target - l) * 255;
  }
  return lut;
}

/** 原地烘焙调色（含 Camera Raw 曲线、8 色 HSL 与分离色调）；只改 RGB，不碰 alpha。返回同一个 image。 */
export function applyAdjustments(image, input, { scale = 1, grading = null } = {}) {
  const a = normalizeAdjustments(input);
  const g = normalizeGrading(grading);
  if (isNeutralAdjustments(a) && isNeutralGrading(g)) return image;
  const { data, width, height } = image;
  const hm = a.hue ? hueMatrix(a.hue) : null;
  const [lr, lg, lb] = buildChannelLuts(a, g.curve);
  const tone = a.highlights || a.shadows || a.whites || a.blacks ? buildToneDeltaLut(a) : null;
  const sat = a.saturation / 100 + (a.dehaze / 100) * 0.16;
  const satFactor = sat >= 0 ? 1 + sat * 1.2 : Math.max(0, 1 + sat);
  const vib = a.vibrance / 100;
  const hasHsl = !isNeutralHsl(g.hsl);
  const hslArr = hasHsl ? HSL_BANDS.map(({ id }) => g.hsl[id]) : null;
  const hasSplit = !isNeutralSplitTone(g.splitTone);
  const st = g.splitTone;
  const stHiRgb = hasSplit ? hslToRgb(st.highlightHue, 1, 0.5) : null;
  const stShRgb = hasSplit ? hslToRgb(st.shadowHue, 1, 0.5) : null;
  const stPivot = hasSplit ? 0.5 - (st.balance / 100) * 0.35 : 0.5;
  const stHiK = hasSplit ? (st.highlightSat / 100) * 0.42 : 0;
  const stShK = hasSplit ? (st.shadowSat / 100) * 0.42 : 0;
  const vig = a.vignette / 100;
  const cx = width / 2,
    cy = height / 2,
    invR = 1 / Math.sqrt(cx * cx + cy * cy || 1);
  for (let y = 0, i = 0; y < height; y++) {
    const dy = y + 0.5 - cy;
    for (let x = 0; x < width; x++, i += 4) {
      let r = lr[data[i]],
        g0 = lg[data[i + 1]],
        b = lb[data[i + 2]];
      if (tone) {
        const l = 0.2126 * r + 0.7152 * g0 + 0.0722 * b;
        const delta = tone[l < 0 ? 0 : l > 255 ? 255 : Math.round(l)];
        if (delta) {
          if (l >= 8) {
            const k = (l + delta) / l;
            r *= k;
            g0 *= k;
            b *= k;
          } else {
            r += delta;
            g0 += delta;
            b += delta;
          }
        }
      }
      if (vib) {
        const cr = clamp(r, 0, 255), cg = clamp(g0, 0, 255), cb = clamp(b, 0, 255);
        const mx = Math.max(cr, cg, cb);
        const mn = Math.min(cr, cg, cb);
        const curSat = mx > 0 ? (mx - mn) / mx : 0;
        const skinGuard = vib > 0 && cr > cg && cg > cb ? 0.58 : 1;
        const factor = 1 + vib * (1 - curSat) * (vib > 0 ? 1.15 * skinGuard : 0.9);
        const l = 0.2126 * r + 0.7152 * g0 + 0.0722 * b;
        r = l + (r - l) * factor;
        g0 = l + (g0 - l) * factor;
        b = l + (b - l) * factor;
      }
      if (satFactor !== 1) {
        const l = 0.2126 * r + 0.7152 * g0 + 0.0722 * b;
        r = l + (r - l) * satFactor;
        g0 = l + (g0 - l) * satFactor;
        b = l + (b - l) * satFactor;
      }
      if (hm) {
        const r1 = r, g1 = g0, b1 = b;
        r = hm[0] * r1 + hm[1] * g1 + hm[2] * b1;
        g0 = hm[3] * r1 + hm[4] * g1 + hm[5] * b1;
        b = hm[6] * r1 + hm[7] * g1 + hm[8] * b1;
      }
      if (hasHsl) {
        const cr = clamp(r, 0, 255), cg = clamp(g0, 0, 255), cb = clamp(b, 0, 255);
        const [ph, ps, pl] = rgbToHsl(cr, cg, cb);
        if (ps > 0.015) {
          // 找出相邻色域锚点做平滑线性插值
          let idx0 = 7, idx1 = 0, span = 30, offset = ph - 330;
          if (ph < 330) {
            for (let k = 0; k < 7; k++) {
              if (ph >= HSL_ANCHORS[k] && ph < HSL_ANCHORS[k + 1]) {
                idx0 = k;
                idx1 = k + 1;
                span = HSL_ANCHORS[k + 1] - HSL_ANCHORS[k];
                offset = ph - HSL_ANCHORS[k];
                break;
              }
            }
          }
          const w1 = offset / span;
          const w0 = 1 - w1;
          const b0 = hslArr[idx0], b1 = hslArr[idx1];
          const chromaW = clamp01((ps - 0.015) / 0.085);
          const dH = (b0.h * w0 + b1.h * w1) * 0.45 * chromaW;
          const dS = (b0.s * w0 + b1.s * w1) / 100;
          const dL = ((b0.l * w0 + b1.l * w1) / 100) * 0.35 * chromaW;
          if (dH || dS || dL) {
            const nh = ph + dH;
            const ns = clamp01(dS >= 0 ? ps + (1 - ps) * ps * dS * 1.4 + dS * 0.12 * chromaW : ps * (1 + dS));
            const nl = clamp01(pl + dL * (1 - Math.abs(pl * 2 - 1) * 0.55));
            const [nr, ng, nb] = hslToRgb(nh, ns, nl);
            r = nr;
            g0 = ng;
            b = nb;
          }
        }
      }
      if (hasSplit) {
        const lum = clamp01((0.2126 * r + 0.7152 * g0 + 0.0722 * b) / 255);
        if (stShK && lum < stPivot) {
          const edge = clamp01(lum / 0.06);
          const ws = ((stPivot - lum) / Math.max(0.05, stPivot)) ** 1.3 * edge * stShK;
          r += (stShRgb[0] - r) * ws;
          g0 += (stShRgb[1] - g0) * ws;
          b += (stShRgb[2] - b) * ws;
        }
        if (stHiK && lum > stPivot) {
          const edge = clamp01((1 - lum) / 0.06);
          const wh = ((lum - stPivot) / Math.max(0.05, 1 - stPivot)) ** 1.3 * edge * stHiK;
          r += (stHiRgb[0] - r) * wh;
          g0 += (stHiRgb[1] - g0) * wh;
          b += (stHiRgb[2] - b) * wh;
        }
      }
      if (vig) {
        const dx = x + 0.5 - cx;
        const d = Math.sqrt(dx * dx + dy * dy) * invR; // 0 中心 → 1 角
        const f = d <= 0.35 ? 0 : d >= 1 ? 1 : ((d - 0.35) / 0.65) ** 2 * (3 - 2 * ((d - 0.35) / 0.65));
        if (f) {
          if (vig > 0) {
            const k = 1 - vig * 0.78 * f;
            r *= k;
            g0 *= k;
            b *= k;
          } else {
            const k = -vig * 0.6 * f;
            r += (255 - r) * k;
            g0 += (255 - g0) * k;
            b += (255 - b) * k;
          }
        }
      }
      data[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
      data[i + 1] = g0 < 0 ? 0 : g0 > 255 ? 255 : Math.round(g0);
      data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
    }
  }
  applyDetail(image, a, { scale });
  return image;
}

/* ------------------------------------------------------------------ */
/* 方向与裁剪                                                          */
/* ------------------------------------------------------------------ */

export const DEFAULT_GEOMETRY = Object.freeze({ rotation: 0, flipH: false, flipV: false, crop: null });

export const CROP_ASPECT_PRESETS = Object.freeze([
  { id: "free", label: "自由", ratio: null },
  { id: "original", label: "原图比例", ratio: "original" },
  { id: "1:1", label: "1:1", ratio: 1 },
  { id: "832x1216", label: "832×1216", ratio: 832 / 1216 },
  { id: "1216x832", label: "1216×832", ratio: 1216 / 832 },
  { id: "16:9", label: "16:9", ratio: 16 / 9 },
  { id: "4:3", label: "4:3", ratio: 4 / 3 },
].map((item) => Object.freeze(item)));

export function normalizeRotation(value) {
  const r = Math.round((Number(value) || 0) / 90) * 90;
  return ((r % 360) + 360) % 360;
}

export function orientedSize(width, height, rotation = 0) {
  return normalizeRotation(rotation) % 180 ? { width: height, height: width } : { width, height };
}

/** 仿射矩阵 [a,b,c,d,e,f]（与 CanvasRenderingContext2D.setTransform 同序）：x'=ax+cy+e, y'=bx+dy+f。 */
export function orientationMatrix(width, height, geometry = DEFAULT_GEOMETRY) {
  const rotation = normalizeRotation(geometry?.rotation);
  let m;
  if (rotation === 90) m = [0, 1, -1, 0, height, 0];
  else if (rotation === 180) m = [-1, 0, 0, -1, width, height];
  else if (rotation === 270) m = [0, -1, 1, 0, 0, width];
  else m = [1, 0, 0, 1, 0, 0];
  const size = orientedSize(width, height, rotation);
  if (geometry?.flipH) m = [-m[0], m[1], -m[2], m[3], size.width - m[4], m[5]];
  if (geometry?.flipV) m = [m[0], -m[1], m[2], -m[3], m[4], size.height - m[5]];
  return m;
}

/** source → output（可选应用裁剪偏移与预览缩放）。 */
export function viewMatrix(width, height, geometry = DEFAULT_GEOMETRY, { applyCrop = true, scale = 1 } = {}) {
  const m = orientationMatrix(width, height, geometry);
  const crop = applyCrop ? geometry?.crop : null;
  if (crop) {
    m[4] -= crop.x;
    m[5] -= crop.y;
  }
  return m.map((value) => value * scale);
}

export function applyMatrix(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

export function invertMatrix(m) {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (!det) throw new Error("修图变换矩阵不可逆。");
  return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det];
}

export function matrixScale(m) {
  return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
}

export function outputSize(doc, { applyCrop = true } = {}) {
  const crop = applyCrop ? doc?.geometry?.crop : null;
  if (crop) return { width: crop.width, height: crop.height };
  return orientedSize(doc.width, doc.height, doc?.geometry?.rotation);
}

function rectFromPoints(points) {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1]);
  const x = Math.min(...xs),
    y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

export function mapRect(m, rect) {
  return rectFromPoints([
    applyMatrix(m, rect.x, rect.y),
    applyMatrix(m, rect.x + rect.width, rect.y),
    applyMatrix(m, rect.x, rect.y + rect.height),
    applyMatrix(m, rect.x + rect.width, rect.y + rect.height),
  ]);
}

export function clampCrop(rect, boundsWidth, boundsHeight, minSize = 8) {
  if (!rect) return null;
  const min = Math.min(minSize, boundsWidth, boundsHeight);
  let width = Math.round(clamp(Number(rect.width) || 0, min, boundsWidth));
  let height = Math.round(clamp(Number(rect.height) || 0, min, boundsHeight));
  const x = Math.round(clamp(Number(rect.x) || 0, 0, boundsWidth - width));
  const y = Math.round(clamp(Number(rect.y) || 0, 0, boundsHeight - height));
  return { x, y, width, height };
}

export function isFullCrop(rect, boundsWidth, boundsHeight) {
  return !rect || (rect.x === 0 && rect.y === 0 && rect.width === boundsWidth && rect.height === boundsHeight);
}

export function resolveAspectRatio(preset, orientedWidth, orientedHeight) {
  const ratio = typeof preset === "object" && preset ? preset.ratio : preset;
  if (ratio === "original") return orientedWidth / orientedHeight;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

/** 在边界内取以 around 中心为锚的最大 ratio 矩形。 */
export function fitAspectCrop(boundsWidth, boundsHeight, ratio, around = null) {
  if (!ratio) return { x: 0, y: 0, width: boundsWidth, height: boundsHeight };
  let width = boundsWidth,
    height = width / ratio;
  if (height > boundsHeight) {
    height = boundsHeight;
    width = height * ratio;
  }
  const cx = around ? around.x + around.width / 2 : boundsWidth / 2;
  const cy = around ? around.y + around.height / 2 : boundsHeight / 2;
  return clampCrop({ x: cx - width / 2, y: cy - height / 2, width, height }, boundsWidth, boundsHeight, 1);
}

/** 拖动裁剪框手柄；ratio 存在时锁定比例并以对边/对角为锚。 */
export function resizeCrop(start, handle, dx, dy, { boundsWidth, boundsHeight, ratio = null, minSize = 16 }) {
  const W = boundsWidth,
    H = boundsHeight;
  if (handle === "move") {
    return clampCrop({ ...start, x: start.x + dx, y: start.y + dy }, W, H, 1);
  }
  const min = Math.min(minSize, W, H);
  let left = start.x,
    top = start.y,
    right = start.x + start.width,
    bottom = start.y + start.height;
  const hasW = handle.includes("w"),
    hasE = handle.includes("e"),
    hasN = handle.includes("n"),
    hasS = handle.includes("s");
  if (hasW) left = clamp(left + dx, 0, right - min);
  if (hasE) right = clamp(right + dx, left + min, W);
  if (hasN) top = clamp(top + dy, 0, bottom - min);
  if (hasS) bottom = clamp(bottom + dy, top + min, H);
  if (!ratio) return clampCrop({ x: left, y: top, width: right - left, height: bottom - top }, W, H, 1);

  const anchorX = hasW ? start.x + start.width : hasE ? start.x : start.x + start.width / 2;
  const anchorY = hasN ? start.y + start.height : hasS ? start.y : start.y + start.height / 2;
  let width = right - left,
    height = bottom - top;
  if ((hasE || hasW) && !(hasN || hasS)) height = width / ratio;
  else if ((hasN || hasS) && !(hasE || hasW)) width = height * ratio;
  else {
    width = Math.max(width, height * ratio);
    height = width / ratio;
  }
  const maxW = hasW ? anchorX : hasE ? W - anchorX : 2 * Math.min(anchorX, W - anchorX);
  const maxH = hasN ? anchorY : hasS ? H - anchorY : 2 * Math.min(anchorY, H - anchorY);
  const fit = Math.min(1, maxW / width, maxH / height);
  width *= fit;
  height *= fit;
  if (width < min || height < min) {
    const grow = Math.max(min / width, min / height);
    if (width * grow <= maxW + 1e-6 && height * grow <= maxH + 1e-6) {
      width *= grow;
      height *= grow;
    }
  }
  const x = hasW ? anchorX - width : hasE ? anchorX : anchorX - width / 2;
  const y = hasN ? anchorY - height : hasS ? anchorY : anchorY - height / 2;
  return clampCrop({ x, y, width, height }, W, H, 1);
}

const snap64 = (value) => Math.max(64, Math.min(4096, Math.round(value / 64) * 64));

/** NovelAI 尺寸提示：是否为 64 的倍数，以及送回时会被对齐到的尺寸（就近、平局向上，64..4096）。 */
export function alignmentHint(width, height) {
  const w = Math.round(width),
    h = Math.round(height);
  return { aligned: w % 64 === 0 && h % 64 === 0 && w >= 64 && h >= 64, width: w, height: h, snappedWidth: snap64(w), snappedHeight: snap64(h) };
}

/** 把裁剪框收成 64 的倍数（向下取整、保持中心、不出界）；边界不足 64 时原样返回。 */
export function snapCropTo64(rect, boundsWidth, boundsHeight) {
  if (!rect || boundsWidth < 64 || boundsHeight < 64) return rect;
  const width = Math.max(64, Math.floor(Math.min(rect.width, boundsWidth) / 64) * 64);
  const height = Math.max(64, Math.floor(Math.min(rect.height, boundsHeight) / 64) * 64);
  const cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2;
  return clampCrop({ x: cx - width / 2, y: cy - height / 2, width, height }, boundsWidth, boundsHeight, 1);
}

/** 改变方向时把旧裁剪框跟随画面内容映射到新方向。 */
export function setOrientation(geometry, width, height, next) {
  const current = { ...DEFAULT_GEOMETRY, ...geometry };
  const target = {
    rotation: normalizeRotation(next.rotation ?? current.rotation),
    flipH: Boolean(next.flipH ?? current.flipH),
    flipV: Boolean(next.flipV ?? current.flipV),
  };
  let crop = null;
  if (current.crop) {
    const toSource = invertMatrix(orientationMatrix(width, height, current));
    const sourceRect = mapRect(toSource, current.crop);
    const size = orientedSize(width, height, target.rotation);
    crop = clampCrop(mapRect(orientationMatrix(width, height, target), sourceRect), size.width, size.height, 1);
  }
  return { ...target, crop };
}

export function rotateGeometry(geometry, width, height, delta) {
  return setOrientation(geometry, width, height, { rotation: (geometry?.rotation || 0) + delta });
}

export function flipGeometry(geometry, width, height, axis) {
  return axis === "vertical"
    ? setOrientation(geometry, width, height, { flipV: !geometry?.flipV })
    : setOrientation(geometry, width, height, { flipH: !geometry?.flipH });
}

/** 纯像素版方向+裁剪（scale=1），供测试与无 Canvas 环境核对矩阵。 */
export function transformPixels(image, geometry) {
  const { width, height, data } = image;
  const size = orientedSize(width, height, geometry?.rotation);
  const crop = geometry?.crop || { x: 0, y: 0, ...size };
  const inv = invertMatrix(viewMatrix(width, height, geometry));
  const out = new Uint8ClampedArray(crop.width * crop.height * 4);
  for (let y = 0; y < crop.height; y++)
    for (let x = 0; x < crop.width; x++) {
      const [sx, sy] = applyMatrix(inv, x + 0.5, y + 0.5);
      const si = (Math.floor(sy) * width + Math.floor(sx)) * 4,
        di = (y * crop.width + x) * 4;
      out[di] = data[si];
      out[di + 1] = data[si + 1];
      out[di + 2] = data[si + 2];
      out[di + 3] = data[si + 3];
    }
  return { width: crop.width, height: crop.height, data: out };
}

/* ------------------------------------------------------------------ */
/* 打码层                                                              */
/* ------------------------------------------------------------------ */

export const MOSAIC_STYLES = Object.freeze([
  Object.freeze({ id: "pixelate", label: "像素马赛克", sizeLabel: "块大小", min: 4, max: 96, defaultSize: 20 }),
  Object.freeze({ id: "blur", label: "高斯模糊", sizeLabel: "模糊半径", min: 2, max: 64, defaultSize: 16 }),
  Object.freeze({ id: "solid", label: "纯色遮挡", sizeLabel: null, min: 0, max: 0, defaultSize: 0 }),
]);

export const MOSAIC_TOOLS = Object.freeze([
  Object.freeze({ id: "brush", label: "画笔" }),
  Object.freeze({ id: "rect", label: "矩形" }),
  Object.freeze({ id: "ellipse", label: "椭圆" }),
  Object.freeze({ id: "erase", label: "橡皮" }),
]);

export const BRUSH_LIMITS = Object.freeze({ min: 2, max: 400, step: 1.25 });

export function normalizeMosaicEffect(effect = {}) {
  const style = MOSAIC_STYLES.find((item) => item.id === effect.style) || MOSAIC_STYLES[0];
  const size = Number(effect.size);
  return {
    style: style.id,
    size: style.id === "solid" ? 0 : Math.round(clamp(Number.isFinite(size) ? size : style.defaultSize, style.min, style.max)),
    color: style.id === "solid" ? (/^#[0-9a-f]{6}$/i.test(effect.color || "") ? effect.color.toLowerCase() : "#111111") : null,
  };
}

export function mosaicEffectKey(effect) {
  const e = normalizeMosaicEffect(effect);
  return `${e.style}:${e.size}:${e.color || ""}`;
}

/** 方括号快捷键调笔刷：乘除 1.25 并夹在上下限。 */
export function stepBrushSize(size, direction) {
  const next = direction > 0 ? size * BRUSH_LIMITS.step : size / BRUSH_LIMITS.step;
  return Math.round(clamp(next, BRUSH_LIMITS.min, BRUSH_LIMITS.max));
}

function forEachCapsulePixel(ax, ay, bx, by, r, width, height, visit) {
  const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - r)),
    x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx) + r)),
    y0 = Math.max(0, Math.floor(Math.min(ay, by) - r)),
    y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by) + r));
  const vx = bx - ax,
    vy = by - ay,
    len2 = vx * vx + vy * vy,
    r2 = r * r;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - ax,
        py = y + 0.5 - ay;
      const t = len2 ? clamp((px * vx + py * vy) / len2, 0, 1) : 0;
      const qx = px - t * vx,
        qy = py - t * vy;
      if (qx * qx + qy * qy <= r2) visit(y * width + x);
    }
}

/** 把单个打码操作光栅化到 output 像素（中心采样），对每个覆盖的像素下标调用 visit。 */
export function forEachOpPixel(op, matrix, width, height, visit) {
  if (op.kind === "brush") {
    const r = Math.max(0.5, (op.radius || 1) * matrixScale(matrix));
    const pts = (op.points || []).map(([x, y]) => applyMatrix(matrix, x, y));
    if (!pts.length) return;
    if (pts.length === 1) forEachCapsulePixel(pts[0][0], pts[0][1], pts[0][0], pts[0][1], r, width, height, visit);
    for (let i = 1; i < pts.length; i++) forEachCapsulePixel(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], r, width, height, visit);
    return;
  }
  if (!op.rect) return;
  const rect = mapRect(matrix, op.rect);
  const x0 = Math.max(0, Math.floor(rect.x)),
    y0 = Math.max(0, Math.floor(rect.y)),
    x1 = Math.min(width - 1, Math.ceil(rect.x + rect.width)),
    y1 = Math.min(height - 1, Math.ceil(rect.y + rect.height));
  const cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2,
    rx = rect.width / 2,
    ry = rect.height / 2;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5,
        py = y + 0.5;
      if (px < rect.x || px > rect.x + rect.width || py < rect.y || py > rect.y + rect.height) continue;
      if (op.kind === "ellipse") {
        if (!rx || !ry) continue;
        const nx = (px - cx) / rx,
          ny = (py - cy) / ry;
        if (nx * nx + ny * ny > 1) continue;
      }
      visit(y * width + x);
    }
}

/**
 * 按顺序回放打码操作，得到「效果 → 遮罩」列表。橡皮只清除此前已涂的打码遮罩，不改底图。
 * @returns {{key:string, effect:object, mask:Uint8Array}[]}
 */
export function rasterizeMosaicMasks(ops, width, height, matrix) {
  const layers = new Map();
  for (const op of ops || []) {
    if (op.mode === "erase") {
      if (!layers.size) continue;
      const masks = [...layers.values()].map((layer) => layer.mask);
      forEachOpPixel(op, matrix, width, height, (i) => {
        for (const mask of masks) mask[i] = 0;
      });
      continue;
    }
    const effect = normalizeMosaicEffect(op.effect);
    const key = mosaicEffectKey(effect);
    let layer = layers.get(key);
    if (!layer) {
      layer = { key, effect, mask: new Uint8Array(width * height) };
      layers.set(key, layer);
    }
    const mask = layer.mask;
    forEachOpPixel(op, matrix, width, height, (i) => {
      mask[i] = 1;
    });
  }
  return [...layers.values()];
}

function maskBounds(mask, width, height) {
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++)
      if (mask[row + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** 像素马赛克：网格从 output 原点对齐，块内取平均（含 alpha）；只写 mask 覆盖的像素。 */
export function pixelateMasked(image, mask, block, bounds = maskBounds(mask, image.width, image.height)) {
  if (!bounds) return image;
  const { data, width, height } = image;
  const size = Math.max(1, Math.round(block));
  const bx0 = Math.floor(bounds.x0 / size) * size,
    by0 = Math.floor(bounds.y0 / size) * size;
  for (let by = by0; by <= bounds.y1; by += size)
    for (let bx = bx0; bx <= bounds.x1; bx += size) {
      const ex = Math.min(width, bx + size),
        ey = Math.min(height, by + size);
      let hit = false;
      for (let y = by; y < ey && !hit; y++) for (let x = bx; x < ex; x++) if (mask[y * width + x]) { hit = true; break; }
      if (!hit) continue;
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      for (let y = by; y < ey; y++)
        for (let x = bx; x < ex; x++) {
          const i = (y * width + x) * 4;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; a += data[i + 3]; n++;
        }
      r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n); a = Math.round(a / n);
      for (let y = by; y < ey; y++)
        for (let x = bx; x < ex; x++) {
          const p = y * width + x;
          if (!mask[p]) continue;
          const i = p * 4;
          data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a;
        }
    }
  return image;
}

/** 高斯近似所需的三次盒式模糊半径（Kovesi / Ivan Kutskir 方法）。 */
export function boxRadiiForGauss(sigma, passes = 3) {
  const ideal = Math.sqrt((12 * sigma * sigma) / passes + 1);
  let wl = Math.floor(ideal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - passes * wl * wl - 4 * passes * wl - 3 * passes) / (-4 * wl - 4));
  return Array.from({ length: passes }, (_, i) => ((i < m ? wl : wu) - 1) / 2);
}

function boxBlurPass(src, dst, w, h, r, horizontal) {
  if (r < 1) {
    dst.set(src);
    return;
  }
  const norm = 1 / (r + r + 1);
  const outer = horizontal ? h : w,
    inner = horizontal ? w : h,
    stride = horizontal ? 4 : w * 4,
    lineStep = horizontal ? w * 4 : 4;
  for (let line = 0; line < outer; line++) {
    const base = line * lineStep;
    for (let c = 0; c < 4; c++) {
      let acc = 0;
      const at = (k) => src[base + clamp(k, 0, inner - 1) * stride + c];
      for (let k = -r; k <= r; k++) acc += at(k);
      for (let k = 0; k < inner; k++) {
        dst[base + k * stride + c] = acc * norm;
        acc += at(k + r + 1) - at(k - r);
      }
    }
  }
}

/** 高斯模糊（3 次盒式模糊近似），只计算遮罩包围盒+边缘余量的区域，只写 mask 覆盖的像素。 */
export function blurMasked(image, mask, radius, bounds = maskBounds(mask, image.width, image.height)) {
  if (!bounds || radius <= 0) return image;
  const { data, width, height } = image;
  const sigma = Math.max(0.5, radius / 2);
  const radii = boxRadiiForGauss(sigma);
  const pad = Math.ceil(radii.reduce((sum, r) => sum + r, 0)) + 1;
  const rx0 = Math.max(0, bounds.x0 - pad),
    ry0 = Math.max(0, bounds.y0 - pad),
    rx1 = Math.min(width - 1, bounds.x1 + pad),
    ry1 = Math.min(height - 1, bounds.y1 + pad);
  const w = rx1 - rx0 + 1,
    h = ry1 - ry0 + 1;
  let a = new Float32Array(w * h * 4),
    b = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + ry0) * width + x + rx0) * 4, di = (y * w + x) * 4;
    a[di] = data[si]; a[di + 1] = data[si + 1]; a[di + 2] = data[si + 2]; a[di + 3] = data[si + 3];
  }
  for (const r of radii) {
    boxBlurPass(a, b, w, h, Math.round(r), true);
    boxBlurPass(b, a, w, h, Math.round(r), false);
  }
  for (let y = bounds.y0; y <= bounds.y1; y++)
    for (let x = bounds.x0; x <= bounds.x1; x++) {
      const p = y * width + x;
      if (!mask[p]) continue;
      const si = ((y - ry0) * w + x - rx0) * 4, di = p * 4;
      data[di] = Math.round(a[si]); data[di + 1] = Math.round(a[si + 1]); data[di + 2] = Math.round(a[si + 2]); data[di + 3] = Math.round(a[si + 3]);
    }
  return image;
}

export function hexToRgb(hex) {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex || "")?.[1] || "111111";
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
}

export function fillMasked(image, mask, color) {
  const [r, g, b] = hexToRgb(color);
  const { data } = image;
  for (let p = 0; p < mask.length; p++) if (mask[p]) {
    const i = p * 4;
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return image;
}

/** 把打码真正烘焙进像素（不可逆）。效果尺寸随 matrix 的预览缩放等比缩小。 */
export function applyMosaic(image, ops, matrix) {
  if (!ops?.length) return image;
  const scale = matrixScale(matrix);
  for (const { effect, mask } of rasterizeMosaicMasks(ops, image.width, image.height, matrix)) {
    const bounds = maskBounds(mask, image.width, image.height);
    if (!bounds) continue;
    if (effect.style === "pixelate") pixelateMasked(image, mask, Math.max(2, effect.size * scale), bounds);
    else if (effect.style === "blur") blurMasked(image, mask, Math.max(1, effect.size * scale), bounds);
    else fillMasked(image, mask, effect.color);
  }
  return image;
}

/* ------------------------------------------------------------------ */
/* 文字层                                                              */
/* ------------------------------------------------------------------ */

export const TEXT_FONTS = Object.freeze([
  Object.freeze({ id: "sans", label: "黑体", family: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif' }),
  Object.freeze({ id: "serif", label: "宋体 / 明朝", family: '"SimSun", "Songti SC", "Noto Serif CJK SC", serif' }),
  Object.freeze({ id: "kai", label: "楷体", family: '"KaiTi", "STKaiti", "Kaiti SC", serif' }),
  Object.freeze({ id: "impact", label: "粗标题", family: 'Impact, "Arial Black", "Microsoft YaHei", sans-serif' }),
  Object.freeze({ id: "mono", label: "等宽", family: 'Consolas, "Cascadia Mono", "Courier New", monospace' }),
]);

export function fontFamilyOf(id) {
  return (TEXT_FONTS.find((font) => font.id === id) || TEXT_FONTS[0]).family;
}

let idCounter = 0;
export function createId(prefix = "pe") {
  idCounter = (idCounter + 1) % 1e9;
  return `${prefix}-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function createTextLayer(overrides = {}) {
  return normalizeTextLayer({ id: createId("text"), text: "双击编辑文字", ...overrides });
}

export function normalizeTextLayer(layer = {}) {
  const num = (value, fallback, min, max) => {
    const n = Number(value);
    return Number.isFinite(n) ? clamp(n, min, max) : fallback;
  };
  const color = (value, fallback) => (/^#[0-9a-f]{6}$/i.test(value || "") ? value.toLowerCase() : fallback);
  return {
    id: String(layer.id || createId("text")),
    text: String(layer.text ?? "").slice(0, 2000),
    x: num(layer.x, 0, -1e6, 1e6),
    y: num(layer.y, 0, -1e6, 1e6),
    font: TEXT_FONTS.some((font) => font.id === layer.font) ? layer.font : "sans",
    fontSize: Math.round(num(layer.fontSize, 64, 6, 1200)),
    bold: layer.bold !== false,
    color: color(layer.color, "#ffffff"),
    strokeColor: color(layer.strokeColor, "#111111"),
    strokeWidth: Math.round(num(layer.strokeWidth, 4, 0, 80) * 10) / 10,
    background: Boolean(layer.background),
    backgroundColor: color(layer.backgroundColor, "#000000"),
    backgroundOpacity: num(layer.backgroundOpacity, 0.55, 0, 1),
    opacity: num(layer.opacity, 1, 0.05, 1),
    rotation: normalizeAngle(num(layer.rotation, 0, -1e6, 1e6)),
  };
}

export function normalizeAngle(deg) {
  let a = ((Number(deg) || 0) % 360 + 360) % 360;
  if (a > 180) a -= 360;
  return Math.round(a * 10) / 10;
}

function flipParity(geometry) {
  return Boolean(geometry?.flipH) !== Boolean(geometry?.flipV);
}

/** 文字在画面上的显示角度：随整图旋转转动，翻转只镜像角度，字形本身不镜像。 */
export function textDisplayAngle(layer, geometry) {
  const own = Number(layer?.rotation) || 0;
  return normalizeAngle((flipParity(geometry) ? -own : own) + normalizeRotation(geometry?.rotation));
}

export function textLayerAngleFromDisplay(displayAngle, geometry) {
  const own = displayAngle - normalizeRotation(geometry?.rotation);
  return normalizeAngle(flipParity(geometry) ? -own : own);
}

export function textLines(text) {
  const lines = String(text ?? "").split(/\r?\n/);
  return lines.length ? lines : [""];
}

export function textFont(layer, scale = 1) {
  return `${layer.bold ? 700 : 400} ${Math.max(1, layer.fontSize * scale)}px ${fontFamilyOf(layer.font)}`;
}

/** 用 Canvas 2D context 量文字框（source 像素，未旋转）。 */
export function measureTextLayer(ctx, layer) {
  ctx.save();
  ctx.font = textFont(layer, 1);
  const lines = textLines(layer.text);
  const lineHeight = layer.fontSize * 1.25;
  const textWidth = Math.max(layer.fontSize * 0.5, ...lines.map((line) => ctx.measureText(line).width));
  ctx.restore();
  const pad = layer.fontSize * 0.28 + (layer.strokeWidth || 0);
  return { width: textWidth + pad * 2, height: lines.length * lineHeight + pad * 2, lineHeight, pad, lines };
}

/** 把文字层画到 output 画布（ctx 处于单位变换）。 */
export function drawTextLayer(ctx, layer, matrix, geometry) {
  if (!String(layer.text || "").trim()) return;
  const scale = matrixScale(matrix);
  const box = measureTextLayer(ctx, layer);
  const [cx, cy] = applyMatrix(matrix, layer.x, layer.y);
  ctx.save();
  ctx.globalAlpha = layer.opacity;
  ctx.translate(cx, cy);
  ctx.rotate((textDisplayAngle(layer, geometry) * Math.PI) / 180);
  ctx.scale(scale, scale);
  if (layer.background) {
    ctx.save();
    ctx.globalAlpha = layer.opacity * layer.backgroundOpacity;
    ctx.fillStyle = layer.backgroundColor;
    const radius = Math.min(layer.fontSize * 0.25, box.height / 2);
    const x = -box.width / 2, y = -box.height / 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, box.width, box.height, radius);
    else ctx.rect(x, y, box.width, box.height);
    ctx.fill();
    ctx.restore();
  }
  ctx.font = textFont(layer, 1);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.miterLimit = 2;
  const top = -((box.lines.length - 1) * box.lineHeight) / 2;
  box.lines.forEach((line, index) => {
    const y = top + index * box.lineHeight;
    if (layer.strokeWidth > 0) {
      ctx.strokeStyle = layer.strokeColor;
      ctx.lineWidth = layer.strokeWidth * 2;
      ctx.strokeText(line, 0, y);
    }
    ctx.fillStyle = layer.color;
    ctx.fillText(line, 0, y);
  });
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 标注层（矢量，原图坐标，跟随裁剪/旋转/翻转）                          */
/* ------------------------------------------------------------------ */

export const ANNOTATION_TOOLS = Object.freeze([
  Object.freeze({ id: "brush", label: "画笔" }),
  Object.freeze({ id: "line", label: "直线" }),
  Object.freeze({ id: "arrow", label: "箭头" }),
  Object.freeze({ id: "rect", label: "矩形" }),
  Object.freeze({ id: "ellipse", label: "椭圆" }),
]);

export const ANNOTATION_COLORS = Object.freeze(["#ff3b5c", "#ffd23f", "#4fd1c5", "#5b8cff", "#ffffff", "#111111"]);

export function defaultAnnotationWidth(width, height) {
  return Math.max(2, Math.round(Math.min(width, height) * 0.006));
}

export function normalizeAnnotation(input = {}) {
  const kind = ANNOTATION_TOOLS.some((tool) => tool.id === input.kind) ? input.kind : "brush";
  const points = (Array.isArray(input.points) ? input.points : [])
    .map((p) => [Number(p?.[0]), Number(p?.[1])])
    .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
    .slice(0, kind === "brush" ? 20_000 : 2);
  const width = Number(input.width);
  const opacity = Number(input.opacity);
  return {
    id: String(input.id || createId("note")),
    kind,
    points,
    color: /^#[0-9a-f]{6}$/i.test(input.color || "") ? input.color.toLowerCase() : "#ff3b5c",
    width: Number.isFinite(width) ? Math.round(clamp(width, 1, 400) * 10) / 10 : 6,
    opacity: Number.isFinite(opacity) ? clamp(opacity, 0.05, 1) : 1,
  };
}

/** 只有起点或两点重合的直线/形状没有可见内容。 */
export function isDrawableAnnotation(note) {
  if (!note?.points?.length) return false;
  if (note.kind === "brush") return true;
  if (note.points.length < 2) return false;
  const [[x0, y0], [x1, y1]] = note.points;
  return note.kind === "rect" || note.kind === "ellipse" ? Math.abs(x1 - x0) >= 1 && Math.abs(y1 - y0) >= 1 : Math.hypot(x1 - x0, y1 - y0) >= 1;
}

/** 箭头两翼端点（原图坐标）。 */
export function arrowHeadPoints(from, to, width) {
  const angle = Math.atan2(to[1] - from[1], to[0] - from[0]);
  const length = Math.max(width * 4, 10);
  const spread = Math.PI / 7;
  return [
    [to[0] - length * Math.cos(angle - spread), to[1] - length * Math.sin(angle - spread)],
    [to[0] - length * Math.cos(angle + spread), to[1] - length * Math.sin(angle + spread)],
  ];
}

/** 在 ctx 上绘制标注（ctx 处于单位变换；内部切到 source→output 矩阵）。 */
export function drawAnnotations(ctx, notes, matrix) {
  const visible = (notes || []).filter(isDrawableAnnotation);
  if (!visible.length) return;
  ctx.save();
  ctx.setTransform(...matrix);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const note of visible) {
    ctx.globalAlpha = note.opacity;
    ctx.strokeStyle = note.color;
    ctx.fillStyle = note.color;
    ctx.lineWidth = note.width;
    ctx.beginPath();
    const [a, b] = note.points;
    if (note.kind === "brush") {
      if (note.points.length === 1) {
        ctx.arc(a[0], a[1], note.width / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.moveTo(a[0], a[1]);
      for (let i = 1; i < note.points.length; i++) ctx.lineTo(note.points[i][0], note.points[i][1]);
      ctx.stroke();
    } else if (note.kind === "line" || note.kind === "arrow") {
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      if (note.kind === "arrow") {
        const [w1, w2] = arrowHeadPoints(a, b, note.width);
        ctx.beginPath();
        ctx.moveTo(b[0], b[1]);
        ctx.lineTo(w1[0], w1[1]);
        ctx.lineTo(w2[0], w2[1]);
        ctx.closePath();
        ctx.fill();
      }
    } else if (note.kind === "rect") {
      ctx.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
      ctx.stroke();
    } else {
      ctx.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/* ------------------------------------------------------------------ */
/* 隐写剥离与 PNG 元数据检查                                            */
/* ------------------------------------------------------------------ */

/**
 * 破坏 NovelAI / stealth_pnginfo 的 LSB 隐写：RGB 最低位清零（最多改动 1 级），
 * alpha ≥254 统一为 255，其余 alpha 最低位清零。原地修改。
 */
export function stripStealthBits(image) {
  const { data } = image;
  for (let i = 0; i < data.length; i += 4) {
    data[i] &= 0xfe;
    data[i + 1] &= 0xfe;
    data[i + 2] &= 0xfe;
    data[i + 3] = data[i + 3] >= 254 ? 255 : data[i + 3] & 0xfe;
  }
  return image;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
export const PNG_METADATA_CHUNKS = Object.freeze(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

/** 列出 PNG 中的块类型（只读，用于核对导出是否含文本元数据）。 */
export function pngChunkTypes(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u8.length < 8 || PNG_SIGNATURE.some((b, i) => u8[i] !== b)) return null;
  const types = [];
  let offset = 8;
  while (offset + 8 <= u8.length) {
    const length = ((u8[offset] << 24) >>> 0) + (u8[offset + 1] << 16) + (u8[offset + 2] << 8) + u8[offset + 3];
    const type = String.fromCharCode(u8[offset + 4], u8[offset + 5], u8[offset + 6], u8[offset + 7]);
    types.push(type);
    offset += length + 12;
    if (type === "IEND") break;
  }
  return types;
}

export function hasPngTextMetadata(bytes) {
  return (pngChunkTypes(bytes) || []).some((type) => PNG_METADATA_CHUNKS.includes(type));
}

/* ------------------------------------------------------------------ */
/* 文档与撤销/重做                                                     */
/* ------------------------------------------------------------------ */

export function createPhotoDocument({ width, height }) {
  const w = Math.round(Number(width)),
    h = Math.round(Number(height));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) throw new Error("修图原图尺寸无效。");
  if (w * h > PHOTO_EDITOR_MAX_PIXELS) throw new Error("图片像素过大，修图工坊最多支持 4000 万像素。");
  return { width: w, height: h, adjustments: { ...DEFAULT_ADJUSTMENTS }, filter: null, grading: normalizeGrading(), geometry: { ...DEFAULT_GEOMETRY }, mosaic: [], annotations: [], texts: [] };
}

export function isPristineDocument(doc) {
  return (
    isNeutralAdjustments(documentAdjustments(doc)) &&
    isNeutralGrading(doc?.grading) &&
    !doc.geometry.rotation && !doc.geometry.flipH && !doc.geometry.flipV && !doc.geometry.crop &&
    !doc.mosaic.length && !(doc.annotations || []).length && !doc.texts.length
  );
}

export function createHistory(present) {
  return { past: [], present, future: [], sealKey: null };
}

/**
 * 提交新状态。key 相同且未 seal 时合并为一步（用于滑块连续拖动、文字连续输入）。
 */
export function commitHistory(history, next, { key = null } = {}) {
  if (next === history.present) return history;
  if (key && history.sealKey === key) return { ...history, present: next, future: [] };
  const past = [...history.past, history.present];
  if (past.length > HISTORY_LIMIT) past.splice(0, past.length - HISTORY_LIMIT);
  return { past, present: next, future: [], sealKey: key };
}

export function sealHistory(history) {
  return history.sealKey ? { ...history, sealKey: null } : history;
}

export function canUndo(history) {
  return history.past.length > 0;
}

export function canRedo(history) {
  return history.future.length > 0;
}

export function undoHistory(history) {
  if (!history.past.length) return history;
  const past = history.past.slice(0, -1);
  return { past, present: history.past[history.past.length - 1], future: [history.present, ...history.future], sealKey: null };
}

export function redoHistory(history) {
  if (!history.future.length) return history;
  const [present, ...future] = history.future;
  return { past: [...history.past, history.present], present, future, sealKey: null };
}

/* ------------------------------------------------------------------ */
/* 渲染（需要 Canvas）                                                 */
/* ------------------------------------------------------------------ */

export function previewScaleFor(doc, maxSide, { applyCrop = true } = {}) {
  const size = outputSize(doc, { applyCrop });
  return Math.min(1, maxSide / Math.max(size.width, size.height));
}

function geometryKey(geometry, applyCrop) {
  const crop = applyCrop && geometry.crop ? `${geometry.crop.x},${geometry.crop.y},${geometry.crop.width},${geometry.crop.height}` : "-";
  return `${normalizeRotation(geometry.rotation)}|${geometry.flipH ? 1 : 0}|${geometry.flipV ? 1 : 0}|${crop}`;
}

/**
 * 预览/导出渲染管线，缓存「方向裁剪后的底图」与「调色后的底图」，打码与文字每次重放。
 * @param {{source: CanvasImageSource, width:number, height:number, createCanvas:(w:number,h:number)=>HTMLCanvasElement|OffscreenCanvas}} options
 */
export function createRenderPipeline({ source, width, height, createCanvas }) {
  let baseKey = "",
    baseImage = null,
    adjustedKey = "",
    adjustedImage = null;
  const scratch = createCanvas(1, 1);

  function base(doc, scale, applyCrop) {
    const key = `${geometryKey(doc.geometry, applyCrop)}@${scale}`;
    if (key === baseKey && baseImage) return baseImage;
    const size = outputSize(doc, { applyCrop });
    const w = Math.max(1, Math.round(size.width * scale)),
      h = Math.max(1, Math.round(size.height * scale));
    scratch.width = w;
    scratch.height = h;
    const ctx = scratch.getContext("2d", { willReadFrequently: true });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.setTransform(...viewMatrix(width, height, doc.geometry, { applyCrop, scale }));
    ctx.drawImage(source, 0, 0, width, height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    baseImage = ctx.getImageData(0, 0, w, h);
    baseKey = key;
    adjustedKey = "";
    return baseImage;
  }

  /**
   * @param {object} doc
   * @param {{target:HTMLCanvasElement|OffscreenCanvas, scale?:number, applyCrop?:boolean, skipTextId?:string|null,
   *          showAdjustments?:boolean, showMosaic?:boolean, showAnnotations?:boolean, showText?:boolean,
   *          stripStealth?:boolean, histogram?:boolean}} options
   */
  function render(doc, { target, scale = 1, applyCrop = true, skipTextId = null, showAdjustments = true, showMosaic = true, showAnnotations = true, showText = true, stripStealth = false, histogram = false }) {
    const img = base(doc, scale, applyCrop);
    let pixels = img;
    const adjustments = documentAdjustments(doc);
    const grading = normalizeGrading(doc?.grading);
    if (showAdjustments && (!isNeutralAdjustments(adjustments) || !isNeutralGrading(grading))) {
      const key = `${baseKey}#${adjustmentsKey(adjustments)}#${gradingKey(grading)}`;
      if (key !== adjustedKey || !adjustedImage) {
        adjustedImage = new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
        applyAdjustments(adjustedImage, adjustments, { scale, grading });
        adjustedKey = key;
      }
      pixels = adjustedImage;
    }
    const matrix = viewMatrix(width, height, doc.geometry, { applyCrop, scale });
    const work = new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height);
    if (showMosaic && doc.mosaic.length) applyMosaic(work, doc.mosaic, matrix);
    const stats = histogram ? computeHistogram(work) : null;
    if (target.width !== work.width) target.width = work.width;
    if (target.height !== work.height) target.height = work.height;
    const ctx = target.getContext("2d", { willReadFrequently: stripStealth });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.putImageData(work, 0, 0);
    if (showAnnotations && doc.annotations?.length) drawAnnotations(ctx, doc.annotations, matrix);
    if (showText) for (const layer of doc.texts) if (layer.id !== skipTextId) drawTextLayer(ctx, layer, matrix, doc.geometry);
    if (stripStealth) {
      const out = ctx.getImageData(0, 0, target.width, target.height);
      stripStealthBits(out);
      ctx.putImageData(out, 0, 0);
    }
    return { width: target.width, height: target.height, matrix, histogram: stats };
  }

  return { render };
}

export const EXPORT_FORMATS = Object.freeze([
  Object.freeze({ mime: "image/png", label: "PNG", ext: "png" }),
  Object.freeze({ mime: "image/jpeg", label: "JPEG", ext: "jpg" }),
  Object.freeze({ mime: "image/webp", label: "WebP", ext: "webp" }),
]);

export function exportExtension(mime) {
  return (EXPORT_FORMATS.find((item) => item.mime === mime) || EXPORT_FORMATS[0]).ext;
}

/** 生成安全的导出文件名（去掉路径/控制字符与原扩展名，补上新扩展名）。 */
export function exportFileName(name, mime, fallbackDate = new Date()) {
  const stem = String(name || "")
    .replace(/^.*[\\/]/, "")
    .replace(/\.(png|jpe?g|webp)$/i, "")
    .replace(/[\u0000-\u001f<>:"/\\|?*]+/g, "_")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 80);
  const pad = (n) => String(n).padStart(2, "0");
  const d = fallbackDate;
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `${stem ? `${stem}-edited` : `fx-edited-${stamp}`}.${exportExtension(mime)}`;
}

/**
 * 全分辨率烘焙导出。总是重新编码（不会带出原文件的 tEXt/iTXt/EXIF）；stripStealth 再破坏 LSB 隐写。
 * JPEG 无透明通道，先垫白底。
 */
export async function exportPhotoDocument(pipeline, doc, { createCanvas, mime = "image/png", quality = 0.95, stripStealth = true }) {
  const canvas = createCanvas(1, 1);
  pipeline.render(doc, { target: canvas, scale: 1, stripStealth });
  let out = canvas;
  if (mime === "image/jpeg") {
    out = createCanvas(canvas.width, canvas.height);
    const ctx = out.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(canvas, 0, 0);
  }
  const blob = out.convertToBlob
    ? await out.convertToBlob({ type: mime, quality })
    : await new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("浏览器无法编码导出图片。"))), mime, quality));
  if (blob.type && blob.type !== mime) throw new Error(`浏览器不支持导出 ${mime}，请换用 PNG。`);
  return { blob, width: canvas.width, height: canvas.height, mime };
}

/* ------------------------------------------------------------------ */
/* 局部重绘：修复预设、提示词合并、蒙版扩展与羽化                         */
/* ------------------------------------------------------------------ */

export const INPAINT_PRESETS = Object.freeze([
  {
    id: "hands", label: "修手", hint: "手指数量与关节",
    positive: "detailed hands, perfect hands, five fingers, correct finger count, natural hand pose",
    negative: "bad hands, extra fingers, missing fingers, fused fingers, deformed hands, mutated hands",
    strength: 0.62, noise: 0,
  },
  {
    id: "feet", label: "修脚", hint: "脚趾与足部结构",
    positive: "detailed feet, perfect feet, five toes, correct anatomy",
    negative: "bad feet, extra toes, missing toes, fused toes, deformed feet",
    strength: 0.6, noise: 0,
  },
  {
    id: "face", label: "修脸 / 眼神", hint: "五官与对焦的眼睛",
    positive: "detailed face, beautiful detailed eyes, symmetrical eyes, sharp focus",
    negative: "bad face, asymmetrical eyes, cross-eyed, blurry face, deformed face",
    strength: 0.5, noise: 0,
  },
  {
    id: "detail", label: "精修细节", hint: "低强度补细节",
    positive: "very aesthetic, intricate details, masterpiece, best quality",
    negative: "lowres, blurry, jpeg artifacts",
    strength: 0.38, noise: 0.05,
  },
  {
    id: "clean", label: "去除瑕疵", hint: "去杂物、去伪影",
    positive: "clean, seamless, consistent background",
    negative: "artifacts, noise, watermark, text, signature, stray lines",
    strength: 0.72, noise: 0,
  },
].map((preset) => Object.freeze(preset)));

const normalTag = (tag) => tag.trim().toLowerCase().replace(/\s+/g, " ");

/** 按英文逗号与换行切分提示词（保留原文写法，只去掉首尾空白与空项）。 */
export function splitPromptTags(text) {
  return String(text ?? "").split(/[,\n，]/).map((tag) => tag.trim()).filter(Boolean);
}

/**
 * 在不改动用户原词与原有分隔写法的前提下合并提示词：先移除 remove 里「由预设加入的」整项，再把 add 里不重复的词追加到末尾。
 * 比较忽略大小写与多余空格；只删除完全相同的整项，用户原文的换行、全角逗号和权重写法保持原样。
 */
export function mergePromptTags(text, add = [], remove = []) {
  const removeSet = new Set((Array.isArray(remove) ? remove : splitPromptTags(remove)).map(normalTag));
  let base = String(text ?? "");
  if (removeSet.size) {
    const parts = base.split(/([,\n，])/);
    const out = [];
    for (let i = 0; i < parts.length; i += 2) {
      const segment = parts[i],
        separator = parts[i + 1] ?? "";
      if (segment.trim() && removeSet.has(normalTag(segment))) continue;
      out.push(segment, separator);
    }
    base = out.join("").replace(/^[\s,，]+/, "").replace(/(?:\s*[,，]\s*){2,}/g, ", ").replace(/[\s,，]+$/, "");
  }
  const seen = new Set(splitPromptTags(base).map(normalTag));
  const extra = [];
  for (const tag of Array.isArray(add) ? add : splitPromptTags(add)) {
    const key = normalTag(tag);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    extra.push(tag.trim());
  }
  if (!extra.length) return base;
  const trimmed = base.replace(/\s+$/, "");
  return trimmed ? `${trimmed}${/[,，]$/.test(trimmed) ? " " : ", "}${extra.join(", ")}` : extra.join(", ");
}

/** 某个预设实际新加进去的词（已存在的不算，之后切换预设时只撤掉这些）。 */
export function presetAddedTags(text, preset, field) {
  const have = new Set(splitPromptTags(text).map(normalTag));
  return splitPromptTags(preset?.[field]).filter((tag) => !have.has(normalTag(tag)));
}

/**
 * 蒙版后处理（原地）：亮度 >127 视为重绘区；grow 先向外扩展（方形结构元），feather 再做边缘柔化（灰度过渡）。
 * 输出为不透明灰度：白=重绘，黑=保留。
 */
export function processMask(image, { grow = 0, feather = 0 } = {}) {
  const { data, width, height } = image;
  const n = width * height;
  let values = new Float32Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) values[p] = lumaOf(data, i) * (data[i + 3] / 255) > 127 ? 255 : 0;
  const r = Math.max(0, Math.round(grow));
  if (r) {
    const tmp = new Float32Array(n);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        let m = 0;
        for (let k = Math.max(0, x - r), e = Math.min(width - 1, x + r); k <= e && !m; k++) m = values[y * width + k];
        tmp[y * width + x] = m;
      }
    for (let x = 0; x < width; x++)
      for (let y = 0; y < height; y++) {
        let m = 0;
        for (let k = Math.max(0, y - r), e = Math.min(height - 1, y + r); k <= e && !m; k++) m = tmp[k * width + x];
        values[y * width + x] = m;
      }
  }
  const f = Math.max(0, Math.round(feather));
  if (f) values = blurChannel(values, width, height, Math.max(1, Math.round(f / 3))); // 三次盒式模糊，过渡带约等于 feather 像素
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const v = Math.round(clamp(values[p], 0, 255));
    data[i] = data[i + 1] = data[i + 2] = v;
    data[i + 3] = 255;
  }
  return image;
}

/* ------------------------------------------------------------------ */
/* 画质增强：档位与目标尺寸                                             */
/* ------------------------------------------------------------------ */

export const OPUS_FREE_AREA = 1_048_576;
export const ENHANCE_SCALES = Object.freeze([1, 1.25, 1.5, 2]);

export const ENHANCE_TIERS = Object.freeze([
  { id: "light", label: "轻度细化", hint: "几乎不改构图", strength: 0.2, noise: 0, scale: 1, words: "very aesthetic, best quality" },
  { id: "hd", label: "高清细化", hint: "放大 1.5× 补细节", strength: 0.32, noise: 0.05, scale: 1.5, words: "very aesthetic, best quality, highres, detailed" },
  { id: "refine", label: "精修重绘", hint: "允许改细节", strength: 0.48, noise: 0.08, scale: 1.5, words: "masterpiece, best quality, intricate details" },
  { id: "deep", label: "深度重绘", hint: "大幅重画，构图可能变化", strength: 0.65, noise: 0.12, scale: 1, words: "masterpiece, best quality, intricate details, sharp focus" },
  { id: "custom", label: "自定义", hint: "手动设置全部参数", strength: null, noise: null, scale: null, words: null },
].map((tier) => Object.freeze(tier)));

/** 增强目标尺寸：按倍率放大后各边对齐 64，并保持在 64..4096 内（超界时整体等比缩回）。 */
export function enhanceTarget(width, height, scale = 1) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  let w = width * s,
    h = height * s;
  const fit = Math.min(1, 4096 / Math.max(w, h));
  w *= fit;
  h *= fit;
  const snappedWidth = snap64(w),
    snappedHeight = snap64(h);
  const area = snappedWidth * snappedHeight;
  return { width: snappedWidth, height: snappedHeight, area, opusFreeArea: area <= OPUS_FREE_AREA, limited: fit < 1 };
}

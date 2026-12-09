import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import {
  ADJUSTMENT_FIELDS,
  DEFAULT_ADJUSTMENTS,
  normalizeAdjustments,
  isNeutralAdjustments,
  applyAdjustments,
  buildChannelLuts,
  CURVE_CHANNELS,
  HSL_BANDS,
  DEFAULT_GRADING,
  normalizeCurvePoints,
  buildCurveLut,
  normalizeGrading,
  isNeutralGrading,
  gradingKey,
  orientationMatrix,
  orientedSize,
  viewMatrix,
  applyMatrix,
  invertMatrix,
  transformPixels,
  setOrientation,
  rotateGeometry,
  flipGeometry,
  clampCrop,
  fitAspectCrop,
  resizeCrop,
  resolveAspectRatio,
  CROP_ASPECT_PRESETS,
  alignmentHint,
  snapCropTo64,
  rasterizeMosaicMasks,
  applyMosaic,
  pixelateMasked,
  blurMasked,
  boxRadiiForGauss,
  normalizeMosaicEffect,
  mosaicEffectKey,
  stepBrushSize,
  BRUSH_LIMITS,
  createTextLayer,
  normalizeTextLayer,
  textDisplayAngle,
  textLayerAngleFromDisplay,
  drawTextLayer,
  measureTextLayer,
  stripStealthBits,
  pngChunkTypes,
  hasPngTextMetadata,
  createPhotoDocument,
  isPristineDocument,
  createHistory,
  commitHistory,
  sealHistory,
  undoHistory,
  redoHistory,
  canUndo,
  canRedo,
  HISTORY_LIMIT,
  exportFileName,
  outputSize,
  previewScaleFor,
  FILTER_PRESETS,
  normalizeFilter,
  effectiveAdjustments,
  documentAdjustments,
  hueMatrix,
  applyDetail,
  blurChannel,
  grainNoise,
  computeHistogram,
  ANNOTATION_TOOLS,
  normalizeAnnotation,
  isDrawableAnnotation,
  arrowHeadPoints,
  drawAnnotations,
  defaultAnnotationWidth,
  INPAINT_PRESETS,
  splitPromptTags,
  mergePromptTags,
  presetAddedTags,
  processMask,
  ENHANCE_TIERS,
  ENHANCE_SCALES,
  enhanceTarget,
  OPUS_FREE_AREA,
} from "../src/lib/photo-editor-engine.mjs";
import { readStealthMetadata } from "../src/lib/metadata.mjs";

function solid(width, height, [r, g, b, a = 255]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
  return { width, height, data };
}

function px(image, x, y) {
  const i = (y * image.width + x) * 4;
  return [...image.data.subarray(i, i + 4)];
}

function adjusted(rgb, adjustments, size = 1) {
  const image = solid(size, size, rgb);
  applyAdjustments(image, adjustments);
  return px(image, Math.floor(size / 2), Math.floor(size / 2));
}

/* -------------------------------- 调色 -------------------------------- */

test("adjustments normalize to bounded integers and neutral values leave pixels untouched", () => {
  assert.deepEqual(ADJUSTMENT_FIELDS.map((f) => f.key), ["exposure", "brightness", "contrast", "highlights", "shadows", "whites", "blacks", "vibrance", "saturation", "hue", "temperature", "tint", "sharpen", "clarity", "dehaze", "grain", "vignette"]);
  const n = normalizeAdjustments({ brightness: 300, contrast: -250.4, saturation: "12.6", tint: NaN, bogus: 9 });
  assert.equal(n.brightness, 100);
  assert.equal(n.contrast, -100);
  assert.equal(n.saturation, 13);
  assert.equal(n.tint, 0);
  assert.equal("bogus" in n, false);
  assert.ok(isNeutralAdjustments(DEFAULT_ADJUSTMENTS));
  const image = solid(4, 4, [10, 120, 250, 77]);
  const before = image.data.slice();
  applyAdjustments(image, DEFAULT_ADJUSTMENTS);
  assert.deepEqual(image.data, before);
  for (const lut of buildChannelLuts(DEFAULT_ADJUSTMENTS)) for (let i = 0; i < 256; i++) assert.equal(lut[i], i);
});

test("each tone control moves pixels in its documented direction and never touches alpha", () => {
  const mid = [128, 128, 128, 200];
  assert.ok(adjusted(mid, { brightness: 50 })[0] > 128);
  assert.ok(adjusted(mid, { brightness: -50 })[0] < 128);
  // 亮度是中间调伽马：黑白场保持
  assert.deepEqual(adjusted([0, 0, 0], { brightness: 80 }).slice(0, 3), [0, 0, 0]);
  assert.deepEqual(adjusted([255, 255, 255], { brightness: -80 }).slice(0, 3), [255, 255, 255]);
  assert.ok(adjusted(mid, { exposure: 50 })[0] > adjusted(mid, { exposure: 0 })[0]);
  assert.ok(adjusted([200, 200, 200], { contrast: 60 })[0] > 200);
  assert.ok(adjusted([60, 60, 60], { contrast: 60 })[0] < 60);
  const gray = adjusted([200, 60, 30], { saturation: -100 });
  assert.ok(Math.abs(gray[0] - gray[1]) <= 1 && Math.abs(gray[1] - gray[2]) <= 1, `desaturated ${gray}`);
  const vivid = adjusted([150, 110, 100], { saturation: 60 });
  assert.ok(vivid[0] - vivid[2] > 50);
  const warm = adjusted(mid, { temperature: 60 });
  assert.ok(warm[0] > 128 && warm[2] < 128);
  const magenta = adjusted(mid, { tint: 60 });
  assert.ok(magenta[1] < 128 && magenta[0] > magenta[1]);
  assert.equal(adjusted(mid, { brightness: 90, contrast: 40, temperature: -30 })[3], 200);
});

test("highlights and shadows are luminance-weighted curves, not uniform shifts", () => {
  const dark = [40, 40, 40],
    bright = [225, 225, 225];
  const liftShadows = { shadows: 80 };
  assert.ok(adjusted(dark, liftShadows)[0] - 40 > 20, "shadows lift dark tones");
  assert.ok(Math.abs(adjusted(bright, liftShadows)[0] - 225) <= 1, "shadows leave highlights");
  const recoverHighlights = { highlights: -80 };
  assert.ok(225 - adjusted(bright, recoverHighlights)[0] > 20, "highlights pull bright tones");
  assert.ok(Math.abs(adjusted(dark, recoverHighlights)[0] - 40) <= 1, "highlights leave shadows");
  // 保持色相：按亮度比例缩放 RGB
  const tinted = adjusted([60, 30, 20], { shadows: 60 });
  assert.ok(tinted[0] > tinted[1] && tinted[1] > tinted[2]);
});

test("vignette darkens corners while leaving the centre untouched, and negative values lighten", () => {
  const image = solid(41, 41, [128, 128, 128]);
  applyAdjustments(image, { vignette: 80 });
  assert.equal(px(image, 20, 20)[0], 128);
  assert.ok(px(image, 0, 0)[0] < 70);
  const light = solid(41, 41, [128, 128, 128]);
  applyAdjustments(light, { vignette: -80 });
  assert.ok(px(light, 0, 0)[0] > 170);
});

/* ------------------------------ 方向与裁剪 ------------------------------ */

// 3×2 图，每个像素 R 通道编号 0..5，用来核对旋转/翻转映射。
function numbered() {
  const image = solid(3, 2, [0, 0, 0]);
  for (let i = 0; i < 6; i++) image.data[i * 4] = i;
  return image;
}
const reds = (image) => Array.from({ length: image.width * image.height }, (_, i) => image.data[i * 4]);

test("orientation matrices rotate clockwise and flip in displayed orientation", () => {
  // 原图:
  // 0 1 2
  // 3 4 5
  const cases = [
    [{ rotation: 0 }, 3, 2, [0, 1, 2, 3, 4, 5]],
    [{ rotation: 90 }, 2, 3, [3, 0, 4, 1, 5, 2]],
    [{ rotation: 180 }, 3, 2, [5, 4, 3, 2, 1, 0]],
    [{ rotation: 270 }, 2, 3, [2, 5, 1, 4, 0, 3]],
    [{ rotation: 0, flipH: true }, 3, 2, [2, 1, 0, 5, 4, 3]],
    [{ rotation: 0, flipV: true }, 3, 2, [3, 4, 5, 0, 1, 2]],
    [{ rotation: 90, flipH: true }, 2, 3, [0, 3, 1, 4, 2, 5]],
  ];
  for (const [geometry, w, h, expected] of cases) {
    const out = transformPixels(numbered(), geometry);
    assert.equal(out.width, w);
    assert.equal(out.height, h);
    assert.deepEqual(reds(out), expected, JSON.stringify(geometry));
  }
  const m = viewMatrix(1216, 832, { rotation: 90, flipV: true, crop: { x: 10, y: 20, width: 100, height: 100 } }, { scale: 0.5 });
  const inv = invertMatrix(m);
  const [x, y] = applyMatrix(inv, ...applyMatrix(m, 333, 444));
  assert.ok(Math.abs(x - 333) < 1e-9 && Math.abs(y - 444) < 1e-9);
  assert.deepEqual(orientedSize(1216, 832, 270), { width: 832, height: 1216 });
  assert.deepEqual(orientationMatrix(10, 20, { rotation: -90 }), orientationMatrix(10, 20, { rotation: 270 }));
});

test("crop follows the same image content through rotations and flips", () => {
  const image = solid(8, 6, [0, 0, 0]);
  for (let i = 0; i < 48; i++) image.data[i * 4] = i;
  const crop = { x: 1, y: 2, width: 3, height: 2 };
  const before = reds(transformPixels(image, { rotation: 0, crop }));
  let geometry = { rotation: 0, flipH: false, flipV: false, crop };
  for (const step of ["r", "r", "h", "l", "v", "r", "r"]) {
    geometry = step === "r" ? rotateGeometry(geometry, 8, 6, 90)
      : step === "l" ? rotateGeometry(geometry, 8, 6, -90)
      : flipGeometry(geometry, 8, 6, step === "h" ? "horizontal" : "vertical");
    const size = orientedSize(8, 6, geometry.rotation);
    assert.ok(geometry.crop.x >= 0 && geometry.crop.y >= 0 && geometry.crop.x + geometry.crop.width <= size.width && geometry.crop.y + geometry.crop.height <= size.height);
    const after = reds(transformPixels(image, geometry));
    assert.deepEqual([...after].sort((a, b) => a - b), [...before].sort((a, b) => a - b), `content after ${step}`);
  }
  assert.deepEqual(setOrientation({ rotation: 0, crop: null }, 8, 6, { rotation: 90 }).crop, null);
});

test("crop handles clamp to bounds, honour locked ratios and expose the 64px alignment hint", () => {
  const bounds = { boundsWidth: 1216, boundsHeight: 832 };
  const start = { x: 100, y: 100, width: 400, height: 300 };
  assert.deepEqual(resizeCrop(start, "move", 5000, -5000, bounds), { x: 816, y: 0, width: 400, height: 300 });
  const free = resizeCrop(start, "se", 50, 20, bounds);
  assert.deepEqual(free, { x: 100, y: 100, width: 450, height: 320 });
  const tiny = resizeCrop(start, "nw", 2000, 2000, { ...bounds, minSize: 16 });
  assert.ok(tiny.width >= 16 && tiny.height >= 16);
  for (const preset of CROP_ASPECT_PRESETS) {
    const ratio = resolveAspectRatio(preset, 1216, 832);
    if (!ratio) continue;
    for (const handle of ["nw", "n", "ne", "e", "se", "s", "sw", "w"])
      for (const [dx, dy] of [[900, 900], [-900, -900], [37, -11], [-5, 400]]) {
        const fitted = fitAspectCrop(1216, 832, ratio, start);
        const rect = resizeCrop(fitted, handle, dx, dy, { ...bounds, ratio });
        assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= 1216 && rect.y + rect.height <= 832, `${preset.id} ${handle} ${dx},${dy} ${JSON.stringify(rect)}`);
        assert.ok(Math.abs(rect.width / rect.height - ratio) < 0.03 || rect.width < 40, `${preset.id} ${handle} ratio ${rect.width / rect.height}`);
      }
  }
  assert.equal(resolveAspectRatio({ ratio: "original" }, 1216, 832), 1216 / 832);
  assert.equal(resolveAspectRatio({ ratio: null }, 1216, 832), null);
  const square = fitAspectCrop(1216, 832, 1);
  assert.deepEqual(square, { x: 192, y: 0, width: 832, height: 832 });
  assert.deepEqual(alignmentHint(832, 1216), { aligned: true, width: 832, height: 1216, snappedWidth: 832, snappedHeight: 1216 });
  const odd = alignmentHint(801, 1000);
  assert.equal(odd.aligned, false);
  assert.equal(odd.snappedWidth, 832);
  assert.equal(odd.snappedHeight, 1024);
  const snapped = snapCropTo64({ x: 10, y: 10, width: 801, height: 700 }, 1216, 832);
  assert.equal(snapped.width % 64, 0);
  assert.equal(snapped.height % 64, 0);
  assert.ok(snapped.x + snapped.width <= 1216 && snapped.y + snapped.height <= 832);
  assert.deepEqual(clampCrop({ x: -10, y: 900, width: 5000, height: 2 }, 100, 50, 8), { x: 0, y: 42, width: 100, height: 8 });
});

/* -------------------------------- 打码 -------------------------------- */

function checker(width, height, cell = 1) {
  const image = solid(width, height, [0, 0, 0]);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? 255 : 0;
      const i = (y * width + x) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = v;
    }
  return image;
}

const identity = [1, 0, 0, 1, 0, 0];

test("mosaic ops rasterize brush/rect/ellipse masks and the eraser only clears earlier mosaic", () => {
  const effect = { style: "pixelate", size: 8 };
  const brush = { kind: "brush", mode: "paint", effect, radius: 5, points: [[10, 10], [30, 10]] };
  const [layer] = rasterizeMosaicMasks([brush], 40, 40, identity);
  assert.equal(layer.mask[10 * 40 + 20], 1);
  assert.equal(layer.mask[10 * 40 + 37], 0);
  assert.equal(layer.mask[20 * 40 + 20], 0);
  const erase = { kind: "brush", mode: "erase", radius: 3, points: [[20, 10]] };
  const [erased] = rasterizeMosaicMasks([brush, erase], 40, 40, identity);
  assert.equal(erased.mask[10 * 40 + 20], 0);
  assert.equal(erased.mask[10 * 40 + 12], 1);
  // 橡皮在先、涂抹在后时不应清掉之后的打码
  const [later] = rasterizeMosaicMasks([erase, brush], 40, 40, identity);
  assert.equal(later.mask[10 * 40 + 20], 1);
  const rect = { kind: "rect", mode: "paint", effect: { style: "solid", color: "#FF0000" }, rect: { x: 2, y: 2, width: 4, height: 3 } };
  const ellipse = { kind: "ellipse", mode: "paint", effect: { style: "solid", color: "#ff0000" }, rect: { x: 0, y: 20, width: 20, height: 10 } };
  const layers = rasterizeMosaicMasks([rect, ellipse], 40, 40, identity);
  assert.equal(layers.length, 1, "same effect shares one mask");
  const m = layers[0].mask;
  assert.equal(m.reduce((s, v) => s + v, 0) - (m.slice(0, 10 * 40).reduce((s, v) => s + v, 0)) > 0, true);
  assert.equal(m[2 * 40 + 2], 1);
  assert.equal(m[5 * 40 + 2], 0);
  assert.equal(m[25 * 40 + 10], 1);
  assert.equal(m[20 * 40 + 0], 0, "ellipse corner is outside");
  assert.equal(mosaicEffectKey({ style: "solid", color: "#FF0000" }), mosaicEffectKey({ style: "solid", color: "#ff0000", size: 9 }));
  assert.deepEqual(normalizeMosaicEffect({ style: "blur", size: 999 }), { style: "blur", size: 64, color: null });
  assert.deepEqual(normalizeMosaicEffect({ style: "nope" }), { style: "pixelate", size: 20, color: null });
});

test("pixelate, blur and solid bake irreversible pixels only inside the mask", () => {
  const image = checker(32, 32);
  const original = image.data.slice();
  const ops = [{ kind: "rect", mode: "paint", effect: { style: "pixelate", size: 8 }, rect: { x: 0, y: 0, width: 16, height: 16 } }];
  applyMosaic(image, ops, identity);
  // 8×8 棋盘格块平均为均匀灰：原始黑白信息不可恢复
  const block = new Set();
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) block.add(px(image, x, y)[0]);
  assert.deepEqual([...block], [128]);
  for (let y = 16; y < 32; y++)
    for (let x = 0; x < 32; x++) {
      const i = (y * 32 + x) * 4;
      assert.equal(image.data[i], original[i], "outside mask untouched");
    }

  const blurred = checker(48, 48);
  const blurOriginal = blurred.data.slice();
  const mask = new Uint8Array(48 * 48);
  for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) mask[y * 48 + x] = 1;
  blurMasked(blurred, mask, 12);
  const values = [];
  for (let y = 12; y < 28; y++) for (let x = 12; x < 28; x++) values.push(px(blurred, x, y)[0]);
  assert.ok(Math.max(...values) - Math.min(...values) < 40, `blur spread ${Math.min(...values)}..${Math.max(...values)}`);
  for (let p = 0; p < mask.length; p++) if (!mask[p]) assert.equal(blurred.data[p * 4], blurOriginal[p * 4]);
  assert.deepEqual(boxRadiiForGauss(6).length, 3);

  const covered = checker(10, 10);
  applyMosaic(covered, [{ kind: "rect", mode: "paint", effect: { style: "solid", color: "#204060" }, rect: { x: 0, y: 0, width: 10, height: 5 } }], identity);
  assert.deepEqual(px(covered, 3, 3), [0x20, 0x40, 0x60, 255]);

  const aligned = checker(20, 20);
  const m = new Uint8Array(400).fill(1);
  pixelateMasked(aligned, m, 5);
  assert.deepEqual(px(aligned, 0, 0), px(aligned, 4, 4));
});

test("mosaic stored in source coordinates follows rotation, crop and preview scale", () => {
  const op = { kind: "rect", mode: "paint", effect: { style: "solid", color: "#ff0000" }, rect: { x: 0, y: 0, width: 4, height: 2 } };
  // 原图 10×6 左上角 4×2 → 顺时针 90° 后位于右上角（2 宽 4 高）
  const geometry = { rotation: 90, flipH: false, flipV: false, crop: null };
  const m = viewMatrix(10, 6, geometry);
  const [layer] = rasterizeMosaicMasks([op], 6, 10, m);
  assert.equal(layer.mask[0 * 6 + 5], 1);
  assert.equal(layer.mask[3 * 6 + 4], 1);
  assert.equal(layer.mask[0 * 6 + 0], 0);
  const half = viewMatrix(10, 6, { ...geometry, crop: { x: 2, y: 0, width: 4, height: 10 } }, { scale: 0.5 });
  const [scaled] = rasterizeMosaicMasks([op], 2, 5, half);
  assert.equal(scaled.mask[0 * 2 + 1], 1);
  assert.equal(scaled.mask[4 * 2 + 0], 0);
});

test("bracket brush stepping is multiplicative and clamped", () => {
  assert.equal(stepBrushSize(40, 1), 50);
  assert.equal(stepBrushSize(50, -1), 40);
  assert.equal(stepBrushSize(BRUSH_LIMITS.max, 1), BRUSH_LIMITS.max);
  assert.equal(stepBrushSize(BRUSH_LIMITS.min, -1), BRUSH_LIMITS.min);
});

/* -------------------------------- 文字 -------------------------------- */

test("text layers normalize styling and keep a stable upright angle through image orientation", () => {
  const layer = normalizeTextLayer({ text: "示例", fontSize: 9999, color: "#ABCDEF", strokeColor: "bad", opacity: 0, rotation: 450, font: "zzz" });
  assert.equal(layer.fontSize, 1200);
  assert.equal(layer.color, "#abcdef");
  assert.equal(layer.strokeColor, "#111111");
  assert.equal(layer.opacity, 0.05);
  assert.equal(layer.rotation, 90);
  assert.equal(layer.font, "sans");
  assert.notEqual(createTextLayer().id, createTextLayer().id);
  for (const rotation of [0, 90, 180, 270])
    for (const flipH of [false, true])
      for (const flipV of [false, true]) {
        const geometry = { rotation, flipH, flipV };
        for (const own of [0, 30, -75, 180]) {
          const display = textDisplayAngle({ rotation: own }, geometry);
          assert.equal(textLayerAngleFromDisplay(display, geometry), textDisplayAngle({ rotation: own }, { rotation: 0 }));
        }
      }
  assert.equal(textDisplayAngle({ rotation: 0 }, { rotation: 0, flipH: true }), 0, "mirroring keeps upright text upright");
  assert.equal(textDisplayAngle({ rotation: 20 }, { rotation: 90 }), 110);
});

test("text drawing maps the source anchor through the view matrix with background, stroke and fill", () => {
  const calls = [];
  const ctx = {
    font: "",
    save: () => calls.push(["save"]),
    restore: () => calls.push(["restore"]),
    measureText: (s) => ({ width: s.length * 10 }),
    translate: (x, y) => calls.push(["translate", x, y]),
    rotate: (a) => calls.push(["rotate", a]),
    scale: (x, y) => calls.push(["scale", x, y]),
    beginPath: () => {},
    roundRect: () => calls.push(["roundRect"]),
    fill: () => calls.push(["fill"]),
    strokeText: (s) => calls.push(["strokeText", s]),
    fillText: (s) => calls.push(["fillText", s]),
  };
  const layer = normalizeTextLayer({ text: "第一行\n二", x: 100, y: 50, fontSize: 20, strokeWidth: 3, background: true });
  const box = measureTextLayer(ctx, layer);
  assert.equal(box.lines.length, 2);
  assert.ok(box.width > 30 && box.height > 50);
  const matrix = viewMatrix(400, 300, { rotation: 0, crop: { x: 20, y: 10, width: 100, height: 100 } }, { scale: 0.5 });
  drawTextLayer(ctx, layer, matrix, { rotation: 0 });
  assert.deepEqual(calls.find((c) => c[0] === "translate"), ["translate", 40, 20]);
  assert.deepEqual(calls.find((c) => c[0] === "scale"), ["scale", 0.5, 0.5]);
  assert.ok(calls.some((c) => c[0] === "roundRect"));
  assert.deepEqual(calls.filter((c) => c[0] === "strokeText").map((c) => c[1]), ["第一行", "二"]);
  assert.deepEqual(calls.filter((c) => c[0] === "fillText").map((c) => c[1]), ["第一行", "二"]);
  const empty = [];
  drawTextLayer({ ...ctx, save: () => empty.push(1) }, normalizeTextLayer({ text: "   " }), matrix, {});
  assert.equal(empty.length, 0, "blank text draws nothing");
});

/* ---------------------------- 隐写与元数据 ---------------------------- */

function embedStealth(image, mode, text) {
  const signature = mode === "alpha" ? "stealth_pnginfo" : "stealth_rgbinfo";
  const payload = Buffer.from(text, "utf8");
  const bytes = [...Buffer.from(signature, "latin1")];
  const bits = payload.length * 8;
  bytes.push((bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255, ...payload);
  const channels = mode === "alpha" ? 1 : 3;
  let pos = 0;
  for (const byte of bytes)
    for (let bit = 7; bit >= 0; bit--, pos++) {
      const pixel = Math.floor(pos / channels),
        x = Math.floor(pixel / image.height),
        y = pixel % image.height;
      const channel = mode === "alpha" ? 3 : pos % 3;
      const i = (y * image.width + x) * 4 + channel;
      image.data[i] = (image.data[i] & 0xfe) | ((byte >> bit) & 1);
    }
  return image;
}

test("stealth stripping destroys NovelAI alpha and RGB LSB metadata with at most one level of change", () => {
  for (const mode of ["alpha", "rgb"]) {
    const image = embedStealth(solid(32, 32, [137, 64, 201, 255]), mode, JSON.stringify({ prompt: "secret prompt", seed: 42 }));
    assert.equal(readStealthMetadata(image.data, 32, 32).raw.prompt, "secret prompt", `${mode} fixture readable`);
    const before = image.data.slice();
    stripStealthBits(image);
    assert.equal(readStealthMetadata(image.data, 32, 32), null, `${mode} stripped`);
    for (let i = 0; i < before.length; i++) assert.ok(Math.abs(before[i] - image.data[i]) <= 1);
  }
  const transparent = solid(2, 1, [10, 10, 10, 0]);
  stripStealthBits(transparent);
  assert.equal(transparent.data[3], 0);
});

function chunk(type, body) {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, "latin1");
  body.copy(out, 8);
  return out; // CRC 不参与类型扫描
}

test("PNG chunk scan reports text metadata so exports can be verified clean", () => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(1, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = chunk("IDAT", deflateSync(Buffer.from([0, 0, 0, 0, 255])));
  const clean = Buffer.concat([sig, chunk("IHDR", ihdr), idat, chunk("IEND", Buffer.alloc(0))]);
  const dirty = Buffer.concat([sig, chunk("IHDR", ihdr), chunk("tEXt", Buffer.from("Comment\0{}")), idat, chunk("IEND", Buffer.alloc(0))]);
  assert.deepEqual(pngChunkTypes(clean), ["IHDR", "IDAT", "IEND"]);
  assert.equal(hasPngTextMetadata(clean), false);
  assert.equal(hasPngTextMetadata(dirty), true);
  assert.equal(pngChunkTypes(Buffer.from("not a png")), null);
});

/* ---------------------------- 文档与历史 ---------------------------- */

test("documents validate size and history supports coalesced edits, undo, redo and a bounded stack", () => {
  assert.throws(() => createPhotoDocument({ width: 0, height: 10 }), /尺寸/);
  assert.throws(() => createPhotoDocument({ width: 10000, height: 10000 }), /像素/);
  const doc = createPhotoDocument({ width: 832, height: 1216 });
  assert.ok(isPristineDocument(doc));
  assert.deepEqual(outputSize(doc), { width: 832, height: 1216 });
  assert.deepEqual(outputSize({ ...doc, geometry: { rotation: 90, crop: null } }), { width: 1216, height: 832 });
  assert.equal(previewScaleFor(doc, 608), 0.5);
  assert.equal(previewScaleFor(doc, 4096), 1);

  let h = createHistory(doc);
  const a1 = { ...doc, adjustments: { ...doc.adjustments, brightness: 10 } };
  const a2 = { ...doc, adjustments: { ...doc.adjustments, brightness: 20 } };
  h = commitHistory(h, a1, { key: "adjust:brightness" });
  h = commitHistory(h, a2, { key: "adjust:brightness" });
  assert.equal(h.past.length, 1, "one drag = one undo step");
  h = sealHistory(h);
  const a3 = { ...a2, adjustments: { ...a2.adjustments, brightness: 30 } };
  h = commitHistory(h, a3, { key: "adjust:brightness" });
  assert.equal(h.past.length, 2, "a new drag after seal is a new step");
  assert.ok(!isPristineDocument(h.present));
  h = undoHistory(h);
  assert.equal(h.present, a2);
  assert.ok(canRedo(h));
  h = redoHistory(h);
  assert.equal(h.present, a3);
  h = undoHistory(undoHistory(h));
  assert.equal(h.present, doc);
  assert.ok(!canUndo(h));
  assert.equal(undoHistory(h), h);
  h = commitHistory(h, a1);
  assert.equal(h.future.length, 0, "new edit clears redo");
  assert.equal(commitHistory(h, h.present), h, "no-op commit");
  let big = createHistory(0);
  for (let i = 1; i <= HISTORY_LIMIT + 25; i++) big = commitHistory(big, i);
  assert.equal(big.past.length, HISTORY_LIMIT);
  assert.equal(big.past[0], 25);
});

test("export names are sanitized and never reuse the original extension", () => {
  const when = new Date(2026, 11, 7, 9, 5, 3);
  assert.equal(exportFileName("C:\\x\\..\\foo:bar?.png", "image/jpeg", when), "foo_bar_-edited.jpg");
  assert.equal(exportFileName("", "image/webp", when), "fx-edited-20261207-090503.webp");
  assert.equal(exportFileName("...", "image/png", when), "fx-edited-20261207-090503.png");
});

/* ------------------------------ v2：色相/质感/滤镜/直方图/标注 ------------------------------ */

test("hue rotation keeps grays and luminance while moving hues; ranges are per field", () => {
  assert.deepEqual(normalizeAdjustments({ hue: 400, sharpen: -20, grain: 300, clarity: -150 }), { ...DEFAULT_ADJUSTMENTS, hue: 180, sharpen: 0, grain: 100, clarity: -100 });
  assert.deepEqual(adjusted([128, 128, 128], { hue: 120 }).slice(0, 3), [128, 128, 128]);
  const red = adjusted([200, 40, 40], { hue: 120 });
  assert.ok(red[1] > red[0], `120° moves red towards green: ${red}`);
  const m = hueMatrix(0);
  [1, 0, 0, 0, 1, 0, 0, 0, 1].forEach((v, i) => assert.ok(Math.abs(m[i] - v) < 1e-9));
});

test("sharpen and clarity raise edge/local contrast but leave flat areas, grain is deterministic and alpha is kept", () => {
  const edge = () => {
    const image = solid(40, 40, [80, 80, 80, 200]);
    for (let y = 0; y < 40; y++) for (let x = 20; x < 40; x++) { const i = (y * 40 + x) * 4; image.data[i] = image.data[i + 1] = image.data[i + 2] = 170; }
    return image;
  };
  const sharp = edge();
  applyDetail(sharp, { sharpen: 100 });
  assert.ok(px(sharp, 19, 20)[0] < 80 && px(sharp, 20, 20)[0] > 170, `edge overshoot ${px(sharp, 19, 20)} ${px(sharp, 20, 20)}`);
  assert.equal(px(sharp, 3, 20)[0], 80, "flat region untouched");
  assert.equal(px(sharp, 19, 20)[3], 200);
  const clear = edge();
  applyDetail(clear, { clarity: 100 });
  assert.ok(px(clear, 17, 20)[0] < 80 && px(clear, 22, 20)[0] > 170);
  const flat = solid(30, 30, [120, 120, 120]);
  applyDetail(flat, { sharpen: 100, clarity: 100 });
  assert.ok(flat.data.every((v, i) => (i % 4 === 3 ? v === 255 : v === 120)));
  const g1 = solid(16, 16, [128, 128, 128]), g2 = solid(16, 16, [128, 128, 128]);
  applyDetail(g1, { grain: 80 });
  applyDetail(g2, { grain: 80 });
  assert.deepEqual(g1.data, g2.data, "grain is reproducible between preview re-renders and export");
  const values = [];
  for (let i = 0; i < g1.data.length; i += 4) values.push(g1.data[i]);
  assert.ok(new Set(values).size > 8);
  assert.ok(Math.abs(values.reduce((a, b) => a + b, 0) / values.length - 128) < 8);
  assert.equal(grainNoise(3, 7), grainNoise(3, 7));
  assert.deepEqual([...blurChannel([1, 1, 1, 1], 2, 2, 0)], [1, 1, 1, 1]);
});

test("filter presets blend over manual sliders by strength and count as edits", () => {
  assert.equal(FILTER_PRESETS[0].id, "none");
  for (const preset of FILTER_PRESETS) for (const key of Object.keys(preset.adjustments)) assert.ok(ADJUSTMENT_FIELDS.some((f) => f.key === key), `${preset.id}.${key}`);
  assert.equal(normalizeFilter({ id: "none" }), null);
  assert.equal(normalizeFilter({ id: "bogus" }), null);
  assert.deepEqual(normalizeFilter({ id: "vintage", strength: 250 }), { id: "vintage", strength: 100 });
  const manual = { ...DEFAULT_ADJUSTMENTS, contrast: 10 };
  assert.deepEqual(effectiveAdjustments(manual, null), manual);
  assert.deepEqual(effectiveAdjustments(manual, { id: "mono-contrast", strength: 0 }), manual);
  const half = effectiveAdjustments(manual, { id: "mono-contrast", strength: 50 });
  assert.equal(half.saturation, -50);
  assert.equal(half.contrast, 31);
  assert.equal(effectiveAdjustments({ saturation: -80 }, { id: "mono-contrast", strength: 100 }).saturation, -100, "clamped");
  const doc = createPhotoDocument({ width: 10, height: 10 });
  assert.ok(isPristineDocument(doc));
  assert.ok(!isPristineDocument({ ...doc, filter: { id: "airy", strength: 60 } }));
  assert.ok(isPristineDocument({ ...doc, filter: { id: "airy", strength: 0 } }));
  assert.equal(documentAdjustments({ ...doc, filter: { id: "night-blue", strength: 100 } }).temperature, -32);
  const bw = solid(2, 2, [200, 60, 30]);
  applyAdjustments(bw, documentAdjustments({ ...doc, filter: { id: "mono-contrast", strength: 100 } }));
  assert.ok(Math.abs(bw.data[0] - bw.data[1]) <= 1 && Math.abs(bw.data[1] - bw.data[2]) <= 1);
});

test("histogram counts channels and luminance, skips transparent pixels and samples large images", () => {
  const image = solid(4, 1, [255, 0, 0]);
  image.data.set([0, 0, 255, 255], 4);
  image.data.set([9, 9, 9, 0], 8);
  const h = computeHistogram(image);
  assert.equal(h.count, 3);
  assert.equal(h.r[255], 2);
  assert.equal(h.b[255], 1);
  assert.equal(h.l[54], 2, "pure red luminance");
  assert.equal(h.r[9], 0, "transparent pixel ignored");
  const big = computeHistogram(solid(1000, 1000, [10, 20, 30]), 10_000);
  assert.ok(big.count <= 10_000 && big.count >= 9_000);
  assert.equal(big.g[20], big.count);
});

test("annotations normalize, map through orientation/crop/scale and draw strokes, arrow heads and shapes", () => {
  assert.deepEqual(ANNOTATION_TOOLS.map((t) => t.id), ["brush", "line", "arrow", "rect", "ellipse"]);
  const n = normalizeAnnotation({ kind: "nope", points: [[1, 2], ["x", 3], [4, 5]], color: "#ABCDEF", width: 9999, opacity: 0 });
  assert.equal(n.kind, "brush");
  assert.deepEqual(n.points, [[1, 2], [4, 5]]);
  assert.equal(n.color, "#abcdef");
  assert.equal(n.width, 400);
  assert.equal(n.opacity, 0.05);
  assert.equal(normalizeAnnotation({ kind: "line", points: [[0, 0], [1, 1], [2, 2]] }).points.length, 2);
  assert.ok(!isDrawableAnnotation({ kind: "rect", points: [[1, 1], [1, 30]] }));
  assert.ok(!isDrawableAnnotation({ kind: "arrow", points: [[1, 1]] }));
  assert.ok(isDrawableAnnotation({ kind: "brush", points: [[1, 1]] }));
  const [w1, w2] = arrowHeadPoints([0, 0], [100, 0], 5);
  assert.ok(w1[0] < 100 && w2[0] < 100 && w1[1] * w2[1] < 0, "wings sit behind the tip on both sides");
  assert.equal(defaultAnnotationWidth(832, 1216), 5);
  const calls = [];
  const rec = (name) => (...args) => calls.push([name, ...args]);
  const ctx = { save: rec("save"), restore: rec("restore"), setTransform: rec("setTransform"), beginPath: rec("beginPath"), moveTo: rec("moveTo"), lineTo: rec("lineTo"), stroke: rec("stroke"), fill: rec("fill"), closePath: rec("closePath"), rect: rec("rect"), ellipse: rec("ellipse"), arc: rec("arc") };
  const matrix = viewMatrix(400, 300, { rotation: 90, crop: { x: 10, y: 0, width: 200, height: 300 } }, { scale: 0.5 });
  drawAnnotations(ctx, [
    normalizeAnnotation({ kind: "arrow", points: [[0, 0], [50, 0]], width: 4 }),
    normalizeAnnotation({ kind: "rect", points: [[30, 40], [10, 10]] }),
    normalizeAnnotation({ kind: "ellipse", points: [[0, 0], [20, 10]] }),
    normalizeAnnotation({ kind: "line", points: [[5, 5]] }),
  ], matrix);
  assert.deepEqual(calls.find((c) => c[0] === "setTransform").slice(1), matrix, "drawn in source coordinates through the view matrix");
  assert.equal(calls.filter((c) => c[0] === "fill").length, 1, "one arrow head");
  assert.deepEqual(calls.find((c) => c[0] === "rect").slice(1), [10, 10, 20, 30]);
  assert.deepEqual(calls.find((c) => c[0] === "ellipse").slice(1, 5), [10, 5, 10, 5]);
  assert.equal(calls.filter((c) => c[0] === "stroke").length, 3, "the single-point line is skipped");
  const doc = createPhotoDocument({ width: 10, height: 10 });
  assert.deepEqual(doc.annotations, []);
  assert.ok(!isPristineDocument({ ...doc, annotations: [n] }));
});

/* ------------------------------ #34：重绘预设、提示词合并、蒙版后处理、增强尺寸 ------------------------------ */

test("inpaint presets merge tags without duplicating or deleting the user's own words", () => {
  assert.deepEqual(INPAINT_PRESETS.map((p) => p.id), ["hands", "feet", "face", "detail", "clean"]);
  for (const preset of INPAINT_PRESETS) assert.ok(preset.strength > 0 && preset.strength < 1 && preset.positive && preset.negative);
  assert.deepEqual(splitPromptTags(" a, b ,\n c，d,,"), ["a", "b", "c", "d"]);
  const user = "1girl, Detailed Hands, {smile}";
  const hands = INPAINT_PRESETS[0];
  const added = presetAddedTags(user, hands, "positive");
  assert.ok(!added.some((t) => t.toLowerCase() === "detailed hands"), "already present words are not counted as added");
  const appended = mergePromptTags(user, splitPromptTags(hands.positive));
  assert.ok(appended.startsWith("1girl, Detailed Hands, {smile}, "));
  assert.equal(appended.split(", ").filter((t) => t.toLowerCase() === "detailed hands").length, 1);
  // Replace mode removes only what the previous preset actually added; the user's "Detailed Hands" stays.
  const feet = INPAINT_PRESETS[1];
  const swapped = mergePromptTags(appended, splitPromptTags(feet.positive), added);
  assert.ok(swapped.includes("Detailed Hands") && swapped.includes("{smile}") && swapped.includes("detailed feet"));
  assert.ok(!swapped.includes("five fingers"));
  assert.equal(mergePromptTags("", "a, b, A"), "a, b");
  assert.equal(mergePromptTags("x, y", [], "x"), "y");
  // Appending never reformats the user's own separators, weights or line breaks.
  assert.equal(mergePromptTags("1girl，{smile}\nsky,", "bad hands"), "1girl，{smile}\nsky, bad hands");
  assert.equal(mergePromptTags("1girl，five fingers\nsky", [], ["five fingers"]), "1girl，sky");
  assert.equal(mergePromptTags("same", "same"), "same");
});

test("mask post-processing binarizes, grows and feathers into an opaque gray mask", () => {
  const make = () => {
    const image = solid(21, 21, [0, 0, 0, 255]);
    image.data.set([255, 255, 255, 255], (10 * 21 + 10) * 4);
    image.data.set([200, 200, 200, 0], (0 * 21 + 0) * 4); // transparent white counts as keep
    return image;
  };
  const plain = processMask(make());
  assert.equal(px(plain, 10, 10)[0], 255);
  assert.equal(px(plain, 0, 0).join(), "0,0,0,255");
  assert.equal(px(plain, 11, 10)[0], 0);
  const grown = processMask(make(), { grow: 3 });
  assert.equal(px(grown, 13, 13)[0], 255);
  assert.equal(px(grown, 14, 10)[0], 0);
  const soft = processMask(make(), { grow: 6, feather: 6 });
  const edge = px(soft, 17, 10)[0];
  assert.ok(edge > 0 && edge < 255, `feathered edge is gray: ${edge}`);
  assert.ok(px(soft, 10, 10)[0] > 240);
  assert.ok(px(soft, 20, 10)[0] < 40);
  assert.ok(soft.data.every((v, i) => i % 4 !== 3 || v === 255));
});

test("enhance targets snap to 64, stay within 4096 and flag the Opus free-area threshold", () => {
  assert.deepEqual(ENHANCE_SCALES, [1, 1.25, 1.5, 2]);
  assert.deepEqual(ENHANCE_TIERS.map((t) => t.id), ["light", "hd", "refine", "deep", "custom"]);
  assert.deepEqual(enhanceTarget(832, 1216, 1), { width: 832, height: 1216, area: 1011712, opusFreeArea: true, limited: false });
  const hd = enhanceTarget(832, 1216, 1.5);
  assert.deepEqual([hd.width, hd.height, hd.opusFreeArea], [1280, 1856, false], "1248 / 1824 tie up to the next 64");
  assert.equal(hd.width % 64 + hd.height % 64, 0);
  const odd = enhanceTarget(801, 600, 1.25);
  assert.deepEqual([odd.width, odd.height], [1024, 768]);
  const huge = enhanceTarget(3000, 2000, 2);
  assert.ok(huge.limited && huge.width === 4096 && huge.height <= 4096);
  assert.equal(OPUS_FREE_AREA, 1048576);
  assert.ok(enhanceTarget(1024, 1024, 1).opusFreeArea);
  assert.ok(!enhanceTarget(1088, 1024, 1).opusFreeArea);
});

/* ------------------------------ Camera Raw 调色套件 ------------------------------ */

test("whites, blacks, vibrance and dehaze move target tones while keeping alpha untouched", () => {
  const bright = [225, 225, 225, 190];
  const dark = [35, 35, 35, 190];
  assert.ok(adjusted(bright, { whites: 80 })[0] > 225);
  assert.ok(adjusted(bright, { whites: -80 })[0] < 225);
  assert.ok(adjusted(dark, { blacks: 80 })[0] > 35);
  assert.ok(adjusted(dark, { blacks: -80 })[0] < 35);
  assert.equal(adjusted(dark, { whites: 80 })[0], 35, "whites does not shift deep darks");
  assert.equal(adjusted(bright, { blacks: -80 })[0], 225, "blacks does not shift bright whites");
  const mutedBlue = [100, 115, 145, 210];
  const vibUp = adjusted(mutedBlue, { vibrance: 80 });
  assert.ok(vibUp[2] - vibUp[0] > mutedBlue[2] - mutedBlue[0], `vibrance lifts muted chroma: ${vibUp}`);
  assert.equal(vibUp[3], 210);
  const hazy = [70, 72, 75, 220];
  const cleared = adjusted(hazy, { dehaze: 75 });
  assert.ok(cleared[0] < hazy[0], `positive dehaze deepens hazy black floor: ${cleared}`);
  const fogged = adjusted(hazy, { dehaze: -75 });
  assert.ok(fogged[0] > hazy[0], `negative dehaze lifts hazy floor: ${fogged}`);
  assert.equal(cleared[3], 220);
});

test("tone curve builds monotone 256-entry LUT and composites per-channel without overshoot", () => {
  assert.equal(CURVE_CHANNELS.length, 4);
  const id = buildCurveLut([[0, 0], [255, 255]]);
  for (let i = 0; i < 256; i++) assert.equal(id[i], i);
  const lifted = buildCurveLut([[0, 0], [128, 172], [255, 255]]);
  assert.equal(lifted[0], 0);
  assert.equal(lifted[128], 172);
  assert.equal(lifted[255], 255);
  for (let i = 1; i < 256; i++) assert.ok(lifted[i] >= lifted[i - 1], `monotone at ${i}: ${lifted[i - 1]} -> ${lifted[i]}`);
  assert.deepEqual(normalizeCurvePoints([[200, 220], [0, 0], [255, 255]]), [[0, 0], [200, 220], [255, 255]]);
  const img = solid(2, 2, [128, 128, 128, 180]);
  applyAdjustments(img, DEFAULT_ADJUSTMENTS, { grading: { curve: { r: [[0, 0], [128, 200], [255, 255]] } } });
  assert.equal(px(img, 0, 0)[0], 200);
  assert.equal(px(img, 0, 0)[1], 128);
  assert.equal(px(img, 0, 0)[2], 128);
  assert.equal(px(img, 0, 0)[3], 180);
});

test("8-band HSL shifts targeted hue range without disturbing opposite hues or neutral grays", () => {
  assert.equal(HSL_BANDS.length, 8);
  const hsl = { red: { h: 0, s: -100, l: 0 } };
  const redImg = solid(2, 2, [220, 40, 40, 255]);
  applyAdjustments(redImg, DEFAULT_ADJUSTMENTS, { grading: { hsl } });
  const rPx = px(redImg, 0, 0);
  assert.ok(Math.abs(rPx[0] - rPx[1]) <= 2, `red desaturated: ${rPx}`);
  const blueImg = solid(2, 2, [40, 40, 220, 255]);
  applyAdjustments(blueImg, DEFAULT_ADJUSTMENTS, { grading: { hsl } });
  assert.deepEqual(px(blueImg, 0, 0), [40, 40, 220, 255], "pure blue unaffected by red band");
  const grayImg = solid(2, 2, [120, 120, 120, 255]);
  applyAdjustments(grayImg, DEFAULT_ADJUSTMENTS, { grading: { hsl: { orange: { h: 100, s: 100, l: 50 } } } });
  assert.deepEqual(px(grayImg, 0, 0), [120, 120, 120, 255], "neutral gray unaffected by HSL");
});

test("split toning tints highlights and shadows independently and tracks pristine document state", () => {
  const splitTone = { highlightHue: 45, highlightSat: 70, shadowHue: 220, shadowSat: 70, balance: 0 };
  const hi = solid(2, 2, [215, 215, 215, 255]);
  const sh = solid(2, 2, [55, 55, 55, 255]);
  applyAdjustments(hi, DEFAULT_ADJUSTMENTS, { grading: { splitTone } });
  applyAdjustments(sh, DEFAULT_ADJUSTMENTS, { grading: { splitTone } });
  assert.ok(px(hi, 0, 0)[0] > px(hi, 0, 0)[2], `warm highlight tint: ${px(hi, 0, 0)}`);
  assert.ok(px(sh, 0, 0)[2] > px(sh, 0, 0)[0], `cool shadow tint: ${px(sh, 0, 0)}`);
  assert.ok(isNeutralGrading(DEFAULT_GRADING));
  assert.equal(gradingKey(DEFAULT_GRADING), "0");
  const doc = createPhotoDocument({ width: 16, height: 16 });
  assert.ok(isPristineDocument(doc));
  const edited = { ...doc, grading: normalizeGrading({ splitTone }) };
  assert.ok(!isPristineDocument(edited));
  assert.notEqual(gradingKey(edited.grading), "0");
});

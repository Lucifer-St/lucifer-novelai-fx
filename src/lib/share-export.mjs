import { unzipSync, zipSync } from "fflate";
import { readStealthMetadata } from "./metadata.mjs";
import { pngChunkTypes, stripStealthBits } from "./photo-editor-engine.mjs";

const MAX_PIXELS = 32_000_000;
const MAX_IMAGES = 40;
const MAX_BYTES = 160 * 1024 * 1024;
const PNG = "image/png";
const ZIP = "application/zip";

function checkSize(width, height) {
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1) {
    throw Error("图片尺寸无效。");
  }
  if (width * height > MAX_PIXELS) {
    throw Error("单张超过 3200 万像素。请先裁剪或用本地工具缩小图片，再导出分享副本。");
  }
}

// Only accept plain, non-animated PNGs produced by our canvas encoder.
// In particular, reject unknown ancillary chunks, EXIF, XMP and trailing data.
export function checkSharePng(bytes, width, height) {
  const types = pngChunkTypes(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (types?.[0] !== "IHDR" || types.at(-1) !== "IEND" || !types.includes("IDAT") ||
      bytes.length < 45 || view.getUint32(8) !== 13 ||
      view.getUint32(16) !== width || view.getUint32(20) !== height) {
    throw Error("分享副本的 PNG 格式或尺寸检查失败。");
  }
  const lengths = { sBIT: bytes[25] === 6 ? 4 : 3, sRGB: 1, gAMA: 4, cHRM: 32, pHYs: 9 };
  let offset = 8;
  for (const [index, type] of types.entries()) {
    const length = view.getUint32(offset);
    if (index && type !== "IDAT" && !(type === "IEND" && length === 0 && index === types.length - 1) &&
        lengths[type] !== length) {
      throw Error("分享副本含有元数据或未知 PNG 数据块。");
    }
    offset += length + 12;
  }
  if (offset !== bytes.length) throw Error("分享副本的 PNG 数据不完整或有额外内容。");
}

// Check the decoded file, including every alpha value. Canvas round-trips can
// round RGB on translucent edges, so compare the visible (premultiplied) colour.
export function checkSharePixels(expected, actual) {
  const { width, height, data } = actual;
  if (expected.width !== width || expected.height !== height || data.length !== expected.data.length) {
    throw Error("分享副本回读尺寸不符。");
  }
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];
    if (alpha !== expected.data[i + 3]) throw Error("分享副本的透明度检查失败。");
    for (let c = i; c < i + 3; c++) {
      if (Math.abs(data[c] - expected.data[c]) * alpha > 255) throw Error("分享副本的颜色检查失败。");
    }
  }
  if (readStealthMetadata(new Uint8Array(data.buffer, data.byteOffset, data.length), width, height)) {
    throw Error("分享副本仍含隐写信息。");
  }
}

async function readOriginal(item, signal) {
  if (!item?.url) throw Error("所选原图不可用。");
  const url = new URL(item.url, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/results/")) {
    throw Error("只能从本机读取成图原件。");
  }
  const response = await fetch(url, { signal, redirect: "error" });
  if (!response.ok) throw Error("原始图片不可读取。");
  return response.blob();
}

async function drawBitmap(canvas, blob, signal) {
  const bitmap = await createImageBitmap(blob);
  try {
    signal?.throwIfAborted();
    checkSize(bitmap.width, bitmap.height);
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d", { willReadFrequently: true }).drawImage(bitmap, 0, 0);
  } finally {
    bitmap.close();
  }
}

function thumbnail(canvas) {
  const small = document.createElement("canvas");
  const scale = Math.min(1, 280 / Math.max(canvas.width, canvas.height));
  small.width = Math.max(1, Math.round(canvas.width * scale));
  small.height = Math.max(1, Math.round(canvas.height * scale));
  small.getContext("2d").drawImage(canvas, 0, 0, small.width, small.height);
  return small.toDataURL(PNG);
}

async function cleanImage(item, signal, preview = false) {
  const canvas = document.createElement("canvas");
  try {
    signal?.throwIfAborted();
    if (item.render) {
      // The editor renders the final crop, mosaic, annotations and text here.
      checkSize(item.width, item.height);
      item.render(canvas);
    } else {
      const original = await readOriginal(item, signal);
      const header = new DataView(await original.slice(0, 24).arrayBuffer());
      if (header.byteLength === 24 && header.getUint32(0) === 0x89504e47) {
        checkSize(header.getUint32(16), header.getUint32(20));
      }
      await drawBitmap(canvas, original, signal);
    }
    const { width, height } = canvas;
    checkSize(width, height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const pixels = stripStealthBits(ctx.getImageData(0, 0, width, height));
    ctx.putImageData(pixels, 0, 0);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, PNG));
    if (blob?.type !== PNG) throw Error("浏览器无法生成 PNG 分享副本。");
    signal?.throwIfAborted();
    checkSharePng(new Uint8Array(await blob.arrayBuffer()), width, height);
    await drawBitmap(canvas, blob, signal);
    checkSharePixels(pixels, ctx.getImageData(0, 0, canvas.width, canvas.height));
    return { blob, width, height, thumbnail: preview ? thumbnail(canvas) : null };
  } finally {
    canvas.width = canvas.height = 0;
  }
}

// The gallery's existing backup can explicitly retain original bytes. The
// public copy path below never takes a keep flag, even on errors.
export async function exportImage(item, keep) {
  return keep === true ? readOriginal(item) : (await cleanImage(item)).blob;
}

function entryName(index) {
  return `image-${String(index + 1).padStart(3, "0")}.png`;
}

export function checkShareZip(bytes, images) {
  // fflate's directory reader alone cannot see a different local filename.
  // Require stored files with no comments/extra fields and compare in place.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  let count = 0, offset = 0, expectedLength = 22;
  unzipSync(bytes, {
    filter({ name, originalSize, size, compression }) {
      const image = images[count];
      if (name !== entryName(count) || originalSize !== image?.length || size !== originalSize || compression !== 0 ||
          view.getUint32(offset, true) !== 0x04034b50 || view.getUint16(offset + 26, true) !== name.length ||
          view.getUint16(offset + 28, true) || new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + name.length)) !== name) {
        throw Error("分享包文件清单检查失败。");
      }
      offset += 30 + name.length;
      for (let i = 0; i < image.length; i++) {
        if (bytes[offset + i] !== image[i]) throw Error("分享包图片回读不符。");
      }
      offset += size;
      expectedLength += 30 + 46 + name.length * 2 + size;
      count++;
      return false;
    },
  });
  if (count !== images.length || !count || bytes.length !== expectedLength) throw Error("分享包图片数量或长度不符。");
}

/** One item → PNG. An ordered list, even of one item → images-only ZIP. */
export async function prepareShareExport(targets, { signal, onProgress } = {}) {
  const batch = Array.isArray(targets);
  const items = batch ? targets : [targets];
  if (!items.length) throw Error("请选择要分享的图片。");
  if (items.length > MAX_IMAGES) throw Error("单次最多导出 40 张，请分批选择。");
  const previews = [], images = [];
  let total = 0;
  for (const [index, item] of items.entries()) {
    const { blob, width, height, thumbnail } = await cleanImage(item, signal, batch);
    signal?.throwIfAborted();
    const name = batch ? entryName(index) : "image.png";
    previews.push({ name, width, height, thumbnail });
    if (!batch) return { file: new File([blob], name, { type: PNG }), previews };
    total += blob.size;
    if (total > MAX_BYTES) throw Error("分享包超过 160 MiB，请分批导出。");
    images.push(new Uint8Array(await blob.arrayBuffer()));
    onProgress?.(index + 1, items.length);
  }
  signal?.throwIfAborted();
  const entries = Object.fromEntries(images.map((bytes, index) => [entryName(index), bytes]));
  const bytes = zipSync(entries, { level: 0, mtime: new Date(1980, 0, 1) });
  checkShareZip(bytes, images);
  return { file: new File([bytes], "images.zip", { type: ZIP }), previews };
}

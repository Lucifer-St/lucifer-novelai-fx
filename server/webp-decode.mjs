import { readFile } from 'node:fs/promises';

let decoder;
async function loadDecoder() {
  // The portable server runs without node_modules or a network fetch.
  const bytes = typeof __FX_WEBP_WASM__ === 'string'
    ? Buffer.from(__FX_WEBP_WASM__, 'base64')
    : await readFile(new URL(import.meta.resolve('@jsquash/webp/codec/dec/webp_dec.wasm')));
  const { default: decode, init } = await import('@jsquash/webp/decode.js');
  await init(await WebAssembly.compile(bytes));
  return decode;
}

export async function decodeWebpPixels(bytes, width, height) {
  const decode = await (decoder ??= loadDecoder());
  const image = await decode(bytes);
  if (image.width !== width || image.height !== height || image.data.length !== width * height * 4) {
    throw new Error('WebP 回图尺寸与预期不符');
  }
  return Buffer.from(image.data);
}

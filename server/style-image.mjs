import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { FeatureError } from './local-store.mjs';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_REDIRECTS = 2;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];
let active = 0;

// Public unicast only. Also exclude special-purpose anycast, transition
// networks, documentation prefixes and the Azure platform virtual address.
const special = new BlockList();
for (const range of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '168.63.129.16/32',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
  '192.31.196.0/24', '192.52.193.0/24', '192.88.99.0/24', '192.168.0.0/16',
  '192.175.48.0/24', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24',
  '224.0.0.0/4', '240.0.0.0/4', '2001::/23', '2001:db8::/32', '2002::/16',
  '2620:4f:8000::/48', '3fff::/20',
]) {
  const [address, prefix] = range.split('/');
  special.addSubnet(address, Number(prefix), isIP(address) === 4 ? 'ipv4' : 'ipv6');
}
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');

function isPublic({ address, family }) {
  if (!address || address.includes('%') || isIP(address) !== family) return false;
  if (family === 4) return !special.check(address, 'ipv4');
  return family === 6 && globalV6.check(address, 'ipv6') && !special.check(address, 'ipv6');
}

const invalidUrl = () => new FeatureError('请使用不含账号密码的公网 HTTPS 图片直链。', 'style_image_url');
const invalidImage = () => new FeatureError('该链接未返回有效的 PNG、JPEG 或 WebP 图片。', 'style_image_format', 415);
const tooLarge = () => new FeatureError('直链图片不能超过 20 MiB。', 'style_image_size', 413);

function parseLink(value, base) {
  if (typeof value !== 'string' || !value.trim() || value.length > 8192 || /[\x00-\x1f\\]/.test(value)) throw invalidUrl();
  let url;
  try { url = new URL(value, base); } catch { throw invalidUrl(); }
  if (url.protocol !== 'https:' || url.port || url.username || url.password || url.href.length > 8192) throw invalidUrl();
  url.hash = '';
  return url;
}

async function resolveTarget(url, lookupImpl) {
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const family = isIP(host);
  if (!family && (!host.includes('.') || /(?:^|\.)(?:localhost|local|internal|lan|home\.arpa|onion|invalid|test)$/i.test(host))) {
    throw invalidUrl();
  }
  // The final dot avoids the machine's DNS search suffix. Reject mixed
  // public/private answers instead of relying on address order.
  const answers = family ? [{ address: host, family }] : await lookupImpl(host + '.', { all: true });
  if (!answers.length || !answers.every(isPublic)) throw invalidUrl();
  return answers.find(item => item.family === 4) || answers[0];
}

function requestImage(url, target, signal, getImpl) {
  // Preserve the certificate name and Host while pinning the actual socket
  // to the vetted IP. No shared connection, credentials, proxy or retries.
  return new Promise((resolve, reject) => {
    getImpl(url, {
      signal, agent: false, rejectUnauthorized: true, autoSelectFamily: false,
      family: target.family,
      lookup: (_host, options, done) => {
        if (options.all) done(null, [target]);
        else done(null, target.address, target.family);
      },
      headers: { Accept: ACCEPTED.join(', '), 'Accept-Encoding': 'identity' },
    }, resolve).once('error', reject);
  });
}

function checkDimensions(width, height) {
  if (!width || !height) throw invalidImage();
  if (width * height > 64_000_000) throw new FeatureError('图片超过 6400 万像素。', 'style_image_dimensions', 413);
}

// Check the actual raster envelope and dimensions before handing the
// original bytes (including embedded prompts) to the browser decoder.
function validateRaster(bytes, mime) {
  if (mime === 'image/png' && bytes.length >= 57 &&
      bytes.subarray(0, 16).equals(Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')) &&
      bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082', 'hex'))) {
    checkDimensions(bytes.readUInt32BE(16), bytes.readUInt32BE(20));
    for (let at = 33; at + 12 <= bytes.length - 12;) {
      const length = bytes.readUInt32BE(at);
      if (at + 12 + length > bytes.length - 12) throw invalidImage();
      if (length && bytes.toString('latin1', at + 4, at + 8) === 'IDAT') return;
      at += 12 + length;
    }
  }
  if (mime === 'image/jpeg' && bytes.length > 16 && bytes.readUInt16BE(0) === 0xffd8 &&
      bytes.readUInt16BE(bytes.length - 2) === 0xffd9) {
    let frame = false;
    for (let at = 2; at + 4 < bytes.length && bytes[at] === 0xff;) {
      const marker = bytes[at + 1];
      if (marker === 0xff) { at++; continue; }
      const length = bytes.readUInt16BE(at + 2);
      if (length < 2 || at + length + 2 > bytes.length - 2) throw invalidImage();
      if ([0xc0, 0xc1, 0xc2].includes(marker) && length >= 8) {
        checkDimensions(bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5));
        frame = true;
      }
      if (marker === 0xda && frame) return;
      at += length + 2;
    }
  }
  if (mime === 'image/webp' && bytes.length >= 26 && bytes.toString('latin1', 0, 4) === 'RIFF' &&
      bytes.toString('latin1', 8, 12) === 'WEBP' && bytes.readUInt32LE(4) + 8 === bytes.length) {
    for (let at = 12; at + 8 <= bytes.length;) {
      const chunk = bytes.toString('latin1', at, at + 4);
      const length = bytes.readUInt32LE(at + 4);
      const data = at + 8;
      if (data + length > bytes.length) throw invalidImage();
      if (chunk === 'VP8X' && length === 10) {
        checkDimensions(1 + bytes.readUIntLE(data + 4, 3), 1 + bytes.readUIntLE(data + 7, 3));
      }
      if (chunk === 'VP8 ' && length > 10 && bytes.readUIntBE(data + 3, 3) === 0x9d012a) {
        return checkDimensions(bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff);
      }
      if (chunk === 'VP8L' && length > 5 && bytes[data] === 0x2f) {
        const size = bytes.readUInt32LE(data + 1);
        return checkDimensions(1 + (size & 0x3fff), 1 + ((size >>> 14) & 0x3fff));
      }
      at = data + length + (length & 1);
    }
  }
  throw invalidImage();
}

async function readImage(response) {
  const declared = response.headers['content-length'];
  if (Number(declared) > MAX_BYTES) throw tooLarge();
  const mime = (response.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  if (!ACCEPTED.includes(mime) || (response.headers['content-encoding'] || 'identity') !== 'identity') throw invalidImage();
  const chunks = [];
  let total = 0;
  for await (const chunk of response) {
    total += chunk.length;
    if (total > MAX_BYTES) throw tooLarge();
    chunks.push(chunk);
  }
  if (declared !== undefined && total !== Number(declared)) throw invalidImage();
  const bytes = Buffer.concat(chunks, total);
  validateRaster(bytes, mime);
  return { bytes, mime };
}

async function download(value, signal, lookupImpl, getImpl) {
  let url = parseLink(value);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    signal.throwIfAborted();
    const target = await resolveTarget(url, lookupImpl);
    signal.throwIfAborted();
    const response = await requestImage(url, target, signal, getImpl);
    try {
      if (REDIRECTS.has(response.statusCode)) {
        url = parseLink(response.headers.location, url);
        continue;
      }
      if (response.statusCode !== 200) throw new FeatureError('图片站拒绝访问或图片不可用，请复制原图后粘贴。', 'style_image_http', 502);
      return await readImage(response);
    } finally {
      response.destroy();
    }
  }
  throw new FeatureError('图片链接跳转过多，请直接复制原图。', 'style_image_redirect', 502);
}

export async function fetchStyleImage(value, { signal, lookupImpl = lookup, getImpl = get, timeoutMs = 15_000 } = {}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  // System DNS does not accept AbortSignal. Bound the entire operation and
  // check again after lookup, so a delayed answer cannot initiate a request.
  let onAbort;
  const aborted = new Promise((_, reject) => {
    onAbort = () => reject(stop.reason);
    stop.addEventListener('abort', onAbort, { once: true });
  });
  try {
    return await Promise.race([download(value, stop, lookupImpl, getImpl), aborted]);
  } catch (error) {
    if (error instanceof FeatureError) throw error;
    if (timeout.aborted) throw new FeatureError('图片加载超时，请复制原图后粘贴。', 'style_image_timeout', 504);
    throw new FeatureError('无法读取图片链接，请确认可公开访问或直接粘贴图片。', 'style_image_network', 502);
  } finally {
    stop.removeEventListener('abort', onAbort);
  }
}

export async function serveStyleImage(req, res, { port, readJson, fetchImage = fetchStyleImage }) {
  if (!['http://127.0.0.1:' + port, 'http://localhost:' + port].includes(req.headers.origin) ||
      req.headers['x-fx-action'] !== 'style-image') {
    throw new FeatureError('请从本机工作台粘贴图片链接。', 'style_image_forbidden', 403);
  }
  const body = await readJson(req, 16 * 1024);
  if (Object.keys(body).length !== 1 || typeof body.url !== 'string') throw invalidUrl();
  if (active >= 3) throw new FeatureError('正在读取其他图片，请稍后再试。', 'style_image_busy', 429);
  if (res.destroyed) return;
  const controller = new AbortController();
  const onClose = () => controller.abort();
  res.once('close', onClose);
  active++;
  try {
    const { bytes, mime } = await fetchImage(body.url, { signal: controller.signal });
    if (res.destroyed) return;
    res.writeHead(200, {
      'Content-Type': mime, 'Content-Length': bytes.length,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    });
    res.end(bytes);
  } finally {
    active--;
    res.off('close', onClose);
  }
}

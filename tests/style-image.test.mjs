import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { setTimeout as delay } from 'node:timers/promises';
import { fetchStyleImage, serveStyleImage } from '../server/style-image.mjs';

const link = 'https://art.example/original?signature=example#unused';
const address4 = { family: 4, address: '93.184.216.34' };
const address6 = { family: 6, address: '2606:4700:4700::1111' };
// One opaque black pixel, encoded independently in each supported format.
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAABHNCSVQICAgIfAhkiAAAAAFzUkdCAK7OHOkAAAANSURBVAiZY2BgYPgPAAEEAQB9ssjfAAAAAElFTkSuQmCC', 'base64');
const jpg = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/2wBDAQMDAwQDBAgEBAgQCwkLEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBD/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z', 'base64');
const webp = Buffer.from('UklGRiYAAABXRUJQVlA4IBoAAAAwAQCdASoBAAEAAIAOJaQAA3AA/v9gGAAAAA==', 'base64');

function fixture(responses = [], addresses = [[address4]]) {
  const queries = [], calls = [];
  const transport = {
    async lookupImpl(host, options) {
      queries.push({ host, options });
      return addresses[queries.length - 1] || [];
    },
    getImpl(url, options, callback) {
      const next = responses[calls.length];
      if (!next) throw new Error('unexpected request');
      const { statusCode = 200, headers = {}, chunks = [png] } = next;
      const response = Object.assign(Readable.from(chunks), { statusCode, headers: { 'content-type': 'image/png', ...headers } });
      calls.push({ url, options, response });
      callback(response);
      return new EventEmitter();
    },
  };
  return { queries, calls, transport };
}

test('pins the validated IP while retaining the HTTPS authority, query, MIME and exact image bytes', async () => {
  for (const [mime, bytes] of [['image/png', png], ['image/jpeg', jpg], ['image/webp', webp]]) {
    const { queries, calls, transport } = fixture([{
      chunks: [bytes.subarray(0, 10), bytes.subarray(10)],
      headers: { 'content-type': mime + '; charset=binary', 'content-length': String(bytes.length) },
    }], [[address6, address4]]);
    const result = await fetchStyleImage(link, transport);
    assert.deepEqual(result, { bytes, mime });
    assert.deepEqual(queries, [{ host: 'art.example.', options: { all: true } }]);
    const { url, options } = calls[0];
    assert.equal(url.href, link.split('#')[0]);
    assert.deepEqual(Object.keys(options.headers), ['Accept', 'Accept-Encoding']);
    assert.equal(options.agent, false);
    assert.equal(options.rejectUnauthorized, true);
    assert.equal(options.autoSelectFamily, false);
    options.lookup('art.example', {}, (error, address, family) => {
      assert.equal(error, null);
      assert.deepEqual({ address, family }, address4);
    });
    assert.equal(queries.length, 1);
  }
});

test('rejects non-HTTPS, credentials, local names, private and special IPv4/IPv6 literals before DNS or HTTP', async () => {
  const { queries, calls, transport } = fixture([{}]);
  for (const raw of [
    'file:///a', 'http://art.example/foo', 'https://art.example:8443/a', 'https://user:pass@art.example/',
    'https://printer', 'https://a.localhost.', 'https://host.lan', 'https://host.home.arpa',
    ...['0', '10.0.0.2', '100.64.0.1', '127.1', '2130706433', '0x7f000001', '0177.0.0.1',
      '168.63.129.16', '169.254.169.254', '172.31.0.1', '192.0.2.1', '192.168.1.1', '198.19.0.1',
      '198.51.100.1', '203.0.113.2', '224.0.0.1', '255.255.255.255', '[::]', '[::1]', '[fc00::1]',
      '[fe80::1]', '[ff02::1]', '[::ffff:10.0.0.1]', '[::127.0.0.1]', '[64:ff9b::1]', '[2001::1]',
      '[2001:db8::1]', '[2002:7f00:1::1]', '[3fff::1]'].map(ip => 'https://' + ip + '/a.png'),
  ]) await assert.rejects(fetchStyleImage(raw, transport), { code: 'style_image_url' }, raw);
  assert.deepEqual([queries.length, calls.length], [0, 0]);
});

test('checks every DNS answer and repeats the check even on same-host redirects', async () => {
  const { calls, queries, transport } = fixture([{ statusCode: 302, headers: { location: '/redirect' } }, {}],
    [[address4], [address6, { family: 4, address: '127.0.0.1' }]]);
  await assert.rejects(fetchStyleImage(link, transport), { code: 'style_image_url' });
  assert.deepEqual([queries.length, calls.length], [2, 1]);
  assert.ok(calls[0].response.destroyed);
});

test('redirects revalidate HTTPS and port, resolve cross-host names independently and stop at the hop limit', async () => {
  const redirect = location => ({ statusCode: 307, headers: { location } });
  for (const location of ['file:///etc', 'http://cdn.example/', 'https://cdn.example:8080/', '//10.0.0.1/x', '//user@cdn.example/']) {
    const { transport, calls } = fixture([redirect(location), {}], [[address4], [address6]]);
    await assert.rejects(fetchStyleImage(link, transport), { code: 'style_image_url' });
    assert.equal(calls.length, 1);
  }
  const { transport, calls, queries } = fixture([redirect('//cdn.example/a'), redirect('/b'), {}], [[address4], [address6], [address6]]);
  await fetchStyleImage(link, transport);
  assert.equal(calls[2].url.href, 'https://cdn.example/b');
  assert.equal(calls[2].options.family, 6);
  assert.deepEqual(queries.map(item => item.host), ['art.example.', 'cdn.example.', 'cdn.example.']);
  const loop = fixture(Array(5).fill(redirect('/repeat')), Array(5).fill([address4]));
  await assert.rejects(fetchStyleImage(link, loop.transport), { code: 'style_image_redirect' });
  assert.equal(loop.calls.length, 3);
});

test('rejects mislabeled, unsupported, truncated, compressed, oversized and over-resolution responses', async () => {
  const huge = Buffer.from(png);
  huge.writeUInt32BE(64_000_001, 16);
  for (const [reply, code] of [
    [{ statusCode: 404 }, 'style_image_http'],
    [{ headers: { 'content-type': 'image/svg+xml' } }, 'style_image_format'],
    [{ chunks: [Buffer.from('<html>not an image</html>')] }, 'style_image_format'],
    [{ chunks: [png.subarray(0, -1)] }, 'style_image_format'],
    [{ chunks: [webp] }, 'style_image_format'],
    [{ headers: { 'content-encoding': 'gzip' } }, 'style_image_format'],
    [{ headers: { 'content-length': '90000000' } }, 'style_image_size'],
    [{ chunks: Array(21).fill(Buffer.alloc(1024 * 1024)) }, 'style_image_size'],
    [{ chunks: [huge] }, 'style_image_dimensions'],
  ]) {
    const { transport, calls } = fixture([reply]);
    await assert.rejects(fetchStyleImage(link, transport), { code });
    assert.ok(calls[0].response.destroyed);
  }
});

test('timeout and cancellation also bound DNS, delayed DNS cannot send, and errors do not leak signed URLs', async () => {
  const { transport, calls } = fixture([{}]);
  const late = delay(25, [address4]);
  transport.lookupImpl = () => late;
  await assert.rejects(fetchStyleImage(link, { ...transport, timeoutMs: 5 }), { code: 'style_image_timeout' });
  const controller = new AbortController();
  const pending = fetchStyleImage(link, { ...transport, signal: controller.signal });
  controller.abort();
  await assert.rejects(pending, { code: 'style_image_network' });
  await late;
  assert.equal(calls.length, 0);
  transport.lookupImpl = () => { throw new Error(link); };
  await assert.rejects(fetchStyleImage(link, transport), error => error.status === 502 && !error.message.includes('signature'));
});

test('POST requires a trusted origin, explicit clipboard action and only a URL; sends no upstream headers or cache', async () => {
  const port = 18623;
  const headers = { origin: 'http://127.0.0.1:' + port, 'x-fx-action': 'style-image' };
  const res = Object.assign(new EventEmitter(), {
    writeHead(status, values) { this.status = status; this.headers = values; },
    end(bytes) { this.bytes = bytes; },
  });
  let calls = 0;
  const context = {
    port,
    readJson: async () => ({ url: link }),
    fetchImage: async url => {
      calls++;
      assert.equal(url, link);
      return { bytes: png, mime: 'image/png' };
    },
  };
  for (const bad of [{}, { origin: headers.origin }, { ...headers, origin: 'https://art.example' }, { ...headers, origin: 'http://localhost:1' }]) {
    await assert.rejects(serveStyleImage({ headers: bad }, res, context), { status: 403 });
  }
  await assert.rejects(serveStyleImage({ headers }, res, {
    ...context, readJson: async () => ({ url: link, headers: {} }),
  }), { status: 400 });
  assert.equal(calls, 0);
  await serveStyleImage({ headers }, res, context);
  assert.equal(calls, 1);
  assert.equal(res.status, 200);
  assert.equal(res.headers['Content-Type'], 'image/png');
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.equal(res.headers['X-Content-Type-Options'], 'nosniff');
  assert.deepEqual(res.bytes, png);
});

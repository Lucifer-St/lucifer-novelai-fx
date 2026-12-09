import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, readdir, rm, mkdir } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { once } from "node:events";
import { createStudioServer, sanitizeEditedFilename } from "../server/index.mjs";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aV1cAAAAASUVORK5CYII=",
  "base64",
);
// Minimal valid JPEG magic + EOI
const JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);
// Minimal valid WebP RIFF header
const WEBP = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x14, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c,
  0x08, 0x00, 0x00, 0x00, 0x2f, 0x00, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
]);
// Valid GIF89a (must be rejected for edited-image endpoint)
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

async function setup(t, options = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), "fx-save-edited-"));
  const dataDir = path.join(root, "data");
  const outputDir = path.join(root, "output");
  const saveDir = path.join(root, "saved");
  const keyPath = path.join(root, "test.key");
  await writeFile(keyPath, "fixture-only-key");
  const server = createStudioServer({
    root,
    dataDir,
    outputDir,
    saveDir,
    keyPath,
    authDir: path.join(root, "auth"),
    fetchImpl: async () => {
      throw new Error("Unexpected upstream request");
    },
    ...options,
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true, maxRetries: 8, retryDelay: 30 });
  });
  const post = (route, body, headers = {}) =>
    fetch(`${base}${route}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: base,
        ...headers,
      },
      body: typeof body === "string" ? body : JSON.stringify(body),
    });
  return { root, dataDir, outputDir, saveDir, base, post };
}

test("sanitizeEditedFilename strips traversal, reserved names, extensions and invalid characters", () => {
  assert.equal(sanitizeEditedFilename("../../etc/passwd.png"), "passwd");
  assert.equal(sanitizeEditedFilename("C:\\Users\\test\\..\\demo:1*2?.webp"), "demo-1-2");
  assert.equal(sanitizeEditedFilename("CON.png"), "edit-CON");
  assert.equal(sanitizeEditedFilename("nul"), "edit-nul");
  assert.equal(sanitizeEditedFilename("...///"), "");
  assert.equal(sanitizeEditedFilename("月夜 角色修图.jpg"), "月夜-角色修图");
});

test("POST /api/save-edited-image saves PNG/JPEG/WebP into saveDir without touching output or history", async (t) => {
  const ctx = await setup(t);
  await mkdir(ctx.outputDir, { recursive: true });
  const originalOutput = path.join(ctx.outputDir, "original-keep.png");
  await writeFile(originalOutput, PNG);

  const statusRes = await (await fetch(`${ctx.base}/api/status`)).json();
  assert.equal(statusRes.saveEditedImage, true);

  const pngRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/png;base64,${PNG.toString("base64")}`,
    filename: "portrait-edited.png",
  });
  assert.equal(pngRes.status, 200);
  const pngData = await pngRes.json();
  assert.equal(pngData.saved, true);
  assert.equal(pngData.savedName, "portrait-edited.png");
  assert.equal(pngData.saveDirectory, ctx.saveDir);
  assert.equal(pngData.savedPath, path.join(ctx.saveDir, "portrait-edited.png"));
  assert.equal(pngData.mime, "image/png");
  assert.equal(pngData.bytes, PNG.length);
  assert.deepEqual(await readFile(pngData.savedPath), PNG);

  // Magic-byte derived extension ignores misleading user extension
  const jpgRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/jpeg;base64,${JPEG.toString("base64")}`,
    filename: "misnamed.png",
  });
  assert.equal(jpgRes.status, 200);
  const jpgData = await jpgRes.json();
  assert.equal(jpgData.savedName, "misnamed.jpg");
  assert.equal(jpgData.mime, "image/jpeg");
  assert.deepEqual(await readFile(jpgData.savedPath), JPEG);

  const webpRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/webp;base64,${WEBP.toString("base64")}`,
  });
  assert.equal(webpRes.status, 200);
  const webpData = await webpRes.json();
  assert.match(webpData.savedName, /^PhotoEdit-.*\.webp$/);
  assert.equal(webpData.mime, "image/webp");
  assert.deepEqual(await readFile(webpData.savedPath), WEBP);

  // Output directory and history remain untouched
  assert.deepEqual(await readdir(ctx.outputDir), ["original-keep.png"]);
  assert.deepEqual(await readFile(originalOutput), PNG);
  const history = await (await fetch(`${ctx.base}/api/history`)).json();
  assert.deepEqual(history.entries, []);
});

test("POST /api/save-edited-image uses exclusive wx writes and never overwrites existing files", async (t) => {
  const ctx = await setup(t);
  await mkdir(ctx.saveDir, { recursive: true });
  const existingPath = path.join(ctx.saveDir, "keep-me.png");
  const sentinel = Buffer.concat([PNG, Buffer.from("SENTINEL")]);
  await writeFile(existingPath, sentinel);

  const results = await Promise.all([
    ctx.post("/api/save-edited-image", {
      dataUrl: `data:image/png;base64,${PNG.toString("base64")}`,
      filename: "keep-me",
    }),
    ctx.post("/api/save-edited-image", {
      dataUrl: `data:image/png;base64,${PNG.toString("base64")}`,
      filename: "keep-me.png",
    }),
    ctx.post("/api/save-edited-image", {
      dataUrl: `data:image/png;base64,${PNG.toString("base64")}`,
      filename: "../../keep-me.png",
    }),
  ]);

  const payloads = await Promise.all(results.map(async (r) => {
    assert.equal(r.status, 200);
    return r.json();
  }));
  const names = new Set(payloads.map((p) => p.savedName));
  assert.equal(names.size, 3);
  assert.ok(!names.has("keep-me.png"));
  assert.ok(names.has("keep-me-2.png"));
  assert.ok(names.has("keep-me-3.png"));
  assert.ok(names.has("keep-me-4.png"));
  // Original file untouched
  assert.deepEqual(await readFile(existingPath), sentinel);
});

test("POST /api/save-edited-image rejects invalid magic bytes, oversized payloads, bad methods and cross-site origins", async (t) => {
  const ctx = await setup(t, { maxEditedImageBytes: 256 });

  // GIF rejected
  const gifRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/png;base64,${GIF.toString("base64")}`,
  });
  assert.equal(gifRes.status, 400);
  assert.equal((await gifRes.json()).error.code, "invalid_image");

  // SVG data URI prefix rejected even with PNG bytes
  const svgRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/svg+xml;base64,${PNG.toString("base64")}`,
  });
  assert.equal(svgRes.status, 400);
  assert.equal((await svgRes.json()).error.code, "invalid_image");

  // Plain text / non-image bytes rejected
  const txtRes = await ctx.post("/api/save-edited-image", {
    dataUrl: Buffer.from("hello world not an image").toString("base64"),
  });
  assert.equal(txtRes.status, 400);
  assert.equal((await txtRes.json()).error.code, "invalid_image");

  // Missing dataUrl rejected
  const emptyRes = await ctx.post("/api/save-edited-image", { filename: "x" });
  assert.equal(emptyRes.status, 400);

  // Oversized image rejected with 413
  const big = Buffer.concat([PNG, Buffer.alloc(400, 0x00)]);
  const bigRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/png;base64,${big.toString("base64")}`,
  });
  assert.equal(bigRes.status, 413);
  assert.equal((await bigRes.json()).error.code, "payload_too_large");

  // GET method rejected with 405
  const getRes = await fetch(`${ctx.base}/api/save-edited-image`, {
    headers: { Origin: ctx.base },
  });
  assert.equal(getRes.status, 405);

  // Cross-origin rejected with 403
  const crossRes = await ctx.post(
    "/api/save-edited-image",
    { dataUrl: `data:image/png;base64,${PNG.toString("base64")}` },
    { Origin: "https://evil.example" },
  );
  assert.equal(crossRes.status, 403);
});

// Share edition: the save directory comes from the user's settings (no fixed saveDir option).
test("POST /api/save-edited-image follows the user's saveDirectory from /api/settings", async (t) => {
  const ctx = await setup(t, { saveDir: undefined });
  const newSaveDir = path.join(ctx.root, "custom-saved");
  await mkdir(newSaveDir, { recursive: true });
  const updateRes = await ctx.post(
    "/api/settings",
    { saveDirectory: newSaveDir },
    { "X-FX-Action": "local-files" },
  );
  assert.equal(updateRes.status, 200);

  const savedRes = await ctx.post("/api/save-edited-image", {
    dataUrl: `data:image/png;base64,${PNG.toString("base64")}`,
    filename: "in-new-dir",
  });
  assert.equal(savedRes.status, 200);
  const saved = await savedRes.json();
  assert.equal(saved.saveDirectory, newSaveDir);
  assert.equal(saved.savedPath, path.join(newSaveDir, "in-new-dir.png"));
  assert.deepEqual(await readFile(saved.savedPath), PNG);
});

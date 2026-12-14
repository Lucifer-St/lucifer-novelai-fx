import {RELEASE_NOTES} from '../src/lib/release-notes.mjs';
import { test, expect } from "@playwright/test";
import {PNG} from 'pngjs';
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { unzipSync } from "fflate";
import { withStudioMetadata, pngTextEntries } from "../server/png-metadata.mjs";
import { readStealthMetadata } from "../src/lib/metadata.mjs";
import { pngChunkTypes } from "../src/lib/photo-editor-engine.mjs";
import { defaults } from "../src/lib/request.mjs";

const width = 128, height = 192;
const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function fixture(mode) {
  const pixels = new PNG({width, height});
  pixels.data.fill(Buffer.from(mode === "rgb" ? "ca4081ff" : "286eacff", "hex"));
  const message = Buffer.from('{"prompt":"synthetic-private","seed":9007}');
  const size = Buffer.alloc(4);
  size.writeUInt32BE(message.length * 8);
  const rgb = mode === "rgb";
  const header = Buffer.from(rgb ? "stealth_rgbinfo" : "stealth_pnginfo");
  let pos = 0;
  for (const byte of Buffer.concat([header, size, message])) {
    for (let shift = 7; shift >= 0; shift--, pos++) {
      const pixel = Math.floor(pos / (rgb ? 3 : 1));
      const offset = ((pixel % height) * width + Math.floor(pixel / height)) * 4;
      const bit = (byte >> shift) & 1;
      if (rgb) pixels.data[offset + pos % 3] = 100 + bit;
      // 0/1 survived the previous gallery fallback. 0/255 cannot safely be
      // removed by LSB rounding and must be rejected at re-open.
      else pixels.data[offset + 3] = bit * (mode === "binary" ? 255 : 1);
    }
  }
  pixels.data[pixels.data.length - 1] = 0;
  pixels.data[pixels.data.length - 5] = 127;
  return withStudioMetadata(PNG.sync.write(pixels), { input: "synthetic-private", parameters: { seed: 9007 } });
}

const originals = [fixture("alpha"), fixture("rgb")];
const entries = originals.map((_, i) => ({
  id: "private-id-" + i, status: "success", createdAt: new Date(1791100000000 - i * 60000).toISOString(),
  prompt: "synthetic-private", requestUrl: "/api/results/fixture.json",
  images: [{ name: `internal-${i}.png`, url: `/api/results/internal-${i}.png`, width, height }],
}));

async function setup(page, privateKeys = []) {
  const problems = [];
  const source = originals.slice();
  page.on("pageerror", error => problems.push(error.message));
  await page.addInitScript(state => {
    localStorage.setItem("novelai-studio-v1", JSON.stringify({ version: 1, state }));
    localStorage.setItem("lucifer-inspector-tab-v1", "history");
    localStorage.setItem("lucifer-tag-suggestions-v1", "off");
  }, { ...defaults(), prompt: "synthetic fixture" });
  await page.route("**/api/**", route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    const send = json => route.fulfill({ json });
    if (req.method() !== "GET" || path === "/api/share-image") problems.push(req.method() + " " + path);
    if (path === "/api/settings") return send({ tutorialComplete: true, beginner: false });
    if (path === "/api/status") return send({ keyConfigured: true });
    if (path === "/api/models") return send({ data: [{ id: "nai-diffusion-5-full" }] });
    if (path === "/api/history") return send({ entries, nextCursor: null });
    if (path === "/api/picks") return send({ privateKeys });
    const index = entries.findIndex(entry => entry.images[0].url === path);
    if (index !== -1) return route.fulfill({ contentType: "image/png", body: source[index] });
    if (path === "/api/generated-library") return send({
      items: entries.map(({ id, images, prompt, createdAt }) => ({
        result_id: id, image_index: 0, filename: images[0].name, url: images[0].url, prompt, created_at: createdAt,
        hasFile: true, tags: [], model: "nai-diffusion-5-full", seed: 9007,
      })), nextCursor: null, index: {},
    });
    return send({ entries: [], items: [], categories: [], active: null, pricingPolicy: "opus", calibrations: [], phase: "idle" });
  });
  await page.goto("/");
  if (privateKeys.length) await page.getByRole("button", { name: "显示私密" }).click();
  await page.locator(".history-item").first().click();
  await expect(page.getByAltText("生成结果 1")).toHaveAttribute("src", entries[0].images[0].url);
  return { source, problems };
}

async function download(page, action, name) {
  const [result] = await Promise.all([page.waitForEvent("download"), action.click()]);
  if (name) expect(result.suggestedFilename()).toBe(name);
  return readFile(await result.path());
}

async function decode(bytes) {
  return PNG.sync.read(Buffer.from(bytes));
}

async function verifyCopy(bytes, index, cropped = false) {
  expect(pngTextEntries(Buffer.from(bytes))).toEqual([]);
  expect(pngChunkTypes(bytes).filter(type => /^(tEXt|zTXt|iTXt|eXIf|xMPz)$/.test(type))).toEqual([]);
  const out = await decode(bytes);
  expect([out.width, out.height]).toEqual([width, cropped ? width : height]);
  expect(readStealthMetadata(out.data, out.width, out.height)).toBeNull();
  const source = await decode(originals[index]);
  expect(readStealthMetadata(source.data, width, height)?.raw.prompt).toBe("synthetic-private");
  if (!cropped) {
    expect(out.data.at(-1)).toBe(0);
    expect(Math.abs(out.data.at(-5) - 127)).toBeLessThanOrEqual(1);
    const centre = (height / 2 * width + width / 2) * 4;
    expect(Array.from(out.data.slice(centre, centre + 3))).toEqual(Array.from(source.data.slice(centre, centre + 3), n => n & 254));
  }
}

const preview = page => page.locator(".share-export-dialog");
const share = page => page.locator(".result-actions").getByRole("button", { name: "导出分享副本" });
async function checkOriginal(page) {
  // Native Chromium downloads of http URLs bypass page.route. Fetch the
  // actual anchor target through our mock so this suite never hits a live API.
  const link = page.locator(".result-actions").getByRole("link", { name: /下载副本（含参数）/ });
  await expect(link).toHaveAttribute("href", entries[0].images[0].url);
  await expect(link).toHaveAttribute("download", entries[0].images[0].name);
  const bytes = await link.evaluate(async a => [...new Uint8Array(await (await fetch(a.href)).arrayBuffer())]);
  expect(digest(Buffer.from(bytes))).toBe(digest(originals[0]));
}

test("the original stays byte-identical and the drag handle only exposes the verified anonymous file", async ({ page }) => {
  const { problems } = await setup(page);
  await checkOriginal(page);
  await share(page).click();
  const dialog = preview(page);
  const bytes = await download(page, dialog.locator("a[download]"), "image.png");
  await verifyCopy(bytes, 0);
  const drag = await dialog.getByRole("button", { name: "拖出分享副本" }).evaluate(async button => {
    const transfer = new DataTransfer();
    button.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    return {
      names: [...transfer.files].map(file => file.name), url: transfer.getData("DownloadURL"),
      text: transfer.getData("text/plain") + transfer.getData("text/uri-list") + transfer.getData("text/html"),
      bytes: [...new Uint8Array(await transfer.files[0].arrayBuffer())],
    };
  });
  expect(drag.names).toEqual(["image.png"]);
  expect(drag.url).toMatch(/^image\/png:image\.png:blob:/);
  expect(drag.text).toBe("");
  expect(digest(Buffer.from(drag.bytes))).toBe(digest(bytes));
  await page.keyboard.press("Control+Shift+H");
  await expect(page.getByRole("dialog", { name: "桌面时钟" })).toBeVisible();
  const blocked = await dialog.locator("button[draggable=true]").evaluate(button => {
    const transfer = new DataTransfer();
    const event = new DragEvent("dragstart", { bubbles: true, cancelable: true, dataTransfer: transfer });
    button.dispatchEvent(event);
    return event.defaultPrevented && !transfer.files.length;
  });
  expect(blocked).toBe(true);
  await page.getByRole("button", { name: "时钟选项" }).click();
  await page.getByRole("button", { name: "恢复工作台" }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(dialog.locator("a[download]")).toBeInViewport();
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.keyboard.press("Escape");
  await checkOriginal(page);
  expect(problems).toEqual([]);
});

test("ordered external ZIP ignores backup metadata opt-in and has no internal manifest", async ({ page }) => {
  const { problems } = await setup(page);
  await page.getByRole("button", { name: "搜索图库", exact: true }).click();
  const checks = page.locator(".gl-card-check input");
  await checks.nth(1).check();
  await checks.nth(0).check();
  const bar = page.locator(".gl-batch-bar");
  await bar.locator(".gl-backup summary").click();
  const action = bar.getByRole("button", { name: "批量导出 ZIP" });
  const stripped = unzipSync(await download(page, action));
  expect(stripped["manifest.json"]).toBeDefined();
  await verifyCopy(stripped["private-id-0-1.png"], 0);
  await bar.getByLabel("导出时保留图片参数").check();
  const backup = unzipSync(await download(page, action));
  expect(digest(backup["private-id-1-1.png"])).toBe(digest(originals[1]));
  await bar.getByRole("button", { name: "对外图片包" }).click();
  const bytes = await download(page, preview(page).locator("a[download]"), "images.zip");
  const files = unzipSync(bytes);
  expect(Object.keys(files)).toEqual(["image-001.png", "image-002.png"]);
  expect(bytes.includes("private-id")).toBe(false);
  await verifyCopy(files["image-001.png"], 1);
  await verifyCopy(files["image-002.png"], 0);
  expect(problems).toEqual([]);
});

test("edited share renders the crop and always checks the PNG regardless of local save settings", async ({ page }) => {
  const { problems } = await setup(page);
  await page.locator(".result-actions").getByRole("button", { name: "修图", exact: true }).click();
  const editor = page.getByTestId("photo-editor-shell");
  await editor.locator("[data-pe-mode=crop]").click();
  await editor.locator('[data-pe-aspect="1:1"]').click();
  await editor.getByLabel("导出格式").selectOption("image/jpeg");
  await editor.locator(".pe-privacy-toggle input").uncheck();
  await editor.getByRole("button", { name: "导出分享副本" }).click();
  await expect(preview(page)).toContainText("已裁剪");
  await verifyCopy(await download(page, preview(page).locator("a[download]"), "image.png"), 0, true);
  await page.keyboard.press("Escape");
  await expect(editor).toBeVisible();
  expect(problems).toEqual([]);
});

test("oversized and surviving hidden payloads block downloads and dragging without falling back", async ({ page }) => {
  const { problems, source } = await setup(page);
  const header = Buffer.from(originals[0].subarray(0, 24));
  header.writeUInt32BE(8001, 16);
  header.writeUInt32BE(4000, 20);
  for (const [bad, message] of [[header, "3200 万像素"], [fixture("binary"), "隐写"]]) {
    source[0] = bad;
    await share(page).click();
    await expect(preview(page).getByRole("alert")).toContainText(message);
    await expect(preview(page).locator("a, img, [draggable=true]")).toHaveCount(0);
    await expect(preview(page).getByRole("button", { name: "拖出分享副本" })).toBeDisabled();
    await page.keyboard.press("Escape");
  }
  expect(problems).toEqual([]);
});

test("revealing private work does not enable share, including through the editor", async ({ page }) => {
  const { problems } = await setup(page, ["private-id-0:0"]);
  await expect(share(page)).toBeDisabled();
  await page.locator(".result-actions").getByRole("button", { name: "修图", exact: true }).click();
  const editor = page.getByTestId("photo-editor-shell");
  await expect(editor.getByRole("button", { name: /私密原图/ })).toBeDisabled();
  await editor.locator('input[type="file"]').first().setInputFiles({ name: "new.png", mimeType: "image/png", buffer: originals[1] });
  await expect(editor.getByRole("button", { name: "导出分享副本" })).toBeEnabled();
  expect(problems).toEqual([]);
});

test.beforeEach(async({page})=>{
 await page.addInitScript(version=>{
  localStorage.setItem('lucifer-share-release-seen-v1',version);
  localStorage.setItem('lucifer-share-auto-update-check-v1','off');
  localStorage.setItem('lucifer-share-setup-seen-v1','true');
 },RELEASE_NOTES.version);
});

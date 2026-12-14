import test from "node:test";
import assert from "node:assert/strict";
import {PNG} from 'pngjs';
import { strToU8, zipSync } from "fflate";
import { withStudioMetadata } from "../server/png-metadata.mjs";
import { checkSharePixels, checkSharePng, checkShareZip, prepareShareExport } from "../src/lib/share-export.mjs";

test("share readback rejects PNG metadata, mismatched dimensions and unparsed data", () => {
  const clean = PNG.sync.write(new PNG({width:9,height:7,fill:true}));
  const dirty = withStudioMetadata(clean, { input: "private fixture" });
  checkSharePng(clean, 9, 7);
  for (const type of ["tEXt", "zTXt", "iTXt", "eXIf", "iCCP", "xMPz"]) {
    const bytes = Buffer.from(dirty);
    bytes.write(type, bytes.indexOf("iTXt"), "ascii");
    assert.throws(() => checkSharePng(bytes, 9, 7), /元数据/);
  }
  assert.throws(() => checkSharePng(clean, 8, 7), /尺寸/);
  assert.throws(() => checkSharePng(clean.subarray(0, -1), 9, 7));
  assert.throws(() => checkSharePng(Buffer.concat([clean, Buffer.from("extra")]), 9, 7));
});

test("share readback validates the entire alpha channel and visible colour", () => {
  const expected = { width: 2, height: 1, data: Uint8Array.from([0, 0, 0, 0, 100, 100, 100, 128]) };
  const copy = { ...expected, data: expected.data.slice() };
  copy.data[5]++;
  checkSharePixels(expected, copy);
  copy.data[3] = 255;
  assert.throws(() => checkSharePixels(expected, copy), /透明度/);
  copy.data[3] = 0;
  copy.data[4] = 250;
  assert.throws(() => checkSharePixels(expected, copy), /颜色/);
});

test("share ZIP checks names in both headers, file contents, order and extra data", () => {
  const images = [new Uint8Array([1, 2]), new Uint8Array([2, 3])];
  const entries = { "image-001.png": images[0], "image-002.png": images[1] };
  const archive = zipSync(entries, { level: 0 });
  checkShareZip(archive, images);
  const localPath = archive.slice();
  localPath.set(strToU8("local-001.png"), 30);
  const tampered = archive.slice();
  tampered[43] ^= 1;
  for (const bad of [
    localPath, tampered, new Uint8Array([...archive, 1]),
    zipSync({ ...entries, "manifest.json": strToU8("{}") }, { level: 0 }),
    zipSync(entries, { level: 0, comment: "private" }),
    zipSync({ "id-123.png": images[0], "other.png": images[1] }, { level: 0 }),
  ]) assert.throws(() => checkShareZip(bad, images));
  assert.throws(() => checkShareZip(archive, images.toReversed()));
  assert.throws(() => checkShareZip(archive, images.slice(1)));
});

test("empty or oversized selections cannot start image reads", async () => {
  await assert.rejects(prepareShareExport([]), /请选择/);
  await assert.rejects(prepareShareExport(Array(41).fill({})), /40 张/);
});

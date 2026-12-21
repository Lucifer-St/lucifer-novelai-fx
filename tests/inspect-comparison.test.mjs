import test from "node:test";
import assert from "node:assert/strict";
import { normalizeImageMetadata } from "../src/lib/metadata.mjs";
import { comparisonRows, promptDiff } from "../src/lib/inspect-comparison.mjs";

const record = (parameters) => ({ metadata: normalizeImageMetadata(parameters) });
const values = (rows, label) => rows.find((row) => row.label === label)?.values;

test("compare every column and distinguish missing metadata, empty text and zero", () => {
  const items = [
    record({ prompt: "", uc: "", seed: 0, steps: 28, cfg_rescale: 0 }),
    record({ prompt: "", seed: 0, steps: 28 }),
    record({ prompt: "sky", model: "nai-diffusion-5-full-medium", steps: 28 }),
  ];
  const rows = comparisonRows(items);
  assert.deepEqual(values(rows, "正面提示词"), ["", "", "sky"]);
  assert.deepEqual(values(rows, "负面提示词"), ["", null, null]);
  assert.deepEqual(values(rows, "种子"), ["0", "0", null]);
  assert.deepEqual(values(rows, "模型"), [null, null, "nai-diffusion-5-full-medium"]);
  assert.deepEqual(values(rows, "PGR"), ["0", null, null]);
  assert.ok(rows.every((row) => row.changed));
  const all = comparisonRows(items, { all: true });
  assert.deepEqual(all.filter((row) => row.changed), rows);
  assert.deepEqual(values(all, "步数"), ["28", "28", "28"]);
  assert.deepEqual(comparisonRows([items[0]]), []);
  assert.deepEqual(comparisonRows([], { all: true }), []);
});

test("keep role slots, negative-only roles and distinct positive/negative centers", () => {
  const role = (char_caption, x) => ({ char_caption, centers: [{ x, y: 0.5 }] });
  const scene = (x) => ({
    ...record({
      prompt: "sky", uc: "rain", steps: 12,
      v4_prompt: { use_coords: false, caption: { char_captions: [role("hat", 0)] } },
      v4_negative_prompt: { caption: { char_captions: [role("", x), role("pin", 0.8)] } },
    }),
    file: { name: "scene.png" },
  });
  const items = [scene(0), scene(0.3)];
  const all = comparisonRows(items, { all: true });
  assert.deepEqual([...new Set(all.map((row) => row.group))],
    ["提示词", "角色与位置", "生成设置", "文件信息"]);
  assert.deepEqual(all.slice(0, 2).map((row) => row.kind), ["prompt", "negative"]);
  assert.deepEqual(values(all, "角色 1 正面提示词"), ["hat", "hat"]);
  assert.deepEqual(values(all, "角色 2 负面提示词"), ["pin", "pin"]);
  assert.match(values(all, "角色 2 位置")[0], /0\.8/);
  const changes = comparisonRows(items);
  assert.equal(changes.length, 1);
  assert.match(values(changes, "角色 1 位置")[1], /负面.*0\.3/);
  items[1].metadata.parameters.v4_negative_prompt.use_coords = false;
  assert.deepEqual(values(comparisonRows(items), "负面启用坐标"), [null, "关"]);
});

test("use only known fields even for missing or malformed metadata", () => {
  const privateValue = "private-image-bytes";
  const items = [
    { metadata: { raw: { secret: privateValue }, excludedParameters: { token: privateValue },
      parameters: { image: privateValue, future: privateValue, steps: { nested: privateValue },
        img2img: { image: privateValue, strength: 0 }, v4_prompt: { caption: { char_captions: {} } } } },
      width: 64, height: 128, file: { name: "a.png", size: 0, type: "image/png" } },
    { ...record({}), file: { name: "b.jpg" } },
    { error: privateValue },
  ];
  const rows = comparisonRows(items, { all: true });
  assert.doesNotMatch(JSON.stringify(rows), /private-image-bytes|\[object Object\]/);
  assert.deepEqual(values(rows, "文件名"), ["a.png", "b.jpg", null]);
  assert.deepEqual(values(rows, "图片尺寸"), ["64 × 128", null, null]);
  assert.deepEqual(values(rows, "图生图强度"), ["0", null, null]);
  assert.equal(values(rows, "正面提示词"), undefined);
  assert.ok(rows.every(({ values }) => values.every((v) => v === null || typeof v === "string")));
});

function checkDiff(before, after, mode) {
  const result = promptDiff(before, after, mode);
  const without = (type) => result.filter((part) => part.type !== type).map((part) => part.text).join("");
  assert.equal(without("add"), before);
  assert.equal(without("remove"), after);
  return result;
}

test("tag mode treats a multi-word tag as one unit, text mode keeps common words and Han", () => {
  const tags = checkDiff("sky, red hat, 猫", "sky, blue hat, 猫");
  assert.deepEqual(tags, [
    { type: "same", text: "sky, " },
    { type: "remove", text: "red hat" },
    { type: "add", text: "blue hat" },
    { type: "same", text: ", 猫" },
  ]);
  const words = checkDiff("red hat，白猫", "blue hat，黑猫", "text");
  assert.deepEqual(words.filter((part) => part.type === "same").map((part) => part.text), [" hat，", "猫"]);
  const moved = checkDiff("sky, red, blue", "sky, blue, red");
  assert.ok(moved.some((part) => part.type === "same" && /red|blue/.test(part.text)));
});

test("both diff modes preserve duplicates, order, spacing, empty input and oversized changes", () => {
  for (const mode of ["tags", "text"]) {
    checkDiff("  猫, 猫，🌸\r\nred sky, ", "猫，🌸, 猫\nred  sky", mode);
    checkDiff("", "🌸", mode);
    checkDiff("  ", "", mode);
    assert.deepEqual(checkDiff("猫", "猫", mode), [{ type: "same", text: "猫" }]);
    for (const n of [1500, 100000]) {
      const parts = checkDiff("a,".repeat(n), "b，".repeat(n), mode);
      assert.ok(parts.length <= 4);
    }
  }
});

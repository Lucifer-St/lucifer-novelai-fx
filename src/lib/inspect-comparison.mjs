// Only project known scalar settings. Raw metadata and request bodies may include images.
const settings = [
  ["步数", "steps"], ["CFG", "scale"], ["PGR", "cfg_rescale"],
  ["采样器", "sampler"], ["噪声调度", "noise_schedule"], ["生成张数", "n_samples"],
  ["质量标签", "tag_hint_qt"], ["负面预设", "ucPreset"], ["负面标签", "tag_hint_uc_preset"],
  ["动态阈值", "dynamic_thresholding"], ["布朗噪声", "prefer_brownian"],
  ["SMEA", "sm"], ["SMEA DYN", "sm_dyn"], ["引导跳过阈值", "skip_cfg_above_sigma"],
  ["额外噪声种子", "extra_noise_seed"], ["透明背景", "tag_hint_transparent_background"],
];

function display(value) {
  if (typeof value === "string" && !/^\s*data:image\//i.test(value)) return value;
  if (Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "开" : "关";
  return null;
}

function dimensions(width, height) {
  const w = display(width), h = display(height);
  return w === null && h === null ? null : `${w ?? "?"} × ${h ?? "?"}`;
}

function position(role) {
  if (!Array.isArray(role?.centers)) return null;
  return role.centers
    .filter((point) => Number.isFinite(point?.x) && Number.isFinite(point?.y))
    .map(({ x, y }) => `(${x}, ${y})`).join(" / ") || null;
}

function column(item) {
  const meta = item.metadata ?? {};
  const p = meta.parameters ?? {};
  const positive = p.v4_prompt?.caption?.char_captions ?? meta.characters;
  const negative = p.v4_negative_prompt?.caption?.char_captions;
  const pos = Array.isArray(positive) ? positive : [];
  const neg = Array.isArray(negative) ? negative : [];
  const count = meta.available?.characters === false || (!Array.isArray(positive) && !Array.isArray(negative))
    ? null : Math.max(pos.length, neg.length);
  return { item, meta, p, pos, neg, count };
}

export function comparisonRows(items, { all = false } = {}) {
  const columns = items.map(column);
  const rows = [];
  function row(group, label, get, kind = "value") {
    const values = columns.map((col) => display(get(col)));
    const changed = values.some((value) => value !== values[0]);
    if (changed || (all && values[0] != null)) rows.push({ group, label, values, changed, kind });
  }

  // The import parser fills missing prompts with "" and may supply a default model in payload.
  row("提示词", "正面提示词", ({ meta }) => meta.available?.prompt === false ? null : meta.prompt, "prompt");
  row("提示词", "负面提示词", ({ meta }) => meta.available?.negative === false ? null : meta.negative, "negative");

  const roles = "角色与位置";
  const maxRoles = 32; // Largest supported model. Bound rows for malformed caption arrays.
  row(roles, "角色数", ({ count }) => count > maxRoles ? `${count}（仅显示前 ${maxRoles} 个）` : count);
  row(roles, "正面启用坐标", ({ p }) => p.v4_prompt?.use_coords);
  row(roles, "负面启用坐标", ({ p }) => p.v4_negative_prompt?.use_coords);
  const count = Math.min(maxRoles, Math.max(0, ...columns.map((col) => col.count)));
  for (let i = 0; i < count; i++) {
    const label = `角色 ${i + 1} `;
    row(roles, label + "正面提示词", ({ pos }) => pos[i]?.char_caption, "prompt");
    row(roles, label + "负面提示词", ({ neg }) => neg[i]?.char_caption, "negative");
    row(roles, label + "位置", ({ pos, neg }) => {
      const a = position(pos[i]), b = position(neg[i]);
      return a && b && a !== b ? `正面 ${a} · 负面 ${b}` : a ?? b;
    });
  }

  row("生成设置", "模型", ({ meta }) => meta.sourceModel || null);
  row("生成设置", "种子", ({ meta, p }) => meta.available?.seed === false ? null : meta.seed ?? p.seed);
  row("生成设置", "生成尺寸", ({ p }) => dimensions(p.width, p.height));
  for (const [label, key] of settings) row("生成设置", label, ({ p }) => p[key]);
  row("生成设置", "图生图强度", ({ p }) => p.strength ?? p.img2img?.strength);
  row("生成设置", "图生图噪声", ({ p }) => p.noise ?? p.img2img?.noise);

  row("文件信息", "文件名", ({ item, meta }) => item.file?.name ?? meta.filename ?? item.name);
  row("文件信息", "图片尺寸", ({ item, meta }) => dimensions(item.width ?? meta.width, item.height ?? meta.height));
  row("文件信息", "文件大小", ({ item }) => {
    const bytes = item.file?.size ?? item.size;
    return Number.isFinite(bytes) ? `${bytes.toLocaleString("zh-CN")} B` : null;
  });
  row("文件信息", "格式", ({ item, meta }) => meta.format ?? item.file?.type);
  row("文件信息", "元数据来源", ({ meta }) => meta.source);
  return rows;
}

function tokens(text, mode) {
  if (mode === "text") {
    return text.match(/\p{Script=Han}|(?:(?!\p{Script=Han})[\p{L}\p{N}\p{M}_])+|\s+|./gu) ?? [];
  }
  // Keep separators and surrounding whitespace so both originals can be reconstructed.
  return text.split(/([,，\r\n])/u).flatMap((tag) => {
    const value = tag.trim();
    if (!value) return tag ? [tag] : [];
    const start = tag.indexOf(value);
    return [tag.slice(0, start), value, tag.slice(start + value.length)].filter(Boolean);
  });
}

export function promptDiff(base, text, mode = "tags") {
  const before = base ?? "", after = text ?? "";
  if (before === after) return before ? [{ type: "same", text: before }] : [];
  const replace = () => [{ type: "remove", text: before }, { type: "add", text: after }]
    .filter((part) => part.text);
  if (!before || !after || before.length + after.length > 32768) return replace();

  const a = tokens(before, mode), b = tokens(after, mode);
  let start = 0, endA = a.length, endB = b.length;
  while (start < endA && start < endB && a[start] === b[start]) start++;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  const result = [];
  function append(type, value) {
    if (!value) return;
    if (result.at(-1)?.type === type) result.at(-1).text += value;
    else result.push({ type, text: value });
  }
  append("same", a.slice(0, start).join(""));
  const width = endB - start + 1;
  const cells = (endA - start + 1) * width;
  // Bound the longest-common-subsequence table to 512 KiB per comparison.
  if (cells > 262144) {
    append("remove", a.slice(start, endA).join(""));
    append("add", b.slice(start, endB).join(""));
  } else {
    const scores = new Uint16Array(cells);
    const index = (i, j) => (i - start) * width + j - start;
    for (let i = endA - 1; i >= start; i--) {
      // A matching word or tag should outweigh the comma and space between two moved tags.
      const weight = /^[,，\s]+$/u.test(a[i]) ? 1 : 3;
      for (let j = endB - 1; j >= start; j--) {
        const k = index(i, j);
        scores[k] = a[i] === b[j] ? weight + scores[k + width + 1] : Math.max(scores[k + width], scores[k + 1]);
      }
    }
    let i = start, j = start;
    while (i < endA || j < endB) {
      const k = index(i, j);
      if (i < endA && j < endB && a[i] === b[j]) {
        append("same", a[i++]);
        j++;
      } else if (j === endB || (i < endA && scores[k + width] >= scores[k + 1])) {
        append("remove", a[i++]);
      } else {
        append("add", b[j++]);
      }
    }
  }
  append("same", a.slice(endA).join(""));
  return result;
}

import { buildRequest, validateRequest } from "./request.mjs";
import { recoverParameterState } from "./parameter-policy.mjs";
import { generationEstimate } from "./generation-cost.mjs";
import { isMediumEffort, modelSpec } from "./model-policy.mjs";

// One explicit run, independent of the workbench batch count, comparison and fixed seed.
export function workshopPlan(base, ledger, target, prompt, negative, strength, noise) {
  try {
    const { state } = recoverParameterState(base);
    const reserved = ["seed", "n_samples", "width", "height", "image", "mask", "img2img",
      "strength", "noise", "v4_prompt", "v4_negative_prompt", "negative_prompt"];
    const extra = JSON.parse(state.extraJSON || "{}");
    const conflict = reserved.find(key => key in state.overrides || Object.hasOwn(extra, key));
    if (conflict) throw Error(`专家参数 ${conflict} 会覆盖工坊设置，请先在主画布移除。`);
    const draft = { ...state, ...target, mode: "infill", n: 1, seed: -1, prompt, negative,
      strength, noise, source: "preview", mask: "preview" };
    const preview = buildRequest(draft);
    const { summary } = generationEstimate(draft, preview, null, false, ledger);
    const name = modelSpec(preview.novelai.body.model).name;
    const medium = isMediumEffort(draft);
    return { draft, summary, model: medium ? name + " Medium" : name, medium };
  } catch (error) {
    return { error: error.message };
  }
}

export function workshopRequest(draft, source, mask) {
  const state = { ...draft, source, mask };
  const payload = buildRequest(state, { resolveSeed: true });
  validateRequest(state, payload);
  return payload;
}

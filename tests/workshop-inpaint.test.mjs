import test from "node:test";
import assert from "node:assert/strict";
import { defaults, buildRequest, stateFromPayload } from "../src/lib/request.mjs";
import { workshopPlan, workshopRequest } from "../src/lib/workshop-inpaint.mjs";

const target = { width: 832, height: 1216 };
const plan = (base, strength = 1) => workshopPlan(base, null, target, "spring", "fog", strength, 0);
test("workshop inpaint freezes one independent image and quotes its effective model", () => {
  for (const [model, effort, expected] of [
    ["nai-diffusion-5-full", "high", "nai-diffusion-5-full-inpainting"],
    ["nai-diffusion-5-full", "medium", "nai-diffusion-5-full-medium-inpainting"],
    ["nai-diffusion-5-curated", "high", "nai-diffusion-4-5-curated-inpainting"],
    ["nai-diffusion-4-5-full", "high", "nai-diffusion-4-5-full-inpainting"],
  ]) {
    const base = { ...defaults(model), effort, seed: 178, prompt: "winter", n: 4 };
    const before = structuredClone(base);
    const { draft, summary } = plan(base);
    assert.match(summary, /Anlas/);
    assert.equal(draft.seed, -1);
    const { body } = workshopRequest(draft, "aW1n", "bWFzaw==").novelai;
    assert.equal(body.model, expected);
    assert.equal(body.parameters.n_samples, 1);
    assert.equal(body.parameters.strength, 1);
    assert.equal(body.parameters.img2img, undefined);
    assert.equal(body.parameters.add_original_image, false);
    assert.deepEqual(base, before);
  }
});
test("regional correction preserves explicit parameters and stays out of other modes", () => {
  const { draft } = plan(defaults(), 0.61);
  const payload = workshopRequest(draft, "aW1n", "bWFzaw==");
  assert.deepEqual(payload.novelai.body.parameters.img2img, { strength: 0.61, noise: 0, color_correct: true });
  const restored = stateFromPayload(payload);
  assert.equal(restored.strength, 0.61);
  restored.infillParameters.color_correct = false;
  assert.equal(buildRequest(restored).novelai.body.parameters.img2img.color_correct, false);
  assert.equal(buildRequest({ ...defaults(), mode: "img2img" }).novelai.body.parameters.img2img, undefined);
  assert.match(plan({ ...defaults(), extraJSON: '{"n_samples":4}' }).error, /n_samples/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODEL_ID,
  defaults,
  resetParametersState,
  buildRequest,
  exportPreset,
} from '../src/lib/request.mjs';

test('resetParametersState resets prompt, characters, references, and params while keeping current model', () => {
  const model = 'nai-diffusion-4-5-full';
  const expected = defaults(model);
  const dirty = {
    ...expected,
    model,
    mode: 'img2img',
    effort: 'medium',
    prompt: '1girl, solo, sunset',
    promptCards: [{ id: 'c1', title: 'Style', start: 0, end: 5 }],
    negative: 'custom bad quality',
    negativeCards: [{ id: 'n1', title: 'Neg', start: 0, end: 6 }],
    width: 1024,
    height: 1024,
    steps: 40,
    scale: 8.5,
    n: 4,
    seed: 123456789,
    quality: false,
    cfg_rescale: 0.3,
    strength: 0.45,
    noise: 0.2,
    coords: true,
    characters: [{ id: 'char-1', enabled: true, prompt: 'blue hair', negative: '', x: 0.3, y: 0.5 }],
    vibes: [{ id: 'v1', image: 'data:image/png;base64,AA==' }],
    precise: [{ id: 'p1', image: 'data:image/png;base64,AA==' }],
    referenceMode: 'precise',
    autoText: true,
    imageText: 'Hello',
    source: 'data:image/png;base64,AA==',
    mask: 'data:image/png;base64,BB==',
    overrides: { tag_hint_transparent_background: true },
    extraJSON: '{"tag_hint_transparent_background":true}',
    quarantinedParameters: { legacy_key: 1 },
    modelDrafts: { [MODEL_ID]: { vibes: [{ id: 'v2' }] } },
  };

  const reset = resetParametersState(dirty);
  assert.equal(reset.model, model);
  assert.equal(reset.mode, 'generate');
  assert.equal(reset.prompt, '');
  assert.deepEqual(reset.promptCards, []);
  assert.deepEqual(reset.negativeCards, []);
  assert.equal(reset.negative, expected.negative);
  assert.equal(reset.width, expected.width);
  assert.equal(reset.height, expected.height);
  assert.equal(reset.steps, expected.steps);
  assert.equal(reset.scale, expected.scale);
  assert.equal(reset.n, expected.n);
  assert.equal(reset.seed, -1);
  assert.equal(reset.quality, true);
  assert.equal(reset.coords, false);
  assert.deepEqual(reset.characters, []);
  assert.deepEqual(reset.vibes, []);
  assert.deepEqual(reset.precise, []);
  assert.equal(reset.referenceMode, 'off');
  assert.equal(reset.autoText, false);
  assert.equal(reset.imageText, '');
  assert.equal(reset.source, '');
  assert.equal(reset.mask, '');
  assert.deepEqual(reset.overrides, {});
  assert.equal(reset.extraJSON, '{}');
  assert.deepEqual(reset.quarantinedParameters, {});
  assert.equal('modelDrafts' in reset, false);

  const built = buildRequest({ ...reset, prompt: 'test' });
  assert.equal(built.novelai.body.model, model);
  const exported = exportPreset(reset);
  assert.equal(exported.version, 1);
  assert.equal(exported.state.model, model);
});

test('resetParametersState falls back to default model when model is missing or unknown', () => {
  const fromEmpty = resetParametersState(null);
  assert.equal(fromEmpty.model, MODEL_ID);
  assert.equal(fromEmpty.seed, -1);
  assert.equal(fromEmpty.prompt, '');

  const fromUnknown = resetParametersState({ model: 'unknown-model-id', prompt: 'abc' });
  assert.equal(fromUnknown.model, MODEL_ID);
  assert.equal(fromUnknown.prompt, '');
});

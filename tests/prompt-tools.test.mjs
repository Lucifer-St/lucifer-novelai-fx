import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bracketsToNumericWeights,
  cleanPromptText,
  convertSdToNovelAI,
  dedupePromptTags,
  estimatePromptTokens,
} from '../src/lib/prompt-tools.mjs';
import {OPUS_MAX_PIXELS,OPUS_RATIO_PRESETS,opusDimensionsForRatio} from '../src/lib/dimensions.mjs';

test('estimatePromptTokens reports token count and threshold levels',()=>{
  assert.equal(estimatePromptTokens('').tokens,0);
  const normal=estimatePromptTokens('1girl, blue hair, moonlight');
  assert.ok(normal.tokens>0&&normal.level==='ok');
  const heavy=estimatePromptTokens(Array.from({length:300},(_,i)=>`tag${i}`).join(', '));
  assert.equal(heavy.level,'over');
});

test('cleanPromptText normalizes commas and spaces while preserving Text lines',()=>{
  assert.equal(cleanPromptText(' , 1girl，，  blue hair,, ,  \nText: 你好， 世界  '), '1girl, blue hair\nText: 你好， 世界');
});

test('dedupePromptTags removes case-insensitive duplicates while keeping first order',()=>{
  assert.equal(dedupePromptTags('1girl, Blue Hair, masterpiece, blue hair, 1girl'), '1girl, Blue Hair, masterpiece');
});

test('bracketsToNumericWeights converts balanced {} and [] without corrupting unbalanced input',()=>{
  assert.equal(bracketsToNumericWeights('{{masterpiece}}, [blurry]'), '1.1::masterpiece::, 0.95::blurry::');
  assert.equal(bracketsToNumericWeights('{unbalanced, tag'), '{unbalanced, tag');
});

test('convertSdToNovelAI converts A1111 emphasis syntax',()=>{
  assert.equal(convertSdToNovelAI('(masterpiece:1.2), [lowres]'), '1.2::masterpiece::, 0.909091::lowres::');
});

test('opusDimensionsForRatio returns 64-aligned sizes strictly within Opus 1MP limit',()=>{
  for(const preset of OPUS_RATIO_PRESETS){
    const {width,height}=opusDimensionsForRatio(preset.w,preset.h);
    assert.equal(width%64,0,`width ${width} for ${preset.label}`);
    assert.equal(height%64,0,`height ${height} for ${preset.label}`);
    assert.ok(width*height<=OPUS_MAX_PIXELS,`${width}x${height} exceeds 1MP for ${preset.label}`);
  }
  assert.deepEqual(opusDimensionsForRatio(1,1),{width:1024,height:1024});
  assert.deepEqual(opusDimensionsForRatio(16,9),{width:1344,height:768});
  assert.deepEqual(opusDimensionsForRatio(9,16),{width:768,height:1344});
});

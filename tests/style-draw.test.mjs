import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DRAW, MAX_ARTISTS, artistName, extractArtists, recipeText, handKey,
  drawHand, deal, replaceOne, mixHands, styleEdit, styleComparison, matchedSample, weightStudy,
} from '../src/lib/style-draw.mjs';
import { insertCard, removeCard, rebaseCards } from '../src/lib/prompt-cards.mjs';
import { comparisonDefaults, planComparison } from '../src/lib/comparison.mjs';
import { defaults } from '../src/lib/request.mjs';

const settings = changes => ({ ...DEFAULT_DRAW, ...changes });
const row = (name, weight = 1) => ({ name, weight });
const lock = (name, weight) => ({ ...row(name, weight), locked: true });
const names = hand => hand.map(a => a.name);
const first = () => 0;
const asPrompt = edit => ({ prompt: edit.text, promptCards: edit.cards });
const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

test('extracts explicit artists and known bare names only, normalizing and keeping the first positive weight', () => {
  const known = new Set(['blue bird', 'ink (studio)']);
  const text = 'solo, 1.237::Artist:NEW_Name, blue_bird::，ink_(studio)\nartist:new name | cat, [artist:quiet], {artist:bold}';
  assert.deepEqual(extractArtists(text, known), [
    row('new name', 1.24), row('blue bird', 1.24), row('ink (studio)'), row('quiet', 0.95), row('bold', 1.05),
  ]);
  assert.deepEqual(extractArtists('blue_bird, artist:Blue_Bird'), [row('blue bird')]);
  assert.deepEqual(extractArtists('0::artist:a::, -1::artist:b::, .01::artist:c::, 10::artist:d::'), [
    row('c', 0.1), row('d', 3),
  ]);
  assert.equal(artistName('Artist : Moon_Light '), 'moon light');
  for (const invalid of ['foo, bar', 'foo，bar', 'user:name', '[x]', 'a|b', '<tag>', 'x'.repeat(101)]) {
    assert.equal(artistName(invalid), '');
  }
});

test('names ending in digits survive both formatted recipes and compact weighted input', () => {
  const hand = [row('moon42', 1.2), row('ink 03', 0.7), row('123', 1.33)];
  assert.deepEqual(extractArtists(recipeText(hand)), hand);
  assert.deepEqual(extractArtists('1.2::artist:moon42::, 0.7::artist:ink_03::, 1.33::artist:123::'), hand);
  assert.deepEqual(extractArtists('1.2::moon42::, 0.7::ink_03::',new Set(['moon42','ink 03'])),hand.slice(0,2));
  assert.equal(handKey(hand), handKey([...hand].reverse().map(a => row(a.name, 2))));
});

test('a weight study changes just the selected artist and respects endpoints',()=>{
  for(const weight of [0.1,1.25,3]){
    const hand=[row('solo',weight),lock('locked',0.9)];
    const study=weightStudy(hand,'solo');
    assert.equal(new Set(study.map(h=>h[0].weight)).size,3);
    assert.ok(study.some(h=>h[0].weight===weight));
    assert.ok(study.every(h=>h[0].weight>=0.1&&h[0].weight<=3&&h[1]===hand[1]));
    assert.throws(()=>weightStudy(hand,'locked'),/锁定/);
  }
});

test('only a successful matching recipe can display a historical result',()=>{
  const hand=[row('line',1.1),row('light',0.9)];
  const url='/api/results/example.png',prompt='lake, '+recipeText(hand)+', sky';
  const job={variant:'C',seed:42,status:'success',result:{images:[{url}],prompt}};
  const match=j=>matchedSample(hand,[null,{jobs:[j]}]);
  assert.deepEqual(match(job),{variant:'C',seed:42,url});
  assert.equal(match({...job,status:'failed'}),null);
  assert.equal(match({...job,result:{...job.result,prompt:prompt+', artist:third'}}),null);
  assert.equal(match({...job,result:{...job.result,prompt:prompt.replace('1.1::','2.1::')}}),null);
  assert.equal(match({...job,result:{...job.result,images:[{url:'https://example.com/foreign.png'}]}}),null);
});

test('comparison warns when explicit expert captions would override drawn artists',()=>{
  for(const overrides of [{overrides:{v4_prompt:{}}},{extraJSON:'{"v4_prompt":{}}'}]){
    assert.throws(()=>styleComparison({...defaults(),...overrides},comparisonDefaults(),['a','b']),/v4_prompt/);
  }
});

test('draws distinct artists with exact locked weights, mandatory pins and favorite minimum, excluding blocked and skipped names', () => {
  const fixed = [lock('a', 2.78)];
  const rules = settings({
    size: 4, low: 0.7, high: 0.7, pins: ['a', 'b'], blocked: ['c'],
    stars: ['a', 'b', 'c', 'd', 'h'], guarantee: 3,
  });
  const hand = drawHand(pool, rules, { fixed, avoid: ['d'], random: first });
  assert.deepEqual(hand, [lock('a', 2.78), row('b', 0.7), row('h', 0.7), row('e', 0.7)]);
  assert.notEqual(hand[0], fixed[0]);
  assert.deepEqual(names(drawHand(['a', 'a', 'b'], settings({ size: 2 }), { random: first })), ['a', 'b']);
  assert.throws(() => drawHand(['a', 'a'], settings({ size: 2 })), /不足/);
});

test('favorite boost and recent cooldown affect selection probability without altering prompt strength or excluding a narrow pool', () => {
  const pick = (boost, recent = []) => drawHand(['a', 'b'],
    settings({ size: 1, stars: ['b'], boost }), { recent, random: () => 0.3 })[0];
  assert.deepEqual(pick(1), row('a', 0.91));
  assert.deepEqual(pick(10), row('b', 0.91));
  assert.deepEqual(pick(1, ['a']), row('b', 0.91));
  assert.deepEqual(pick(1, ['a', 'b']), row('a', 0.91));
});

test('invalid ranges, capacity, conflicting exclusions and impossible guarantees fail before producing a partial hand', () => {
  for (const changes of [
    { size: 0 }, { size: 1.5 }, { size: MAX_ARTISTS + 1 }, { low: 0.09 }, { high: 3.01 },
    { low: 2, high: 1 }, { boost: 0 }, { boost: 101 }, { guarantee: -1 }, { guarantee: 1.25 }, { guarantee: 5 },
  ]) assert.throws(() => drawHand(pool, settings(changes)));
  assert.throws(() => drawHand(pool, settings({ pins: ['a'], blocked: ['a'] })), /冲突/);
  assert.throws(() => drawHand(pool, settings({ blocked: ['a'] }), { fixed: [lock('a')] }), /冲突/);
  assert.throws(() => drawHand(pool, settings({ size: 1, pins: ['a', 'b'] })), /容量/);
  assert.throws(() => drawHand(pool, settings({ stars: ['a'], guarantee: 2 })), /保底/);
  assert.throws(() => drawHand(pool, settings({ size: 1, pins: ['a'], stars: ['b'], guarantee: 1 })), /保底/);
  const fullPool = Array.from({ length: MAX_ARTISTS }, (_, index) => 'name' + index);
  const full = drawHand(fullPool, settings({ size: MAX_ARTISTS, low: 0.1, high: 3, boost: 100 }), { random: () => 0.99999 });
  assert.equal(new Set(names(full)).size, MAX_ARTISTS);
  assert.ok(full.every(a => a.weight === 3));
});

test('dealing variants preserves the original, exact locked slots and weights, including after fallback for favorite minimum', () => {
  const parent = [row('e', 0.1), lock('f', 2.99), row('g', 1.2), lock('h', 1.35)];
  const original = structuredClone(parent);
  const variants = deal(pool, settings({ size: 2, stars: ['a', 'b', 'c'], guarantee: 2 }), { parent, random: first });
  assert.deepEqual(variants[0], original);
  assert.ok(variants.length >= 2 && variants.length <= 3);
  for (const hand of variants.slice(1)) {
    assert.equal(hand.length, parent.length);
    assert.deepEqual(hand[1], original[1]);
    assert.deepEqual(hand[3], original[3]);
    assert.equal(names(hand).filter(name => ['a', 'b', 'c'].includes(name)).length, 2);
  }
  assert.deepEqual(parent, original);
  assert.throws(() => deal(pool, DEFAULT_DRAW, { parent: [lock('a')] }), /解锁/);
  const narrow = deal(['a'], settings({ size: 1, low: 1, high: 1 }), { random: first });
  assert.deepEqual(narrow, [[row('a')]]);
});

test('replacing one slot leaves all others untouched, cannot redraw itself, and respects pins, locks and favorites', () => {
  const hand = [lock('a', 1.45), row('b', 1.23), row('c', 0.75)];
  const before = structuredClone(hand);
  const rules = settings({ pins: ['c'], stars: ['d', 'e'], blocked: ['d'], guarantee: 1 });
  const next = replaceOne(hand, 1, pool, rules, first);
  assert.deepEqual(next, [hand[0], row('e', 0.7), hand[2]]);
  assert.deepEqual(hand, before);
  for (const index of [0, 2]) assert.throws(() => replaceOne(hand, index, pool, rules), /锁定|必出/);
  assert.throws(() => replaceOne(hand, 1, ['a', 'b', 'c'], DEFAULT_DRAW), /不足/);
});

test('mixing inherits parental weights and locks, respects exclusions and rejects incompatible locked weights', () => {
  const a = [lock('a', 2.4), row('b', 0.73)];
  const b = [row('c', 1.23), row('d', 0.68)];
  const child = mixHands(a, b, settings({ blocked: ['c'] }), first);
  assert.deepEqual(child, [a[0], b[1]]);
  assert.throws(() => mixHands(a, [lock('a', 0.7), b[0]], DEFAULT_DRAW), /不同权重/);
  assert.throws(() => mixHands(a, b, settings({ blocked: ['c', 'd'] })), /屏蔽/);
  assert.throws(() => mixHands([a[0]], [b[0]], DEFAULT_DRAW), /两位/);
});

test('mixing reserves room for mandatory artists and guaranteed favorites from either parent', () => {
  const a = [row('a', 1.1), row('b', 1.2)];
  const b = [row('c', 1.3), row('d', 1.4)];
  const hand = mixHands(a, b, settings({ pins: ['b'] }), first);
  assert.ok(hand.some(artist => artist.name === 'b' && artist.weight === 1.2));
  assert.ok(hand.some(artist => ['c', 'd'].includes(artist.name)));
  assert.equal(hand.length, 2);
  const favorites = mixHands(a, b, settings({ stars: ['b', 'd'], guarantee: 2 }), first);
  assert.deepEqual(names(favorites).sort(), ['b', 'd']);
});

test('applying a new draw only replaces the previous draw span, keeping identical handwritten text and adjacent library cards', () => {
  const old = recipeText([row('old')]), fresh = recipeText([row('newcomer', 1.22)]);
  const handwritten = 'sunset, ' + old;
  const initial = styleEdit({ prompt: handwritten }, old);
  const composed = insertCard(initial.text, initial.text.length, initial.text.length,
    { id: 'scene', category: '场景', text: 'snow' }, initial.cards);
  const replaced = styleEdit(asPrompt(composed), fresh);
  assert.equal(replaced.text, handwritten + ', ' + fresh + ', snow');
  assert.equal(replaced.cards.length, 2);
  assert.equal(replaced.cards[0].instanceId, composed.cards[1].instanceId);
  assert.equal(replaced.cards[1].styleDraw, true);
  for (const card of replaced.cards) {
    assert.equal(card.detached, false);
    assert.equal(replaced.text.slice(card.start, card.end), card.text);
  }
  assert.equal(removeCard(replaced.text, replaced.cards, replaced.cards[1].instanceId).text, handwritten + ', snow');
});

test('edited and stale draw ranges never cause user text to be deleted', () => {
  const initial = styleEdit({ prompt: 'rain' }, '1::artist:alpha::');
  const changed = initial.text.replace('alpha', 'beta');
  const edited = rebaseCards(initial.text, changed, initial.cards);
  for (const cards of [edited, initial.cards]) {
    const result = styleEdit({ prompt: changed, promptCards: cards }, '1::artist:gamma::');
    assert.equal(result.text, changed + ', 1::artist:gamma::');
    assert.ok(result.cards[0].edited || result.cards[0].detached);
  }
});

test('AB and ABC plans use the same actual seed, scene, negative and characters, overriding stale variants and per-request seed overrides', () => {
  for (const [seed, count] of [[0, 2], [-1, 3]]) {
    const initial = styleEdit({ prompt: 'castle' }, '1::artist:old::');
    const base = {
      ...defaults(), ...asPrompt(initial), seed, n: 3, stream: true, negative: 'text', quality: false,
      characters: [{ prompt: 'blue hair', negative: 'glasses', x: 0.5, y: 0.5 }],
      overrides: { seed: 999 }, extraJSON: '{"seed":888,"n_samples":4}',
    };
    const config = {
      ...comparisonDefaults(), locked: false, rounds: 6, noAnlas: true,
      overrides: { B: { steps: 40, prompt: 'stale' }, C: { negative: 'stale' } },
    };
    const original = structuredClone({ base, config });
    const texts = ['alpha', 'beta', 'gamma'].slice(0, count).map(name => recipeText([row(name, 1.15)]));
    const prepared = styleComparison(base, config, texts);
    let nextSeed = 123;
    const plan = planComparison(prepared.state, prepared.config, { seedFactory: () => nextSeed++ });
    assert.deepEqual({ base, config }, original);
    assert.equal(plan.noAnlas, true);
    assert.equal(plan.locked, false);
    assert.equal(plan.rounds, 1);
    assert.equal(plan.mode, count === 2 ? 'AB' : 'ABC');
    assert.equal(plan.jobs.length, count);
    for (const [index, job] of plan.jobs.entries()) {
      const { input, parameters } = job.payload.novelai.body;
      assert.equal(input, 'castle, ' + texts[index]);
      assert.equal(parameters.v4_prompt.caption.base_caption, input);
      assert.equal(parameters.v4_prompt.caption.char_captions[0].char_caption, 'blue hair');
      assert.equal(parameters.v4_negative_prompt.caption.char_captions[0].char_caption, 'glasses');
      assert.equal(parameters.negative_prompt, 'text');
      assert.equal(parameters.seed, seed < 0 ? 123 : seed);
      assert.equal(parameters.n_samples, 1);
      assert.equal(job.state.stream, false);
      assert.equal(job.state.promptCards.length, 1);
      assert.equal(job.state.promptCards[0].styleDraw, true);
      assert.equal(JSON.stringify(job.payload).includes('styleDraw'), false);
    }
  }
  for (const texts of [[], ['a'], ['a', 'a'], ['a', 'b', 'c', 'd']]) {
    assert.throws(() => styleComparison(defaults(), comparisonDefaults(), texts), /不同/);
  }
});

import test from 'node:test';import assert from 'node:assert/strict';
import {defaults} from '../src/lib/request.mjs';import {MODEL_IDS,switchModel} from '../src/lib/model-policy.mjs';import {mergeReferenceDrafts} from '../src/lib/reference-drafts.mjs';
const full=MODEL_IDS[1],curated=MODEL_IDS[2],stored={_shared:{precise:[{id:'saved-shared',image:'image'}]},[full]:{precise:[{id:'saved-shared',image:'image'}],referenceMode:'precise'},[curated]:{vibes:[{id:'saved-curated',encoding:'encoded'}],referenceMode:'vibe'}};
test('editing unrelated prompt before reference hydration keeps shared precise and model vibes',()=>{
 const initial=defaults(full),next=mergeReferenceDrafts(initial,{...initial,prompt:'user typing'},stored);assert.equal(next.prompt,'user typing');assert.equal(next.precise[0].id,'saved-shared');assert.equal(next.modelDrafts[curated].vibes[0].id,'saved-curated');
});
test('early model switch keeps shared precise references and per-model vibes without overwriting',()=>{
 const initial=defaults(full),next=mergeReferenceDrafts(initial,switchModel(initial,curated),stored);assert.equal(next.model,curated);assert.equal(next.vibes[0].id,'saved-curated');assert.equal(next.precise[0].id,'saved-shared');
});
test('deliberate reference edits made during hydration win without dropping unedited fields',()=>{
 const initial=defaults(full),next=mergeReferenceDrafts(initial,{...initial,precise:[{id:'new'}]},stored);assert.equal(next.precise[0].id,'new');assert.equal(next.referenceMode,'precise');
});

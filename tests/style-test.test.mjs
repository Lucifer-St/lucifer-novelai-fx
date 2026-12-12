import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planStyleTest,recordStyleTest} from '../src/lib/style-test.mjs';
import {defaults,buildRequest} from '../src/lib/request.mjs';
import {MODEL_IDS,DEFAULT_MODEL} from '../src/lib/model-policy.mjs';

for(const model of MODEL_IDS){
  for(const effort of model===DEFAULT_MODEL?['medium','high']:['high']){
    test('1girl uses standard defaults for '+model+' '+effort+', one sample, no image or character',()=>{
      const text='0.7::artist:ink::, 1.2::artist:rain::';
      const {payload,meta}=planStyleTest(text,model,effort,0);
      const {input,action,parameters:p}=payload.novelai.body;
      const expected=defaults(model);
      assert.deepEqual(payload,buildRequest({...expected,effort,prompt:'1girl, '+text,seed:0,n:1}));
      assert.equal(action,'generate');
      assert.equal(p.width,expected.width);
      assert.equal(p.height,expected.height);
      assert.equal(p.seed,0);
      assert.equal(p.n_samples,1);
      assert.equal(p.image,undefined);
      assert.equal(p.director_reference_images,undefined);
      assert.ok(input.startsWith('1girl, '+text));
      assert.equal(meta.text,text);
    });
  }
}
test('job transitions stay bound to each trial even if the drawer closes',()=>{
  const meta={text:'test',model:DEFAULT_MODEL,effort:'high',seed:33};
  let items=recordStyleTest([],meta,{id:'a',status:'running'});
  assert.equal(items[0].running,true);
  items=recordStyleTest(items,meta,{id:'a',status:'success',result:{images:[{url:'/api/results/a.png'}]}});
  assert.equal(items.length,1);
  assert.equal(items[0].url,'/api/results/a.png');
  items=recordStyleTest(items,{...meta,seed:34},{id:'b',status:'failed',error:{message:'unknown'}});
  assert.equal(items[0].error,'unknown');
  assert.equal(items[1].seed,33);
});

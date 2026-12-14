import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changeContext,comparisonDetails,imageDifferences} from '../src/lib/compare-images.mjs';

const prefix='weathered canvas, '.repeat(70);
function sample({scene='summer',role='ribbon',x=.28,negativeX=x,seed=0}={}){
 const condition=(base,word,value)=>({caption:{base_caption:base,char_captions:[
  {char_caption:word,centers:[{x:value,y:.5}]},
 ]}});
 return {prompt:scene,final_prompt:scene,seed:String(seed),metadata:{
  parameters:{seed,v4_prompt:condition(scene,prefix+role,x),v4_negative_prompt:condition('','',negativeX)},
 }};
}
test('long role prompts keep changes beyond character 120, full text and exact added tags',()=>{
 const rows=imageDifferences(sample(),sample({role:'ribbon, torn jacket, torn jacket'}));
 assert.equal(rows.length,1);
 const [row]=rows;
 assert.equal(row.title,'角色 1 正面提示词');
 assert.deepEqual(row.added,['torn jacket','torn jacket']);
 assert.equal(row.after,prefix+'ribbon, torn jacket, torn jacket');
 const [,excerpt]=changeContext(row.before,row.after);
 assert.ok(excerpt.prefix.startsWith('…'));
 assert.equal(excerpt.change,', torn jacket, torn jacket');
});
test('scene prompt mirrors, Seed zero, weight and tag order remain distinguishable',()=>{
 const rows=imageDifferences(sample(),sample({scene:'forest',seed:1}));
 assert.equal(rows.length,2);
 assert.equal(rows[0].fields.length,3);
 assert.equal(rows[1].kind,'Seed');
 assert.equal(rows[1].before,'0');
 assert.equal(imageDifferences(sample({role:'a,b'}),sample({role:'b,a'}))[0].kind,'顺序');
 assert.equal(imageDifferences(sample({role:'1.2::abc::'}),sample({role:'1.6::abc::'}))[0].kind,'权重');
 const other=sample({scene:'forest'});
 other.metadata.parameters.v4_prompt.caption.base_caption='different';
 assert.equal(imageDifferences(sample(),other).length,2);
});
test('matching positive and negative positions merge, contradictions retain both fields and warn',()=>{
 const a=sample(),b=sample({x:.72});
 const [row,...rest]=imageDifferences(a,b);
 assert.equal(rest.length,0);
 assert.deepEqual([row.title,row.before,row.after,row.fields.length],['角色 1 X',.28,.72,2]);
 a.characters=b.characters=[{name:'North'}];
 assert.equal(imageDifferences(a,b)[0].title,'North X');
 const contradictory=imageDifferences(a,sample({x:.72,negativeX:.28}));
 assert.equal(contradictory.length,2);
 assert.ok(contradictory.every(d=>d.warning&&d.fields.length===1));
});
test('public ABC receipts support B-to-C comparisons across rounds without assuming missing fields',()=>{
 const [a,b,c]=comparisonDetails([
  {variant:'A',seed:0,diff:[]},
  {variant:'B',seed:0,diff:[{key:'input',before:'sea',after:'town'}]},
  {variant:'C',seed:2,diff:[{key:'steps',before:12,after:18}]},
 ]);
 assert.equal(imageDifferences(a,b).length,1);
 assert.deepEqual(imageDifferences(b,c).map(x=>[x.title,x.before,x.after]),[['正面提示词','town','sea'],['Seed',0,2],['步数',12,18]]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {pickHistory,pickOutput,pickRows,pickShortcut,visiblePicks} from '../src/lib/pick.mjs';

test('multi-image filtering keeps original indices and never admits hidden, unknown or unpicked keys into SFW references',()=>{
 const entries=new Map([['batch',{id:'batch',images:['a','b','c','d','e','f'].map(url=>({url}))}]]);
 const images=[
  {key:'batch:5',mark:'picked',rating:'unknown'},
  {key:'batch:3',mark:'picked',rating:'sfw',private:true},
  {key:'batch:2',mark:'picked',rating:'sfw'},
  {key:'batch:0',mark:'hold',rating:'sfw',repair:{x:0,y:0,note:''}},
 ];
 const rows=pickRows({images},entries,new Set());
 const hidden=new Set(['batch:3']);
 const selected=rows.filter(row=>row.mark==='picked').map(row=>row.key);
 const byKey=new Map(rows.map(row=>[row.key,row]));
 assert.deepEqual(pickOutput(selected,byKey,true).map(row=>row.url),['c']);
 assert.deepEqual(pickOutput(selected,byKey,false).map(row=>row.url),['f','c']);
 assert.deepEqual(visiblePicks(rows,hidden,'picked','sfw').map(row=>row.key),['batch:2']);
 assert.deepEqual(visiblePicks(rows,hidden,'repair').map(row=>row.image_index),[0]);
 const history=pickHistory(entries,new Set(byKey.keys()),hidden);
 assert.deepEqual(history[0].images.map(img=>img?.url),['a',undefined,'c',undefined,undefined,'f']);
 assert.equal(entries.get('batch').images[3].url,'d');
});

test('keyboard controls leave native modifiers, IME, editors and handled viewer events untouched',()=>{
 const event={target:{},key:'2'};
 for(const prop of ['defaultPrevented','altKey','ctrlKey','metaKey','shiftKey','repeat','isComposing'])assert.equal(pickShortcut({...event,[prop]:true}),'');
 assert.equal(pickShortcut({...event,keyCode:229}),'');
 assert.equal(pickShortcut({...event,nativeEvent:{isComposing:true}}),'');
 assert.equal(pickShortcut({...event,target:{isContentEditable:true}}),'');
 assert.equal(pickShortcut({...event,target:{closest:()=>true}}),'');
 assert.equal(pickShortcut(event),'picked');
 assert.equal(pickShortcut({...event,key:'ArrowLeft',repeat:true}),'ArrowLeft');
});

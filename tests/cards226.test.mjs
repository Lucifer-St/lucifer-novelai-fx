import test from 'node:test';
import assert from 'node:assert/strict';
import {cardOriginal,cardVersion,changeCard,cloneCharacterWithCards,insertCard,rebaseCards,removeCard,replaceRangeCards,validCards} from '../src/lib/prompt-cards.mjs';
import {buildRequest,defaults,exportPreset,stateFromPayload} from '../src/lib/request.mjs';
import {characterField,readPromptTarget,writePromptTarget} from '../src/lib/prompt-targets.mjs';

const style={id:'style-fixture',title:'水彩',kind:'style',text:'watercolor',revision:2};
const negative={id:'negative-fixture',title:'旧负面',kind:'negative',text:'blur, old tag, grain, old tag, border',revision:6};
const newer={...negative,text:'blur, grain, border',revision:7};
const update=entry=>({type:'update',entry});
const request=(prompt,cards)=>buildRequest({...defaults(),quality:false,prompt,promptCards:cards,seed:0});
const single=()=>insertCard('',0,0,style);
function assertRequest(payload){
 assert.doesNotMatch(JSON.stringify(payload),/style-fixture|negative-fixture|originalText|textDigest|promptCards|negativeCards|instanceId/);
}

test('T1 whole-card replacement retains the original and restoring it never changes the wire schema',()=>{
 const initial=single(),text='ordinary scene';
 const cards=rebaseCards(initial.text,text,initial.cards,{before:initial.text,start:0,end:initial.text.length});
 assert.equal(cards[0].edited,true);
 assert.equal(cards[0].detached,false);
 assert.equal(cards[0].revision,2);
 assert.equal(cardOriginal(cards[0]),style.text);
 assert.equal(cardVersion(cards[0],style),'current');
 const payload=request(text,cards);
 assert.equal(payload.novelai.body.input,text);
 assertRequest(payload);
 const restored=changeCard(text,cards,cards[0].instanceId,'prompt',{type:'restore'});
 assert.equal(restored.text,style.text);
 assert.deepEqual(restored.cards,initial.cards);
 assert.deepEqual(rebaseCards(text,style.text,cards),initial.cards);
 assert.deepEqual(replaceRangeCards(text,'',cards,0,text.length),[]);
});

test('T1 beforeinput uses exact boundaries with repeated cards, pasted prefixes, Chinese edits and weights',()=>{
 const initial=single(),id=initial.cards[0].instanceId;
 const pair=insertCard(initial.text,0,0,style,initial.cards);
 assert.equal(pair.cards[0].start,style.text.length+2);
 assert.equal(pair.cards[1].start,0);
 assert.equal(removeCard(pair.text,pair.cards,pair.cards[1].instanceId).text,style.text);
 const crossed=rebaseCards(pair.text,'watercolor, night',pair.cards,{before:pair.text,start:0,end:pair.text.length});
 assert.ok(crossed.every(c=>c.detached));
 assert.equal(removeCard('watercolor, night',crossed,id).text,'watercolor, night');
 assert.equal(changeCard('watercolor, night',crossed,id,'prompt',{type:'restore'}),null);
 const unlinked=changeCard('watercolor, night',crossed,id,'prompt',{type:'unlink'});
 assert.equal(unlinked.cards.length,1);
 assert.equal(unlinked.text,'watercolor, night');
 const left=rebaseCards(style.text,'水'+style.text,initial.cards,{before:style.text,start:0,end:0});
 const right=rebaseCards('水'+style.text,'水'+style.text+'彩',left);
 assert.equal(removeCard('水'+style.text+'彩',right,id).text,'水彩');
 const weighted='1.05::watercolor::';
 const extended=replaceRangeCards(initial.text,weighted,initial.cards,0,initial.text.length);
 assert.equal(extended[0].text,weighted);
 assert.equal(extended[0].edited,true);
 const changed=rebaseCards(weighted,'1.15::水彩::',extended);
 assert.equal(cardOriginal(changed[0]),style.text);
 assert.equal(changed[0].edited,true);
 const twice=insertCard('abc',0,0,{...style,text:'abc'});
 const repeat=rebaseCards('aa','a',[{...twice.cards[0],start:1,end:2,text:'a'}],{before:'aa',start:1,end:1,inputType:'deleteContentBackward'});
 assert.equal(repeat[0].start,0);
});

test('T1 a second card inserted inside another detaches its parent instead of swallowing it',()=>{
 const initial=single();
 const nested=insertCard(initial.text,5,5,{...style,id:'sun',text:'sun'},initial.cards);
 assert.equal(nested.cards[0].detached,true);
 assert.equal(removeCard(nested.text,nested.cards,initial.cards[0].instanceId).text,nested.text);
 assert.equal(removeCard(nested.text,nested.cards,nested.cards[1].instanceId).text,initial.text);
});

test('T2 a revision 6 negative draft keeps edited text until explicit update, including separators and adjacent cards',()=>{
 const old=insertCard('keep',4,4,negative,[],'negative');
 const both=insertCard(old.text,old.text.length,old.text.length,style,old.cards,'negative');
 const first=both.cards[0],edit=changeCard(both.text,both.cards,first.instanceId,'negative',{type:'edit',text:', local words'});
 assert.equal(edit.text,'keep, local words, watercolor');
 assert.equal(edit.cards[0].edited,true);
 assert.equal(cardVersion(edit.cards[0],newer),'newer');
 assert.equal(cardVersion(edit.cards[0],{...newer,revision:6}),'conflict');
 assert.equal(cardVersion(edit.cards[0],{...newer,id:'another'}),'unavailable');
 const snapshot=exportPreset({...defaults(),prompt:'garden',negative:edit.text,negativeCards:edit.cards}).state;
 assert.deepEqual(snapshot.negativeCards,edit.cards);
 const payload=buildRequest(snapshot);
 assert.equal(payload.novelai.body.parameters.negative_prompt,edit.text);
 assertRequest(payload);
 const restored=changeCard(edit.text,edit.cards,first.instanceId,'negative',{type:'restore'});
 assert.equal(restored.text,both.text);
 assert.equal(restored.cards[0].revision,6);
 const updated=changeCard(edit.text,edit.cards,first.instanceId,'negative',update(newer));
 assert.equal(updated.text,'keep, blur, grain, border, watercolor');
 assert.equal(updated.cards[0].revision,7);
 assert.equal(updated.cards[0].edited,false);
 assert.equal(updated.cards[0].instanceId,first.instanceId);
 assert.equal(updated.cards[1].start,updated.text.indexOf(', watercolor'));
 assert.ok(validCards(updated.cards,updated.text).every(c=>!c.detached));
 assert.equal(cardVersion(updated.cards[0],newer),'current');
 assert.equal(changeCard(updated.text,updated.cards,first.instanceId,'negative',update(negative)),null);
 assert.equal(negative.text,'blur, old tag, grain, old tag, border');
});

test('T2 no historical version or text inferred by title, matching text, or a plain request',()=>{
 const text=negative.text;
 const legacy={instanceId:'legacy',presetId:negative.id,title:negative.title,text,start:0,end:text.length};
 assert.equal(cardVersion(legacy,negative),'unknown');
 assert.equal(cardVersion({...legacy,presetId:undefined},negative),'unknown');
 assert.equal(cardVersion(legacy,newer),'unknown');
 assert.equal(cardOriginal({...legacy,edited:true}),null);
 assert.equal(changeCard(text,[{...legacy,edited:true}],legacy.instanceId,'negative',{type:'restore'}),null);
 assert.equal(changeCard(text,[legacy],legacy.instanceId,'negative',update({...newer,id:'another'})),null);
 const edited=rebaseCards(text,'changed',[legacy]);
 assert.equal(cardOriginal(edited[0]),text);
 assert.equal(cardVersion(edited[0],newer),'unknown');
 const parsed=stateFromPayload(request(text,[]));
 assert.deepEqual(parsed.promptCards,[]);
 assert.deepEqual(parsed.negativeCards,[]);
});

test('T1/T2 role identity survives reorder and pause, with no card metadata on the wire',()=>{
 const field=characterField('b','negative');
 const old=insertCard('',0,0,negative,[],field);
 assert.equal(old.cards[0].characterId,'b');
 assert.equal(old.cards[0].field,'negative');
 assert.equal(validCards(old.cards,old.text,characterField('a','negative'))[0].detached,true);
 const role=id=>({id,prompt:id,negative:'safe',enabled:true,x:.5,y:.5});
 const state=writePromptTarget({...defaults(),prompt:'garden',characters:[role('a'),role('b')]},field,old.text,old.cards);
 state.characters.reverse();
 assert.equal(readPromptTarget(state,field).cards[0].instanceId,old.cards[0].instanceId);
 assert.equal(buildRequest(state).novelai.body.parameters.v4_negative_prompt.caption.char_captions[0].char_caption,negative.text);
 state.characters[0].enabled=false;
 const payload=buildRequest(state);
 assert.deepEqual(payload.novelai.body.parameters.v4_negative_prompt.caption.char_captions.map(c=>c.char_caption),['safe']);
 assertRequest(payload);
 assert.equal(readPromptTarget(state,field).text,negative.text);
});

test('T1 applying a saved character creates independent spans but retains its source versions and detached state',()=>{
 const positive=insertCard('',0,0,style,[],characterField('b','prompt'));
 const old=insertCard('',0,0,negative,[],characterField('b','negative'));
 const character={id:'b',prompt:positive.text,promptCards:positive.cards,negative:old.text,negativeCards:old.cards};
 const copy=cloneCharacterWithCards(character);
 assert.notEqual(copy.id,character.id);
 for(const key of ['prompt','negative']){
  const [card]=copy[key+'Cards'],[source]=character[key+'Cards'];
  assert.notEqual(card.instanceId,source.instanceId);
  assert.equal(card.characterId,copy.id);
  assert.equal(source.characterId,'b');
  assert.equal(card.revision,source.revision);
  assert.equal(card.originalText,source.originalText);
  assert.equal(validCards([card],copy[key],characterField(copy.id,key))[0].detached,false);
 }
 const mismatched=cloneCharacterWithCards({...character,id:'someone-else'});
 assert.equal(mismatched.promptCards[0].detached,true);
 assert.equal(mismatched.negativeCards[0].detached,true);
});

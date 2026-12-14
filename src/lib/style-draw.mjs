import {normalizeTag} from './tag-suggestions.mjs';
import {tokenizePromptWeights} from './prompt-weights.mjs';
import {insertCard,validCards} from './prompt-cards.mjs';

export const DEFAULT_DRAW={source:'codex',size:4,low:0.7,high:1.4,boost:5,guarantee:0,pins:[],stars:[],blocked:[],custom:[]};
export const MAX_ARTISTS=12;
const cents=n=>Math.round(n*100)/100;
export const artistName=value=>{
  const name=normalizeTag(value??'').replace(/^artist\s*:\s*/,'');
  return name.length<=100&&!/[,，:|{}\[\]<>]/.test(name)?name:'';
};

export function extractArtists(text,known){
  const found=new Map();
  // Separate a trailing digit in the handle from a closing weight delimiter.
  const source=String(text||'')
    .replace(/(artist\s*:\s*[^:,，\n|{}\[\]]{0,100}\d\.?)(?=::)/gi,'$1 ')
    .replace(/([^:,，\n|{}\[\]]{1,100}\d\.?)(?=::\s*(?:$|[,，\n|{}\[\]]))/g,
      token=>known?.has(artistName(token))?token+' ':token);
  for(const part of tokenizePromptWeights(source)){
    if(part.kind!=='text'||part.weight<=0)continue;
    for(const token of part.text.split(/[,，\n|]/)){
      const name=artistName(token);
      if(!name||(!/^\s*artist\s*:/i.test(token)&&!known?.has(name)))continue;
      if(!found.has(name))found.set(name,{name,weight:cents(Math.min(3,Math.max(0.1,part.weight)))});
    }
  }
  return [...found.values()];
}

export const recipeText=hand=>hand.map(({name,weight})=>weight+'::artist:'+name+(/\d\.?$/.test(name)?' ::':'::')).join(', ');
export const handKey=hand=>hand.map(a=>a.name).sort().join('|');

export function drawHand(pool,settings,{fixed=[],avoid=[],recent=[],random=Math.random}={}){
  const {low,high,size,boost,guarantee,blocked,stars,pins}=settings;
  if(!Number.isInteger(size)||size<1||size>MAX_ARTISTS)throw Error('每张选 1–12 位画师。');
  if(!(low>=0.1&&high<=3&&low<=high))throw Error('权重范围须在 0.1–3 之间，下限不能超过上限。');
  if(!(boost>=1&&boost<=100&&Number.isInteger(guarantee)&&guarantee>=0&&guarantee<=size))throw Error('收藏倍率须为 1–100，保底人数不能超过每张人数。');
  const weight=()=>cents(low+random()*(high-low));
  const result=fixed.map(a=>({...a}));
  const excluded=new Set([...blocked,...avoid]);
  const liked=new Set(stars);
  for(const a of fixed){
    if(excluded.has(a.name))throw Error('锁定画师与排除名单冲突，请先解锁或取消排除。');
    excluded.add(a.name);
  }
  for(const name of pins){
    if(result.some(a=>a.name===name))continue;
    if(excluded.has(name))throw Error('必出画师与排除名单冲突。');
    result.push({name,weight:weight()});
    excluded.add(name);
  }
  if(result.length>size)throw Error('必出和锁定的人数超过卡容量，请先减少必出画师。');
  const candidates=[...new Set(pool)].filter(name=>!excluded.has(name));
  if(candidates.length<size-result.length)throw Error('可用画师不足，请减少人数、取消屏蔽或扩大画师池。');
  const need=Math.max(0,guarantee-result.filter(a=>liked.has(a.name)).length);
  const favorites=candidates.filter(name=>liked.has(name));
  if(need>favorites.length||need>size-result.length)throw Error('无法满足收藏保底，请增加池内收藏画师或降低保底人数。');
  const used=new Set(recent);
  // Draw without replacement. Recent artists are still available for narrow pools.
  function pick(list){
    const score=name=>(liked.has(name)?boost:1)*(used.has(name)?0.12:1);
    let cursor=random()*list.reduce((sum,name)=>sum+score(name),0);
    let i=0;
    while(i<list.length-1&&(cursor-=score(list[i]))>=0)i++;
    const [name]=list.splice(i,1);
    result.push({name,weight:weight()});
    if(list!==candidates)candidates.splice(candidates.indexOf(name),1);
  }
  for(let i=0;i<need;i++)pick(favorites);
  while(result.length<size)pick(candidates);
  return result;
}

// Preserve the exact artist, position and weight in every locked slot.
export function deal(pool,settings,{parent,previous=[],random=Math.random}={}){
  const hands=[];
  const recent=previous.flat().map(a=>a.name);
  const size=parent?.length||settings.size;
  const fixed=parent?.filter(a=>a.locked||settings.pins.includes(a.name))||[];
  if(fixed.length===size)throw Error('这张卡已全部锁定，请先解锁一位画师。');
  for(let i=0;i<3;i++){
    // With a parent, keep the original and vary only the unlocked slots.
    if(parent&&i===0){hands.push(parent);continue;}
    const keep=[...fixed];
    if(parent&&i===1){
      const free=parent.filter(a=>!a.locked&&!settings.pins.includes(a.name)&&!settings.blocked.includes(a.name));
      const available=size-new Set([...fixed.map(a=>a.name),...settings.pins]).size;
      const count=Math.min(Math.max(0,available-1),Math.ceil(free.length/2));
      for(let n=0;n<count&&free.length;n++)keep.push(free.splice(Math.floor(random()*free.length),1)[0]);
    }
    let hand;
    for(let attempt=0;attempt<4;attempt++){
      let next;
      try{next=drawHand(pool,{...settings,size},{fixed:keep,recent,random});}
      catch(error){
        if(keep.length===fixed.length)throw error;
        keep.splice(fixed.length);
        next=drawHand(pool,{...settings,size},{fixed:keep,recent,random});
      }
      const rest=next.slice(keep.length);
      hand=parent?parent.map(a=>keep.includes(a)?a:rest.shift()):next;
      if(!hands.some(other=>handKey(other)===handKey(hand)))break;
    }
    if(!hands.some(other=>recipeText(other)===recipeText(hand))){
      hands.push(hand);recent.push(...hand.map(a=>a.name));
    }
  }
  return hands;
}

export function replaceOne(hand,index,pool,settings,random=Math.random){
  const current=hand[index];
  if(current.locked||settings.pins.includes(current.name))throw Error('请先取消这位画师的锁定或必出。');
  const others=hand.filter((_,i)=>i!==index);
  const drawn=drawHand(pool,{...settings,size:hand.length},{fixed:others,avoid:[current.name],random});
  return hand.map((a,i)=>i===index?drawn.at(-1):a);
}

export function weightStudy(hand,name){
  const artist=hand.find(a=>a.name===name);
  if(!artist||artist.locked)throw Error('请先解除这位画师的锁定。');
  const w=artist.weight;
  const weights=w<=0.1?[w,w+0.25,w+0.5]:w>=3?[w-0.5,w-0.25,w]:[Math.max(0.1,w-0.25),w,Math.min(3,w+0.25)];
  return weights.map(weight=>hand.map(a=>a===artist?{...a,weight:cents(weight)}:a));
}

// Only show a previous test when the complete recipe occurs in its actual
// prompt. Never assume that the current card letter matches a job's variant.
export function matchedSample(hand,records){
  const recipe=recipeText(hand);
  for(const record of records){
    for(const job of record?.jobs||[]){
      const image=job.result?.images?.[0];
      if(job.status!=='success'||!image?.url?.startsWith('/api/results/'))continue;
      const prompt=job.result.prompt||'';
      const pos=prompt.indexOf(recipe);
      if(pos<0||(pos>0&&!/[\s,]/.test(prompt[pos-1])))continue;
      if(recipeText(extractArtists(prompt))!==recipe)continue;
      return {url:image.url,seed:job.seed,variant:job.variant};
    }
  }
  return null;
}

export function mixHands(a,b,settings,random=Math.random){
  const parents=[...a,...b];
  const pool=[...new Set(parents.map(row=>row.name))];
  const fixed=[...new Map(parents.filter(row=>row.locked).map(row=>[row.name,row])).values()];
  if(parents.some(row=>row.locked&&fixed.find(f=>f.name===row.name).weight!==row.weight))throw Error('同一画师锁定了不同权重，请先解锁一处。');
  const size=Math.max(a.length,b.length);
  if(size<2)throw Error('混合需要至少一张卡含两位画师。');
  for(const name of settings.pins){
    const parent=parents.find(p=>p.name===name);
    if(parent&&!fixed.some(row=>row.name===name))fixed.push(parent);
  }
  for(const hand of [a,b]){
    if(hand.some(row=>fixed.some(f=>f.name===row.name)))continue;
    const eligible=hand.filter(row=>!settings.blocked.includes(row.name));
    if(!eligible.length)throw Error('其中一张卡的画师已全部屏蔽。');
    const favorites=eligible.filter(row=>settings.stars.includes(row.name));
    const options=settings.guarantee&&favorites.length?favorites:eligible;
    fixed.push(options[Math.floor(random()*options.length)]);
  }
  const result=drawHand(pool,{...settings,size},{fixed,random});
  return result.map(row=>row.locked?row:parents.find(p=>p.name===row.name)||row);
}

// Only replace a previous untouched draw. Handwritten text and user cards survive.
export function styleEdit(state,text){
  const before=state.prompt||'';
  const cards=validCards(state.promptCards,before);
  const previous=cards.find(c=>c.styleDraw&&!c.edited&&!c.detached);
  const edit=insertCard(before,previous?.start??before.length,previous?.end??before.length,
    {category:'画风',title:'画风抽卡',text},cards);
  edit.cards.at(-1).styleDraw=true;
  return edit;
}

export function styleComparison(base,config,texts){
  if(texts.length<2||texts.length>3||new Set(texts).size!==texts.length)throw Error('请选择 2 或 3 张不同的配方。');
  let extra;
  try{extra=JSON.parse(base.extraJSON||'{}');}catch{throw Error('请先修正扩展参数 JSON。');}
  if(Object.hasOwn(extra||{},'v4_prompt')||Object.hasOwn(base.overrides||{},'v4_prompt')){
    throw Error('专家参数 v4_prompt 会覆盖画风对照。请先移除该覆盖。');
  }
  const variants=texts.map(text=>{
    const edit=styleEdit(base,text);
    return {prompt:edit.text,promptCards:edit.cards};
  });
  return {
    state:{...base,...variants[0]},
    config:{...config,enabled:true,mode:variants.length===2?'AB':'ABC',rounds:1,locked:false,
      overrides:{B:variants[1],C:variants[2]||{}}},
  };
}

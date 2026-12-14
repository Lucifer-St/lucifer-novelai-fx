import {buildRequest,validateRequest,newSeed} from './request.mjs';
import {opusEligibility,quoteAnlas} from './anlas.mjs';
export const COMPARISON_FIELDS=['prompt','negative','promptCards','negativeCards','characters','coords','quality','qualityPreset','steps','scale','sampler','cfg_rescale','strength','noise','overrides','extraJSON','effort'];
export function comparisonDefaults(saved={}){return {version:1,enabled:false,noAnlas:!!saved.noAnlas,mode:saved.mode==='AB'?'AB':'ABC',rounds:1,locked:saved.locked===true,overrides:{B:saved.overrides?.B||{},C:saved.overrides?.C||{}}};}
export function disarmedComparisonConfig(config){
 return {...config,enabled:false,rounds:1,locked:false};
}
export function variantState(base,config,variant='A'){
 if(variant==='A')return base;const changes=config.overrides?.[variant]||{};
 return {...base,...Object.fromEntries(Object.entries(changes).filter(([key])=>COMPARISON_FIELDS.includes(key)))};
}
export function variantEdits(base,config,variant){const state=variantState(base,config,variant);return COMPARISON_FIELDS.filter(k=>!k.endsWith('Cards')&&JSON.stringify(base[k])!==JSON.stringify(state[k])).map(key=>({key,before:base[key],after:state[key]}));}
export function comparisonRequestState(base,config,variant,seed){
 const source=variantState(base,config,variant),overrides={...source.overrides};delete overrides.seed;delete overrides.n_samples;
 const extra=JSON.parse(source.extraJSON||'{}');delete extra.seed;delete extra.n_samples;
 return {...source,seed,n:1,stream:false,overrides,extraJSON:JSON.stringify(extra)};
}
// Compare native request values. Preserve array order but ignore JSON key
// ordering and avoid serializing shared source/reference images while typing.
function sameValue(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameValue(v,b[i]));
 return [...new Set([...Object.keys(a),...Object.keys(b)])].every(key=>sameValue(a[key],b[key]));
}
function nativeDiff(a,b){
 const changes=[];
 function compare(left,right,skip){
  for(const key of new Set([...Object.keys(left),...Object.keys(right)])){
   if(key!==skip&&!sameValue(left[key],right[key]))changes.push({key,before:left[key],after:right[key]});
  }
 }
 compare(a,b,'parameters');
 compare(a.parameters,b.parameters,'stream');
 return changes;
}
function describeVariants(variants,rounds,locked){
 const groups=[],diffs={};
 for(const {variant,payload} of variants){
  const body=payload.novelai.body;
  diffs[variant]=nativeDiff(variants[0].payload.novelai.body,body);
  const group=groups.find(g=>!nativeDiff(g.body,body).length);
  if(group)group.labels.push(variant);
  else groups.push({body,labels:[variant]});
 }
 // Seeds are shared within a round and guaranteed distinct across unlocked rounds.
 const summary={submissions:variants.length*rounds,combinations:groups.length*(locked?1:rounds),groups:groups.map(g=>g.labels)};
 return {summary,diffs};
}
function comparisonShape(config){
 if(!config.enabled||!['AB','ABC'].includes(config.mode))throw new Error('请先开启 A/B/C 对照。');
 const rounds=Number(config.rounds);if(!Number.isInteger(rounds)||rounds<1||rounds>20)throw new Error('对照轮数须为 1–20。');
 return {rounds,labels:[...config.mode]};
}
export function comparisonPreview(base,config){
 const {rounds,labels}=comparisonShape(config);
 const variants=labels.map(variant=>({variant,payload:buildRequest(comparisonRequestState(base,config,variant,0))}));
 return describeVariants(variants,rounds,config.locked);
}
export function variantDiff(base,config,variant){
 const request=label=>buildRequest(comparisonRequestState(base,config,label,0)).novelai.body;
 return nativeDiff(request('A'),request(variant));
}
function checkZeroCost(payload,variant,pricingPolicy,calibrations){
 const check=opusEligibility(payload);
 const quote=quoteAnlas(payload,calibrations,{policy:pricingPolicy});
 if(pricingPolicy==='opus'&&check.eligible&&quote.known&&quote.amount===0)return;
 const reason=pricingPolicy!=='opus'?'当前计数规则是付费 / 额度用尽'
  :!check.eligible?check.reason
  :!quote.known||!Number.isFinite(quote.amount)?'费用未知'
  :`单张预估 ${quote.amount} Anlas${quote.vibeExtra?'（含 Vibe 附加费）':''}`;
 throw new Error(`方案 ${variant} 不符合 0 Anlas 模式：${reason}。本组尚未提交。`);
}
export function planComparison(base,config,{seedFactory=newSeed,pricingPolicy='opus',calibrations=[]}={}){
 const {rounds,labels}=comparisonShape(config);
 const jobs=[],usedSeeds=new Set();
 const first=Number(base.seed)>=0?Number(base.seed):seedFactory();
 for(let round=1;round<=rounds;round++){
  let seed=config.locked||round===1?first:seedFactory();
  if(!config.locked)while(usedSeeds.has(seed))seed=(seed+1)>>>0;
  usedSeeds.add(seed);
  for(const variant of labels){const state=structuredClone(comparisonRequestState(base,config,variant,seed));
   const payload=validateRequest(state,buildRequest(state,{resolveSeed:true}));
   if(config.noAnlas)checkZeroCost(payload,variant,pricingPolicy,calibrations);
   jobs.push({round,variant,seed,payload,state});
  }
 }
 const {summary,diffs}=describeVariants(jobs.slice(0,labels.length),rounds,config.locked);
 for(const job of jobs)job.diff=diffs[job.variant];
 return {version:1,noAnlas:!!config.noAnlas,mode:config.mode,rounds,locked:!!config.locked,summary,jobs};
}

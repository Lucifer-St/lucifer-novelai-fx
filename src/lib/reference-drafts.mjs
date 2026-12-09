import {MODEL_IDS,isReferenceParameter} from './model-policy.mjs';
export const referencePart=state=>({vibes:state?.vibes||[],precise:state?.precise||[],referenceMode:state?.referenceMode||'off',normalize:state?.normalize??true});
const modelReferencePart=state=>({vibes:state?.vibes||[],referenceMode:state?.referenceMode||'off',normalize:state?.normalize??true});
function savedSharedPrecise(saved,currentModel){
 if(Array.isArray(saved?._shared?.precise))return saved._shared.precise;
 if(Array.isArray(saved?.[currentModel]?.precise)&&saved[currentModel].precise.length)return saved[currentModel].precise;
 for(const model of MODEL_IDS)if(Array.isArray(saved?.[model]?.precise)&&saved[model].precise.length)return saved[model].precise;
 return null;
}
export function mergeReferenceDrafts(initial,current,saved={}){
 if(!saved||typeof saved!=='object'||Array.isArray(saved))throw Error('参考图草稿格式无效。');
 const modelDrafts={...current.modelDrafts};
 for(const model of MODEL_IDS){
  const before=modelReferencePart(initial.model===model?initial:initial.modelDrafts?.[model]);
  const now=modelReferencePart(current.model===model?current:current.modelDrafts?.[model]);
  const stored=saved[model]?modelReferencePart(saved[model]):null;
  const merged=Object.fromEntries(Object.keys(now).map(key=>[key,stored&&JSON.stringify(before[key])===JSON.stringify(now[key])?stored[key]:now[key]]));
  modelDrafts[model]={...modelDrafts[model],...merged};
 }
 const beforePrecise=initial.precise||[];
 const nowPrecise=current.precise||[];
 const storedPrecise=savedSharedPrecise(saved,current.model);
 const precise=storedPrecise&&JSON.stringify(beforePrecise)===JSON.stringify(nowPrecise)?storedPrecise:nowPrecise;
 const currentPart=modelReferencePart(modelDrafts[current.model]);
 const referenceMode=current.referenceMode==='precise'?'precise':currentPart.referenceMode;
 return {...current,...currentPart,referenceMode,precise,modelDrafts};
}

export function changeReferenceMode(state,mode){
 let extraJSON=state.extraJSON;
 try{extraJSON=JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(extraJSON||'{}')).filter(([key])=>!isReferenceParameter(key))),null,2);}catch{/* Preserve invalid manual JSON. */}
 return {...state,referenceMode:mode,extraJSON,overrides:Object.fromEntries(Object.entries(state.overrides||{}).filter(([key])=>!isReferenceParameter(key)))};
}

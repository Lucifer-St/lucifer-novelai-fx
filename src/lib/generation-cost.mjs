import {planOpusBatch} from './opus-batch.mjs';
import {quoteAnlas,usesV5Opus} from './anlas.mjs';
import {opusEstimate} from './opus-usage.mjs';
import {buildRequest} from './request.mjs';
import {comparisonRequestState} from './comparison.mjs';

// Quote each actual single-image variant once, then multiply by rounds. Do not
// allocate a complete generation plan (and its image copies) while typing.
function costDetails(plans,calibrations,policy){
 const details=plans.map(({payload,label,repeats})=>{
  const body=payload.novelai.body,params=body.parameters;
  const quote=quoteAnlas(payload,calibrations,{policy});
  const usage=opusEstimate(payload,policy);
  return {label,repeats,model:body.model,steps:params.steps,images:params.n_samples??1,
   precise:params.director_reference_images?.length||0,vibes:params.reference_image_multiple?.length||0,
   v5:usesV5Opus(body.model),opusPercent:usage.percent,quote};
 });
 const totalQuote=details.every(d=>d.quote.known&&Number.isFinite(d.quote.amount))
   ?details.reduce((sum,d)=>sum+d.quote.amount*d.repeats,0):null;
 const v5=details.filter(d=>d.v5);
 const opusPercent=v5.length&&v5.every(d=>Number.isFinite(d.opusPercent))
   ?v5.reduce((sum,d)=>sum+d.opusPercent*d.repeats,0):null;
 const conditional=details.some(d=>d.quote.conditional);
 return {details,totalQuote,conditional,opusPercent,hasV5:!!v5.length,
  submissions:details.reduce((n,d)=>n+d.repeats,0),
  imageCount:details.reduce((n,d)=>n+d.images*d.repeats,0),
  summary:(totalQuote==null?'Anlas 未知':`预计 ${totalQuote} Anlas${conditional?'（有条件）':''}`)+' · 网关另计'};
}

function comparisonDetails(base,config,calibrations,policy){
 if(!['AB','ABC'].includes(config.mode)||!Number.isInteger(config.rounds)||config.rounds<1||config.rounds>20)throw Error('对照计划无效。');
 const plans=[...config.mode].map(variant=>({label:variant,repeats:config.rounds,payload:buildRequest(comparisonRequestState(base,config,variant,0))}));
 return costDetails(plans,calibrations,policy);
}

export function quoteComparisonTotal(base,config,calibrations=[],policy='opus'){
 try{return comparisonDetails(base,config,calibrations,policy).totalQuote;}
 catch{return null;}
}
export function generationCostDisplay(amount,{busy=false,comparison=false,policy='opus'}={}){
 if(busy)return {text:'…',description:'任务进行中；当前按钮不显示下一次编辑参数的费用。'};
 if(!Number.isFinite(amount)||amount<0)return {text:'—',description:'本次费用暂无法估算，不代表 0 Anlas。网关另计，可在 Anlas 面板核对或手动标定。'};
 const scope=comparison?'整个对照组':'本次生成';
 return {text:String(amount),description:`${scope}预计消耗 ${amount} Anlas，网关另计。${amount===0&&policy==='opus'?'按有效 Opus 且免费额度足够估算，V5 仍消耗用量额度。':'本地预估，以上游实际结算为准。'}`};
}

// Use this same estimate for the dock, toolbar and ledger. Do not send a
// reference image back through the API just to calculate its local estimate.
export function generationEstimate(base,preview,config,split,ledger){
 const policy=ledger?.pricingPolicy||'opus';
 const calibrations=ledger?.calibrations||[];
 const params=preview?.novelai?.body?.parameters;
 const unknown={totalQuote:null,submissions:null,imageCount:null,summary:'Anlas 未知 · 网关另计',description:'请先检查当前参数'};
 if(config?.enabled){
   try{
    const estimate=comparisonDetails(base,config,calibrations,policy);
    return {...estimate,description:`${config.mode} · ${estimate.submissions} 次 × 1 张`};
   }catch{return unknown;}
 }
 const count=params?.n_samples??1;
 if(!params)return unknown;
 if(!split||count<2){
   return {...costDetails([{payload:preview,repeats:1}],calibrations,policy),description:`1 次 × ${count} 张`};
 }
 const description=`逐张 · ${count} 次 × 1 张`;
 try{
   const {novelai}=preview;
   const candidate={...preview,novelai:{...novelai,body:{...novelai.body,
     parameters:{...params,seed:params.seed===-1?0:params.seed}}}};
   const jobs=planOpusBatch(candidate);
   if(policy==='paid')throw Error('当前计数规则为付费 / 额度用尽。');
   const estimate=costDetails([{payload:jobs[0],repeats:jobs.length}],calibrations,policy);
   if(estimate.totalQuote!==0)throw Error('逐张费用无法确认为 0。');
   return {...estimate,description};
 }catch(e){
   return {...unknown,batchReason:e.message,description};
 }
}

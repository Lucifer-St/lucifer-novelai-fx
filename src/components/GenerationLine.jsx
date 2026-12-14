import {Info,Layers,Shuffle,HardDrive} from 'lucide-react';

// The badge already shows Anlas. This line adds the scope, with full details on demand.
export default function GenerationLine({estimate,params,config,remaining,cacheOnly,onDetails,busy,warning,wait}){
  const {totalQuote,submissions,imageCount,conditional}=estimate;
  const size=params?.width&&params.height?params.width+'×'+params.height:'';
  const seed=params?.seed>=0?'Seed '+params.seed:'随机 Seed';
  const requests=config.enabled?config.mode+' × '+config.rounds+' 轮':
    submissions>1?'逐张 '+imageCount+' 次':imageCount?imageCount+' 张':'参数待检查';
  const quote=totalQuote==null?'估价未知':conditional?'Opus 条件估算':'预估费用';
  const details=[estimate.description,size,config.enabled?'按对照计划分配 Seed':seed,estimate.batchReason||estimate.summary,
    remaining!=null&&'预算剩余 '+remaining+' 次', cacheOnly&&'仅存历史缓存'].filter(Boolean).join(' · ');
  if(busy||warning){
    return <div className={'fx-quote-note fx-quote-message'+(warning||wait?.slow?' is-caution':'')} title={warning||wait?.hint}>
      {warning||wait?.line||'正在处理，可继续编辑或查看历史'}
    </div>;
  }
  return <button className="fx-quote-note" type="button" aria-label="查看本次费用明细" aria-description={details}
    title={details+' · 点击查看明细'} onClick={onDetails}>
    <span className="fx-quote-plan"><Layers size={12}/>{requests}
      {!config.enabled&&size&&<span className="fx-quote-size">{size}</span>}
      {!config.enabled&&remaining==null&&!cacheOnly&&<span className="fx-quote-seed">{params?.seed>=0?seed:<><Shuffle size={12}/>随机</>}</span>}
      {remaining!=null&&<span className="fx-budget-left">余 {remaining} 次</span>}
      {cacheOnly&&<span className="fx-cache-only"><HardDrive size={12}/>仅缓存</span>}
    </span>
    <span className="fx-quote-cost">{quote} · 网关另计<Info size={12}/></span>
  </button>
}

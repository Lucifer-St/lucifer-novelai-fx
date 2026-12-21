import {api} from './api.mjs';
import {resultBlob} from './image.mjs';
import {parseObject,stateFromPayload} from './request.mjs';
import {normalizeImageMetadata,readImageMetadata} from './metadata.mjs';
import {partitionParameters} from './parameter-policy.mjs';
import {imageSeed} from '../../shared/image-seed.mjs';

export function resultRequestUrl(entry,index) {
  return entry?.images?.[index]?.requestUrl || entry?.requestUrl;
}

async function readSavedRequest(entry,index,wholeBatch=false) {
  const image = entry?.images?.[index];
  if (image?.deletedAt) throw Error('所选图片已移除。');
  const url = wholeBatch ? entry.requestUrl : resultRequestUrl(entry,index);
  if (!url) throw Error('这条记录没有保存请求参数。');
  if (typeof url!=='string'||!/^\/api\/results\/(?:[\w-]+\/)*[\w-]+\.json$/.test(url))
    throw Error('历史请求地址无效。');
  const response = await api(url,{redirect:'error'});
  return response.payload || response;
}

export async function readResultRecipe(entry,index,{wholeBatch=false}={}) {
  const payload = await readSavedRequest(entry,index,wholeBatch);
  const parsed = stateFromPayload(payload);
  if (wholeBatch) return parsed;
  const seed = imageSeed(entry.images?.[index],index,parsed.seed);
  return {...parsed,seed:seed ?? -1,n:1};
}

export async function resultImageFile(image){
  if(!image||image.deletedAt)throw Error('所选图片不可用。');
  if(!/^\/api\/results\/[\w.-]+\.(?:png|jpe?g|webp|gif)$/i.test(image.url)&&!image.url?.startsWith('data:image/'))
    throw Error('历史原图地址无效。');
  const blob=await resultBlob(image.url);
  return new File([blob],image.name||'generated.png',{type:blob.type||'image/png'});
}

export async function readResultSeed(entry,index){
  const image=entry?.images?.[index];
  if(!image||image.deletedAt)throw Error('所选图片不可用。');
  const known=imageSeed(image,index);
  if(known!==null)return known;
  const file=await resultImageFile(image).catch(()=>null);
  const metadata=await readResultImageMetadata(file,entry,index);
  const seed=imageSeed({seed:metadata?.seed},index);
  if(seed===null)throw Error('这张图没有可确认的独立 Seed，未修改任何参数。');
  return seed;
}

export function applyResultSeed(state,seed){
  const overrides={...state.overrides};
  delete overrides.seed;
  const extra=parseObject(state.extraJSON||'{}','扩展参数');
  if(!Object.hasOwn(extra,'seed'))return {...state,seed,overrides};
  delete extra.seed;
  return {...state,seed,overrides,extraJSON:JSON.stringify(extra,null,2)};
}

// Only validated, visible results can supply an entry. Never match an external
// file against history using its filename or metadata.
export async function readResultImageMetadata(file,entry,index){
  const image=entry?.images?.[index];
  if(!image||image.deletedAt)throw Error('所选图片不可用。');
  let original,readError;
  if(file){
    try{original=await readImageMetadata(file);}
    catch(error){readError=error;}
  }
  const embedded=imageSeed({seed:original?.seed},index);
  let seed=imageSeed(image,index)??embedded;
  let body,model;
  if(resultRequestUrl(entry,index)&&(!original?.payload||(seed===null&&index===0))){
    try{
      const payload=await readSavedRequest(entry,index);
      const native=payload?.novelai;
      if(native?.body?.parameters&&(!native.endpoint||['/ai/generate-image','/ai/generate-image-stream'].includes(native.endpoint))){
        body=native.body;
        model=body.model||payload.model;
        seed??=imageSeed(image,index,body.parameters.seed);
      }
    }catch(error){
      if(!original?.payload&&seed===null)throw error;
    }
  }
  if(original?.payload){
    if(seed===null||original.seed===seed)return original;
    const parameters={...original.parameters,seed};
    const native=original.payload.novelai;
    return {...original,seed,parameters,available:{...original.available,seed:true},
      payload:{...original.payload,novelai:{...native,body:{...native.body,parameters}}}};
  }
  if(!body&&seed===null){
    if(readError)throw readError;
    if(original)return original;
    throw Error('原图不可用，历史中也没有可恢复的参数。');
  }
  // Never include a saved request's raw images or credentials in the inspector.
  const {accepted:parameters}=partitionParameters(body?.parameters||{});
  if(body)parameters.n_samples=1;
  if(seed===null)delete parameters.seed;
  else parameters.seed=seed;
  const {raw,...metadata}=normalizeImageMetadata({
    novelai:{body:{model,input:body?.input,parameters}},
  },{source:body?'本机历史请求':'本机历史种子',format:'历史记录',
    width:original?.width,height:original?.height,
    warnings:!file?['原图不可用，已从本机历史恢复可确认的参数。']:[]});
  return metadata;
}

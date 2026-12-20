import {api} from './api.mjs';
import {stateFromPayload} from './request.mjs';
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

// Only a same-window result drag supplies an entry. External files never look
// up a history request by filename, URL text or metadata from the file.
export async function readResultImageMetadata(file,entry,index) {
  const image=entry?.images?.[index];
  if (!image||image.deletedAt) throw Error('所选图片不可用。');
  const original=await readImageMetadata(file);
  if (original.payload||!resultRequestUrl(entry,index)) return original;

  const payload=await readSavedRequest(entry,index);
  const {body,endpoint}=payload.novelai||{};
  if (!body?.parameters||(endpoint&&!['/ai/generate-image','/ai/generate-image-stream'].includes(endpoint)))
    throw Error('这条历史记录没有可导入的生图配方。');
  const {accepted:parameters}=partitionParameters(body.parameters);
  parameters.n_samples=1;
  const seed=imageSeed(image,index,parameters.seed);
  if (seed===null) delete parameters.seed;
  else parameters.seed=seed;

  // Use the normal import filters for assets and model-specific fields. Never
  // expose the saved request (it can contain source images) as raw metadata.
  const {raw,...metadata}=normalizeImageMetadata({
    novelai:{body:{model:body.model||payload.model,input:body.input,parameters}},
  },{source:'本机历史请求',format:'历史记录',width:original.width,height:original.height});
  return metadata;
}

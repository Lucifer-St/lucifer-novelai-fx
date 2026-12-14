import {api} from './api.mjs';
import {stateFromPayload} from './request.mjs';
import {imageSeed} from '../../shared/image-seed.mjs';

export function resultRequestUrl(entry,index) {
  return entry?.images?.[index]?.requestUrl || entry?.requestUrl;
}

export async function readResultRecipe(entry,index,{wholeBatch=false}={}) {
  const image = entry?.images?.[index];
  if (image?.deletedAt) throw Error('所选图片已移除。');
  const url = wholeBatch ? entry.requestUrl : resultRequestUrl(entry,index);
  if (!url) throw Error('这条记录没有保存请求参数。');
  const response = await api(url);
  const payload = response.payload || response;
  const parsed = stateFromPayload(payload);
  if (wholeBatch) return parsed;
  const seed = imageSeed(image,index,parsed.seed);
  return {...parsed,seed:seed ?? -1,n:1};
}

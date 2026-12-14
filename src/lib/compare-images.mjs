// Work from the indexed recipe, or the same native fields in an ABC receipt.
// Keep the original paths so merged rows can always be inspected individually.
const excluded=new Set(['source','mask','image','images','reference_image','reference_image_multiple','director_reference_images']);
const titles={
 'input':'正面提示词','prompt':'原始提示词','negative_prompt':'负面提示词',
 'parameters.v4_prompt.caption.base_caption':'正面基础词',
 'parameters.v4_negative_prompt.caption.base_caption':'负面基础词',
 'parameters.negative_prompt':'负面提示词','model':'模型','mode':'模式','action':'模式',
 'seed':'Seed','parameters.seed':'Seed','parameters.steps':'步数','parameters.scale':'CFG',
 'parameters.width':'宽度','parameters.height':'高度','parameters.sampler':'采样器',
};
const mirrors=[
 ['input','parameters.v4_prompt.caption.base_caption','prompt'],
 ['parameters.negative_prompt','parameters.v4_negative_prompt.caption.base_caption','negative_prompt'],
 ['mode','action'],['seed','parameters.seed'],
];
const roleField=/^parameters\.v4_(negative_)?prompt\.caption\.char_captions\[(\d+)\]\.(char_caption|centers\[(\d+)\]\.([xy]))$/;
function fields(item){
 const out=new Map();
 function collect(value,path){
  if(value===undefined)return;
  if(!value||typeof value!=='object'){out.set(path,value);return;}
  // Only the two role arrays have addressable slots. Other arrays are a single
  // parameter, where both order and empty arrays can be significant.
  if(Array.isArray(value)&&!/(?:\.char_captions|\.centers)$/.test(path)){
   out.set(path,value);
   return;
  }
  for(const [key,child] of Object.entries(value)){
   if(excluded.has(key))continue;
   collect(child,Array.isArray(value)?path+'['+key+']':path?path+'.'+key:key);
  }
 }
 collect({model:item.model,mode:item.mode,seed:item.seed,prompt:item.prompt,input:item.final_prompt,...item.metadata},'');
 return out;
}
const tags=text=>String(text??'').split(/[,，\n]/).map(x=>x.trim()).filter(Boolean);
function subtract(left,right){
 const counts=new Map();
 for(const word of right)counts.set(word,(counts.get(word)||0)+1);
 return left.filter(word=>{
  if(!counts.get(word))return true;
  counts.set(word,counts.get(word)-1);
  return false;
 });
}
function changedTags(before,after){
 const a=tags(before),b=tags(after);
 const removed=subtract(a,b),added=subtract(b,a);
 const withoutWeights=text=>String(text??'').replace(/(?:[-+]?\d*\.?\d+)?::|[{}\[\]]/g,'').trim();
 const kind=!added.length&&!removed.length?(JSON.stringify(a)===JSON.stringify(b)?'格式':'顺序')
  :withoutWeights(before)===withoutWeights(after)?'权重':'词变化';
 return {kind,removed,added};
}
export function formatField(value){
 if(value===undefined)return '未记录';
 if(value==='')return '（空）';
 return typeof value==='string'?value:JSON.stringify(value);
}
export function changeContext(before,after){
 const a=Array.from(formatField(before)),b=Array.from(formatField(after));
 let start=0,end=0;
 const length=Math.min(a.length,b.length);
 while(start<length&&a[start]===b[start])start++;
 while(end<length-start&&a[a.length-1-end]===b[b.length-1-end])end++;
 const extract=chars=>({
  prefix:(start>32?'…':'')+chars.slice(Math.max(0,start-32),start).join(''),
  change:chars.slice(start,chars.length-end).join(''),
  suffix:chars.slice(chars.length-end,chars.length-end+32).join('')+(end>32?'…':''),
 });
 return [extract(a),extract(b)];
}
function roleName(item,index){
 const captions=item.metadata?.parameters?.v4_prompt?.caption?.char_captions;
 const slots=captions?.[index]?.name?captions:item.characters?.filter?.(c=>c?.enabled!==false);
 const name=slots?.[index]?.name;
 return typeof name==='string'&&Array.isArray(slots)&&slots.filter(c=>c?.name===name).length===1?name:'';
}
const equivalent=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function imageDifferences(a,b){
 const left=fields(a),right=fields(b),rows=[];
 const paths=[...new Set([...left.keys(),...right.keys()])];
 const consumed=new Set();
 // Prefer the input label to a mirror, even when the draft was indexed first.
 for(const key of [...mirrors.flat(),...paths]){
  if(consumed.has(key))continue;
  const before=left.get(key),after=right.get(key);
  const role=roleField.exec(key);
  const mirror=role?.[5]?key.replace(/v4_(negative_)?prompt/,role[1]?'v4_prompt':'v4_negative_prompt'):null;
  const mismatch=mirror&&[left,right].some(side=>side.has(mirror)&&side.has(key)&&!equivalent(side.get(key),side.get(mirror)));
  if(equivalent(before,after)&&!mismatch)continue;
  const fields=[{key,before,after}];
  const peers=mirror?[mirror]:mirrors.find(group=>group.includes(key))||[];
  for(const other of peers){
   if(other===key||consumed.has(other))continue;
   const matches=(x,y)=>equivalent(x,y)||(key==='seed'&&x!=null&&y!=null&&String(x)===String(y));
   if(matches(before,left.get(other))&&matches(after,right.get(other))){
    fields.push({key:other,before:left.get(other),after:right.get(other)});
    consumed.add(other);
   }
  }
  consumed.add(key);
  let title=titles[key]||key.replace(/^parameters\./,'');
  let category={kind:title==='Seed'?'Seed':'参数'};
  if(role){
   const index=Number(role[2]),name=roleName(a,index);
   const slot=name&&name===roleName(b,index)?name:'角色 '+(index+1);
   const direction=fields.length>1?'':role[1]?'负面':'正面';
   if(role[5]){
    title=slot+' '+direction+(Number(role[4])?'位置 '+(Number(role[4])+1)+' ':'')+role[5].toUpperCase();
    category={kind:'角色位置',warning:mismatch?'正负面坐标不一致':''};
   }else title=slot+' '+direction+'提示词';
  }
  if(role?.[3]==='char_caption'||/^(?:prompt|input|(?:parameters\.)?negative_prompt)$|\.base_caption$/.test(key)){
   category=changedTags(before,after);
  }
  rows.push({key,title,before,after,fields,...category});
 }
 return rows;
}

// Stored public ABC jobs omit the frozen payload. Differences are relative to
// A, so reconstruct only recorded fields (including across two non-A variants).
export function comparisonDetails(jobs){
 const base=new Map();
 for(const job of jobs)for(const d of job.diff||[])base.set(d.key,d.before);
 return jobs.map(job=>{
  const values=new Map(base);
  for(const d of job.diff||[])values.set(d.key,d.after);
  const {input,model,action,seed,...parameters}=Object.fromEntries(values);
  return {model,mode:action,final_prompt:input,seed:job.seed??seed,metadata:{parameters}};
 });
}

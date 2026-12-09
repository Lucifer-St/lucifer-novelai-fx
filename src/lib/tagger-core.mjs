const WD_CATEGORY_MAP={0:'general',1:'artist',3:'copyright',4:'character',5:'meta',9:'rating'};
const IMAGENET_MEAN=[0.485,0.456,0.406];
const IMAGENET_STD=[0.229,0.224,0.225];

function parseCsvLine(line){
 const out=[];let cur='',inQuotes=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(inQuotes){
   if(ch==='"'&&line[i+1]==='"'){cur+='"';i++;}
   else if(ch==='"')inQuotes=false;
   else cur+=ch;
  }else if(ch==='"'){inQuotes=true;}
  else if(ch===','){out.push(cur);cur='';}
  else cur+=ch;
 }
 out.push(cur);
 return out;
}

export function parseWdTagsCsv(csvText){
 const lines=String(csvText||'').split(/\r?\n/).filter(Boolean);
 if(!lines.length)return [];
 const tags=[];
 for(let i=1;i<lines.length;i++){
  const cols=parseCsvLine(lines[i]);
  if(cols.length<3)continue;
  const name=cols[1].trim();
  const catNum=Number(cols[2]);
  tags.push({name,category:WD_CATEGORY_MAP[catNum]||'other'});
 }
 return tags;
}

export function parseCamieMetadata(metadata){
 const mapping=metadata?.dataset_info?.tag_mapping;
 const idxToTag=mapping?.idx_to_tag||{};
 const tagToCat=mapping?.tag_to_category||{};
 const total=Number(metadata?.dataset_info?.total_tags)||Object.keys(idxToTag).length;
 const tags=new Array(total);
 for(let i=0;i<total;i++){
  const name=idxToTag[String(i)]||'';
  const rawCat=String(tagToCat[name]||'general').toLowerCase();
  const category=['general','character','copyright','artist','meta','rating'].includes(rawCat)?rawCat:'other';
  tags[i]={name,category};
 }
 return tags;
}

export function preprocessRgbaToTensor(rgba,size,spec){
 const pixelCount=size*size;
 const data=new Float32Array(pixelCount*3);
 const isBgr=spec.colorOrder==='bgr';
 const isNchw=spec.layout==='nchw';
 const isImageNet=spec.normalize==='imagenet';
 if(isNchw){
  for(let i=0;i<pixelCount;i++){
   const p=i*4;
   const r=rgba[p],g=rgba[p+1],b=rgba[p+2];
   const c0=isBgr?b:r,c1=g,c2=isBgr?r:b;
   if(isImageNet){
    data[i]=(c0/255-IMAGENET_MEAN[0])/IMAGENET_STD[0];
    data[pixelCount+i]=(c1/255-IMAGENET_MEAN[1])/IMAGENET_STD[1];
    data[pixelCount*2+i]=(c2/255-IMAGENET_MEAN[2])/IMAGENET_STD[2];
   }else{
    data[i]=c0;
    data[pixelCount+i]=c1;
    data[pixelCount*2+i]=c2;
   }
  }
  return {data,dims:[1,3,size,size]};
 }
 for(let i=0;i<pixelCount;i++){
  const p=i*4,o=i*3;
  const r=rgba[p],g=rgba[p+1],b=rgba[p+2];
  const c0=isBgr?b:r,c1=g,c2=isBgr?r:b;
  if(isImageNet){
   data[o]=(c0/255-IMAGENET_MEAN[0])/IMAGENET_STD[0];
   data[o+1]=(c1/255-IMAGENET_MEAN[1])/IMAGENET_STD[1];
   data[o+2]=(c2/255-IMAGENET_MEAN[2])/IMAGENET_STD[2];
  }else{
   data[o]=c0;
   data[o+1]=c1;
   data[o+2]=c2;
  }
 }
 return {data,dims:[1,size,size,3]};
}

export function extractTopCandidates(scores,tags,{applySigmoid=false,minScore=0.05,maxCandidates=400}={}){
 const list=[];
 const len=Math.min(scores.length,tags.length);
 for(let i=0;i<len;i++){
  const item=tags[i];
  if(!item||!item.name||item.category==='rating'||item.category==='other')continue;
  const raw=scores[i];
  const score=applySigmoid?(1/(1+Math.exp(-raw))):raw;
  if(score>=minScore){
   list.push({tag:item.name,category:item.category,score:Math.round(score*10000)/10000});
  }
 }
 list.sort((a,b)=>b.score-a.score);
 return list.slice(0,maxCandidates);
}

export function filterCandidatesByThreshold(candidates,{generalThreshold=0.35,characterThreshold=0.85}={}){
 const tags={artist:[],character:[],copyright:[],general:[],meta:[]};
 const scores={};
 for(const item of candidates||[]){
  const threshold=item.category==='character'?characterThreshold:generalThreshold;
  if(item.score<threshold)continue;
  if(Object.hasOwn(tags,item.category)){
   tags[item.category].push(item.tag);
   scores[item.tag]=item.score;
  }
 }
 return {tags,scores};
}

export function mergeDanbooruWithTagger(originalTags,predictedTags,mode='merged'){
 const empty=()=>({artist:[],character:[],copyright:[],general:[],meta:[]});
 if(mode==='original'){
  return {
   tags:{
    artist:[...(originalTags?.artist||[])],
    character:[...(originalTags?.character||[])],
    copyright:[...(originalTags?.copyright||[])],
    general:[...(originalTags?.general||[])],
    meta:[...(originalTags?.meta||[])]
   },
   addedKeys:new Set()
  };
 }
 if(mode==='tagger'){
  const tags=empty();
  const addedKeys=new Set();
  for(const group of Object.keys(tags)){
   for(const tag of predictedTags?.[group]||[]){
    tags[group].push(tag);
    addedKeys.add(group+'\0'+tag);
   }
  }
  return {tags,addedKeys};
 }
 // merged: keep original artist/copyright/character/general/meta, append unique predicted tags
 const tags=empty();
 const addedKeys=new Set();
 for(const group of Object.keys(tags)){
  const seen=new Set();
  for(const tag of originalTags?.[group]||[]){
   if(!seen.has(tag)){seen.add(tag);tags[group].push(tag);}
  }
  for(const tag of predictedTags?.[group]||[]){
   if(!seen.has(tag)){
    seen.add(tag);
    tags[group].push(tag);
    addedKeys.add(group+'\0'+tag);
   }
  }
 }
 return {tags,addedKeys};
}

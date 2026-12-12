import {artistName,extractArtists} from '../src/lib/style-draw.mjs';
import {fetchJson,loadRelease,resolveAssetUrl} from './atlas-favorites.mjs';
import {validateAtlasImage} from './atlas.mjs';
import {FeatureError} from './local-store.mjs';

const BOOKS={n5:'artist_nai5_personal',n45:'artist_nai45_personal'};
const CACHE_MS=5*60*1000;
const list=value=>Array.isArray(value)?value:[];
const text=value=>typeof value==='string'?value.trim():'';

// A member in artist_strings is either an index with implicit weight 1,
// or [artistIndex, weight]. The source displays a median per model.
function weightIndex(info,aliases){
  const weights=new Map();
  for(const record of list(info?.strings)){
    const counted=new Set();
    for(const member of list(record?.[0])){
      const [index,weight]=Array.isArray(member)?member:[member,1];
      const key=artistName(info.artists?.[index]);
      const name=aliases.get(key)||key;
      if(!name||counted.has(name))continue;
      counted.add(name);
      if(!weights.has(name))weights.set(name,[]);
      weights.get(name).push(Number.isFinite(weight)&&weight!==0?weight:1);
    }
  }
  for(const [name,values] of weights){
    values.sort((a,b)=>a-b);
    const i=Math.floor(values.length/2);
    const median=values.length%2?values[i]:(values[i-1]+values[i])/2;
    weights.set(name,{weight:Number(median.toFixed(2)),weightCount:values.length});
  }
  return weights;
}

function styleIndex(styles,index){
  const byId=new Map(),byName=new Map();
  const prefix=text(styles?.idPrefix)||BOOKS.n5+'_';
  list(styles?.artists).forEach((row,i)=>{
    for(const suffix of [row?.e,...list(row?.x)])if(text(suffix))byId.set(prefix+suffix,i);
  });
  // V4.5 has its own examples but no clustering file. Join the V5 style
  // annotations by exact normalized name, never by a guessed filename.
  for(const [name,record] of Object.entries(index?.versions?.n5?.samples||{})){
    if(byId.has(record?.[0]))byName.set(artistName(name),byId.get(record[0]));
  }
  return {byId,byName,prefix};
}

// V5 explicitly identifies equivalent specimens via e/x, and designates
// the representative via c. Only merge names when those IDs agree.
function combineAliases(examples,styles,prefix){
  const namesById=new Map(),aliases=new Map();
  for(const [name,images] of examples)for(const img of images)namesById.set(img.id,name);
  for(const row of list(styles?.artists)){
    const ids=[row.e,...list(row.x)];
    const names=ids.map(id=>namesById.get(prefix+id)).filter(Boolean);
    const canonical=(ids.includes(row.c)&&namesById.get(prefix+row.c))||names[0];
    for(const name of names){
      if(aliases.has(name)&&aliases.get(name)!==canonical)aliases.set(name,null);
      else aliases.set(name,canonical);
    }
  }
  const confirmed=new Map([...aliases].filter(([name,canonical])=>
    canonical&&name!==canonical&&aliases.get(canonical)===canonical));
  for(const [name,canonical] of confirmed){
    const target=examples.get(canonical);
    for(const image of examples.get(name)){
      if(!target.some(item=>item.thumb===image.thumb))target.push(image);
    }
    examples.delete(name);
  }
  return confirmed;
}

function imageLink(media,book,entry,path,kind){
  if(!text(path))return '';
  try{return validateAtlasImage(resolveAssetUrl(media,{id:book},entry,path,kind));}
  catch{return '';}
}

function collectExamples(data,media,model){
  const artists=new Map();
  const book=BOOKS[model];
  for(const entry of list(data?.entries)){
    if(entry?.path?.[0]!=='单画师词典'||!entry.id)continue;
    if(entry.rating&&entry.rating!=='safe')continue;
    const tags=text(entry.tags);
    // A few rows in the single-artist branch are actually multi-artist
    // prompts. Never show them as a sample of just the first artist.
    const explicit=extractArtists(tags);
    const name=explicit.length===1?explicit[0].name:artistName(tags);
    if(!name||explicit.length>1)continue;
    const source=entry.path.slice(1).filter(Boolean).join(' · ')||text(data.author);
    const files=list(entry.images).length?entry.images:[{path:entry.image}];
    for(const item of files){
      const row=typeof item==='string'?{path:item}:item;
      if(!row?.path||row.rating&&row.rating!=='safe')continue;
      const thumb=imageLink(media,book,entry,row.path,'image');
      if(!thumb)continue;
      const hasOriginal=data.hasOriginal!==false&&entry._hasOriginal!==false&&row._hasOriginal!==false&&!source.includes('无原图');
      const file=row.original||(entry.image===row.path?entry.original:'');
      const original=hasOriginal?imageLink(media,book,entry,file,'original'):'';
      if(!artists.has(name))artists.set(name,[]);
      const images=artists.get(name);
      if(images.some(img=>img.thumb===thumb))continue;
      const credit=source.includes('nax.moe')?source+' · u/Carlyone · CC BY 4.0':source;
      images.push({id:entry.id,thumb,original,source:credit,tag:text(row.rawTag)||tags});
    }
  }
  return artists;
}

function buildCatalog({model,release,data,media,styles,index,strings,warnings}){
  const examples=collectExamples(data,media,model);
  // A tag copied from a pack should lead to its exact demonstration image,
  // even when the dictionary groups several names as one artist.
  const labels=new Map();
  for(const [name,images] of examples){
    const preferred=index?.versions?.[model]?.samples?.[name]?.[0];
    labels.set(name,(images.find(img=>img.id===preferred)||images[0]).thumb);
  }
  if(!examples.size)throw new FeatureError('法典词典里没有可展示的单画师样张。','atlas_empty',502);
  const {byId,byName,prefix}=styleIndex(styles,index);
  const aliases=model==='n5'?combineAliases(examples,styles,prefix):new Map();
  const weights=weightIndex(strings?.versions?.[model],aliases);
  const summaries=new Map(),byStyleId=new Map(),details=new Map();
  const identity={model,release,version:text(data.version),warnings};
  for(const [name,images] of examples){
    const styleId=model==='n5'?images.map(img=>byId.get(img.id)).find(i=>i!=null):byName.get(name);
    const row=styles?.artists?.[styleId],group=styles?.groups?.[row?.g],parent=styles?.parents?.[group?.parent];
    const canonical=model==='n5'&&row?prefix+(row.c||row.e):index?.versions?.[model]?.samples?.[name]?.[0];
    const cover=images.find(img=>img.id===canonical)||images[0];
    const assessed=model==='n5'&&Number.isInteger(row?.r)&&row.r>0&&[row.e,...list(row.x)].includes(row.s)
      ?images.find(img=>img.id===prefix+row.s):null;
    const rank=assessed?row.r:null;
    const {weight=null,weightCount=0}=weights.get(name)||{};
    const summary={
      name,thumb:cover.thumb,tagThumb:labels.get(name),count:images.length,post:Number.isFinite(row?.p)?row.p:null,
      style:text(parent?.name),group:text(group?.name),styleModel:row?'n5':null,
      score:rank===null?null:rank===1?'像':rank<=10?'接近':'不确定',weight,
    };
    summaries.set(name,summary);
    if(row)byStyleId.set(styleId,summary);
    details.set(name,{
      styleId,description:text(group?.desc)||text(parent?.desc),weightCount,rank,
      rankModel:rank?text(styles?.rankModel):'',
      images:[cover,...images.filter(img=>img!==cover)].map(({id,...img})=>({...img,assessed:id===assessed?.id})),
    });
  }
  for(const [alias,name] of aliases){
    const summary=summaries.get(name);
    (summary.aliases??=[]).push(alias);
    (summary.aliasThumbs??=[]).push(labels.get(alias));
  }
  const artists=[...summaries.values()];
  return {
    list:{...identity,artists},
    async detail(requested,read){
      const name=summaries.has(requested)?requested:aliases.get(requested);
      if(!name)throw new FeatureError('这本词典未收录该画师的可用样张。','atlas_artist_missing',404);
      const summary=summaries.get(name),{styleId,...info}=details.get(name);
      let related=[],relatedSource=null;
      const size=styles?.nearShard,revision=text(styles?.nearRevision);
      if(styleId!=null&&Number.isInteger(size)&&size>0&&/^[a-z0-9_-]+$/i.test(revision)){
        const logical='artist_styles_near/'+revision+'/'+Math.floor(styleId/size)+'.json';
        const rows=await read(logical).catch(()=>null);
        const ids=new Set(list(rows?.[styleId%size]));
        related=[...ids].filter(id=>id!==styleId).map(id=>byStyleId.get(id)).filter(Boolean).slice(0,20);
        if(related.length)relatedSource='atlas';
      }
      if(!related.length&&summary.group){
        related=artists.filter(item=>item.name!==name&&item.group===summary.group&&item.style===summary.style).slice(0,20);
        if(related.length)relatedSource='group';
      }
      return {...identity,...summary,...info,related,relatedSource};
    },
  };
}

// Per-server, single-release cache. Only requested books and the clicked
// artist's similarity shard are read. Images stay behind the existing proxy.
export function createStyleAtlas({fetchImpl=fetch,cacheDir}={}){
  const options={fetchImpl,cacheDir,timeoutMs:25000};
  let cache;
  function fresh(){
    const resources=new Map(),books=new Map();
    const release=loadRelease(options);
    function read(logical){
      if(!resources.has(logical)){
        const request=release.then(({objectUrl})=>{
          const url=objectUrl(logical);
          if(!url)throw Error('词典资源暂不可用。');
          return fetchJson(url,{...options,timeoutMs:logical.startsWith('artist_styles_near/')?7000:25000});
        });
        resources.set(logical,request);
        request.catch(()=>resources.delete(logical));
      }
      return resources.get(logical);
    }
    async function catalog(model){
      const warnings=[];
      const optional=(key,label)=>read(key).catch(()=>{warnings.push(label+'暂不可用');return null;});
      const key=BOOKS[model]+'.json';
      const [current,data,media,styles,index,strings]=await Promise.all([
        release,read(key),optional('media.json','媒体配置'),optional('artist_styles.json','画风分类'),
        optional('artist_index.json','跨版本索引'),optional('artist_strings.json','常用权重'),
      ]);
      resources.delete(key); // Do not retain the complete book after indexing.
      return buildCatalog({model,release:current.release,data,media:media||{},styles,index,strings,warnings});
    }
    return {expires:Date.now()+CACHE_MS,read,books,catalog};
  }
  return async function query(params){
    const model=params.get('model')??'n5';
    if(!Object.hasOwn(BOOKS,model))throw new FeatureError('画师词典只支持 n5 或 n45。','atlas_model');
    const name=params.has('name')?artistName(params.get('name')):null;
    if(name==='')throw new FeatureError('请输入有效的画师名。','atlas_artist');
    if(!cache||cache.expires<=Date.now())cache=fresh();
    const snapshot=cache;
    if(!snapshot.books.has(model))snapshot.books.set(model,snapshot.catalog(model));
    try{
      const book=await snapshot.books.get(model);
      return name===null?book.list:await book.detail(name,snapshot.read);
    }catch(error){
      if(error instanceof FeatureError&&error.status<500)throw error;
      if(cache===snapshot)cache=null;
      throw new FeatureError('法典画师词典暂时无法载入，请检查网络后重试。','atlas_unavailable',502);
    }
  };
}

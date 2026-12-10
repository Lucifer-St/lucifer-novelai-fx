export const TAGGER_MIRRORS={
 huggingface:{id:'huggingface',label:'HuggingFace 官方',baseUrl:'https://huggingface.co'},
 'hf-mirror':{id:'hf-mirror',label:'国内镜像 (hf-mirror)',baseUrl:'https://hf-mirror.com'}
};

export const TAGGER_MODELS=[
 {
  id:'wd-swinv2-tagger-v3',
  name:'WD SwinV2 v3',
  badge:'稳健推荐',
  repo:'SmilingWolf/wd-swinv2-tagger-v3',
  revision:'627aef95638667ddcaa3ac8ae625e88ea5b02f51',
  description:'~446 MB · 1.08 万精选高频词 · 干净稳健，与 NovelAI 贴合度高',
  tagCount:10861,
  format:'wd-csv',
  imageSize:448,
  padColor:[255,255,255],
  layout:'nhwc',
  colorOrder:'bgr',
  normalize:'none',
  applySigmoid:false,
  defaultGeneralThreshold:0.35,
  defaultCharacterThreshold:0.85,
  files:{
   model:{name:'model.onnx',remotePath:'model.onnx',size:467460978,sha256:'e6774bff34d43bd49f75a47db4ef217dce701c9847b546523eb85ff6dbba1db1'},
   tags:{name:'selected_tags.csv',remotePath:'selected_tags.csv',size:308468,sha256:'298633d94d0031d2081c0893f29c82eab7f0df00b08483ba8f29d1e979441217'}
  }
 },
 {
  id:'wd-vit-tagger-v3',
  name:'WD ViT v3',
  badge:'最轻最速',
  repo:'SmilingWolf/wd-vit-tagger-v3',
  revision:'7f6b584d0bd3f55c4531f14ba3d4761b2bccdc0f',
  description:'~361 MB · 1.08 万精选高频词 · 体积最小，纯 CPU / 核显最流畅',
  tagCount:10861,
  format:'wd-csv',
  imageSize:448,
  padColor:[255,255,255],
  layout:'nhwc',
  colorOrder:'bgr',
  normalize:'none',
  applySigmoid:false,
  defaultGeneralThreshold:0.35,
  defaultCharacterThreshold:0.85,
  files:{
   model:{name:'model.onnx',remotePath:'model.onnx',size:378536310,sha256:'35f23693620b668f4d53fd3c62bf65e40af739bc52c7eb0fbc49258b58d065b6'},
   tags:{name:'selected_tags.csv',remotePath:'selected_tags.csv',size:308468,sha256:'298633d94d0031d2081c0893f29c82eab7f0df00b08483ba8f29d1e979441217'}
  }
 },
 {
  id:'camie-tagger-v2',
  name:'Camie Tagger v2',
  badge:'7万超大词表',
  repo:'Camais03/camie-tagger-v2',
  revision:'7d40c1b85b86ab4f607b2caf26b1b50c99db743e',
  description:'~752 MB · 7.05 万词表 · 细节丰富（服饰/风格/构图），建议独显使用',
  tagCount:70527,
  format:'camie-json',
  imageSize:512,
  padColor:[124,116,104],
  layout:'nchw',
  colorOrder:'rgb',
  normalize:'imagenet',
  applySigmoid:true,
  defaultGeneralThreshold:0.5,
  defaultCharacterThreshold:0.75,
  files:{
   model:{name:'camie-tagger-v2.onnx',remotePath:'camie-tagger-v2.onnx',size:788983561,sha256:'ab0aaf253e3d546090001bec9bebc776c354ab6800f442ab9167af87b4a953ac'},
   tags:{name:'camie-tagger-v2-metadata.json',remotePath:'camie-tagger-v2-metadata.json',size:7771946,sha256:'de9f962eb0fd86b7e30d0af4e8c7990205200d70e955d8ecae60f87d14eae66b'}
  }
 }
];

export const TAGGER_MODELS_BY_ID=Object.fromEntries(TAGGER_MODELS.map(model=>[model.id,model]));

export function taggerModelSpec(modelId){
 return Object.hasOwn(TAGGER_MODELS_BY_ID,modelId)?TAGGER_MODELS_BY_ID[modelId]:null;
}

export function taggerRemoteFileUrl(model,fileSpec,mirrorId='huggingface'){
 const mirror=Object.hasOwn(TAGGER_MIRRORS,mirrorId)?TAGGER_MIRRORS[mirrorId]:TAGGER_MIRRORS.huggingface;
 return `${mirror.baseUrl}/${model.repo}/resolve/${model.revision}/${fileSpec.remotePath}`;
}

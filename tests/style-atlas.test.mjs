import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createStyleAtlas} from '../server/style-atlas.mjs';

const origin='https://assets.quicktagcloud.com';
const makeEntry=(id,name,extra={})=>({
  id,title:'display title, 2025',tags:'artist:'+name,path:['单画师词典','Example Source'],
  image:id+'.jpg',original:id+'.png',assetRev:'r 2',...extra,
});
function fixture({missing=[],overrides={}}={}){
  const source={
    'media.json':{baseUrl:origin,imagePrefix:'images',originalPrefix:'originals'},
    'artist_nai5_personal.json':{version:'5 date',hasOriginal:true,entries:[
      makeEntry('v5_1','ame_usako',{rating:'safe'}),
      makeEntry('v5_2','ame usako',{images:[
        {path:'sample 2.jpg',original:'sample 2.png',rawTag:'artist:ame_usako'},
        {path:'sample 2.jpg',original:'sample 2.png'},
        {path:'sample 3.jpg',original:'sample 3.jpg',_hasOriginal:false},
      ]}),
      makeEntry('v5_3','ink42'),
      makeEntry('v5_4','ribbon'),
      makeEntry('v5_5','ink42',{rating:'r18'}),
      makeEntry('v5_6','private',{rating:'r18'}),
      makeEntry('v5_7','first, artist:second'),
      makeEntry('v5_8','unknown',{image:'https://not-an-atlas.example/path.jpg'}),
      makeEntry('v5_9','group',{path:['画风组词典']}),
    ]},
    'artist_nai45_personal.json':{version:'4.5 date',entries:[
      makeEntry('v45_1','ame usako',{assetCodexId:'artist_300'}),
      makeEntry('v45_2','ribbon'),
    ]},
    'artist_index.json':{versions:{n5:{samples:{'ame usako':['v5_2'],ribbon:['v5_4']}}}},
    'artist_strings.json':{versions:{
      n5:{artists:['ame usako','ink42'],strings:[[[[0,0.5],1]],[[[0,1.2]]],[[[0,0.8]]],[[[0,1.1]]]]},
      n45:{artists:['ame usako'],strings:[[[[0,1.4]]]]},
    }},
    'artist_styles.json':{idPrefix:'v5_',rankModel:'test scorer',nearRevision:'revision',nearShard:2,
      parents:[{name:'日系'}],groups:[{name:'细线',parent:0,desc:'线条纤细'}],
      artists:[
        {e:'3',x:['5'],g:0,s:'5',r:2,p:1}, // Hidden assessment picture.
        {e:'4',g:0,s:'4',r:15,p:9},
        {e:'1',x:['2'],c:'2',g:0,s:'1',r:1,p:163},
      ],
    },
    'artist_styles_near/revision/1.json':[[2,1,0,1,3]],
    ...overrides,
  };
  const files={},responses=new Map(),calls=[];
  for(const [logical,data] of Object.entries(source)){
    if(missing.includes(logical))continue;
    const hash=createHash('sha256').update(logical).digest('hex');
    files[logical]={sha256:hash};
    responses.set(origin+'/data/objects/sha256/'+hash.slice(0,2)+'/'+hash+'.json',{logical,data});
  }
  const manifest='data/v2/releases/test/manifest.json';
  responses.set(origin+'/data/v2/current.json',{logical:'release',data:{release:'test-release',manifest}});
  responses.set(origin+'/'+manifest,{logical:'manifest',data:{files}});
  const fetchImpl=async(url,options)=>{
    assert.equal(options.method,'GET');
    assert.equal(options.credentials,'omit');
    const response=responses.get(url);
    assert.ok(response,'unexpected resource '+url);
    calls.push(response.logical);
    return Response.json(response.data);
  };
  const run=createStyleAtlas({fetchImpl});
  return {calls,query:(model='n5',name)=>run(new URLSearchParams(name===undefined?{model}:{model,name}))};
}

test('selected book only, one release per instance, no image fetch or similarity prefetch',async()=>{
  const {calls,query}=fixture();
  assert.deepEqual(calls,[]);
  const [a,b]=await Promise.all([query(),query()]);
  assert.equal(a,b);
  assert.equal(a.version,'5 date');
  assert.equal(a.release,'test-release');
  assert.equal(calls.filter(key=>key==='release').length,1);
  assert.equal(calls.filter(key=>key==='artist_nai5_personal.json').length,1);
  assert.ok(!calls.includes('artist_nai45_personal.json'));
  assert.ok(!calls.some(key=>key.startsWith('artist_styles_near/')));
  assert.deepEqual(a.artists.map(row=>row.name),['ame usako','ink42','ribbon']);
  assert.equal(a.artists[0].count,3);
  assert.equal(a.artists[1].score,null);
  assert.equal(a.artists[1].weight,1);
  assert.equal(a.artists[2].score,'不确定');
  assert.equal(a.artists[2].weight,null);
});

test('exact representative, safe examples, true medians, source-order adjacent artists and lazy shard reuse',async()=>{
  const {calls,query}=fixture();
  const [a,b]=await Promise.all([query('n5','ARTIST:ame_usako'),query('n5','ame usako')]);
  assert.deepEqual(a,b);
  assert.equal(a.thumb,origin+'/images/artist_nai5_personal/sample%202.jpg?v=r%202');
  assert.equal(a.images[0].original,origin+'/originals/artist_nai5_personal/sample%202.png?v=r%202');
  assert.equal(a.images[0].source,'Example Source');
  assert.equal(a.images[0].tag,'artist:ame_usako');
  assert.equal(a.images.filter(item=>item.assessed).length,1);
  assert.equal(a.images.find(item=>item.thumb.includes('sample%203')).original,'');
  assert.equal(a.post,163);assert.equal(a.weight,0.95);assert.equal(a.weightCount,4);
  assert.equal(a.style,'日系');assert.equal(a.group,'细线');assert.equal(a.description,'线条纤细');
  assert.equal(a.rank,1);assert.equal(a.score,'像');assert.equal(a.rankModel,'test scorer');
  assert.equal(a.relatedSource,'atlas');
  assert.deepEqual(a.related.map(row=>row.name),['ribbon','ink42']);
  assert.equal(calls.filter(key=>key.startsWith('artist_styles_near/')).length,1);
});

test('V5 aliases follow explicit specimen IDs, preserve distinct prompt strings, and count each mixture once',async()=>{
  const {query}=fixture({overrides:{
    'artist_nai5_personal.json':{entries:[
      makeEntry('v5_1','older_alias'),makeEntry('v5_2','main name'),
      makeEntry('v5_3','mainname'),makeEntry('v5_4','unknown'),
    ]},
    'artist_strings.json':{versions:{n5:{
      artists:['older alias','main name'],
      strings:[[[[0,0.8],[1,1.3]]],[[[1,1.1]]]],
    }}},
  }});
  const {artists}=await query();
  assert.equal(artists.length,3);
  const main=await query('n5','older_alias');
  assert.equal(main.name,'main name');
  assert.deepEqual(main.aliases,['older alias']);
  assert.equal(main.weightCount,2);
  assert.equal(main.weight,0.95);
  assert.equal(main.score,'像');
  assert.equal(main.count,2);
  assert.equal(main.images[0].tag,'artist:main name');
  assert.equal(main.images[1].tag,'artist:older_alias');
  assert.equal((await query('n5','mainname')).name,'mainname');
});

test('4.5 keeps unlabelled examples, its own weights and asset route, never inherits a V5 rank',async()=>{
  const {calls,query}=fixture();
  const a=await query('n45','ame usako');
  assert.equal(a.model,'n45');
  assert.equal(a.thumb,origin+'/images/artist_300/v45_1.jpg?v=r%202');
  assert.equal(a.count,1);assert.equal(a.weight,1.4);assert.equal(a.weightCount,1);
  assert.equal(a.styleModel,'n5');assert.equal(a.post,163);assert.equal(a.rank,null);assert.equal(a.score,null);
  assert.deepEqual(a.related.map(r=>r.name),['ribbon']);
  assert.ok(!calls.includes('artist_nai5_personal.json'));
});

test('missing optional sources degrade explicitly, same-group fallback is distinguished',async()=>{
  const {query}=fixture({missing:['artist_styles_near/revision/1.json','artist_strings.json']});
  const a=await query('n5','ame usako');
  assert.equal(a.relatedSource,'group');
  assert.equal(a.weight,null);assert.ok(a.warnings.length);
  const bare=await fixture({missing:['artist_styles.json','artist_index.json']}).query('n5','ribbon');
  assert.equal(bare.styleModel,null);assert.equal(bare.post,null);assert.equal(bare.relatedSource,null);
  assert.equal(bare.images.length,1);
});

test('invalid model, names and absent artist cannot request arbitrary resources',async()=>{
  const {calls,query}=fixture();
  await assert.rejects(query('__proto__'),{code:'atlas_model',status:400});
  await assert.rejects(query('n45','bad::tag'),{code:'atlas_artist',status:400});
  assert.equal(calls.length,0);
  await assert.rejects(query('n5','private'),{code:'atlas_artist_missing',status:404});
  await assert.rejects(fixture({missing:['artist_nai5_personal.json']}).query(),{code:'atlas_unavailable',status:502});
});

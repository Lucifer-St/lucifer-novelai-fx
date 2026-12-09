import test from 'node:test';
import assert from 'node:assert/strict';
import {danbooruTagKey,selectedDanbooruTags} from '../src/lib/danbooru.mjs';
import {
 DANBOORU_GROUP_PREFS_KEY,
 DEFAULT_DANBOORU_GROUP_PREFS,
 classifyDanbooruGeneralTag,
 bucketDanbooruGeneralTags,
 readDanbooruBoolPref,
 readDanbooruGroupPrefs,
 buildDanbooruSelection,
 invertDanbooruSelection,
 formatDanbooruTagList,
 lookupDanbooruTagZh,
 danbooruTagTooltip,
 matchesDanbooruTagFilter
} from '../src/lib/danbooru-tag-groups.mjs';

test('classifies Danbooru general tags into six semantic subgroups accurately',()=>{
 const buckets=bucketDanbooruGeneralTags([
  '1girl','cowboy_shot','leaning_forward','looking_at_viewer','open_mouth','holding_food',
  'armpits','collarbone','ass','navel','bare_shoulders','barefoot','completely_nude','nude','no_panties','panty_peek',
  'pink_hair','long_hair','twintails','green_eyes','large_breasts','thick_thighs','animal_ears','reindeer_antlers',
  'red_capelet','white_pantyhose','black_gloves','hair_flower','hair_ornament','side-tie_bikini_bottom','thighlet',
  'white_background','blue_sky','christmas_tree','gift_box','doorway','movie_camera',
  'monochrome','watermark','english_text','no_hat','unworn_headwear','bangboo_(zenless_zone_zero)'
 ]);
 assert.deepEqual(buckets.pose,['1girl','cowboy_shot','leaning_forward','looking_at_viewer','open_mouth','holding_food']);
 assert.deepEqual(buckets.body,['armpits','collarbone','ass','navel','bare_shoulders','barefoot','completely_nude','nude','no_panties','panty_peek']);
 assert.deepEqual(buckets.appearance,['pink_hair','long_hair','twintails','green_eyes','large_breasts','thick_thighs','animal_ears','reindeer_antlers']);
 assert.deepEqual(buckets.clothing,['red_capelet','white_pantyhose','black_gloves','hair_flower','hair_ornament','side-tie_bikini_bottom','thighlet']);
 assert.deepEqual(buckets.scene,['white_background','blue_sky','christmas_tree','gift_box','doorway','movie_camera']);
 assert.deepEqual(buckets.other,['monochrome','watermark','english_text','no_hat','unworn_headwear','bangboo_(zenless_zone_zero)']);
 assert.equal(classifyDanbooruGeneralTag(''), 'other');
});

test('buildDanbooruSelection preserves group preferences across posts without resetting',()=>{
 const prefs={...DEFAULT_DANBOORU_GROUP_PREFS,artist:false,character:false,copyright:false,appearance:false,clothing:false,scene:false,other:false};
 const postA={tags:{artist:['a'],character:['c'],copyright:['s'],general:['1girl','leaning_forward','collarbone','pink_hair','red_dress','blue_sky'],meta:['highres']}};
 const postB={tags:{artist:['b'],character:[],copyright:['s2'],general:['solo','standing','barefoot','black_hair','white_shirt','watermark'],meta:['absurdres']}};
 const selA=buildDanbooruSelection(postA,prefs);
 const selB=buildDanbooruSelection(postB,prefs);
 assert.equal(selectedDanbooruTags(postA,selA),'1girl, leaning forward, collarbone');
 assert.equal(selectedDanbooruTags(postB,selB),'solo, standing, barefoot');
});

test('reads legacy general preference only for missing subgroups',()=>{
 const prefs=readDanbooruGroupPrefs({getItem:()=>JSON.stringify({general:false,pose:true})});
 const post={tags:{general:['sitting','black_hair','white_shirt']}};
 assert.equal(selectedDanbooruTags(post,buildDanbooruSelection(post,prefs)),'sitting');
});

test('invertDanbooruSelection inverts non-meta tags, keeps meta unchecked, and updates prefs for present groups only',()=>{
 const post={tags:{artist:['a'],character:[],copyright:['s'],general:['1girl','armpits','pink_hair','red_dress','blue_sky'],meta:['highres']}};
 const initialPrefs={...DEFAULT_DANBOORU_GROUP_PREFS,character:false};
 const onlyAppearAndCloth=new Set([danbooruTagKey('general','pink_hair'),danbooruTagKey('general','red_dress')]);
 const inverted=invertDanbooruSelection(post,onlyAppearAndCloth,initialPrefs);
 assert.equal(selectedDanbooruTags(post,inverted.selection),'artist:a, s, 1girl, armpits, blue sky');
 assert.equal(inverted.selection.has(danbooruTagKey('meta','highres')),false);
 assert.equal(inverted.prefs.appearance,false);
 assert.equal(inverted.prefs.clothing,false);
 assert.equal(inverted.prefs.pose,true);
 assert.equal(inverted.prefs.body,true);
 assert.equal(inverted.prefs.scene,true);
 assert.equal(inverted.prefs.character,false);
 assert.equal(inverted.prefs.meta,false);

 const allSelected=new Set([
  danbooruTagKey('artist','a'),
  danbooruTagKey('copyright','s'),
  danbooruTagKey('general','1girl'),
  danbooruTagKey('general','armpits'),
  danbooruTagKey('general','pink_hair'),
  danbooruTagKey('general','red_dress'),
  danbooruTagKey('general','blue_sky'),
  danbooruTagKey('meta','highres')
 ]);
 const cleared=invertDanbooruSelection(post,allSelected,DEFAULT_DANBOORU_GROUP_PREFS);
 assert.equal(cleared.selection.size,0);
 assert.equal(cleared.prefs.meta,false);
});

test('preference readers fall back safely on malformed storage and tag list formatter respects NovelAI mode',()=>{
 assert.deepEqual(readDanbooruGroupPrefs({getItem:()=>'{bad'}),DEFAULT_DANBOORU_GROUP_PREFS);
 assert.deepEqual(readDanbooruGroupPrefs({getItem:()=>JSON.stringify({appearance:false,clothing:'bad',meta:true})}),{...DEFAULT_DANBOORU_GROUP_PREFS,appearance:false,meta:true});
 assert.equal(readDanbooruBoolPref({getItem:()=>'0'},'k',true),false);
 assert.equal(readDanbooruBoolPref({getItem:()=>null},'k',true),true);
 assert.equal(readDanbooruBoolPref({getItem:()=>{throw Error('blocked');}},'k',false),false);
 assert.equal(formatDanbooruTagList(['pink_hair','red_capelet'],true),'pink hair, red capelet');
 assert.equal(formatDanbooruTagList(['pink_hair','red_capelet'],false),'pink_hair, red_capelet');
 assert.equal(DANBOORU_GROUP_PREFS_KEY,'lucifer-danbooru-group-prefs-v1');
});

test('Chinese glossary lookup prioritizes personal entries, formats tooltips, and supports bilingual tag filtering',()=>{
 const bundled={'speech bubble':'对话气泡','thighs':'大腿'};
 const personal={'thighs':'美腿'};
 assert.equal(lookupDanbooruTagZh('speech_bubble',personal,bundled),'对话气泡');
 assert.equal(lookupDanbooruTagZh('thighs',personal,bundled),'美腿');
 assert.equal(lookupDanbooruTagZh('unknown_tag',personal,bundled),'');
 assert.equal(danbooruTagTooltip('speech_bubble','对话气泡'),'对话气泡（speech_bubble）');
 assert.equal(danbooruTagTooltip('unknown_tag',''),'unknown_tag');
 assert.equal(matchesDanbooruTagFilter('speech_bubble','气泡','对话气泡'),true);
 assert.equal(matchesDanbooruTagFilter('speech_bubble','speech','对话气泡'),true);
 assert.equal(matchesDanbooruTagFilter('speech_bubble','大腿','对话气泡'),false);
});

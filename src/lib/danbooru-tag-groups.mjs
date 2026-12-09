import {DANBOORU_GROUPS,danbooruTagKey} from './danbooru.mjs';

export const DANBOORU_SMART_GROUP_KEY='lucifer-danbooru-smart-group-v1';
export const DANBOORU_SPLIT_BOX_KEY='lucifer-danbooru-split-box-v1';
export const DANBOORU_GROUP_PREFS_KEY='lucifer-danbooru-group-prefs-v1';
export const DANBOORU_SHOW_ZH_KEY='lucifer-danbooru-show-zh-v1';

export const DANBOORU_GENERAL_SUBGROUPS=[
 ['pose','姿势与构图','姿势构图'],
 ['body','身体细节','身体细节'],
 ['appearance','外貌特征','外貌特征'],
 ['clothing','服饰与配饰','服饰配饰'],
 ['scene','场景与氛围','场景氛围'],
 ['other','其他','其他']
];

export const DEFAULT_DANBOORU_GROUP_PREFS={
 artist:true,
 character:true,
 copyright:true,
 meta:false,
 general:true,
 pose:true,
 body:true,
 appearance:true,
 clothing:true,
 scene:true,
 other:true
};

const POSE_EXACT=new Set([
 '1girl','2girls','3girls','4girls','5girls','6+girls','multiple_girls',
 '1boy','2boys','3boys','4boys','5boys','6+boys','multiple_boys',
 '1other','2others','multiple_others','solo','solo_focus','male_focus','female_focus',
 'couple','yuri','yaoi','hetero','bara','siblings','sisters','brothers',
 'group_sex','sex','oral','fellatio','vaginal','anal','paizuri','footjob','handjob',
 'clothed_sex','after_sex','threesome','masturbation','fingering','ejaculation','rape','facial',
 'standing','sitting','kneeling','lying','walking','running','jumping','floating','wading',
 'partially_submerged','squatting','crouching','crawling','all_fours','wariza','seiza','indian_style',
 'straddling','bent_over','arched_back','leaning_forward','leaning_back','leaning_to_the_side',
 'on_back','on_side','on_stomach','on_bed','on_chair','girl_on_top','cowgirl_position','missionary',
 'doggy_style','doggystyle','sex_from_behind','hug','hugging','kiss','kissing','eating','drinking',
 'sleeping','reading','writing','singing','dancing','fighting','flying','swimming',
 'climbing','falling','stretching','yawning','waving','pointing','salute','beckoning',
 'reaching','reaching_out','holding','carrying','pulling','pushing','groping','bound','bondage','bdsm','restrained',
 'v','peace_sign','double_v','thumbs_up','middle_finger','finger_gun','hand_heart','heart_hands',
 'clenched_hand','clenched_hands','open_hand','index_finger_raised','shushing','mouth_hold',
 'own_hands_together','own_hands_clasped','interlocked_fingers','holding_hands',
 'arm_up','arms_up','hand_up','hands_up','leg_up','legs_up','knee_up','knees_up','feet_up',
 'arm_at_side','arm_behind_back','arm_behind_head','arms_behind_back','arms_behind_head',
 'crossed_arms','arms_crossed','crossed_legs','crossed_ankles','spread_legs','spread_arms',
 'legs_apart','knees_together_feet_apart','hands_on_hips','hands_on_own_hips','hands_in_pockets',
 'hand_in_pocket','hand_in_own_hair','finger_to_mouth','arm_support','head_rest',
 'outstretched_arm','outstretched_arms','outstretched_hand','raised_eyebrow','head_tilt',
 'looking_back','looking_up','looking_down','looking_away','looking_at_viewer','looking_ahead',
 'looking_at_another','looking_to_the_side','eye_contact','sideways_glance',
 'facing_viewer','facing_away','facing_another','back_to_viewer','turned_around',
 'dynamic_pose','contrapposto','foreshortening','perspective','tachi-e','standing_on_one_leg',
 'clothes_lift','skirt_lift','shirt_lift','dress_lift','clothes_pull','skirt_hold','panty_pull',
 'lifting_own_clothes','undressing','strap_slip','covering_privates','pantyshot','upskirt',
 'breast_grab','breast_press','ass_grab','self_fondle',
 'hair_tucking','adjusting_hair','adjusting_glasses','adjusting_clothes','tying_hair',
 'smile','light_smile','grin','evil_smile','evil_grin','smirk','smug','seductive_smile',
 'blush','light_blush','full-face_blush','nose_blush','blush_stickers','embarrassed','shy',
 'open_mouth','closed_mouth','parted_lips','wavy_mouth','triangle_mouth','cat_mouth','split_mouth',
 'tongue','tongue_out','licking','drooling','saliva','breath','pout','frown','scowl','glare',
 'angry','annoyed','sad','crying','crying_with_eyes_open','tears','streaming_tears','tearing_up','sobbing',
 'surprised','shocked','scared','nervous','worried','confused','sleepy','tired','bored',
 'serious','determined','happy','excited','laughing','giggling','expressionless','blank_stare',
 'ahegao','fucked_silly','torogao','rolling_eyes','crazy_smile','yandere','tsundere','jitome',
 'closed_eyes','one_eye_closed','half-closed_eyes','narrowed_eyes','wide-eyed','wink',
 'squinting','upturned_eyes','tareme','tsurime','sanpaku','empty_eyes','sparkling_eyes',
 'shaded_face','gloom_(expression)','sweat','sweatdrop','flying_sweatdrops','anger_vein',
 'trembling','panting','heavy_breathing','clenched_teeth','gritting_teeth','upper_teeth_only',
 'teeth','v-shaped_eyebrows','furrowed_brow','raised_eyebrows',
 ':d',':o',':3',':p',':q',':t',':>',':<',':(',':)',';d',';)',';p','^_^','^^^','>_<','o_o','x_x','=_=','-_-','u_u','t_t','d:','@_@','+_+',
 'full_body','upper_body','lower_body','cowboy_shot','portrait','close-up','wide_shot',
 'very_wide_shot','extreme_close-up','cropped_torso','cropped_legs','cropped_arms','cropped_shoulders',
 'feet_out_of_frame','foot_out_of_frame','head_out_of_frame','out_of_frame','profile','pov','pov_hands','pov_crotch',
 'from_above','from_below','from_side','from_behind','dutch_angle','high_angle','low_angle',
 'straight-on',"bird's-eye_view","worm's-eye_view",'fisheye','centered_composition',
 'symmetrical_composition','multiple_views','reference_sheet','character_sheet','turnaround',
 'three-quarter_view','over-the-shoulder','ass_focus','animal_focus','pokemon_focus'
]);

const BODY_EXACT=new Set([
 'armpits','armpit_crease','collarbone','neck','nape','shoulders','bare_shoulders','bare_arms','bare_legs',
 'bare_back','back','forehead','breasts','breasts_apart','between_breasts','cleavage','sideboob','underboob',
 'nipples','puffy_nipples','areolae','large_areolae','pectorals','large_pectorals',
 'navel','midriff','stomach','abs','waist','narrow_waist','hips','ass','butt','cleft_of_venus','thighs',
 'thigh_gap','between_legs','ass_visible_through_thighs','legs','feet','soles','toes','knees','ankles',
 'fingernails','long_fingernails','toenails','nail_polish','lips','thick_lips','pink_lips',
 'groin','crotch','bulge','pussy','spread_pussy','penis','large_penis','veiny_penis','testicles','anus',
 'erection','pubic_hair','female_pubic_hair','male_pubic_hair','cum','pussy_juice',
 'cum_in_pussy','cum_on_body','cum_on_breasts','cumdrip','cum_overflow','steaming_body',
 'shiny_skin','tanlines','veins','ribcage','spine','hip_bones','pelvis',
 'cameltoe','skindentation','zettai_ryouiki','mole_on_breast','arm_tattoo','blood_on_face','bags_under_eyes',
 'nude','completely_nude','mostly_nude','half_nude','topless','topless_female','topless_male',
 'bottomless','barefoot','no_shoes','no_socks','no_legwear','no_footwear','no_bra','no_panties',
 'no_pants','no_shirt','no_skirt','no_clothes','no_underwear','clothed_female_nude_male',
 'naked_apron','naked_shirt','naked_ribbon','naked_coat','naked_sweater','naked_towel',
 'covered_nipples','covered_navel','breasts_out','one_breast_out','areola_slip','nipple_slip',
 'panty_peek','pussy_peek','wardrobe_malfunction','partially_undressed'
]);

const CLOTHING_EXACT=new Set([
 'shirt','t-shirt','dress','skirt','miniskirt','microskirt','pants','jeans','shorts',
 'short_shorts','hotpants','bike_shorts','denim_shorts','trousers','leggings','bloomers','buruma','capri_pants',
 'blouse','sweater','sweater_vest','ribbed_sweater','turtleneck_sweater','cardigan','jacket','track_jacket',
 'coat','trench_coat','overcoat','parka','hoodie','vest','waistcoat','blazer','suit','tuxedo',
 'uniform','school_uniform','winter_uniform','summer_uniform','tracen_school_uniform','military_uniform',
 'sailor_uniform','serafuku','gym_uniform','track_suit','lab_coat','nurse','maid','butler',
 'kimono','yukata','hakama','hakama_skirt','haori','obi','qipao','china_dress','cheongsam','hanfu','ao_dai',
 'japanese_clothes','chinese_clothes','korean_clothes','western','formal_clothes','casual','lolita_fashion',
 'swimsuit','one-piece_swimsuit','school_swimsuit','competition_swimsuit','bikini','micro_bikini','string_bikini',
 'bikini_top_only','leotard','bodysuit','plugsuit','catsuit','jumpsuit','overalls','romper','dungarees',
 'underwear','lingerie','panties','thong','bow_panties','side-tie_panties','bra','sports_bra','camisole',
 'tank_top','crop_top','tube_top','front-tie_top','halterneck','turtleneck','corset','bustier',
 'garter_belt','garter_straps','fundoshi','sarashi','loincloth','diaper','skirt_set','shrug_(clothing)',
 'armor','pauldrons','breastplate','gauntlets','greaves','helmet','visor','cape','capelet',
 'cloak','mantle','poncho','shawl','stole','apron','waist_apron','tabard','tunic','robe','gown',
 'sundress','nightgown','pajamas','bathrobe','towel','hood','hood_up','hood_down',
 'playboy_bunny','bunny_suit','santa_costume','witch','miko','nun','idol','magical_girl',
 'cosplay','alternate_costume','official_alternate_costume','adapted_costume','crossdressing',
 'shoes','boots','high_heel_boots','sneakers','loafers','sandals','slippers','clogs','geta','zori','waraji',
 'high_heels','pumps','mary_janes','uwabaki','footwear','thigh_boots','knee_boots','ankle_boots',
 'socks','kneehighs','thighhighs','pantyhose','stockings','tights','fishnets','leg_warmers',
 'stirrup_legwear','loose_socks','tabi','single_thighhigh','single_sock','mismatched_legwear','asymmetrical_legwear',
 'gloves','single_glove','mittens','elbow_gloves','fingerless_gloves','bridal_gauntlets','arm_warmers',
 'wrist_cuffs','wristband','wristbands','armband','armlet','cuffs','watch',
 'hat','cap','baseball_cap','beret','beanie','fedora','top_hat','witch_hat','sun_hat','straw_hat','santa_hat',
 'tokin_hat','mob_cap','nurse_cap','sailor_hat','military_hat','peaked_cap','crown','tiara','diadem',
 'headgear','headpiece','headdress','maid_headdress','hat_ornament','veil','bridal_veil','headband',
 'hairband','animal_ear_hairband','hairclip','hairpin','hair_ornament','hair_ribbon','hair_bow','hair_flower',
 'hair_bell','hair_bobbles','hair_rings','hair_tubes','hair_tie','hair_scrunchie','scrunchie','kanzashi',
 'glasses','sunglasses','goggles','goggles_on_head','monocle','eyepatch','eyewear_on_head','round_eyewear',
 'semi-rimless_eyewear','black-framed_eyewear','red-framed_eyewear','tinted_eyewear',
 'mask','mouth_mask','surgical_mask','gas_mask','blindfold','headphones','earphones','headset','ear_covers',
 'jewelry','earrings','single_earring','stud_earrings','hoop_earrings','necklace','choker','pendant','locket',
 'bracelet','bangle','anklet','ring','brooch','piercing','ear_piercing','collar','bell','neck_bell','jingle_bell',
 'o-ring','chain','leash','beads','spikes','pom_pom_(clothes)',
 'necktie','bowtie','ascot','neckerchief','scarf','muffler','cravat','bolo_tie','sash',
 'belt','belt_buckle','suspenders','thigh_strap','thighlet','garter','ribbon','bow','back_bow','tassel','frills','lace',
 'fur_trim','ribbon_trim','lace_trim','gold_trim','buttons','zipper','buckle','pocket','pockets','lapels','epaulettes',
 'sleeves','long_sleeves','short_sleeves','sleeveless','detached_sleeves','puffy_sleeves','layered_sleeves',
 'puffy_short_sleeves','puffy_long_sleeves','wide_sleeves','juliet_sleeves','raglan_sleeves',
 'sleeves_past_wrists','sleeves_past_fingers','rolled_up_sleeves','sleeves_rolled_up','single_sleeve',
 'sailor_collar','detached_collar','wing_collar','fur_collar','high_collar','pelvic_curtain',
 'open_clothes','open_jacket','open_shirt','open_coat','open_cardigan','torn_clothes','wet_clothes',
 'revealing_clothes','skin_tight','see-through_clothes','striped_clothes','vertical-striped_clothes',
 'plaid_clothes','floral_print','polka_dot','animal_print','double-breasted','shirt_tucked_in',
 'denim','leather','latex','bandages','bandaged_arm','bandaid','backpack','bag','school_bag','shoulder_bag',
 'handbag','satchel','purse','pouch',
 'strapless','off_shoulder','highleg','clothing_cutout','cleavage_cutout','underboob_cutout',
 'center_opening','side_slit','underwear_only'
]);

const APPEARANCE_EXACT=new Set([
 'ahoge','antenna_hair','bangs','long_bangs','blunt_bangs','parted_bangs','double-parted_bangs',
 'swept_bangs','crossed_bangs','asymmetrical_bangs','choppy_bangs','hair_between_eyes',
 'hair_over_one_eye','hair_over_eyes','hair_over_shoulder','hair_behind_ear','hair_down',
 'eyes_visible_through_hair','one_eye_covered','sidelocks','hair_intakes','hair_flaps','hair_spread_out',
 'floating_hair','curtained_hair','short_hair_with_long_locks','low-tied_long_hair','half_updo','blunt_ends',
 'tentacle_hair','ponytail','high_ponytail','low_ponytail','side_ponytail','short_ponytail','folded_ponytail',
 'braided_ponytail','twintails','low_twintails','short_twintails','two_side_up','one_side_up',
 'braid','twin_braids','single_braid','side_braid','french_braid','crown_braid','front_braid',
 'hair_bun','double_bun','single_hair_bun','cone_hair_bun','braided_bun','topknot',
 'bob_cut','hime_cut','pixie_cut','bowl_cut','undercut','mullet','afro','dreadlocks',
 'drill_hair','twin_drills','ringlets','wavy_hair','curly_hair','straight_hair','messy_hair',
 'spiked_hair','flipped_hair','fluffy_hair','bald','buzz_cut','alternate_hairstyle',
 'official_alternate_hairstyle','colored_inner_hair','multicolored_hair','two-tone_hair',
 'streaked_hair','gradient_hair','split-color_hair','shiny_hair',
 'facial_hair','beard','mustache','stubble','goatee','sideburns',
 'heterochromia','colored_sclera','black_sclera','slit_pupils','bright_pupils','white_pupils',
 'symbol-shaped_pupils','heart-shaped_pupils','star-shaped_pupils','ringed_eyes','glowing_eyes',
 'gradient_eyes','multicolored_eyes','eyelashes','long_eyelashes','colored_eyelashes','thick_eyebrows',
 'thin_eyebrows','short_eyebrows','hikimayu','mole','mole_under_eye','mole_under_mouth','freckles','scar',
 'scar_on_face','facial_mark','tattoo','makeup','lipstick','eyeshadow','eyeliner',
 'fang','fangs','skin_fang','sharp_teeth','dot_nose','faceless','faceless_male',
 'pointy_ears','long_pointy_ears','animal_ears','fake_animal_ears','animal_ear_fluff','extra_ears',
 'cat_ears','fox_ears','rabbit_ears','bunny_ears','dog_ears','wolf_ears','horse_ears',
 'deer_ears','cow_ears','mouse_ears','bear_ears','sheep_ears','bat_ears','tiger_ears',
 'horns','single_horn','antlers','fake_antlers','reindeer_antlers','demon_horns','dragon_horns','oni_horns',
 'cow_horns','sheep_horns','goat_horns','curved_horns','broken_horn',
 'tail','fake_tail','cat_tail','fox_tail','dog_tail','wolf_tail','horse_tail','rabbit_tail','demon_tail',
 'dragon_tail','cow_tail','shark_tail','fish_tail','multiple_tails',
 'wings','low_wings','feathered_wings','angel_wings','demon_wings','bat_wings','dragon_wings','fairy_wings',
 'butterfly_wings','head_wings','mini_wings','halo','blue_halo','pink_halo','claws','hooves','paws','fins','gills','animal_hands',
 'flat_chest','small_breasts','medium_breasts','large_breasts','huge_breasts','gigantic_breasts',
 'alternate_breast_size','alternate_breast_size_(larger)','alternate_breast_size_(smaller)','thick_thighs','wide_hips',
 'curvy','plump','chubby','skinny','slender','petite','tall','short','muscular','muscular_male',
 'muscular_female','toned','pregnant','loli','shota','child','aged_down','aged_up','mature_female',
 'mature_male','old_man','old_woman','trap','otokonoko','otoko_no_ko','bishounen','androgynous','futanari',
 'genderswap','genderswap_(mtf)','crossdressing_(mtf)','mini_person',
 'dark_skin','pale_skin','white_skin','tan','colored_skin','blue_skin','red_skin','green_skin',
 'purple_skin','grey_skin','dark-skinned_female','dark-skinned_male',
 'cat_girl','fox_girl','horse_girl','rabbit_girl','bunny_girl','dog_girl','wolf_girl',
 'cow_girl','demon_girl','dragon_girl','monster_girl','monster','elf','dark_elf','orc','goblin',
 'vampire','angel','demon','oni','mermaid','centaur','harpy','slime','robot','android',
 'cyborg','mecha_musume','furry','furry_female','furry_male','kemonomimi_mode','virtual_youtuber'
]);

const SCENE_EXACT=new Set([
 'background','foreground','simple_background','white_background','black_background','grey_background',
 'blue_background','pink_background','red_background','yellow_background','purple_background','green_background',
 'brown_background','orange_background','gradient_background','transparent_background','blurry_background',
 'two-tone_background','blurry_foreground','depth_of_field',
 'outdoors','indoors','scenery','landscape','nature','sky','blue_sky','cloudy_sky','night_sky','starry_sky',
 'cloud','day','night','sunset','sunrise','sunlight','moon','full_moon','star_(sky)','wind','rain','snow',
 'fog','rainbow','fire','smoke','steam','water','ocean','beach','sand','river','lake','waterfall','mountain',
 'rock','forest','tree','grass','garden','park','city','street','building','rooftop','bridge','school',
 'classroom','library','bedroom','kitchen','cafe','window','door','doorway','wall','floor','stairs','chair','table',
 'desk','bed','bed_sheet','pillow','couch','curtains','bookshelf',
 'christmas','christmas_tree','christmas_ornaments','christmas_present','halloween','happy_birthday','science_fiction',
 'flower','rose','petals','falling_petals','cherry_blossoms','bouquet','leaf','plant','feathers','butterfly',
 'bird','cat','dog','fish','animal','bug',
 'food','fruit','cake','candy','alcohol','coffee','tea','cup','teacup','mug','drinking_glass','drinking_straw',
 'bottle','plate','bowl','tray','book','paper','phone','cellphone','smartphone','camera','microphone',
 'umbrella','hand_fan','broom','rope','box','gift','gift_box','doll','stuffed_toy','stuffed_animal','ball',
 'swim_ring','cigarette','instrument','violin','piano','guitar','weapon','sword','katana','knife','gun',
 'handgun','rifle','staff','polearm','sheath','motor_vehicle','mecha','tentacles','gem','cross','crescent','bubble',
 'shadow','reflection','glowing','sparkle','sparkles','light_particles','lens_flare','backlighting',
 'rim_lighting','soft_lighting','dramatic_lighting','volumetric_lighting','ambient_light',
 'chromatic_aberration','motion_lines','emphasis_lines','wet','blood'
]);

export function classifyDanbooruGeneralTag(raw){
 const t=String(raw||'').trim().toLowerCase().replace(/\s+/g,'_');
 if(!t)return 'other';
 if(POSE_EXACT.has(t))return 'pose';
 if(CLOTHING_EXACT.has(t))return 'clothing';
 if(BODY_EXACT.has(t))return 'body';
 if(APPEARANCE_EXACT.has(t))return 'appearance';
 if(SCENE_EXACT.has(t))return 'scene';
 if(/_(border|text|username|watermark|signature|bubble|censor|censoring|4koma|2koma|parody|meme|logo)$/.test(t))return 'other';
 if(
  /^(holding|carrying|grabbing|hugging|kissing|licking|biting|eating|drinking|smoking|playing|riding|wielding|swinging|aiming|shooting|reading|writing|typing|drawing|painting|cooking|washing|cleaning|opening|closing|pulling|pushing|lifting|tugging|untie|unbuttoning|adjusting|fixing|tying|brushing|combing|stroking|petting|patting|poking|pinching|squeezing|rubbing|leaning|looking|facing|pointing|waving|reaching|standing|sitting|kneeling|lying|squatting|crouching|walking|running|jumping|flying|falling|dancing|swimming|sleeping)_/.test(t)||
  /_(lift|pull|tug|hold|grab|drop|peek|pose|stance|gesture|sign|view|shot|angle|focus|pov)$/.test(t)||
  /^(hand|hands|arm|arms|finger|fingers|leg|legs|foot|feet|knee|knees|head|chin|cheek|elbow|wrist)_(on|in|over|under|behind|between|around|across|against|to|up|down|out|apart|together|raised|crossed|spread|clasped|interlocked|covering)/.test(t)||
  /_(on_own_|on_another's_|on_hip|on_hips|on_chest|on_cheek|on_chin|on_face|on_head|on_lap|on_shoulder|on_table|on_floor|on_ground|on_bed|on_wall|in_mouth|in_pocket|in_pockets|behind_back|behind_head|to_mouth|to_lips|to_cheek|to_chest|up_to)/.test(t)||
  /^from_(above|below|side|behind|front|outside|inside)$/.test(t)||
  /^(pov|multiple_views|cropped_|out_of_frame)/.test(t)||
  /(^|_)(smile|grin|smirk|blush|frown|pout|glare|tears|crying|laughing|yawning|drooling|sweatdrop|expression|wink|eye_closed|closed_eyes|open_mouth|closed_mouth|parted_lips|tongue_out)$/.test(t)
 )return 'pose';
 if(/^(no|without)_(shoes|socks|bra|panties|pants|shirt|skirt|clothes|underwear|footwear|legwear)$/.test(t)||/^naked_/.test(t)||/(^|_)(nude|topless|bottomless|barefoot|nipple_slip|areola_slip|breasts_out)$/.test(t))return 'body';
 if(/^(no|without|missing|lacking|unworn)_(hat|gloves|sleeves|eyewear|headwear|glasses|jacket|coat|mask|ribbon|bow|belt|clothes)$/.test(t))return 'other';
 if(
  /^hair_(ornament|ribbon|bow|flower|bell|clip|pin|band|tie|ring|rings|bobbles|tubes|beads|jewel|accessory|accessories|bun_cover|scrunchie)/.test(t)||
  /^(x|star|heart|crescent|cross|flower|butterfly|skull|cat|bunny|bat|wing|feather|ribbon|bell)_hair_ornament/.test(t)||
  /(^|_)(dress|shirt|blouse|sweater|cardigan|jacket|coat|hoodie|vest|blazer|suit|uniform|serafuku|kimono|yukata|hakama|haori|obi|qipao|cheongsam|hanfu|swimsuit|bikini|bikini_top|bikini_bottom|leotard|bodysuit|plugsuit|catsuit|jumpsuit|overalls|skirt|miniskirt|microskirt|pants|jeans|shorts|hotpants|trousers|leggings|bloomers|underwear|lingerie|panties|bra|camisole|tank_top|crop_top|tube_top|turtleneck|halterneck|corset|bustier|garter|garter_belt|garter_straps|armor|pauldron|pauldrons|breastplate|gauntlet|gauntlets|helmet|cape|capelet|cloak|mantle|poncho|shawl|apron|tunic|robe|gown|nightgown|pajamas|bathrobe|costume|outfit|attire|clothes|clothing|garment|wear|legwear|footwear|headwear|headgear|headpiece|headdress|eyewear|neckwear)$/.test(t)||
  /(^|_)(shoes|boots|sneakers|loafers|sandals|slippers|heels|pumps|socks|kneehighs|thighhighs|pantyhose|stockings|tights|fishnets|gloves|mittens|sleeves|cuffs|armband|wristband|wristbands|hat|cap|beret|beanie|fedora|crown|tiara|veil|headband|hairband|hairclip|hairpin|scrunchie|kanzashi|glasses|sunglasses|goggles|eyepatch|mask|blindfold|headphones|earphones|earrings|necklace|choker|pendant|bracelet|anklet|brooch|piercing|collar|necktie|bowtie|ascot|neckerchief|scarf|muffler|sash|belt|suspenders|strap|straps|ribbon|bow|frills|lace|trim|buttons|zipper|buckle|pockets|tassel|bag|backpack|handbag|purse|satchel)$/.test(t)||
  /^(open|torn|ripped|wet|see-through|transparent|translucent|striped|plaid|checkered|polka_dot|floral|frilled|laced|fur-trimmed|fur_trimmed|sleeveless|strapless|backless|highleg|cropped|oversized|tight|loose|baggy|layered|detached|mismatched|single|collared|buttoned|unbuttoned|zipped|unzipped|belted|hooded|pleated|pencil|a-line|puffy|juliet|raglan|wide|long|short)_(dress|shirt|skirt|pants|shorts|jacket|coat|sweater|cardigan|hoodie|vest|blazer|suit|uniform|kimono|swimsuit|bikini|bikini_top|bikini_bottom|leotard|bodysuit|panties|bra|underwear|clothes|sleeves|collar|gloves|socks|thighhighs|pantyhose|stockings|boots|shoes|hat|cap|apron|cape|capelet|ribbon|bow|necktie|bowtie|scarf|choker|belt|top|bottom)$/.test(t)||
  /_(cutout|sleeves|collar|trim|headdress|costume|uniform|bikini|swimsuit|lingerie|panties|bra|thighhighs|pantyhose|stockings|socks|gloves|boots|shoes|heels|sandals|hat|cap|bow|ribbon|necktie|bowtie|scarf|choker|belt|apron|cape|capelet|dress|skirt|shirt|jacket|coat|pants|shorts|leotard|vest)$/.test(t)
 )return 'clothing';
 if(
  /^(bare)_(shoulders|arms|legs|back|chest|midriff|waist|stomach|feet)$/.test(t)||
  /(^|_)(armpits|armpit|armpit_crease|collarbone|cleavage|sideboob|underboob|nipples|areolae|navel|midriff|stomach|abs|pectorals|ass|butt|thigh_gap|soles|toes|nails|fingernails|toenails|pubic_hair|tanlines|nape|ribcage|hip_bones|penis|pussy|cum)$/.test(t)||
  /^(black|red|blue|pink|white|purple|green|yellow|orange|silver|gold|painted|long)_(nails|fingernails|toenails)$/.test(t)
 )return 'body';
 if(
  /(^|_)(hair|bangs|ponytail|twintails|braid|braids|bun|buns|sidelocks|ahoge|ringlets|drills|mullet|bob_cut|hime_cut|hairstyle|eyes|pupils|sclera|eyebrows|eyelashes|ears|ear_fluff|horns|horn|antlers|antler|tail|tails|wings|wing|halo|breasts|chest|boobs|thighs|hips|skin|freckles|mole|scar|tattoo|makeup|lipstick|eyeshadow|beard|mustache|fang|fangs|claws|hooves|paws)$/.test(t)||
  /^(dark|pale|tan|tanned|colored|blue|red|green|purple|grey|gray|white|black|pink|orange|yellow|brown|silver|golden|aqua|blonde|blond|ginger|auburn|multicolored|two-tone|streaked|gradient|split-color|long|short|medium|very_long|absurdly_long|wavy|curly|straight|messy|spiked|fluffy|shiny|wet|floating|tied|braided|low|high|side|twin|single|double|flat|small|medium|large|huge|gigantic|thick|wide|narrow|slender|curvy|muscular|pointy|fake|animal|cat|fox|dog|wolf|rabbit|bunny|horse|deer|cow|sheep|goat|bear|mouse|tiger|lion|bat|demon|dragon|angel|fairy|feathered|reindeer|oni)_(hair|eyes|pupils|eyebrows|eyelashes|ears|horns|antlers|tail|wings|breasts|chest|thighs|hips|skin|girl|boy|female|male|person|body)$/.test(t)||
  /^(cat|fox|dog|wolf|rabbit|bunny|horse|deer|cow|sheep|bear|mouse|tiger|bat|demon|dragon|monster|slime|spider|snake|shark|fish|bird|angel|elf|orc|goblin|vampire|zombie|ghost|oni|kitsune|nekomimi|kemonomimi|mecha)_(girl|boy|ears|tail|horns|wings|person)$/.test(t)
 )return 'appearance';
 if(/_(background|foreground|sky|clouds|scenery|landscape|room|street|building|forest|beach|ocean|water|tree|flower|flowers|rose|petals|food|drink|lighting|shadow|shadows|sunlight|moonlight|starlight|particles|flare|cup|mug|glass|bottle|sword|knife|gun|rifle|staff|chair|table|desk|bed|window|door|doorway|wall|floor|stairs|bridge|garden|park|cafe|shop|city|town|village|castle|shrine|temple|church|station|train|car|ship|boat|toy|doll|book|lamp|lantern|candle|clock|mirror|flag|balloon|umbrella|camera|gift|present|ornament|ornaments)$/.test(t))return 'scene';
 return 'other';
}

export function bucketDanbooruGeneralTags(list){
 const buckets={pose:[],body:[],appearance:[],clothing:[],scene:[],other:[]};
 for(const tag of list||[])buckets[classifyDanbooruGeneralTag(tag)].push(tag);
 return buckets;
}

export function readDanbooruBoolPref(storage,key,fallback){
 try{
  const value=storage?.getItem?.(key);
  return value===null||value===undefined?fallback:value==='1';
 }catch{
  return fallback;
 }
}

export function readDanbooruGroupPrefs(storage){
 try{
  const raw=JSON.parse(storage?.getItem?.(DANBOORU_GROUP_PREFS_KEY)||'null');
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return {...DEFAULT_DANBOORU_GROUP_PREFS};
  const out={...DEFAULT_DANBOORU_GROUP_PREFS};
  for(const key of Object.keys(DEFAULT_DANBOORU_GROUP_PREFS)){
   if(typeof raw[key]==='boolean')out[key]=raw[key];
  }
  return out;
 }catch{
  return {...DEFAULT_DANBOORU_GROUP_PREFS};
 }
}

export function buildDanbooruSelection(post,prefs,smart=true){
 const selection=new Set();
 if(!post?.tags)return selection;
 for(const [group] of DANBOORU_GROUPS){
  if(group==='general'){
   if(smart){
    const buckets=bucketDanbooruGeneralTags(post.tags.general);
    for(const [subId] of DANBOORU_GENERAL_SUBGROUPS){
     if(prefs[subId])for(const tag of buckets[subId]||[])selection.add(danbooruTagKey('general',tag));
    }
   }else if(prefs.general){
    for(const tag of post.tags.general||[])selection.add(danbooruTagKey('general',tag));
   }
  }else if(prefs[group]){
   for(const tag of post.tags[group]||[])selection.add(danbooruTagKey(group,tag));
  }
 }
 return selection;
}

export function invertDanbooruSelection(post,selection,prefs,smart=true){
 const nextSelection=new Set();
 const nextPrefs={...prefs,meta:false};
 if(!post?.tags)return {selection:nextSelection,prefs:nextPrefs};
 for(const [group] of DANBOORU_GROUPS){
  if(group==='meta')continue;
  for(const tag of post.tags[group]||[]){
   const key=danbooruTagKey(group,tag);
   if(!selection.has(key))nextSelection.add(key);
  }
 }
 const buckets=bucketDanbooruGeneralTags(post.tags.general);
 for(const [group] of DANBOORU_GROUPS){
  if(group==='meta')continue;
  if(group==='general'){
   if(smart){
    for(const [subId] of DANBOORU_GENERAL_SUBGROUPS){
     const list=buckets[subId]||[];
     if(list.length)nextPrefs[subId]=list.some(tag=>nextSelection.has(danbooruTagKey('general',tag)));
    }
    nextPrefs.general=DANBOORU_GENERAL_SUBGROUPS.some(([id])=>nextPrefs[id]);
   }else{
    const list=post.tags.general||[];
    if(list.length){
     const anyOn=list.some(tag=>nextSelection.has(danbooruTagKey('general',tag)));
     nextPrefs.general=anyOn;
     for(const [subId] of DANBOORU_GENERAL_SUBGROUPS)nextPrefs[subId]=anyOn;
    }
   }
  }else{
   const list=post.tags[group]||[];
   if(list.length)nextPrefs[group]=list.some(tag=>nextSelection.has(danbooruTagKey(group,tag)));
  }
 }
 return {selection:nextSelection,prefs:nextPrefs};
}

export function formatDanbooruTagList(tags,novelai=true){
 return (tags||[]).map(tag=>novelai?tag.replace(/_/g,' '):tag).join(', ');
}

export function lookupDanbooruTagZh(tag,personal={},bundled={}){
 const key=String(tag||'').toLowerCase().replace(/_/g,' ').replace(/\s+/g,' ').trim();
 if(!key)return '';
 if(personal&&Object.hasOwn(personal,key)&&typeof personal[key]==='string'&&personal[key])return personal[key];
 if(bundled&&Object.hasOwn(bundled,key)&&typeof bundled[key]==='string'&&bundled[key])return bundled[key];
 return '';
}

export function danbooruTagTooltip(tag,zh){
 return zh?`${zh}（${tag}）`:tag;
}

export function matchesDanbooruTagFilter(tag,filter,zh=''){
 const needle=String(filter||'').trim().replace(/_/g,' ').toLowerCase();
 if(!needle)return true;
 if(String(tag||'').replace(/_/g,' ').toLowerCase().includes(needle))return true;
 return Boolean(zh&&String(zh).toLowerCase().includes(needle));
}

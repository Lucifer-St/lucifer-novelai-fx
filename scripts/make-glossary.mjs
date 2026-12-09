import {mkdir,writeFile} from 'node:fs/promises';
// Original short term definitions authored for this project; no third-party translation service.
const rows=`1girl|一名女孩
1boy|一名男孩
solo|单人
2girls|两名女孩
2boys|两名男孩
multiple girls|多名女孩
multiple boys|多名男孩
long hair|长发
short hair|短发
medium hair|中长发
very long hair|超长发
black hair|黑发
white hair|白发
brown hair|棕发
blonde hair|金发
blue hair|蓝发
red hair|红发
pink hair|粉发
purple hair|紫发
green hair|绿发
grey hair|灰发
silver hair|银发
multicolored hair|多色头发
gradient hair|渐变色头发
streaked hair|挑染头发
two-tone hair|双色头发
bangs|刘海
blunt bangs|齐刘海
parted bangs|分开的刘海
hair between eyes|两眼之间有发束
hair over one eye|头发遮住一只眼睛
ponytail|马尾辫
side ponytail|侧马尾
twintails|双马尾
braid|辫子
twin braids|双辫
hair bun|发髻
double bun|双发髻
wavy hair|波浪发
curly hair|卷发
straight hair|直发
ahoge|呆毛
hair ribbon|发带蝴蝶结
hair ornament|发饰
hairclip|发夹
headband|发箍
blue eyes|蓝眼睛
red eyes|红眼睛
green eyes|绿眼睛
brown eyes|棕眼睛
purple eyes|紫眼睛
yellow eyes|黄眼睛
pink eyes|粉眼睛
grey eyes|灰眼睛
heterochromia|异色瞳
closed eyes|闭眼
one eye closed|单眼闭合
half-closed eyes|半闭眼
looking at viewer|看向观众
looking away|看向别处
looking back|回头看
looking up|抬头看
looking down|低头看
smile|微笑
grin|咧嘴笑
blush|脸红
open mouth|张嘴
closed mouth|闭嘴
tears|眼泪
crying|哭泣
angry|生气
surprised|惊讶
embarrassed|害羞
expressionless|面无表情
sleepy|困倦
serious|严肃
smirk|得意地笑
frown|皱眉
fang|小尖牙
pointy ears|尖耳朵
animal ears|兽耳
cat ears|猫耳
fox ears|狐耳
bunny ears|兔耳
horns|角
tail|尾巴
wings|翅膀
glasses|眼镜
earrings|耳环
necklace|项链
choker|颈环
ring|戒指
bracelet|手镯
hat|帽子
straw hat|草帽
beret|贝雷帽
hood|兜帽
scarf|围巾
gloves|手套
fingerless gloves|露指手套
dress|连衣裙
white dress|白色连衣裙
black dress|黑色连衣裙
shirt|衬衫
white shirt|白衬衫
black shirt|黑衬衫
t-shirt|T恤
blouse|女式上衣
sweater|毛衣
cardigan|开衫
jacket|夹克
coat|外套
hoodie|连帽衫
vest|马甲
uniform|制服
school uniform|校服
sailor collar|水手领
serafuku|水手服
blazer|西装外套
suit|西装
necktie|领带
bowtie|蝴蝶领结
skirt|裙子
pleated skirt|百褶裙
long skirt|长裙
shorts|短裤
pants|长裤
jeans|牛仔裤
kimono|和服
yukata|浴衣
armor|盔甲
cape|披风
apron|围裙
ribbon|丝带
bow|蝴蝶结
frills|褶边
lace|蕾丝
buttons|纽扣
zipper|拉链
belt|腰带
shoes|鞋
boots|靴子
sneakers|运动鞋
high heels|高跟鞋
loafers|乐福鞋
sandals|凉鞋
socks|袜子
knee socks|及膝袜
thighhighs|过膝长袜
pantyhose|连裤袜
white legwear|白色袜装
black legwear|黑色袜装
standing|站立
sitting|坐着
kneeling|跪姿
walking|行走
running|奔跑
jumping|跳跃
lying|躺着
on back|仰躺
on side|侧躺
leaning forward|身体前倾
leaning back|身体后仰
crossed legs|交叠双腿
arms crossed|双臂交叉
arms up|举起双臂
hand up|举手
hands on hips|双手叉腰
hand on own cheek|手贴自己的脸颊
hand on own chin|手托自己的下巴
reaching out|伸出手
holding|拿着物品
pointing|指向
waving|挥手
peace sign|胜利手势
v|V字手势
hand heart|手指比心
head tilt|歪头
facing viewer|面向观众
back to viewer|背对观众
profile|侧面视角
full body|全身
upper body|上半身
portrait|肖像
close-up|特写
cowboy shot|大腿以上构图
wide shot|远景
from above|俯视
from below|仰视
from side|侧面观察
from behind|背后观察
dutch angle|倾斜镜头
foreshortening|透视缩短
perspective|透视
depth of field|景深
blurry background|背景虚化
foreground|前景
background|背景
centered composition|居中构图
symmetrical composition|对称构图
dynamic pose|动态姿势
outdoors|室外
indoors|室内
simple background|简单背景
white background|白色背景
black background|黑色背景
transparent background|透明背景
gradient background|渐变背景
scenery|风景
landscape|景观
sky|天空
blue sky|蓝天
cloud|云
cloudy sky|多云天空
sunlight|阳光
sunset|日落
sunrise|日出
night|夜晚
night sky|夜空
starry sky|星空
moon|月亮
full moon|满月
rain|雨
snow|雪
rainbow|彩虹
fog|雾
wind|风
forest|森林
tree|树
cherry blossoms|樱花
flower|花
flower field|花田
grass|草地
garden|花园
mountain|山
river|河流
lake|湖
ocean|海洋
beach|海滩
sand|沙
rock|岩石
water|水
waterfall|瀑布
city|城市
street|街道
building|建筑
rooftop|屋顶
bridge|桥
park|公园
school|学校
classroom|教室
library|图书馆
bedroom|卧室
kitchen|厨房
cafe|咖啡馆
window|窗户
door|门
wall|墙壁
floor|地板
stairs|楼梯
chair|椅子
table|桌子
desk|书桌
bed|床
curtains|窗帘
bookshelf|书架
book|书
cup|杯子
teacup|茶杯
coffee|咖啡
tea|茶
food|食物
fruit|水果
cake|蛋糕
umbrella|雨伞
bag|包
backpack|背包
phone|手机
camera|相机
headphones|耳机
violin|小提琴
piano|钢琴
guitar|吉他
sword|剑
staff|法杖
magic|魔法
sparkles|闪光
glowing|发光
reflection|反射
shadow|阴影
soft lighting|柔和光线
backlighting|逆光
rim lighting|轮廓光
dramatic lighting|戏剧化光线
ambient light|环境光
volumetric lighting|体积光
warm colors|暖色调
cool colors|冷色调
pastel colors|柔和浅色调
vibrant colors|鲜明色彩
monochrome|单色画面
greyscale|灰度画面
sepia|棕褐色调
watercolor|水彩
oil painting|油画
sketch|草图
lineart|线稿
cel shading|赛璐璐平涂阴影
flat color|平涂色彩
pixel art|像素画
chibi|Q版
anime coloring|动画式上色
realistic|写实
semi-realistic|半写实
illustration|插画
comic|漫画
multiple views|多个视图
reference sheet|设定参考页
character sheet|角色设定页
masterpiece|杰作标签
best quality|最佳质量标签
very aesthetic|高美感标签
high quality|高质量标签
highres|高分辨率
absurdres|超高分辨率
lowres|低分辨率
blurry|模糊
bad anatomy|人体结构不自然
bad hands|手部结构不自然
extra fingers|多余手指
missing fingers|缺少手指
extra arms|多余手臂
extra legs|多余腿部
bad proportions|比例不自然
cropped|被画面边缘裁切
out of frame|在画面外
text|文字
watermark|水印
signature|签名
logo|标志
no text|无文字
no humans|无人类角色
english text|英文文字
japanese text|日文文字
chinese text|中文文字
3girls|三名女孩
4girls|四名女孩
5girls|五名女孩
6+girls|六名以上女孩
3boys|三名男孩
4boys|四名男孩
6+boys|六名以上男孩
1other|一名其他性别角色
solo focus|单人聚焦
male focus|男性聚焦
female focus|女性聚焦
couple|情侣
siblings|兄弟姐妹
sisters|姐妹
twins|双胞胎
parent and child|亲子
yuri|百合
yaoi|耽美
hetero|男女向
bara|硬汉向
age difference|年龄差
height difference|身高差
orange hair|橙发
aqua hair|水色头发
floating hair|飘逸头发
messy hair|凌乱头发
spiked hair|刺猬头
flipped hair|发尾外翘
shiny hair|光泽头发
colored inner hair|内层染发
sidelocks|鬓发
hair intakes|发翼进气口
hair flaps|侧发片
hair over shoulder|头发垂在肩前
hair behind ear|头发别在耳后
hair down|披散长发
hair spread out|散开的头发
curtained hair|窗帘式刘海
swept bangs|斜刘海
crossed bangs|交叉刘海
double-parted bangs|双分刘海
asymmetrical bangs|不对称刘海
long bangs|长刘海
blunt ends|平齐发尾
high ponytail|高马尾
low ponytail|低马尾
short ponytail|短马尾
braided ponytail|编发马尾
low twintails|低双马尾
short twintails|短双马尾
two side up|双侧扎发
one side up|单侧扎发
half updo|半扎发
low-tied long hair|低束长发
short hair with long locks|短发配长发束
single braid|单股辫
side braid|侧麻花辫
single hair bun|单发髻
bob cut|波波头
drill hair|螺旋卷发
twin drills|双螺旋卷
antenna hair|天线呆毛
alternate hairstyle|不同发型
official alternate hairstyle|官方替换发型
black eyes|黑眼睛
orange eyes|橙眼睛
aqua eyes|水色眼睛
multicolored eyes|多色瞳孔
glowing eyes|发光眼睛
ringed eyes|环状瞳孔
slit pupils|竖瞳
bright pupils|明亮瞳孔
white pupils|白瞳孔
symbol-shaped pupils|符号形瞳孔
heart-shaped pupils|爱心瞳孔
colored sclera|异色眼白
empty eyes|空洞眼神
eyelashes|睫毛
colored eyelashes|彩色睫毛
thick eyebrows|粗眉
short eyebrows|短眉
v-shaped eyebrows|V形眉
furrowed brow|紧皱眉头
raised eyebrows|挑眉
one eye covered|单眼被遮挡
eyes visible through hair|透过头发可见眼睛
tareme|下垂眼
tsurime|上挑眼
jitome|半眯冷眼
wide-eyed|睁大眼睛
bags under eyes|眼袋
makeup|妆容
lipstick|口红
eyeshadow|眼影
eyeliner|眼线
mole|痣
mole under eye|泪痣
mole under mouth|唇边痣
mole on breast|胸口痣
freckles|雀斑
scar|伤疤
scar on face|脸部伤疤
facial mark|面部印记
tattoo|纹身
arm tattoo|手臂纹身
facial hair|胡须
beard|胡子
stubble|胡茬
fangs|双尖牙
skin fang|肉感虎牙
sharp teeth|尖牙
teeth|牙齿
clenched teeth|咬紧牙关
upper teeth only|仅露出上排牙
dot nose|点状鼻
lips|嘴唇
pink lips|粉色嘴唇
parted lips|微张双唇
wavy mouth|波浪嘴
split mouth|分叉嘴形
tongue|舌头
tongue out|吐舌
saliva|唾液
drooling|流口水
breath|呼气白雾
forehead|额头
faceless|无脸表现
faceless male|无脸男性
animal ear fluff|兽耳绒毛
rabbit ears|兔耳
dog ears|犬耳
wolf ears|狼耳
horse ears|马耳
deer ears|鹿耳
extra ears|多对耳朵
fake animal ears|假兽耳发饰
long pointy ears|长尖耳
antlers|鹿角
reindeer antlers|驯鹿角
fake antlers|假鹿角
demon horns|恶魔角
dragon horns|龙角
black horns|黑色角
single horn|独角
cat tail|猫尾
fox tail|狐尾
dog tail|犬尾
wolf tail|狼尾
horse tail|马尾（兽尾）
rabbit tail|兔尾
demon tail|恶魔尾
dragon tail|龙尾
fake tail|假尾巴
multiple tails|多条尾巴
feathered wings|羽翼
angel wings|天使翅膀
demon wings|恶魔翅膀
bat wings|蝙蝠翅膀
white wings|白翅膀
black wings|黑翅膀
head wings|头翼
low wings|低位翅膀
halo|光环
blue halo|蓝色光环
pink halo|粉色光环
claws|利爪
fins|鱼鳍
animal hands|兽爪手
cat girl|猫娘
fox girl|狐娘
rabbit girl|兔娘
horse girl|马娘
dog girl|犬娘
wolf girl|狼娘
dragon girl|龙娘
demon girl|恶魔少女
monster girl|魔物娘
elf|精灵
oni|鬼族
furry|兽人
furry female|女性兽人
furry male|男性兽人
robot|机器人
monster|怪物
kemonomimi mode|兽耳化
virtual youtuber|虚拟主播
dark skin|深肤色
pale skin|苍白肤色
white skin|白皙肤色
tan|小麦肤色
colored skin|异色皮肤
dark-skinned female|深肤色女性
dark-skinned male|深肤色男性
shiny skin|光泽肌肤
tanlines|晒痕
loli|萝莉
child|孩童
aged down|幼化
mature female|成熟女性
mature male|成熟男性
bishounen|美少年
androgynous|中性气质
otoko no ko|伪娘
trap|伪娘角色
futanari|扶她
genderswap|性转
genderswap (mtf)|男转女
crossdressing|跨性别装扮
crossdressing (mtf)|男扮女装
mini person|迷你小人
muscular|肌肉线条
muscular male|肌肉男性
toned|健美匀称
curvy|丰满曲线
plump|微胖丰腴
flat chest|平胸
small breasts|小胸
medium breasts|中等胸围
large breasts|丰满胸部
huge breasts|超大胸围
alternate breast size|胸围变化
alternate breast size (larger)|胸围增大
thick thighs|丰满大腿
wide hips|宽胯
breasts|胸部
breasts apart|双胸分开
between breasts|胸间
cleavage|乳沟
sideboob|侧乳
underboob|下乳
nipples|乳头
puffy nipples|鼓起乳头
large areolae|较大乳晕
pectorals|胸肌
large pectorals|厚实胸肌
collarbone|锁骨
armpits|腋窝
armpit crease|腋窝折痕
bare shoulders|露肩
bare arms|露臂
bare legs|露腿
bare back|露背
back|背部
navel|肚脐
midriff|露腰中腹
stomach|腹部
abs|腹肌
ass|臀部
underbutt|下臀曲线
cleft of venus|臀沟
thighs|大腿
thigh gap|腿缝
between legs|双腿之间
ass visible through thighs|腿间可见臀部
legs|双腿
feet|双脚
soles|脚底
arched soles|足弓弯曲
toes|脚趾
fingernails|手指甲
long fingernails|长指甲
toenails|脚趾甲
nail polish|指甲油
black nails|黑色美甲
red nails|红色美甲
blue nails|蓝色美甲
pink nails|粉色美甲
purple nails|紫色美甲
groin|腹股沟
bulge|裆部轮廓
pubic hair|阴毛
female pubic hair|女性阴毛
male pubic hair|男性阴毛
pussy|女性私处
spread pussy|张开私处
penis|男性私处
large penis|较大男性私处
veiny penis|青筋男性私处
testicles|睾丸
anus|臀孔
erection|勃起
veins|血管青筋
steaming body|身体冒热气
skindentation|勒肉感
zettai ryouiki|绝对领域
cameltoe|骆驼趾
nude|裸体
completely nude|全裸
topless|赤裸上身
topless female|女性赤裸上身
topless male|男性赤裸上身
bottomless|未穿下装
barefoot|赤脚
no shoes|没穿鞋
no socks|没穿袜子
no bra|未穿胸罩
no panties|未穿内裤
no pants|未穿裤子
clothed female nude male|着衣女与裸男
underwear only|仅穿内衣
covered nipples|遮挡乳头
covered navel|遮挡肚脐
breasts out|露出胸部
areola slip|乳晕外露
panty peek|内裤微露
pantyshot|走光视角
panty pull|拉扯内裤
shirt lift|掀起上衣
skirt lift|掀起裙摆
dress lift|掀起裙子
clothes lift|掀起衣物
lifting own clothes|自己掀衣
clothes pull|拉扯衣物
undressing|脱衣中
strap slip|肩带滑落
covering privates|遮住私处
breast press|挤压胸部
grabbing another's breast|抓握他人胸部
sex|亲密行为
group sex|多人亲密
threesome|三人互动
clothed sex|着衣亲密
after sex|事后状态
sex from behind|背后姿势
doggystyle|跪趴姿势
cowgirl position|女上位
girl on top|女性在上方
missionary|传统面对面体位
oral|口部亲密
fellatio|口交
paizuri|胸推
handjob|手部亲密
fingering|指部亲密
vaginal|阴道互动
anal|后庭互动
masturbation|自慰
groping|揉捏
ejaculation|射精
cum|体液
cum in pussy|体内体液
cum on body|身上体液
cum on breasts|胸上体液
cumdrip|滴落体液
cum overflow|溢出体液
pussy juice|爱液
facial|面部体液
rape|强迫情节
bound|被束缚
bondage|捆绑
bdsm|调教元素
restrained|受限姿态
condom|安全套
sex toy|情趣道具
long sleeves|长袖
short sleeves|短袖
sleeveless|无袖
detached sleeves|分离袖
puffy sleeves|泡泡袖
puffy short sleeves|泡泡短袖
puffy long sleeves|泡泡长袖
wide sleeves|宽袖
juliet sleeves|朱丽叶袖
frilled sleeves|褶边袖
layered sleeves|叠层袖
ribbon-trimmed sleeves|丝带饰边袖
white sleeves|白色袖子
black sleeves|黑色袖子
sleeves past wrists|袖长过腕
sleeves past fingers|袖长过指
sleeves rolled up|卷起袖子
collared shirt|有领衬衫
dress shirt|正装衬衫
sleeveless shirt|无袖上衣
open shirt|敞开衬衫
cropped shirt|短款上衣
striped shirt|条纹衬衫
shirt tucked in|衬衫塞进下装
blue shirt|蓝色衬衫
red shirt|红色衬衫
grey shirt|灰色衬衫
pink shirt|粉色衬衫
green shirt|绿色衬衫
yellow shirt|黄色衬衫
purple shirt|紫色衬衫
tank top|背心
crop top|露脐上衣
front-tie top|前系带上衣
camisole|吊带背心
turtleneck|高领上衣
turtleneck sweater|高领毛衣
ribbed sweater|罗纹毛衣
white sweater|白色毛衣
sweater vest|毛衣马甲
black vest|黑色马甲
open jacket|敞开夹克
cropped jacket|短款夹克
hooded jacket|连帽夹克
track jacket|运动夹克
black jacket|黑色夹克
white jacket|白色夹克
blue jacket|蓝色夹克
red jacket|红色夹克
pink jacket|粉色夹克
green jacket|绿色夹克
grey jacket|灰色夹克
brown jacket|棕色夹克
open coat|敞开外套
lab coat|实验白大褂
black coat|黑色外套
white coat|白色外套
shrug (clothing)|短披肩开衫
sleeveless dress|无袖连衣裙
strapless dress|抹胸连衣裙
off-shoulder dress|一字肩连衣裙
collared dress|有领连衣裙
frilled dress|褶边连衣裙
short dress|短款连衣裙
long dress|长款连衣裙
sailor dress|水手连衣裙
blue dress|蓝色连衣裙
red dress|红色连衣裙
pink dress|粉色连衣裙
purple dress|紫色连衣裙
green dress|绿色连衣裙
china dress|旗袍连衣裙
qipao|旗袍
miniskirt|超短裙
frilled skirt|褶边裙
plaid skirt|格子裙
pencil skirt|铅笔裙
high-waist skirt|高腰裙
hakama skirt|袴裙
skirt set|套裙
black skirt|黑色裙子
white skirt|白色裙子
blue skirt|蓝色裙子
red skirt|红色裙子
pink skirt|粉色裙子
grey skirt|灰色裙子
green skirt|绿色裙子
purple skirt|紫色裙子
brown skirt|棕色裙子
short shorts|热裤
denim shorts|牛仔短裤
bike shorts|骑行短裤
dolphin shorts|海豚运动短裤
black shorts|黑色短裤
white shorts|白色短裤
blue shorts|蓝色短裤
black pants|黑色长裤
white pants|白色长裤
blue pants|蓝色长裤
grey pants|灰色长裤
denim|牛仔布料
winter uniform|冬季制服
summer uniform|夏季制服
military uniform|军装制服
gym uniform|体操服
tracen school uniform|特雷森校服
japanese clothes|日式服装
chinese clothes|中式服装
formal clothes|正装礼服
casual|休闲装
lolita fashion|洛丽塔风格
hakama|日式袴
obi|和服腰带
white kimono|白色和服
swimsuit|泳衣
one-piece swimsuit|连体泳衣
blue one-piece swimsuit|蓝色连体泳衣
school swimsuit|死库水校泳
bikini|比基尼
micro bikini|迷你比基尼
string bikini|系带比基尼
frilled bikini|褶边比基尼
bikini top only|仅穿比基尼上装
side-tie bikini bottom|侧系带比基尼下装
black bikini|黑色比基尼
white bikini|白色比基尼
blue bikini|蓝色比基尼
red bikini|红色比基尼
leotard|紧身连体衣
black leotard|黑色连体衣
white leotard|白色连体衣
strapless leotard|抹胸连体衣
highleg leotard|高叉连体衣
bodysuit|紧身衣
black bodysuit|黑色紧身衣
underwear|内衣
lingerie|蕾丝内衣
panties|内裤
white panties|白色内裤
black panties|黑色内裤
pink panties|粉色内裤
striped panties|条纹内裤
bow panties|蝴蝶结内裤
side-tie panties|侧系带内裤
thong|丁字裤
bra|胸罩
white bra|白色胸罩
black bra|黑色胸罩
bow bra|蝴蝶结胸罩
sports bra|运动内衣
corset|束腰马甲
playboy bunny|兔女郎装
maid|女仆装
maid apron|女仆围裙
maid headdress|女仆头饰
white apron|白色围裙
frilled apron|褶边围裙
waist apron|半身围裙
santa costume|圣诞装
magical girl|魔法少女装
cosplay|角色扮演装
alternate costume|替换服装
official alternate costume|官方替换服装
adapted costume|改编服装
pajamas|睡衣
robe|长袍
cloak|斗篷
capelet|短披肩
red capelet|红色短披肩
fur-trimmed capelet|毛边短披肩
red cape|红色披风
towel|毛巾
shoulder armor|肩甲
pauldrons|护肩甲
gauntlets|铁护手
helmet|头盔
white sailor collar|白色水手领
black sailor collar|黑色水手领
blue sailor collar|蓝色水手领
detached collar|分离衣领
wing collar|立翻领
high collar|高领
frilled shirt collar|褶边衬衫领
collar|衣领或项圈
black collar|黑色项圈
lapels|西装翻领
epaulettes|肩章
double-breasted|双排扣
pelvic curtain|前摆垂帘
off shoulder|露肩剪裁
strapless|无肩带设计
halterneck|挂脖领口
highleg|高叉剪裁
side slit|侧开叉
clothing cutout|服装镂空
cleavage cutout|胸口镂空
open clothes|敞开衣物
torn clothes|破损衣物
wet clothes|湿透衣物
see-through clothes|半透明衣物
revealing clothes|清凉暴露服装
skin tight|紧身贴合
striped clothes|条纹服装
vertical-striped clothes|竖条纹服装
plaid clothes|格纹服装
floral print|碎花图案
polka dot|波点图案
animal print|动物花纹
fur trim|毛绒饰边
ribbon trim|丝带饰边
lace trim|蕾丝饰边
gold trim|金色饰边
pom pom (clothes)|服饰毛球
tassel|流苏
buckle|扣环
belt buckle|皮带扣
black belt|黑色腰带
brown belt|棕色腰带
suspenders|背带
sash|宽腰带
pocket|口袋
neckerchief|领巾
red neckerchief|红色领巾
ascot|阿斯科特领巾
yellow ascot|黄色领巾
red scarf|红色围巾
red necktie|红色领带
black necktie|黑色领带
blue necktie|蓝色领带
red bowtie|红色蝴蝶领结
black bowtie|黑色蝴蝶领结
blue bowtie|蓝色蝴蝶领结
white bow|白色蝴蝶结
black bow|黑色蝴蝶结
red bow|红色蝴蝶结
blue bow|蓝色蝴蝶结
pink bow|粉色蝴蝶结
yellow bow|黄色蝴蝶结
purple bow|紫色蝴蝶结
green bow|绿色蝴蝶结
striped bow|条纹蝴蝶结
back bow|背后蝴蝶结
chest bow|胸前蝴蝶结
white ribbon|白色丝带
black ribbon|黑色丝带
red ribbon|红色丝带
blue ribbon|蓝色丝带
pink ribbon|粉色丝带
yellow ribbon|黄色丝带
neck ribbon|颈部丝带
garter straps|吊袜带
thigh strap|腿环绑带
thighlet|大腿腿环
kneehighs|及膝长袜
white socks|白色袜子
black socks|黑色袜子
black thighhighs|黑色过膝袜
white thighhighs|白色过膝袜
striped thighhighs|条纹过膝袜
single thighhigh|单侧过膝袜
asymmetrical legwear|不对称袜装
black pantyhose|黑色连裤袜
white pantyhose|白色连裤袜
brown pantyhose|棕色连裤袜
torn pantyhose|破损连裤袜
fishnets|渔网袜
black footwear|黑色鞋履
white footwear|白色鞋履
brown footwear|棕色鞋履
red footwear|红色鞋履
black shoes|黑色鞋子
white shoes|白色鞋子
brown shoes|棕色鞋子
red shoes|红色鞋子
mary janes|玛丽珍鞋
black boots|黑色靴子
white boots|白色靴子
brown boots|棕色靴子
knee boots|及膝长靴
thigh boots|过膝长靴
high heel boots|高跟靴
black gloves|黑色手套
white gloves|白色手套
red gloves|红色手套
blue gloves|蓝色手套
brown gloves|棕色手套
elbow gloves|及肘长手套
bridal gauntlets|新娘长手套
single glove|单只手套
wrist cuffs|腕饰袖口
wristband|护腕
cuffs|袖口
armband|臂章
armlet|臂环
bandages|绷带
bandaged arm|缠绷带手臂
bandaid|创可贴
black hat|黑色帽子
white hat|白色帽子
red hat|红色帽子
blue hat|蓝色帽子
brown hat|棕色帽子
green hat|绿色帽子
witch hat|魔女帽
baseball cap|棒球帽
peaked cap|大檐帽
top hat|高顶礼帽
sun hat|遮阳帽
santa hat|圣诞帽
mob cap|褶边睡帽
tokin hat|兜巾小帽
headgear|头饰装备
crown|皇冠
tiara|小王冠
veil|头纱
purple veil|紫色头纱
hat bow|帽上蝴蝶结
hat ribbon|帽上丝带
hat ornament|帽饰
hood up|戴起兜帽
hood down|放下兜帽
hairband|发箍
black hairband|黑色发箍
white hairband|白色发箍
red hairband|红色发箍
animal ear hairband|兽耳发箍
hair bow|发用蝴蝶结
hair flower|发花头饰
hair bell|发铃
hair scrunchie|发圈
scrunchie|大肠发圈
hair bobbles|发球头绳
hair rings|发环
hair tubes|发管饰品
x hair ornament|X形发饰
star hair ornament|星形发饰
heart hair ornament|心形发饰
ear covers|护耳罩
jewelry|首饰珠宝
single earring|单只耳环
stud earrings|耳钉
hoop earrings|大圈耳环
piercing|穿孔饰品
ear piercing|耳洞饰品
pendant|吊坠
brooch|胸针
black choker|黑色颈环
pearl choker|珍珠颈环
bell|铃铛
neck bell|颈铃
jingle bell|圣诞小铃铛
o-ring|O形金属环
chain|链条
beads|珠饰
spikes|铆钉尖刺
watch|手表
sunglasses|太阳镜
goggles|护目镜
goggles on head|额头护目镜
eyepatch|眼罩
eyewear on head|头上戴眼镜
round eyewear|圆框眼镜
semi-rimless eyewear|半框眼镜
black-framed eyewear|黑框眼镜
red-framed eyewear|红框眼镜
tinted eyewear|有色镜片眼镜
mask|面具或口罩
mouth mask|口罩
headset|头戴式耳麦
school bag|书包
shoulder bag|单肩包
pouch|随身小包
clothing aside|衣物放在一旁
unworn headwear|未戴上的帽子
missing headwear|缺少头饰
no hat|未戴帽子
clothes writing|衣物印字
looking at another|看向他人
looking to the side|看向一侧
looking ahead|直视前方
eye contact|眼神交流
sideways glance|侧目斜视
light smile|浅笑
happy|开心
light blush|微红脸颊
nose blush|鼻尖泛红
blush stickers|腮红贴纸
sweat|出汗
sweatdrop|汗滴
flying sweatdrops|飞溅汗滴
tearing up|眼眶含泪
crying with eyes open|睁眼落泪
trembling|颤抖
heavy breathing|急促呼吸
anger vein|青筋怒气
shaded face|阴影遮脸
:d|张嘴大笑颜文字
:o|惊讶颜文字
:3|猫嘴颜文字
:p|吐舌俏皮颜文字
:q|斜吐舌颜文字
:<|撇嘴颜文字
;d|眨眼大笑颜文字
^_^|眯眼笑颜文字
^^^|开心弯眼颜文字
>_<|紧闭眼颜文字
@_@|晕眩颜文字
+ +|星星眼颜文字
arm up|举起单臂
hands up|举起双手
arms behind back|双臂背在身后
arms behind head|双臂抱头
arm behind back|单臂背在身后
arm behind head|单臂枕在脑后
arm at side|手臂垂在身侧
crossed arms|双臂交叉
outstretched arm|伸出单臂
outstretched arms|伸开双臂
arm support|手臂支撑
hand on own hip|单手叉腰
hands on own hips|双手叉腰
hand on own chest|手放胸口
hand on own face|手扶脸庞
hand on another's head|手放他人头上
hand on another's shoulder|手搭他人肩上
hand in pocket|手插口袋
hand in own hair|手插进发间
finger to mouth|手指抵唇
own hands together|双手合拢
interlocked fingers|十指相扣
clenched hand|握拳
clenched hands|双手握拳
index finger raised|竖起食指
double v|双手比耶
heart hands|双手比心
mouth hold|嘴里叼着物品
holding hands|牵手
holding weapon|手持武器
holding sword|手持长剑
holding gun|手持枪械
holding knife|手持匕首
holding staff|手持法杖
holding food|拿着食物
holding cup|拿着杯子
holding phone|拿着手机
holding book|拿着书本
holding umbrella|撑着雨伞
holding flower|拿着花朵
holding unworn clothes|拿着未穿衣物
carrying|抱着或扛着
reaching|伸手去够
head rest|托头或枕头
leg up|抬起单腿
legs up|抬起双腿
knee up|抬起单膝
knees up|屈膝抬起
spread legs|张开双腿
legs apart|双腿分开
knees together feet apart|并膝分脚
standing on one leg|单脚站立
squatting|蹲姿
wariza|鸭子坐
seiza|日式正坐
on stomach|趴卧
on bed|在床上
on chair|在椅子上
bent over|弯腰前倾
straddling|跨坐
all fours|四肢着地
floating|漂浮
flying|飞翔
wading|涉水
partially submerged|半身浸水
hug|拥抱
kiss|亲吻
eating|进食
licking|舔舐
sleeping|熟睡
stretching|伸懒腰
pov|第一人称视角
pov hands|第一人称手部视角
pov doorway|门口第一人称视角
straight-on|正面平视
cropped torso|躯干裁切构图
cropped legs|腿部裁切构图
feet out of frame|脚部在画面外
foot out of frame|单脚在画面外
ass focus|臀部聚焦构图
animal focus|动物聚焦
pokemon focus|宝可梦聚焦
tachi-e|角色立绘
grey background|灰色背景
blue background|蓝色背景
pink background|粉色背景
red background|红色背景
yellow background|黄色背景
purple background|紫色背景
green background|绿色背景
brown background|棕色背景
orange background|橙色背景
two-tone background|双色背景
blurry foreground|前景虚化
day|白天
nature|自然风光
star (sky)|夜空星辰
fire|火焰
smoke|烟雾
steam|蒸汽
wet|潮湿水珠
blood|血迹
blood on face|脸部血迹
petals|花瓣
falling petals|飘落花瓣
white flower|白花
red flower|红花
pink flower|粉花
blue flower|蓝花
yellow flower|黄花
purple flower|紫花
rose|玫瑰
red rose|红玫瑰
bouquet|花束
leaf|树叶
plant|植物
feathers|羽毛
butterfly|蝴蝶
bird|鸟
cat|猫
dog|狗
fish|鱼
animal|动物
bug|昆虫
christmas|圣诞节
christmas tree|圣诞树
christmas ornaments|圣诞装饰
christmas present|圣诞礼物
halloween|万圣节
happy birthday|生日主题
science fiction|科幻风格
military|军事元素
couch|沙发
bed sheet|床单
pillow|枕头
doorway|门口
open door|敞开的门
opening door|正在开门
box|盒子
gift|礼物
gift box|礼盒
candy|糖果
alcohol|酒饮
plate|盘子
bowl|碗
tray|托盘
mug|马克杯
drinking glass|玻璃杯
drinking straw|吸管
bottle|瓶子
paper|纸张
cellphone|手机
smartphone|智能手机
movie camera|摄像机
microphone|麦克风
hand fan|折扇或团扇
broom|扫帚
rope|绳子
doll|人偶娃娃
stuffed toy|毛绒玩具
stuffed animal|毛绒动物
ball|球
swim ring|游泳圈
cigarette|香烟
instrument|乐器
weapon|武器
katana|武士刀
knife|刀具
gun|枪械
handgun|手枪
rifle|步枪
polearm|长柄武器
sheath|刀鞘
motor vehicle|机动车辆
mecha|机甲
tentacles|触手
gem|宝石
cross|十字架
crescent|新月符号
bubble|泡泡
sparkle|闪耀光点
light particles|光粒子
lens flare|镜头光晕
chromatic aberration|色差效果
motion lines|速度线
emphasis lines|集中线
heart|爱心符号
star (symbol)|星形符号
musical note|音符符号
speech bubble|对话气泡
thought bubble|思考气泡
spoken heart|对话爱心
spoken ellipsis|对话省略号
notice lines|惊叹提示线
sound effects|拟声词特效
?|问号符号
!|感叹号符号
...|省略号符号
border|画面边框
white border|白色边框
outside border|超出边框
letterboxed|上下黑边
outline|描边轮廓
white outline|白色描边
spot color|局部点缀色
4koma|四格漫画
2koma|两格漫画
cover|封面
cover page|封面页
chibi only|仅Q版角色
parody|致敬梗图
crossover|跨作品联动
meme|梗图
dual persona|双面人设
personification|拟人化
pokemon (creature)|宝可梦生物
one-hour drawing challenge|一小时速涂挑战
censored|已打码
uncensored|无修正
mosaic censoring|马赛克打码
bar censor|黑条打码
convenient censoring|圣光或巧合遮挡
artist name|画师署名
character name|角色名称
copyright name|作品版权名
twitter username|推特用户名
patreon username|Patreon用户名
web address|网址水印
copyright notice|版权声明
dated|标注日期
korean text|韩文文字
commentary|作者附注
commentary request|请求翻译附注
translated|已翻译
revision|修订版本
ai-assisted|AI辅助绘制`;
const terms=Object.fromEntries(rows.split('\n').map(line=>line.split('|')));await mkdir('public/glossary',{recursive:true});await writeFile('public/glossary/zh-cn.json',JSON.stringify({version:1,license:'CC0-1.0',source:'Original short glossary authored for Lucifer FX Share; general vocabulary, not an automatic full-prompt translation service.',terms},null,2));console.log(Object.keys(terms).length+' original glossary terms');

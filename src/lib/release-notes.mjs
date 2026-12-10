import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-10',features:[
 {title:'按类别挑选 D 站标签',description:'想借用参考图的姿势，又想保留自己角色的发色？在「D站图库」打开图片，按姿势与构图、身体细节、外貌、服饰、场景或其他分组勾选。换图后会记住分组偏好，也可以反选，或单独复制外貌和服饰。内置中文词库从 345 条扩充到 1,342 条，看标签和筛选时都能用中文。'},
 {title:'在本机从图片反推标签',description:'进入「D站图库 → 本地图片反推」，首次选择并下载一个模型，再拖入、粘贴或选择图片，点「开始反推」。图片在本机处理，优先用 WebGPU 加速，也支持 CPU。调整置信度阈值后，可以复制勾选的词或存为卡片。'},
 {title:'给原站标签补漏',description:'在 D 站图片详情点「本地反推标签」，可以切换「原站标签」「合并补充」和「仅反推」。合并时，新补出的词会标上加号，方便逐个取舍。'},
 {title:'贡献与致谢',description:'D 站标签分组、中文词库扩充和本地图片反推由 Knnolg 贡献（#8、#9）。感谢安东尼娅！'}
]};
export const RELEASE_SEEN_KEY='lucifer-share-release-seen-v1';
export function needsReleaseNotes(storage){try{return storage.getItem(RELEASE_SEEN_KEY)!==RELEASE_NOTES.version;}catch{return true;}}

export const RELEASE_NOTES=isAndroid()?{version:'1.13.0',title:'Android 更新说明',date:'2026-10-03',features:[
 {title:'Android 恢复更新',description:'沿用原应用身份与存储，对齐分享版 1.12.2 的主题、提示词编辑器、尺寸校准、生成费用徽标与图库。'},
 {title:'V4.5 与参考图',description:'支持 V5 Full、V4.5 Full / Curated，精准参考与 Vibe 分开；编码需要主动点击，不自动重试。费用未知时明确显示。'},
 {title:'图库与历史',description:'搜索、收藏、手工标签、日期/模型分组、跨页选择、两图对比与导出。回收站保留七天；收藏、手动保存及系统目录中的外部文件始终保护。'},
 {title:'保留手机原生操作',description:'文件导出、相册保存和系统分享继续由系统确认。APK 覆盖安装保留应用数据；没有 Windows 托盘或后台 ZIP 安装。'},
 {title:'自动输出可以关闭',description:'关闭后仍保留内部历史缓存，预览、历史和手动保存可用。内部缓存与回收站仍占手机存储。'}
]}:WINDOWS_NOTES;

export const RELEASE_EDITIONS=isAndroid()?[RELEASE_NOTES]:[WINDOWS_NOTES,...archive];

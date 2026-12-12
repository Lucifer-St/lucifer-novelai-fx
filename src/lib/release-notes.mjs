import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-12',features:[
 {title:'画风抽卡，先看样张再选人',description:'在「画风抽卡」按画风抽取三组配方，或输入部分名字、别名和风格，照着样张勾选画师。点图查看相近画师，或把同一位画师的 V4.5 和 V5 样张并排看。法典样张按需联网读取。'},
 {title:'只换一位，或收藏整组',description:'锁定喜欢的画师和权重，点「变体」换掉其余画师。勾选两张可以混合。爱心收藏单卡，「收藏整组」保留 A/B/C 的顺序和权重。未收藏的轮次不自动保存。'},
 {title:'在卡片里做 1girl 测试',description:'使用工作台模型、默认尺寸和标准质量标签。三张卡共用测试种子，在卡内直接看结果，不动原稿。抽卡不消耗生图额度，试画按服务计费。默认先确认，开启「一键试画」后点击测试即提交一张。'},
 {title:'从图包或剪贴板拆解画风',description:'在法典图片详情点「拆解画风」，逐个查看配方里的画师和权重。「剪贴板读图」在导入图片旁。监听默认关闭，开启后只在读图页处于前台时读取。图片直链会请求原站。'}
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

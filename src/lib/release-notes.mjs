import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-09',features:[
 {title:'V4.5 和 V5 共用精准参考',description:'现在 V4.5 和 V5 使用同一套精准参考，传一次图就行，在两个模型之间切换时参考图不会丢失。V4.5 专属的 Vibe Transfer 收在下方折叠栏里，需要时再展开。'},
 {title:'界面更清爽、暗色皮肤更好看',description:'把词典、Agent / MCP、恢复布局、重置参数、配方导入导出和快捷键说明收进了顶栏最右侧的「更多」菜单；修好了暗色皮肤下卡片和联想栏发白、紫夜主题串色等问题，11 套皮肤也按系列分好了组。'},
 {title:'抽卡顺手小工具',description:'结果栏新增「配方速览」，可以快速看清当前图的 Seed 和参数，并一键锁定 Seed 继续微调；提示词框加上了大致字数统计和一键整理（清多余逗号、去重、格式转换，随时可 Ctrl+Z 撤销）；尺寸区新增常用画幅比例按钮，点一下就能算出 Opus 免费范围内的合适分辨率。'},
 {title:'角色管理与快捷键',description:'多角色现在可以写备注名、调整顺序和一键复制；平时可以用 Ctrl+S 保存当前图片、Alt+左右方向键翻看历史、按 ? 查看全部快捷键。'}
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

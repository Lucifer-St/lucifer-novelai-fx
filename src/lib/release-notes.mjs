import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-30',features:[
 {title:'在修图工坊直接重绘',description:'涂好蒙版，调整提示词和强度，点「生成重绘」就能在原窗口看结果。每次用随机种子生成 1 张，需联网，可能消耗 Anlas 或网关额度。'},
 {title:'重跑或接着修',description:'点「用原底图再跑一次」保留原图和蒙版。满意后可直接下载、保存到精选目录，或点「用结果继续修」换底图并清空蒙版。'},
 {title:'柔化笔刷边缘',description:'给模型留出笔触周围的空间，再按原蒙版柔和贴回，减少笔刷轮廓，保留选区外的画面。'},
 {title:'小选区减少传输',description:'符合条件时只发送选区和周围画面，回图按原尺寸贴回，降低大图重绘的超时风险。'},
 {title:'超时保留蒙版',description:'遇到网关 504 时保留底图和蒙版，不会自动重试。上次请求可能仍在处理，请先核对结果和费用。'}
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

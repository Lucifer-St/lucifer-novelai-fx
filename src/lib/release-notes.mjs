import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-15',features:[
 {title:'六款作品主题',description:'打开「更多 → 皮肤与加载画面」，在「作品主题」里选择 ISLAND、月姬、ATRI、光翼共鸣、乾纱凪、爱弥斯。'},
 {title:'按需下载作品插画',description:'光翼共鸣可直接使用。其余五款的插画不随安装包提供，点「下载作品插画」后才会从原站下载到本机。下载完成后可以离线使用。'},
 {title:'切换立绘，每款主题单独记忆',description:'点「图像模型」旁的「换立绘」，或在皮肤面板点「切换当前立绘」。光翼共鸣可在常服和变身之间切换。在同一浏览器里选回主题时，会显示上次选的立绘。'},
 {title:'保留当前画面和配方',description:'换主题或立绘时，提示词、参数和当前结果保持不变。等待插画仍可单独选择，关闭「角色装饰」可隐藏顶栏头像和生成按钮上的装饰。'}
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

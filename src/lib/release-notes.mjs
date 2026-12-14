import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-13',features:[
 {title:'把一轮图挑成一组',description:'在历史里点「新建本轮挑片」，选出喜欢的单张，调整顺序。导出分享副本时，在本机检查并移除生成参数，原图保留。'},
 {title:'看清这次会发几笔请求',description:'点生成按钮下的单行摘要查看用量，在 Anlas 面板设置本轮提交上限。逐张与 ABC 对照按请求数计算。兼容网关可手动核对有完整请求 ID 的账目。'},
 {title:'等得久时知道下一步怎么做',description:'进度区会提示当前阶段。结果未知时先查历史和账单。已收到图片但保存失败时，有恢复数据就能单独补存，无需再次生成。'},
 {title:'把常用入口放在手边',description:'「素材库」可以置顶常用图库。「更多」里有设置、皮肤、更新与反馈。用顶栏时钟或 Ctrl + Shift + H 切到桌面时钟，点底部箭头再点「继续」返回。'},
 {title:'编辑和对照更顺手',description:'在角色之间快速切换，应用卡片前检查变化。对照结果可并排查看，按单张回看配方和种子。'}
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

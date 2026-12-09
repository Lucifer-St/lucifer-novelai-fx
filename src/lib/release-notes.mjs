import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-09',features:[
 {title:'V4.5 / V5 精准参考统一与跨模型保留',description:'V4.5 与 V5 现共用右侧顶部同一套「精准参考」卡片系统：上传一次自动准备两套模型适配副本，在 V4.5 / V5 Full / Curated 间切换模型时参考图与启用状态均保留不丢。V4.5 专属 Vibe Transfer 收纳在下方折叠卡并与精准参考互斥。'},
 {title:'暗色皮肤穿帮修复与顶栏减负',description:'修复 Lemmtear / ExS-TiA Magica 下卡片架与标签联想发白问题，校正 ExS-TiA Magica 的紫夜配色，修正精准参考 5 列按钮错位；中文释义、Agent/MCP、布局/参数重置、配方导入导出与快捷键速查统一收进顶栏最右侧「更多」菜单，并按系列为 11 套皮肤分组与标明浅暗/角色装饰。'},
 {title:'画布配方速览、提示词整理与 Opus 1MP 比例速算',description:'主画布结果栏新增「配方速览」弹层，支持一键锁定 Seed 不改提示词；提示词栏新增本机 Token 估算与一键整理（清理逗号、去重、SD 转 NAI、括号转数值，全支持 Ctrl+Z 撤销）；尺寸区新增 Opus 1MP 比例速算胶囊。'},
 {title:'多角色管理与常用快捷键',description:'每个角色支持自定义备注名、上下排序与一键复制；全局新增 Ctrl/⌘+S 保存当前结果、Alt+←/→ 翻阅历史、按 ? 打开快捷键速查弹窗。'}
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

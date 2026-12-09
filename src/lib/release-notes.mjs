import archive from './windows-release-archive.json' with {type:'json'};
import {RELEASE_CONFIG} from '../../shared/release-config.mjs';
import {isAndroid} from './platform.mjs';
const WINDOWS_NOTES={version:RELEASE_CONFIG.version,title:'更新说明',date:'2026-12-09',features:[
 {title:'修图工坊与专业调色（Camera Raw 风格）',description:'结果栏、历史快捷条和图库详情都能打开「修图」。内置 9 套一键滤镜、实时 RGB 直方图、光影/色彩/质感分组（含白黑色阶、自然饱和度、去朦胧）、可折叠 RGB 色调曲线、8 色 HSL 混色器、高光/阴影分离色调，以及裁剪旋转、打码、文字和标注画笔。滚轮缩放、中键拖动，支持分屏对比和按住看原图。'},
 {title:'参数点选微调与数字直输',description:'修图参数滑块平时保持简洁，点选任意参数行即可展开「◀ 微调 / ↺ 还原 / ▶ 微调」三键，点击数值可直接输入目标参数并回车生效，按 Esc 仅退出输入不误关弹窗。'},
 {title:'局部重绘与画质增强整合',description:'局部重绘迁入修图工坊，支持直接在工坊内改提示词、插卡片、套用修手/修脚/修脸/补细节/去瑕疵预设及蒙版扩展/羽化；画质增强提供多档预设、1×–2× 64 对齐尺寸与 Opus 条件免费面积提示，应用后均只回填主画布，不自动生图。'},
 {title:'另存与脱敏导出',description:'修图结果可另存到你设置的保存目录，自动用新文件名绝不覆盖原图，也可下载副本；默认剥离 PNG 文字元数据和像素隐写，防止分享带出提示词。更新后若提示接口不存在，请重启一次应用。'}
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

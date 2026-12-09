# Lucifer NovelAI FX

**面向 NovelAI Diffusion V5 Full / Curated 与 V4.5 Full / Curated 的 Windows / Android 中文创作工作台。** 本项目为个人维护的非官方前端，与 NovelAI 官方无隶属关系；仅在你明确点击生成时，才会向自行配置的官方接口或兼容网关提交生图请求。

[下载最新版](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/latest) · [直接下载 v1.22.0 Windows x64](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/v1.22.0/Lucifer-NovelAI-FX-Share-1.22.0-Windows-x64.zip) · [核对 SHA-256](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/v1.22.0/SHA256SUMS-1.22.0.txt) · [完整更新日志](./docs/CHANGELOG.md) · [报告 Bug](https://github.com/Lucifer-St/lucifer-novelai-fx/issues/new?template=bug_report.yml) · [提出改进](https://github.com/Lucifer-St/lucifer-novelai-fx/issues/new?template=feature_request.yml)

> **Android 客户端（独立发布）：** [下载 Android 1.13.0 APK](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/android-v1.13.0/Lucifer-NovelAI-FX-Share-1.13.0-Android.apk) · [校验值](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/android-v1.13.0/SHA256SUMS-Android-1.13.0.txt) · [安装说明](./docs/ANDROID-SOURCE.md) · [Android 更新记录](./docs/ANDROID-UPGRADE.md)。沿用原签名，可直接覆盖 1.1.1（切勿先卸载）；Windows 与 Android 两个平台分别发布。

<p align="center">
  <a href="./assets/readme/v2/hero.webp"><img src="./assets/readme/v2/hero.webp" width="100%" alt="Sugar、Lily、Claire 与 Noire 在创作工房共同整理画面、构图和配方"></a>
</p>

<p align="center">
  <a href="./assets/readme/v2/screens/overview.webp"><img src="./assets/readme/v2/screens/overview.webp" width="100%" alt="三栏创作工作台实机截图，已遮盖余额及本机保存位置"></a>
</p>

> 截图说明：优先使用作者实际工作台截图（已裁去个人路径并遮盖余额/保存位置）。部分截图源自个人版，包含 **Grok / ComfyUI 入口图标**——这两项集成不随公开分享版提供；新安装仅预置 Claire、Noire、Rena 三张提示词卡，不含截图中的自建卡片与预设。

## 核心能力

FX 使用你自己的 NovelAI 账号或兼容网关额度，把长提示词、角色、图片后期、局部重绘、对照实验与本地图库整合成一条连续的本机工作流：

| 创作环节 | 核心能力 |
|---|---|
| **Prompt 与资料分层** | 原生长文本编辑与 `{}` / `[]` / `::` 权重高亮、离线本地 Danbooru 标签建议；**提示词卡**（可组合/单卡移除）、**完整预设**（恢复整套参数）与**草稿**（含输入图/蒙版/对照状态）清晰分层 |
| **修图工坊 · 重绘 · 增强** | 内置本地修图窗口：支持 9 套风格滤镜、基础与进阶调色（曝光亮暗、色调曲线、8 色分色微调、高光阴影调色）、点选微调与数字直输，以及裁剪旋转、打码、画笔标注与加文字；同时整合了局部重绘和画质增强，另存时自动起新名不覆盖原图，默认清理隐藏提示词信息 |
| **多角色与选择性导入** | 每个角色独立正负 Prompt 与按画布比例拖拽定位；导入 PNG / JPEG / WebP 时逐组勾选替换或 append，隔离未知字段，导入不自动生图 |
| **A/B/C 对照与串行历史** | A 为基准、B/C 仅存差异并共用 seed；多图任务先冻结参数再单张串行，支持 stop-after-current 与刷新接回，不自动重试模糊失败的付费请求；本地历史支持分页、生成图库与两图对比 |
| **灵感图库与本地词典** | D 站（Danbooru）图库分类挑词、收藏与设为精准参考；独立法典图鉴与「★ 我的收藏」面板；本地中文释义词典与自定义词条 |

<details>
<summary><strong>展开查看功能实机截图（卡片、多角色、选择性导入、A/B/C 对照与图库）</strong></summary>

- **提示词卡与完整预设**：[常用卡片架](./assets/readme/v2/screens/cards.webp) · [完整预设示例](./assets/readme/v2/screens/presets.webp)
- **多角色定位与图片导入**：[多角色画布](./assets/readme/v2/screens/characters.webp) · [选择性导入界面](./assets/readme/v2/screens/import.webp)
- **对照实验与灵感图库**：[A/B/C 共 seed 对照](./assets/readme/v2/screens/comparison.webp) · [D 站图库与法典图鉴](./assets/readme/v2/screens/gallery.webp)

<p align="center">
  <a href="./assets/readme/v2/screens/cards.webp"><img src="./assets/readme/v2/screens/cards.webp" width="49%" alt="提示词卡组合示例"></a>
  <a href="./assets/readme/v2/screens/comparison.webp"><img src="./assets/readme/v2/screens/comparison.webp" width="49%" alt="A/B/C 对照界面"></a>
</p>
<p align="center">
  <a href="./assets/readme/v2/screens/characters.webp"><img src="./assets/readme/v2/screens/characters.webp" width="49%" alt="多角色定位画布"></a>
  <a href="./assets/readme/v2/screens/gallery.webp"><img src="./assets/readme/v2/screens/gallery.webp" width="49%" alt="D 站图库与法典图鉴"></a>
</p>

</details>

## 11 套工作台主题与 9 张独立等待插画

主题仅改变装帧、角色装饰与配色层级，不影响 Prompt、参数或生成请求；支持桌面三栏拖宽、侧栏折叠与窄屏适配。**等待插画**独立于主题选择，内置 9 张插画、简洁卡与按次随机模式。

- **光翼战姬系列**：`ExS-TiA`（蓝白光轨） · `ExS-TiA Chevalier`（绯色羽翼） · `ExS-TiA Magica`（暗色紫夜）
- **经典与典藏系列**：`经典版` · `Teresa · 特蕾莎` · `Sacred Lineage`（双生书契） · `Symphonic` · `Elixir` · `Lemmtear`（暗色夜间） · `找出‘真实’的答案` · `名探偵の道も一歩から`

<p align="center">
  <a href="./assets/readme/v2/screens/themes.webp"><img src="./assets/readme/v2/screens/themes.webp" width="100%" alt="多款工作台主题缩略图总览"></a>
</p>

<details>
<summary><strong>展开查看单套皮肤完整截图与等待插画示例</strong></summary>

![ExS-TiA Chevalier 分享版实际工作台](./assets/readme/v2/screens/skin-exstia-chevalier.png)

[ExS-TiA](./assets/readme/v2/screens/skin-exstia.png) · [ExS-TiA Magica](./assets/readme/v2/screens/skin-exstia-magica.png) · [Teresa · 特蕾莎](./assets/readme/v2/screens/skin-teresa.webp) · [Sacred Lineage](./assets/readme/v2/screens/skin-book-contract.webp) · [Symphonic](./assets/readme/v2/screens/skin-symphonic.webp) · [Elixir](./assets/readme/v2/screens/skin-elixir.webp) · [Lemmtear](./assets/readme/v2/screens/skin-lemmtear.webp) · [找出‘真实’的答案](./assets/readme/v2/screens/skin-precure-scrapbook.webp) · [名探偵の道も一歩から](./assets/readme/v2/screens/skin-precure-days.webp) · [经典版](./assets/readme/v2/screens/skin-classic.webp)

<p align="center">
  <a href="./assets/readme/v2/screens/waiting.webp"><img src="./assets/readme/v2/screens/waiting.webp" width="100%" alt="独立等待插画示例"></a>
</p>

</details>

## 最新更新（v1.22.0 · 2026-12-09）

- **V4.5 和 V5 共用精准参考**：现在 V4.5 和 V5 使用同一套精准参考，传一次图就行，在两个模型之间切换时参考图不会丢失；V4.5 专属的 Vibe Transfer 收在下方折叠栏里，需要时再展开。
- **界面更清爽、暗色皮肤更好看**：把词典、Agent / MCP、恢复布局、重置参数、配方导入导出和快捷键说明收进了顶栏最右侧的「更多」菜单；修好了暗色皮肤下卡片和联想栏发白、紫夜主题串色等问题，11 套皮肤也按系列分好了组。
- **抽卡顺手小工具**：结果栏新增「配方速览」，可以快速看清当前图的 Seed 和参数，并一键锁定 Seed 继续微调；提示词框加上了大致字数统计和一键整理（清多余逗号、去重、格式转换，随时可 `Ctrl+Z` 撤销）；尺寸区新增常用画幅比例按钮，点一下就能算出 Opus 免费范围内的合适分辨率。
- **角色管理与快捷键**：多角色现在可以写备注名、调整顺序和一键复制；平时可以用 `Ctrl+S` 保存当前图片、`Alt+左右方向键` 翻看历史、按 `?` 查看全部快捷键。

> 历史版本 `v1.3.0 – v1.21.0` 的全部更新说明（含 v1.21.0 内置修图工坊）已归档至 **[完整更新日志（docs/CHANGELOG.md）](./docs/CHANGELOG.md)**，也可在 [GitHub Releases](https://github.com/Lucifer-St/lucifer-novelai-fx/releases) 查阅各版本校验值与下载包。

## Windows 安装与启动

支持 **Windows 10 / 11 x64**（便携包内置 Node.js，无需另装运行环境）：

1. 在 [Releases](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/latest) 下载 `Lucifer-NovelAI-FX-Share-1.22.0-Windows-x64.zip` 与 `SHA256SUMS-1.22.0.txt` 并核对哈希。
2. 完整解压到普通可写目录（切勿在 ZIP 预览窗内直接运行），双击 **`启动 Lucifer FX.exe`**。
3. 首次进入后填写自己的 NovelAI 官方 Token 或兼容网关地址，先点击只读连接检查，再从单张普通尺寸开始；需要完整角色/对照/高级控制时点击「展开完整功能」。

- **应用内更新**：1.6.0 起可在「更新 / 反馈」主动检查、下载校验并原位保留 `userdata` 完成升级（生成期间不会安装）。
- **详细文档**：[Windows 安装、升级与回退](./docs/WINDOWS.md) · [快速上手](./docs/WINDOWS-QUICKSTART.md) · [版本差异说明](./docs/EDITION-DIFFERENCES.md)

<details>
<summary><strong>可选：CLI、MCP 与 Agent 自动化入口</strong></summary>

Windows 包内附带 `fx.cmd`（使用随包 Node.js），提供 CLI 命令与 MCP 工具，支持离线冻结计划（`plan`）、查询状态与历史；仅在用户明确要求后执行 `generate` 才可能产生费用，普通桌面使用完全不依赖 Agent。详见 [Agent API 说明](./docs/AGENT_API.md)。

```powershell
fx.cmd status
fx.cmd plan --prompt "a quiet lake" --seed 42 --out plan.json
fx.cmd generate --plan plan.json --wait
```

</details>

## 本机数据、费用与公开边界

- **自备凭据与本机存储**：分享包不含任何作者凭据或私人服务；Windows 凭据经当前账户 DPAPI 加密，图片、历史、卡片、预设、草稿和设置默认存于便携目录 `userdata`（主题与三栏宽度存于浏览器本地存储）。
- **模型支持与排除范围**：支持 V5 Full / Curated（V5 Full 可选 Effort）与 V4.5 Full / Curated；V5 / V4.5 支持 Precise Reference，Vibe Transfer 仅用于 V4.5。个人版的 Grok / ComfyUI 集成不随公开版提供。
- **费用估算边界**：Anlas 面板仅为条件估算与手动校准参考，非官方实时余额；Opus 0 Anlas 与 V5 usage limit 以 [NovelAI FAQ](https://docs.novelai.net/en/faq/) 及所配置服务的实际计费为准。
- **联网透明**：仅在主动检查连接、点击生成、打开 D 站图库 / 法典图鉴或检查 GitHub 更新（可在设置中关闭）时联网；本地标签补全与修图工坊完全离线运行。
- **反馈与许可**：请勿在公开 Issue 粘贴 Token、Cookie、本机路径、私有 Prompt 或用户数据，安全问题请走 [GitHub 私密漏洞报告](https://github.com/Lucifer-St/lucifer-novelai-fx/security/advisories/new)（见 [SECURITY.md](./SECURITY.md)）。本仓库应用源码采用 [MIT License](./LICENSE)，开发构建见 [开发说明](./docs/DEVELOPMENT.md)；角色插画、截图与内置素材不自动纳入 MIT，详见 [许可边界](./docs/SOURCE-LICENSE.md) 与 [美术说明](./docs/ART-NOTICE.md)。

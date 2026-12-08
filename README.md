# Lucifer NovelAI FX

**面向 NovelAI Diffusion V5 Full 与 V4.5 Full / Curated 的 Windows / Android 中文创作工作台。** 这是个人维护的非官方前端，与 NovelAI 官方没有隶属关系。它把长 Prompt、角色、参数、图片配方、对照实验与本地资料组织在同一个界面中；只有你明确点击生成，才会向自己配置的 NovelAI 官方接口或兼容网关提交生图请求。

[下载最新版](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/latest) · [直接下载 v1.20.1 Windows x64](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/v1.20.1/Lucifer-NovelAI-FX-Share-1.20.1-Windows-x64.zip) · [核对 SHA-256](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/v1.20.1/SHA256SUMS-1.20.1.txt) · [报告 Bug](https://github.com/Lucifer-St/lucifer-novelai-fx/issues/new?template=bug_report.yml) · [提出改进](https://github.com/Lucifer-St/lucifer-novelai-fx/issues/new?template=feature_request.yml)

**Android 恢复更新：** [下载 Android 1.13.0 APK](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/android-v1.13.0/Lucifer-NovelAI-FX-Share-1.13.0-Android.apk) · [校验值](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/download/android-v1.13.0/SHA256SUMS-Android-1.13.0.txt) · [安装与平台说明](docs/ANDROID-SOURCE.md)。沿用原签名，可直接覆盖 1.1.1；不要先卸载。Windows 当前稳定下载为 1.20.1，两个平台分别发布。

Android 本次对齐 Windows 1.12.2 的编辑器、11 套主题、V4.5 / V5、参考图、历史分页和生成图库，并补齐原生存储、备份、费用与重复提交保护。已验证 Android 15 模拟器，未作实体手机、Android 10 或真实付费接口验收。图库清理保护系统目录中的外部导出；超大图库性能仍需实机评估。详见 [Android 更新记录](docs/ANDROID-UPGRADE.md)。

<p align="center">
  <a href="./assets/readme/v2/hero.webp"><img src="./assets/readme/v2/hero.webp" width="100%" alt="Sugar、Lily、Claire 与 Noire 在创作工房共同整理画面、构图和配方"></a>
</p>

<p align="center">
  <a href="./assets/readme/v2/screens/overview.webp"><img src="./assets/readme/v2/screens/overview.webp" width="100%" alt="作者提供的三栏创作工作台截图，已遮盖余额及本机保存位置"></a>
</p>

> 本页优先使用作者提供的实际截图，已裁去个人路径与署名、遮盖余额和保存位置；Teresa、Sacred Lineage 与经典版展示沿用公开版截图。部分截图来自个人版，保留了 **Grok 图标与 ComfyUI 入口**：这些集成不随公开版提供，公开版目前仅预留可折叠的 LLM 扩展位置，尚未接入模型。截图中的自建卡片与预设也不代表随包内容。角色场景插画由 Triangle 素材工作区另行制作；未为截图重新提交 NovelAI 生图请求。

## 把分散步骤接成一条本机工作流

NovelAI 官网已经提供正负 Prompt、强调语法与高亮、标签建议、多角色与位置画布、图生图、History、Prompt Chunks 和图片参数回读。FX 使用相同的底层 NovelAI 模型与账户额度，把这些能力重新组织成适合长时间使用的中文本机工作台。

你可以继续整理越来越长的 Prompt，只取回旧图中真正需要的参数，公平比较多套方案，在批量请求中避免模糊失败后的重复提交，并把历史、资料和自己的 Agent 接进同一套工作流。官方能力可参考 [Prompt 与基础设置](https://docs.novelai.net/en/image/basics/)、[强调与弱化](https://docs.novelai.net/en/image/strengthening-weakening/) 和 [多角色 Prompt](https://docs.novelai.net/en/image/multiplecharacters/)。

| 创作环节 | NovelAI 官网已有 | FX 的实现重点 |
|---|---|---|
| 写 Prompt | 正负 Prompt、强调、高亮、标签建议 | 原生长文本编辑器、正负标签页、本地建议、卡片 / 预设 / 草稿分层 |
| 多角色与旧图 | 角色 Prompt、位置画布、图生图、参数回读 | 按画布比例定位；PNG/JPEG/WebP 逐组选取、append 与未知字段隔离 |
| 试验与批次 | seed、Varieties、Enhance、多图 | A/B/C 共 seed、差异覆盖、采用方案、串行与 stop-after-current |
| 连续工作 | 当前页面 History | 本地历史、任务接回、选择保持、布局与外观偏好持久化 |

<p align="center">
  <a href="./assets/readme/v2/section-workflow.svg"><img src="./assets/readme/v2/section-workflow.svg" width="100%" alt="卡片、构图与对照的工作流章节"></a>
</p>

<p align="center">
  <a href="./assets/readme/v2/workflow.webp"><img src="./assets/readme/v2/workflow.webp" width="100%" alt="角色围绕 Prompt、卡片与参数组织创作流程的章节视觉"></a>
</p>

## 一步步把 Prompt 变成可复用资料

正面 Prompt、负面 Prompt 与每个角色自己的正负 Prompt 都保留熟悉的输入、选区、Undo、中文输入法和键盘操作；权重高亮会把 `{}`、`[]` 和数值 `::` 的嵌套强弱直接画在文字上。标签建议来自随包本地 Danbooru 词表，不会为了补全把正在写的 Prompt 交给远程建议接口。

从一次编辑到长期资料，FX 分成三个层次：

1. **提示词卡**是一段可组合的画风、角色或场景词。插入后仍可继续改写，也可以只移除这张卡对应的文本；卡片可设置分类与本地封面。
2. **完整预设**保存正面、负面、角色与生成参数，用来恢复一整套配方。
3. **草稿**再保存输入图、蒙版和 A/B/C 差异，用来接回正在进行的工作；恢复草稿不会自动生图。

官网也有可分类、嵌套并跨设备保存的 [Prompt Chunks](https://docs.novelai.net/en/image/promptchunks/)。FX 的区别是把可移除卡片实例、完整预设和含图片的草稿放进本机资料库，而不是声称官网没有复用能力。

<p align="center">
  <a href="./assets/readme/v2/screens/cards.webp"><img src="./assets/readme/v2/screens/cards.webp" width="620" alt="作者自建卡片的组合示例：已使用的卡片与常用卡片架"></a>
</p>

图中包含作者自己的卡片；新安装只预置 Claire、Noire、Rena，其他卡片可自行创建或导入。

<details>
<summary>完整预设：把整套参数保存下来（作者示例）</summary>

<p align="center"><a href="./assets/readme/v2/screens/presets.webp"><img src="./assets/readme/v2/screens/presets.webp" width="100%" alt="作者自建的完整预设：包含 Prompt、角色及全部生成参数"></a></p>

这是用户自建预设示例；新安装仅预置三张提示词卡，不附带这份完整预设。

</details>

## 多角色定位，与选择性图片导入

每个角色都可以分别编辑正面与负面 Prompt，并在按当前输出宽高比显示的画布上拖动位置。坐标会随角色设置一起进入配方，不必在固定方格和最终构图之间反复换算。

导入 PNG、JPEG 或 WebP 时，FX 会先显示解析来源与可用字段，再让你逐项选择 Prompt、负面 Prompt、角色、参数和 seed。你可以替换当前内容，也可以 append；图片没有的项目不会把现有编辑器清空，未识别或不安全直接应用的字段会被隔离保留。导入按钮只恢复所选内容，不会顺手触发生成。

官网已经支持多角色、位置画布、图生图，也能把保存的图片拖回页面恢复 Prompt 与参数；官方说明默认会带回 seed。FX 在此基础上强调“先看、再选、再导入”，让每次导入的范围清楚、可控。

<p align="center">
  <a href="./assets/readme/v2/screens/characters.webp"><img src="./assets/readme/v2/screens/characters.webp" width="100%" alt="多角色正负 Prompt 与比例正确的位置画布"></a>
  <a href="./assets/readme/v2/screens/import.webp"><img src="./assets/readme/v2/screens/import.webp" width="100%" alt="PNG、JPEG、WebP 参数分组选择导入界面"></a>
</p>

常用创作控制保留文生图、图生图、局部重绘、PGR、采样与尺寸参数；高级生成设置和原始请求查看集中在图像工具 / API 工作台。部分工具能否使用仍取决于所配置服务的支持范围。

## A/B/C 对照、串行任务与本地历史

对照模式把 A 设为共同基准，B/C 只保存相对 A 的差异。每轮共用 seed，界面直接列出改了哪些字段；不满意可以恢复继承，满意可以采用某个方案继续编辑。这样比较的是明确变量，而不是凭记忆猜上一张用了什么参数。

历史先读取最近 200 条；展开历史区域后点击“加载更早记录”，即可继续访问磁盘中更早的创作记录。

多图任务会先固定本轮参数，再按单张串行提交。点击停止时，当前张完成后不再提交后续图片，已经完成的结果仍可查看和保存。请求回执不明确时，FX 会继续查询原任务，不创建新任务自动重试可能收费的生成。

普通生成和逐张批次可以在刷新后按原任务接回；你正在查看旧图时，新结果不会强行抢走当前选择。A/B/C 对照采取更保守的边界：离开或刷新页面会请求停止后续方案，当前已经开始的方案可能完成，未提交的方案不会在重开页面后自动继续；完成记录仍可查看。官网本身也有页面 History、seed 复用与参数回拖，但官方说明刷新或关闭页面后未下载图片会丢失；详见 [官方入门与 History 说明](https://docs.novelai.net/en/image/tutorial-imgintro/)。

<p align="center">
  <a href="./assets/readme/v2/screens/comparison.webp"><img src="./assets/readme/v2/screens/comparison.webp" width="100%" alt="A/B/C 共 seed 对照、参数差异与采用方案界面"></a>
</p>

<p align="center">
  <a href="./assets/readme/v2/section-gallery.svg"><img src="./assets/readme/v2/section-gallery.svg" width="100%" alt="图库、主题与等待画面的画廊章节"></a>
</p>

## 找灵感：D 站图库与法典图鉴

D 站（Danbooru）图库可以按标签、评分、排序和上传时间浏览；进入详情后，可以按 artist、character、copyright、general 等类别取舍标签，在 NovelAI 格式与原始 tag 之间切换，把选中内容存成本机卡片。原图只在你打开查看器后读取，可缩放、拖动，也能作为真实图片文件拖回导入区。

中文释义提供本地词典与自定义词条；未知词保留原文，外部翻译由你主动复制并打开网页。

法典图鉴以独立 Atlas 打开，自己的主题、密度与深色设置保存到独立存储。图库和图鉴都是资料辅助：浏览不会自动变成生成请求，也不代表来源图片自动取得再分发许可。

<p align="center">
  <a href="./assets/readme/v2/screens/gallery.webp"><img src="./assets/readme/v2/screens/gallery.webp" width="100%" alt="Danbooru 分类选取标签、原图查看与法典图鉴入口"></a>
</p>

<p align="center">
  <a href="./assets/readme/v2/theme-archive.webp"><img src="./assets/readme/v2/theme-archive.webp" width="100%" alt="Claire 与 Noire 整理八种装帧布样和等待插画画册"></a>
</p>

## 11 套工作台主题，9 张独立等待插画

主题改变工作台的装帧、角色装饰与信息层级，不改变 Prompt、参数、历史或生成请求。三栏宽度可以拖动调整并保存；收起参数栏或切换窄屏时，主题立绘按原始比例重新排布。

| 工作台主题 | 视觉方向 |
|---|---|
| 经典版 | 清透蓝白 · 专注创作 |
| ExS-TiA | 光之翼 · 蓝白光轨 |
| ExS-TiA Chevalier | 王家之剑 · 绯色羽翼 |
| ExS-TiA Magica | 四机翼阵 · 紫夜微光 |
| Teresa · 特蕾莎 | 暖纸私笺 · 皇冠蜡封 |
| Sacred Lineage | 双生书契 · Claire 书签 |
| Symphonic | Lily & Sugar · 薄荷协奏 |
| Elixir | Rose & Lime · 骑士装帧 |
| Lemmtear | 青红装甲 · 夜间创作 |
| 找出‘真实’的答案 | Arcana Shadow & Eclair · 双页拼贴 |
| 名探偵の道も一歩から | るるか & くれあ · 日常相册 |

<p align="center">
  <a href="./assets/readme/v2/screens/themes.webp"><img src="./assets/readme/v2/screens/themes.webp" width="100%" alt="八款已实装主题的真实工作台缩略图：包含新增 Teresa"></a>
</p>

**1.9.0 新增光翼战姬系列**：大幅官方立绘、无框构图、装备线稿与分层明朝体台词。三款均支持参数栏收起、独立调整栏宽和手机布局；模型、权重高亮、卡片与加载画面选择保持完整。

三款新主题截图使用分享版界面与本地模拟数据，未提交真实生图请求。

![ExS-TiA Chevalier 分享版实际工作台](./assets/readme/v2/screens/skin-exstia-chevalier.png)

[ExS-TiA](./assets/readme/v2/screens/skin-exstia.png) · [ExS-TiA Magica](./assets/readme/v2/screens/skin-exstia-magica.png)

<details>
<summary>查看各主题完整截图</summary>

[Teresa · 特蕾莎](./assets/readme/v2/screens/skin-teresa.webp) · [Sacred Lineage](./assets/readme/v2/screens/skin-book-contract.webp) · [Symphonic](./assets/readme/v2/screens/skin-symphonic.webp) · [Elixir](./assets/readme/v2/screens/skin-elixir.webp) · [Lemmtear](./assets/readme/v2/screens/skin-lemmtear.webp) · [找出‘真实’的答案](./assets/readme/v2/screens/skin-precure-scrapbook.webp) · [名探偵の道も一歩から](./assets/readme/v2/screens/skin-precure-days.webp) · [经典版](./assets/readme/v2/screens/skin-classic.webp)

</details>

等待画面与工作台主题是两套独立选择。当前有 **9 张插画等待图**，另有简洁状态图和随机模式；随机图只在提交任务时选一次，不会在同一任务等待过程中跳来跳去。新安装附带的 **Claire、Noire、Rena 三张内容是提示词卡**，不是三套完整预设，也不是等待插画数量。

<p align="center">
  <a href="./assets/readme/v2/screens/waiting.webp"><img src="./assets/readme/v2/screens/waiting.webp" width="100%" alt="生成等待时显示独立插画并继续浏览本地旧图"></a>
</p>

图为 9 张等待插画中的 3 张示例。

## 更新说明

### [v1.20.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.20.1) · 2026-12-07

- 修复 D 站把两个有效标签误拼成一个词的问题。school uniform、school, uniform 和 school，uniform 都按两个条件搜索；输入 school_uniform 搜索单个标签。white background 等已收录的多词标签仍可自动补下划线。

### [v1.20.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.20.0) · 2026-12-07

- D 站搜索和已收藏列表支持一键收藏、加入精准参考。来自 D 站的精准参考也能点星，移除参考图后仍可按帖子找回。收藏保存在当前浏览器。
- 搜索框保留输入的中英文逗号，Tab 只补全当前标签。提交时仍按独立标签向 D 站查询。
- 双标签按评分或收藏排序遇到匿名限制时，少于 200 条的完整结果可精确排序；达到上限会提示缩小范围或切换最新上传。

### [v1.19.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.19.1) · 2026-12-06

- 法典图鉴默认在窗口中打开。右上角可切换全屏或窗口，下次打开沿用上次的选择。
- 复制提示词只复制文字，点星标才会收藏。图鉴内用原有星标进出收藏，工作台仍可从「★ 我的收藏」直接打开收藏面板。
- 只有打开放大的例图后，才显示「查看原图」「导入当前原图」「设为参考图」。关图后自动收起。

### [v1.19.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.19.0) · 2026-12-06

- 从顶栏「法典图鉴」旁打开「★ 我的收藏」，按法典、文件夹或关键词找图。收藏先从本地显示，再补齐负面词、角色词和多张配图。
- 可在应用内放大原图、解析生成参数、复制提示词或存为卡片，也可直接设为精准参考，保留当前提示词与生成尺寸。
- 感谢 @chicaiy 提出并实现 PR #7，为法典图鉴带来了独立收藏面板和原图工具。

### [v1.18.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.18.0) · 2026-12-06

![1.18.0 更新说明弹窗](./assets/readme/release-1.18.0.png)

**生成图库，把空间留给图片**　搜索和收藏留在顶栏，按 Seed、模型或日期筛选时再展开「筛选」。点缩略图可看参数和编辑标签，勾选图片后可批量导出或删除；两图对比移到了网格上方。

**从历史图片接着创作**　用方向键翻图，悬停缩略图即可设为图生图底图、添加精准参考或复制起始 Seed。「仅已保存」筛选已载入的历史。卡片库分类显示数量，正文保留权重括号，最多预览四行。

**画布平移、源图对比与蒙版细涂**　按住空格拖动画布，Ctrl + 滚轮缩放。图生图和局部重绘结果可与当前源图分屏对比。绘制蒙版时用 [ / ] 调笔刷，B / E 切换画笔和橡皮，Ctrl + Z 撤销，最高可放大到 800%。

**提示词键盘反馈和小窗布局**　Ctrl + ↑ / ↓ 调权重时会短暂显示新值。快捷卡片里按 Esc 先清空搜索，再按一次关闭。暗色皮肤弹窗跟随主题，窄窗口的顶栏按钮和标签建议也更易操作。

### [v1.17.4](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.17.4) · 2026-12-05

- D 站搜索区新增左右箭头，可返回上一次搜索结果，也可前进到下一次，恢复当时的筛选和页码。从历史位置发起新搜索后，会清空前进记录。
- 工作台顶栏可一键将提示词、角色、参考图与生成参数重置为当前模型默认值，并可撤销。对照任务进行中会禁用重置；撤销时会保护后来编辑的 B/C 参数。

### [v1.17.3](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.17.3) · 2026-11-28

- 点击标签可直接搜索或加入搜索框。输入 white background 等词组会自动补下划线，多个标签可用逗号分隔。Enter 搜索，Tab 补全。词库已更新至 210,971 条。

### [v1.17.2](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.17.2) · 2026-11-25

- 本地图片导入框与 D 站图片详情均可「设为精准参考」。添加后保留当前的生成宽高、模式和提示词。D 站入口使用原图。

### [v1.17.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.17.1) · 2026-11-25

- 修复 V5 精准参考的预计费用。符合 Opus 免费条件时，一张图免基础费，精准参考仍按每张参考图、每张生成结果 5 Anlas 计费。

### [v1.17.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.17.0) · 2026-11-25

- 新增 V5 精准参考。打开「参数 → 精准参考」，上传图片后选择角色、风格、角色与风格或衣装。V5 Full（High / Medium）和 V5 Curated 均支持。
- 强度最高 5。角色参照可勾选「尽量保留原服装」。每张启用的参考图，为每张生成图附加 5 Anlas。切到 V5 局部重绘时会暂停参照，切回后可继续使用。

### [v1.16.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.16.0) · 2026-11-23

- Windows 新增 V5 Curated。默认仍是 V5 Full，V5 Curated 的局部重绘使用 V4.5 Curated。
- V5 Full 可在模型下方切换 Effort，默认 High。Medium 固定 14 步、Euler Ancestral 和 Heavy 负面预设，仍可调整引导强度。切回 High 会恢复原有设置。

### [v1.15.4](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.15.4) · 2026-11-18

- Windows 工作台的「失败后自动重试」移到生成按钮上方、「自动添加质量标签」左侧。保留原开关偏好，仍仅对确认未发送的请求重试。

### [v1.15.3](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.15.3) · 2026-11-16

- 生成按钮下方新增 **「失败后自动重试」**，默认关闭。开启后，确认请求尚未发出的部分连接故障（包括证书链校验失败）会等几秒再试，直到连通、主动停止或达到原任务时限。
- 逐张模式接着当前张跑。如果上游已收到请求，或送达状态无法确认，工作台会保留失败提示。

### [v1.15.2](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.15.2) · 2026-11-13

- **跑图支持连续重连**：只要确认请求尚未发出，连接超时后会逐步拉开重连间隔，在原任务的等待时限内继续尝试。连上后用原参数继续跑图，画布显示重连次数。
- **可以随时停止**：到达任务时限、主动停止或请求送达状态无法确认时，结束重连并显示结果。默认任务时限仍为 10 分钟。

### [v1.15.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.15.1) · 2026-11-11

- **跑图自动重连**：首次建连超时且请求尚未发出时，工作台用原参数自动重连一次。页面短暂断线后也会接回原任务，无需再点生成。
- **防止重复出图和扣费**：请求可能已发出时，工作台会结束任务并保留错误提示。逐张模式在等待重连时可以停止。

### [v1.15.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.15.0) · 2026-10-11

- **提示词一键清空**：主提示词和角色正、负面框的底部右侧新增垃圾桶图标，不遮挡文字、滚动条或拖拽柄。仅清空当前框；空内容及输入法组词期间禁用，可用 Ctrl / ⌘ + Z 恢复文字和关联卡片。
- **卡片封面滚轮缩放**：插入图片后可在裁剪区滚动鼠标滚轮，以鼠标位置为中心在 100%–400% 范围缩放。保留拖动、滑杆、方向键与重置；取消保留原封面，确认仅保存裁剪副本。
- 两项功能已经个人版实际试用确认，现同步到 Windows 分享版。本次不替换独立 Android APK。

### [v1.14.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.14.0) · 2026-10-04

- 默认 **鼠标模式**，保留图片右键菜单与拖放；主动选择 **拖动模式** 才接管平移、滚轮缩放和双击适应 / 1:1。
- 拖入原图可读取保存的提示词与参数，确认所选项后导入，不自动生成。
- 提供低强调的 **专注看图** 入口，Esc 恢复原布局。移除图片上的手势文字，耗时移到预览标题旁。
- 精简图片操作栏，移除其中的图像工具与创建 B 快捷入口；顶栏图像工具 / API 继续可用。
- 继续保留右侧纵向历史记录。本次更新 Windows 版，Android 仍使用独立发布。

### [v1.13.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.13.1) · 2026-10-04

- 撤回实验查看器，恢复图片右键菜单、复制图片、在新标签页打开和原生拖放。
- 保留右侧「参数 / 历史」纵向浏览，其余图片查看交互恢复到原有方式。
- 新查看器先在个人版继续实验，确认后另行发布。已安装 1.13.0 的用户请升级本版，无需降级或重置数据。
- Android 使用独立发布，本次不替换 APK。

### [v1.13.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.13.0) · 2026-10-04 · 已撤出稳定版

> 此版存在图片右键与拖放回归，请使用 1.13.1；下列查看器功能暂缓发布。

- **专注看图**：预览右上角一键隐藏两侧与顶栏，点击退出或按 Esc 恢复原来的编辑布局。
- **查看细节**：适应画布、真实 1:1、滚轮缩放、拖动平移和双击切换；显示实际像素比例，不改变原图。
- **右侧历史**：从「参数 / 历史」切换，纵向两列浏览、刷新、搜索及加载更早记录，为主图腾出高度。
- **生成耗时**：移至图片预览标题旁，保留原有保存、下载、图生图等操作。
- 本次更新 Windows 版；Android 独立发布，本次不重新构建 APK。

### [v1.12.2](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.12.2) · 2026-09-30

- **纯系统托盘**：取消独立启动窗口。右键 Lucifer 图标查看状态和更新进度，打开工作台、启动服务、取消／重试下载及安全退出；双击直接打开工作台。
- **统一图标**：托盘与常驻程序使用桌面启动器同款 Lucifer logo。Windows 可能将图标收在右下角隐藏图标区。
- 从 1.12.0 / 1.12.1 升级后，待任务和安装结束，在旧窗口点“退出后台”再重新启动一次，即切换纯托盘。

### [v1.12.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.12.1) · 2026-09-30

- 从常驻启动器重新启动服务成功后，及时清除“正在启动”提示，避免与实际运行状态不一致。保留 1.12.0 的托盘、下载取消与重试功能。

### [v1.12.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.12.0) · 2026-09-30

- **常驻启动器**：显示后台状态、版本、端口、PID 和更新进度。关闭窗口收至托盘，重复启动唤回原窗口；可打开工作台、启动服务或安全退出后台。关闭网页不会结束服务，不设置开机自启。
- **下载取消与重试**：更新中心和启动器都可取消下载，清理本次暂存后手动重试。连续 30 秒无数据或达到总时限时停止并提示，当前安装和用户数据不受影响。安装阶段不允许取消。

### [v1.11.3](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.11.3) · 2026-09-29

生成按钮与 Anlas 数字徽标按各工作台皮肤适配颜色和小图标，保留原有角色装饰、框饰、尺寸和功能。工作台皮肤选择器将经典版固定在第一位，其余皮肤保持原顺序，当前选择与加载画面偏好不受影响。

### [v1.11.2](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.11.2) · 2026-09-29

生成按钮右侧新增预计 Anlas 徽标：符合当前免费条件时显示 0，需付费时显示本次预计消耗；普通多张按整批计，对照模式按全部方案与轮数合计。费用未知显示 —，任务进行中显示 …，鼠标悬停可查看说明。尺寸区域原来的大段说明框已移除，Ctrl+Enter 快捷键仍可使用。

### [v1.11.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.11.1) · 2026-09-29

修复 Danbooru 两个标签配合“最新上传”时报搜索限制：默认排序不再额外占用匿名搜索条件。普通标签列表支持英文／中文逗号分隔，并区分标签数量限制与其他语法错误；热门／收藏排序仍遵守原站匿名限制，不会偷偷更改筛选。

修复中文联想只匹配释义开头的问题。“男孩”“女孩”现在能找到“一名男孩”“一名女孩”，即 1boy／1girl。建议框显示加载、未收录或读取失败提示，支持输入法完成后联想与重新点入重试；中文先选择对应英文标签，再进行搜索。

尺寸旁新增费用提示：按实际参数计算总像素，超过 1,048,576（1024×1024 的总面积）时提示超出 Opus 免费尺寸；同时区分步数超限、付费规则等情况。尺寸合规不等于保证免费，仍需满足有效订阅、免费额度、张数和参考图等条件。

### [v1.11.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.11.0) · 2026-09-29

新增工作台重复生成保护：实际种子、正负面／角色提示词、参考图与参数和上一笔成功出图相同时，在本机拦截并提醒；换种子或改参数即可继续。普通尺寸保持 64–4096、按最近 64 倍数校准，输入框明确显示范围。

Danbooru 搜索支持本地中英文标签联想，Enter / Tab 选词，不会自动搜索或调用生图网关。

生成图库默认按日期（UTC）归类，可切换模型／手工标签、跨分页选择整个类别，批量删除前显示数量和体积。可设置最大图片数，自动清理默认关闭，空闲时按最旧优先；收藏及手动保存始终保护。内部缓存和自动 output 先进入本机回收站，7 天后清理，期间可恢复或手动永久清空。回收站期间仍占磁盘；多图共用响应在整组删除前保留。

### [v1.10.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.10.1) · 2026-09-28

- **负面独立折叠**：合并布局支持单独收起主负面和各角色负面，记住状态；折叠不清空文字或停用生成参数。
- **固定桌面生成区**：名侦探两款皮肤统一为内容区滚动、底部生成区固定，输入框伸缩不再带动按钮移动。
- **稳定自适应**：测量文字高度时不再压缩真实输入框，保留原生撤销、光标和输入法；主提示词高度规则全皮肤一致。



### [v1.10.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.10.0) · 2026-09-28

- **output 自动保存开关**：在「应用设置 → 保存位置」关闭自动输出，默认开启；仅影响新生成的图片，不删除或搬迁旧图。
- **历史与手动保存保留**：关闭后仍在软件内部缓存图片，仍占用磁盘空间；预览、重启查看、复制／下载和手动保存继续可用。生成任务执行期间不能切换。



### [v1.9.2](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.9.2) · 2026-09-27

- **自定义宽高自动校准**：输入完成（失焦或 Enter）后显示最近的 64 倍数；1000→1024、1200→1216，同距向上取整，保持 64–4096 范围。
- 输入时保留正在编辑的数字；直接点击生成或 Ctrl+Enter 使用校准后的尺寸，预设和交换宽高保持一致。



### [v1.9.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.9.1) · 2026-09-27

- **D站详情保留**：上一页、下一页、跳页、刷新和检索失败均保留当前图片、标签选择与筛选文字；点另一张图切换，点击「返回列表」主动收起。
- **手机详情内翻页**：详情底部也能翻阅图库页码，无需反复退出；复制标签继续对应正在查看的图片。



### [v1.9.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.9.0) · 2026-09-27

- **三款光翼战姬皮肤**：ExS-TiA、ExS-TiA Chevalier、ExS-TiA Magica 正式加入，支持经典／合并布局，保留原生编辑和独立加载卡。
- **明确的新版本通知**：默认启动检查，联网运行时每6小时检查；恢复联网后补查。发现新版显示提醒卡，暂时关闭本版本提醒后仍保留顶栏入口，后续新版本独立提醒。
- **失败后恢复**：更新检查失败不再缓存6小时，也不抹去已经发现的新版本。只读取公开发布信息，不自动下载或安装。
- **更新后公告**：升级重启后自动展示当前版本公告；关闭后本版本不重复弹出，下次更新重新展示，信箱可随时重开。版本与公告在打包时检查一致性。

自动检查可在「更新 / 反馈」关闭；应用关闭或离线时无法接收新通知，重新运行并联网后检查。1.6.0及以上可通过应用内更新升级；更早版本手动下载。Android仍冻结在1.1.1。


### [v1.8.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.8.1) · 2026-09-27

- **主提示词自适应**：所有皮肤的主正面／负面编辑框以中等高度起步，随内容增减自动伸缩，超长内容在框内滚动。
- **名侦探皮肤高度回调**：取消此前过大的固定高度，保留已确认的插画比例；经典布局与主角色合并布局行为一致。
- **保留原生编辑**：手动拖动、撤销、光标、输入法和权重高亮继续可用；窗口、文本或布局变化后重新适配。

Windows 版可通过应用内更新升级到本版。Android 仍冻结在 1.1.1。


### 分享版源码公开 · 2026-09-27

分享版完整应用代码现以 [MIT](./LICENSE) 开源，包含前后端、Windows 启动器与更新器、目录选择器、CLI / MCP、测试与打包脚本，以及冻结的 Android 原生源码。个人版 Grok / ComfyUI 不在公开范围；角色美术保持独立权利说明。Windows 下载版本仍为 1.8.0，本次不替换已有安装包。

[从源码运行](./docs/DEVELOPMENT.md) · [许可与素材边界](./docs/SOURCE-LICENSE.md)

### [v1.8.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.8.0) · 2026-09-26

- **两种提示词布局**：在“图像工具 / API → 工作区布局”选择“经典标签布局”或“合并滚动布局”，主界面不增加布局设置入口。
- **主提示词与角色同栏**：合并布局连续显示主正负面和角色提示词；主区、每个角色可独立折叠。折叠不会停用角色或改变生成参数。
- **保留编辑现场**：进入工具页、切换布局或折叠时保留原文本框、光标、撤销历史和卡片归属；布局偏好独立保存。

两种布局已覆盖全部 8 款 Windows 分享版皮肤，以及桌面、短窗口和手机宽度。简易双栏暂不发布。个人版新增的 Grok 创作工具不包含在分享包中。

### [v1.7.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.7.0) · 2026-09-26

- **D 站保留浏览现场**：关闭再打开保持当前页、筛选、滚动、选图和标签选择，不因缓存到期重新检索。隐藏时停止图片读取；右上角刷新会重新读取当前页。
- **直接跳页**：输入 1–1000 的页码并回车跳转，保持当前每页张数。
- **现代文件夹选择器**：带地址栏、磁盘导航与新建文件夹，可直接粘贴路径；取消不会改变设置。选择后点击“检查目录并保存”。
- **文件夹快捷按钮**：打开已保存的输出／精选目录，或在资源管理器中选中当前图片。
- **两款名侦探皮肤**：扩大主提示词编辑区，左栏整体滚动，保留插画比例和手动尺寸调整。

已验证发布过的 1.6.0 程序能用原有更新器升级到本版，并保留数据、在原端口重启。目录切换与生成／保存互斥；旧图片不会被搬动。1.5.1 及更早版本仍需先手动升级。

### [v1.6.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.6.0) · 2026-09-25

- **D 站不限时间排行**：修复热门评分／收藏排序的大范围查询超时，保留筛选条件、精确排序和分页；不会偷偷改成近一周或截断低分结果。
- **角色框自适应**：正负面输入框随内容伸缩，保留手动调整、Undo、输入法和权重高亮。
- **官方预设**：按模型提供正面 Standard／Light 和适用的负面 Heavy／Light／Human Focus／Furry Focus，保留自写词；配方和图片参数回读保持一致。预设依据 [官方质量标签](https://docs.novelai.net/en/image/qualitytags/) 与 [官方负面预设](https://docs.novelai.net/en/image/undesiredcontent/)。
- **图片恢复与网络提示**：缩略图、预览和原图支持手动重新加载；法典图鉴显示连接超时、DNS、TLS 等具体错误。未把外部服务异常一概标为生图离线，也不会自动重试可能计费的生成。
- **应用内升级**：启动后检查 GitHub 稳定版，可关闭；点击下载、SHA-256 校验后安装并重启。生成期间拒绝安装，保留数据与旧版备份，失败可回滚，意外中断可恢复。

1.5.1 及更早版本需先手动升级到本版，之后才能使用应用内安装。此次修复验证了本地错误恢复与公开素材读取；反馈中的偶发生成掉图仍需结合具体网络／上游状态诊断，不能保证外部服务不再中断。

### [v1.5.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.5.1) · 2026-09-25

- **全皮肤模型切换**：修复非经典皮肤隐藏模型入口的问题；统一使用紧凑下拉框，直接选择 V5 Full、V4.5 Full 或 V4.5 Curated。
- **模型显示一致**：装饰横幅改用通用品牌文字，切换模型后不再残留固定的 V5 标题；提示词和已保存的选择继续保留。
- **更新说明配图**：采用独立人物素材，标题统一为“更新说明”。

### [v1.5.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.5.0) · 2026-09-25

- **V4.5 Full / Curated**：新增模型支持；Precise Reference 与 Vibe Transfer 仅在 V4.5 中开放，互斥且可明确关闭。参考图草稿按模型保存，图生图也能明确退出。
- **中文标签建议**：输入中文可查询本地英文候选，支持个人词条和词典导入；选择候选才修改提示词，查询不调用付费接口。
- **V5 画面文字**：可单独填写文字，或选择提取引号内容；组装并预览最终 `Text:`，不改写编辑区原文。
- **生成图库**：按提示词、标签、seed、日期与模型搜索，支持收藏、手工标签、任意两图比较、参数回填、批量导出及收藏／标签备份。
- **参考图费用与恢复**：Vibe 编码与生图分开操作；编码结果可复用，任务状态不明确时查询原记录，不自动重复提交。
- **法典社区图包**：修复 NovelAI V5／V4.5 社区精选图包打不开、反复刷新仍失败的问题。
- **逐张任务停止**：分开提供“停止后续图片”和“立即停止接收”，保留已完成图片；停止本地接收不保证上游取消或免于计费。

### [v1.4.1](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.4.1) · 2026-09-24

- **安全退出与升级**：设置中增加退出后台入口；有生成、对照或写入任务时会阻止退出。启动器检查安装身份及运行版本，避免新旧版本混用。
- **备份先预览**：显示新增、跳过和冲突，重复导入相同资料不会增加副本；可合并、恢复或只恢复界面偏好，本地冲突内容继续保留。
- **历史分页**：可以继续加载 200 条以前的记录；CLI 支持使用游标读取更早历史。

### [v1.4.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.4.0) · 2026-09-24

- **Teresa · 特蕾莎主题**：加入独立的暖纸、紫红与细金边主题，包含立绘、收栏和窄屏布局；Sacred Lineage 与已有皮肤选择保留。
- **八主题与独立加载画面**：分享版可选八款工作台主题，九张插画加载画面仍独立选择，不改变生成参数。
- **产品页与功能展示**：补充卡片、预设、角色定位、选择性导入、A/B/C、任务恢复及本地资料整理的介绍，并展示主题和实际界面。

### [v1.3.0](https://github.com/Lucifer-St/lucifer-novelai-fx/releases/tag/v1.3.0) · 2026-09-24

- **首个公开 Windows 版本**：便携包自带 Node.js，支持用户自己的 NovelAI 官方接口或兼容网关。
- **基础创作流程**：提供正负面与多角色提示词、常用参数、本地标签、卡片、完整预设、草稿、图片参数导入、A/B/C 对照、逐张多图、历史和 Anlas 估算。
- **Agent 入口**：内置可选 CLI／MCP；普通使用不依赖 Agent，参数计划不会自动生图。
- **更新与反馈**：手动检查 GitHub 版本；反馈先在本机预览，再由用户自行提交，不自动上传。
- **初始素材**：仅预置 Claire、Noire、Rena 三张提示词卡，不预置完整预设；升级时保留用户自建及无法明确识别的内容。

以上为 Windows 历史更新记录；Android 已在独立的 1.13.0 更新中恢复维护，见页面顶部。Wildcards 本轮未改动。真实生成和兼容网关的计费以对应服务为准。

<p align="center">
  <img src="./assets/readme/v2/sugar-pointer.png" width="360" alt="Sugar">
</p>

<p align="center">
  <a href="./assets/readme/v2/section-local-tools.svg"><img src="./assets/readme/v2/section-local-tools.svg" width="100%" alt="本地资料、可选 Agent 与工具章节"></a>
</p>

## 本机数据、费用与联网边界

- 使用者自备 NovelAI 账号与 Token，或使用已自行确认兼容性、计费和隐私条款的兼容网关。分享包不附带作者凭据或私人服务。
- Windows 凭据由当前账户的 DPAPI 保护；图片、历史、卡片、预设、草稿和连接设置默认保存在便携目录的 `userdata`。主题、三栏宽度等界面选择保存在应用的浏览器本地存储中。
- 工具备份为 JSON，包含卡片、完整预设、非秘密连接设置、新手模式、已列入导出的界面选择，以及生成图库收藏、标签和标注；不包含 API key、图片、历史、账本或创作草稿。参考图草稿保存在浏览器来源对应的 IndexedDB，JSON 备份不包含这些浏览器数据。完整迁移请备份整个 `userdata`、相关浏览器数据和自选图片目录；SQLite 派生索引可重建，图片标注与参考图编码记录则保存在 `userdata` 中。去参数分享会另存副本；它不能代替作品授权判断。
- Anlas 面板区分条件估算、手动官网校准、账户回读和未知消费。Opus 的 0 Anlas 有账户、额度、尺寸、步数、单张和无 base image 等条件；V5 还有可恢复 usage limit，因此这不是“免费承诺”。当前规则以 [NovelAI FAQ](https://docs.novelai.net/en/faq/) 为准。
- 启动时应用会读取可用模型：官方连接使用随包模型定义；已配置 OpenAI-compatible 网关时，可能向该服务的模型列表做只读检查。主动连接检查和生成访问用户配置的服务；打开 D 站图库或法典图鉴会访问相应公开数据与图片；外部翻译只复制文字并打开由用户操作的网页；更新检查可在启动后及定期间隔访问 GitHub，并可在设置中关闭；下载与安装需要主动点击。

<details>
<summary><strong>CLI、MCP 与 Agent</strong></summary>

Windows 包内的 `fx.cmd` 使用自带 Node.js，提供 21 项 CLI 命令；MCP 提供 14 个工具，可读取状态、冻结计划、查询任务、管理资料库和保存结果。`plan` 离线，不会生成图片；只有用户明确要求后执行 `generate` 才可能产生费用。回执不明确时查询同一任务 ID，不自动重试。

```powershell
fx.cmd status
fx.cmd plan --prompt "a quiet lake" --seed 42 --out plan.json
fx.cmd generate --plan plan.json --wait
```

Agent 使用同一份本机设置，但配置不包含 API key。普通桌面使用不依赖 Agent，也不要求另装 Node 或 Python。

</details>

## Windows 安装与升级

支持 Windows 10/11 x64。下载 ZIP 后用同一 Release 中的 `SHA256SUMS-1.20.1.txt` 核对哈希，完整解压到普通可写目录，再双击 `启动 Lucifer FX.exe`。不要直接在 ZIP 预览中运行。首次进入后填写自己的连接，先做只读检查，再从单张、普通尺寸和较低步数开始。想使用完整的角色、对照与高级参数控制时，点击“展开完整功能”。完整步骤、文件位置与回退方法见 [Windows 安装、升级与隐私说明](./docs/WINDOWS.md)。

从 1.6.0 起，可在“更新 / 反馈”完成下载、校验、安装与重启；生成期间不会安装。启动后的版本检查可关闭，下载和安装都需要主动点击。1.5.1 及更早版本先按 [升级步骤](./docs/WINDOWS.md#升级与回退) 退出服务、备份并手动升级；始终保留原位 `userdata`。

Windows 分享版支持 V5 Full / Curated 与 V4.5 Full / Curated。V5 Full 可切换 Effort。V5 与 V4.5 支持 Precise Reference，Vibe Transfer 仅用于 V4.5。个人版的 Grok / ComfyUI 集成不随公开版提供。

Windows x64 使用 `v1.20.1`；Android 使用独立的 `android-v1.13.0` 发布与 APK 下载，历史版本保留。

## 反馈、安全与公开范围

普通问题使用 [Bug 表单](https://github.com/Lucifer-St/lucifer-novelai-fx/issues/new?template=bug_report.yml)，想法使用 [改进建议表单](https://github.com/Lucifer-St/lucifer-novelai-fx/issues/new?template=feature_request.yml)。应用只在本机生成反馈预览，不会替你提交。API key、Token、Cookie、私有 Prompt、本机路径、原始日志、图片、用户数据和上游响应正文不得粘贴到公开 Issue；安全漏洞请使用 [GitHub 私密漏洞报告](https://github.com/Lucifer-St/lucifer-novelai-fx/security/advisories/new)，详见 [安全报告说明](./SECURITY.md)。

本仓库公开分享版完整应用源码，采用 [MIT License](./LICENSE)。直接使用请下载 Windows Release；开发请按 [开发说明](./docs/DEVELOPMENT.md) 安装依赖并构建。源码公开后的提交包含应用源码；旧版本 tag 的自动 Source code 存档仍只有当时的文档与素材。角色插画、截图、内置封面和第三方资源不自动纳入 MIT，详见 [许可边界](./docs/SOURCE-LICENSE.md)。

应用及截图中可能出现第三方名称、商标、角色或美术素材，相关权利归各自权利人。程序依赖的许可证文本随 Windows 下载包提供。

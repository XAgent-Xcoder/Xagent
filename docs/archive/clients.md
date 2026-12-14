# 早期客户端与插件设计

旧 Android 已停止维护，TUI 暂停迭代。以下为历史设计，当前范围见[路线图](../roadmap.md)。

## 早期产品范围

<details>
<summary>展开原始记录</summary>

更新时间：2026-10-27。

### 用户与目标

面向在工作电脑或服务器运行 Harness / CodeX / Cursor / Antigravity / Pi / OpenCode / Claude，并希望从另一台电脑、手机或浏览器继续工作的人。
Host 保留工作目录、Agent 运行环境与会话数据，Client 提供安全入口和操作界面；会话不迁移到 Client。

Remote Plugin 同时提供常驻 Host 和本地 Remote 工作区入口。用户选择同账号 Host、后端和工作区后继续会话，无需切换 Client 模式。
Desktop 复用 Harness 原生 UI；Android 提供适合移动端的工作区、会话、聊天和工具界面。

### 产品能力

- 同账号设备发现、身份固定与端到端加密连接。
- Harness 官方会话、文字/图片 Prompt、历史、模型、权限与审批。
- 可选 CodeX App Server 和 Cursor / AGY / Pi / OpenCode / Claude ACP 后端，通过独立数据面展示其会话。
- 后端支持范围内的只读工作区文件与交互终端；明确授权的本机开发服务预览。
- Android 工作区收藏、最近会话快捷入口、跟随系统及英、简中、繁中、日、西、德、法语言与浅色/深色主题。
- 终端二维码授权通过独立 CLI 提供；dsh-TUI Host 的原生 `/remote` 集成计划在后续版本单独提供。
- 后端设置保存后热更新，工作区可用性由实际就绪状态决定。

CodeX 默认开启、Cursor 默认关闭；其他 ACP 后端以 Host 配置和实际就绪状态为准。
原生终端默认开启，loopback 端口默认未授权。以上默认值不能代替账号、identity 或 capability 校验。

### 仓库边界

本仓库实现 Plugin、Android、VS Code、Browser Launcher、共享包、最小自部署 Server 和互操作工具。
最小 Server 是单账号、文件持久化实现，可配置 WebRTC LAN/P2P/TURN 与加密 Relay，不提供 Remote Web 会话界面、独立 Relay attach/resume 或多账号。
完整多账号 Server、Remote Web、Admin 与其基础设施在独立仓库维护。

CodeX 和 ACP 只在 Client 内存中投影 Workspace / Session / Chat，不写 DSH SessionStore、Workspace 数据库或 Harness 日志。
文件树和预览只读；终端以 Host 用户权限运行，独立于 Agent 审批。AGY 图片仅写专用私有 tmp 缓存。独立 `workspace.upload.v1` 可向 Host 验证的当前会话工作区根上传文件；官方 `workspace/create` 可创建缺失的 Harness 工作区目录。两者不扩展为通用文件系统 RPC，CodeX Project 仍只注册已有目录。

### 设计原则

1. 会话优先，Host、工作区和连接状态始终可辨认。
2. 复用官方业务契约与用户熟悉的界面；每个后端保持自己的数据所有权。
3. 显示真实连接、能力与就绪状态；不可用后端不能静默降级到其他后端。
4. 审批采用单次允许或拒绝，清楚区分 Agent 审批、终端输入权和 Host 本地访问设置。
5. 文件路径、会话归属和连接身份在 Host 校验，Client 展示状态不能授予权限。
6. 错误给出可执行的恢复步骤，避免将内部异常作为主要文案。

### 视觉与可访问性

界面采用清晰的文字层级、蓝色主要操作、克制的状态颜色和浅色/深色主题，具体 token 见[设计系统](#界面与交互)。
连接和权限状态同时使用文字、图标或选中标记，不仅靠颜色。提供按钮名称、焦点反馈、系统字体缩放和键盘适配；
TalkBack、IME、大字体和原生设备效果仍需实际验证，不能将设计目标写成已达成的可访问性认证。

### 当前状态依据

功能和使用见[README](../../README.md)，安全边界见[协议](../protocol.md)，验收缺口见[TODO](legacy-tasks.md)。
实验性后端和已实现的工具入口仍需各自的跨设备与长期稳定性验收。


#### Android Bot 模式（2026-10-22）

主机工作区标题栏「＋」左侧为 Bot 入口，Bot 模式右上角三点菜单左侧为工作区切换图标，首页三点按钮复用首页操作菜单（设备、设置、关于、检查更新），新建 Bot / 群聊通过对应分区旁的「＋」进入。Bot 模式使用独立的原生
团队页和对话页：主 Bot 卡片、团队与群聊列表，以及 Bot/群聊创建和管理。对话保留官方
Harness 历史、流式内容与审批，DS Bot 问答/交互卡片用原生控件展示，通过固定 Bot 接口提交。
模式切换仅影响本机导航，按服务器、账号、主机及固定身份记住 Agent/Bot 选择，再次进入主机或重启 App 后恢复；主机未启用 ds-bot 或 Remote 缺少能力时展示错误，不显示本地或
其他主机数据。记忆、连接器等 Host 本地管理边界不变。源码实现不等于真机/跨设备验收。

</details>

## 界面与交互

<details>
<summary>展开原始记录</summary>

更新时间：2026-10-30；以下描述当前源码与交互规则，不代表真机可访问性验收。

### 1. 设计来源

Android token 以 [theme.ts](../../apps/android/src/ui/theme.ts)为准，主题切换由
[theme-context.tsx](../../apps/android/src/ui/theme-context.tsx)管理，导航以 [App.tsx](../../apps/android/App.tsx)为准。
Desktop 复用 Harness 官方 Workspace / Session / Conversation UI；Remote 只增加账号、Host/工作区选择、设置和 Header。
CodeX / ACP 在内存中投影到同一原生 UI，不增加独立会话页面或持久化展示数据库。

### 2. 主题与颜色

Android 支持跟随系统、浅色与深色主题；当前 token 是源码中的 sRGB/RGBA 值，不使用早期 OKLCH moss 方案。
2026-10-30 调整全局色彩系统，对齐高可读性与精简卡片规范：主要文字与图标统一为纯深墨色 `#0F0F0F`、页面画布 `#F8F8F8`、分组卡片 `#FFFFFF`、分组标题与次级说明 `#59606D`、右侧箭头 `#B9B9BB`、细线分隔线 `#EDEDED`，悬浮主操作按钮采用 DeepSeek 蓝调柔和微光投影 `brandGlowShadow`。

| 角色 | 浅色 | 深色 | 用途 |
| --- | --- | --- | --- |
| background | `#F8F8F8` | `#0B0D11` | 页面画布 |
| surface | `#FFFFFF` | `#161A21` | 不透明浮层与输入框 |
| card | `#FFFFFF` | `rgba(255, 255, 255, 0.05)` | 卡片背景 |
| cardOpaque | `#FFFFFF` | `#17191D` | 卡片与画布合成色，用于遮住滑动删除底层 |
| grouped | `#FFFFFF` | `rgba(255, 255, 255, 0.05)` | 设置式分组列表 |
| elevated | `#FFFFFF` | `#1D222B` | 浮动标题栏按钮 |
| surfaceStrong | `#ECEFF4` | `#232832` | 胶囊、按下态 |
| ink | `#0F0F0F` | `#F2F4F7` | 主要文字、图标 |
| muted | `#59606D` | `#A2A9B6` | 分组标题、次级说明文字 |
| subtle | `#B9B9BB` | `#7A8291` | 右侧箭头、次级占位 |
| primary / accent | `#4D6BFE` | `#6F89FF` | 主要操作与选中态 |
| inverse / onInverse | `#0F0F0F` / `#FFFFFF` | `#F2F4F7` / `#0B0D11` | 浮动主操作（如侧栏「新建对话」胶囊） |
| success | `#1E8449` | `#4CC07D` | 成功 / 在线状态 |
| warning | `#95600A` | `#E0A53A` | 需注意状态 |
| danger | `#C2362F` | `#F2736C` | 错误与危险操作 |
| border | `#EDEDED` | `#2B313C` | 边框与卡片内分隔线 |
| separator | `#EDEDED` | `#252B35` | 卡片内分隔线 |

完整 pressed/soft/disabled/separator/scrim 等值引用源码，不在各组件复制新色表。
状态同时提供文字或图标，不单靠颜色区分在线、重连、权限或选中项。

### 3. 字体与尺寸

Android 使用系统字体，代码与文本预览使用等宽字体；字体随系统缩放。

| token | 字号 / 行高 | 字重 |
| --- | --- | --- |
| hero | 32 / 38 | 700 |
| title | 24 / 30 | 700 |
| heading | 18 / 24 | 600 |
| body | 16 / 24 | 400 |
| bodyStrong | 16 / 22 | 600 |
| small | 14 / 20 | 400 |
| smallStrong | 14 / 20 | 600 |
| caption | 12 / 16 | 500 |

spacing：4、8、12、16、20、24、32、40 dp；radius：8、12、16、22（分组/卡片）、28（输入栏/底部弹层）dp 和 pill。
标题栏标题统一 17 / 700；分组标签 15 常规 muted；列表行标签 16；说明文字 13。

共享组件（[components.tsx](../../apps/android/src/ui/components.tsx)）：TopBar 不再绘制顶栏底色与分割线，
返回键与右侧操作分别放入带轻阴影的圆形 / 胶囊浮动按钮；`IconButton filled` 为蓝色主操作圆钮；
`GroupCard` / `GroupRow` 提供设置式分组列表（线性图标、标签、值、开关或箭头，分割线与文字对齐）；
`FilterChip` 为选中浮起的筛选胶囊；`Button` 统一为胶囊形，新增 `inverse` 黑色变体。
新增自定义平滑 `Toggle` 开关组件（[toggle.tsx](../../apps/android/src/ui/toggle.tsx)），全量替代原生/旧版 `Switch` 控件。
多设备与多后端在界面上显式呈现：首页显示「N 台 · M 台在线」与按平台区分的设备图标，最近访问带设备标签；
工作区页始终显示后端胶囊（DSH / CodeX / Claude 等）；列表全面采用扁平设计：首页设备卡与最近访问为半透明白色卡片搭配线性图标，工作区页为平铺文件夹列表（chevron、文件夹、名称、计数）。
页面和控件使用共享 token；操作区域保持足够触达空间，图标按钮提供可访问名称。
具体点击区域、长标题、大字体和窄屏效果应以组件及实际设备检查为准。

屏幕旋转：Android 不锁定方向，跟随系统旋转设置；同一导航/连接状态在横竖屏复用。
聊天消息与输入栏在宽窗口中使用居中的可读列（最大 760 dp）；底部弹层与工作区对话框的最大高度
按当前窗口计算（窗口高度低于 520 dp 时约占 92%），内容超出时在层内滚动；横屏或短窗口中压缩
输入栏与隐私提示，并在旋转后重新同步 IME inset，避免用旧方向的键盘坐标计算底部留白。
这些规则由 `apps/android/src/ui/responsive.ts` 与各面板共同实现，不代表已完成大字体、TalkBack
或分屏窗口的真机验收。

### 4. Android 导航

主机会话侧边栏：顶部为 24dp 主机名大标题（点击回到工作区），右侧为刷新与返回两个浮动圆钮，点击遮罩或系统返回键仅收起侧边栏。其下为「工作区 / 插件 / 自动化任务」带线性图标的 17dp 导航行，以及多后端时的筛选胶囊（选中项为白色浮起胶囊）。「工作区」分组标签使用 15dp muted 常规字重，保留搜索、视图选项与添加工作区图标。“最近访问”汇总最近使用且未归档的对话（含运行中对话），运行状态以绿色圆点显示；下方工作区保持目录顺序。工作区行 15dp 加粗、对话行 16dp 正文，最小 44–46dp 高度、圆角 16dp；对话相对工作区缩进，不绘制树状连线或行分割线。选中对话使用 surfaceStrong 灰底与加粗标题。「新建对话」为右下角浮动的 inverse 黑色胶囊（深色主题下为白色），列表底部预留空间避免遮挡。

侧栏展开/折叠状态按主机和分组保存在手机，重新打开或重启应用后恢复；恢复完成前显示加载状态，避免先展开再收起。工作区无折叠记录时默认收起，当前会话不会触发自动展开；搜索可临时展开匹配结果，不覆盖折叠记忆。该偏好独立于主机工作区页。

完成 bootstrap 后，优先处理会话链接及用户开启的上次会话恢复；否则仅在账号下恰好一台设备且已信任、在线时自动进入其工作区。其他情况进入设备列表；未配置时先进入 Server 设置/账号授权。返回设备列表不会重复触发本次启动的自动跳转。
登录页提供「扫码登录」点击入口：初始不请求 provider、不生成二维码，点击入口后才加载并在页内展示二维码，
手机扫码授权后自动注册本设备；手机、平板和大屏都保留知乎/GitHub 浏览器 OAuth 与邮箱密码登录，大屏使用
更大的二维码。二维码只编码 Server 返回的同源 `scanUrl`，不包含账号 token；修改服务地址会作废旧二维码，
离开扫码页停止轮询。

平板聊天在宽度 ≥760 dp 且（高度 ≥520 dp 或宽度 ≥1000 dp）时采用双栏：左侧常驻主机会话列表，右侧显示
会话头部、消息与输入栏；在左栏切换会话只更新右侧内容，左栏头部的返回按钮回到工作区。双栏时右侧
会话头部不再显示返回箭头，轨迹视图通过右侧操作图标关闭。窄屏与短窗口仍为手机单栏，会话列表继续
以 Modal 抽屉打开。

连接进度页在主机名下以居中的单行 `DSH 版本号 | Plugin 版本号` 展示设备目录报告的版本，缺失时明确显示版本不可用。
工作区页标题只显示带下划线、整段可点击的主机名，点击进入主机信息；右上角只保留新建工作区入口。
网络路径与详细诊断在已连接主机的信息页直接展开，并复用于对话信息面板。
首页及单操作标题栏两侧保留对称空间，标题按屏幕居中；返回、更多和新建图标不加外层按钮背景、边框或阴影。
主机信息页在主机名后提供编辑图标用于重命名，右侧展示系统类型，同一行不重复展示网络类型；设备信息分别列出 DSH 和 Remote 插件版本。
主机列表以纯文字显示在线/离线状态，不使用圆点或胶囊底色；重命名入口仅保留在主机信息页。
信息行的标签按文字宽度占位、最多占行宽的 40%，右侧内容使用剩余空间，避免短标签造成不必要的换行。

主路径：设备列表 → 信任/连接 → 工作区内的会话列表 → Chat。
设备详情、连接详情、设置和关于页面属于辅助路径，不使用早期匿名 Pair device 配对流程。
收藏/最近工作区快捷入口先连接所属 Host，再打开该工作区最近会话；没有会话时定位工作区。
工作区作为连接后的首页，返回设备列表；Chat 返回对应工作区/会话路径。
返回设备列表保留当前连接。Android 不提供独立「对话」菜单或跨工作区平铺的会话列表页；会话统一从所属设备的工作区进入。

语言支持跟随系统、英文、简体中文、日语、繁体中文、西语、德语、法语；默认显示跟随系统、简体中文、English，点击「More ...」展开全部语言，已选择新增语言时保持展开。主题支持跟随系统、浅色、深色。
设置页按语言、外观、工作区设置、默认权限、连接与设备信息排列，语言始终为首组。全面使用 GroupCard 分组卡片与 GroupRow 行，偏好开关统一使用 Toggle 组件，外观支持浅色/深色/跟随系统的实时预览瓦片，底部提供红色的退出登录与重置本地数据高危操作行。设备名称放在底部身份信息中。说明紧邻对应选项，删除重复解释，保留生效时机、Host 支持条件及权限边界。

设置页提供默认关闭的全局「会话精简模式」开关，复用现有偏好列表与 Toggle；保存后下次打开会话生效。支持的 Host 缩减历史工具详情，正文与工具状态保留；关闭后重新打开加载完整历史，旧 Host 保持原有行为。
重连保留支持恢复的工作区/会话选择，换 Host 时丢弃其他 Host 的内存领域状态。

### 5. 会话与输入

会话标题保持单行，点击打开对话信息面板：完整标题、所属工作区、主机、工作区类型、完整目录与对话数，以及当前连接方式、加密与网络详情。点击工作区回到当前主机工作区页并定位该工作区；未分组时回到主机工作区列表。断线时不展示旧网络数据为当前连接。当前标题栏提供轨迹切换、新会话，离线时增加重连动作；标题栏不直接列出 Files/Terminal。
正文使用会话列表或轨迹视图，历史分页与实时帧保持顺序；模型和思考程度仅显示后端报告的选项。

输入栏 `+` 提供附件与工具访问入口；「快捷提示词」在 `+` 旁单独展示，打开后可选择发送、管理和编辑。
Files / Terminal 从「工具访问」选择；轨迹同时有标题栏入口。`/` 命令和 `@` 上下文菜单沿用 Host 支持的语义。
文字/图片发送根据当前后端与 capability 限制；Cursor 仅文字，AGY 图片必须遵守其大小、数量和缓存提示。
未知模型显示沿用 Host 设置；AGY 选择模型/effort 待 Host 确认，历史回复不因后续切换而改标。

会话离线显示文字状态和恢复动作，禁止向无输入权终端或无效会话继续提交操作。
断线期间输入框仍可编辑：草稿按会话加密保存在本机，切后台与重连都不会清空；发送与需要连接的动作仍保持禁用，恢复连接后只由用户手动发送。
Agent 单次审批、会话权限策略选择、终端输入权是不同交互，不能混为一个开关。

### 6. Files 与 Terminal

当前工具按 Harness / CodeX / ACP 的会话 scope 和 capability 接入；CodeX 工具不再属于禁止项。
不支持某 endpoint 的 Host/后端显示明确错误，不将工具操作转到另一后端。

Files：目录优先、显示当前路径，刷新与层级返回位于面板 Header；文本等宽、可选择、分页只读。
图片适应容器，PDF/Office 使用本地 PDF.js 预览；取消、超限、转换超时和文件版本变化均应有可恢复状态。
PDF 不开放脚本、外链、导出或明文缓存；文本选择和 TalkBack 体验仍待验收。

Terminal：使用本地打包的 xterm WebView，打开面板只列出现有终端；标题栏「＋」才创建新终端。
区分连接、已退出、缺少输入权和 Host 已关闭功能；输入/调整尺寸受连接输入权约束，关闭有确认。
断线不重放输入。终端保持独立深色画布、可访问名称、screen-reader 模式与键盘/特殊按键入口。

工具面板使用共享安全区、键盘 inset 和模态层；IME、硬件键盘、长输出、TalkBack、大字体和真实文件预览另行真机验证。

### 7. Desktop Remote 入口与设置

侧栏底部插件入口保持纵向排列，Remote 位于 DS Bot 等已有插件入口下方、「更多」上方。展开侧栏时 Remote 使用 36px 高的整行图标与文字按钮，长 Host 名称省略；折叠侧栏时使用 36px 图标按钮。悬停显示 Remote 或当前 Host 名称与退出提示，已连接时点击返回本地工作区，两种宽度均保留键盘焦点。DS Bot 团队模式保留账户头像与「连接插件」的原有同一行布局，Remote 独立占据其下方一行，不把 Bot 的内部操作拆成多行。

Remote 模态框展示账号授权、Host、后端分组、实际就绪状态和已有工作区；添加目录入口按领域 authority 限制。
Header 显示远端 Host、传输路径、加密说明、退出和「预览服务」。本机 preview URL 不作为 Android / Remote Web 地址。

详细 Remote 设置中，终端开关切换即保存；端口输入右侧「保存访问设置」只提交 loopback 白名单。
Agent 后端统一列表展示 CodeX / Cursor / AGY，命令可发现不等于已登录或就绪；检测失败关闭后端，检测恢复后由用户开启。
配置保存热更新对应后端，不需要重启整个 DSH。访问设置仅 Host 本地可编辑。

### 8. 状态、文案与验证

状态变化显示文字和具体恢复动作；错误不以 undefined 或内部异常作为主要文案。
图标按钮提供名称、selected/disabled/expanded 状态与必要的辅助提示；无障碍结果以实际检查为准。
动画遵循现有 Modal/组件实现，不宣称全局已有固定 150–220ms 动效或完整 reduced-motion 验收。

界面文案、布局和样式不单独增加自动化测试。类型检查、必要人工烟测和真实设备验证承担展示质量检查；
终端输入权、事件顺序、权限与恢复等核心边界由契约测试保护。未完成验收见[TODO](legacy-tasks.md)。

移动端不再持久化对话正文预览，也不提供清理历史缓存入口。草稿、收藏、阅读位置与最近访问仍加密保存，旧版正文预览在恢复本机状态时移除。


#### Android Bot 模式（2026-10-22）

主机工作区标题栏「＋」左侧为 Bot 入口，Bot 模式右上角三点菜单左侧为工作区切换图标，首页三点按钮复用首页操作菜单（设备、设置、关于、检查更新），新建 Bot / 群聊通过对应分区旁的「＋」进入。标题居中，主机标题点击打开设备信息，不承担模式切换。Bot 模式使用独立的原生
团队页和对话页：主 Bot 使用紧凑横排、48dp 原版角色头像和小星标，略大于团队成员，不展示常驻就绪状态，团队使用紧凑无边框列表且不重复主 Bot；群聊使用成员头像组合，支持 Bot/群聊创建和管理。原版 v0.2.0 角色路径、配色与默认外观算法在 Android 本地渲染，第三方许可与 NOTICE 随素材保留。对话保留官方
Harness 历史、流式内容与审批，DS Bot 问答/交互卡片用原生控件展示，通过固定 Bot 接口提交。
模式切换仅影响本机导航，按服务器、账号、主机及固定身份记住 Agent/Bot 选择，再次进入主机或重启 App 后恢复；主机未启用 ds-bot 或 Remote 缺少能力时展示错误，不显示本地或
其他主机数据。记忆、连接器等 Host 本地管理边界不变。源码实现不等于真机/跨设备验收。

Bot 控件统一复用 App Button/IconButton、ModalSurface 与 theme token：主提交用 primary，拒绝用 secondary、取消与历史加载用 quiet；危险操作使用分隔后的红色图标行。BotChoice 统一模型、成员、问答和卡片的单/多选样式与 checked/disabled 语义；弹层统一标题、关闭入口和内容间距。样式随浅色/深色主题切换。


#### DS Bot 0.2.1 cards (2026-10-24)

Android 私聊输入框提示 `/btw`；旁问以独立卡片显示问题、答案、时间与运行状态，取消仅作用于旁问。
群聊达到接力上限时显示原因及「继续群聊」。图表使用原生 SVG 并提供数据表；计算卡片在本地解释
受限公式，数值输入有步进和范围提示，滑块支持无障碍增减。HTML 显示摘要与主机打开提示。
保留现有主题、原生卡片与操作按钮；不把旁问写入 Harness 历史。真机交互与 TalkBack 待验收。

</details>

## 插件定位

<details>
<summary>展开原始记录</summary>

更新时间：2026-10-27；目标项目：`packages/plugin`。

### 定位

一个 Plugin 同时提供 Host runtime 与本地 Remote 工作区入口，无用户可见的 Client 模式。
Harness 通过官方 Typert Remote carrier 接入；CodeX 与 ACP 后端 保留各自独立的数据面，Desktop 以内存载体复用原生 Workspace / Session / Conversation UI。

### 用户路径

1. 在 Desktop 插件管理或指定 dsh profile 安装 Plugin；GitHub 根包和 npm 子包均保留发布入口。
2. Host 通过账号密码、GitHub/知乎授权或主机匹配码加入账号；终端二维码登录由独立 CLI 提供。dsh-TUI 的 `/remote login|status|logout` 集成计划在后续版本单独提供，本版本不包含。
3. Client 使用同账号的独立设备身份登录，选择在线 Host；列表过滤本机，并展示系统、Harness / Plugin 版本及连接状态。
4. 选择已就绪的 Harness / CodeX / ACP 工作区，或通过对应领域受限的目录入口添加。
5. 打开或新建会话，发送 Prompt、查看历史和流式回复、执行受支持的模型/权限操作与单次审批。
6. 使用当前领域支持的 Files / Terminal；开发服务预览仅在已授权端口及受支持的 Desktop 本机入口开放。
7. 退出 Remote 回到本地 Harness；断线使旧 stream 和审批句柄失效，恢复后读取新的历史 baseline。

最小自部署 Server 只支持其账号密码和设备凭据子集，不承诺托管站点的第三方授权功能。

### 产品组成

| 组成 | 行为 |
| --- | --- |
| Host | 只出站连接；按认证连接隔离桥、stream、transfer 和待审批句柄 |
| Remote 入口 | 账号授权、Host/版本、工作区类型与就绪状态、目录浏览 |
| Remote Header | 当前 Host、链路、加密说明、退出和预览服务 |
| 本地设置 | Host 访问、终端、loopback 白名单、Agent 后端命令和开关 |
| CodeX | 默认开启；App Server 数据源；Project/Thread 与内存展示投影 |
| ACP | Cursor 默认关闭；各后端独立配置、capability 和会话归属 |

`workspaceTypes.available` 表示实际就绪；capability 表示支持的协议。两者都满足才允许进入对应工作区。
后端保存热更新相关进程、流和 capability，不重启整个 DSH；不受影响的后端及 Harness 加密连接保留。

### 访问边界

- 原生文件树与预览只读，使用官方工具或 provider 授权范围；不增加通用文件写入 RPC。
- 官方 `workspace/create` 可创建缺失的 Harness 工作区目录；独立 `workspace.upload.v1` 仅向 Host 验证的当前会话工作区根上传文件，不接受任意 Client 路径。
- CodeX Project 注册限 Host 上已存在的真实绝对目录，不创建目录、不推测共同父目录。
- CodeX 工具 scope 来自 Host 确认的 Thread cwd；ACP 工具 scope 来自会话创建或 Host catalog。
- 终端默认开启，以 Host 用户权限运行；终端归属与输入权独立于 Agent 审批，断线不重放输入。
- Loopback 只访问本地白名单端口，不支持任意目标、CONNECT 或通用 TCP 转发。
- Remote 禁止修改 `ds-harness-remote` / `dsh-remote` 自身访问设置。
- AGY 图片仅允许 PNG/JPEG/WebP/GIF，每张 8 MiB、每次 4 张，写私有 tmp 缓存，保留 24 小时且总量有界。

### 非目标

- 远程桌面、SSH、任意 filesystem / Harness tool / Cordis service RPC。
- 旧实验性 Harness `sessions.* / session.send / permissions.respond / sync.from` Remote 业务协议。
- 写入 DSH 持久化存储的 CodeX / ACP 会话投影。
- 本仓库内完整多账号 Server、Remote Web 会话 UI、Admin 或其数据库与部署基础设施。

### 安全与验收

同账号设备首次连接自动信任，无需额外确认；已知设备换钥默认拒绝。信任源、Web「仅受控」与终端开关的边界见[设备身份与信任](../architecture/end-to-end-encryption.md#2-设备身份与信任)。
未知连接、错误 target、篡改和重放均拒绝。
业务仅进入认证后的 Noise channel；token、私钥、匹配码、Prompt、源码与工具输出不写日志。
权限只允许单次允许/拒绝，连接结束后旧审批不能继续使用。

已有核心链路验收不覆盖所有新能力。CodeX Project 新建、AGY、原生工具、Windows、复杂预览和长期恢复的剩余验收见[TODO](legacy-tasks.md)。

</details>

## 插件功能

<details>
<summary>展开原始记录</summary>

更新时间：2026-10-27；目标项目：`packages/plugin`。

### 1. 数据面

| 领域 | Remote 接口 | Host authority |
| --- | --- | --- |
| Harness Typert | `harness.remote.*` | 官方 Gateway endpoint 与事件关联 |
| CodeX | `codex.app.*` | stdio App Server、Project / Thread 根目录 |
| Cursor / AGY / Pi / OpenCode / Claude | `agent.acp.*` | backend adapter、Host 会话/catalog |
| File Viewer | `fileviewer.call` | provider 已授权的 root / locator |
| 开发预览 | `loopback.call` | Host 本地端口白名单 |

业务都复用认证后的 Noise channel，但独立 capability、allowlist、RPC/event 和状态。
不得将 ACP 方法塞入 Harness 或 CodeX API，也不得引入平行的 Harness session/agent/workspace/permission 协议。
兼容版本和 carrier 选择见[兼容说明](distribution.md#历史兼容矩阵)；schema 与具体限额见[协议](../protocol.md)。

### 2. 生命周期与模块

| 模块 | 职责 |
| --- | --- |
| `index.ts` / `config.ts` | Cordis 装配、配置解析、settings 兼容和热更新 |
| `service.ts` / `server-connection.ts` | Host、Control/Relay、每连接业务桥 |
| `identity-store.ts` / `server-credentials.ts` | 按 Server origin/角色隔离身份、信任和凭据 |
| `harness-remote-bridge.ts` | 官方 Harness 固定 allowlist、原生流与有界 transfer |
| `typert-gateway-switch.ts` | Local / Remote carrier 切换 |
| `client-runtime.ts` / `client.ts` | 加密 capability、工作区类型、选择与内存 carrier |
| `workspace-bridge.ts` / `codex-workspace-bridge.ts` | 有界只读文件和按会话隔离的 CodeX 工具 scope |
| `terminal-policy.ts` | Host 开关、设备归属、连接输入权 |
| `remote-terminal-controller.ts` / `remote-terminal-provider.ts` | CodeX / ACP 终端 owner、shell 探测、PTY、有界屏幕与订阅、retain/idle 和并发清理 |
| `loopback-host.ts` / `loopback-preview.ts` | Host 白名单请求与 Client 本机独立预览 origin |
| `codex/` | App Server、authority、allowlist、虚拟 carrier、审批 |
| `acp/` | 后端注册表、gateway、独立工具、transfer、虚拟 carrier |
| `control-runtime.ts` / `control-route.ts` / `control-stream.ts` | 本机设置、账号授权与 Host status SSE |

顶层 Plugin 激活不等待可选 Agent 后端。Host 捕获未经过 Remote switch 的本地 dispatcher，避免请求递归。
每条认证连接独立创建 bridge 和 pending/stream/transfer 状态，连接替换只清理其自己的旧状态。
ACP 后台初始化；关闭中清理启动进程，迟到的结果不得重新注册。

settings 通过 `typeof settings.register === 'function'` 分流旧注册表与新 Volatile entry 路径。
终端开关、loopback 保存和 Agent 后端配置热生效；只重载发生变化的后端，其待审批句柄和流失效，其他后端保留。

### 3. Harness bridge 与 Client carrier

Harness 仅使用官方 Typert invoke、stream、`$events` / `$events/result`；Host 与随包 Client 已移除 rc.2 ApiProxy。独立 VS Code 的历史兼容不属于此 Plugin carrier。
Plugin 仅负责认证、方法过滤、RPC 关联、流生命周期和传输，不读取 Harness 内部 SessionStore 或重建业务模型。

- Unary、respond、stream open/close 进入对应固定 allowlist。
- 图片 Prompt 和大 History / attachment 走已协商的有界 transfer，保持原生业务 envelope。
- 官方命令仅使用 Host 注册的目录与 handler；不允许反射任意 service。
- 官方 settings 写入限实时注册的命名空间，排除插件自身访问设置；credential 只写入有界引用，不返回秘密值。
- 禁止 native open/picker、动态 Cordis runtime/source、通用 attachment upload/download 和未知 endpoint。官方 `workspace/create` 可创建缺失的 Harness 工作区目录；独立 `workspace.upload.v1` 只向 Host 验证的当前会话根上传文件，不接受 Client cwd/path，详见[协议](../protocol.md)。

Client 先调用 `harness.transport.describe`。缺少能力发现或仅提供 ApiProxy 的 Host 被拒绝；按 capability、
版本 profile 和现有事件/history 归一化选择 carrier。不支持的组合在 mutation 或 UI target 切换前拒绝，不进行任意 wire format 翻译。
退出 Remote 才回到本地；断线结束旧流但保留所选 Host 的 authority，离线请求失败，不回落 Local。Harness 自动恢复时重新认证并通知官方 Connection 重开订阅；CodeX/ACP 虚拟工作区仍需手动重开，不重放 mutation。

### 4. 原生文件与终端

Harness 复用官方 `workspaceFiles` / `officeToPdf` 固定 allowlist，并保留 dsh-file-viewer 的 stat/readRange/list 桥。
CodeX `codex:<threadId>` 由 Host 解析成独立 Thread cwd scope，不当作 Harness agent ID。
共享工作区桥对路径、realpath、符号链接、读取大小与终端操作执行有界校验。

CodeX 工具使用原生 `workspaceFiles/*` / `terminal/*` 语义；不是放开 App Server 的 `command/*` 或 `process/*`。
ACP 工具使用独立 `dsh/toolCall` 与有 tool 参数的 stream，限编译期固定 endpoints；scope 必须与 backend/session 匹配。
客户端不能提交任意 cwd 来扩展工具 authority。

终端默认开启，Host 本地可立即关闭。固定设备归属与当前连接输入权；follow/retain、输出序号和关闭遵循原生语义。
断线保留可恢复的终端状态但不重放输入；领域关闭结束其进程。Host subprocess 服务可用时使用 PTY，否则回退 pipe；
共享桥由 Host xterm headless 保存有界屏幕并序列化重连快照，再跟随有序输出，不回放整段原始日志。

Android 图片最大 8 MiB、PDF 最大 16 MiB、Office 源文件最大 50 MiB；本地打包 PDF.js/xterm 渲染器，生成源文件不提交。
PDF 预览不执行脚本或打开外链，普通预览不创建明文文件缓存。Android 另有显式“保存到手机”操作，使用有界临时缓存并在完成或取消后清理，详见 [Android 说明](../../apps/android/README.md)。真机与跨设备效果另行验收。

### 5. Loopback 预览

`loopback.http-ws.v1` / `loopback.call` 只访问 `127.0.0.1` 的 Host 白名单端口；默认未授权。
Host 只出站连接，禁止 CONNECT、任意主机和通用 TCP 转发。
Desktop Client 随机本机监听端口承载独立 preview origin；Header 提供「预览服务」。
本机预览 URL 不能当作 Remote Web、Android 或 VS Code 的可用地址，复杂 HMR、Cookie/CSP 与网络条件仍需回归。

### 6. CodeX 与 ACP

CodeX 默认开启，通过 stdio App Server 访问固定方法。
Workspace authority 优先 `project/list`，缺少有效根目录才回退到 `thread/list` 已返回的绝对 cwd。
`project/create` 仅注册 Host 真实目录，realpath + 目录验证后由 App Server 返回 Project 扩展 authority。
新 Thread 子目录需词法路径与 realpath 双重校验；已有 Thread 操作也重新校验归属。
详见[CodeX 投影](../integrations/codex-remote.md#会话投影细节)。

ACP 当前实现 Cursor、Antigravity、Pi、OpenCode 和 Claude adapter，不按命令名称选择后端，不对明确选中的不可用后端降级。
启用 capability 与实际 `workspaceTypes.available` 分离；Cursor/AGY 工作区 ID 分别生成，AGY 使用 `antigravity:cwd:`。
浏览器内存 carrier 只从 Host ACP 读取工作区、历史和图片，不依赖 Node、AGY 数据库或本机 transcript。
Host 的 AGY catalog/transcript 则执行项目归属、realpath、符号链接与迟到结果隔离。

AGY 图片仅 PNG/JPEG/WebP/GIF，每张 8 MiB、每次 4 张；专用 tmp 私有缓存总量 512 MiB、保留 24 小时，后续上传触发清理。
AGY 1.3.0 stream-json 接收 text，图片通过固定 add-dir 和 view_file 使用；历史只读当前会话引用且仍有效的缓存图片。
Cursor 保持文字 Prompt。AGY 模型目录来自安装 CLI，模型/effort 切换待 Host 确认，不推测默认或历史模型。
具体 capability 与选择时序见协议。

### 7. 身份、恢复与审批

Server membership、Host 本地信任、pinned identity、Noise transcript 与计数器校验全部通过后才开放业务桥。
凭据刷新使用跨进程目录锁，锁内重新读取凭据；握手拒绝最多刷新恢复一次。
`4003` 作为 `CONNECTION_REPLACED` 停止自动抢占；并行 Host 分别使用独立 DSH_HOME。

Harness 保持官方审批关联；CodeX / ACP 保持独立、按连接隔离的审批句柄。Remote 决策只允许单次允许或拒绝。
断线、后端关闭、撤销或替换使相关 stream、transfer、待审批状态失效，不自动重放 Prompt 或终端输入。
Android 对支持的后端重开 stream 并读取 history baseline；通用 pending call 恢复和长期稳定性仍按 TODO 跟踪。

Host status 通过本机 SSE 首帧完整快照、变化推送和空闲保活更新；旧 Host 不支持 SSE 时保留 unary status 降级。
连接建立进度与二维码登录属于独立交互流程，不等于常态 status 轮询。

### 8. 验证要求

测试预算用于 schema/版本、身份加密、授权、RPC、allowlist、权限隔离、事件顺序、恢复和 transport 状态机。
共享契约不在各 Client 重复测试；跨端 conformance 必须在真实目标 runtime 运行。
展示、布局、文案和静态说明以类型检查及必要人工烟测验证。
既有主链路结果与最新工具、AGY 模型选择、Windows、APK / 真机、复杂预览验收分开记录，见[TODO](legacy-tasks.md)。

</details>

## 旧 Android 渲染

<details>
<summary>展开原始记录</summary>

The remote client projects a **successfully settled** DSH `ui_render`, `ui_patch`, `ui_render_widget`, and `ui_compose` into an isolated, versioned UI Artifact (Host + Session + uiId). Tool summaries are never used as UI definitions. Failed/incomplete/stale patches do not mutate the last successful UI. Only the latest complete version appears next to the reply; the original ToolActivity text is unchanged. Composed answers (`kind: "composition"`) order Markdown, Catalog, and Widget blocks; `ui_patch` targets inside a composition address individual catalog blocks via `<compositionId>#<blockId>` with independent block versioning.

### Enable the offline renderer

The client does not ship or require this unrelated DSH plugin by default. First build the portable renderer in `deepseek-harness-intelligent-ui` (Issue #22):
```sh
npm install
npm run build:renderer
```
From the Remote repository root:
```sh
export DSH_INTELLIGENT_UI_RENDERER_BUNDLE=/absolute/path/to/deepseek-harness-intelligent-ui/renderer/renderer.js
pnpm --filter @dsh-remote/android run build:renderers
pnpm --filter @dsh-remote/android run check
pnpm --filter @dsh-remote/android run android
```
For a future npm release that includes `renderer/renderer.js`, alternatively install `deepseek-harness-intelligent-ui` into the **Android build workspace**; the `build-intelligent-ui.mjs` script discovers the package export automatically. It builds the JS into a TypeScript string module at build time; no network or remote eval/bootstrap is required when the app runs. Rebuild the Android app after changing the renderer. Without the optional bundle the card explicitly falls back, and generated Widget code never executes.

### Session security

The WebView top page is locally authored and CSP locked; never interpolate Host HTML into the top page. Arbitrary Widget JavaScript remains inside the upstream renderer's opaque-origin sandbox. Android validates a per-card nonce, scopes the action to the currently connected Host and Session, enforces a message length/rate limit, and **requires native confirmation** for every model-directed action, including buttons and forms. An unconfirmed send is reported as such; no automatic retry occurs. The only exposed action is the existing store `sendMessage` / Session Prompt path. A native navigation denylist prevents generated UI links from opening uncontrolled in the WebView.

Host tool event metadata (especially `meta.ok` and `meta.ui` for patches) must survive `session.history` and mux unmodified. The verification record for PR #126 covers a real Host connection, Android WebView rendering, and local chart interactions; screenshots are no longer stored in this repository. This does not establish the native-confirmation → Session Prompt → successive Patch flow, reconnect behavior, or rejection of malicious WebView messages; those device-level checks remain pending.

A successful patch updates the original UI card in place (same uiId/React/WebView instance while mounted); the later Turn shows a version pointer rather than remounting the controls. Android virtualization can still unmount an off-screen card, so purely local input preferences are not a durable cross-device contract.

### 固定 Renderer 来源与升级流程

为避免 CI/Release 依赖可变开发分支，构建时检出经审核的上游提交，并在打包前分别校验 Git commit 和 Renderer blob SHA：

- 上游仓库：`dreamfarer-space/deepseek-harness-intelligent-ui`
- 审核提交：`f3735efffd823f8c34817f4e8554743ac3276225`（已合并的 Intelligent UI PR #82 合并提交，支持多语言本地化、HTML 转义清洗、新版 Table 数据网格与详细错误回显）
- `renderer/renderer.js` Git blob：`ebac4a4c2199383458d4e1fa2121be0e6043c5c0`

更换 Renderer 时需一起更新两个工作流中的固定提交和校验值，在发布前完成新的构建回归；此提交已进入上游主分支。未经审核不可改回浮动 branch/tag。

本地开发仍允许不安装 Renderer，并向用户显示安全降级卡片；**GitHub CI / Release 的 Android APK 是启用 Renderer 的严格构建变体**。Node VM 中验证 Renderer 入口、Hermes 打包成功，不等于真机 WebView 或 Host → Android 双向交互验证。

### Android action boundary

Android overrides Host policy with `allowNetwork: false`, empty CDN and link-origin lists. The parent CSP disallows external script, style, image and font downloads; widgets that need CDN libraries are unsupported in this offline variant. All navigations pass through the native allowlist before Android can open an external browser.

Native bridge messages are length-limited before parsing and require the page nonce. Positive increasing message IDs are consumed once, including requests rejected while busy or throttled. Native confirmation is one-shot; disconnect, leaving the Host/Session, page reload/error and unmount revoke pending confirmation. A late callback or delivery completion cannot send or reply into a replacement page. No automatic retry is performed after unconfirmed delivery.

### Integration after the Android module split

`chat-screen.tsx` projects successful tool metadata and assigns each card to a unique
`ChatSection.key`. `screens/chat/messages.tsx` owns the card, update pointer, and
unavailable-result hint outside the foldable activity list. Patches retain the
original card key while its section remains mounted.

The action bridge continues to call the public store `sendMessage` action, now
implemented by `state/prompt-actions.ts`. It does not duplicate or replace the
connection, session, prompt, or event actions and their stale-operation guards.

</details>

## TUI 接口

<details>
<summary>展开原始记录</summary>

Status: WSL Host smoke test complete. Android acceptance remains open for [issue #290](https://github.com/liguobao/ds-harness-remote/issues/290).

### Problem

The dsh-TUI profile can load the Remote Host entry without the Host Remote API suite.
Relay and Noise then connect, but Harness RPC calls cannot complete.
The Android client retries the connection.

Issue #290 reports a working manual profile patch.
The patch adds the Host Remote API packages to the dsh-TUI composition.
The maintainer plans to restore dsh-TUI support in a separate package after version 0.6.3.

### Release boundary

Keep the current browser and Desktop Host entry unchanged.
Add a separate dsh-TUI entry in a later release.
Do not activate two Host entries with the same device identity in one profile.
Do not claim that dsh-TUI works until a real profile passes the checks below.

### Implementation steps

1. Define the dsh-TUI package and its profile patch.
2. List the official Host API packages that the patch must load.
3. Check that the profile provides `connection`, `typertGateway`, and the Host Remote event source.
4. Report a missing service before the Host advertises usable Remote access.
5. Use the existing `ds-harness-remote` CLI for terminal login and status.
6. Keep the existing Remote authentication and peer ownership checks.

The package list needs a check against the selected Harness version.
The current list in issue #290 comes from a 0.2.1 profile.
The 0.2.2 package graph may require a different list or load order.

### Acceptance checks

- A clean dsh-TUI profile loads the package without manual patch edits.
- Host status reports the Remote API as available only when the API suite is active.
- Android opens a Harness workspace, session, and event stream over an encrypted connection.
- Prompt, approval, disconnect, and reconnect work with one Host process.
- A missing Host API package produces a clear startup error.
- The browser and Desktop Host still load one Remote entry.
- The test report records Harness, Plugin, dsh-TUI, Android, Node.js, and transport versions.

### WSL Host validation (2026-11-09)

The test used an isolated `DSH_HOME` and a local self-hosted Server.
The Host ran Harness `0.2.2-rc.1`, dsh-TUI `0.19.0`, and Node.js `24.15.0`.
The TUI package version was `0.1.0-alpha.0` from a local tarball.
The Server version was `0.5.21` from this repository.
The Server had no STUN or TURN configuration.

- The clean profile loaded the official Host API entries from the TUI package patch.
- The first patch left `session-controller` waiting for `fileUploads`.
- The corrected patch loaded `connection` and `file-upload` before the Remote entry.
- The corrected profile started without pending Host API entries.
- The Host connected to the local Server after account authorization.
- A separate Client identity listed one online Host.
- The Host control connection recovered after the Server stopped and restarted.
- A disabled `dsh-api-remotes` entry produced a clear startup error.
- The disabled entry kept the Host offline.

The test used `HostServerApi.authorizeWithAccount` for the local Server.
The `ds-harness-remote` CLI selects the public default Server.
This test did not use that CLI for local account authorization or status.
The TUI profile also warned about two missing optional TUI tool entries.
Those entries were `tool-ralph` and `tool-subagent-list-agents`.

Android workspace, session, event, prompt, approval, and reconnect checks remain open.
The separate TUI package also needs a release path.

</details>

## 早期模块实验

<details>
<summary>展开原始记录</summary>

来源: https://github.com/simplexai-labs/linger （本地副本 `xagent-analysis/linger`）。
本文档记录从 Linger 借鉴的能力、验证结论（源码证据）与实施状态。
对标文档: `packages/plugin/src/managed-agents/EXTRACTION.md`（Orca 借鉴）。

### 已落地（本仓库）

#### 1. 重连退避 + jitter + 快速重拨窗口 ✅
- 参考: `linger/apps/computer/local-daemon/internal/daemon/connection.go:599-612`
  （`defaultRetryDelay`: ceiling = 1s·2^attempt cap 5；jitter = ceiling/2 + rand(ceiling/2+1)），
  `:597 gatewayRestartRedialWindow = 2 * time.Minute`。
- 实现: `packages/plugin/src/server-connection.ts`
  - 新增字段 `connectAttempt`（hello 成功时清零）、`lastConnectedAt`。
  - `waitBeforeRetry()`: 指数退避 `min(1s·2^attempt, maxDelayMs)` + 半 ceiling jitter；
    2 分钟内刚连上过且 attempt ≤ 1 时走快速重拨。**所有分支（含快速重拨）最终都被
    `maxDelayMs` 封顶**，保留原有「delay ∈ [0, maxDelayMs]」配置契约（测试以
    `maxDelayMs=1/100` 的紧预算断言重连时机）。
  - hello.ack 处（`this.online = true`）重置 `connectAttempt`、记录 `lastConnectedAt`。
- 注: 控制面心跳（25s/75s）xagent 原本就有（`protocol/src/index.ts:70`、
  `server-connection.ts:437`），未重复搬。

#### 2. retained-event 重放 ⚠️ 已回退（与 xagent 传输层安全契约冲突）
- 参考: `connection.go:616-640`（`replayRetainedEvents` + `activateStreamAndReplay`）。
- 结论: **不在 gateway 层移植**。尝试把 Linger 的「断开自动续传 / 慢消费背压保留」搬进
  `remote-typert-gateway.ts` 后，破坏了两条经评审的传输层不变量，对应测试失败：
  - `native-stream-recovery`「carrier 仍连接时慢消费必须失败」：原设计对慢消费者
    清空缓冲并抛 `TRANSPORT_CLOSED`（"reconnect to recover"），是防内存耗尽的资源保护边界；
    改成「丢最老一半留最新」会掩盖停滞客户端。
  - `client-reconnect`「在恢复的 carrier 上重开读流并加载 Host 历史」：原设计是
    gateway 在 transport 断开时**失败旧流**（`TRANSPORT_CLOSED`），由**客户端层**在恢复的
    carrier 上重开新流并经 `session/history` 回填——即源码注释「Do not reopen streams or
    replay RPCs here」。gateway 内自动续传越过了这层职责分离。
- 关键发现: Linger 想补的「重连重放保留事件」能力，xagent **已在正确的层（客户端重连 +
  `session-history-cache.ts` 的 `RemoteSessionHistoryCache` snapshot/cursor/按 seq 续帧 +
  `iterateWithCachedSnapshot` 的 `backfillRange`）实现**。故无需在 gateway 重复造轮子。
- 处置: `remote-typert-gateway.ts` 已 `git checkout db746a5` 完整回退到上游，保留安全契约。

### 已落地（本仓库，新增 5 个自包含模块）

#### 3. Proactive「每晚学习」→ `src/proactive.ts` ✅
- 参考: `linger/apps/node-services/src/agent/agent-features/proactive/*`
  （决策是 prompt 工程，`judge.ts` 仅构造 prompt，真正判断在 LLM），
  `src/memory/proactive-dreaming.ts`（每晚把 clue consolidate 成 rule，`clueDays = 14`）。
- 实现: `Proactive` 类 — `buildJudgePrompt(context, rules)` 构造评估 prompt（LLM 判 `notify`/`reason`/`urgency`）；
  `parseJudgeVerdict` 容错解析 LLM JSON；`recordClue` 记录用户反馈（informed/noisy/ignored/acted）；
  `consolidateNight()` 把重复线索 consolidate 成 `ProactiveRule`（无 LLM 时确定性：≥2 次 noisy→suppress、≥2 次 informed→notify），
  规则经 `PersistentMemory` 持久化（kind=preference, source=proactive-rule）；`evaluate(context)` 决定是否 `push.send(...)`。
- 依赖: push 通道由调用方注入（`ProactivePush.send`），接 iOS VoIP 唤醒（Xagent-IOS `VoIPKeepAlive.swift`）是 transport 侧步骤。

#### 4. Guardrail（动作前确认 / LLM 复核）→ `src/guardrail.ts` + `terminal-policy.ts` ✅
- 参考: `linger/apps/computer/local-daemon/internal/linger/localtools/`
  （`cua_service.go`、`agent_browser.go`、`context/resolver.go` 的 native confirmation/policy；per-provider：Pi 不复核、Antigravity 申请权限时复核）。
- 实现: `createGuardrail(rules, reviewer?)` — 规则优先（deny > allow > review），`review()`（异步，含 LLM 复核）与 `reviewSync()`（同步规则路，供无法 await 的 dispatch 用，review fail-open）双入口；
  `DEFAULT_GUARDRAIL_RULES`（rm -rf /、force push、磁盘格式化、凭证外传模式）。
- 接线: `TerminalPolicy` 构造器加可选 `guardrail?: Guardrail` 第 4 参（additive，默认不改行为），
  `check()` 在 `terminal/write` 时用 `reviewSync` 拦高危键入命令，deny → `PERMISSION_DENIED`。
  与 allowlist 并存：allowlist 决定「能不能调」，Guardrail 决定「这次该不该放行」。

#### 5. Model Scheduling（队列 + 自适应并发）→ `src/model-scheduling.ts` ✅
- 参考: `linger/apps/node-services/src/agent/runner-gateway/model-queue.ts`
  （priority :29-30；`SUBSCRIPTION_CONCURRENCY={10,10}`、`API_CONCURRENCY={1,8}`；
  `probedConcurrencyRange`: verified 1→{1,1}、N→{N,max(N,8)}）。
- 实现: `createModelScheduler(kind)` — 优先级队列（urgent>normal>low），按端点 in-flight cap；
  `probedConcurrencyRange` 与 Linger 一致（subscription 固定 10/10，api 1 起步探到 max(verified,8)）；
  干净批次完成 → 抬 cap；失败批次不抬 cap，按 verified 级重试。`waiting()`/`endpoints()`/`close()` 可观测。
- 接线: 由调用方注入任务（`enqueue({endpoint,priority,run})`），transport 无关。

#### 6. 持久 Memory / Wiki → `src/persistent-memory.ts` ✅
- 参考: `linger/apps/node-services/src/memory`、`src/llm-wiki`、`prompts/{memory,llm-wiki}`。
- 实现: `PersistentMemory` — zod schema（`MemoryEntry`: id/kind[text=user|project|context|preference]/text/source/createdAt/lastRecalled/recallCount），
  原子 JSON 持久化（临时文件+rename，崩溃不留半写文件）；`remember`/`recall`（关键词打分+召回统计）/`forget`/`entries`/`consolidate`
  （确定性剪枝：>N 天未召回、精确重复；可选 LLM judge 合并相关条目）。`openPersistentMemory(directory)` 工厂。

#### 7. 桌面接管（真 Chrome CDP）→ `src/desktop-takeover.ts` ✅
- 参考: `linger/apps/computer/local-daemon/internal/linger/localtools/native_browser.go:216`、
  `native_cdp.go:158`（CDP `DialContext` 连用户已登录真浏览器，非新 VM）。
- 实现: `connectCdp(wsEndpoint)` — 全局 WebSocket（Node 22+/Electron）上 CDP 协议，`send(method,params)` id 关联 + `on(event)` 订阅；
  `listCdpTargets(httpOrigin)` 读 `/json`；`openCdpTab(httpOrigin,url)` 走 `/json/new` 开新 tab 并 attach；
  `tabActions(connection)` 高层助手（navigate/evaluate/title/url）。operates 真实已登录浏览器（cookie/session/profile 完整）。

### 验证记录
- 6 项落地改动（1 改 server-connection + 5 新模块）+ login-shell/UI 修复均通过 esbuild TS parse。
- Guardrail 接线 additive: `TerminalPolicy` 第 4 参可选，3 个既有构造点（harness-remote-bridge/acp/gateway/service）不改行为。
- **完整 tsc 通过（0 错误）**: `pnpm install` 后先构建 crypto/protocol/client-core/webrtc 四个 workspace 依赖，
  再 `pnpm check`（tsconfig.test.json，含测试）。首轮 tsc 抓出并修复: desktop-takeover send 参数隐式 any、
  launch.ts 相对导入缺 .js 后缀、model-scheduling drain() 返回 void 误用 .catch、
  persistent-memory/proactive 私有字段与方法重名(entries/rules→records/ruleList)、consolidate merge 解构方向。
- **测试回归三分法（关键）**: 首跑 full suite 17 失败。用 `git worktree` 在上游 `db746a5` 建基线对照：
  - 与上游同路径（含空格）基线对比 → **我的改动引入 0 回归**（mine 6 失败 = baseline 6 失败，完全相同）。
  - 6 个失败全是环境性: native-rtc-node-probe / werift-rtc / harness-remote-bridge(path traversal) /
    managed-agent-backend / remote-tools（macOS native/Electron 探针），以及 acp-opencode-native-api
    （checkout 路径含空格触发 `URLSearchParams`(+) vs `encodeURIComponent`(%20) 编码差异，源码未改）。
  - 首轮多出的 11 个失败是我的改动违反既有契约，已逐一修复而非改测试:
    server-connection 退避未受 `maxDelayMs` 封顶（4）→ 封顶；launch.ts host 登录 shell 注入污染显式 base env（1）
    → 仅在默认 process.env 情形注入；managed-agent UI `document` 未定义 + agent label 包 span 破坏
    button 直接文本子节点契约（4）→ `typeof document` 守卫 + label 作直接子节点；
    remote-typert-gateway 慢消费背压/自动续传破坏传输安全不变量（2）→ 整体回退（见第 2 项）。
- 测试: `scripts/check-with-budget.py` 依赖 systemd-run（Linux 专用），macOS 上以 `nice -n 15 vitest run --maxWorkers=2` 等效限资源执行。
- 待: 真机断连/慢消费回归 + CDP 连真 Chrome 冒烟 + iOS VoIP 保活真机验收。

</details>

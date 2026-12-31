# Xagent 已关闭任务

满足本仓适用条件后从 [TODO](TODO.md) 移除索引，在下表按日期倒序登记。保留原详情链接，复盘与验证证据留在原处。只在本仓牵头时汇总联调结论。复发另建 BUG，回链原记录。详见[关闭规则](docs/development-workflow.md)。

| 编号与详情 | 关闭日期 | 结论 | 适用版本或不适用原因 |
| --- | --- | --- | --- |

## BUG-001 · 身份轮换

2026-12-18 关闭，用户验收通过。身份轮换关系在 identity-store 记录，启动或运行中由会话库写进程按 owner 补迁；轮换、CLI 与会话库测试通过，版本 .11 含 `2d52919`。原详情：[BUG-001](docs/tasks.md#bug-001--身份轮换)。

## TASK-002 · 已迁移的 66 条会话

2026-12-18 关闭，用户验收通过。2026-12-09 已将 66 条会话归属迁移（原 67 条中 66 条仅 Host 归属变化，事件、操作、工作区与提供方引用逐条一致，余 1 条未动），重启 DSH 后正文与原会话 ID 均正常；勿再次执行迁移。原详情：[TASK-002](docs/tasks.md#task-002--已迁移的-66-条会话)。

## FEAT-003 · 插件自更新

2026-12-18 关闭，用户验收通过。修复安装失败后回滚再失败卡死、桌面包管理器选择与 Windows 路径识别；19 项自更新测试通过，随 .11、.13、.15 提供。原详情：[FEAT-003](docs/tasks.md#feat-003--插件自更新)。

## FEAT-004 · 设备管理

2026-12-18 关闭，用户验收通过。本机页与设置页的列表、重命名、移除确认和本机保护已实现；设备归组 6 项与 Server multi-user 回归通过，随 .11、.14、.15 提供。原详情：[FEAT-004](docs/tasks.md#feat-004--设备管理)。

## FEAT-005 · 手机提醒

2026-12-18 关闭，用户验收通过。按通知规则在两台 Host 分别设置，覆盖三种 Agent、电脑与手机发起；Server 历史回归通过，Server 记录 `f1a302a`，插件 .12 至 .15。原详情：[FEAT-005](docs/tasks.md#feat-005--手机提醒)。

## BUG-006 · 原生跟踪和灵动岛

2026-12-18 关闭，用户验收通过。修复既有根会话发现、follow 首帧回放与停止补报；15 项跟踪测试通过，随 .10 提供。原详情：[BUG-006](docs/tasks.md#bug-006--原生跟踪和灵动岛)。

## TASK-007 · 模型与会话

2026-12-18 关闭，用户验收通过。覆盖 Claude Code / Codex 新建、模型选择、工具审批、多轮、重开、归档命名及手机/平板提问、排队、取消与断网恢复；投递结果未知不自动重发。原详情：[TASK-007](docs/tasks.md#task-007--模型与会话)。

## TASK-008 · 登录与恢复

2026-12-18 关闭，用户验收通过。覆盖邮箱、Google、移动端回调和桌面授权，以及跨网 Host 上线、对话、审批与断线恢复；直连与中继均验证撤权及跨账号拒绝。原详情：[TASK-008](docs/tasks.md#task-008--登录与恢复)。

## TASK-009 · 交付工具

2026-12-18 关闭，用户验收通过。旧安装入口只输出迁移提示并返回非零；主仓移除旧组合发布、TUI 手动发布和标签触发的容器推送；插件沿用 `xagent-*` 流程；Compose 从本仓构建并保留原数据卷，隔离构建与启动验证通过。原详情：[TASK-009](docs/tasks.md#task-009--交付工具)。

## TASK-010 · 文档边界

2026-12-18 关闭，用户验收通过。三仓采用 TODO 索引与链接详情，生产记录从公开文档移除并保留受限副本，通用升级、验收与恢复步骤归入服务端手册；长期私有存放与恢复已确认。原详情：[TASK-010](docs/tasks.md#task-010--文档边界)。

## FEAT-011 · 服务端网页

2026-12-18 关闭，用户验收通过。apps/server/web 首页、登录、设备授权结果和设备列表改版完成；apps/server 下 `pnpm check`、`pnpm build`、`pnpm test` 通过（14 个测试文件 177 项），界面和登录验收通过。原详情：[FEAT-011](docs/tasks.md#feat-011--服务端网页)。

## BUG-012 · 托管会话图片输入

2026-12-18 关闭，用户验收通过。Host 接收有序图文块，经 `ctx.attachments` 校验保存，事件与队列只存引用；Claude Code / Codex 适配器转交，按注册能力开放 `imagePrompts`；相关自动化通过，本地 .19 包验收通过；当时未发布，已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-012](docs/tasks.md#bug-012--托管会话图片输入)。

## TASK-013 · 托管会话输入框

2026-12-18 关闭，用户验收通过。插件在 `conversation.composer` 链式插槽注册带选择器条目，只接管托管会话，原生会话回落 DSH 原生输入框；`managed-composer` 10 项通过，本地 .19 包验收通过；已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[TASK-013](docs/tasks.md#task-013--托管会话输入框)。

## TASK-014 · 托管会话文本与图片输入

2026-12-18 关闭，用户验收通过。托管输入框支持多行文本、Enter 发送、Shift+Enter 换行、粘贴/选图、缩略图与移除、限额校验、失败保留与幂等重试；相关 53 项及类型检查通过，本地 .19 包验收通过；已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[TASK-014](docs/tasks.md#task-014--托管会话文本与图片输入)。

## TASK-015 · 托管会话输入框其余入口

2026-12-18 关闭，用户验收通过。补齐模型与推理强度选择、添加图片按钮/文件选择、拖放与高亮、多语言文字；相关 227 项通过，本地构建 .19 包验收通过；已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[TASK-015](docs/tasks.md#task-015--托管会话输入框其余入口)。

## TASK-016 · 远程发现测试偶发失败

2026-12-18 关闭，用户确认验收通过。全量运行时 `remote-tools.test.ts` 的 “closes late discovery carriers…” 偶发失败，单独或同组运行通过；本轮不再跟踪。原详情：[TASK-016](docs/tasks.md#task-016--远程发现测试偶发失败)。

## BUG-013 · 0.x Harness 被误判为 legacy

2026-12-18 关闭，用户验收通过。判定改为下界规则（0.x 且不低于 0.1.5 判 v3，0.1.2–0.1.4 保留 legacy，1.0+ 保守回退）；`harness-version` 14 项通过，真机握手通过，本地 .19 包验收通过；已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-013](docs/tasks.md#bug-013--0x-harness-被误判为-legacy)。

## BUG-017 · 托管会话发送与输入框

2026-12-18 关闭，用户验收通过。控制层仅将 `session/prompt`、`session/cancel` 分发到 ManagedAgentBackend，保留账号切换与会话归属检查；输入框使用宿主主题、紧凑模型菜单与按会话隔离的图片能力/回执；Node 24 下 21 文件 241 项通过，本地 .19 包验收通过；已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-017](docs/tasks.md#bug-017--托管会话发送与输入框)。

## BUG-018 · 托管空会话

2026-12-18 关闭，用户验收通过。托管目录返回工作区与能力，空会话创建时记住归属并校对实时工作区，支持手动切换；空会话沿用主题与留白；Codex 上下两菜单分别选思考强度与模型；Node 24 下 22 文件 258 项通过，本地 .19 包验收通过；已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-018](docs/tasks.md#bug-018--托管空会话)。

## BUG-019 · 托管模型切换与列表

2026-12-18 关闭，用户验收通过。两项现象根因均为环境（CCR 上游瞬时 503 及响应仅 thinking；用户 `~/.codex/config.toml` 的 `model_catalog_json` 含多厂商模型），插件仅原样投影；此前记录的两项可选改进（失败提示分类、`claude-adapter` 切模型清理 `reasoningEffort`）未实施，随本项关闭。原详情：[BUG-019](docs/tasks.md#bug-019--托管模型切换与列表)。

## BUG-021 · 手机连接被拒绝

2026-12-17 关闭。用户确认手机连接被拒绝现象已消失，手机可正常连接。代码仅补充了 `handleConnectIncoming` 三条拒绝分支的诊断日志，未改动鉴权、拒绝帧或重试行为；诊断日志未捕获到原拒绝分支，根因未取证。相关 `server-connection` 28 项通过；当时在本地 `.19` 包实测、未发布，已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-021](docs/tasks.md#bug-021--手机连接被拒绝)。

## BUG-022 · 原生模型目录兼容

2026-12-17 关闭。DSH 0.3 将原生模型端点由 `session/modelCatalog`、`session/initializeDefaultModel` 更名为 `models/catalog`、`models/initializeDefaultModel`，插件在远程桥按宿主版本与请求作用域做固定映射，并保留旧名兼容。用户确认 Android 原生 DSH 会话的模型列表已恢复正常。相关 5 文件 149 项通过；当时在本地 `.19` 包实测、未发布，已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-022](docs/tasks.md#bug-022--原生模型目录兼容)。

## BUG-023 · 手机图片块 name 字段被拒

2026-12-17 关闭。托管主机 `promptBlockSchema` 的 image 臂放宽接受可选 `name` 字段并透传给附件服务，其他未知字段仍严格拒绝（提交 `0330ca4`）。用户确认手机在桌面托管的 Claude Code、Codex 会话发图均已恢复正常。相关 1 文件 53 项通过；当时在本地 `.19` 包实测、未发布，已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-023](docs/tasks.md#bug-023--手机图片块-name-字段被拒)。

## BUG-027 · 手机同步与发送失效

2026-12-17 关闭。用户确认手机同步与发送已恢复正常，信息可正常同步、消息可正常发出，未再复现失效。因两版安装包同名、对照期间多次误装，根因未钉死（不能区分「修正版引入」或「版本混淆期偶发」）；现象消失，按用户确认关闭，若后续复现另建 BUG 并回链。原详情：[BUG-027](docs/tasks.md#bug-027--手机同步与发送失效)。

## BUG-024 · Live Activity fixture 误入 conformance manifest

2026-12-17 关闭，`d36ba21` 引入、本轮 `f8080fc` 修复。`fixtures/protocol/v1/live-activity/content-state.json` 是 Server 编码与 iOS 解码共享的数据样例（结构 `{ name, attributes, contentState, aps }`），被误登记进 protocol conformance manifest；加载器只认控制帧契约 `{ operation, input, expect.accepted }`，解析该样例时抛 "Fixture case 0 result must be an object"，9 个 conformance suite 全部起不来，protocol 包 `pnpm test` 报 1 failed / 8 passed。修复为移除误登记。该 fixture 由 Server 与 iOS 按路径直接 import，不经过 manifest，故移除对它们零影响。关闭证据：protocol 包 9 文件 104 项通过（含此前起不来的控制帧 conformance suite），无实机与发版要求。

## TASK-000 · README 产品与工程入口重构

2026-12-10，合并原有两条同日记录。中文主文档与简体镜像覆盖插件安装、跨端续接、会话归属、传输和工程入口，英文同步主要路径，日文移除过期固定版本。对应提交 89822ca。原记录已核对插件页面、网关、任务跟踪、发布说明、相对链接、锚点、差异空白及补丁适用性。纯文档，无独立发布要求。

## TASK-017 · 移动端托管会话入口

2026-12-22 关闭，用户验收通过。三轮修复随 `.19` 本地包（SHA-256 `a747b4ef…`）真机复验：① 无线 relay 下快速切换多对话不再报「对话同步中断」/「连接已断开」/「更新中」；② 强退 App 重连同步速度与 CC/Codex 标识恢复；③ 切 harness、读模型（首次与第二次）及首条发送速度达标；④ 新建 CC、Codex 托管会话模型可选、首条有回复、重开续聊同一会话。已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[TASK-017](docs/tasks.md#task-017--移动端托管会话入口)。

## BUG-020 · 托管会话输入框功能缺口

2026-12-22 关闭，用户验收通过。已解决的两项随 `.19` 本地包真机复验：图片历史读回（`session/attachment` 后端读回，重开历史不再「图片加载失败」）、队列坞（输入框上方队列坞每行可移除、暂停后恢复按钮在坞内）。剩余已知能力缺口（草稿持久化、@ 主机提及、输入历史/引用/`/` 命令/权限模式、非图片文件拖入静默丢弃）按设计边界保留为已知缺口，不随本项关闭。已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-020](docs/tasks.md#bug-020--托管会话输入框功能缺口)。

## BUG-025 · 手机消息后桌面会话列表不刷新

2026-12-22 关闭，用户验收通过。手机发消息后桌面侧边栏时间戳与「正在生成」随 `.19` 本地包真机复验：时间只更新正在聊的会话、兄弟会话不受污染，生成中在生成期间正常显示。**未读角标经用户 2026-12-22 拍板不实现**，不另立任务，彻底关闭该方向。已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-025](docs/tasks.md#bug-025--手机消息后桌面会话列表不刷新)。

## BUG-026 · 托管会话模型目录加载缓慢

2026-12-22 关闭，用户验收通过。按 `(ownerId, hostId, agentId, workspacePath, profileId, ownerFingerprint)` 严格隔离的 5 分钟模型目录缓存（30min stale-while-revalidate）与后台预热随 `.19` 本地包真机复验：Codex 首次冷启后第二次读取即时命中缓存，不再每次冷启 CLI 进程，加载时间回到可感知水平。已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-026](docs/tasks.md#bug-026--托管会话模型目录加载缓慢)。

## BUG-028 · 手机开的托管对话桌面无法审批

2026-12-22 关闭，用户验收通过。根因不是会话归属漂移，而是桌面 `$events` 在 Host 授权前打开、owner 为空，首个审批到达时被关闭且网关不重开。修复让空 owner 的队列绑定首个身份，已绑定其他身份的队列仍在账号切换时关闭；审批请求与 cancel 广播共用 `ownedQueues`。随重打的 `.19` 本地包（SHA-256 `eca0f0c9…`）真机复验通过；该逻辑自首个提交起存在，`.19` 之前已发布版本均受影响，当时尚未发布，已随 `0.7.1-xagent.19`（`72aebc1`，GitHub Release `xagent-0.7.1-xagent.19`）正式发布（正式 Release 附件重装复验未单独登记）。原详情：[BUG-028](docs/tasks.md#bug-028--手机开的托管对话桌面无法审批)。

## FEAT-012 · 网页 Apple 登录

2026-12-23 关闭，已上线并经用户确认验证通过。网页登录新增「通过 Apple 登录」，DSH 与 iOS 设备授权均可使用，入口由 `DSH_SERVER_APPLE_LOGIN_ENABLED` 控制。Apple 登录按签发方和 Supabase 用户编号识别账号，不按邮箱迁移设备；登录回调支持并行登录互不覆盖和 Apple 跳回时重试一次。设备登录同时在网页确认当前账号后完成授权，可退出换账号。已登记到[版本记录](docs/CHANGELOG.md#071-xagent19--2026-12-23)。原详情：[FEAT-012](docs/tasks.md#feat-012--网页-apple-登录)。

## BUG-033 · DSH 0.4 移除 session/page 后手机上翻历史报错

2026-12-31 关闭，用户验收通过。根因是 DSH `0.4.0-rc.1` 从会话控制器移除了 `session/page`，历史读取只剩 `session/events`，而插件把 `session/page` 原样转给 DSH，网关返回 `gateway/invocation-unavailable`。两个接口的入参与返回结构相同。修复在 `HarnessRemoteBridge` 分两层兜底：DSH `0.4.0` 及以上时改调 `session/events`；Host 回 `gateway/invocation-unavailable` 且尚未改名时用 `session/events` 重试一次，其余错误码不重试。DSH `0.3.x` 及更早的主机保持原名。随 `0.7.1-xagent.22`（`84b790e`）发布，用户从 Release 附件重装后确认手机上翻历史正常。DSH `0.3.x` 及更早的主机未做真机回归。已登记到[版本记录](docs/CHANGELOG.md#071-xagent22--2026-12-30)。原详情：[BUG-033](docs/tasks.md#bug-033--dsh-04-移除-sessionpage-后手机上翻历史报错)。

## BUG-034 · iOS 15 的浏览器打开 Web 登录页提示连接失败

2026-12-31 关闭，用户验收通过。根因是网页请求封装用 `AbortSignal.timeout` 设置超时，该接口自 iOS 16 起提供，iOS 15.x 上调用即抛错，请求尚未发出就被转成「连接失败，请重试。」；服务端与证书均正常。修复改用 `AbortController` 加定时器实现同样的 25 秒超时。2026-12-31 部署到 `ecs-HK` 后，用户用 iOS 15.3 浏览器复验登录页通过。其他旧浏览器的实际表现未逐一验证。已登记到[版本记录](docs/CHANGELOG.md#071-xagent22--2026-12-30)。原详情：[BUG-034](docs/tasks.md#bug-034--ios-15-的浏览器打开-web-登录页提示连接失败)。

## BUG-032 · 网页登录把未发送验证码与密码错误误报为「登录服务暂时不可用」

2026-12-31 关闭。根因是 `failure()` 把上游「未发送邮箱验证码」（`otp_disabled`，422）归入 `AUTH_SERVICE_UNAVAILABLE`（503），并把「邮箱未注册」单独返回，与密码错误可区分；前者使页面提示服务不可用、重试无效，后者会暴露邮箱是否注册。修复将 `otp_disabled` 改判 `AUTH_CODE_UNAVAILABLE`（401），移除 `AUTH_NOT_REGISTERED`，密码错误与邮箱未注册统一为 `AUTH_INVALID`，验证码错误单独提示；网页文案同步调整。2026-12-30 以本地部署分支部署到 `ecs-HK` 但未合入 main，次日部署 `0.7.1-xagent.22` 时被覆盖；已合入 main（`ca62e5d`）并重新部署，接口与线上网页包核对通过。未尝试用真实账号登录，审核账号能否登录取决于认证源。原详情：[BUG-032](docs/tasks.md#bug-032--网页登录把未发送验证码与密码错误误报为登录服务暂时不可用)。

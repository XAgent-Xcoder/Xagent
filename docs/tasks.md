# 主仓任务详情

[返回索引](../TODO.md) · [关闭记录](../DONE.md)

[iOS 索引](https://github.com/XAgent-Xcoder/Xagent-IOS/blob/main/TODO.md) · [Android 验收](https://github.com/XAgent-Xcoder/Xagent-Android/blob/main/DONE.md)。表内历史版本和测试沿用原记录，本地标签不证明已发布。

| 编号与范围 | 开发 | 测试 | 人工验收 | 发布或部署证据 | 上线验证 |
| --- | --- | --- | --- | --- | --- |
| [TASK-030](#task-030--独立-xagent-runtime-可行性验证) 仅 Xagent：独立运行时 P0（A / B1 / B2 / C）可行性验证 | P0-A、P0-B1（真实业务闭环）、P0-B2（现有 Xagent 兼容与原位续接）均已在隔离 `HOME` 实测跑通，并查明启动期 `:443` 外连根因 | P0-A、P0-B1、P0-B2 隔离进程实测通过（`darwin-arm64` / `c5ec58c36a`）；P0-C 未测 | 待核清 SDK 许可与锁定源码基线后执行 P0-C 隔离自构建复验 | 不适用（可行性验证不发版） | 不适用 |

## 验收与交接

以下保留范围、证据与待执行步骤。开发者负责可复现检查，维护者在真实设备上确认体验；不得将预期写成实测。

### FEAT-012 · 网页 Apple 登录

2026-12-23，基于 `6034563`。DSH 与 iOS 沿用现有浏览器授权流程，改动限于 Server 及其登录网页。保留 Google、邮箱、确认授权和退出换账号。客户端无需更新。

- 本地 Server 类型检查、构建及 14 个测试文件共 194 项测试通过。覆盖 Apple 取消重试、并行登录、回调绑定、设备凭据兑换、同账号设备可见性和账号隔离。浏览器使用模拟提供方，退出换账号后仍能确认授权，设备成功兑换一次。
- 部署时按[网页登录与回调](protocol/xcodex-account-auth.md#网页登录与回调)核对项目和回调，重新构建 Server 和网页，启用 `DSH_SERVER_APPLE_LOGIN_ENABLED=true` 并重启服务。关闭开关并重启可撤下入口。
- 部署与验收（2026-12-23）。用户确认已上线并验证通过，关闭本项，已登记到[版本记录](CHANGELOG.md#071-xagent19--2026-12-23)。部署时间、镜像版本和线上开关取值未逐项记录；验收时未逐项登记 DSH 与 iOS 各自的授权结果和 Google、邮箱登录的复查结果。
- 验收时先从 DSH 的浏览器登录入口用 Apple 授权，再从 iOS 登录同一个账号。确认 iOS 能看到该电脑，取消或换账号时不会提前绑定设备，同时复查 Google 和邮箱登录。

### BUG-001 · 身份轮换

2026-12-09 已在 identity-store 记录轮换关系，启动或运行中由会话库写进程按 owner 补迁。最初的重置入口未确定。检查连续轮换、中断重试、跨 entry 和 CLI 并发。Client 单独重置不得迁走 Host 会话。

- **验收**　在隔离 profile 分别验证正常升级、面板退出重登、CLI 退出重登、服务端撤销后重登和显式重置。正常升级复用身份，同账号重登可从原工作区打开原会话。验证换账号或切换到另一台同账号 Host 后的隔离，模拟连续轮换及写入失败后重启，确认可重试且无重复。历史可读、原生会话可续聊、进行中的审批或队列能否接续分别记录实测结果。

### TASK-002 · 已迁移的 66 条会话

2026-12-09 已备份并持锁处理。原 67 条中 66 条仅 Host 归属变化，事件、操作、工作区、提供方引用均逐条一致，原有 1 条未动，复跑迁移数为零。不要再次执行迁移。重启 DSH，从原工作区分别打开有历史的 Claude Code、Codex，确认正文和原会话 ID。备份位置与身份细节只保留在本机。

### FEAT-003 · 插件自更新

2026-12-11 已修复安装失败后回滚再次失败导致卡住、桌面包管理器选择及 Windows 路径识别。检查 self-update.ts 与 update-check.ts。启动与每小时检查应幂等，远端版本提醒不能触发本机更新。

- macOS、Windows 使用隔离 Desktop profile。旧版没有按钮或卡住时手工安装含修复的版本，再用更高版本验证。仓库链接和 tgz 来源分别确认按钮或手工回退。
- 检查依赖声明、锁文件与当前安装一致。待重启状态阻止重复安装。重启后确认实际版本、账号与历史，管理其他插件后不回退。
- 校验失败保留旧版。安装和回滚均失败时应显示失败码并可重试，对照脱敏日志。新版不能加载时从插件外恢复。

### FEAT-004 · 设备管理

- **实际插点**　`packages/plugin/src/client/device-management.ts` 的 `createDeviceManagement(React)` 渲染设备列表、重命名、移除确认和本机保护。`client/panel.ts` 的本机页及 `client/settings.ts` 两个设置分支复用该组件。已有数据流为组件 → `host.account.device.list/rename/remove` → `control-runtime.ts` → `service.ts` → `server-api.ts` → `apps/server/src/server.ts`。列表走 GET /api/v1/account/devices，移除走 DELETE /api/v1/devices/{id}。服务端回归用例见 `apps/server/tests/multi-user.test.ts`。

本机 Host 和 Client 合并显示且禁止误删。检查同名设备辨识、离线设备、失败反馈与重试。本机页与设置页应一致。移除操作须明确影响整个账号，保留工作区和会话。删除后检查通知候选列表同步刷新。

- **验收**　在两台 Host、iPhone 和 Android 场景验证：移除在线设备后直连和 Relay 均断开，旧身份无法重连，停止向该设备投递后续推送，其他设备保持可用。离线设备也能移除，重启后列表结果一致。覆盖跨账号删除被拒和当前主机的误删保护。

### FEAT-005 · 手机提醒

关联 IOS-TASK-003、AND-BUG-001、AND-TASK-003。Android 原场景已由用户验收，主仓仅补本端和未覆盖的联调证据。

2026-12-10 确定[通知规则](architecture.md#任务状态与手机通知)。两台 Host 分别设置，覆盖三种 Agent、电脑及手机发起。保存未登记推送的本账号手机应成功并提示暂不可达。删除后刷新名单，电脑不出现在手机列表。重启仍保留配置。

分别锁屏验证未打开会话的提醒、点回原会话、重复状态去重、再次审批、关闭完成提醒、撤销后停止重试及跨账号隔离。区分 iPhone 自身偏好和 Host 额外选择。记录实际投递结果。

### BUG-006 · 原生跟踪和灵动岛

关联 IOS-TASK-003、AND-BUG-001。Android 原场景已由用户验收，主仓仅补本端和未覆盖的联调证据。

2026-12-08 修复既有根会话发现、follow 首帧回放与停止补报。运行中重启 Host，检查既有会话继续上报，已结束轮次不补发。停止后等宽限期结束，卡片应结束。用 Claude Code、Codex 回归，排除重复上报。

真机前台建卡后锁屏，电脑触发审批、批准、完成，依次确认待审批、运行中、结束。点卡片应进入原 Host 原会话。新轮开始后旧轮迟到结束不得关闭新卡。普通横幅单独记录。

### TASK-007 · 模型与会话

关联 IOS-TASK-005、AND-TASK-004。Android 原场景已由用户验收，主仓仅补本端和未覆盖的联调证据。

测首次 Codex 模型目录耗时，切换 Agent 后新建原生 DSH 不应误用托管会话。空工作区验证 Claude Code、Codex 首轮、工具审批、多轮、重开、归档与命名。手机和平板验证提问、排队、取消及断网恢复；未知投递不得自动重发。跨平台检查崩溃后的进程归属保护。

### TASK-008 · 登录与恢复

关联 IOS-BUG-001、IOS-TASK-002、AND-BUG-002、AND-TASK-004。Android 原场景已由用户验收，主仓仅补本端和未覆盖的联调证据。

用隔离账号检查邮箱、Google、移动端回调和桌面授权。真实跨网确认 Host 上线、对话、审批与长期断线恢复；直连和中继均验证撤权与跨账号拒绝。按实际协商路径记录结果。

### TASK-009 · 交付工具

范围仅 Xagent。插件安装与服务端构建在本仓验证，无需移动端发版。

旧安装入口只输出迁移提示并返回非零值。主仓移除旧组合发布、TUI 手动发布和标签触发的容器推送。插件沿用 [xagent-* 发布流程](plugin-release.md)。手动 CI 可以验证双架构镜像，不推送。Compose 从本仓构建并保留原数据卷。

- 已验证：安装器无参数、旧令牌参数和位置参数三种调用；工作流解析及触发条件；隔离变量下 Compose 配置、构建路径、端口及数据卷。
- 待验证：本地 Docker 守护进程不可用。开发者在隔离环境使用独立项目名、端口和测试账号，按[部署指南](../apps/server/README.zh.md)构建并启动，核对健康状态与登录。不得复用生产数据卷。无需推送测试标签。

### TASK-010 · 文档边界

三仓已采用 TODO 索引和链接详情。iOS、Android 规则更新已在各自暂存区核对。生产记录从当前公开文档中移除，本机受限副本已与原稿核对，通用升级、验收与恢复步骤归入服务端手册。

- 待办：维护者确定长期私有归属与访问范围，在独立位置验证恢复后再处理临时副本。历史提交仍含原记录，另行评估既往暴露范围。未经明确授权不重写历史或对外传输现场记录。

### FEAT-011 · 服务端网页

范围为 apps/server/web 的首页、登录、设备授权结果和设备列表。使用 README 素材，网页第三方登录仅展示 Google，保留邮箱和本地账号。关联 TASK-008 和 FEAT-004，验证移动与桌面布局、下载可用与缺失、登录回跳、设备分组、版本、重命名和退出。真实账号与部署验证单独记录。

2026-12-14 开发完成，未部署。apps/server 下 pnpm check、pnpm build、pnpm test 通过（14 个测试文件，177 项）。本地浏览器复核 375px 与 1350px 首页、绿色侧栏图标和灵动岛裁切。模拟接口确认 Google 显示且无微信入口、邮箱验证码进入设备页、设备分组与改名刷新、Android 下载与 iOS 缺失提示。待真实 Google 登录、插件和手机授权回跳及上线验证。

### BUG-012 · 托管会话图片输入

- P1 · Xagent 开发 Agent · 2026-12-14 · 基线 `3e565ff` · 关联 [TASK-007](#task-007--模型与会话)、[TASK-013](#task-013--托管会话输入框)。本任务范围为 Host 接收图片并转交 Claude Code、Codex。桌面端入口由 TASK-013 实施，手机端放开入口归各端仓库。
- 用户反馈从桌面 DSH 插件启动 Claude Code、Codex 对话无法上传图片。分别记录宿主、插件、后端版本与模型，在空工作区新建会话，选图或粘贴后发送图文，续聊再试。区分入口禁用、附件被拒和模型未收到图片。
- **已确认根因（2026-12-14）**。对照宿主 DSH 0.3.0-rc.1 的安装包源码：宿主不读取 `imagePrompts`，图片入口只看上传权限和 `imageLimits`。桌面输入框对普通会话一律先请求 `POST /api/session/uploadFileBinary`，成功后在 prompt 中提交 `{type:"file", receiptId}`，不提交内联图片。该上传按原生会话表解析会话，托管会话查不到，返回 `session/not-found` 且被宿主标为不可重试。手机端经 `harness.remote.call` 提交内联 `{type:"image", mediaType, data}`，普通文件才调用 `fileUploads/upload`。后端 `session/prompt` 只接受文本块，两种格式都会被拒。
- **选定方案（用户 2026-12-14 确认）**。Host 接收内联图片块，交宿主附件服务 `ctx.attachments` 校验并保存，转交 Claude Code 与 Codex。托管事件只保存图片引用，不写入图片字节（托管会话库单条事件上限 1 MiB，整库 64 MiB，只增不删）。界面通过官方 `session/attachment` 按引用读回。图片上传回执在宿主内无归属校验入口，本轮不接收，见下方“未解决”。后续入口改由 TASK-013 至 TASK-015 实施，版本与构建记录见 [TASK-015](#task-015--托管会话输入框其余入口)。
- 以下路径相对 `packages/plugin/src/`。

#### 修改步骤

1. **确认入口。** `client/managed-agent.ts` 创建后调用 `ctx.open(result.sessionId)`，首轮由 DSH 会话输入框负责。先对照宿主类型和一个正常的 DSH 图文请求，仅记录字段名、类型和大小。检查宿主依据哪项能力显示图片按钮，提交的是内联图片、附件引用还是 `fileReceiptIds`。不要从旧的 ACP 虚拟会话入手。只有复现路径为「其他电脑」面板时才另查 `client/panel.ts` 的草稿和 `panel-control.ts` 的 send，两处目前只传文本。
2. **先写失败测试。** 在 `tests/managed-agent-backend.test.ts`（相对插件根目录）分别对 claude、codex 构造首轮和续聊，断言连接收到原顺序的文本和图片。保留无图片能力的测试桩和第三方 ACP 拒绝用例。补同一请求重试、同一编号换图、超限、忙时排队及编辑测试。
3. **统一输入。** `managed-agent-backend.ts` 的 `promptSchema` 只允许 text，`session/prompt` 又将所有块拼成字符串。为 `managed-agents/types.ts` 的 `ManagedAgentConnection.send` 增加可选的有序图文块，保留旧 text 调用。只在有图片时传块。可参考 `codex/virtual-contract.ts` 的 `codexPromptInput` 解析内联 mediaType 和 data，补齐实际格式、单图及总量校验。至少一个有效块才发送，未知类型明确拒绝。若宿主给的是引用，先核实官方读取接口和会话归属，禁止直接放开文件回执或读取任意路径。需要新接口或持久化结构时先评审。
4. **分别适配。** `managed-agents/claude-adapter.ts` 的 `inbox.push` 对图文改用 SDK 的 content 数组，图片 source 使用 base64、media_type、data。`managed-agents/codex-adapter.ts` 的 `turn/start.input` 逐块映射，图片使用 data URL，参考 `codex/domain.ts`。核对仓内 SDK 类型，保留模型、推理参数、会话 ID 及取消逻辑。纯文本沿用原路径。
5. **防止丢图或重复发送。** 核对 `beginOperation` 的输入，纯文本保持原摘要，图文纳入块顺序、类型和图片内容摘要。检查 `queued`、`queueMessage`、`enqueuePrompt`、编辑和出队重放，避免对图片调用 text.trim。历史和队列沿用授权附件引用，避免向事件、标题或日志写入原始图片。若尚不能可靠保存附件，忙时在入队前明确提示并保留草稿，不得静默退化为纯文本。结果未知先核对回执。
6. **最后开放入口。** `managed-agents/index.ts` 只给已实现的 claude、codex 注册图片能力，`managed-agent-backend.ts` 的 `agentIdentity` 按注册能力返回 imagePrompts。接收端也校验能力，保持 fileAttachments 关闭。核查宿主是否还要求 imageLimits。补两个适配器的载荷断言和历史重开回归，再跑插件类型检查与相关测试。本任务只改源码；版本号与构建由入口任务 [TASK-015](#task-015--托管会话输入框其余入口) 一并处理。

#### 实施记录

2026-12-14 Host 侧开发完成，未提交、未发布。按用户指示范围收窄为 Xagent 仓：后端接收内联图片、两个适配器转交、能力按注册放开。手机端入口放开归 Xagent-IOS / Xagent-Android，本轮不动。

- **实现**。`managed-agent-backend.ts`：`session/prompt` 接受有序图文块，图片经 `admitImages` 校验后交宿主附件服务保存，事件、队列与操作摘要只记引用；`submitPrompt` 统一处理首次发送与出队重放。`managed-agents/types.ts`：`send` 增加可选 `blocks`，纯文本调用不变。`claude-adapter.ts` 用 SDK content 数组，图片为 base64 source；`codex-adapter.ts` 逐块映射，图片为 data URL。`managed-agents/index.ts` 仅给 claude、codex 注册 `imagePrompts`。`managed-agents/host-image-store.ts` 适配宿主 `ctx.attachments`，宿主无此服务时不提供图片能力。规则写入[协议](protocol.md#托管会话的图片输入)。
- **防回归**。`tests/managed-agent-backend.test.ts` 新增 12 项：claude、codex 首轮与续聊、能力未开放、同编号换图、张数超限、类型不支持、宿主内部错误码不外泄、忙时排队、含图队列不可编辑、重启后恢复、出队期间新请求入队。两个适配器各补载荷断言并确认纯文本路径不变。测试桩按宿主行为以内容摘要生成引用。
- **验证（2026-12-14，本机 Node v26.8.1）**。`tsc -p tsconfig.test.json` 通过。托管与实时活动相关 17 个测试文件 138 项通过。全量套件 847 通过、28 失败；在同一基线上全量同为 28 失败，原因为本机 Node 已移除 `--experimental-transform-types` 以及沙箱禁止监听本地端口，与本任务无关。`tests/managed-session-store.test.ts` 有 2 项依赖子进程的锁测试因此无法在本机运行，未验证。
- **未覆盖**。真实模型收图、真实宿主附件服务、桌面和手机界面均未实测。

- **后续（2026-12-15）**。桌面端入口按 [ADR-002](decisions/ADR-002.md) 处理：托管会话改用插件自己的输入框，由 [TASK-013](#task-013--托管会话输入框) 实施。本任务保留为 Host 接收与转交部分。
- 手机端若要放开入口，需各仓把 `imagePrompts` 判断放开，属于跨仓任务，另登记。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### TASK-013 · 托管会话输入框

- P1 · Xagent 开发 Agent · 2026-12-15 · 关联 [BUG-012](#bug-012--托管会话图片输入)、[TASK-007](#task-007--模型与会话)。
- **目标**。托管会话使用插件自己的输入框，用户在 DSH 中直接粘贴、选图或拖放发送图片；原生 DSH 会话的输入框不受影响。方案、任务拆分与验收见[设计文档](design/managed-composer.md)，取舍见 [ADR-002](decisions/ADR-002.md)。
- **范围**。插件在 DSH 的 `conversation.composer` 链式插槽上注册带选择器的条目，只在托管会话上接管输入框，原生会话回落到 DSH 原生输入框。本任务只完成接管与分流，文本发送、图片输入、其余入口分别由后续任务实施。
- **不做**。不改 DSH 内部实现，不重画消息列表，不改会话存储与投递，不涉及手机端。
- **验收**。打开托管会话时显示插件输入框；打开原生会话时输入框与未安装插件时一致；停用托管功能或卸载插件后输入框恢复为原生。真机验证前不标记通过。
- **实现（2026-12-15）**。`packages/plugin/src/client/managed-composer/index.ts` 在 `conversation.composer` 链式插槽上注册带选择器的条目，优先级为 10。DSH 自己的接管条目优先级为子会话只读 -10、应用审批 -1、提问 0、工具审批 1，插件排在它们之后，所以托管会话出现审批或提问时仍显示 DSH 的面板。`client/managed-agent.ts` 新增 `isManaged`，按会话投影判断归属，不发请求。
- **验证**。`tests/managed-composer.test.ts` 10 项：选择器只匹配托管会话、原生会话返回空、选择器为纯函数、注册与注销、优先级大于 1。类型检查通过。未在真实 DSH 中打开会话验证。

### TASK-014 · 托管会话文本与图片输入

- P1 · Xagent 开发 Agent · 2026-12-15 · 关联 [TASK-013](#task-013--托管会话输入框)、[BUG-012](#bug-012--托管会话图片输入)。设计文档原拆为文本发送与图片输入两项，两者改同一个组件，合并实施。
- **目标**。托管会话的输入框能发送文本，也能粘贴图片随消息发送。
- **实现**。`client/managed-composer/composer-body.ts`：多行输入，Enter 发送、Shift+Enter 换行；发送、停止、排队提示与失败提示。`composer-images.ts`：从剪贴板与文件选择提取图片、读取为内联块、按限额校验、管理待发列表。待发图片显示为缩略图，可逐张移除；图片在文本之前按顺序提交。发送失败时保留文字与图片。
- **幂等**。同一次发送重试复用同一个 `requestId`；内容改变才换新编号。投递结果未知时不自动重发，提示用户先核对。
- **限额**。后端在能力信息中公布 `capabilities.imageLimits`，输入框读取后校验，不在客户端另存常量。`chatState` 增加 `running` 字段，页面刷新后仍能对运行中的会话显示停止按钮。
- **验证**。`tests/managed-composer-body.test.ts` 19 项、`tests/managed-composer-images.test.ts` 29 项、`tests/managed-composer-images-ui.test.ts` 5 项，类型检查通过。未在真实 DSH 中粘贴验证，未用视觉模型验证图片内容。
- **未做**。拖放图片、从文件选择器选图的界面入口尚未接入输入框（提取与校验函数已就绪）。

### TASK-015 · 托管会话输入框其余入口

- P1 · Xagent 开发 Agent · 2026-12-15 · 基线 `3e565ff`（本地未提交改动之上）· 关联 [TASK-013](#task-013--托管会话输入框)、[TASK-007](#task-007--模型与会话)。
- **目标**。补上原生输入框被替换后托管会话失去的入口。
- **范围**。模型与推理强度选择，复用 `client/managed-model-directory.ts`；拖放与文件选择入口；多语言与键盘操作。队列、提问入口继续由会话顶部的现有按钮提供。权限模式、指令菜单、文件引用不在范围内。
- **验收**。托管会话中可以切换模型与推理强度；拖放图片可发送；切换语言后文案随之变化。真机验证前不标记通过。
- **实现（2026-12-15）**。`client/managed-composer/composer-model.ts`：模型菜单，读取 `ManagedModelDirectory` 的状态并转发选择，不自行缓存或重复请求；打开菜单时才加载目录；当前模型如有推理强度，在菜单中列出供选择，换模型时沿用已选强度。`composer-body.ts`：操作栏渲染模型菜单、“添加图片”按钮和隐藏的文件选择框；容器处理拖放，拖入时高亮，不含图片的拖放不拦截。`client.ts` 把 DSH 的 `modelDirectories` 解析器同时交给输入框，与原生模型选择共用同一个目录实例。
- **与原范围的差异**。多语言按仓库现有做法实现：语言在组件创建时读取一次，运行中切换语言需重新加载页面后生效。这是插件全部客户端组件的统一现状，没有为输入框单独引入即时切换。
- **验证**。`tests/managed-composer-model.test.ts` 7 项，`tests/managed-composer-images-ui.test.ts` 9 项（新增拖放、选图、空拖放不拦截、限额加载中的提示），`tests/managed-composer-body.test.ts` 21 项。类型检查通过。托管与插件生命周期相关 23 个测试文件 227 项通过。未在真实 DSH 中操作验证。
- **本地构建（2026-12-15，用户授权）**。版本 `0.7.1-xagent.18` 升为 `0.7.1-xagent.19`，`package.json`、`src/version.ts`、`dsh-plugin.json` 三处同步，`node scripts/verify-version-sync.mjs` 通过。按仓库要求串行构建。`pnpm pack` 产出 `xagent-0.7.1-xagent.19.tgz`，只用于本机安装验证：未提交、未打标签、未发布，`.tgz` 不进版本库。同日并入 [BUG-013](#bug-013--0x-harness-被误判为-legacy)（Session wire 下界判定）后重新打包：`dist/index.js` 6,915,736 字节、`dist/client.github.js` 533,484 字节，`.tgz` 2,649,792 字节，SHA-256 `ee9d0053f1a122eedd626dd87932524c4bb351e40b8baccb91e78835afac92b8`。包内判定特征已核对为下界规则，旧白名单残留为 0。
- **全量套件现状**。全量运行为 958 项，固定 28 项失败，与本次改动无关：本机 Node v26.8.1 已移除 `--experimental-transform-types`，沙箱禁止监听本地端口。另有 `tests/remote-tools.test.ts` 一项偶发失败，见 [TASK-016](#task-016--远程发现测试偶发失败)，本轮未处理。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

#### 实机验收

- 验收用支持视觉的真实模型分别验证首轮与续聊。发送含随机标记的测试图，提问不透露标记，确认回答匹配、会话 ID 保持、无重复投递。删除待发图片后只发文本，超限或不支持时明确提示，回归纯文本和原生 DSH。按后端记录修复前后结果，不记录图片或对话正文。

### TASK-016 · 远程发现测试偶发失败

- P3 · Xagent 开发 Agent · 2026-12-15 · 基线 `3e565ff` · 由 [TASK-015](#task-015--托管会话输入框其余入口) 全量测试发现，非本任务引入。
- **现象**。`packages/plugin/tests/remote-tools.test.ts` 中 “closes late discovery carriers after caller cancellation, sign-out or shutdown” 偶发失败：全量运行时三次中出现两次，失败总数为 29 而非基线 28；单独运行该文件连续三次通过，与输入框相关测试同跑也通过。
- **已知**。该文件从未在本轮改动，失败断言为测试自身对“退出登录”与“连接完成”先后顺序的假设：作废与完成次序在负载高时颠倒，晚到的载体未被拒绝。
- **未定**。基线（暂存本轮改动后）全量运行三次未出现，加改动后三次出现两次，差异无法用现有证据归因。最可能是套件规模由 859 项增至 958 项后并行调度变化，暴露既有测试的时序脆弱性，但未证实。
- **待办**。先在高负载下重复运行该文件确认可复现，再判断是修正测试的时序假设还是修正远程发现模块的作废逻辑。不得为让结果好看而放宽断言。
- **本轮处理**。未修改该测试文件，未改动远程发现模块，按实际情况记录；TASK-015 的“自动化通过”仅指托管会话与插件生命周期相关的 23 个测试文件。

### BUG-013 · 0.x Harness 被误判为 legacy

- P1 · Xagent 开发 Agent · 2026-12-15 · 基线 `3e565ff`（本地未提交改动之上）· 关联 [ADR-003](decisions/ADR-003.md)。
- **现象**。本机 DSH 0.3.0-rc.2 经插件握手时上报 `harness.remote.v1`，Android 以“pre-0.1.5”文案拒绝连接；旧桌面 0.1.5-rc.2 正常上报 v3。判定根源是 `harnessSessionGeneration` 用白名单把 0.3.x 归为 legacy。
- **根因**。0.1.5 起 Session V3 wire 一直沿用，0.3.x 进一步移除了 legacy 的 `images` 载荷参数、只保留 `submittedAttachments`。白名单判定在每个新 0.x 大版本都会误报，且与 `package.json` 已声明支持 `>=0.3.0-rc.1` 自相矛盾。
- **修复**。判定改为下界规则：`0.x` 且不低于 `0.1.5` 即 v3，`0.1.2–0.1.4` 保持 legacy，主版本跨越（1.0.0+）保守回落 legacy。改动集中在 `src/harness-version.ts` 的 `harnessSessionGeneration`，下游能力宣告、`commands/execute` 载荷与上传根目录解析随之正确。
- **验证**。`tests/harness-version.test.ts` 14 项通过（新增 0.3.x/0.4.x 判 v3、0.1.4 判 legacy、跨主版本保守 legacy 用例）；类型检查通过；`harness-version`、`workspace-upload-authority`、`typert-gateway-switch`、`rpc-router`、`client-reconnect-relay` 共 39 项通过。协议[兼容矩阵](protocol.md)放宽 v3 行至“0.1.5 及以后所有 0.x”。
- **真机复测（2026-12-15）**。安装 `.19` 后本机 DSH 0.3.0-rc.2 重新握手，手机可以连上，握手项通过。桌面 `commands/execute` 图文仍走 `submittedAttachments` 的回归未在本机实测，归入“上线验证”。
- **并入构建**。本修复随 .19 本地包一并构建，见 [TASK-015](#task-015--托管会话输入框其余入口) 本地构建记录。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-017 · 托管会话发送与输入框

- P0 · 插件开发 · 2026-12-15 · 基线 `036834b` · 关联 BUG-012、TASK-013～015。
- 用户在 .19 托管会话发送时遇到 The remote-mode control method does not exist.。控制层复现了发送和停止落入 ClientControl 的 METHOD_NOT_FOUND，纯 Host 也拒绝这两个方法。只允许这两项进入托管后端，保留归属检查。输入框沿用宿主主题及原生消息区。
- 验收在 DSH 新建 Claude Code 和 Codex 对话，分别验证纯文本、图文首轮与续聊、忙时排队、停止、切换主机及原生会话不受影响，核对明暗主题、窄窗口、模型选择和审批。

- 修复。插件控制层仅将 `session/prompt`、`session/cancel` 分发给 ManagedAgentBackend，沿用账号切换和会话归属检查。客户端按 queue 模式提交。托管输入框使用宿主颜色、紧凑模型菜单、品牌图标和圆形发送键，订阅图片能力变化，按会话隔离文件读取与发送回执。
- 自测。新增 CC、Codex 控制层到托管后端的图文用例，修复前两例均失败，修复后均通过，覆盖排队、停止及换号拒绝。补测延迟能力、拖放和旧回执隔离。插件 `pnpm check` 通过。Node 26 不接受存储子进程测试的旧参数，改用 Node 24.24.0 串行运行 `vitest run tests/managed-*.test.ts tests/control-runtime.test.ts`，21 文件 241 项通过。模型与附件服务使用测试替身。未在 DSH 实机验证界面或真实模型，未重建发布包。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-018 · 托管空会话

- P1 · 插件开发 · 2026-12-15 · 基线 `9d178fb` · 关联 BUG-012、BUG-017、TASK-013～015。
- 在多工作区创建 Claude Code，不输入消息，立即再次新建 Codex，反向同测。验收要求保持正确工作区，已删除工作区不能被选中，允许主动换工作区。核实两种空会话的居中留白、模型和图片入口以及发图后的原生消息区。

- 定位。新建菜单靠工作区的 sessionIds 反查当前会话，多工作区下空会话未同步时无法推断归属，全部 Agent 禁用。输入框直接占满父容器，图片能力只读会话列表，未覆盖仅托管目录可用的状态。图片按钮消失的现场原因仍需实机确认。
- 修改。托管目录返回工作区 ID 和能力，空会话创建时记住本轮归属，使用前核对实时工作区，保留手动切换。Host 读取当前附件服务。空会话沿用 DSH 主题和左右留白，限制最大宽度并显示 Agent 名称。
- 验证。三项前端回归修改前失败，修改后通过，覆盖两种创建顺序、未标记主视图、目录补齐、工作区已移除。补测附件服务延迟注册。插件 pnpm check、Node 24.24.0 下 managed-*、control-runtime、orchestration-rpc 共 22 文件 252 项通过。未重建 dist，未发布，真实 DSH 视觉和真实模型待验。

- 复验反馈。旧 .19 的图片能力缺失时会一直提示加载。CC 和 Codex 常驻加图入口，首次粘贴、拖放或选图缺少能力时，按当前 Agent 向 Host 补查，等结果后处理原文件。查询超时和主机未提供附件服务分别提示。仍由 Host 校验归属、格式与大小。
- 模型选择。Codex 上方独立选择思考强度，下方选择模型。切换时沿用受支持的强度，否则取新模型声明的默认值或首个有效选项。无此能力的模型清除旧参数。会话投影未同步时用托管目录判断 Agent。
- 本地验收包。插件子包 0.7.1-xagent.19，pnpm check、22 个文件 258 项测试通过。执行生产模式 build 和 pnpm pack，解包核对 client.js、client.github.js、index.js 与新构建逐字节相同。根包当时仍为 .18，未发布。实机需替换同版本旧包、重启 DSH，在深浅主题检查输入框和菜单，在 CC、Codex 分别粘贴、选图、拖入，确认预览、移除和真实回复。Codex 验证两菜单互不混排，切换模型后首条消息使用有效强度。继续回归上方连续新建场景。
- 重打与提交（2026-12-16）。按当前工作区重新执行生产模式 build 与 pnpm pack，包为 `packages/plugin/xagent-0.7.1-xagent.19.tgz`，SHA256 `693d2366beee5da43cfe461a9b2b4dfe2a974e5d5087dfb4cf1ddc7ce5db222e`，397 个文件，解包后 `index.js`、`client.github.js` 与工作区 dist 逐字节相同。同版本号覆盖包，安装前先卸载旧 .19 并重启 DSH。
- 本机复跑（2026-12-16，Node 26.8.1）。`pnpm check` 通过；`vitest run tests/managed-*.test.ts tests/control-runtime.test.ts` 21 文件 251 项，249 通过、2 失败。失败项为 `managed-session-store` 的崩溃进程恢复与双进程互斥两个子进程用例，均在 10s 超时，该模块本轮未改动，属 Node 26 环境问题（上文 Node 24.24.0 口径不同）。未定位环境差异前，这 2 项不计入通过。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-019 · 托管模型切换与列表

- P2 · 插件开发 · 2026-12-16 · 基线 `8aeb071` · 关联 [BUG-012](#bug-012--托管会话图片输入)、[BUG-017](#bug-017--托管会话发送与输入框)。

- 现象一：托管会话选模型下方报 `API error: 502 All target providers failed. [ccr_fallback|503] Model xcodex/Xcoder1.0: HTTP 503 | [response_parse|502] OpenAI response does not contain text output … · model not changed`。
- 定位一（非插件缺陷）。链路：模型菜单显示 `state.error` → `managedAgent.selectModel` → `connection.setOption('model', …)` → Claude 适配器 `controls.setModel` → SDK `set_model`。Claude Code CLI 拿到切换请求后会真实请求一次新模型校验，失败即不切并报 "model not changed"（CLI 二进制内含该文案）。报错前半段是本机 CCR 网关自吐：上游瞬时 503，CCR 回退，再叠加「响应只有 thinking、无正文」的解析失败。用 CCR 自身凭据（settings.json 的 `apiKeyHelper`）实测 `xcodex/Xcoder1.0`，`max_tokens` 给足时 status 200 且有正文，`max_tokens: 8` 时 200 但被截断在 thinking 阶段——正是解析失败来源。结论为瞬时上游故障，插件原样透传，无加工。`xcodex/Xcoder1.0` 由 CCR 的 `inferenceModels`（开了网关模型发现 `CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY=1`）列出，插件只如实投影。
- 现象二：Codex 模型列表混入 `qwen-cn/*`、`openrouter/*`、`gemini/*`、`auto/*` 等非 GPT 模型。
- 定位二（非插件缺陷，属用户配置）。`~/.codex/config.toml` 的 `model_catalog_json` 指向 `magpie-desktop-models.json`（83 条，含多厂商模型）。直接起 `codex app-server` 发 `model/list` 验证返回 70 条即这些，是 Codex CLI 自己声明的可用模型（走 `[model_providers.magpie]` 本地路由）。适配器只投影 `model/list`，无自过滤。目录中 13 条 `visibility: hide` 已被 app-server 剔除，插件 `row.hidden === true` 再兜一层，未见漏出。要收敛为纯 GPT 需改用户侧目录，非插件改动。
- 插件侧两项待办。其一，模型切换失败时错误原文透传，用户分不清「上游不可用」与「插件错误」，宜加分类提示；其二，`managed-agents/claude-adapter.ts` 切模型时 `defaultModel = { model: value }` 会清掉 `reasoningEffort`，当前 CC 不消费 effort 暂无影响，属隐患。
- 本轮未改代码，未重建 dist，未发布。两项待办是否修由用户决定。

### TASK-017 · 移动端托管会话入口

- P1 · Xagent 插件 Host 牵头 · 2026-12-16 · main 基线 `8aeb071` · 关联 [TASK-007](#task-007--模型与会话)、[BUG-021](#bug-021--手机连接被拒绝)、[BUG-022](#bug-022--原生模型目录兼容)。
- 复现。Android 连接电脑后新建对话，可以选择 Claude Code 和 Codex，选择后持续加载或报错。尚未确认失败发生在创建、模型查询还是结果显示。iOS 尚未实机核实。
- 最新复现（2026-12-17，用户反馈）。手机连接正常后（同步与发送已恢复，见 [BUG-027](#bug-027--手机同步与发送失效)），新建 Claude Code / Codex 对话时持续重连，导致无法创建会话。其他链路正常；此前「持续加载」的描述以本条为准。待取日志需覆盖重连触发点、是否发出 `managedAgent/create` 及错误码。
- 复查（2026-12-18，用户反馈）。手机新建 Claude Code / Codex 对话仍会一直重连、无法创建，本项未解决，继续留在 TODO。待取 Android 脱敏日志覆盖重连触发点、是否发出 `managedAgent/create` 及错误码。
- 根因定位（2026-12-18）。用户补充对照：有线开发者模式走 LAN 直连时新建会话、选择 harness、读取模型均正常；无线走 relay 时点击新对话选择 harness 即可能重连，即使通过也会在模型选择处持续重连。
  - 证据链：Android 日志已抓到隧道关闭为 `RATE_LIMITED RATE_LIMITED`；Server `apps/server/src/gateway.ts` 对每个控制连接限制 512 帧/秒，relay 模式下加密隧道帧经 Server 控制连接转发并计入 Host 配额，LAN/WebRTC 直连不经 Server 故不触发。
  - 触发机制：已安装旧包 `9ded448f` 的托管 `$events` 每次目录变化按每个会话重发 `added/status/activity` 3 帧；托管会话增长到 191 条后，单次刷新约 573 帧已超上限。创建/选择 harness/读取模型阶段连续刷新必然超限，Server 断开 Host 并通知手机 `RATE_LIMITED`，Android 进入重连。
  - 待最终核对：服务端 `ws_message_error` 日志尚未取得，是否还存在其他超限源需真机复验时确认。
- 修复（2026-12-18）。`packages/plugin/src/managed-agent-gateway.ts` 的 `$events` 改为按会话 diff，不再每次刷新全量重播：
  - 仅在会话 summary 变化时发 `api-session/added`；
  - 仅在 running 状态变化时发 `api-session/status`；
  - 仅在 `lastPromptAt` 前进时发对应会话的 `api-session/activity`；
  - 会话移除时发一次 `api-session/removed` 并清理缓存；未变化的目录刷新不再产生事件帧。
  - 回归测试 `packages/plugin/tests/managed-agent-gateway.test.ts` 增加无变化刷新不产帧、状态仅变化时更新、新增会话只发一次等断言。
- 验证（2026-12-18）。相关 9 个测试文件 117 项通过（含 gateway、catalog、backend、live-activity、lifecycle、restart、title、chat-restoration）；`tsc -p tsconfig.test.json --noEmit` 通过；生产模式构建与 `verify-version-sync` 通过；`packages/plugin/dist/index.js` 与包内 dist 逐字节一致。打包 `packages/plugin/xagent-0.7.1-xagent.19.tgz`，397 个文件，2,668,007 字节，SHA-256 `a2b137e21ef65bd321e51a5469498a828f28e548a6b36bfbf7a0f42ee440e39f`；未升版、未提交、未发布、未部署，`.tgz` 不入库。
- 无线 relay 复测反馈与二轮修复（2026-12-18）。用户安装上轮 `.19` 后持续重连已消除，但仍出现四项性能与同步问题：① 首次切 harness 加载列表极慢；② 选中 harness 后拉取模型慢（尤其 Codex 每次都慢）；③ 手机首条发消息卡 3–4s（Codex 约 10s）；④ 强退重进 App 后历史同步与侧边栏 CC/Codex 标识加载极慢，期间侧边栏底部已连上而聊天页顶部提示「连接已断开」。
  - 根因核实：
    1. 上轮 `$events` 打开时未把既有会话写入 `knownSummaries`/`knownRunning`/`knownLastPromptAt`，新连上后的**第一次**目录变更仍对 ~191 条既有会话喷出 ~573 帧，继续撞 Server 512 帧/秒限流或造成 `ServerNoiseChannel.sendTail` 队头阻塞。
    2. `managed-agent-gateway.ts` 的 `owns()` 对每个原生 DSH 会话请求都触发全量 `backend.catalog()`，`session/control` 也在空转订阅 `catalog()`，`workspace/follow` 打开时重复拉取；单次 `catalog()` 每次都开关 `workspace/follow` 流并对全部会话各做 3 次全事件 `structuredClone`（`summary` → `records`/`selection`/`queued`），流式 `text-delta` 还按 token 调 `records().length` 全量克隆，主线程严重阻塞。
    3. `ManagedSessionStore` 每次写入都 `structuredClone(this.state)` + 全量 `JSON.stringify` + 双 `fsyncSync`，首条 `session/prompt` 串行落盘约 7–11 次（且 `connect()` 重复调用 `bindProviderSession` 写盘、`generateTitle` 同步 `beginOperation`）。
    4. 模型目录无跨会话缓存，每次新建会话均冷启独立 CLI 进程（关联 [BUG-026](#bug-026--托管会话模型目录加载缓慢)）。
  - 代码修改：
    - `packages/plugin/src/managed-agent-gateway.ts`：`$events` 打开时从初始 `catalog()` 预填充 `knownSummaries`/`knownSummaryRefs`/`knownRunning`/`knownLastPromptAt`，首次变更仅推真正变化的会话；利用摘要引用相等跳过未变会话序列化；`owns()` 与 `installLiveActivityRoute` 优先调用 `ownsPersistedSession()` 走 O(1) 判定；`session/control` 不再订阅 `catalog()`；`workspace/follow` 去掉打开前多余的初始 `catalog()`；高频目录变更合并为单并发+单待执行刷新。
    - `packages/plugin/src/managed-session-store/index.ts`：保持 v1 磁盘格式与原子双 `fsyncSync` 落盘语义不变，改为按行 copy-on-write 与 `WeakMap<Row, string>` 缓存未改行 JSON；新增 `rowsById` 索引、`hasSessionId()`、`eventCount()`、`rowRevision()` 与原子批量 `appendEvents(scope, id, inputs, { title })`；`bindProviderSession` 同值幂等短路不重复落盘。
    - `packages/plugin/src/managed-agent-backend.ts`：实现 `ownsPersistedSession()`；`summary()` 合并为单次事件遍历并按 `(revision, running, imageKey)` 缓存；`emit()`/`rename()`/`flushStream()` 改用 O(1) `eventCount()`；`submitPrompt()` 将 `queue-paused` / `user/message` / fallback `session/title` / `turn/start` / `step/start` 合并为单次原子 `appendEvents` 提交；`connect()` 在连接已就绪且已绑定时短路跳过重复写盘；`generateTitle()` 延后微任务再写操作回执；新增按 `(ownerId, hostId, agentId, workspacePath, profileId, ownerFingerprint)` 严格隔离的 5 分钟模型目录缓存与同键 single-flight，命中缓存后微任务后台预热连接（由 `warmupJobs` 跟踪并在 `close()` 清理）。
    - `packages/plugin/src/managed-agents/claude-adapter.ts`：`models()` 增加单连接 30s 缓存与 single-flight 去重（`refresh: true` 绕过、失败不缓存）。
    - `packages/plugin/src/index.ts`：`workspaceSnapshot` 增加 single-flight 与 2s 短缓存，找不到目标工作区或会话时以 `fresh: true` 回源一次避免漏新工作区。
  - 二轮验证（2026-12-18，Node v26.8.1）：`pnpm --dir packages/plugin check` 通过；新增 8 项回归用例（200 会话首触发仅推新增会话、`ownsPersistedSession` 不触 `catalog`、`session/control` 零 `catalog`、摘要缓存失效、模型目录缓存隔离与阻塞 `open` 下即时命中、`appendEvents` 原子性/去重/冲突拒绝、Claude 单连接模型缓存）。19 个测试文件 285 项全部通过；另跑存储/附件/进程归属 3 文件，22 项通过、2 项失败为既知 Node 26 移除 `--experimental-transform-types` 导致的 `managed-session-store` 子进程锁超时（未验证，不计入通过）。生产构建 `NODE_ENV=production pnpm --dir packages/plugin build` 与 `verify-version-sync` 通过；重打本地包 `packages/plugin/xagent-0.7.1-xagent.19.tgz`，397 个文件，2,674,213 字节，SHA-256 `39fb3d328ffbc4f658cac37faa2c9730e534b0c4f5dcaa55b4d09476e61aa7f5`；包内 `dist/index.js`（6,940,203 字节，SHA-256 `afd44ac5fd5d6f46bcb6aee9bec4629c7f0ed298e9fe22b5afa988bea8ba83db`）与 `dist/client.github.js`（549,993 字节，SHA-256 `7d9b0da49f4d98536f53c5149a6afebf66c540d8de9ebca14f5a775b76f6dde6`）与工作区逐字节一致。未升版、未提交、未发布、未部署，`.tgz` 不入库。
  - 未覆盖项：无线 relay 真机复测、真实 Codex/Claude CLI 冷启与首轮耗时实测、以及问题 ④ 中移动端“侧边栏底部已连上但聊天页顶部提示连接已断开”的客户端状态源核对（属移动端仓，待 Host 复测后视残留情况再查）。
- 切对话报「对话同步中断」/「连接已断开」/侧边栏「更新中」约 1 分钟自愈定位与三轮修复（2026-12-19）。用户实装 `39fb3d32…`（本机确认安装位 `dist/index.js` SHA-256 为 `afd44ac5…`）后，在切换不同对话时复现报错「对话同步中断」、标题栏显示「连接已断开」、侧边栏底部仍显示「Relay 中继」且侧边栏显示「更新中」，过约 1 分钟后自动恢复。
  - 根因实锤（跨 Host 与移动端只读核对）：
    1. **单连接流数上限 16 撞上移动端 60 秒 `keepAlive`**：Host `packages/protocol/src/index.ts` 将 `MAX_ALPHA_STREAMS_PER_CONNECTION` 设为 `16`（`harness-remote-bridge.ts:574` 超限即抛 `RATE_LIMITED: Too many Harness Remote streams are open.`）。移动端除常驻流（`$events`、`workspace/follow`、`session/control` 等约 5–6 条）外，每次切换对话打开的 `session/follow`（`Xagent-Android/app/lib/state/chat_state.dart:609-623`）和 `workspaceFiles/changes`（`workspace_state.dart:267-269`）在离开会话后仍保活 **60 秒**；快速切换 5–10 个对话或重连瞬间所有保活会话同时重订，立刻撞破 16 条上限。移动端 `tunnel_carrier.dart:997-1015` 将 `RATE_LIMITED` 转为单流错误而不关闭中继隧道，导致聊天页 `streamLost = true`（标题栏「连接已断开」+ 正文「对话同步中断」）、侧边栏底部保持「Relay 中继」、侧边栏因流受限停留「更新中」；**正好 60 秒后**旧会话 `Timer(const Duration(seconds: 60))` 到期释放流，错误自动消失。
    2. **本机额外发现的隐藏问题**：`login-shell-environment.ts` 的 `zsh -ilc` 在无 TTY 环境下超时后仅发 `SIGTERM` 且未杀进程组，导致每 10 秒泄漏僵尸 `/bin/zsh -ilc` 进程；`managed-agent-backend.ts` 的 `session/follow`、`session/page`、`submitPrompt`、`generateTitle`、`enqueuePrompt` 仍存在全历史 `records()` 读取与拷贝；`managed-agent-gateway.ts` 的 `subscribeCatalog` 刷新遇到瞬时异常会直接关闭整条 `$events` / `workspace/follow` 流。
  - 代码修改：
    - `packages/protocol/src/index.ts`、`docs/protocol.md`、`packages/protocol/tests/error-codes.test.ts`、`packages/plugin/src/acp/peer-bridge.ts`、`packages/plugin/src/harness-remote-bridge.ts`：将 `MAX_ALPHA_STREAMS_PER_CONNECTION` 从 `16` 放宽至 `64`（纯 Host 侧上限调整，对既有移动端/桌面客户端 100% 向后兼容）；`acp/peer-bridge.ts` 统一引用共享常量；`harness-remote-bridge.ts` 超限时记录 `warn` 诊断字段（不含敏感内容）。
    - `packages/plugin/src/managed-session-store/index.ts` & `packages/plugin/src/managed-agent-backend.ts`：新增零克隆只读扫描 `forEachEvent()` 与按 `rowRevision` 缓存的 `sessionMetaCache`，`summary()`、`submitPrompt()`、`generateTitle()`、`enqueuePrompt()`、`queued()`、`selection()`、`launchSelection()` 全部 O(1) 命中、零全历史拷贝；`session/follow` 仅读最后 100 条、`session/page`/`session/history`/`session/events` 仅读目标分页窗口（`recordsRange`）；模型目录缓存升级为 5 分钟新鲜 + 30 分钟 stale-while-revalidate。
    - `packages/plugin/src/managed-agent-gateway.ts`：`subscribeCatalog` 刷新遇到非鉴权类瞬时异常不再误杀 `$events`/`workspace/follow` 流（鉴权变化仍 fail-closed 关闭）。
    - `packages/plugin/src/managed-agents/login-shell-environment.ts`：脱离进程组启动、超时 `SIGKILL` 整组防止僵尸进程、交互式 `-ilc` 超时后自动回落 `-lc` 并按指数退避重试。
    - `packages/plugin/src/index.ts`：`workspaceSnapshot` 短缓存 TTL 调至 5s（未命中目标工作区/会话时仍立即 `fresh: true` 回源）。
  - 三轮验证（2026-12-19，Node v26.8.1）：`packages/protocol` 构建与 9 文件 104 项全部通过；`pnpm --dir packages/plugin check` 通过；新增 3 项回归用例（64 并发流放行 + 第 65 条拒绝 + 关闭释放复用、`$events` 瞬时刷新异常不断流而鉴权变更关闭、`session/page` 精准分页）；plugin 23 个测试文件 314 项全部通过（`managed-session-store` 2 项 Node 26 子进程锁用例仍属环境限制未验证）。串行生产构建与打包通过，新 `.19` 包 `packages/plugin/xagent-0.7.1-xagent.19.tgz`（2,676,414 字节，SHA-256 `a747b4ef5f86ab3d82edf599a8e1c43869a218409ece6c4b8b50b208dbc31f3d`）；包内 `dist/index.js`（6,944,159 字节，SHA-256 `df409984edc640121e22e4776afb48e1711a319b2dcd5e7fccf00b32dfadd4c2`，已核对含 `MAX_ALPHA_STREAMS_PER_CONNECTION = 64`）与 `dist/client.github.js`（549,993 字节，SHA-256 `7d9b0da49f4d98536f53c5149a6afebf66c540d8de9ebca14f5a775b76f6dde6`）与工作区逐字节一致。
  - 移动端后续建议（本轮未改移动端）：长期可在 `Xagent-Android` / `Xagent-IOS` 给 `ChatNotifier` 60 秒保活池加 LRU 数量上限（如最多保留 5–8 个后台会话流），与 Host 64 上限双保险。
- 状态与下一步（2026-12-19）。Host 端三轮修复与自动化完成，待人工验收。卸载旧 `.19`、重启 DSH 后安装新包（核对 SHA-256 `a747b4ef…`），在无线 relay 下重点复测：① 1 分钟内连续快速切换 10–20 个不同对话（含原生 + CC + Codex），确认不再出现「对话同步中断」/「连接已断开」/「更新中」；② 强退 App 重连同步速度与 CC/Codex 标识；③ 切 harness、读模型（首次与第二次）及首条发送速度；④ 回归桌面侧边栏刷新（[BUG-025](#bug-025--手机消息后桌面会话列表不刷新)）。真机通过后再提交、部署与发布。
- 验收与发布状态。2026-12-22 已随本地 `.19` 包（SHA-256 `a747b4ef…`）完成真机验收并关闭至 [DONE](../DONE.md#task-017--移动端托管会话入口)；已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。
- 同源假设（2026-12-16，未证实）。若持续加载发生在模型查询阶段，可能与本轮 [BUG-022](#bug-022--原生模型目录兼容) 的端点迁移同源：手机在拿到 `sessionId` 前请求无会话 ID 的全局目录，命中已移除的 `session/modelCatalog`。该假设须以真机日志区分，不得据此跳过下面第 2、3 步的核对。若确认同源，修复 BUG-022 的端点映射后须回归本任务全部验收项。
- 创建链路核对（2026-12-16，只读）。沿 `harness-remote-bridge.ts` → `managed-agent-gateway.ts` → `managed-agent-backend.ts` 逐段核对 `managedAgent/create`：
  - 远程桥：`managedAgent/create` 在白名单内（`harness-remote-bridge.ts:167`），不做任何参数变换，原样交给网关。
  - 托管网关：`managedAgentOwnsRequest` 对 `managedAgent/` 前缀直接返回 true，整条交给托管后端；要求 live owner peer，否则 `remote-access/denied`。
  - 托管后端 `managed-agent-backend.ts:599-613`：`createSchema` 为 `.strict()`，只接受 `workspaceId`、`agentId`、`operationId`、可选 `profileId`，**多传任何字段都会整体拒绝**；随后依次校验 Agent 已注册、工作区存在、profile 有效，最后返回 `{ sessionId }`。
  - 回执：同步返回 `{ sessionId }`，无异步确认阶段。手机若拿不到该字段，只可能是上述某一项校验失败或 peer 不满足，不会出现「已创建但回执丢失」。
- 该链路的三处可疑点，均需真机日志定因，不得凭代码推断：
  1. `createSchema` 为 strict。若 Android 额外发送 `agentPreset`、`title` 或原生创建遗留字段，请求会被整体拒绝，表现为创建失败。
  2. 工作区解析来自 `workspace/follow` 首帧（`index.ts:298-310`），且要求会话 `workspacePath` 与 `workspace.path` 严格相等。首帧异常或无匹配工作区会得到 `MANAGED_WORKSPACE_NOT_FOUND`。
  3. 创建要求 live owner peer。手机连接为 `HostKind.relay` 时若 peer 未按要求铸造，会得到 `remote-access/denied`，与本任务的「持续加载」表现一致。
- 只读结论：创建后无异步阶段，`managedAgent/create` 一旦返回 `sessionId` 即已落库。因此「持续加载」更可能发生在模型查询阶段（见同源假设）或创建前的校验失败，而非创建后回执丢失。下一步需一段 Android 创建的脱敏日志（请求字段名、错误码）才能定因。
- 诊断日志（2026-12-16，已实现代码，未发布）。为本次真机验收同时定位三阶段耗时与错误，`managed-agent-backend.ts` 注入可选 `SafeLogger`，在创建与模型查询各阶段埋脱敏日志，字段名避开脱敏词表（`workspace` 在其中）：
  - 创建请求：`managedAgent/create received`（debug），记录接收到的字段名（`Object.keys`）、`agentId`、`wsId`、`profileId`、`operationId`，用于对照 `createSchema` 的 strict 校验，多传字段一眼可辨。
  - schema 拒绝：`managedAgent/create request rejected before workspace lookup`（warn），`code: CREATE_SCHEMA_REJECTED`，附 `issues` 路径，区分「字段不合法」与「后续校验失败」。
  - 工作区查询：成功记 `managedAgent/create workspace lookup done`（debug，`lookupMs`、`directoryCount`、`found`）；失败记 `managedAgent/create workspace lookup failed`（warn，`lookupMs`、`code`）。
  - 创建结果：`managedAgent/create result`（debug），`totalMs`、`sessionId`、`operationId`。
  - 模型查询：`managed models query received`（debug）→ 成功 `managed models query result`（debug，`groups`、`models`、`elapsedMs`）/ 失败 `managed models query failed`（warn，`elapsedMs`、`code`）。
  - 不记录任何公钥、成员标识、凭据或提示词。验证：`tests/managed-agent-backend.test.ts` 50 项通过，类型检查通过。
- 复验时按 `operationId` / `sessionId` 对齐四段日志，分别读出请求、工作区、创建、模型四阶段的 `*Ms` 与 `code`，即可定死「持续加载」卡在哪个阶段。
- 入口已存在。两端 `new_chat_options.dart` 在新对话且主机为 `HostKind.relay` 时显示 Agent 选择器。这里指账号绑定的远程主机，实际传输可为局域网直连、P2P 或中继。原生 DSH 新建不受这个选择器条件限制。先查主仓，不重复开发入口，不扩大 `remote_create_session` 工具权限。
- 排查与修改顺序。先在稳定连接下复现，再单独测重连。记录各阶段耗时、是否收到回执及脱敏错误码。仅凭 Host 出现会话记录不能确认来自手机。
  1. 对照 Android `managed_agents_state.dart` 的 `managedDraftSessionProvider`，确认工作区和连接身份就绪，检查 `managedAgent/agents` 后有没有发出 `managedAgent/create`。只有列表成功不能证明创建成功。
  2. 沿 `harness-remote-bridge.ts` → `managed-agent-gateway.ts` → `managed-agent-backend.ts`，检查有效 owner、`workspace/follow` 首帧、工作区与配置校验，确认手机收到 `sessionId`。回执未知时先核对原操作，保留 `operationId`，禁止改走原生创建或重复建会话。
  3. 已拿到 ID 时，检查带该 ID 的 `session/modelCatalog` 是否命中托管后端，分别核对 CLI 启动、模型目录返回和手机显示。仅在证据指向客户端时关联对应仓任务。不要用原生全局目录替代托管目录。
- 验收。Android 真机分别新建 CC、Codex，确认各自模型可选、首条消息有回复，重开可续聊同一会话。创建期间断线再连不重复建会话、不重发未知结果的消息。切回原生 DSH 不串模型。保留失败阶段和复测结果，自动化与实机分开登记。

### BUG-020 · 托管会话输入框功能缺口

- P1 · 插件开发 · 2026-12-16 · 基线 `8aeb071` · 关联 [ADR-002](decisions/ADR-002.md)、[TASK-013](#task-013--托管会话输入框)、[TASK-014](#task-014--托管会话文本与图片输入)、[TASK-015](#task-015--托管会话输入框其余入口)。本任务记录插件输入框接管后，DSH 原生输入框自带而插件未重做的能力。2026-12-16 实机验收后已解决其中两项，余下缺口仍待实施。

- 背景。ADR-002 让插件在 `conversation.composer` 链式插槽接管托管会话输入框。接管后原生输入框内部注册的按钮（`conversation.input.left`、`right`、`model` 等）在托管会话里不再渲染，需插件自行提供。目前只补了文本、图片、模型与思考强度。

- 已定位缺口（按影响排序）。
  - 草稿不持久化。`composer-body.ts` 用 `useState('')` 存草稿，切换会话或刷新即清空。DSH 原生输入框按会话存草稿，链式插槽的 `overlay` 设计即为了接管后原生草稿仍存活。属回退。**未解决。**
  - 排队消息看不到、改不了、删不掉。发送后仅显示「已排队」气泡，后端已实现 `session/updateQueue`（支持 remove/edit），前端未调用。属回退。**已解决（2026-12-16）**：见下方队列坞记录。
  - 插件的 @ 主机提及在托管会话里失效。`@` 来源依赖 DSH 原生编辑器的 `inputTriggers`，插件输入框是纯 `textarea`，无 mention 集成。属回退。**未解决。**
  - 非图片文件不可选且拖入被静默丢弃。按 [BUG-012](#bug-012--托管会话图片输入) 方案本轮只开放 `imagePrompts`、`fileAttachments` 保持关闭，「+」按钮的文件选择器只允许图片类型，PDF 等无法选择；提取函数只挑图片，拖入非图片文件无提示直接丢弃。与[设计](design/managed-composer.md)一致（文件引用不在范围内），非缺陷，作为已知能力缺口记录。若放开需先实现宿主附件服务回执的归属校验（见 BUG-012「未解决」）。**未解决。**
  - 输入历史、引用回复、`/` 命令、权限模式全无。原生编辑器自带，托管会话里一个都没有；设计文档将其声明为不在范围内，但用户感知是功能变少。**未解决。**
  - 图片历史回读。桌面托管会话重开历史时图片一直显示「图片加载失败」。根因：托管网关把带 `sessionId` 的 `session/attachment` 拦到托管后端，后端未实现，落到 `MANAGED_METHOD_NOT_SUPPORTED`。**已解决（2026-12-16）**：后端补 `session/attachment`，从 Host 附件服务按引用读回并以 base64 应答，契约对齐原生 `SessionAttachmentValue`，媒体类型严格限定为托管支持的四种；控制层放行 `session/attachment` 与 `session/updateQueue` 走本机托管后端，不会误发远程。

- 队列坞（2026-12-16）。用户反馈原排队呈现不符合 DSH 习惯：输入框右下角只有一个极小的「已排队」提示，暂停后的「继续发送」却藏在会话头右上角。对照 DSH 原生队列坞（`conversation.input.dock`，输入框上方整宽、每行可编辑可移除、就近恢复），重写 `composer-body.ts`：在输入框上方渲染队列坞，每行显示待发消息预览（文本，图片按张数标注），单行可移除；队列暂停时恢复按钮紧邻队列行。样式参考 DSH 队列坞的视觉（`panel-style.ts` 新增 `xcodexManagedQueueDock` / `Row` / `Preview` / `Resume` 等类）。
  - 移除走 `session/updateQueue`（`{ action: { kind: 'remove' } }`），删除后下一次 chatState 轮询清空该行，无需客户端维护本地队列状态。
  - 恢复走 `managedAgent.resumeQueue`，把「继续发送」从会话头挪到队列坞内部。
  - 验证：`tests/managed-composer-body.test.ts` 新增 4 项队列坞用例（有队列显示坞与预览、空队列隐藏、移除按钮调 `session/updateQueue` 并清空、暂停显示恢复按钮且不在头区）；`tests/managed-agent-backend.test.ts` 新增 2 项（图片字节读回、含图消息入队删除）。全量相关 6 个测试文件 177 项通过。

- 待拆分。草稿持久化、@ 主机提及、输入历史/引用/`/` 命令/权限模式仍为已知缺口，按影响排序另议。每项先写失败测试再实现。非图片文件不可选（「+」只放行图片类型，拖入静默丢弃）已按 BUG-012 方案确认为设计边界，不单独立项，放开前需先补附件回执归属校验。

- 本轮已改代码并提交（`6c3c8b8`）。保持 `.19` 未升版，生产模式重建 dist 并打包 `xagent-0.7.1-xagent.19.tgz`（SHA256 `b59afbd780dbd4bbbe18b6284b97b51a942d8653d9924e813cfd5375036df255`，397 文件，包内 dist 与工作区逐字节一致），该包同时含 [BUG-021](#bug-021--手机连接被拒绝) 诊断日志与 [BUG-022](#bug-022--原生模型目录兼容) 端点映射。覆盖安装需先卸载旧 `.19` 并重启 DSH。未推送、未打标签、未发布。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-021 · 手机连接被拒绝

- P0 · Xagent 插件 Host · 2026-12-16 · main 基线 `8aeb071` · 关联 [TASK-008](#task-008--登录与恢复)、[TASK-017](#task-017--移动端托管会话入口)。
- 现象。Android 连接 Host 时偶发 `CONNECTION_REJECTED: The Host rejected the connection.`。排查环境为 Android 1.1.2、DSH 0.3.0-rc.2、插件 .19。缺少该次 Host 拒绝分支的证据，尚不能断定和托管会话加载失败同源。
- 已核实。`server-connection.ts` 的 `handleConnectIncoming` 在三种情况下仅返回连接 ID。其一是 `server-api.ts` 的 `deviceFor` 查询抛错，其二是角色、设备 ID 或身份公钥校验失败，其三是本机固定公钥冲突且不满足轮换条件。Server 转发拒绝帧，Android `relay_transport.dart` 缺省使用上述错误，`remote_account.dart` 把该码视作终止错误。当前提示无法区分瞬时查询异常和明确拒绝。
- 分支确认（2026-12-16）。`server-connection.ts:670-712` 三条分支逐条核对，三处均发送完全相同的 `connect.rejected { connectionId }`，不携带原因码。对应日志文案分别为「account authorization」「peer identity validation」「pinned peer identity」，是区分现场的唯一线索。其中仅第一条（账号授权查询失败）可能为可恢复故障。
- 待补证据。需一次复现时的 Host 日志时间点与脱敏设备标识，才能定死命中的是哪条分支。没有该证据不得推断为可恢复故障，也不得直接改重试行为。
- 诊断日志（2026-12-16，已实现代码，随验收包重建）。`server-connection.ts` 的 `handleConnectIncoming` 增加仅用于诊断的字段，**未改变鉴权判定、拒绝帧内容与任何重试行为**：
  - 每次连接尝试先记一条 `connect.incoming received`（debug），带脱敏的 `connectionId`、`clientDeviceId` 与 ISO 时间戳，便于把手机侧报错和 Host 日志对齐。
  - 三条拒绝分支各增加 `branch` 字段：`account-authorization`、`peer-identity-validation`、`pinned-peer-identity`；成功轮换记 `pinned-peer-identity-rotated`。
  - `peer-identity-validation` 额外记录三个布尔值（`roleMismatch`、`deviceMismatch`、`keyMismatch`）与 `role`，直接指出是哪项不符。
  - `pinned-peer-identity` 额外记录 `rotatePinnedPeerKey`、`sameMembership`，以及两侧 membership 的**存在性**（不记录标识本身）。
  - 不记录任何公钥、成员标识或凭据。验证：`tests/server-connection.test.ts` 28 项通过；类型检查通过。
- 复现时请保留上述日志片段的 `at`、`connectionId` 与 `branch` 三个字段。
- 现状（2026-12-17）。用户确认手机连接被拒绝现象已解决，连接恢复正常，未再复现。诊断日志未捕获到原拒绝分支，根因未取证。当时仅在本地 .19 包实测，未发布；当时留 TODO 待发布与上线验证（后续已随 `0.7.1-xagent.19` 发布，见下条）。若再复现仍按上述日志字段取证。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。
- 排查与修改。对齐一次连接尝试的时间和脱敏关联标识，核对 Host 三条拒绝日志及查询错误码。先用隔离测试覆盖超时、服务暂不可用、撤权、身份不符和固定公钥冲突。若确认临时查询失败，评估按既有错误语义区分可恢复故障，并验证有界退避。查询未成功仍须拒绝本次接入。不得跳过鉴权、清除信任或自动替换公钥。
- 兼容与验收。若拟调整跨端错误语义或身份授权流程，先说明旧客户端行为、重试风险与回退到原拒绝逻辑的办法，确认后实施。用授权设备实测直连和中继，短暂故障恢复后可重新连接，撤权或身份不符始终拒绝且不循环重试。分别记录握手和连接后业务结果。

### BUG-022 · 原生模型目录兼容

- P0 · Xagent 插件 Host · 2026-12-16 · main 基线 `8aeb071` · 关联 [BUG-013](#bug-013--0x-harness-被误判为-legacy)、[TASK-007](#task-007--模型与会话)、[TASK-017](#task-017--移动端托管会话入口)。
- 复现。Android 连接 DSH 0.3.0-rc.2 与插件 .19，新建原生 DSH 对话时手机加载不出模型。复测前先确认桌面端有可用模型。BUG-013 的握手已通过，未覆盖原生模型 RPC。尚缺本次请求的实际错误码与返回结构。
- 已核实。Android `models_state.dart` 经 `listModels()` 请求无会话 ID 的 `session/modelCatalog`。当前插件远程桥保留旧端点，已安装的 DSH 0.3.0-rc.2 在官方 Typert 注册表中提供 `models/catalog` 和 `models/initializeDefaultModel`。旧初始化端点为 `session/initializeDefaultModel`，现场是否调用待核。切换模型仍用 `session/selectModel`。
- 根因确认（2026-12-16，核对已安装 0.3.0-rc.2 注册表）。宿主原生模型端点已迁移，插件白名单仍只认旧名，手机请求原样转发后命中已移除的方法：
  - 列模型：旧 `session/modelCatalog` 已移除，改为 `models/catalog`（`dsh-api-settings-controller/lib/typert.host.js:305`）；`dsh-api-session-controller/lib/typert.host.js` 全文只剩 `session/selectModel`(:2789)，无 `session/modelCatalog`。
  - 初始化默认模型：旧 `session/initializeDefaultModel` 已移除，改为 `models/initializeDefaultModel`（同上 :320）。
  - 切换模型：`session/selectModel` 仍保留，故能切不能列，与现象一致。
  - 桌面端正常的原因：`dsh-client-ui-model-selection/src/client/index.ts:5` 已改用 `models/catalog`。
  - 插件侧现状：`harness-remote-bridge.ts:174,179` 白名单只放行 `session/modelCatalog` 与 `session/initializeDefaultModel`。
- 修改思路。先在同一 Host 对照原生目录和手机请求，区分方法不存在、无可用凭据导致空目录、超时和解析失败。若复现接口不匹配，在插件原生分发处按宿主能力对这两个方法做固定映射，保持手机契约、现有白名单与旧宿主路径。核对参数、默认模型、分组、可路由提供商和失败项。先判定托管归属，不能把 CC、Codex 的会话请求转到全局目录，也不能用全局替换或通用转发。初始化不得因超时或权限错误盲目重试。
- 已实施（2026-12-16，未升版；重建与包见下方记录）。新旧端点签名一致（均零参数、同 `ModelCatalog` 结构），故为纯改名映射：
  - `harness-remote-bridge.ts`：新增 `hostModelEndpoint`（纯映射）与 `hostModelCallEndpoint`（按请求作用域判定）；新增 `isDshV03OrNewer` 版本门，与既有 `isDshV02OrNewer` 同风格。映射发生在 `call()` 最终 `gateway.dispatch` 之前，**位于托管归属判定之下**——总线先经 `TypertGatewaySwitch.local()` → `dispatchRpc`，托管网关在其上已认定归属，故映射不会抢占托管会话。
  - 作用域规则：仅当请求**不带** `sessionId` 且不带 `address` 时改名；带会话 ID 或子代理地址的请求保持原名，交给托管后端或旧宿主。
  - 白名单：新增 `HOST_GENERATION_MODEL_ENDPOINTS`（`models/catalog`、`models/initializeDefaultModel`），`assertAllowed` 同时放行新名，旧名保留，因此旧宿主与旧客户端都不受影响。
  - `managed-agent-gateway.ts`：`globalModelCatalog()` 同时识别 `models/catalog`，保证 0.3 下托管目录仍并入全局目录。`session/selectModel` 与 0.2.x 的会话级目录兼容逻辑未改动。
- 验证。`tests/harness-remote-bridge.test.ts` 新增 6 项：0.3 映射新名、0.2 与未知版本保持旧名、初始化端点同样映射、会话级请求不误改名、`session/selectModel` 不动、新名可被接受；以及一条桥 → 真实托管网关 → 托管后端的端到端隔离用例。回退实现后该组用例失败（2 项），恢复后通过，证明用例可捕获缺陷。`tests/managed-agent-gateway.test.ts` 补 2 条断言验证 `models/catalog` 合并。相关 5 个测试文件 149 项通过；`pnpm check` 通过。
- 重建与验收包（2026-12-16）。保持 `.19` 未升版。生产模式 `NODE_ENV=production pnpm build` 重建 `dist/index.js` 与 `dist/client.github.js`，映射（`hostModelCallEndpoint`、`models/catalog`）与全部诊断日志已核对进入 dist。`npm pack` 产出 `xagent-0.7.1-xagent.19.tgz`，首轮 SHA256 `ea0d73a6f4eb35132bb5a04bdc51cd4f7a84ea47935480845ec84d6b70ee21b2`（397 文件，解包后两个 dist 与工作区逐字节一致）；其后并入 [BUG-020](#bug-020--托管会话输入框功能缺口) 的队列坞与图片读回并二次重打，**当前有效包 SHA256 见 BUG-020 段（`b59afbd7…`）**，本段 `ea0d73a6…` 已被覆盖。覆盖安装需先卸载旧 `.19` 并重启 DSH。未推送、未打标签、未发布。
- 未覆盖。未在真实 Android 与新旧宿主上实测；托管功能开启与关闭两种 Host 组合的实机结果待验。
- 映射须同步的两处。其一，`managed-agent-gateway.ts:81` 的 `globalModelCatalog()` 只识别 `session/modelCatalog`，改端点后需同时识别 `models/catalog`，否则托管模型不再并入全局目录（当前 `managedModelCatalog` 返回空，暂无实际损失，但改动时不能漏）。其二，映射必须发生在托管归属判定之后，带 `sessionId` 的请求继续交给托管后端，只有无会话 ID 的全局请求才映射，避免串模型。
- 验收。补新旧宿主的分发测试，覆盖原生目录、默认模型初始化、托管隔离及错误透传。Android 真机连接新旧宿主，验证能列模型、切换并发送首条消息。无凭据或查询失败时应有明确状态，不无限加载。记录宿主版本、协商能力和实测结果。
- 确认（2026-12-17）。用户确认手机（Android）原生 DSH 会话模型列表已正常，缺陷关闭，见 [DONE](../DONE.md#bug-022--原生模型目录兼容)。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-023 · 手机图片块 name 字段被拒

- P0 · Xagent 插件 Host · 2026-12-16 · main 基线 `8aeb071`（本地 .19 改动之上）· 关联 [BUG-012](#bug-012--托管会话图片输入)、[TASK-014](#task-014--托管会话文本与图片输入)。
- 现象。手机在桌面托管的 Claude Code、Codex 会话里发图失败、纯文字正常；桌面自己发的图手机又看得到。定位与桌面分析一致：手机内联图片块除 `type`/`mediaType`/`data` 外还带一个 `name`（文件名），托管主机 `managed-agent-backend.ts` 的 `promptBlockSchema` image 臂为 `.strict()`，多一个未知字段即按 ZodError 整体拒收，回执泛化为 `Invalid managed Agent request.`。桌面输入框（`client/managed-composer/composer-images.ts` 的 `readImageBlock`）只产出三字段干净块，故桌面发图正常；协议文档 `protocol.md`「与原生 DSH 手机端一致」本就描述会带 `name` 的原生手机，是托管主机单方面偏严。
- 修改（2026-12-16）。image 臂放宽为 `name: z.string().min(1).max(512).optional()`，`admitImages` 把校验通过的 `name` 透传给宿主附件服务 `saveImages`。`ManagedImageStore.saveImages` 与 `ManagedImageReference` 本就预留 `name?: string`，文件名落在持久引用上供历史展示，不进模型；会话事件仍是 `{ type: 'image', attachment: { attachmentId, mediaType, bytes, width, height, name? } }`，不写图片字节。其他未知字段仍被严格模式拒绝。改动集中在 `managed-agent-backend.ts:22`（schema）与 `:399`（透传）。
- 验证。`tests/managed-agent-backend.test.ts` 新增 1 项：带 `name` 的图片块被接受、模型收到不含 `name` 的三字段块、持久引用保留 `name`、另一未知字段 `width` 仍被拒（`Invalid managed Agent request.`）。相关 1 文件 53 项通过，`pnpm check` 通过。Node v26.8.1 下全量套件 955 通过、29 失败，失败均为沙箱禁监听本地端口的 `EPERM listen` 与本机已移除 `--experimental-transform-types`，非本改动引入（同一基线复跑同样失败）。
- 重建。保持 `.19` 未升版，生产模式 `pnpm build` 重建 `dist/index.js`（schema 放宽与 name 透传已核对进入 bundle），`dist/client.github.js` 不受影响。`pnpm pack` 产出 `xagent-0.7.1-xagent.19.tgz`（`packages/plugin/` 下，SHA256 `56ecf09c95ea071a643cae1a8213f09aed5a6241f6ac24a0bb0fba20f7750ded`，解包后两个 dist 与工作区逐字节一致），只用于本机覆盖安装验证：未提交、未打标签、未发布，`.tgz` 不进版本库。覆盖安装需先卸载旧 `.19` 并重启 DSH。
- 未覆盖。未在真实手机与桌面实机复现失败、亦未实测发图成功，需真机验收。桌面分析标为「未确认原生引擎是否使用 name 字段」一项，已核实：原生 DSH 历史展示读取 `name`（`ds-harness-remote/.../event-reducer.ts:744`），托管链路不消费但保留该字段不产生副作用。
- 验收。手机连接桌面托管 Host，在 Claude Code 与 Codex 会话分别发图，确认消息送达、模型可见图片、历史重开图片读回正常、文件名不出现在模型输入。桌面自发的图手机仍可看到（回归）。纯文字、忙时排队、含图队列移除不受影响。记录手机型号与系统、插件版本。
- 真机验证（2026-12-16）。覆盖安装含本改动的 .19 后，手机在托管会话发图已恢复（用户口头确认），BUG-023 核心缺陷消除。桌面看到所发图片、模型确认看图、历史读回与文件名不进模型输入仍待验证；同批观察到的桌面侧边栏不刷新问题登记为 [BUG-025](#bug-025--手机消息后桌面会话列表不刷新)。
- 确认（2026-12-17）。用户确认手机在桌面托管的 Claude Code、Codex 会话发图均已恢复正常，核心缺陷消除。桌面看图与历史读回未单独反馈，随发布上线验证确认。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-025 · 手机消息后桌面会话列表不刷新

- P1 · DSH 桌面会话列表（控制器与宿主）· 2026-12-16 · main 基线 `729ae80` · 关联 [BUG-023](#bug-023--手机图片块-name-字段被拒)、[BUG-021](#bug-021--手机连接被拒绝)。
- 现象（BUG-023 修复装机后用户反馈，覆盖安装的是仅放宽图片块 schema 的 .19）。① 手机在托管会话发消息（纯文字同样如此），桌面会话列表不显示该会话"正在生成"，生成结束也没有"未读"提示；② 桌面会话列表时间不更新，手机发消息后仍停留在上一次电脑端交互的时间（"1 小时 / 1 天"）；③ 手机时不时断连——经用户决定按既有 [BUG-021](#bug-021--手机连接被拒绝) 单独跟进，不并入本项。
- 排查范围。托管数据面本身是齐的：手机 prompt 进入后 managed store 每次事件都顶 `updatedAt`（`managed-session-store/index.ts:263`），`summary()` 投影含 `running`（busy 判定）与 `sessionListMetadata.lastPromptAt`（`managed-agent-backend.ts:283-289`），推送时序正确（`busy.add` 在 `append user/message` 之前）。问题在托管网关到原生控制器之间的远端事件面，对照 Xagent `node_modules` 中实际安装的 `@deepseek-ai/dsh-api-session-controller` 0.2.2-rc.1 核实。
- 根因（分三段，均已对照 bundle 源码核实）。**时间戳**：控制器列表突变 `applyMutation`（`client.js:3638`）五分支中只有 `activity` 分支（:3663）更新行 `updatedAt`，且仅当 `mutation.updatedAt > summary.updatedAt`。而托管网关 `managed-agent-gateway.ts` 的 `subscribeCatalog` 回调（:186-196）只发 `added` / `removed` / `status`，**从未发 `activity`**，全仓唯一发该事件的是 `codex/virtual-live.ts:306`（虚拟 Live 路径，非托管主链路）。`upsert` / `placeholder` 分支（`added` 对已存在会话走的路径）从不改 `updatedAt`，故手机消息到达后宿主列表行 `updatedAt` 无更新来源，停在最后一次电脑端交互触发的列表拉取。**"正在生成"**：网关已在发 `status`（`managed-agent-gateway.ts:193`），原生控制器订阅并消费（`client.js:4288` → `handleSessionStatus` → `status` 分支改 `running`/`agentAvailable`/`blank`），Android 客户端同样消费。事件不缺、消费端在，若桌面实际仍不显示"生成中"，断点在事件未到达侧边栏或该会话未先行登记（`added` 未覆盖），需桌面现场取证，不能按"缺事件"修。**"未读"**：控制器 summary 结构无 unread/badge/seen 字段，`applyMutation` 无产生未读状态的突变分支，桌面侧边栏包亦未见未读渲染面（核实到 `dsh-client-ui-sidebar/lib/client.js` 仅有品牌徽标，无会话未读角标）。另一 agent 交叉排查指认触发源为「托管会话的 turn 不走原生控制器，不触发原生 turn/end 计数」，与"控制器无未读概念"两种说法都指向"托管侧未产生未读信号"，但 turn/end 计数入口尚未在本仓或已装包中独立核实，待取证。
- 未核实项。桌面 App 实际运行的控制器版本未独立比对（以 Xagent `node_modules` 所装 0.2.2-rc.1 为准）。"生成中不刷新"：修正版下经用户实测曾显示，回退真首版后未显示，版本对照已澄清（见回退验证段），首版下生成中不出现的机制（手机消息是否触发托管 turn）待取证。未读角标的原生计数入口未定位。已排除 BUG-023 改动本身引入：dist 仅图片块 schema 臂 6 行差异，纯文本不经过该路径，桌面 UI 端 `client.github.js` 未动。
- 交叉核对（2026-12-17，另一 agent）。独立定位到同一根因——网关漏发 `api-session/activity` 致桌面时间戳不更新——与上述核实一致。其"修法归属桌面仓、不属于本仓"的说法有误：`managed-agent-gateway.ts` 在 `packages/plugin/src/` 下，本仓（Xagent）即维护 DSH 桌面插件，修法落本仓可直接实施，无需对方建单。
- 方案（2026-12-17 选定）。**时间戳**：本仓 `managed-agent-gateway.ts` 在 `$events` 回调推送 `added` / `status` 的同一处补推 `api-session/activity`（带 `Date.now()`），与 `codex/virtual-live.ts:306` 同法，先写失败测试（断言目录变更后发出 activity）再实现。**生成中**：不按"缺事件"修，断点待桌面现场取证（status 是否到达、会话是否已登记）后再定，归下一批。**未读**：跨端接口，归属待定，由用户在「本仓补发 turn/end 一类事件」与「立项归宿主层（DSH 仓）」之间拍板；拍板前先定位未读计数的原生入口。
- 实施（2026-12-17，时间戳项）。`managed-agent-gateway.ts` 的 `$events` 回调补推 `api-session/activity`，携带 `summary.updatedAt`。验证：`managed-agent-gateway.test.ts` 12 项通过；`managed-*` + `control-runtime` 共 259 项、257 通过，2 失败为 Node 26 子进程超时（BUG-018 已登记环境问题）。
- 装机反馈与修正（2026-12-17）。用户覆盖安装后实测：**"生成中"已正常显示**（status 随每次目录变更重发，会话先登记再消费，符合预期），未读仍无（归下一批），但时间戳刷错了对象——"不是我在哪一个对话聊天就更新哪一个"。对照原生 DSH 实现（`dsh-api-session-controller/lib/types/index.js:323-327`）：原生只在会话收到 `user/message` 时给那一个会话发 `api-session/activity`，时间用**该消息自身的 `event.time`**；而首版修复在每次目录变更（任何事件：回复、工具、轮次结束）时给目录里**每个**托管会话都发 activity，且携带 `store.updatedAt`——托管 store 的 `updatedAt` 跟随最后一条任意类型事件（回复时间晚于消息时间），导致正在聊的会话被反复用漂移值覆盖，兄弟会话的旧时间戳也被误刷。**修正**：网关按会话跟踪 `sessionListMetadata.lastPromptAt`（最后一条用户消息时间，`managed-agent-backend.ts:289` 已投影），只有它推进时才给那一个会话发 activity，时间用消息自身时间；assistant 回复、工具事件、兄弟会话写入一律不发。回归测试重写为五个断言：空会话不发、手机消息发一次且用消息时间、回复/工具事件不触发、第二条消息用自己的时间、兄弟会话不受污染。验证：`managed-agent-gateway.test.ts` 12 项通过；259 项 257 通过（同 2 项 Node 26 环境问题）；`tsc` 通过，生产构建核对入包。覆盖安装包 SHA256 见提交记录，待重新装机实测。
- 回退验证（2026-12-17，真首版 `d11bc052`/指纹 `9ded448f` 已装、DSH 已重启）。**侧边栏空白消除**：之前消失的 CC/Codex 会话全部回来，新建的也正常显示。坐实侧边栏空白是修正版（`6d5ff54`，指纹 `e5de70d7`）引入、回退首版即恢复。空白的具体机制仍未解释（两版 `$events` 的 `added`/`status` 推送字节相同，差异仅在 activity 发射条件，而 activity 不参与建行），待取证。**版本对照澄清**：此前一轮"生成中已正常显示"的反馈装的是修正版（`e5de70d7`，即侧边栏空白那轮），不是首版——本轮真首版下"正在生成"未显示，并非同一 bundle 自相矛盾，而是版本不同。生成中显示与否还取决于观察时点（生成期间 vs 已结束，status 随每次目录变更重发 running 值，turn 结束后即为 false）。**当前首版下时间戳修复已随回退撤掉**——首版的 activity 是无条件广播（`d1606a2` 引入），修正版改为按 `lastPromptAt` 推进才发（`6d5ff54`）；但时间不更新是比 `d1606a2` 更早的缺陷（网关从未发 activity），首版/修正版都不修时间戳。原 BUG-025 症状①②在真首版下复现：手机发送后桌面侧边栏**时间未更新、"正在生成"未显示、未读未显示**（症状③空白已随回退恢复）。待取证：手机消息在托管 store 是否落为 user/message 事件并触发 turn（决定"生成中"是未出现还是观察时已结束）。
- **版本归属再质疑（2026-12-17，用户复装后反馈）**。用户自认"装了修正版，还是不行"，报告侧边栏空白、手机同步发送失效、codex 慢全部复现。但**安装位 bundle 指纹核实为 `9ded448f`（首版），不是修正版的 `e5de70d7`**——两个包文件名同为 `xagent-0.7.1-xagent.19.tgz`、未升版，用户按名字无法区分实际装到哪一版。此反馈与上一轮"真首版回退后侧边栏恢复、手机同步发送正常"**直接矛盾**：同为 `9ded448f` 的 bundle，一轮正常、一轮空白失效。据此**降级"修正版引入空白/手机失效"的结论为未证实**——要么上一轮的"恢复"当时并未真正装入首版（DSH 缓存了旧修正版 bundle，或装了同名错包），要么本轮复装同样装到了非首版，要么两次间存在环境差异（store 数据增长、DSH 状态）。根因是两版 tgz 同名，版本归属只能靠 SHA256/指纹区分，不能靠文件名或用户记忆。**待办**：装包时强制核对 SHA256；两版改不同文件名（如 `xagent-0.7.1-xagent.19-first.tgz` / `...-fixed.tgz`）消除混淆；在确认实际装入的 bundle 后再重新做首版 vs 修正版对照。当前空白/手机失效是否首版固有，尚无有效证据。
- 发布状态。最终修复已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-026 · 托管会话模型目录加载缓慢

- P2 · Xagent 插件 Host · 2026-12-17 · main 基线 `6d5ff54` · 关联 [BUG-025](#bug-025--手机消息后桌面会话列表不刷新)、[TASK-017](#task-017--移动端托管会话入口)、[BUG-022](#bug-022--原生模型目录兼容)。
- 现象。桌面 DSH 创建 CC/Codex 托管会话时模型目录加载明显变慢；此前无此现象。与侧边栏回归同批观察，可能同源也可能独立，待区分。
- **版本澄清（2026-12-17）**。用户自认回退首版后模型加载慢仍复现，但当时安装位指纹核实为修正版 `e5de70d7`（见 BUG-025 版本核实段），那轮"回退后仍慢"**不是有效对照**。同轮完成真首版对照（指纹 `9ded448f` 已装、重启）：**模型加载慢在首版上仍复现，且范围收窄为仅 codex 慢、cc 正常**，据此排除修正版 activity 改动是模型慢的根因——模型慢是独立缺陷，首版即有。用户后续自认复装"修正版"后 codex 仍慢、cc 正常，安装位指纹核实仍为 `9ded448f`（首版，见 BUG-025「版本归属再质疑」段），两轮结论一致：**模型慢与插件版本无关，codex 固有**。此前"cc 也慢"的反馈是修正版观察，可能与侧边栏空白同批的 `$events` 流阻塞有关；首版下 cc 正常。
- 取证方向。① codex 目录链路：`managedModelCatalog` → `codex-adapter` 的 `models(session)`（`managed-agent-backend.ts:835`），codex 须拉起 `codex app-server` 进程查询目录，进程冷启动是头号嫌疑；用户 `~/.codex/config.toml` 的 `model_catalog_json` 指向 magpie 本地路由（83 条多厂商模型，BUG-019 现象二已调查），目录体量大可能进一步拖慢。cc 走 SDK 内建模型列表，无需外部进程，首版下加载正常，佐证瓶颈在 codex 侧进程/目录而非公共 catalog。② 先记录一次 codex 模型目录加载的 `elapsedMs` 分布，区分 CLI 进程冷启动、目录查询耗时和托管合并（`mergeModels`），再定修法（缓存目录、预热进程或缩短超时）。③ 需现场日志定因，不得凭代码推断。
- 实施（2026-12-18，随 [TASK-017](#task-017--移动端托管会话入口) 二轮修复一并落地）。`managed-agent-backend.ts` 增加按 `(ownerId, hostId, agentId, workspacePath, profileId, ownerFingerprint)` 严格隔离的 5 分钟模型目录缓存与 single-flight 去重（`refresh: true` 绕过，失败与空目录不缓存），同一工作区/配置下后续新建会话读取模型即时命中缓存并在后台预热连接；`claude-adapter.ts` 同步补单连接 30s 模型缓存。已验证缓存命中不等待冷启、跨工作区/跨账号不共享、刷新绕过缓存；真实 Codex 首次冷启 `elapsedMs` 实测与真机验收待装机复测（包 SHA-256 `39fb3d32…`）。
- 验收。新建 CC/Codex 托管会话，模型目录在可感知时间内（与原生会话同量级）返回并可切换；加载慢有明确原因与消除记录，不无限转圈。
- 发布状态。2026-12-22 已随本地 `.19` 包（SHA-256 `a747b4ef…`）真机验收通过并关闭至 [DONE](../DONE.md#bug-026--托管会话模型目录加载缓慢)；已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。

### BUG-027 · 手机同步与发送失效

- P0 · Xagent 插件 Host · 2026-12-17 · main 基线 `6d5ff54` · 关联 [BUG-025](#bug-025--手机消息后桌面会话列表不刷新)、[BUG-021](#bug-021--手机连接被拒绝)、[TASK-017](#task-017--移动端托管会话入口)。
- 现象。手机已连上服务器（连接不报错），但同步不了信息、消息也发送不出去。与桌面侧边栏空白同批出现。
- 版本澄清（2026-12-17）。安装位指纹核实，用户自认的"首版回退"实为修正版 `e5de70d7`（两版包同名未升版，详见 BUG-025 版本核实段）。本现象目前仅在修正版上确认，是否首版即有未定。
- 嫌疑路径（未证实）。托管消息下行依赖 `$events` 流：`mapStream` 的回调链在 `catch` 中执行 `lifetime.abort()` + `queue.close()`，流一旦被杀死，手机既收不到托管会话的消息同步，上行发送的投递回执也无从到达。`backend.catalog()` 每会话 `records()` 全量读事件页，96 会话下若单次刷新超时或抛错，整条流静默关闭，与"连接还在但同步与发送都断"的表现吻合。另一候选是 `store.subscribe` 高频触发 `refresh` 串行链，前一次 `catalog` 未返回时后续变更被排队，流表现为停滞。两者都指向 catalog 重算，而非鉴权或连接层（BUG-021 的拒绝分支已另有诊断日志，本次连接未被拒）。
- 回退验证（2026-12-17，真首版 `d11bc052`/指纹 `9ded448f` 已装、DSH 已重启）。**手机同步与发送恢复正常**，托管会话消息双向同步可用。坐实手机断连是修正版（`6d5ff54`）引入、回退首版即恢复。嫌疑路径中 `$events` 流被 catalog 阻塞/静默关闭的假设得到间接支持，但具体是 `catch` 中的 `queue.close()` 还是 `store.subscribe` 高频串行链，未单独证实。对照实验完成：修正版断连、首版恢复。
- **版本归属再质疑（2026-12-17）**。用户复装自认的"修正版"后手机同步发送再次失效，但安装位指纹核实仍为 `9ded448f`（首版），与上一轮"真首版下同步发送正常"矛盾。见 BUG-025「版本归属再质疑」段：两版 tgz 同名未升版，版本归属只能靠 SHA256 区分。**"修正版引入手机断连"的结论降级为未证实**，首版是否固有该缺陷尚无有效对照证据。待办同 BUG-025：装包强制核对 SHA256、两版改不同文件名，再重新对照。
- 最新观测（2026-12-17）。用户反馈**手机同步与发送已恢复正常，未再复现失效**。结合回退验证段，症状随首版装机消失。但因两版 tgz 同名、对照期间多次误装，**根因尚未钉死**——无法确定是「修正版引入、首版本无此缺陷」还是「版本混淆期 DSH 缓存/同名错装所致、首版本也会间歇出现」。现象消失不等于机制已解释。留 TODO 观察：若后续首版下再现手机同步/发送失效，回到嫌疑路径（`$events` 流 `catch` 静默关闭）取证；持续不复现则按观察期后关闭。
- 确认（2026-12-17）。用户再次确认手机同步与发送已恢复，信息可正常同步、消息可正常发出。根因未钉死，当时留观察、待发布与上线验证。
- 发布状态。BUG-027 已于 2026-12-17 因现象消失关闭至 [DONE](../DONE.md#bug-027--手机同步与发送失效)（根因未钉死、无独立代码改动）；关联 `$events` 增量与容错修复（见 [TASK-017](#task-017--移动端托管会话入口)）已随 `0.7.1-xagent.19`（`72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`）发布（正式 Release 附件重装复验未单独登记）。
- 验收。手机连接桌面 Host 后，托管会话消息双向同步恢复正常：手机发消息桌面可见、桌面回复手机可见，发送有回执不悬挂；首版与修正版的对照结论登记。

### BUG-028 · 手机开的托管对话桌面无法审批

- P1 · Xagent 插件 Host · 2026-12-22 · main 基线 `17b8961` · 复发缺陷 · 回链审批 cancel 广播 owner 过滤历史修复 `1600197`。关联 [TASK-017](#task-017--移动端托管会话入口)、[BUG-020](#bug-020--托管会话输入框功能缺口)、[BUG-025](#bug-025--手机消息后桌面会话列表不刷新)。
- 现象。手机端新建 Claude Code 托管会话，运行中发起工具调用时，手机端出现审批框（允许/拒绝），**电脑端（桌面 DSH 插件）看不到同一审批框**——审批只能在手机完成。此前出现过的审批 owner 过滤问题再次复现。
- 根因（2026-12-22 单测复现）。原「桌面与手机的会话归属漂移」推断不成立：手机和桌面创建的托管会话都由 Host 插件同一个 `principal()` 记录归属，不存在两套身份。实际机制是**桌面的 `$events` 在 Host 完成服务端授权之前打开**（授权在启动后异步恢复），队列记录的 owner 为空；`publishApproval` 与 `$events/result` 的 cancel 广播遇到空 owner 一律关闭队列，而 `managed-agent-gateway.ts` 的合并流在托管事件源结束后不会重开，外层原生事件流仍然存活，DSH 不会重连。桌面因此在这次 `$events` 的生命周期内静默丢失全部托管审批；手机的 `$events` 在授权之后才打开，所以能收到。该缺陷不限于手机创建的会话，只是这个场景下用户会同时看两端。
- 修复。新增 `ownedQueues`（`packages/plugin/src/managed-agent-backend.ts`），审批广播与 cancel 广播共用：owner 为空的队列在首个身份出现后绑定它；已绑定且与当前身份不一致的队列仍然关闭，账号切换隔离不变。
- 证据。`packages/plugin/tests/managed-agent-backend.test.ts` 新增用例：授权前打开的 `$events` 能收到 `approval/request` 与随后的 cancel，切换账号后关闭。去掉修复时该用例失败（收到流结束而不是审批帧）。`managed-agent-backend`、`managed-agent-gateway`、`harness-remote-bridge` 套件通过。
- 影响版本。owner 为空即关闭队列的逻辑自首个提交（`bdf81d0`，2026-11-21）起存在，`.19` 之前已发布版本和修复前的 `.19` 本地包都受影响。
- 漏检原因。已有用例只断言切换账号后不泄露缓存审批，没有用例断言事件流能收到审批，授权前打开的事件流因此没有覆盖；网关合并流在托管事件源结束后的行为也没有测试。
- 本地验收包（2026-12-22）。保持 `.19` 未升版，生产模式 `pnpm build` 后 `pnpm pack` 覆盖 `packages/plugin/xagent-0.7.1-xagent.19.tgz`，SHA-256 `eca0f0c96c4fa2b8231be0ad6640f8c9a8c4326c01f0914143ff51da1257aeb0`，397 个文件，包内 `index.js`、`client.github.js` 与工作区 dist 逐字节一致，`ownedQueues` 已核对进入包内。未升版、未发布，`.tgz` 不入库。同版本号覆盖包，安装前先卸载旧 `.19` 并重启 DSH。
- 验收（2026-12-22）。用户随上述本地包真机验收通过，手机新建 CC 托管会话触发工具审批时桌面可以审批，关闭本项。2026-12-22 验收时 `.19` 尚未正式发布，修复后续已随 `0.7.1-xagent.19` 发布，见下条。
- 发布状态。已随 `0.7.1-xagent.19` 正式发布：2026-12-23 打标 `72aebc1`，2026-12-24 公开 GitHub Release `xagent-0.7.1-xagent.19`（正式 Release 附件重装复验未单独登记）。
- 防回归。`$events/result` 应答后的 cancel 广播与审批请求共用 `ownedQueues`，修改时两条路径必须同时核对。

### BUG-029 · 电脑端新建的托管对话手机偶尔无法审批

- P2 · Xagent 插件 Host · 2026-12-22 · main 基线 `8d6ee06` · 间歇性，未找到稳定复现条件 · 留观察。关联 [BUG-028](#bug-028--手机开的托管对话桌面无法审批)、[TASK-017](#task-017--移动端托管会话入口)。
- 现象。用户在电脑端新建 Claude Code 托管对话并触发工具审批时，手机端一次出现无法审批，随后自行消失，未能复现。当时手机上的具体表现（未出现审批框、出现后点击无反应、或出现后立即消失）未记录，电脑端同一时刻的显示也未记录。
- 已排除（只读核对）。电脑端与手机端创建的托管会话走同一个 `managedAgent/create`，审批广播与 `$events/result` 应答路径不按会话来源区分；手机端客户端解析审批请求和提交应答的代码同样没有按来源区分的分支。
- 嫌疑机制（未证实）。DSH 客户端收到不接管的 `approval/request` 时会自动应答 `{kind: 'next'}`，而 `managed-agent-backend.ts` 的 `$events/result` 把「允许一次」「取消」以外的所有应答都按 `reject-once` 处理，随后清除审批并广播 cancel。若电脑端客户端在会话已打开时回 `next`，工具会被立即拒绝，手机端的审批框来不及操作。BUG-028 修复前电脑端授权前打开的事件流收不到审批，不存在这条路径，因此该问题只可能在 `f3ea63a` 之后出现。未能从 DSH 打包代码确认电脑端在会话已打开时是接管还是回 `next`。
- 下次出现时取证。① 电脑上该次工具调用是否立即显示被拒绝，电脑上是否出现审批框；② 手机上是未出现审批框、出现后点击无反应，还是出现后立即消失，有报错则记录文字；③ 当时电脑端是否正打开该会话。①为「立即被拒绝且无审批框」即支持上述嫌疑；②为「点击无反应」则问题在手机提交应答一步，需另行排查。
- 当前不修改代码，不写测试。Xagent 目前不记录审批由谁以何种结果应答，本机也没有可用的审批日志。后续独立运行时迁移在 P1/P2 设计审批路由时需一并覆盖此场景并补充回归（见 [TASK-030](#task-030--独立-xagent-runtime-可行性验证)）。

### TASK-030 · 独立 Xagent Runtime 可行性验证

- P0 · 范围：仅 Xagent（本地独立运行时原型验证，不涉移动端与服务端发版）· 2026-12-24 · 插件代码基线 `f2165d0` · 关联 [ADR-004](decisions/ADR-004.md)、[独立运行时设计](design/xagent-runtime.md)、[ADR-001](decisions/ADR-001.md)、[BUG-029](#bug-029--电脑端新建的托管对话手机偶尔无法审批)。
- **目标与非目标**。在不修改插件正式业务代码、不破坏现行 `.19` 包与移动端 `v1` 协议的前提下，按 **P0-A → P0-B → P0-C** 三步低成本渐进验证基于上游 Orca / `orcad` 构建独立本地守护进程 `xagent-runtime` 的可行性，作为进入 P1–P6 架构迁移（见[分阶段路线](design/xagent-runtime.md#分阶段实施路线)）的技术准入前提。非目标：本任务不实施插件内下载 UI、不改动 `ManagedAgentBackend` 现行装配、不发布新插件版本，完成前保持 [ADR-004](decisions/ADR-004.md) 为草案状态。
- **已确认事实（代码与产物静态只读核对，尚未启动任何进程）**。
  1. 插件装配、退出切面与现行 SDK 打包现状：[插件 activate](../packages/plugin/src/index.ts) 装配托管后端，通过 `hostImageStore(ctx.get('attachments', false))` 使用宿主附件服务；退出时调用 [ManagedAgentBackend.close](../packages/plugin/src/managed-agent-backend.ts) 触发 `orchestration.cancelAll()` 与 `runtime.closeAll()`。此外，现行插件构建脚本未将 `@anthropic-ai/claude-agent-sdk@0.3.319` 设为 `external`，`packages/plugin/dist/index.js` 与上游 `orcad-server.js` 均已将其打包入内；该包声明 `SEE LICENSE IN README.md` 并指向 Anthropic Commercial Terms of Service（**非 MIT**），属于 `.19` 现存合规风险，并非新方案独有。
  2. 产物结构、纯 Node 门槛与跨平台原生矩阵：静态核对本机安装包内 `orcad-template`（`1.4.322`，提交 `c5ec58c36a`）确认，`orcad.js` 运行于纯 Node（不依赖 Electron），但硬性校验 **Node.js `>=24.16`（24.x）或 `>=26.1`**，且要求通过 `.runtime-node` 哈希匹配的 `../runtimes/node-<hash>/bin/node`（或 `node.exe`）启动（模板目录自身不带该 Node 二进制）。`targets/` 覆盖 9 个目标（`darwin-{arm64,x64}`、`linux-{x64,arm64}-{glibc,musl}`、`linux-x64-glibc217`、`win32-{x64,arm64}`）：Unix 含 `orca-provider-exec`（Linux glibc 另含 `orca-terminal-host`）、`node-pty`、`@parcel/watcher`；Windows 含 `orca.exe`、`windows-{registry,process-tree,security}.node`、`node-pty`、`@parcel/watcher`。
  3. 流式传输与网络暴露机制已定位：上游内置 Unix Socket RPC（`0600`，逐行 JSON + `authToken`），但当前版本写死 `allowStreaming = false` 且流式分支仅匹配 `browser.screencast`；`agentSession.subscribe` / `subscribeAvailability` 直接走 Unix Socket 会被拒绝（`method_not_supported: requires a streaming transport`），现成流式能力仅走 WebSocket（需完成 Orca 设备配对与 E2EE 握手）。WebSocket 默认绑 `127.0.0.1:6768`，但在存在网络配对设备记录、`--mobile-pairing` 或放宽请求时会**运行期自动扩绑至 `0.0.0.0`**，唯有显式传入 `--bind` 才能锁死绑定地址（支持 `--bind --port --no-pairing --refuse-public --allow-public --mobile-pairing --grant-desktop-control --project-root`）。
  4. 数据目录隔离、系统服务标识与外部连接：环境变量 `ORCA_USER_DATA` 指定数据根目录（默认 `$XDG_DATA_HOME/Orca` 或 `~/.orca`），启动自检并收紧至 `0700`（收紧失败直接拒绝启动），`orcad.lock`、`orca-runtime.json`（含 `transports` 与 `authToken`）、`pty-host-v2.sock` 均落于该目录内。macOS `launchd` 任务 label 形如 `com.stablyai.orca.terminal.<userDataPath哈希>.v75`（按目录隔离，不与 `Orca.app` 撞名），但 `AssociatedBundleIdentifiers` 为 `com.stablyai.orca`，系统登录项会显示为「Orca」（列为 P3 体验与标识治理项）。产物内置 PostHog / Sentry 遥测（支持 `ORCA_TELEMETRY_DISABLED`）及 `*.onorca.dev`、`orca.dev`（relay / push / login / share / connector）连接代码。
  5. 会话恢复参数与三个版本基线差异：静态核对 `AttachParams`（`agentSession.ensure` / `create`）schema 确认，`envelope` 原生支持 `{sessionId, clientOperationId, expectedRuntimeFence, payloadFingerprint(sha256)}`；`providerHandle` 对 Codex 为 `{kind: "codex", threadId}`，对 Claude 为 `{kind: "claude", sessionId, leafUuid: string | null}`（`leafUuid` 可为 `null`，有利于仅存 `providerSessionId` 的旧会话续接）。当前存在三个上游提交——本机安装包模板 `1.4.322` / `c5ec58c36a`、本地源码树候选 `ee58ac25ed`、[EXTRACTION.md](../packages/plugin/src/managed-agents/EXTRACTION.md) 早期提取基线 `81c1f25`；P0-A 实测绑定 `c5ec58c36a`，P0-C 须与锁定源码提交重新对齐并复跑。
- **P0-A 本机隔离实测记录（2026-12-24，`darwin-arm64`，基于 `1.4.322` / `c5ec58c36a`，环境已清理）**。
  - **运行底座与原生模块装载通过**：使用 `Orca.app` 内置同版本纯 Node `v24.22.3`（ABI `137`，自带 `node:sqlite 3.54.1`，无 Electron 依赖），在临时隔离目录裁剪全部 244 个 `out/mobile-web/*` 文件并将模板内默认 `0644` 的 `orca-provider-exec`、`spawn-helper`、`journal-file-lock` 设为 `0755` 后，`node-pty` 与 `@parcel/watcher` 装载正常，无头服务 `<1s` 就绪。
  - **并行共存、锁、鉴权与脱离父进程存活通过**：本机 `Orca.app` 桌面端保持运行期间，并行拉起两个隔离实例（注入隔离 `HOME`、`ORCA_USER_DATA`、`ORCA_TELEMETRY_DISABLED=1`、`ORCA_DIAGNOSTICS_DISABLED=1`、`ORCA_HEADLESS_SECRET_STORE=plaintext` 及 `--bind 127.0.0.1 --port 0 --no-pairing --refuse-public`），桌面端 PID 与状态全程不受影响。数据目录自动收紧为 `0700`，`orca-runtime.json` 与 Unix Socket 均为 `0600`；同目录重复启动被锁立即拒绝（退出码 `78`）；缺省令牌与跨实例令牌均返回 `unauthorized`，未知方法返回 `method_not_found`。由短生命周期启动进程以 `start_new_session` 拉起后父进程退出，守护进程继续存活并正常响应；发 `SIGTERM` 后干净退出并自动移除 `.sock` 与 `orca-runtime.json`，无残留进程，临时目录已彻底删除。
  - **流式承载二选一结论（候选 A 4 处单行补丁实测通过）**：未修改产物在 `0600` Unix Socket 上调用单次 `agentSession.agents` 成功返回 26 种结构化 Agent，但流式 `agentSession.subscribeAvailability` 实测报错 `method_not_supported`；回环 WebSocket 裸连返回 `404` 且强依赖设备配对与 E2EE 握手。对副本施加 **4 处单行最小补丁**（开启 Unix Socket `allowStreaming`、移除帧分发对 `"browser.screencast"` 的限制、`handleStreamingMessage` 放行 `this.streamingMethods` 集合、`createOrcadRuntimeRpcServer` 设 `enableWebSocket: false`）后，`orca-runtime.json` 仅暴露单一 `0600` Unix Socket，实测 `agentSession.subscribeAvailability` 实时返回流式帧（正确识别本机 `claude` 与 `codex` 均为 `available`），`agentSession.subscribe` 越过传输门禁触发 `StructuredAgentSessionHost` 惰性初始化并进入会话记录检查（`recordMissing`），随后 `agentSession.subscribeStatus` 亦成功返回流式 `snapshot` 帧。
  - **实测新发现的 3 项隔离与静默缺口（须纳入 P1 最小补丁与 P0-C 自构建验证）**：
    1. **`$HOME` 全局 Hook 与凭据目录写入**：在隔离 `HOME` 中捕获到 `orcad` 启动时自动写入 `$HOME/.codex/{config.toml,hooks.json}`、`$HOME/.gemini/config/hooks.json`、`$HOME/.gemini/antigravity-cli/settings.json`、`$HOME/.hermes/*` 与 `$HOME/.orca/agent-hooks/*`（并额外开启一个 `127.0.0.1:<随机端口>` 内部 Hook 监听）；非临时路径下 `orcadCredentialRoot` 仍指向 `$HOME/.orca` 并探测系统钥匙串 `orca-headless-secret-store`。正式包装补丁必须彻底关闭全局 TUI Hook 自动安装器及其回环端口，并将凭据键目录锚定至 `ORCA_USER_DATA`。
    2. **浏览器 Sidecar 自动初始化**：启动时默认创建 `browser-sidecar-profile` 并尝试拉起 Electron 浏览器 Sidecar，最小包补丁须默认禁用。
    3. **启动期 `:443` HTTPS 外连根因已查明**：`lsof -nP -p <pid>` 确认全程零 `0.0.0.0` / `::` 监听；经 `NODE_OPTIONS --require` 拦截网络调用栈核实，启动期唯一的 `:443` 请求为 `AgentStateRulesLiveUpdater`（`startAgentStateRulesLiveUpdates`）请求 `https://github.com/stablyai/orca/releases/download/agent-state-rules-engine-1-next/agent-state-rules.json`（并非 CLI 版本检查），P1 最小补丁关闭该热更新器即可消除启动外连。
- **P0-B1 真实业务闭环实测记录（2026-12-25，`darwin-arm64`，Claude Code `2.1.358` + Codex `0.171.0`，隔离 `HOME` 下真实 CLI 配置 SHA-256 前后 100% 一致，环境已清理）**。
  - **多轮对话与真实流式输出通过**：在 `0600` Unix Socket `agentSession.subscribe` 流上，Claude Code（捕获 32 帧 `snapshot`/`batch`）与 Codex（捕获 39 帧 `snapshot`/`batch`）均完成两轮真实对话并在第 2 轮准确复述第 1 轮注入的记忆口令。
  - **Unix Socket 审批身份门禁与跨 Provider 选项差异已核清**：实测发现上游默认将 Unix Socket 调用方标为 `{kind: "local-cli"}` 并拒绝 `agentSession.respondToApproval`（防止终端内 Agent 子进程自批权限），仅为宿主受控请求开启 `{kind: "desktop"}` 后审批正常通过。同时捕获真实选项结构差异：Claude 返回 `allow_once`（`id: "allow"`）、`allow_always`（`id: "allowForSession"`，Xagent `v1` 须过滤）、`reject_once`（`id: "deny"`）；**Codex 命令审批返回 `{id: "accept", intent: "allow_once"}` 与 `{id: "cancel", label: "Stop"}`（无 `reject_once` intent）**，P1 映射 `v1` `deny` 时须在缺失 `reject_once` 时回退至 `id: "cancel"`（或 `agentSession.cancel`）。
  - **审批放行/拒绝/取消与双客户端竞争通过**：两客户端并发订阅同一会话并以 `Barrier` 同步并发提交 `allow_once` 与 `reject_once`，实测严格单次消费（仅 1 方成功，败方返回 `agent_session_item_revision_stale` / `promptMoved` 及胜方 `resolution`，双端均收到 `resolved` 广播，文件副作用与胜方严格一致）；单独测试 `reject_once`（`item_state=resolved`、`turn_state=completed`、未生成目标文件）、待审批期 `agentSession.cancel`（`approval_state=cancelled`、`turn_state=interrupted`、未生成目标文件）及 Codex 命令 `allow_once` 全部通过。
  - **零客户端断线续跑与游标补拉通过**：在审批放行 `sleep 3` 写文件任务前主动断开全部订阅客户端，零客户端连接期间任务继续执行并成功落盘；新客户端持断线前 `cursor` 重连 `subscribe` 成功回放 7 帧（含工具执行记录与 `completed` 轮次状态）。
- **P0-B2 现有 Xagent 兼容性实测记录（2026-12-25，`darwin-arm64`，隔离 `HOME` 下真实 CLI 配置零改动，环境已清理）**。
  - **旧会话原位续接通过（并修正接入 RPC 入口）**：实测发现公开 wire 上的 `agentSession.ensure`（`IQt`）不含 `adopt` 字段，向新库直接调用会静默铸造全新空对话（`origin: "created"`）；**正确入口为 `agentSession.create({ envelope, worktree, agent, resumeFrom: { providerSessionId } })`**。在全新空 Orca 库上实测：Claude Code 与 Codex 旧会话均无需预建索引即完成原位恢复（自动导入 5/6 条历史消息并在第 3 轮准确复述既有口令）；伪造 `providerSessionId` 与跨工作区续接均被 `agent_session_identity_required` 严格 fail-closed 拦截。自定义 Profile 下，`CLAUDE_CONFIG_DIR` 在空 `HOME` 下直接续接成功；Codex 过滤未登记的继承 `CODEX_HOME` 环境变量（fail-closed 返回 `transcriptNotFound`），现行 `.19` 插件仅用宿主默认配置不受影响，后续若支持自定义 Codex Profile 须登记入 `settings.codexManagedAccounts`。
  - **历史消息及序号连续通过**：基于 SQLite 原型验证旧末序号 `N=3`（`sequence 1..4`）后投影上游 `batch` 增量 8 条，新事件严格从 `N+1=4` 连续编号；从 `N-1`（返回 `[3, 4, 5, 6, 7, ...]`）与 `N`（首条为 `4`）补拉均连续无重无漏。
  - **图片输入与历史附件通过**：`agentSessionAttachment.uploadStart/Append/Commit/Read` 全链路通过；直接以 Runtime 本地图片路径 `{type: "image-ref", path}` 发送纯红 PNG 方块时模型视觉准确识别 `RED`；旧 `ctx.attachments` 只读回退解析正常。
  - **模型及推理强度切换通过**：经 `agentSession.options` 与 `agentSession.setOption` 切换 `key: "effort"`（`low`）与 `key: "model"`，Codex 与 Claude 均持久化生效。
  - **操作幂等与崩溃恢复通过**：同 `clientOperationId` + 同 payload 重放幂等成功且 `journal_items` 零重复用户消息；同 ID 篡改 payload 被 `agent_session_operation_conflict` 拒绝；实测上游公开 RPC **`agentSession.sendRecorded({ sessionId, clientMessageId })`** 对已执行操作返回 `recorded: true`、未发送操作返回 `recorded: false`，可无损完成本地提交前崩溃的 `unknown` 回执核对（无需直读 Orca 内部 SQLite 表），无法核对的 `epoch` 缺口保持 `unknown` 并暂停自动重发。
- **下一步（进入 P0-C 前置合规核查与隔离源码自构建验证）**。
  - 待收口并执行 P0-C：① 明确 `@anthropic-ai/claude-agent-sdk` 商业条款对现行 `.19` 插件与 `xagent-runtime` 随包分发的合规结论或外置方案；② 锁定核实 MIT 许可的 Orca 源码提交（对齐本轮实测定位的 4 处流式分发点、宿主 `desktop` 审批身份门禁，以及关闭全局 `$HOME` Hook 安装器、`~/.orca` 凭据回退、浏览器 Sidecar 自动拉起和 `agent-state-rules.json` 启动外连共 4 处隔离静默点），绑定便携 Node 完成目标平台隔离自构建，并用自构建产物复跑 P0-A / P0-B1 / P0-B2 核心回归。
- **分步验证清单与止损条件（须实测留证，不得将静态分析或预期写成实测结论）**。按[迁移与隔离约束](design/xagent-runtime.md#会话归属与事件迁移)验收，仅记录可公开的命令模板、版本、结果与脱敏证据索引。
  1. **P0-A · 无头独立启动、空间隔离、流式承载二选一与零外连验证**（本机技术摸底可先复用 `c5ec58c36a` 模板产物并绑定记录版本）：
     - 注入 `ORCA_USER_DATA=<隔离0700目录>` 与 `ORCA_TELEMETRY_DISABLED=1`，配齐满足 `>=24.16`（24.x）或 `>=26.1` 的便携 Node，记录平台、产物提交、Node 版本与 ABI，实测加载 `node-pty`、`@parcel/watcher` 与对应平台原生助手，确认与正在运行的 `Orca.app` 并行时数据库、配置与进程锁零冲突。
     - 用两个测试实例验证同实例重复启动受阻、跨实例不可读写、切换账号旧连接失效；断开启动方后检查守护进程仍存活，显式停止后确认只清理测试实例且未遗留异常 `launchd` 项。验证未认证调用、越权工作区和未开放方法均被拒绝，检查 DSH 能否区分热更新和真正卸载。
     - **流式承载二选一实测**：按[设计约束](design/xagent-runtime.md#引擎封装本机流式传输与版本兼容握手)对比实测 **候选 A**（Unix Socket 流式白名单最小补丁 + 关闭 WebSocket，`0600` 仅当前用户可达）与 **候选 B**（固定 `--bind 127.0.0.1 --port 0 --refuse-public` 回环 WebSocket 内部配对桥接，评估同机多用户 TCP 可达边界），实测 `agentSession.subscribe` 与 `agentSession.subscribeAvailability` 端到端订阅。
     - **监听与出站硬核验**：启动及运行期间固定 `--bind 127.0.0.1 --no-pairing --refuse-public`（或关闭 WebSocket），通过 `lsof` / 套接字检查实测确认**无任何 `0.0.0.0` / `::` 监听且不会运行期自动放宽**，同时确认**无发往 PostHog、Sentry、`*.onorca.dev` 或 `orca.dev` 的出站连接**。
     - **止损条件**：核心服务无法脱离桌面主进程独立运行，或候选 A/B 均无法在低侵入补丁与同机安全边界下跑通流式订阅，或无法阻断非预期监听/第三方遥测外连。
  2. **P0-B · 真实业务闭环（P0-B1）与现有 Xagent 兼容性（P0-B2）验证**（均须在隔离 `HOME` 下执行，严禁修改用户真实 CLI 配置）：
     - **P0-B1 · 真实业务闭环**：验证 Claude Code / Codex 多轮流式对话、工具审批（`allow_once` / `reject_once` / `cancel`，含跨 Provider 选项差异与宿主调用方身份门禁）、双客户端并发审批竞争单次消费（关联 [BUG-029](#bug-029--电脑端新建的托管对话手机偶尔无法审批) 并发订阅场景；BUG-029 尚未复现，场景通过不能据此关单），以及零客户端连接期间长任务持续执行与重连游标补拉。
     - **P0-B2 · 现有 Xagent 兼容性**：验证现有 Xagent 旧会话在全新 Orca 库中经 `agentSession.create({ resumeFrom: { providerSessionId } })` 原位续接（覆盖默认与自定义 Profile 及跨工作区/伪造会话 fail-closed 拦截）、旧末序号 `N` 到新事件 `N+1` 的跨切换点连续补拉、图片输入与旧 `ctx.attachments` 只读回退、模型与推理强度（`model` / `effort`）切换，以及操作幂等重放、防篡改冲突与基于 `agentSession.sendRecorded` 的本地提交前崩溃恢复。
     - **止损条件**：核心会话/单次审批语义无法兼容，或现有 Xagent 历史会话无法低成本迁移续接。
  3. **P0-C · 固定 MIT 源码版本与自构建可分发包验证**：
     - 前两步通过后，锁定核实 MIT 许可的源码版本，绑定 ABI 匹配的便携 `node` 在隔离环境完整自构建目标平台 Runtime 包（已有安装包产物仅限 P0-A/B 本机验证，最终分发严格执行 [ADR-004](decisions/ADR-004.md) 源码自构建与标准代码签名/公证流程）。
     - 核对最终随包依赖及许可声明，记录平台覆盖、补丁清单、包体积与构建耗时。用自构建包复跑 P0-A/B 核心用例，不能沿用现成安装包的通过结论。
     - **止损条件**：跨平台自构建、签名公证或长期跟进上游补丁成本不可接受。
- **整体验收与后续动作**。P0-A/B/C 全部产出可复现命令与实测记录后，评估将 [ADR-004](decisions/ADR-004.md) 转为已采纳并按 [设计路线](design/xagent-runtime.md#分阶段实施路线) 立项 P1–P5；任一步触发止损则停止推进迁移并复评 `ADR-004`，现行 `.19` 插件不受影响。
- **状态**。开发：P0-A、P0-B1（真实业务闭环）与 P0-B2（现有 Xagent 兼容性）均已在隔离 `HOME` 实测通过（真实 CLI 配置零修改），查明了启动期 `:443` 外连根因（`agent-state-rules.json` 热更新）、Unix Socket 审批身份门禁、Codex 审批无 `reject_once` 回退映射，并修正旧会话续接入口为 `agentSession.create({ resumeFrom })` 及崩溃核对入口为 `agentSession.sendRecorded`；测试：P0-A / P0-B1 / P0-B2 本机隔离实测通过（`darwin-arm64` / `1.4.322` `c5ec58c36a` / Node `v24.22.3` / CC `2.1.358` / Codex `0.171.0`），P0-C 未测；人工验收：待核清 Claude Agent SDK 分发条件并完成 P0-C 锁定 MIT 源码自构建复验后评审采纳 [ADR-004](decisions/ADR-004.md)；发布/上线验证：不适用（纯可行性验证任务）。

### BUG-031 · DSH 0.4.0-rc.1 拒载 Xagent 插件

- P1 · Xagent 插件 · 2026-12-29 · 分支 `fix-dsh-04-compat`，基线 `b13a791` · 已发布 `0.7.1-xagent.20`，待上线验证。关联 [插件发布流程](plugin-release.md)、[版本记录](CHANGELOG.md#071-xagent20--2026-12-29)。
- 现象。本机 DSH 升级到 `0.4.0-rc.1` 后提示「此插件与当前 DSH 版本不兼容」，Xagent 插件被拒载。
- 根因（2026-12-29 核对 `app.asar` 内 `dsh-app-boot/lib/index.js` 的 `evaluatePluginCompatibility`）。插件 manifest 无 `engines.dsh` 时，DSH 用 `semver.satisfies(运行版本, 范围, { includePrerelease: true })` 逐项校验全部 `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer。根 `package.json` 与 `packages/plugin/package.json` 的 11 个 peer 上界均为 `<0.4.0-0`，在 `0.4.0-rc.1` 上全部不满足；`react` peer 为 `>=18.2.0 <19`，而 `0.4.0-rc.1` 内置 React `19.3.1`。
- 根因二。`requiresWorkspaceChangePath()` 只认 `0.1.7+` 与 `0.2.x`，`0.3.x` 与 `0.4.x` Host 不补 `workspaceFiles/changes` 的 `path: '.'`，也不把 `workspaceFiles/readBytes` 的范围移入 `options.range`。该缺口自 `0.3.x` 起已存在，不是 `0.4` 新引入。
- 修复（最终方案）。owner 实测前序本地包可用后决定不再给 DSH / React / Cordis 依赖加版本上限锁。根 `package.json` 与 `packages/plugin/package.json` 同步新增 `engines.dsh: ">=0.2.0-rc.1"`；11 个 `@deepseek-ai/dsh-*` peer 改为 `>=0.2.0-rc.1`，`react` 改为 `>=18.2.0`，`@deepseek-ai/cordis` 改为 `>=4.0.1`，两处 `engines` 与 `peerDependencies` 逐项一致，`devDependencies`、`peerDependenciesMeta`、`dsh.client.inject` 等契约未改。`requiresWorkspaceChangePath()` 的 `minor === 2` 改为 `minor >= 2`。版本升为 `0.7.1-xagent.20`。`pnpm-lock.yaml` 仅把根 importer 与 `packages/plugin` importer 两处 `react` 的 specifier 由 `>=18.2.0 <19` 改为 `>=18.2.0`，`version` 保持 `18.3.1`：`react` 由 pnpm 的 `autoInstallPeers` 记入 lockfile，前序提交把范围放宽到 `<20` 时未同步，导致 `pnpm install --frozen-lockfile` 在 `e5e4cfb` 上失败。
- 前序本地包与 owner 实测（2026-12-29）。修复 `requiresWorkspaceChangePath()` 并在 peer 范围上追加 `0.4` 区间（尚未取消上限锁）的本地包 `xagent-0.7.1-xagent.19.tgz`，SHA-256 `3bef2d655ac47ddb71e018a438ac3e64309dd3742a0b60cd185fa3c80ac878de`，由 owner 在真实 DSH `0.4.0-rc.1` 实测可用。
- 证据。`packages/plugin/tests/harness-remote-bridge.test.ts` 的文件变更订阅、`readBytes` 用例补充 `0.2.2-rc.1`、`0.3.0-rc.2`、`0.4.0-rc.1`，模型目录与默认模型用例补充 `0.3.2`、`0.4.0-rc.1`。修复 `requiresWorkspaceChangePath()` 前 `0.3.0-rc.2`、`0.4.0-rc.1` 的两处 workspace 用例失败，修复后 `harness-remote-bridge` 44 项全部通过。取消上限锁前用 DSH `0.4.0-rc.1` 内置的 `semver 7.8.6` 按 peer 规则回放，`0.4.0-rc.1` 有 22 项不满足、`react 19.3.1` 有 2 项不满足，追加 `0.4` 区间后 76 项全部满足。
- 证据（`0.7.1-xagent.20`，2026-12-29）。`pnpm install --frozen-lockfile` 退出码为 0，运行后 `pnpm-lock.yaml` 无二次改动。串行生产构建连续执行两次，`packages/plugin/dist/index.js`（SHA-256 `e394f96f6295b887c7b125f61c2e4897c76f6f45d9ed3a8298b9cecd24dc155b`）与 `packages/plugin/dist/client.github.js`（SHA-256 `7d9b0da49f4d98536f53c5149a6afebf66c540d8de9ebca14f5a775b76f6dde6`）两次产物逐字节一致。`verify-version-sync`、`verify-dsh-plugin` 与 `check` 通过。
- 证据（兼容规则回放，2026-12-29）。从 `app.asar` 提取 `dsh-app-boot 0.4.0-rc.1` 的 `unmetRequirements` 逻辑与内置 `semver 7.8.6`，对两份 `package.json` 回放。manifest 有 `engines.dsh` 时，DSH 只按该范围判断，不再读取 peer。`0.1.9`、`0.2.0-alpha.1` 被拒绝；`0.2.0-rc.1`、`0.2.2-rc.1`、`0.3.0-rc.2`、`0.4.0-rc.1`、`0.5.0-rc.1`、`0.9.0`、`1.0.0`、`2.0.0-alpha.1` 被放行。11 个 `@deepseek-ai/dsh-*` 在上述放行版本上均满足；`react` 满足 `18.3.1`、`19.3.1`、`20.0.0`；`@deepseek-ai/cordis` 满足 `4.0.5`、`4.1.0`、`4.3.0`、`5.0.0`。
- 核对无问题。`isDshV02OrNewer`、`isDshV03OrNewer`、`isDshV022OrNewer`、`usesDuplexTerminal`、`harnessSessionGeneration`、`isLegacyRemoteHost` 均为版本下限判断，`0.4.0-rc.1` 走新路径。插件客户端只用 `createElement`、`Fragment`、常用 Hook 与 `createPortal`，未使用 React 19 移除或改签名的 API。
- 状态。开发：已完成，版本 `0.7.1-xagent.20`。测试：通过，`harness-remote-bridge` 44 项全部通过，插件全量测试 994 通过、2 失败、3 跳过；失败的 2 项在 `tests/werift-rtc.test.ts`（WebRTC 协商 8 秒超时），在未修改的基线 `b13a791` 上同样失败，与本项无关；沙箱内另有 24 项因无法监听本地端口（`listen EPERM`）失败。验收：owner 已在真实 DSH `0.4.0-rc.1` 实测前序本地包可用，并授权取消上限锁、升版 `.20` 发布；`.20` 包本身尚未在真实 DSH 上安装验证。发布：已完成。`main` 由 `b13a791` 快进至 `595ada6` 并推送，带注释标签 `xagent-0.7.1-xagent.20`（标签对象 `2149d90`）指向 `595ada67df5b453339951a3f3cfc8fcb6541d075`。发布流程运行 `52503596688` 于 2026-12-29T10:43:45Z 开始、10:44:42Z 结束，各步骤通过；[Release](https://github.com/XAgent-Xcoder/Xagent/releases/tag/xagent-0.7.1-xagent.20) 于 2026-12-29T10:44:38Z 公开。流程按带 `-xagent.N` 版本的预发布规则先以 Pre-release 公开，owner 要求本版为正式发布，附件核验通过后执行 `gh release edit --prerelease=false` 改为正式发布，复查 `isDraft` 与 `isPrerelease` 均为 false。附件 `xagent-0.7.1-xagent.20.tgz`（1594898 字节，SHA-256 `d225e72bce064b953dcf96f2c8880fab2a7b0305b20c2b821113373d9bb87205`）与 `SHA256SUMS.txt`（93 字节，SHA-256 `b68b7c2c6ace0461d11ad222442015bccb376b8cecc326ae1dceeae3b3ce5855`）已下载，`shasum -a 256 -c SHA256SUMS.txt` 通过，两个下载链接无需登录返回 HTTP 200；包内 `index.js`、两个发布 bundle、`dsh-plugin.json`、`cordis.patch.yml` 与标签提交逐字节一致。发布流程不依赖 CI 结论；同一提交的 CI 运行 `52503384447` 结论为失败，失败项是 `apps/server` 的 `tests/browser-auth.test.ts` 3 个用例，在 `b13a791` 上的运行 `52439215357` 同样失败，本次提交未改动 `apps/server`。上线验证：待从正式 Release 附件重装复验，`.20` 附件尚未在真实 DSH 上安装验证。
- 未覆盖。DSH `0.2.x`、`0.3.x` 真机未回归，仅在兼容规则回放与单测中覆盖。`0.4.0-rc.1` 中 `workspaceFiles/changes` 必须带 `path`、`readBytes` 的范围放在 `options.range` 这两点取自 DSH 的接口定义，未在 Host 上抓包确认。
- 防回归。不再为 DSH / React / Cordis 依赖加版本上限锁，只声明最低下限，并用 `engines.dsh` 控制 DSH 准入；新增 DSH 版本线时核对 `engines.dsh` 与各下限是否仍成立，并核对 `packages/plugin/src/` 内的版本判断。`requiresWorkspaceChangePath` 是下限判断，不要改回精确匹配。修改 `react` 等 peer 范围后需同步 `pnpm-lock.yaml` 中对应 importer 的 specifier，并确认 `pnpm install --frozen-lockfile` 通过。

### FEAT-032 · 插件概述页文案更新

- P2 · Xagent 插件 · 2026-12-29 · 分支 `release-xagent-21`，基线 `e99461f` · 已发布 `0.7.1-xagent.21` 预发布版，待上线验证。关联 [插件发布流程](plugin-release.md)、[版本记录](CHANGELOG.md#071-xagent21--2026-12-29)。
- 目标。把插件概述页由单行链接改为完整概述，说明用途、支持的会话、首次设置、从手机与另一台电脑连接、使用条件与相关链接。
- 改动。`locale/` 与 `packages/plugin/locale/` 下的 `README.zh.md`、`README.en.md`、`README.ja.md` 共六份文案，每份新增 41 行、删除 1 行。内容来自工作树 `plugin-overview` 中已验收的未提交改动，按文件逐字节引入，来源工作树保持原样。三种语言各 7 个章节，原有 MIT、Orca 与 ds-harness-remote 链接保留在「相关链接」。
- 范围。本版只更新概述页文案，没有代码改动，也没有性能改动。版本升为 `0.7.1-xagent.21`，涉及根包、插件子包、两份 `dsh-plugin.json`、`packages/plugin/src/version.ts` 与 `packages/plugin/dist/index.js`；`packages/plugin/dist/client.github.js` 不含版本号，内容未变。
- 证据（2026-12-29）。`pnpm install --frozen-lockfile` 退出码为 0，`pnpm-lock.yaml` 无改动。串行生产构建连续两次，`packages/plugin/dist/index.js`（SHA-256 `c3feb740fa4f3b0c3b150dd29f31a47074449c95d583783a9e6f854709e2fd5c`）与 `packages/plugin/dist/client.github.js`（SHA-256 `7d9b0da49f4d98536f53c5149a6afebf66c540d8de9ebca14f5a775b76f6dde6`）两次产物逐字节一致。`verify-version-sync`、`verify-dsh-plugin` 与 `check` 通过。插件全量测试 994 通过、2 失败、3 跳过，与 `0.7.1-xagent.20` 相同；失败的 2 项在 `tests/werift-rtc.test.ts`，在未修改的基线上同样失败，与本项无关，没有新增失败。
- 证据（本地打包）。按发布流程相同的方式打包根包得到 `xagent-0.7.1-xagent.21.tgz`，共 27 个条目，`package.json` 中 `files` 列出的每一项与源文件树一致。包内 `locale/README.zh.md`、`README.en.md`、`README.ja.md` 与已验收文案逐字节一致。`packages/plugin/locale/` 下的三份不在根包的 `files` 列表中，不随发布包带出。
- 状态。开发：已完成，版本 `0.7.1-xagent.21`。测试：通过，没有新增失败。验收：文案已由 owner 验收；发布包内的概述页尚未在真实 DSH 上安装查看。发布：已完成。`main` 由 `e99461f` 快进至 `c2f9313` 并推送，带注释标签 `xagent-0.7.1-xagent.21`（标签对象 `b46e87b`）指向 `c2f93139e0b07b22f4f76235a05991137f19101c`。发布流程运行 `52656554803` 于 2026-12-30T01:41:07Z 开始、01:42:09Z 结束，各步骤通过；[Release](https://github.com/XAgent-Xcoder/Xagent/releases/tag/xagent-0.7.1-xagent.21) 于 2026-12-30T01:42:05Z 以 Pre-release 公开，按仓库流程保留预发布标记。附件 `xagent-0.7.1-xagent.21.tgz`（1597220 字节，SHA-256 `8acc7d222c36e825f3923e28d8a515011b383ca0c76fd69d1d35c1e39ed2342f`）与 `SHA256SUMS.txt`（93 字节，SHA-256 `c0368f27fb40e0fef73e03b11d9104f1571ead61ef593565f6d0cc62178c93a9`）已下载，`shasum -a 256 -c SHA256SUMS.txt` 通过，两个下载链接无需登录返回 HTTP 200；包内 `locale/` 下三语文案、`package.json`、`index.js` 与两个发布 bundle 与标签提交逐字节一致。发布流程不依赖 CI 结论；同一提交的 CI 运行 `52656428660` 结论为失败，失败项是 `apps/server` 的 `tests/browser-auth.test.ts` 3 个用例，在此前的提交上同样失败，本次提交未改动 `apps/server`。上线验证：待从 Release 附件重装复验，`.21` 附件尚未在真实 DSH 上安装验证。
- 未覆盖。未核实 DSH 读取概述页文案时具体使用哪个目录下的文件；我在已安装的 DSH `0.4.0-rc.1` 应用包中没有找到对应的查找逻辑。
- 防回归。六份文案按语言成对维护，根目录与 `packages/plugin/locale` 下同一语言的文件内容应保持一致；修改其中一份时同步另一份。

### BUG-032 · 网页登录把未发送验证码与密码错误误报为「登录服务暂时不可用」

- P1 · Xagent Server · 2026-12-30 · 分支 `login-error-hk`，基线 `f9520b0`（线上 `ecs-HK` 源码为 `f7b8eb7`，`apps/server` 与基线无差异）· 已部署 `ecs-HK`，待用户用审核账号验收。关联[服务端自部署](../apps/server/README.zh.md)、[版本记录](CHANGELOG.md#未发布)。
- 现象。审核账号在 `agent.xcodex.vip` 登录失败时，页面提示「登录服务暂时不可用，请稍后重试。」。
- 根因（2026-12-30 线上 `xagent.service` 日志核对）。登录页默认使用邮箱验证码。当天 14:18、14:21、14:23 三次失败均为上游 `otp_disabled`（HTTP 422），`failure()` 把它归入 `AUTH_SERVICE_UNAVAILABLE`（503）；14:19 的一次为密码登录被上游以 `invalid_credentials`（HTTP 400）拒绝，归入 `AUTH_INVALID`。`otp_disabled` 表示上游未为该请求发送验证码，不是临时故障，重试无效；发送时使用 `create_user: false`，该应答也可能对应邮箱未注册，因此不断言整个验证码通道停用；`/api/v1/auth/methods` 仍返回 `emailCode: true`，页面因此照常提供该方式。
- 第二处缺陷。portal 返回「该邮箱不是本地账户」且 Supabase 拒绝凭据时，原实现返回 `AUTH_NOT_REGISTERED`（404），会告知某个邮箱是否注册；而密码错误只返回不含注册引导的 `AUTH_INVALID`。
- 改动。`apps/server/src/xcodex-auth.ts`：`otp_disabled`（422）改判 `AUTH_CODE_UNAVAILABLE`（401）；移除 `AUTH_NOT_REGISTERED` 分支，密码错误与未注册统一为 `AUTH_INVALID`（401）；验证码校验失败改判 `AUTH_CODE_INVALID`（401），避免「邮箱或密码不正确」出现在验证码输入错误时。`apps/server/web/src/api.ts`：`AUTH_INVALID` 改为「邮箱或密码不正确。还没有账号？请先注册。」，新增 `AUTH_CODE_INVALID`、`AUTH_CODE_UNAVAILABLE` 文案。限流、未验证、停用、身份冲突与真实上游故障的错误码和状态码未变。
- 范围。未改动 `/api/v1/auth/methods`、账号数据、配置、部署方式与其他项目。`AUTH_NOT_REGISTERED` 不再由服务端返回，前端映射已移除。
- 证据（2026-12-30，本地）。`apps/server` 下 `pnpm check`、`pnpm build` 通过；`pnpm test` 14 个文件 200 项通过。将 `xcodex-auth.ts` 换回基线后，新增及更新的 6 项用例失败，换回修复后通过。测试需监听本地端口，在沙箱外运行。
- 分层结论。① 已确认：错误提示分类存在缺陷，已修复。② 已确认：审核账号的密码登录被认证源以 `invalid_credentials` 拒绝，`state.json` 中存在该账号只说明它曾登录成功，不说明它设置了密码或密码正确。③ 未确认：该账号能否通过密码登录。任务禁止登录该账号、读取密钥，因此没有验证其凭据；我没有尝试找回或重置密码。
- 部署（2026-12-30）。线上 `main` 保持 `f7b8eb7`，生产检出的源码、`.env` 与 `data/` 未改动。修复以本地部署分支 `deploy/login-error-hk` 的提交 `1392f84`（父级 `f7b8eb7`，仅 `apps/server` 的 3 个文件，未推远端）经 `git bundle` 传入，在 `test01` 用户的独立目录检出并重新构建，`dist` 替换后重启 `xagent.service`。替换前的 `dist` 备份在 `apps/server/dist.bak-20261230-145932`（58 个文件），回滚时停止服务、删除 `dist`、把该目录改名为 `dist` 后重启。上传的 bundle 与暂存目录已删除。
- 中断与恢复（2026-12-31）。部署 `0.7.1-xagent.22` 时，`ecs-HK` 被更新到 main 的 `84b790e`，而本修复当时只在本地分支上、未合入 main，因此被覆盖，线上恢复为误报提示。原部署只替换了 `dist`，线上检出的提交号保持 `f7b8eb7`，按提交号核对无法发现这一差异。
- 恢复后的上线验证（2026-12-31）。`ecs-HK` 更新到 main `ca62e5d` 并重新构建、重启，`/healthz` 200。带 `Origin` 用明确不存在的合成邮箱请求一次验证码，返回 `AUTH_CODE_UNAVAILABLE`（401），服务端日志记录上游应答 `otp_disabled`（422）；线上网页包 `index-CYBZd2Xi.js` 含三条新文案，已无 `AUTH_NOT_REGISTERED`。验证时需带 `Origin: https://agent.xcodex.vip`，否则请求会被跨站防护以 `AUTH_INVALID`（403）拒绝，不会到达本修复的代码。
- 状态。开发：已完成，已合入 main。测试：本地通过；合入后 `apps/server` 15 个文件 203 项通过。验收：2026-12-31 用户确认登录页可用；接口与线上网页包已核对，见下。发布：未发布插件，Server 已于 2026-12-31 随 main `ca62e5d` 部署到 `ecs-HK`。上线验证：接口与线上网页包已核对，见下。
- 上线验证（2026-12-30）。`/healthz` 200，重启后无新增网关错误，设备连接恢复。用明确不存在的合成邮箱各请求一次：密码登录返回 `AUTH_INVALID`（401），请求验证码返回 `AUTH_CODE_UNAVAILABLE`（401），未触发注册或邮件；线上网页包 `index-Df-VMv3Q.js` 含三条新文案，已无 `AUTH_NOT_REGISTERED`。未尝试登录审核账号。
- 未覆盖。主机上 `multi-user.test.ts`、`server.test.ts` 两个文件未能加载，原因是生产检出未构建 `@dsh-remote/crypto`、`@dsh-remote/webrtc`，这两个文件在本地通过。`/auth/methods` 仍返回 `emailCode: true`，登录页仍默认验证码方式。审核账号能否用密码或验证码登录取决于认证源，本次未确认。
- 防回归。新增上游错误码时先判断它是登录方式不可用、凭据错误还是临时故障，再选择错误码；密码与验证码流程共用 `failure()`，改动任一分支时同时核对另一流程的用例。

### BUG-033 · DSH 0.4 移除 session/page 后手机上翻历史报错

- P1 · Xagent 插件 · 2026-12-30 · 分支 `fix-session-page-dsh04`，基线 `f9520b0` · 开发完成，待真机验收。关联 [BUG-031](#bug-031--dsh-040-rc1-拒载-xagent-插件)。
- 现象。电脑升级到 DSH `0.4.0-rc.1` 后，手机在会话内上翻到本地缓存尽头，提示「加载历史失败」，日志为 `DshRemoteException(gateway/invocation-unavailable): typert gateway: session/page: no active Remote method exports this endpoint`。
- 根因（2026-12-30 核对 `/Applications/DeepSeek Harness.app` 内置的 DSH）。`dsh-api-session-controller` `0.3.0-rc.2` 仍导出 `session/page`，标注已废弃，内部直接转给 `events`；`0.4.0-rc.1` 导出的会话接口清单中没有 `session/page`，历史读取只剩 `session/events`。插件 `HarnessRemoteBridge.call` 把 `session/page` 原样转给 DSH，网关找不到导出该接口的方法，返回 `gateway/invocation-unavailable`。接口结构与 `session/page` 相同：入参 `SessionPageRequest`，返回 `{ cursor, records, hasMore }`。
- 影响范围。所有经插件远程通道调用 `session/page` 的客户端（iOS、Android、桌面 Client），DSH `0.4` 及以上的电脑均受影响。会话数据没有丢失。DSH `0.3.x` 及更早的主机不受影响。
- 修复。`packages/plugin/src/harness-remote-bridge.ts` 的远程调用分两层兜底。其一，DSH `0.4.0` 及以上时把 `session/page` 改调 `session/events`，请求体不变。其二，DSH 回 `gateway/invocation-unavailable` 且尚未改过名时，用 `session/events` 重试一次，覆盖版本规则未识别的版本号。其余错误码不重试。白名单、请求与返回结构、托管会话路由均未改动。
- 证据（2026-12-30）。新增用例覆盖 `0.4.0-rc.1` 改名、`0.3.0-rc.2` 保持原名、未识别版本号与未知版本号两步回退、其他错误不重试。修复前新增 4 项中 3 项失败，修复后 `tests/harness-remote-bridge.test.ts` 48 项通过；`tests/remote-typert-gateway.test.ts`、`tests/compact-history.test.ts`、`tests/managed-agent-backend.test.ts` 共 75 项通过；`tsc -p tsconfig.test.json` 无输出。
- 状态。开发：已完成。测试：通过，见上。验收：2026-12-31 用户确认通过，已从 Release 附件安装 `0.7.1-xagent.22` 并用手机上翻历史复验。发布：已完成，见 [版本记录](CHANGELOG.md#071-xagent22--2026-12-30)。
- 防回归。新增 DSH 版本线时，除核对 `engines.dsh` 与各下限判断外，核对会话控制器的导出清单是否仍有 `session/page`、`session/events`；桥接的版本判断一律用下限，不用精确匹配。

### BUG-034 · iOS 15 的浏览器打开 Web 登录页提示连接失败

- P2 · Server Web 前端 · 2026-12-30 · 分支 `fix-session-page-dsh04`，基线 `f9520b0` · 开发完成，待部署验证。关联 [FEAT-012](#feat-012--网页-apple-登录)。
- 现象。iOS 15.3 的浏览器打开 `agent.xcodex.vip`，点击登录进入登录页后立即显示「连接失败，请重试。」，无法登录。
- 根因（2026-12-30）。`apps/server/web/src/api.ts` 的 `api()` 用 `AbortSignal.timeout(25000)` 设置超时。该接口自 iOS 16 / Safari 16 起提供，iOS 15.x 上为 `undefined`，调用即在请求发出前抛出 `TypeError`，被同一函数的 `catch` 转成状态码为 0 的 `RequestError('连接失败，请重试。')`。登录页加载时先调用 `/api/v1/auth/methods` 与 `/api/v1/auth/me`，两处都经过 `api()`，因此进入页面即报错。服务端本身正常：证书链、TLS 1.2 连接与 `/api/v1/auth/oauth/providers` 均已用兼容旧系统的方式探测通过。
- 影响范围。所有经 `api()` 的 Web 请求，iOS 15.x 及更早的 Safari 与同期旧浏览器均无法使用 Web 端登录。iOS 16 及以上不受影响。App 原生登录不经过这段代码。
- 修复。`api()` 改用 `AbortController` 加 `setTimeout` 实现同样的 25 秒超时，其余行为不变。
- 证据（2026-12-30）。新增 `apps/server/tests/web-api-compat.test.ts`，覆盖无 `AbortSignal.timeout` 时请求正常发出、25 秒后仍会中止、请求失败仍返回状态码 0 的错误。修复前 3 项中 2 项失败，修复后 3 项通过；`tests/browser-auth.test.ts` 与 `tests/device-login.test.ts` 共 25 项通过；`tsc -p web/tsconfig.json` 无输出。`vite build` 通过，产物中 `AbortSignal.timeout` 出现 0 次。
- 状态。开发：已完成。测试：通过，见上。验收：2026-12-31 用户确认通过，已用 iOS 15.3 浏览器打开网页登录页复验。发布：随 `0.7.1-xagent.22` 周期入库，部署结果见 [版本记录](CHANGELOG.md#071-xagent22--2026-12-30)。
- 防回归。Web 前端没有声明浏览器兼容目标，也不做语法降级。新增浏览器接口前核对其可用的最低系统版本，或在不可用时回退；登录、设备等首屏路径优先使用长期稳定的接口。

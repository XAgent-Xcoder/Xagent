# 主仓任务详情

[返回索引](../TODO.md) · [关闭记录](../DONE.md)

[iOS 索引](https://github.com/XAgent-Xcoder/Xagent-IOS/blob/main/TODO.md) · [Android 验收](https://github.com/XAgent-Xcoder/Xagent-Android/blob/main/DONE.md)。表内历史版本和测试沿用原记录，本地标签不证明已发布。

| 编号与范围 | 开发 | 测试 | 人工验收 | 发布或部署证据 | 上线验证 |
| --- | --- | --- | --- | --- | --- |
| [BUG-001](#bug-001--身份轮换) Host 身份轮换 | 完成 | 轮换、CLI 和会话库通过 | 待隔离复验 | .11 含 2d52919 | 待验证 |
| [TASK-002](#task-002--已迁移的-66-条会话) 本机 66 条会话恢复 | 已迁移 | 逐条比对通过 | 待重启看正文 | 本机操作，无需发版 | 待验证 |
| [FEAT-003](#feat-003--插件自更新) 插件自更新 | 完成 | 19 项自更新测试通过 | 待 Mac、Windows | .11、.13、.15 | 待真实升级 |
| [FEAT-004](#feat-004--设备管理) 设备管理 | 完成 | 设备归组 6 项通过 | 待撤权及界面验收 | .11、.14、.15 | 待验证 |
| [FEAT-005](#feat-005--手机提醒) 手机通知偏好 | 完成 | Server 历史回归通过 | 待双端锁屏 | Server 记录 f1a302a，插件 .12 至 .15 | 待验证 |
| [BUG-006](#bug-006--原生跟踪和灵动岛) 原生 DSH 任务跟踪 | 完成 | 15 项跟踪测试通过 | 待真机及托管回归 | .10 | 待验证 |
| [TASK-007](#task-007--模型与会话) 创建、模型和队列 | 已有实现 | 部分通过 | 待跨端复验 | 具体版本未核实 | 待验证 |
| [TASK-008](#task-008--登录与恢复) 账号与跨网恢复 | 已有实现 | 部分通过 | 待真实账号联调 | 具体版本未核实 | 待验证 |
| [TASK-009](#task-009--交付工具) 插件安装和服务端自部署 | 已改 | 配置与脚本通过 | 待构建和启动 | 未部署 | 待验证 |
| [TASK-010](#task-010--文档边界) 生产资料分离 | 现场原稿移出文档 | 本机副本校验通过 | 待确认长期存放 | 文档无需发版 | 恢复演练待确认 |
| [BUG-012](#bug-012--托管会话图片输入) 托管会话图片输入（Host 接收） | 已完成 | 自动化通过 | 待真机 | 已本地构建 .19，未发布 | 待验证 |
| [TASK-013](#task-013--托管会话输入框) 托管会话输入框 | 已完成 | 自动化通过 | 待验收 | 已本地构建 .19，未发布 | 待验证 |
| [TASK-014](#task-014--托管会话文本与图片输入) 托管会话文本与图片输入 | 已完成 | 自动化通过 | 待验收 | 已本地构建 .19，未发布 | 待验证 |
| [TASK-015](#task-015--托管会话输入框其余入口) 托管会话输入框其余入口 | 已完成 | 自动化通过 | 待验收 | 已本地构建 .19，未发布 | 待验证 |
| [TASK-016](#task-016--远程发现测试偶发失败) 远程发现测试偶发失败 | 待查 | 未复现 | 待定位 | 无 | 待验证 |
| [BUG-013](#bug-013--0x-harness-被误判为-legacy) 0.x Harness 被误判为 legacy | 已完成 | 自动化通过 | 握手真机通过 | 已本地构建 .19，未发布 | 待验证 |
| [BUG-017](#bug-017--托管会话发送与输入框) 托管会话发送与输入框 | 已修复 | 相关 241 项通过 | 待实机 | 未发布 | 待验证 |
| [BUG-018](#bug-018--托管空会话) 托管空会话 | 已修改 | 相关 258 项通过 | 待验收 | 本地重建 .19，未发布 | 待验证 |

## 验收与交接

以下保留范围、证据与待执行步骤。开发者负责可复现检查，维护者在真实设备上确认体验；不得将预期写成实测。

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

### BUG-017 · 托管会话发送与输入框

- P0 · 插件开发 · 2026-12-15 · 基线 `036834b` · 关联 BUG-012、TASK-013～015。
- 用户在 .19 托管会话发送时遇到 The remote-mode control method does not exist.。控制层复现了发送和停止落入 ClientControl 的 METHOD_NOT_FOUND，纯 Host 也拒绝这两个方法。只允许这两项进入托管后端，保留归属检查。输入框沿用宿主主题及原生消息区。
- 验收在 DSH 新建 Claude Code 和 Codex 对话，分别验证纯文本、图文首轮与续聊、忙时排队、停止、切换主机及原生会话不受影响，核对明暗主题、窄窗口、模型选择和审批。

- 修复。插件控制层仅将 `session/prompt`、`session/cancel` 分发给 ManagedAgentBackend，沿用账号切换和会话归属检查。客户端按 queue 模式提交。托管输入框使用宿主颜色、紧凑模型菜单、品牌图标和圆形发送键，订阅图片能力变化，按会话隔离文件读取与发送回执。
- 自测。新增 CC、Codex 控制层到托管后端的图文用例，修复前两例均失败，修复后均通过，覆盖排队、停止及换号拒绝。补测延迟能力、拖放和旧回执隔离。插件 `pnpm check` 通过。Node 26 不接受存储子进程测试的旧参数，改用 Node 24.24.0 串行运行 `vitest run tests/managed-*.test.ts tests/control-runtime.test.ts`，21 文件 241 项通过。模型与附件服务使用测试替身。未在 DSH 实机验证界面或真实模型，未重建发布包。

### BUG-018 · 托管空会话

- P1 · 插件开发 · 2026-12-15 · 基线 `9d178fb` · 关联 BUG-012、BUG-017、TASK-013～015。
- 在多工作区创建 Claude Code，不输入消息，立即再次新建 Codex，反向同测。验收要求保持正确工作区，已删除工作区不能被选中，允许主动换工作区。核实两种空会话的居中留白、模型和图片入口以及发图后的原生消息区。

- 定位。新建菜单靠工作区的 sessionIds 反查当前会话，多工作区下空会话未同步时无法推断归属，全部 Agent 禁用。输入框直接占满父容器，图片能力只读会话列表，未覆盖仅托管目录可用的状态。图片按钮消失的现场原因仍需实机确认。
- 修改。托管目录返回工作区 ID 和能力，空会话创建时记住本轮归属，使用前核对实时工作区，保留手动切换。Host 读取当前附件服务。空会话沿用 DSH 主题和左右留白，限制最大宽度并显示 Agent 名称。
- 验证。三项前端回归修改前失败，修改后通过，覆盖两种创建顺序、未标记主视图、目录补齐、工作区已移除。补测附件服务延迟注册。插件 pnpm check、Node 24.24.0 下 managed-*、control-runtime、orchestration-rpc 共 22 文件 252 项通过。未重建 dist，未发布，真实 DSH 视觉和真实模型待验。

- 复验反馈。旧 .19 的图片能力缺失时会一直提示加载。CC 和 Codex 常驻加图入口，首次粘贴、拖放或选图缺少能力时，按当前 Agent 向 Host 补查，等结果后处理原文件。查询超时和主机未提供附件服务分别提示。仍由 Host 校验归属、格式与大小。
- 模型选择。Codex 上方独立选择思考强度，下方选择模型。切换时沿用受支持的强度，否则取新模型声明的默认值或首个有效选项。无此能力的模型清除旧参数。会话投影未同步时用托管目录判断 Agent。
- 本地验收包。插件子包 0.7.1-xagent.19，pnpm check、22 个文件 258 项测试通过。执行生产模式 build 和 pnpm pack，解包核对 client.js、client.github.js、index.js 与新构建逐字节相同。根包仍为 .18，未发布。实机需替换同版本旧包、重启 DSH，在深浅主题检查输入框和菜单，在 CC、Codex 分别粘贴、选图、拖入，确认预览、移除和真实回复。Codex 验证两菜单互不混排，切换模型后首条消息使用有效强度。继续回归上方连续新建场景。
- 重打与提交（2026-12-16）。按当前工作区重新执行生产模式 build 与 pnpm pack，包为 `packages/plugin/xagent-0.7.1-xagent.19.tgz`，SHA256 `693d2366beee5da43cfe461a9b2b4dfe2a974e5d5087dfb4cf1ddc7ce5db222e`，397 个文件，解包后 `index.js`、`client.github.js` 与工作区 dist 逐字节相同。同版本号覆盖包，安装前先卸载旧 .19 并重启 DSH。
- 本机复跑（2026-12-16，Node 26.8.1）。`pnpm check` 通过；`vitest run tests/managed-*.test.ts tests/control-runtime.test.ts` 21 文件 251 项，249 通过、2 失败。失败项为 `managed-session-store` 的崩溃进程恢复与双进程互斥两个子进程用例，均在 10s 超时，该模块本轮未改动，属 Node 26 环境问题（上文 Node 24.24.0 口径不同）。未定位环境差异前，这 2 项不计入通过。

# 独立 Xagent Runtime：架构与迁移设计

状态：草案（2026-12-24），待 P0 可行性验证。架构取舍见 [ADR-004](../decisions/ADR-004.md)，首阶段验证任务见 [TASK-030](../tasks.md#task-030--独立-xagent-runtime-可行性验证)。现行线上与 `.19` 包行为仍以 [系统架构](../architecture.md) 为准。

## 设计原则与目标

1. **上层协议不动**：保护 iOS、Android、Server、Noise E2E / WebRTC 及桌面托管输入框（[ADR-002](../decisions/ADR-002.md)）的已验收成果，首阶段以移动端 `v1` 协议零改动为硬指标。
2. **自有 Runtime 契约解耦引擎**：Xagent 拥有独立的本地 `Xagent Runtime Protocol`，**Orca Engine 是首个底层执行引擎实现**（可并列挂载 Computer Use Provider、Browser Provider 或未来其他执行引擎）；严禁在插件公共接口、持久化会话标识与移动端代码中耦合 Orca 特有数据结构（如 `AttachParams` 或内部 SQLite 表结构）。
3. **运行时生命周期独立**：托管 Agent 与多 Agent 编排脱离 DSH 插件进程，消除插件热更新、卸载或 DSH 重启主动杀死在途任务的问题。
4. **按需下载核心**：DSH 插件保持纯 JS 轻量分发（仅构建两个 bundle）；用户在插件内按平台按需下载并启用 `xagent-runtime`。

```mermaid
flowchart TB
  IOS["iOS"] --> V1["Xagent 现有 v1 协议 (Noise E2E / WebRTC)"]
  AND["Android"] --> V1
  DSHUI["DSH 桌面界面 (侧栏 + 托管输入框)"] --> PLUGIN["Xagent Plugin (轻量纯 JS)"]
  V1 --> PLUGIN
  PLUGIN --> NATIVE["原生 DSH Gateway"]
  PLUGIN --> ADAPTER["Runtime Adapter + 只读历史投影缓存"]
  NATIVE --> DSHSESS["原生 DSH 会话"]
  ADAPTER -->|"Xagent Runtime Protocol (本机认证 IPC / 游标补拉)"| RT["Xagent Runtime 守护进程"]
  subgraph RTBOX["独立进程与专属数据空间 (0700)"]
    RT --> ORCA["Orca Engine (首个执行引擎)"]
    RT --> CUA["Computer Use / Browser Provider (后续扩展)"]
    RT --> DB["SQLite Event Journal + Attachments"]
  end
```

## 现有模块处置与装配边界

迁移涉及 [activate](../../packages/plugin/src/index.ts) 的后端装配、附件服务和退出清理，以及 [ManagedAgentBackend.close](../../packages/plugin/src/managed-agent-backend.ts) 的任务终止逻辑。

| 现有模块 | 迁移处理方式 |
| --- | --- |
| Noise E2E / WebRTC、Server、Client Core | 保留不变 |
| iOS / Android 客户端 | 首阶段保留现有 `v1` 协议零改动；P6 新增团队/操控能力走 capability 增量扩展 |
| DSH Native Gateway | 保留，未下载 Runtime 时原生 DSH 远程立即可用 |
| Managed Composer（[ADR-002](../decisions/ADR-002.md)） | 保留，继续接管托管会话输入与内联图文提交 |
| 灵动岛及 APNs / FCM 通知 | 保留现有上报接口，事件源适配到 `Runtime Adapter` |
| `ManagedAgentBackend` | 改造为面向 `RuntimeProvider` 的协议投影、权限门禁与只读历史缓存层；插件卸载时仅断开本地订阅，不调用 `closeAll()` 杀死运行中任务 |
| `ManagedAgentRuntime` / `claude-adapter` / `codex-adapter` / `orchestration` | 过渡期保留为 `EmbeddedRuntime`；验证与迁移完成后退役，统一由独立 `ExternalRuntime` 承载 |
| `ManagedSessionStore` 与 `ctx.attachments` | 保留 `seq` 序号补拉与 `operationId` 幂等回执语义，**Xagent 对外事件与回执迁至 Runtime SQLite**；新图片存入 Runtime `attachments/`，历史旧会话与旧图片保留只读回退 |

过渡期抽象接口（上层 UI 与远端网关不感知底层引擎）：

```typescript
export interface RuntimeProvider {
  handshake(): Promise<RuntimeHandshake>
  discoverAgents(): Promise<ManagedAgentCatalog>
  createSession(input: CreateSessionInput): Promise<SessionHandle>
  resumeSession(input: ResumeSessionInput): Promise<SessionHandle>
  sendMessage(input: SendPromptInput): Promise<ManagedAgentDispatch>
  subscribe(sessionId: string, sinceSeq: number): AsyncIterable<RuntimeEvent>
  approve(sessionId: string, requestId: string, decision: 'allow-once' | 'reject-once' | 'cancel'): Promise<void>
  cancel(sessionId: string): Promise<void>
  closeSession(sessionId: string): Promise<void>
}
```

过渡完成后不再长期维护双套完整引擎，安装状态与降级能力严格收敛：

| Runtime 状态 | 对外提供能力 | 约束与实现机制 |
| --- | --- | --- |
| 未安装 | 原生 DSH 远程 + 插件内「下载并启用核心」引导卡片 | 不阻塞原生 DSH 使用 |
| 已安装且就绪 | 原生 DSH + 托管 Agent（CC / Codex / 其他 Harness）+ 多 Agent 编排 | 唯一托管执行路径 |
| 异常或校验失败 | 原生 DSH + **托管目录与最近历史只读查看** + 一键修复/回滚入口 | 只读视图由**插件侧按 `(ownerId, hostId)` 隔离的有界只读投影缓存**提供（插件不跨进程直读可能处于锁冲突或迁移失败态的 `runtime.db`，零 SQLite 依赖）；**严禁自动切回另一引擎重发在途或未知状态任务** |
| 更新中（`pending_idle` / 切换中） | 原生 DSH 正常使用；存在在途或待审批任务时推迟切换，空闲或用户确认后原子切换 | 插件升级与 Runtime 升级解耦 |

## 关键架构约束

### 引擎封装、本机流式传输与版本兼容握手

`xagent-runtime` 由「Xagent 本地认证服务（实现 `Xagent Runtime Protocol`）+ 生命周期/附件管理 + 权限与单次审批映射」包裹**固定上游版本的 Orca Engine** 组成。

- **合规自构建与第三方依赖许可边界**：按 [ADR-004](../decisions/ADR-004.md) 核对组件来源和许可，现成安装产物仅用于本机验证。静态核对已确认 `orcad-server.js` 与现行插件 `packages/plugin/dist/index.js` 均打入了 `@anthropic-ai/claude-agent-sdk`（`package.json` 声明 `SEE LICENSE IN README.md`，指向 Anthropic Commercial Terms of Service，**非 MIT**）；这属于现行 `.19` 包既有的合规待核项，必须在分发前明确再分发授权或改为外置按用户环境加载，不得从 Orca 根 MIT 许可直接外推。
- **本机流式与普通 RPC 承载选型（P0-A 实测已验证候选 A）**：静态核对与 `darwin-arm64` 隔离进程实测（`orcad-template` `1.4.322` / `c5ec58c36a`，Node `v24.22.3`）均已确认，未修改产物的 `0600` Unix Socket 虽支持单次 RPC（如 `agentSession.agents`），但调用 `agentSession.subscribeAvailability` 等流式接口会返回 `method_not_supported: requires a streaming transport`；现成流式分发仅走 WebSocket（要求完成 Orca 设备配对与 E2EE 握手）。**严禁开放任何公网或 `0.0.0.0` 网络监听**：
  - **候选 A（4 处单行最小上游补丁，P0-A 实测通过并定为首选）**：仅在分发入口做 4 处单行修改（开启 Unix Socket `allowStreaming`、移除帧路由对 `"browser.screencast"` 的硬编码限制、`handleStreamingMessage` 放行既有 `this.streamingMethods` 集合、`createOrcadRuntimeRpcServer` 设 `enableWebSocket: false`），实测 `orca-runtime.json` 即收敛为单一 `0600` Unix Socket，成功跑通 `agentSession.subscribeAvailability`、`agentSession.subscribeStatus` 与 `agentSession.subscribe` 流式分发且彻底消除 WebSocket TCP 端口。代价是每次升级上游需重放该单点补丁。
  - **候选 B（零补丁回环封装，留作备选）**：固定 `--bind 127.0.0.1 --port 0 --refuse-public` 启动受控回环 WebSocket，由包装层在内部完成配对与 E2EE 客户端桥接。因同机其他 OS 用户可触达该回环 TCP 端口且握手链路显著更重，不作为首选。
- **受控启动、`$HOME` 零污染与出站静默硬约束**：P0-A 隔离 `HOME` 进程实测发现，仅设 `ORCA_USER_DATA` **不足以阻止上游写入 `$HOME` 或发起后台检查**：
  1. **禁止全局 TUI Hook 与凭据目录越界写入**：上游默认启动会自动改写 `$HOME/.codex/{config.toml,hooks.json}`、`$HOME/.gemini/config/hooks.json`、`$HOME/.gemini/antigravity-cli/settings.json`、`$HOME/.hermes/*` 并写入 `$HOME/.orca/agent-hooks/*`（同时在内部开启一个 `127.0.0.1:<随机端口>` 的 Hook HTTP 监听），且非临时目录下 `orcadCredentialRoot` 仍指向 `$HOME/.orca` 并查询系统钥匙串 `orca-headless-secret-store`；此外还会尝试初始化 `browser-sidecar-profile`。`xagent-runtime` 最小补丁必须一并**关闭全局 Hook 自动安装器（及其内部 `127.0.0.1` 监听）、关闭浏览器 Sidecar 自动拉起，并将凭据根目录收敛进 `ORCA_USER_DATA`**，严禁修改用户个人 CLI 全局配置或与 `Orca.app` 争抢 Hook。
  2. **监听锁死与后台外连收敛**：启动必须显式注入 `ORCA_USER_DATA=<root>/engine/orca`（实测自动收紧为 `0700`）、`ORCA_TELEMETRY_DISABLED=1` 与 `ORCA_DIAGNOSTICS_DISABLED=1`，CLI 参数固定 `--bind 127.0.0.1 --no-pairing --refuse-public`（实测全程零 `0.0.0.0` / `::` 监听）；经网络调用栈追踪核实，启动期唯一的非遥测后台 `:443` HTTPS 请求为 `AgentStateRulesLiveUpdater`（`startAgentStateRulesLiveUpdates`）自动拉取 `github.com/stablyai/orca/releases/download/agent-state-rules-engine-1-next/agent-state-rules.json`（并非 CLI 版本检查），P1 最小补丁关闭该热更新器即可实现启动期纯本地零外连。
  3. **Unix Socket 宿主审批身份隔离**：上游默认将 Unix Socket 调用方标为 `{kind: "local-cli"}`（防止终端内 Agent 子进程通过 `orca` CLI 自批权限），会拒绝 `agentSession.respondToApproval` 与 `permissionMode` 变更；`xagent-runtime` 须仅对自身与插件间的受控宿主通道赋予 `{kind: "desktop"}` 身份，严禁向任何 Agent 子进程暴露该特权凭据。
- **独立升级与版本兼容契约**：外部连接须先完成本机认证与版本握手，失败则禁止业务调用。内置引擎直接返回本地能力。两个方向都要检查协议兼容性及最低版本要求，只启用双方支持的能力。

```typescript
export interface RuntimeHandshake {
  runtimeVersion: string
  protocolVersion: number
  minClientVersion: string
  schemaVersion: number
  capabilities: string[]
  engineVersion: string
}
```

| 升级/兼容场景 | 处理规则 |
| --- | --- |
| 新插件连接旧 Runtime | 若 `protocolVersion` 兼容且满足新插件最低要求则按协商 `capabilities` 降级运行；否则提示一键升级 Runtime，期间保持只读缓存可用 |
| 旧插件连接新 Runtime | 若协议兼容且插件版本不低于 `minClientVersion` 则按协商能力连接；否则拒绝写操作并提示升级插件 |
| 存在运行中或待审批任务时升级 | 标记 `pending_idle`，待所有活动轮次收敛空闲（或用户显式确认中断）后再切换进程 |
| **升级失败回滚与 SQLite Schema 保护** | **二进制回滚不等于数据库可回滚**：凡新版 Runtime 含 `schemaVersion` 升级，执行 SQLite 迁移前必须先在专属目录生成前向原子备份（`runtime.db.bak.v<prevSchema>`）；握手或自检失败触发版本回滚时，若 Schema 已变更则同步恢复升级前数据库备份，禁止旧版二进制强读高版本数据库。备份前暂停写入并取得一致性快照，迁移、握手和自检全部通过才恢复写入。一旦新版接受了业务写入，禁止直接覆盖为旧快照，需先核对新增事件、回执及附件，无法无损恢复时进入只读修复 |

### 会话归属与事件迁移

- **实例隔离**。首轮沿用插件以 Server 和 DSH 插件实例 `entryId` 划分存储的方式，每个实例使用独立根目录、锁、凭据和 Socket。Runtime 将认证连接绑定到可信 Host 上下文，对会话、订阅、缓存和附件校验 `ownerId`、`hostId`、`workspaceId` 与工作区路径。切换账号时撤销旧连接权限，清空旧视图并重新绑定，禁止凭会话 ID 跨账号访问。
- **账号环境与旧会话原位续接入口**。隔离 Orca 自身的配置、库和进程资源；Claude Code 与 Codex 沿用原会话获授权的默认或自定义 Profile。**P0-B2 实测已修正续接入口**：公开 wire 上的 `agentSession.ensure`（`IQt`）不含 `adopt` 字段，直接对新库调用会静默新建空对话；Runtime 内部必须调用 **`agentSession.create({ envelope, worktree, agent, resumeFrom: { providerSessionId } })`**（由上游内部 `transcriptImport` 校验原工作区与本地会话文件、导入历史并构造含 `adopt` 的 `AttachParams`）。自定义 `CLAUDE_CONFIG_DIR` 可直接识别，若未来支持自定义 `CODEX_HOME` 则须同步登记至 `settings.codexManagedAccounts`。缺失或不匹配时上游与 Runtime 均严格 fail-closed（`agent_session_identity_required`），保留历史只读，禁止切到默认账号或新建空白对话。
- **事件归属**。Orca Journal 记录引擎执行事实。`runtime.db` 保存 Xagent 身份映射、操作回执、对外事件及上游游标。派发前持久化操作标识和请求指纹。同一操作换内容必须拒绝（上游返回 `agent_session_operation_conflict`）。引擎已执行而本地未确认时，优先调用上游公开 RPC **`agentSession.sendRecorded({ sessionId, clientMessageId })`** 核对原操作是否已落库执行，无法判定则保留 `unknown`，禁止自动重发。
- **跨库恢复**。每次消费上游事件，在同一 SQLite 事务内提交去重记录、对外事件、相关回执与上游游标。按引擎会话和 `(epoch, sequence)` 区分上游位置。崩溃后从已提交位置补拉。遇到 epoch 改变或日志缺口，先用可核对的事件身份重建映射，无法确认衔接时暂停写入并提示修复。
- **迁移不变量**。切换前停止旧引擎对该会话写入并核对未决操作。保留原 Xagent 会话 ID、历史客户端序号和幂等回执。可导入旧记录或拼接只读历史。现行对外序号为 `sequence - 1`，旧末序号 N 后第一条新事件必须为 N+1。跨切换点补拉不重不漏，客户端无需认识引擎游标。

### 独立数据、权限控制、便携 Node 与代码签名

禁止与用户本机安装的 `Orca.app` 共用数据库、配置目录、进程锁或 Socket：

```text
<xagent-runtime-root>/         # 0700 私有目录
├── versions/<version>/        # 含便携 node 二进制、orcad bundle 与当前平台原生模块
├── current -> versions/...    # 原子版本指针，支持一键回滚
├── auth.token                 # 0600 本机连接认证凭据
├── engine/orca/               # 本实例的 Orca 配置、引擎 Journal 与锁
├── attachments/               # 托管会话图片存储（脱离 DSH ctx.attachments 依赖）
├── orchestration/             # 多 Agent 任务图与门禁状态
├── worktrees/                 # 受控隔离 Git worktree
├── runtime.sock               # 0600 本机认证 Unix Socket（Windows 为受限 Named Pipe）
└── runtime.db                 # 0600 Xagent 事件、会话映射、回执与游标
```

| 受控对象 | 权限 / 访问控制要求 |
| --- | --- |
| Runtime 私有根目录及各级子目录 | `0700`（仅当前 OS 用户可读写与进入目录） |
| Unix Domain Socket (`runtime.sock`) | `0600` |
| 本地认证凭据与数据库文件 (`auth.token` / `runtime.db`) | `0600` |
| Windows Named Pipe | 显式设置当前登录用户专属 DACL，拒绝其他本地账户连接 |

- **ABI 自包含与平台原生矩阵**：上游 `orcad.js` 运行于纯 Node（不依赖 Electron），硬性要求 **Node.js `>=24.16`（24.x 系列）或 `>=26.1`**（`1.4.322` 实测绑定 `v24.22.3`，ABI `137`，内置 `node:sqlite 3.54.1`），且当存在 `.runtime-node` / `.server-target` 时校验 `../runtimes/node-<sha256>/bin/node`（Windows 为 `node.exe`）。按 `platform-arch` 下载的核心包须绑定满足上述版本与校验要求的便携 `node`，打包时显式保证原生可执行文件具备 `0755` 权限（上游 `orcad-template` 内 `orca-provider-exec`、`spawn-helper`、`journal-file-lock` 默认 `0644`），并按目标平台实测原生组件：Unix 目标（`darwin-{arm64,x64}`、`linux-{x64,arm64}-{glibc,musl}`、`linux-x64-glibc217`）核验 `node-pty`、`@parcel/watcher`、`orca-provider-exec`（及 Linux glibc 下的 `orca-terminal-host`）；Windows 目标（`win32-{x64,arm64}`）单独核验 `orca.exe`、`windows-{registry,process-tree,security}.node`、`node-pty` 与 `@parcel/watcher`。
- **签名、公证与完整性校验**：核心包与原生可执行文件遵循各平台标准代码签名、Apple 公证（Notarization）与操作系统安全检查流程；下载器同时校验内置 Ed25519 公钥离线签名与 `SHA256SUMS`，任一校验失败立即中止并保留旧版。
- **安全与权限门禁**：远端请求仍经插件固定 allowlist 与账号/设备归属检查，**禁止手机端直接透传任意 Orca RPC**；v1 审批仅允许 `allow_once` 与 `deny`。

同一 OS 用户下的进程可能读取同一凭据。文件权限和令牌无法证明调用者一定是插件。P0 只在受控本机测试环境运行，P1 明确同用户进程的信任假设与剩余风险。Runtime 仅开放固定的托管会话方法，拒绝通用工具调用、任意命令和路径转发。默认关闭 Computer Use、Browser 与编排执行入口。后续启用编排须将每个 worktree 绑定到已授权仓库和任务，校验归属与规范路径，不扩大原工作区授权。

P4 使用项目维护的版本化发布源，插件内置可信公钥并验证签名覆盖的版本、平台和摘要清单。Linux 同样验证签名和摘要。发布前确定下载地址、过渡期新旧密钥信任范围、旧密钥撤销及紧急更新流程，拒绝仅由下载源提供的新信任根。

### 生命周期、断线补拉与审批等待边界

P0-A 先验证独立启动器拉起 Runtime、按实例加锁防止重复启动、插件退出后任务存活和显式停止。P3 再按平台决定使用独立子进程或系统服务（注意上游 macOS `launchd` 任务 label 虽按 `userDataPath` 哈希隔离如 `com.stablyai.orca.terminal.<hash>.v75`、不与 `Orca.app` 撞名，但 `AssociatedBundleIdentifiers` 写为 `com.stablyai.orca`，会在系统「登录项」中显示为 Orca 造成用户困惑；P3 若启用系统托管须评估替换为 Xagent 自有标识或由 Xagent 自有服务统一监管）。插件断开不等于卸载。若 DSH 无法区分热更新与卸载，无连接、无任务且无待审批时才按空闲期限退出。提供显式停用和卸载入口，有活动任务时等待或经用户确认中断，只清理本实例的进程与临时资源，保留历史数据。

必须严格区分**进程存活、会话恢复、任务恢复**，并明确首阶段网络通道所在进程（DSH 插件）的可达性与审批边界：

| 场景 | 首阶段目标行为（网络层仍在插件进程） |
| --- | --- |
| 手机断网 / 杀掉 App | Agent 在 Runtime 继续执行；重连后按游标补拉 |
| DSH 插件热更新 | 插件仅断开本地 Socket；Agent 继续执行，新插件启动后按 `lastSeq` 无损回放并接续实时流 |
| DSH 闪退或主动重启 | Agent 在 Runtime 继续执行；DSH 重启后重连 `runtime.sock` 恢复状态与通知上报 |
| DSH 完全退出 | 本地 Agent 继续执行；**期间远程 E2E 通道与手机推送暂停**，触发的审批按下方边界限时挂起等待 |
| Runtime 崩溃 / 电脑重启 | 不承诺原执行子进程存活；重启后从 `runtime.db` 恢复历史与会话绑定，旧审批句柄全部作废，未决操作标为 `unknown`，核对前不自动重放 |

**审批挂起与并发安全边界**（与 [BUG-029](../tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) 一并纳入回归）：

1. **最长等待超时与跨 Provider 拒绝映射（Fail-closed）**：P0-B 暂用 300 秒作为测试上限，另用短时限验证超时路径。若 Provider 有更短期限则以其为准。重连不延长等待。P0-B1 实测确认：Claude 审批项提供 `intent: "allow_once" | "allow_always" | "reject_once"`（Xagent `v1` 过滤掉 `allow_always`），而 **Codex 命令审批项提供 `{id: "accept", intent: "allow_once"}` 与 `{id: "cancel", label: "Stop"}`（无 `reject_once` intent）**；因此 `v1` 的 `allow_once` 统一映射至 `intent === "allow_once"`，`deny` 与超时优先匹配 `intent === "reject_once"`，当底层选项无单次拒绝项（如 Codex 命令审批）时回退选择 `id: "cancel"`（或调 `agentSession.cancel`）安全终止该次请求，记录原因和实际结果。正式默认超时值待 P1/P2 定案。
2. **重启句柄作废**：`xagent-runtime` 重启后，重启前未决的 `requestId` 一律失效并归档为已关闭，拒绝迟到重放。
3. **应答时刻实时验权**：DSH 离线期间 Runtime 只等待或超时拒绝，不凭缓存批准。DSH 恢复授权状态后，必须按**应答到达时刻**的最新账号与设备授权表复验；已被移除/撤权设备的旧请求直接拒绝且不消费有效句柄。
4. **全局原子单次消费**：同一 `requestId` 跨桌面与多台移动设备仅允许首个合法应答（`allow-once` / `reject-once` / `cancel`）成功一次，成功后立即广播审批关闭事件；未接管界面的被动探测不得隐式映射为 `reject-once`。

```mermaid
sequenceDiagram
  participant P as Xagent Plugin
  participant R as Xagent Runtime (SQLite)
  P->>R: handshake() & subscribe(sessionId, lastSeq=100)
  R-->>P: event 101, 102 (同步更新插件只读投影缓存)
  Note over P,R: 插件热更新或 DSH 重启（仅断开 Socket，不调 closeAll）
  Note over R: Agent 继续执行，持久化 event 103..105
  P->>R: reconnect & handshake & subscribe(sessionId, lastSeq=102)
  R-->>P: replay 103..105 (先订阅后回放，按 seq 去重)
  R-->>P: live event 106
```

## 分阶段实施路线

| 阶段 | 核心内容 | 移动端协议改动 | 准入与止损条件 |
| --- | --- | --- | --- |
| **P0-A** | 初查来源与许可后，用本机产物验证原生组件加载、无头独立启动、目录/Socket 隔离与本机流式 RPC（`agentSession.subscribe`）通路（[TASK-030](../tasks.md#task-030--独立-xagent-runtime-可行性验证)） | 无 | 无法低侵入实现独立运行、实例隔离或受控本机流式通信则止损 |
| **P0-B1** | 验证真实 CC / Codex 多轮流式对话、工具审批（允许/拒绝/取消）、双客户端并发竞争单次消费，以及零客户端断线续跑与游标补拉 | 无 | 核心多轮流式、审批单次消费或断线续跑任一不兼容则止损（**已通过**） |
| **P0-B2** | 验证现有 Xagent 旧会话原位续接（`resumeFrom`）、历史序号 `N→N+1` 连续补拉、图片输入与旧附件回退、模型/推理强度切换、操作幂等与崩溃恢复（`sendRecorded`） | 无 | 旧会话无法原位续接、序号断层或崩溃核对不可靠则止损（**已通过**） |
| **P0-C** | 锁定 MIT 源码版本，验证绑定便携 `node` 的隔离自构建、签名公证与可分发产物打包 | 无 | 自构建或合规分发维护成本不可接受则止损；三步全过才改正式插件代码 |
| **P1** | 定义 `Xagent Runtime Protocol`（含 `RuntimeHandshake`）与本地认证守护包装层 | 无 | 握手兼容矩阵、目录 `0700`/Socket `0600` 与未授权拒绝单测通过 |
| **P2** | 实现插件侧 `RuntimeProvider`、`ExternalRuntime` 适配层、有界只读历史投影缓存与附件代理（含 `ctx.attachments` 只读回退） | 无 | 覆盖 [BUG-029](../tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) 多端审批单次消费与撤权拒绝回归 |
| **P3** | 打通独立进程生命周期、SQLite 游标补拉、插件热更新/DSH 重启不断任务与灵动岛事件源适配 | 无 | 插件热更新时长任务不中断；Runtime 异常时只读缓存可用，未决操作不重发 |
| **P4** | 实现插件内按需下载、签名公证 + Ed25519/SHA-256 校验、`pending_idle` 升级与含数据库备份的版本回滚 UI | 无 | 校验失败保留旧版，跨 Schema 回滚数据无损 |
| **P5** | 全量验证现有托管会话迁移续接，完成 macOS / Windows / Linux 与手机真机联调后退役旧内置引擎 | 目标为无 | 历史托管会话正文、旧图与续聊实机验收通过 |
| **P6** | 开放多 Agent 团队协作（Coordinator / Workers / Mailbox）、`/compact`、`fork/rewind`、Computer Use 与浏览器接管 | 按需新增 capability 协商 | 跨端契约先行评审并补充 `fixtures/protocol/v1` |

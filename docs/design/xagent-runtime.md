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

`packages/plugin/src/index.ts`（现行约 344 行托管后端装配处与 654 行卸载清理处）及 `packages/plugin/src/managed-agent-backend.ts`（约 1306 行 `close()`）是核心改造切面：

| 现有模块 | 迁移处理方式 |
| --- | --- |
| Noise E2E / WebRTC、Server、Client Core | 保留不变 |
| iOS / Android 客户端 | 首阶段保留现有 `v1` 协议零改动；P6 新增团队/操控能力走 capability 增量扩展 |
| DSH Native Gateway | 保留，未下载 Runtime 时原生 DSH 远程立即可用 |
| Managed Composer（[ADR-002](../decisions/ADR-002.md)） | 保留，继续接管托管会话输入与内联图文提交 |
| 灵动岛及 APNs / FCM 通知 | 保留现有上报接口，事件源适配到 `Runtime Adapter` |
| `ManagedAgentBackend` | 改造为面向 `RuntimeProvider` 的协议投影、权限门禁与只读历史缓存层；插件卸载时仅断开本地订阅，不调用 `closeAll()` 杀死运行中任务 |
| `ManagedAgentRuntime` / `claude-adapter` / `codex-adapter` / `orchestration` | 过渡期保留为 `EmbeddedRuntime`；验证与迁移完成后退役，统一由独立 `ExternalRuntime` 承载 |
| `ManagedSessionStore` 与 `ctx.attachments` | 保留 `seq` 序号补拉与 `operationId` 幂等回执语义，**权威事件库迁至 Runtime SQLite**；新图片存入 Runtime `attachments/`，历史旧会话与旧图片保留只读回退 |

过渡期抽象接口（上层 UI 与远端网关不感知底层引擎）：

```typescript
export interface RuntimeProvider {
  handshake?(): Promise<RuntimeHandshake>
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

### 1. 外包适配、本机流式传输与版本兼容握手

`xagent-runtime` 由「Xagent 本地认证服务（实现 `Xagent Runtime Protocol`）+ 生命周期/附件管理 + 权限与单次审批映射」包裹**固定上游版本的 Orca Engine** 组成。

- **合规自构建**：最终分发产物必须基于核实 MIT 许可的源码自编译构建并附带 `ORCA-LICENSE`，禁止拆解商业安装包二进制二次分发。
- **本机流式与普通 RPC 统一承载**：Orca 内部普通 RPC 与流式订阅（如 `agentSession.subscribe`、`agentSession.subscribeAvailability`）在分发层具有不同传输能力要求（WebSocket 流式分发）。`xagent-runtime` 须在本机受控 IPC / Unix Socket（或 Named Pipe）之上完成对 Orca 流式接口的承载与转发，**严禁开放任何公网或 `0.0.0.0` 网络监听**（由 P0-A 实测确认最优本机承载方式与是否需最小分发层补丁）。
- **独立升级与版本兼容契约**：插件连接 `runtime.sock` 首帧执行握手校验：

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
| 旧插件连接新 Runtime | 若插件版本不低于 `minClientVersion` 则正常连接；否则拒绝写操作并提示升级插件 |
| 存在运行中或待审批任务时升级 | 标记 `pending_idle`，待所有活动轮次收敛空闲（或用户显式确认中断）后再切换进程 |
| **升级失败回滚与 SQLite Schema 保护** | **二进制回滚不等于数据库可回滚**：凡新版 Runtime 含 `schemaVersion` 升级，执行 SQLite 迁移前必须先在专属目录生成前向原子备份（`runtime.db.bak.v<prevSchema>`）；握手或自检失败触发版本回滚时，若 Schema 已变更则同步恢复升级前数据库备份，禁止旧版二进制强读高版本数据库 |

### 2. 独立数据、权限控制、便携 Node 与代码签名

禁止与用户本机安装的 `Orca.app` 共用数据库、配置目录、进程锁或 Socket：

```text
<xagent-runtime-root>/         # 0700 私有目录
├── versions/<version>/        # 含便携 node 二进制、orcad bundle 与当前平台原生模块
├── current -> versions/...    # 原子版本指针，支持一键回滚
├── auth.token                 # 0600 本机连接认证凭据
├── sessions/                  # 会话映射与幂等回执索引
├── attachments/               # 托管会话图片存储（脱离 DSH ctx.attachments 依赖）
├── orchestration/             # 多 Agent 任务图与门禁状态
├── worktrees/                 # 受控隔离 Git worktree
├── runtime.sock               # 0600 本机认证 Unix Socket（Windows 为受限 Named Pipe）
└── runtime.db                 # 0600 SQLite Event Journal（唯一权威事件写入方）
```

| 受控对象 | 权限 / 访问控制要求 |
| --- | --- |
| Runtime 私有根目录及各级子目录 | `0700`（仅当前 OS 用户可读写与进入目录） |
| Unix Domain Socket (`runtime.sock`) | `0600` |
| 本地认证凭据与数据库文件 (`auth.token` / `runtime.db`) | `0600` |
| Windows Named Pipe | 显式设置当前登录用户专属 DACL，拒绝其他本地账户连接 |

- **ABI 自包含**：按 `platform-arch` 下载的核心包内附带编译时匹配的便携 `node` 可执行文件，消除 `node-pty`、`@parcel/watcher`、`orca-provider-exec` 等原生组件因用户环境或 DSH 升级引起的 ABI 冲突。
- **签名、公证与完整性校验**：核心包与原生可执行文件遵循各平台标准代码签名、Apple 公证（Notarization）与操作系统安全检查流程；下载器同时校验内置 Ed25519 公钥离线签名与 `SHA256SUMS`，任一校验失败立即中止并保留旧版。
- **安全与权限门禁**：远端请求仍经插件固定 allowlist 与账号/设备归属检查，**禁止手机端直接透传任意 Orca RPC**；v1 审批仅允许 `allow_once` 与 `deny`。

### 3. 生命周期、断线补拉与审批等待边界

必须严格区分**进程存活、会话恢复、任务恢复**，并明确首阶段网络通道所在进程（DSH 插件）的可达性与审批边界：

| 场景 | 首阶段目标行为（网络层仍在插件进程） |
| --- | --- |
| 手机断网 / 杀掉 App | Agent 在 Runtime 继续执行；重连后按游标补拉 |
| DSH 插件热更新 | 插件仅断开本地 Socket；Agent 继续执行，新插件启动后按 `lastSeq` 无损回放并接续实时流 |
| DSH 闪退或主动重启 | Agent 在 Runtime 继续执行；DSH 重启后重连 `runtime.sock` 恢复状态与通知上报 |
| DSH 完全退出 | 本地 Agent 继续执行；**期间远程 E2E 通道与手机推送暂停**，触发的审批按下方边界限时挂起等待 |
| Runtime 崩溃 / 电脑重启 | 不承诺原执行子进程存活；重启后从 `runtime.db` 恢复历史与会话绑定，旧审批句柄全部作废，未决操作标为 `unknown`，核对前不自动重放 |

**审批挂起与并发安全边界**（与 [BUG-029](../tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) 一并纳入回归）：

1. **最长等待超时（Fail-closed）**：挂起审批设置明确最长等待时间（不超过底层 Provider 自身的工具审批超时阈值）；超时未获应答自动按拒绝/取消收敛并写入事件日志，禁止永久悬挂子进程。
2. **重启句柄作废**：`xagent-runtime` 重启后，重启前未决的 `requestId` 一律失效并归档为已关闭，拒绝迟到重放。
3. **应答时刻实时验权**：DSH 重新上线或移动设备提交审批决定时，必须按**应答到达时刻**的最新账号与设备授权表复验；已被移除/撤权设备的旧请求直接拒绝且不消费有效句柄。
4. **全局原子单次消费**：同一 `requestId` 跨桌面与多台移动设备仅允许首个合法应答（`allow-once` / `reject-once` / `cancel`）成功一次，成功后立即广播审批关闭事件；未接管界面的被动探测不得隐式映射为 `reject-once`。

```mermaid
sequenceDiagram
  participant P as Xagent Plugin
  participant R as Xagent Runtime (SQLite)
  P->>R: handshake() & subscribe(sessionId, lastSeq=100)
  R-->>P: event 101, 102 (同步更新插件只读投影缓存)
  Note over P,R: 插件热更新或 DSH 重启（仅断开 Socket，不调 closeAll）
  Note over R: Agent 继续执行，持久化 event 103..105
  P->>R: reconnect & subscribe(sessionId, lastSeq=102)
  R-->>P: replay 103..105 (先订阅后回放，按 seq 去重)
  R-->>P: live event 106
```

## 分阶段实施路线（P0–P6）

| 阶段 | 核心内容 | 移动端协议改动 | 准入与止损条件 |
| --- | --- | --- | --- |
| **P0-A** | 借本机已有构建快速验证无头独立启动、目录/Socket 隔离与本机流式 RPC（`agentSession.subscribe`）通路（[TASK-030](../tasks.md#task-030--独立-xagent-runtime-可行性验证)） | 无 | 核心服务无法独立无头运行或需公网端口则止损 |
| **P0-B** | 验证真实 CC / Codex 对话、单次审批/超时边界、断线补拉，以及**现有 Xagent 旧会话经 Orca `AttachParams` 原位续接** | 无 | 核心会话/审批语义不兼容或旧会话无法迁移续接则止损 |
| **P0-C** | 锁定 MIT 源码版本，验证绑定便携 `node` 的隔离自构建、签名公证与可分发产物打包 | 无 | 自构建或合规分发维护成本不可接受则止损；三步全过才改正式插件代码 |
| **P1** | 定义 `Xagent Runtime Protocol`（含 `RuntimeHandshake`）与本地认证守护包装层 | 无 | 握手兼容矩阵、目录 `0700`/Socket `0600` 与未授权拒绝单测通过 |
| **P2** | 实现插件侧 `RuntimeProvider`、`ExternalRuntime` 适配层、有界只读历史投影缓存与附件代理（含 `ctx.attachments` 只读回退） | 无 | 覆盖 [BUG-029](../tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) 多端审批单次消费与撤权拒绝回归 |
| **P3** | 打通独立进程生命周期、SQLite 游标补拉、插件热更新/DSH 重启不断任务与灵动岛事件源适配 | 无 | 模拟插件卸载重装与 Runtime 异常时只读历史缓存可用、长任务不中断 |
| **P4** | 实现插件内按需下载、签名公证 + Ed25519/SHA-256 校验、`pending_idle` 升级与含数据库备份的版本回滚 UI | 无 | 校验失败保留旧版，跨 Schema 回滚数据无损 |
| **P5** | 全量验证现有托管会话迁移续接，完成 macOS / Windows / Linux 与手机真机联调后退役旧内置引擎 | 目标为无 | 历史托管会话正文、旧图与续聊实机验收通过 |
| **P6** | 开放多 Agent 团队协作（Coordinator / Workers / Mailbox）、`/compact`、`fork/rewind`、Computer Use 与浏览器接管 | 按需新增 capability 协商 | 跨端契约先行评审并补充 `fixtures/protocol/v1` |

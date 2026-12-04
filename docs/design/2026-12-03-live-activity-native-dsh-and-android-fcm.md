# Xagent 全会话实时状态采集与 Android FCM 独立推送实施方案

日期：2026-12-03  
目标仓库：`Xagent`（`packages/protocol`、`packages/plugin`、`apps/server`）  
状态：**Host 统一 `liveActivity/track`（含原生 DSH 采集 + 白名单放行）与 Server 独立 `/api/v1/android/fcm/*` 模块代码已落地**；待完成预算内单测门禁与测试环境双端真机联调（移动端配套接线见下方关联文档）。  
关联移动端设计：
- Android：`../Xagent-Android/docs/design/android-conversation-live-updates.md`、`../Xagent-Android/docs/design/2026-12-03-subsecond-resume-reconnect.md`
- iOS：`../Xagent-iOS/docs/fork/2026-12-01-ios-remote-session-recovery.md`、`../Xagent-iOS/docs/fork/2026-12-03-ios-subsecond-resume-reconnect.md`、本仓 `docs/design/ios-live-activity-protocol.md`

---

## 1. 背景与设计切分原则

移动端（iOS / Android）的本地秒开缓存、2s 唤醒探活、单机直查与已配对主机串行快切已在各自客户端侧闭环。`Xagent` 仓库（电脑端 Host 插件 + `agent.xcodex.vip` Server）承接剩余的**全会话状态采集**与**离线远程推送**底座，需同时支撑 iOS 与 Android 两端。

为保持最小改动面、零耦合与向后兼容，采用 **「上游采集共用一份，下游推送接口平级分开」** 的架构切分：

1. **Host 插件状态采集只写一份（iOS + Android 共用）**：电脑上的原生 DSH、Claude Code、Codex 处于什么状态与手机系统无关。Host 插件统一提供 `liveActivity/track`（保留 `managedAgent/trackLiveActivity` 兼容旧端），将原生 DSH 纳入与托管会话一致的 `runRef + revision` 7 态采集与 Server 许可/状态上报。
2. **Server 推送接口按平台彻底分开（互不破坏）**：
   - **iOS 侧保持现有 `/api/v1/ios/liveActivity/*` 与 `apns.ts` 不变**（匹配 Apple ActivityKit 每张卡片独立临时 token + `activityId` + 延迟 `end` 机制）；
   - **Android 侧平行新增 `/api/v1/android/fcm/*` 与 `fcm.ts`**（匹配 Google FCM 整机单长效设备 token + Data-only 消息唤醒原生通知机制，无需 `activityId` 与延迟 `end`）。
3. **严守端到端加密（Noise IK）隐私边界**：`sessionId`、会话标题、命令、文件路径、审批参数和提问正文只留在加密业务通道与手机本地 `runRef ↔ { hostId, sessionId, title }` 映射中，**严禁进入 Host → Server 上报体、数据库、日志或 APNs/FCM 载荷**。

---

## 2. 源码核查发现的 3 个现存问题（需在本轮一并修复）

经逐行核对本仓现有代码，在扩展新能力前需同步修补以下三处现存缺陷：

1. **`HARNESS_REMOTE_ALLOWLIST` 漏放行跟踪 RPC（P0 阻断）**
   - **位置**：`packages/plugin/src/harness-remote-bridge.ts:166-168`、`assertAllowed()`（`:701-704`）。
   - **现象**：白名单目前仅有 `'managedAgent/agents'` 与 `'managedAgent/create'`，未包含 `'managedAgent/trackLiveActivity'`。移动端经加密隧道 `harness.remote.call` 调用跟踪接口时会被直接拦截为 `METHOD_NOT_ALLOWED`，无法到达 `ManagedAgentBackend.trackLiveActivity`。
   - **修复**：在 `HARNESS_REMOTE_ALLOWLIST` 中同时加入 `'managedAgent/trackLiveActivity'` 与新入口 `'liveActivity/track'`。

2. **设备解绑未级联清理推送绑定与订阅许可（P1 越权残留）**
   - **位置**：`apps/server/src/server.ts:441-443`（`DELETE /api/v1/devices/self`）→ `apps/server/src/store.ts:213`（`revoke(id)`）。
   - **现象**：`store.revoke(id)` 仅标记设备 `revoked = true` 并删除登录 `tokens`，未调用 `clearLiveActivityForDevice(id)`，也未清理 `liveActivityBindings` 中的该设备记录，解绑后仍会继续收到该轮状态推送。
   - **修复**：在 `store.revoke(id)` 中级联清理该设备的 `liveActivityPermissions`、`liveActivityBindings` 及新增的 Android FCM 设备绑定。

3. **跃迁提醒去重账本与 iOS 零改动裁定（已确认）**
   - **裁定**：本轮 **`apps/server/src/apns.ts` 与 `/api/v1/ios/liveActivity/*` 保持零改动**（iOS 的 `aps.alert` 需后续与 iOS 客户端本地化 `loc-key` 配套后再开启）；将「首次进入 `waiting_approval / waiting_input / done / failed` 触发单次提醒、同状态新 `revision` 静默刷卡」抽为独立纯函数先在新增的 **Android FCM 模块**落地生效。

---

## 3. 具体改动清单与实现设计

### 3.1 `packages/protocol`：协议 Schema 向后兼容扩展

**修改文件**：`packages/protocol/src/index.ts`（及对应导出测试）

1. **`liveActivityStateReportSchema`（Host → Server 状态上报体）**：
   在保留既有 4 个必填字段的基础上，增加两个可选字段（旧版插件不传仍合法）：
   ```ts
   export const liveActivitySourceSchema = z.enum(['dsh', 'claude', 'codex'])

   export const liveActivityStateReportSchema = z.object({
     runRef: z.string().min(1).max(64),
     revision: z.number().int().positive(),
     state: liveActivityStateSchema, // 'running' | 'waiting_approval' | 'waiting_input' | 'done' | 'failed' | 'stopped' | 'ended'
     occurredAt: z.number().int().nonnegative(),
     sinceMs: z.number().int().nonnegative().optional(),
     source: liveActivitySourceSchema.optional(),
   }).strict()
   ```
   - `sinceMs`：本轮开始时间（Unix 毫秒），供 Android 在进程被杀期间收到离线 FCM 时仍能准确显示正计时器。
   - `source`：任务来源枚举（`'dsh' | 'claude' | 'codex'`），供移动端锁屏/展开卡展示来源标识。

2. **新增错误码常量（若 `errorCodes` 集中维护）**：
   - 保持 `TURN_CHANGED`、`RUN_NOT_OWNED_BY_HOST`；新增通用无活跃轮次错误码 `TURN_NOT_ACTIVE`（旧入口继续保留或兼容 `MANAGED_TURN_NOT_ACTIVE`）。

---

### 3.2 `packages/plugin`：Host 全会话统一跟踪与原生 DSH 采集

**涉及文件**：
- 新增：`packages/plugin/src/native-live-activity.ts`
- 修改：`packages/plugin/src/managed-agent-backend.ts`
- 修改：`packages/plugin/src/managed-agent-gateway.ts`
- 修改：`packages/plugin/src/harness-remote-bridge.ts`
- 修改：`packages/plugin/src/index.ts`

#### （1）新增原生 DSH 轮次状态采集器 `native-live-activity.ts`
- **独立事件源**：在插件启动时通过本机 `rawGateway.open('$events', { args: {} }, signal)` 订阅 DSH Gateway 全局事件流（**严禁依赖某台手机的 `session/follow` 连接**，确保手机锁屏断连后电脑端仍持续采集并上报）。断流时带有限退避重连，插件关闭时 abort。
- **单会话状态机与重算规则（与 `ManagedAgentBackend` 完全对齐）**：
  - 按 `sessionId` 维护活跃轮次捕获 `{ runRef, sinceMs, revision, state, occurredAt, pendingApprovals: Set<string>, pendingQuestions: Set<string> }`：
  - **轮次开始**（`turn/start`）：生成新 UUID `runRef`，`sinceMs = eventTime || Date.now()`，`revision = 1`，`state = 'running'`，触发 `reporter({ runRef, revision, state, occurredAt, sinceMs, source: 'dsh' })`。
  - **阻塞请求增删重算**（每次变更重算整轮状态，状态未变不上报）：
    - 收到本会话未决审批（`approval/request`）→ 加入 `pendingApprovals`；收到审批响应/撤回（`approval/resolved` / `request/cancelled`）→ 移除；
    - 收到本会话未决提问（`userQuestions` / `question` 挂起）→ 加入 `pendingQuestions`；问题回答或取消 → 移除；
    - 优先级：`pendingApprovals.size > 0` ⇒ `'waiting_approval'`；否则 `pendingQuestions.size > 0` ⇒ `'waiting_input'`；否则（轮次未结束）⇒ `'running'`。
  - **轮次结束**（`turn/end`）：
    - `completed` / `max-tokens` ⇒ `'done'`
    - `aborted` / `interrupted` ⇒ `'stopped'`
    - `error` / `blocked` ⇒ `'failed'`
    - 其他已确认结束但原因未知 ⇒ `'ended'`
    - 递增 `revision` 上报终态（带 `sinceMs`、`source: 'dsh'`），并清理该 `sessionId` 的活跃捕获（令牌流 `assistant/stream` 与计时跳秒绝不触发上报；Host 自身断网缓存最新待发状态，恢复连接后幂等重报）。

#### （2）托管会话补齐 `source` 与 `sinceMs` 上报（`managed-agent-backend.ts`）
- `liveCapture()`（`:85-96`）上报时带上 `sinceMs: capture.sinceMs` 和 `source: normalizeSource(session.agentId)`（Claude Code 归一为 `'claude'`，Codex 归一为 `'codex'`）。
- `trackLiveActivity()`（`:110-124`）返回值新增 `source` 字段：
  ```ts
  return {
    runRef: current.runRef,
    state: current.state,
    revision: current.revision,
    occurredAt: current.occurredAt,
    sinceMs: capture.sinceMs,
    source: normalizeSource(session.agentId),
  }
  ```
  - 归一化规则（已核对 `managed-agents/index.ts`）：`'claude'` / `'claude-code'` → `'claude'`，`'codex'` → `'codex'`；遇到其他扩展 ACP agent（如 `'pi'` / `'opencode'`）时返回 `undefined`（省略可选的 `source` 字段），绝不抛校验异常。

#### （3）统一路由入口 `liveActivity/track`（`managed-agent-gateway.ts` + `harness-remote-bridge.ts`）
- 在 `HARNESS_REMOTE_ALLOWLIST`（`harness-remote-bridge.ts:166`）加入：
  - `'liveActivity/track'`
  - `'managedAgent/trackLiveActivity'`
- 在 `installManagedAgentGateway`（或独立安装的 LiveActivity 路由层，兼顾 `managedAgents.enabled === false` 的纯原生 DSH 场景！）处理 `liveActivity/track`：
  1. 校验 `isLiveOwner(peer)`，并从连接级 `peer.peerDeviceId` 提取已认证手机 `deviceId`（缺失则报 `DEVICE_IDENTITY_REQUIRED`，绝不读取请求体自报身份）；
  2. 解析请求 `{ request: { sessionId } }`；
  3. 若 `managedBackend` 启用且拥有该 `sessionId`（先查内存，未命中调一次 `backend.catalog(signal)` 覆盖 Host 重启后直连恢复），委托给 `managedBackend`；
  4. 否则委托给 `NativeLiveActivityTracker.track(sessionId, deviceId, signal)`：先校验原生会话存在，读取当前活跃 `capture`（不存在则抛 `code: 'TURN_NOT_ACTIVE'`），调用 `runtime.registerLiveActivityPermission(capture.runRef, deviceId)` 向 Server 登记 `(runRef, deviceId)` 许可，返回前再次核对 `current?.runRef === capture.runRef`（若期间换轮则抛 `code: 'TURN_CHANGED'`）。

---

### 3.3 `apps/server`：新增平级独立的 Android FCM 模块（不动 iOS 现有接口）

**涉及文件**：
- 新增：`apps/server/src/fcm.ts`
- 修改：`apps/server/src/config.ts`、`apps/server/src/main.ts`（环境变量解析，可选启用）
- 修改：`apps/server/src/store.ts`
- 修改：`apps/server/src/server.ts`

#### （1）Server 配置项（`Config.liveActivityFcm`，可选无凭据启动）
与 `liveActivityApns` 对称，未配置时 Server 正常启动并存储状态/绑定，投递层静默跳过：
```ts
liveActivityFcm?: {
  projectId: string
  clientEmail: string
  /** Service Account PKCS#8 private key PEM */
  privateKeyPem: string
  /** 可选覆盖，便于本地单测模拟 OAuth2 与 FCM HTTP v1 端点 */
  tokenUrl?: string
  endpointOrigin?: string
  requestTimeoutMs?: number
}
```
- `apps/server/src/fcm.ts` 使用 Node 内置 `node:crypto`（`createSign('RSA-SHA256')`）签发 Google Service Account JWT 向 `https://oauth2.googleapis.com/token` 换取短期 Bearer token（内存缓存，提前 5 分钟续期），再通过 `fetch` 调用 `POST ${endpointOrigin}/v1/projects/${projectId}/messages:send`，**不引入庞大的 `firebase-admin` 依赖**。
- 日志严禁输出 `fcmToken`、`privateKeyPem` 和 OAuth `access_token`。

#### （2）新增 Android 独立 HTTP 路由（`apps/server/src/server.ts`）
与 `/api/v1/ios/liveActivity/*` 平级并列，全部要求 `deviceAuth(req)` 且 `role === 'client'`，`deviceId` 一律取自鉴权上下文：

1. **注册/更新设备 FCM Token 与通知偏好：`POST /api/v1/android/fcm/register`**
   - 请求体（Zod `.strict()`）：
     ```json
     {
       "fcmToken": "<1..4096 chars>",
       "prefs": {
         "enabled": true,
         "live": true,
         "approval": true,
         "question": true,
         "done": true,
         "failed": true
       }
     }
     ```
     （`prefs` 可选，缺省默认全 `true`。）
   - 行为：按 `androidDeviceId` 幂等覆盖保存该设备的 `fcmToken` 与 `prefs`（若同一 `fcmToken` 曾挂在同一账号旧 `deviceId` 下，清理旧记录防止一机双推）。返回 `200 { registered: true }`。
   - **关键优势**：Android 整机只有一个长效 `fcmToken`，App 登录或 token 轮换时调一次即可；每轮任务开始时，Host 调 `/api/v1/host/liveActivity/permission` 登记 `(runRef, deviceId)` 后自动命中该设备的 `fcmToken`，**手机每轮无需再发额外注册请求**。

2. **注销设备 Token 或退订指定轮次：`POST /api/v1/android/fcm/unregister`**
   - 请求体（Zod `.strict()`）：
     ```json
     {
       "fcmToken": "<可选：匹配时才删设备 token，防旧请求误删新轮换 token>",
       "runRef": "<可选：仅撤销本设备对该 runRef 的订阅许可，用于手机换卡或划掉通知>"
     }
     ```
   - 行为：
     - 传了 `runRef`：仅从 `liveActivityPermissions[runRef].devices` 移除当前 `deviceId`，不影响整机 `fcmToken` 和后续新轮次；
     - 未传 `runRef`：移除当前 `deviceId` 的 `androidFcmBindings`（若传了 `fcmToken` 则仅当 token 一致时移除）。
   - 返回 `200 { unregistered: true }`。

3. **设备解绑级联清理（修补 `store.revoke`）**：
   - `DELETE /api/v1/devices/self` → `store.revoke(deviceId)` 同步清理：
     - `liveActivityPermissions` 中所有包含 `deviceId` 的条目；
     - `liveActivityBindings`（iOS）中 `iosDeviceId === deviceId` 的所有条目；
     - `androidFcmBindings`（Android）中 `deviceId` 对应的条目及在途重试状态。

#### （3）状态分发、逐设备提醒去重与重试（`apps/server/src/store.ts`）

1. **存储结构扩展（兼容既有 `dataFile` JSON 迁移，缺省为空对象 `{}`）**：
   - `liveActivity[runRef]`：扩充保存可选的 `sinceMs` 与 `source`；
   - `androidFcmDevices[deviceId]`：`{ ownerId, deviceId, fcmToken, prefs, updatedAt }`；
   - `androidRunDeliveries["${runRef}|${deviceId}"]`：`{ hostDeviceId, runRef, deviceId, deliveredRevision, pendingRevision?, pushInFlight?, retryCount?, nextRetryAt?, permanentFailedRevision?, lastAlertedState? }`（已完成终态投递或超过 24 小时的陈旧记录在 `tick` / 保存时定期淘汰，避免文件无限增长）。

2. **单次跃迁提醒判定规则（`shouldAlert`，iOS 与 Android 一致）**：
   - 需提醒的目标状态集合：`ALERT_STATES = {'waiting_approval', 'waiting_input', 'done', 'failed'}`。
   - 对每台目标设备独立计算：
     - 当前 `state ∈ ALERT_STATES`；
     - 该设备对本轮记录的上一次状态 `lastSeenState !== state`（即**首次跃迁进入该状态**；同一状态下的新 `revision` 不重复响铃；若从 `waiting_approval` 恢复 `running` 后再次进入 `waiting_approval`，因状态发生了变化，允许再次提醒）；
     - 设备 `prefs.enabled === true` 且对应状态开关（`approval / question / done / failed`）为 `true`；
     - 满足以上全部条件则 `alert = true`，否则 `alert = false`。

3. **FCM HTTP v1 Data-only 报文格式（`apps/server/src/fcm.ts`）**：
   必须使用 **纯 `data` 消息**（禁止带顶层 `notification` 字段，否则 Android App 后台被杀时系统会弹默认简陋通知而不进 `FcmPushService.kt` 渲染灵动岛/锁屏卡）：
   ```json
   {
     "message": {
       "token": "<fcmToken>",
       "android": {
         "priority": "high",
         "ttl": "3600s",
         "collapse_key": "live_<runRef>"
       },
       "data": {
         "v": "1",
         "hostDeviceId": "<hostDeviceId>",
         "runRef": "<runRef>",
         "state": "waiting_approval",
         "revision": "3",
         "occurredAt": "1764748000000",
         "sinceMs": "1764747950000",
         "source": "dsh",
         "expiresAt": "1764751600000",
         "alert": "1"
       }
     }
   }
   ```
   - `priority`：`alert === "1"` 时为 `"high"`（穿透 Android Doze 立即唤醒提醒），`alert === "0"` 时可用 `"high"`（保障灵动岛实时跳变）或按需降为 `"normal"`；
   - `expiresAt`：终态（`done / failed / stopped / ended`）按首次进入终态时间 `+ 3_600_000`（1 小时窗口，与客户端 `ENDING_TIMEOUT_MS` 对齐），非终态按 `occurredAt + 600_000`。
   - **错误分类与重试**：
     - HTTP `200`：更新 `deliveredRevision = state.revision` 及 `lastSeenState`；
     - FCM `UNREGISTERED`（404）或 token 格式失效（400 `INVALID_ARGUMENT` 且原因为 bad registration token）：仅删除该设备的 `androidFcmDevices[deviceId]`（若 token 未轮换），停止重试；
     - HTTP `429` / `5xx` / 网络超时：保留 `pendingRevision`，复用 `server.ts` 现有的 1s `tickLiveActivityDelivery()` 指数退避重发**当前最新状态**（与 iOS `redeliverPendingLiveActivity` 一致，合并中间过时版本）；
     - 其他 4xx（如服务端凭据错误 `SENDER_ID_MISMATCH` / `THIRD_PARTY_AUTH_ERROR`）：记录 `permanentFailedRevision` 与脱敏日志，禁止同一 revision 死循环重试。

---

## 4. 实施顺序与测试门禁（遵循本仓 `AGENTS.md`）

> **测试预算硬约束**：所有本地类型检查、单测与构建必须通过 `scripts/check-with-budget.py` 串行运行，资源不超过空闲 CPU/内存的三分之一（生产机上限单核 / 2 GiB），测试结束释放全部子进程，日常开发在 `dev` 或特性分支进行，未经授权不触碰生产服务。

### 分步落地顺序

1. **Step 1 — 协议与白名单先行（`packages/protocol` + `packages/plugin`）**
   - 扩充 `liveActivityStateReportSchema`（可选 `sinceMs`、`source`）；
   - 修补 `HARNESS_REMOTE_ALLOWLIST` 放行 `'managedAgent/trackLiveActivity'` 与 `'liveActivity/track'`；
   - 给 `ManagedAgentBackend.trackLiveActivity` 补 `source` 返回与 `sinceMs/source` 上报。

2. **Step 2 — 原生 DSH 状态采集器与统一 `liveActivity/track`（`packages/plugin`）**
   - 实现 `native-live-activity.ts`（订阅本机 `$events` 流，7 态归约 + 重算规则）并接入 `liveActivity/track` 路由（含 `managedAgents.enabled === false` 时的纯原生 DSH 场景）。
   - **必补单测**：
     - 原生 DSH：`turn/start → approval/request → 批准恢复 running → question → 回答恢复 running → turn/end (completed / aborted / error)` 全链路 `revision` 单调递增；
     - 手机经过真实 `HarnessRemoteBridge` 调用 `liveActivity/track` 与 `managedAgent/trackLiveActivity` 不再被 `METHOD_NOT_ALLOWED` 拒绝；
     - 无活跃轮次返回 `TURN_NOT_ACTIVE`，登记许可期间换轮返回 `TURN_CHANGED`，无 `peerDeviceId` 拒绝授权。

3. **Step 3 — Server Android FCM 独立通道与解绑修复（`apps/server`）**
   - 修复 `store.revoke(deviceId)` 级联清理；
   - 实现 `apps/server/src/fcm.ts`（RS256 OAuth2 token 换取与缓存 + HTTP v1 Data 发送器，支持注入模拟端点测试）；
   - 在 `store.ts` 与 `server.ts` 接入 `/api/v1/android/fcm/register`、`/api/v1/android/fcm/unregister`、逐设备单次提醒判定、乱序合并重试与 `UNREGISTERED` 失效清理。
   - **必补单测（模拟 APNs + 模拟 FCM 双通道同时挂载）**：
     - 同一账号下 1 台 iPhone + 1 台 Android 同时订阅同一 `runRef`：Host 上报一次状态，iPhone 收到 APNs `liveactivity`、Android 收到 FCM `data`，互不干扰；
     - 同一 `waiting_approval` 连续上报两次不同 `revision`，`alert` 仅首次为 `"1"`、第二次为 `"0"`；恢复 `running` 后再次进入 `waiting_approval`，`alert` 重新为 `"1"`；
     - 同账号未调用 `track` 授权的第二台 Android 手机收不到该轮推送；跨 Host 伪造 `runRef` 返回 `409 RUN_NOT_OWNED_BY_HOST`；
     - FCM 返回 `429/503` 后退避重发最新 `revision`（跳过中间已过时状态）；返回 `404 UNREGISTERED` 仅摘除失效 token；`DELETE /api/v1/devices/self` 彻底停止该设备后续推送；
     - `dataFile` 旧存档无新增字段时平滑加载，不丢既有用户与设备数据。

4. **Step 4 — 四端联调验收**
   - 部署带 APNs + FCM 配置的测试环境，升级测试机 Host 插件；
   - 分别用 **原生 DSH、Claude Code、Codex** 在 iPhone 与 Android 真机验证：发起任务 → 锁屏 / 杀后台 → 电脑触发审批 → 手机灵动岛/任务卡实时变「待审批」且仅响一次 → 电脑批准恢复「运行中」→ 完成后保留 1 小时结果卡并可点击回原会话。

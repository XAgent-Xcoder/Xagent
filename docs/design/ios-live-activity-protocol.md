# iOS Live Activity 推送协议（草案 v2，待与 iOS Agent 冻结）

日期：2026-11-24。配套设计见 `ios-live-activity.md`（同一目录）。本文是交付顺序第 1 条要求的共享协议样例与两个 harness 的事件映射，冻结后才实现 Host 与 Server。尚未实现，未运行测试，未部署。v2 修订 APNs 报文格式、ContentState 两端统一、归属建立时机、多设备 token 作用域、状态切换重算规则，并记录实际授权粒度。

## 1. 状态枚举（线上共 7 个）

`running` / `waiting_approval` / `waiting_input` / `done` / `failed` / `stopped` / `ended`

- `running`：本轮执行中（包括阻塞请求全部解除后的恢复，与初始开始是同一状态）。
- `waiting_approval`：本轮有未决权限请求。
- `waiting_input`：本轮有未决问题且**无**待审批项；两者并存时 `waiting_approval` 优先。
- `done` / `failed`：本轮结束且原因已确认。
- `stopped`：本轮结束且已确认被中断。
- `ended`：已确认本轮结束，但结束原因未知。稳定的中性终态，iOS 显示「已结束」。覆盖两类情况：SDK 中断结果尚未验证（Claude Code，见 §5），以及用户在电脑端直接中断而 Host 未记录到取消意图。Host 掉线或进程失联时，连「本轮已结束」都未确认，不进入任何终态，显示状态可能过期。

Codex 的 `turn-completed` 三态（completed / interrupted / failed，`codex-adapter.ts:114`）与 `done / stopped / failed` 一一对应，无占位需求。

## 2. runRef

Host 为本轮分配的不透明标识（UUID v4），建立与本机 Host 设备、会话、轮次的映射；会话的下一轮获得新 runRef。线上传输与存储中不携带任何路径、会话 ID、标题或主机名。Host 掉线、重连都不改变 runRef。

> **与 iOS taskKey 的对账（待 iOS 确认）**：iOS 计划用 `taskKey = "host|sessionId|sinceMs"` 放进不可变的 `ActivityAttributes`，并把 `host`/`sessionId` 放进推送字典拼 `widgetURL`。这与本文「runRef 不携带 sessionId」的原则冲突。两个可选方案需 iOS 选定：① taskKey 用 `host|runRef|sinceMs`，`widgetURL` 路由也改用 runRef，Host 在本地解析 runRef → 会话；② 保留 sessionId 仅用于 `widgetURL` 路由（不进 ContentState 与推送的可变部分），runRef 仍作订阅与状态归属的权威标识。冻结前必须二选一并同步 iOS 计划文件。

## 3. 五个操作与传输

前三个走 Host/iOS 与 Server 既有的已认证通道（现有加密会话与 relay 协议不变，新增操作不改既有帧格式）。身份一律取自认证上下文，不接受调用方自报。

### 3.0 申请跟踪当前轮次（iOS → Host，加密业务通道）

- iOS 在现有加密业务连接上，指定用户正在查看的会话与轮次。Host 从**当前连接的路由上下文**取 `peerDeviceId`（`connection-controller.ts` 在 Noise/成员校验与本机信任校验通过后写入；`service.ts` 创建 `RpcRouter` 时已能拿到），无需 iOS 自报设备身份，直连场景同样成立。
- **实际授权粒度（已核实）**：当前 managed 会话的访问判断在 `managed-agent-gateway.ts`——`isLiveOwner`（:23）只判 `principal.kind === 'owner'` 且连接 signal 未中止；`managedAgentOwnsRequest`（:35）对 `session/*`、`workspace/*` 判 `backend.ownsSession(id)`。**没有按设备的会话访问控制**：任何活的 owner peer 都能看到后端拥有的全部 managed 会话，`peerDeviceId` 不参与会话级限制。因此「这台手机是否有权看这个会话」在现有粒度下等价于「它是 owner peer 且该会话归本 Host 后端所有」，跨设备的会话级隔离目前不存在。
- 3.1 的订阅许可（按 `runRef + deviceId` 区分）因而成为**实际生效的设备级闸门**，不能依赖既有的会话访问检查做设备隔离。若需要真正的按设备会话授权，须另行新增，并在协议里记录。
- 请求期间如果已经换轮，返回「轮次已变更」，iOS 重新申请，避免订到下一轮。

**样例**（加密业务通道上的 RPC，走 3.0 新增入口，端点名冻结时定）：

请求：
```json
{ "sessionId": "<managed-session-id>", "turnRef": "<本轮在客户端已知的轮次标识，若已知>" }
```
成功响应：
```json
{ "runRef": "9f1c…", "state": "running", "revision": 1, "sinceMs": 1700000000000, "occurredAt": 1700000000123 }
```
轮次已变更（申请到响应之间换了轮）：
```json
{ "error": { "code": "TURN_CHANGED", "message": "本轮已结束，当前轮次 runRef 已变更。" } }
```

### 3.1 登记订阅许可（Host → Server）

Host 完成 3.0 的会话访问校验后，用自己的认证身份给这台手机登记该 `runRef` 的许可：

```json
{
  "runRef": "9f1c…",
  "deviceId": "ios-device-uuid",
  "grantedAt": 1700000000000
}
```

- `deviceId` 是 Server 侧设备身份（来自该 iOS 设备的认证上下文），不是客户端自报。
- Server 按 `(runRef, deviceId)` 存储许可；同一 runRef 允许多台设备各自许可；重复登记幂等。
- **归属建立**：经认证的 Host 在**首次登记许可或首次上报状态（3.2）时都原子建立 `runRef → Host` 归属**，后续操作校验同一个 Host。登记成功后 Host 向 iOS 返回 `runRef` 与成功结果；iOS 拿到许可结果与 Activity token 后再执行 3.3。设备解绑时 Server 撤销该设备全部许可与活动绑定。

### 3.2 上报状态（Host → Server）

```json
{
  "runRef": "9f1c…",
  "revision": 3,
  "state": "waiting_approval",
  "sinceMs": 1700000000000,
  "occurredAt": 1700000000123
}
```

- 身份取自已认证 Host；Server 在**首次上报状态时原子建立 `runRef → Host` 归属**（与 3.1 等价），只接受其拥有的 runRef。
- revision 每轮从 1 递增；Server 原子保存较新版本，拒绝回退（`revision ≤ 已保存` 直接丢弃并回 `ALREADY_NEWER`）。
- `sinceMs` 为本轮开始时间（Unix 毫秒），整轮不变，供 iOS 显示累计耗时；`occurredAt` 为本次状态变化时间。
- **允许先绑定活动、等待第一条状态**：iOS 可以只凭 3.1 许可完成 3.3 注册，Server 保存最新状态，首条状态到达后补发。
- 重复上报幂等（相同 revision 不重复推送）。

### 3.3 注册／轮换活动（iOS → Server）

```json
{
  "hostDeviceId": "host-uuid",
  "runRef": "9f1c…",
  "activityId": "uuid",
  "pushToken": "ActivityKit 返回的原始字节转 hex",
  "environment": "development"
}
```

- `hostDeviceId` 只用于定位目标 Host；实际手机身份取自设备认证上下文。
- 校验顺序：① 设备身份有效；② `hostDeviceId` 属同账号且被该设备信任；③ runRef 归属该 Host（3.1/3.2 任一已建立）；④ 存在 3.1 许可且未撤销；⑤ `environment` 与服务端部署配置匹配。
- 任一失败返回明确原因码（`UNKNOWN_HOST` / `RUN_NOT_OWNED_BY_HOST` / `NO_PERMISSION` / `RESCINDED` / `ENVIRONMENT_MISMATCH`），不注册。
- 成功：保存活动绑定，补发当前最新状态（若尚无状态则不推送，等待 3.2）。
- **多设备 token 作用域**：活动绑定按 `hostDeviceId + runRef + iOS deviceId + activityId` 四元组区分，两台手机订阅同一轮互不覆盖。token 轮换只替换本活动；旧 token 的失效响应晚到时，只处理与该旧 token 匹配的绑定。
- 必须覆盖的拒绝用例：同账号另一设备无许可、跨 Host 替换 runRef、解绑后重试、两台手机同轮注册互不覆盖。

### 3.4 结束订阅（iOS → Server）

```json
{
  "hostDeviceId": "host-uuid",
  "runRef": "9f1c…",
  "activityId": "uuid",
  "reason": "dismissed"
}
```

- `reason`：`dismissed`（用户关闭活动）/ `unbound`（设备解绑）/ `token-invalid`（APNs 报告失效）。
- `unbound` 同时撤销该设备全部绑定与许可，停止重试队列发出；`token-invalid` 只撤销对应绑定。

## 4. APNs 投递（完整报文样例）

HTTP 请求头（不是 JSON 字段）：

```
apns-push-type: liveactivity
apns-topic: com.xagent.app.push-type.liveactivity
apns-priority: 10
apns-expiration: 0            # update 用 0；end 可用更晚时间戳，见下
apns-collapse-id: 9f1c…       # 可选，同 runRef 折叠
```

`update` 请求体（JSON，`aps` 内放时间戳、事件、content-state）：

```json
{
  "aps": {
    "timestamp": 1700000000,
    "event": "update",
    "content-state": {
      "runRef": "9f1c…",
      "kind": "running",
      "chip": "执行中",
      "mood": "active",
      "sinceMs": 1700000000000,
      "occurredAt": 1700000000123,
      "eventId": "evt-uuid-1",
      "version": 3
    }
  }
}
```

`end` 请求体：

```json
{
  "aps": {
    "timestamp": 1700000060,
    "event": "end",
    "content-state": {
      "runRef": "9f1c…",
      "kind": "done",
      "chip": "已完成",
      "mood": "success",
      "sinceMs": 1700000000000,
      "occurredAt": 1700000060000,
      "eventId": "evt-uuid-1",
      "version": 4
    },
    "stale-date": 1700000060
  }
}
```

需要标记过期时（如展示窗口超过约定阈值），在 `aps` 内追加 `stale-date`（Unix 秒）。

**ContentState 字段（两端统一，同时用于服务端编码测试与 Swift 解码测试）**：

| 字段 | 类型 | 来源 | 说明 |
| --- | --- | --- | --- |
| `runRef` | string | 服务端 | 本轮不透明标识 |
| `kind` | string | 服务端 | 7 态枚举之一；iOS 对未知 kind 按 running 样式兜底 |
| `chip` | string | 服务端或 iOS | 岛上展示文字；文案口径冻结时定 |
| `mood` | string | 服务端或 iOS | 视觉样式提示（active/success/warn 等） |
| `sinceMs` | number | 服务端 | 本轮开始时间，Unix 毫秒，整轮不变，供累计计时 |
| `occurredAt` | number | 服务端 | 本次状态变化时间，Unix 毫秒 |
| `eventId` | string | 服务端 | 不透明事件标识，用于去重与关联 |
| `version` | number | 服务端 | 单调递增，iOS 丢弃更小 version 的更新 |

- 会话标题、命令、路径、问题和回答不进推送，只走加密业务通道。
- 按 runRef 串行发送；合并过时事件；重试前再次比对 revision/version，覆盖同秒连续转换。
- 完成时先发 `event: "update"` 显示终态，再由可恢复的延迟任务发 `event: "end"` 携带最终状态。
- 只在状态有变化时推送；App 回前台以 Host 真实状态校正。
- 原始 push token 与 APNs 密钥不落日志；记录脱敏关联标识、revision、APNs 响应与错误类别。

## 5. Host 事件 → 状态映射（两个 harness 的事件名取自 `packages/plugin/src/managed-agents/types.ts`）

| 适配器事件 | 映射 | 规则 |
| --- | --- | --- |
| `turn-started` | `running` | 新轮次 revision=1，记录 sinceMs |
| `approval`（新增未决项） | `waiting_approval` | 无条件 |
| `question`（新增未决项） | `waiting_input` | 仅当无待审批项；已有 `waiting_approval` 时不降级 |
| `question-closed` / 审批回应成功，且本轮未决集为空、轮次仍在执行 | `running` | 见下方重算规则 |
| `turn-completed` `completed` | `done` | |
| `turn-completed` `failed` | `failed` | |
| `turn-completed` `cancelled` | `stopped` | 仅 Codex 会发出（`turn.status === 'interrupted'`） |
| `turn-completed` `completed` 且结束原因未确认（含本轮有记录的取消意图，或用户在电脑端直接中断而 Host 无取消意图记录） | `ended` | Claude 适配器当前只发 `completed`/`failed` 两态（`claude-adapter.ts:85`），中断轮的结束原因须以 SDK 结果验证判定；验证有可靠中断信号后，仅把有证据的事件改映射为 `stopped`。Codex 不出现此组合 |
| `unavailable` | 不产生推送 | 进程退出只表示状态可能过期，不产生终态 |

**重算规则（防误报 + 覆盖状态切换）**：每次新增或确认处理一个阻塞请求（审批 / 问题）后，重新计算整轮状态，而不是只改单条事件——本轮还有未决审批就显示 `waiting_approval`，只有未决问题就显示 `waiting_input`，两者都空且本轮仍在执行才恢复 `running`。触发恢复的判定：最后一个阻塞请求已确认处理（审批回应已发送 / 问题已提交），**且**轮次仍在执行（未到 `turn-completed`），Claude 侧还需 SDK 流未终止。响应发送失败时核对真实状态，不上报 `running`。pending Map 的删除本身不触发任何推送——Codex 适配器先删 Map 项再发送响应（`codex-adapter.ts:177-181`），Map 清空可能领先于真实恢复。

**令牌输出与计时跳秒不产生推送**。Host 掉线不生成失败或完成事件。

## 6. Server 侧验收场景（模拟发送器）

乱序与重复上报、token 注册滞后于首个状态、token 轮换后补发、设备解绑后停发与撤销、同账号另一设备无许可拒绝、跨 Host 替换 runRef 拒绝、两轮任务并行互不串流、`ended`/`stopped` 与 `done` 的区分、两台手机同轮注册互不覆盖。

**专项用例：同一轮、两台手机、许可先于状态到达**
1. Host 先为手机 A 登记 3.1 许可（runRef → Host 归属由此建立），此时尚无 3.2 状态。
2. 手机 A 凭许可完成 3.3 注册 → Server 接受，补发最新状态（空，不推送）。
3. Host 首次 3.2 上报状态 → Server 校验归属（已由 3.1 建立，非首次状态建立），保存 revision=1，推送给手机 A。
4. 手机 B 用另一 deviceId 登记 3.1 许可 → Server 接受（同一 runRef 多台设备），归属不变。
5. 手机 B 完成 3.3 注册 → Server 接受，补发当前最新状态（revision=1）。
6. Host 上报 revision=2 → 两台手机各收到一条，各自 token 不被对方覆盖。
7. 手机 A 解绑 → 只撤销 A 的绑定与许可，手机 B 继续收到后续状态。
8. 反向顺序：先 3.2 上报建立归属，再 3.1 登记许可，再 3.3 注册——同样通过，不重复建立归属。

# iOS Live Activity 推送协议（草案 v1，待与 iOS Agent 冻结）

日期：2026-11-24。配套设计见 `ios-live-activity.md`（同一目录）。本文是交付顺序第 1 条要求的共享协议样例与两个 harness 的事件映射，冻结后才实现 Host 与 Server。尚未实现，未运行测试，未部署。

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

## 3. 五个操作与传输

前三个走 Host/iOS 与 Server 既有的已认证通道（现有加密会话与 relay 协议不变，新增操作不改既有帧格式）。身份一律取自认证上下文，不接受调用方自报。

### 3.0 申请跟踪当前轮次（iOS → Host，加密业务通道）

- iOS 在现有加密业务连接上，指定用户正在查看的会话与轮次。Host 从**当前连接的路由上下文**取 `peerDeviceId`（`connection-controller.ts` 在 Noise/成员校验与本机信任校验通过后写入；`service.ts` 创建 `RpcRouter` 时已能拿到），无需 iOS 自报设备身份，直连场景同样成立。
- Host 确认该连接有权查看该会话，再解析其 `runRef`。**复用该连接打开/跟随该会话所用的既有会话访问判断**；runtime 的进程内所有权（`status()`/`connection()`，in-process fence）只证明该 runtime 管理此会话，不是按设备的会话授权，不能单独作为许可依据。当前授权粒度是否足够细，须沿实际查看路径核实后如实记录；不足时再决定是否补充。
- 请求期间如果已经换轮，返回「轮次已变更」，iOS 重新申请，避免订到下一轮。
- 验收用例：同账号另一台设备访问一个它无权查看的会话，Host 不得解析出 runRef，也不得登记许可。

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
- 登记成功后，Host 向 iOS 返回 `runRef` 与成功结果；iOS 拿到许可结果与 Activity token 后再执行 3.3。设备解绑时 Server 撤销该设备全部许可与活动绑定。

### 3.2 上报状态（Host → Server）

```json
{
  "runRef": "9f1c…",
  "revision": 3,
  "state": "waiting_approval",
  "occurredAt": 1700000000123
}
```

- 身份取自已认证 Host；Server 只接受其拥有的 runRef（首次上报即建立 runRef → Host 归属）。
- revision 每轮从 1 递增；Server 原子保存较新版本，拒绝回退（`revision ≤ 已保存` 直接丢弃并回 `ALREADY_NEWER`）。
- 允许先收到状态再注册活动：Server 保存最新状态，注册后补发。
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
- 校验顺序：① 设备身份有效；② `hostDeviceId` 属同账号且被该设备信任；③ runRef 归属该 Host；④ 存在 3.1 的许可且未撤销；⑤ `environment` 与服务端部署配置匹配。
- 任一失败返回明确原因码（`UNKNOWN_HOST` / `RUN_NOT_OWNED_BY_HOST` / `NO_PERMISSION` / `RESCINDED` / `ENVIRONMENT_MISMATCH`），不注册。
- 成功：保存该 runRef 的活动 token（替换旧 token），补发当前最新状态。
- 必须覆盖的拒绝用例：同账号另一设备无许可、跨 Host 替换 runRef、解绑后重试。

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

## 4. APNs 投递

- `aps` 仅含 `timestamp`（Unix 秒）、`event`、`x-apns-priority`；主题 `<主应用 Bundle ID>.push-type.liveactivity`，类型 `liveactivity`。
- `content-state` 与 Swift ContentState 完全一致，只有四个字段：

```json
{
  "runRef": "9f1c…",
  "state": "running",
  "revision": 3,
  "occurredAt": 1700000000123
}
```

- 会话标题、命令、路径、问题和回答不进推送，只走加密业务通道。
- 按 runRef 串行发送；合并过时事件；重试前再次比对 revision，覆盖同秒连续转换。
- 完成时先发 `event: "update"` 显示终态，再由可恢复的延迟任务发 `event: "end"` 携带最终状态。
- 只在状态有变化时推送；App 回前台以 Host 真实状态校正。
- 原始 push token 与 APNs 密钥不落日志；记录脱敏关联标识、revision、APNs 响应与错误类别。

## 5. Host 事件 → 状态映射（两个 harness 的事件名取自 `packages/plugin/src/managed-agents/types.ts`）

| 适配器事件 | 映射 | 规则 |
| --- | --- | --- |
| `turn-started` | `running` | 新轮次 revision=1 |
| `approval`（新增未决项） | `waiting_approval` | 无条件 |
| `question`（新增未决项） | `waiting_input` | 仅当无待审批项；已有 `waiting_approval` 时不降级 |
| `question-closed` / 审批回应成功，且本轮未决集为空、轮次仍在执行 | `running` | 见下方恢复规则 |
| `turn-completed` `completed` | `done` | |
| `turn-completed` `failed` | `failed` | |
| `turn-completed` `cancelled` | `stopped` | 仅 Codex 会发出（`turn.status === 'interrupted'`） |
| `turn-completed` `completed` 且结束原因未确认（含本轮有记录的取消意图，或用户在电脑端直接中断而 Host 无取消意图记录） | `ended` | Claude 适配器当前只发 `completed`/`failed` 两态（`claude-adapter.ts:85`），中断轮的结束原因须以 SDK 结果验证判定；验证有可靠中断信号后，仅把有证据的事件改映射为 `stopped`。Codex 不出现此组合 |
| `unavailable` | 不产生推送 | 进程退出只表示状态可能过期，不产生终态 |

**恢复规则（防误报）**：pending Map 的删除本身不触发 `running`——Codex 适配器先删 Map 项再发送响应（`codex-adapter.ts:177-181`），Map 清空可能领先于真实的恢复。触发条件：最后一个阻塞请求已确认处理（审批回应已发送 / 问题已提交），**且**轮次仍在执行（未到 `turn-completed`），Claude 侧还需 SDK 流未终止。响应发送失败时核对真实状态，不上报 `running`。

**令牌输出与计时跳秒不产生推送**。Host 掉线不生成失败或完成事件。

## 6. Server 侧验收场景（模拟发送器）

乱序与重复上报、token 注册滞后于首个状态、token 轮换后补发、设备解绑后停发与撤销、同账号另一设备无许可拒绝、跨 Host 替换 runRef 拒绝、两轮任务并行互不串流、`ended`/`stopped` 与 `done` 的区分。

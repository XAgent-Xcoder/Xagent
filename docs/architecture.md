# Xagent 系统架构

## 一条任务由谁执行

工作电脑运行 DSH 与 Xagent 插件。原生会话由 DSH 管理，托管会话由[网关](../packages/plugin/src/managed-agent-gateway.ts)和[后端](../packages/plugin/src/managed-agent-backend.ts)在可信工作区内创建。客户端可以切换设备继续同一会话。在 Xagent 外独立启动的 Claude Code 或 Codex 进程不自动加入目录。

| 边界 | 职责 | 实现 |
| --- | --- | --- |
| Host | 获取模型目录、执行任务、持久化托管会话、处理审批 | [插件入口](../packages/plugin/src/index.ts) · [存储约束](../packages/plugin/src/managed-session-store/README.md) |
| 客户端 | 选择主机与工作区、展示快照和增量、提交输入 | [桌面面板](../packages/plugin/src/client/panel.ts) · [iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) · [Android](https://github.com/XAgent-Xcoder/Xagent-Android) |
| Server | 账号、设备、信令、密文中继、状态与推送 | [HTTP](../apps/server/src/server.ts) · [连接网关](../apps/server/src/gateway.ts) · [状态存储](../apps/server/src/store.ts) |

## 从创建到重连

1. 通过同一服务发现主机。按[网络协商](architecture/network.md)选择直连或中继，经 [Noise](architecture/end-to-end-encryption.md) 建立加密业务通道。可选能力取决于双方及部署环境。
2. `managedAgent/agents` 返回注册项，实际执行还需主机 CLI 可用。`managedAgent/create` 指定工作区、Agent 和 operationId。重试复用操作 ID，不能静默改建原生会话。原生 DSH 使用自身创建接口。
3. 从 `projections.values.managedAgent` 判断归属。`session/modelCatalog` 按会话查询。当前[托管运行时](../packages/plugin/src/managed-agents/index.ts)为 Claude Code 和 Codex 声明队列能力和图片输入，不能据此推断所有客户端都已提供入口。托管会话的输入框按 [ADR-002](decisions/ADR-002.md) 由插件提供，会话列表仍在 DSH 侧栏，实施见[设计文档](design/managed-composer.md)。
4. 打开原 Host 和会话 ID，`session/follow` 先接收快照再接收增量。按游标去重，未知投递结果先核对。重连后分别检查历史、队列和当前审批。

## 会话生命周期

| 场景 | Host 行为 | 排查入口 |
| --- | --- | --- |
| 新建原生会话 | 校验归属后移除误指向托管会话的空白复用提示，保留原生工作区校验 | [网关](../packages/plugin/src/managed-agent-gateway.ts) |
| 选择 Codex 模型 | 合并同一连接的在途请求，成功目录短时缓存，切换配置后重新查询 | [插件实现](../packages/plugin/src/) |
| 运行时排队 | 会话内按顺序消费，停止或异常后先核对未决操作，防止重复发送 | [持久化边界](../packages/plugin/src/managed-session-store/README.md) |
| 控制连接中断 | 先判断原通道与授权是否仍有效，再决定恢复或重连 | [恢复条件](architecture/recovery.md) |

[实现沿革](archive/sessions.md)保留历史版本的方案和测试结果。

## 任务状态与手机通知

中继转发加密会话数据。Host 单独上报任务状态。服务端处理设备身份、轮次、通知偏好与推送登记信息。

### 哪些设备会收到提醒

| 通道 | 接收范围 | 验证重点 |
| --- | --- | --- |
| iOS 普通 APNs | 同账号已登记 iPhone，按各自偏好过滤 | 取消 Host 勾选仍可能收到 |
| Android FCM 普通提醒 | 本轮授权设备与 Host 开关下匹配事件的所选手机取并集，再检查资格与偏好 | 未跟踪轮次的所选手机也可能收到 |
| iOS Live Activity | 当前轮次授权与活动令牌绑定 | 设备通知令牌不能代替活动令牌 |

Host 开关不限定发起端。审批、提问、完成与失败可分别设置。GET/PUT `/api/v1/host/notification-preferences` 按 Host 保存。本账号设备尚未登记推送也能保存，`pushReady` 表示投递准备情况。撤销的设备不再保留为有效选择。

### 状态与接口

Host 向 `/api/v1/host/liveActivity/state` 上报轮次。`runRef` 标识轮次，`revision` 用于比较同轮更新。运行态 running，等待态 waiting_approval、waiting_input，终态 done、failed、stopped、ended。审批优先于提问。原生根会话由列表与事件发现，follow 快照恢复未结束轮次，停止后最多等待 5 秒读取真实结果，缺失时补 ended。

以下操作均为 POST，路径相对 `/api/v1`。

| 目的 | 路径 |
| --- | --- |
| Host 授权轮次 | `/host/liveActivity/permission` |
| 活动登记、轮换和结束 | `/ios/liveActivity/register`、`/ios/liveActivity/rotate`、`/ios/liveActivity/end` |
| 普通设备登记与注销 | `/ios/apns/register`、`/ios/apns/unregister`、`/android/fcm/register`、`/android/fcm/unregister` |

排查时依次检查[状态采集](../packages/plugin/src/native-live-activity.ts)、[接口](../apps/server/src/server.ts)、[设备选择与投递条件](../apps/server/src/store.ts)、[APNs](../apps/server/src/apns.ts) 或 [FCM](../apps/server/src/fcm.ts)。记录脱敏状态和错误分类。[真机验收](tasks.md#验收与交接)仍单独执行。

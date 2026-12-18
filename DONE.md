# Xagent 已关闭任务

满足本仓适用条件后从 [TODO](TODO.md) 移除索引，在下表按日期倒序登记。保留原详情链接，复盘与验证证据留在原处。只在本仓牵头时汇总联调结论。复发另建 BUG，回链原记录。详见[关闭规则](docs/development-workflow.md)。

| 编号与详情 | 关闭日期 | 结论 | 适用版本或不适用原因 |
| --- | --- | --- | --- |

## BUG-021 · 手机连接被拒绝

2026-12-17 关闭。用户确认手机连接被拒绝现象已消失，手机可正常连接。代码仅补充了 `handleConnectIncoming` 三条拒绝分支的诊断日志，未改动鉴权、拒绝帧或重试行为；诊断日志未捕获到原拒绝分支，根因未取证。相关 `server-connection` 28 项通过；在本地 `.19` 包实测，未发布。原详情：[BUG-021](docs/tasks.md#bug-021--手机连接被拒绝)。

## BUG-022 · 原生模型目录兼容

2026-12-17 关闭。DSH 0.3 将原生模型端点由 `session/modelCatalog`、`session/initializeDefaultModel` 更名为 `models/catalog`、`models/initializeDefaultModel`，插件在远程桥按宿主版本与请求作用域做固定映射，并保留旧名兼容。用户确认 Android 原生 DSH 会话的模型列表已恢复正常。相关 5 文件 149 项通过；在本地 `.19` 包实测，未发布。原详情：[BUG-022](docs/tasks.md#bug-022--原生模型目录兼容)。

## BUG-023 · 手机图片块 name 字段被拒

2026-12-17 关闭。托管主机 `promptBlockSchema` 的 image 臂放宽接受可选 `name` 字段并透传给附件服务，其他未知字段仍严格拒绝（提交 `0330ca4`）。用户确认手机在桌面托管的 Claude Code、Codex 会话发图均已恢复正常。相关 1 文件 53 项通过；在本地 `.19` 包实测，未发布。原详情：[BUG-023](docs/tasks.md#bug-023--手机图片块-name-字段被拒)。

## BUG-027 · 手机同步与发送失效

2026-12-17 关闭。用户确认手机同步与发送已恢复正常，信息可正常同步、消息可正常发出，未再复现失效。因两版安装包同名、对照期间多次误装，根因未钉死（不能区分「修正版引入」或「版本混淆期偶发」）；现象消失，按用户确认关闭，若后续复现另建 BUG 并回链。原详情：[BUG-027](docs/tasks.md#bug-027--手机同步与发送失效)。

## BUG-024 · Live Activity fixture 误入 conformance manifest

2026-12-17 关闭，`d36ba21` 引入、本轮 `f8080fc` 修复。`fixtures/protocol/v1/live-activity/content-state.json` 是 Server 编码与 iOS 解码共享的数据样例（结构 `{ name, attributes, contentState, aps }`），被误登记进 protocol conformance manifest；加载器只认控制帧契约 `{ operation, input, expect.accepted }`，解析该样例时抛 "Fixture case 0 result must be an object"，9 个 conformance suite 全部起不来，protocol 包 `pnpm test` 报 1 failed / 8 passed。修复为移除误登记。该 fixture 由 Server 与 iOS 按路径直接 import，不经过 manifest，故移除对它们零影响。关闭证据：protocol 包 9 文件 104 项通过（含此前起不来的控制帧 conformance suite），无实机与发版要求。

## TASK-000 · README 产品与工程入口重构

2026-12-10，合并原有两条同日记录。中文主文档与简体镜像覆盖插件安装、跨端续接、会话归属、传输和工程入口，英文同步主要路径，日文移除过期固定版本。对应提交 89822ca。原记录已核对插件页面、网关、任务跟踪、发布说明、相对链接、锚点、差异空白及补丁适用性。纯文档，无独立发布要求。

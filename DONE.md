# Xagent 已关闭任务

满足本仓适用条件后从 [TODO](TODO.md) 移除索引，在下表按日期倒序登记。保留原详情链接，复盘与验证证据留在原处。只在本仓牵头时汇总联调结论。复发另建 BUG，回链原记录。详见[关闭规则](docs/development-workflow.md)。

| 编号与详情 | 关闭日期 | 结论 | 适用版本或不适用原因 |
| --- | --- | --- | --- |

## BUG-024 · Live Activity fixture 误入 conformance manifest

2026-12-17 关闭，`d36ba21` 引入、本轮 `f8080fc` 修复。`fixtures/protocol/v1/live-activity/content-state.json` 是 Server 编码与 iOS 解码共享的数据样例（结构 `{ name, attributes, contentState, aps }`），被误登记进 protocol conformance manifest；加载器只认控制帧契约 `{ operation, input, expect.accepted }`，解析该样例时抛 "Fixture case 0 result must be an object"，9 个 conformance suite 全部起不来，protocol 包 `pnpm test` 报 1 failed / 8 passed。修复为移除误登记。该 fixture 由 Server 与 iOS 按路径直接 import，不经过 manifest，故移除对它们零影响。关闭证据：protocol 包 9 文件 104 项通过（含此前起不来的控制帧 conformance suite），无实机与发版要求。

## TASK-000 · README 产品与工程入口重构

2026-12-10，合并原有两条同日记录。中文主文档与简体镜像覆盖插件安装、跨端续接、会话归属、传输和工程入口，英文同步主要路径，日文移除过期固定版本。对应提交 89822ca。原记录已核对插件页面、网关、任务跟踪、发布说明、相对链接、锚点、差异空白及补丁适用性。纯文档，无独立发布要求。

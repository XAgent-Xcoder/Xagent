# Xagent 未关闭任务

[任务详情](docs/tasks.md) · [开发流程](docs/development-workflow.md) · [关闭记录](DONE.md) · [历史索引](docs/archive/README.md) · [任务归属](docs/development-workflow.md#任务归属)

| 编号与详情 | 主题 | 下一步 |
| --- | --- | --- |
| [BUG-029](docs/tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) | P2 电脑端新建的 CC 托管对话，手机偶尔无法审批 | 间歇性，暂未复现；下次出现时按详情取证（电脑端工具是否立即被拒绝、手机端具体表现） |
| [TASK-030](docs/tasks.md#task-030--独立-xagent-runtime-可行性验证) | P0 独立 Xagent Runtime（基于 Orca / orcad）可行性验证 | P0-A 隔离启动与候选 A（4 行补丁 Unix Socket 流式订阅）已实测通过并定位 3 项 `$HOME`/Sidecar/外连必补隔离点；下一步核清 SDK 分发许可并执行 P0-B（真实对话、审批竞争与旧会话 `AttachParams` 续接） |

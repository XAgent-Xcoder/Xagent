# Xagent 未关闭任务

[任务详情](docs/tasks.md) · [开发流程](docs/development-workflow.md) · [关闭记录](DONE.md) · [历史索引](docs/archive/README.md) · [任务归属](docs/development-workflow.md#任务归属)

| 编号与详情 | 主题 | 下一步 |
| --- | --- | --- |
| [BUG-029](docs/tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) | P2 电脑端新建的 CC 托管对话，手机偶尔无法审批 | 间歇性，暂未复现；下次出现时按详情取证（电脑端工具是否立即被拒绝、手机端具体表现） |
| [TASK-030](docs/tasks.md#task-030--独立-xagent-runtime-可行性验证) | P0 独立 Xagent Runtime（基于 Orca / orcad）可行性验证 | 已完成 `orcad-template` 静态核对（定位 Unix Socket 流式限制、Node `>=24.16` 门槛、监听放宽与 SDK 非 MIT 风险）；待收口 SDK 分发条件与基线对齐后执行 P0-A 进程实测 |

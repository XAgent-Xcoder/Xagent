# Xagent 未关闭任务

[任务详情](docs/tasks.md) · [开发流程](docs/development-workflow.md) · [关闭记录](DONE.md) · [历史索引](docs/archive/README.md) · [任务归属](docs/development-workflow.md#任务归属)

| 编号与详情 | 主题 | 下一步 |
| --- | --- | --- |
| [BUG-029](docs/tasks.md#bug-029--电脑端新建的托管对话手机偶尔无法审批) | P2 电脑端新建的 CC 托管对话，手机偶尔无法审批 | 间歇性，暂未复现；下次出现时按详情取证（电脑端工具是否立即被拒绝、手机端具体表现） |
| [TASK-030](docs/tasks.md#task-030--独立-xagent-runtime-可行性验证) | P0 独立 Xagent Runtime（基于 Orca / orcad）可行性验证 | P0-A、P0-B1（多轮流式/审批竞争/断线续跑）、P0-B2（`resumeFrom` 原位续接/`seq` 连续/图片/模型/幂等与 `sendRecorded` 崩溃核对）均已隔离实测通过；下一步核清 SDK 许可并执行 P0-C 固定 MIT 源码自构建与复验 |
| [BUG-031](docs/tasks.md#bug-031--dsh-040-rc1-拒载-xagent-插件) | P1 DSH `0.4.0-rc.1` 拒载 Xagent 插件 | 已取消版本上限锁并发布 0.7.1-xagent.20 正式 GitHub Release（附件校验通过），前序本地包已在 DSH 0.4.0-rc.1 实测可用；待从正式 Release 附件重装复验，DSH 0.2.x 与 0.3.x 真机未回归 |
| [FEAT-032](docs/tasks.md#feat-032--插件概述页文案更新) | P2 插件概述页文案更新 | 三语概述文案已随 0.7.1-xagent.21 预发布版发布（附件校验通过，包内三语文案与标签提交一致），无新增失败；待在真实 DSH 上从 Release 附件重装复验 |
| [BUG-033](docs/tasks.md#bug-033--dsh-04-移除-sessionpage-后手机上翻历史报错) | P1 DSH `0.4.0-rc.1` 移除 `session/page`，手机上翻历史报「加载历史失败」 | 已随 `0.7.1-xagent.22` 发布；待从正式 Release 附件重装后复验手机上翻历史
| [BUG-034](docs/tasks.md#bug-034--ios-15-的浏览器打开-web-登录页提示连接失败) | P2 iOS 15.x 浏览器打开 Web 登录页即提示「连接失败，请重试。」 | 服务端已于 2026-12-31 部署到 `ecs-HK`，线上脚本已更新；待用 iOS 15.3 浏览器复验登录页

# Xagent 未关闭任务

[任务详情](docs/tasks.md) · [开发流程](docs/development-workflow.md) · [关闭记录](DONE.md) · [历史索引](docs/archive/README.md) · [任务归属](docs/development-workflow.md#任务归属)

| 编号与详情 | 主题 | 下一步 |
| --- | --- | --- |
| [BUG-001](docs/tasks.md#bug-001--身份轮换) | Host 身份轮换 | 待隔离复验 |
| [TASK-002](docs/tasks.md#task-002--已迁移的-66-条会话) | 本机 66 条会话恢复 | 待重启看正文 |
| [FEAT-003](docs/tasks.md#feat-003--插件自更新) | 插件自更新 | 待 Mac、Windows |
| [FEAT-004](docs/tasks.md#feat-004--设备管理) | 设备管理 | 待撤权及界面验收 |
| [FEAT-005](docs/tasks.md#feat-005--手机提醒) | 手机通知偏好 | 待双端锁屏 |
| [BUG-006](docs/tasks.md#bug-006--原生跟踪和灵动岛) | 原生 DSH 任务跟踪 | 待真机及托管回归 |
| [TASK-007](docs/tasks.md#task-007--模型与会话) | 创建、模型和队列 | 待跨端复验 |
| [TASK-008](docs/tasks.md#task-008--登录与恢复) | 账号与跨网恢复 | 待真实账号联调 |
| [TASK-009](docs/tasks.md#task-009--交付工具) | 插件安装和服务端自部署 | 隔离构建与启动验证 |
| [TASK-010](docs/tasks.md#task-010--文档边界) | 生产资料分离 | 确认长期私有存放与恢复 |
| [FEAT-011](docs/tasks.md#feat-011--服务端网页) | 服务端网页改版 | 待界面和登录验收 |
| [BUG-012](docs/tasks.md#bug-012--托管会话图片输入) | P1 托管会话图片输入（Host 接收） | Host 侧完成，待真机；手机端入口待各端放开 |
| [TASK-013](docs/tasks.md#task-013--托管会话输入框) | P1 托管会话输入框 | 已完成，待真机验收 |
| [TASK-014](docs/tasks.md#task-014--托管会话文本与图片输入) | P1 托管会话文本与图片输入 | 已完成，待真机验收 |
| [TASK-015](docs/tasks.md#task-015--托管会话输入框其余入口) | P1 托管会话输入框其余入口 | 已完成，已本地构建 .19，待真机验收 |
| [TASK-016](docs/tasks.md#task-016--远程发现测试偶发失败) | P3 远程发现测试偶发失败 | 待定位，非本轮引入 |
| [BUG-013](docs/tasks.md#bug-013--0x-harness-被误判为-legacy) | P1 0.x Harness 被误判为 legacy | 握手已通过，待桌面图文回归 |
| [BUG-017](docs/tasks.md#bug-017--托管会话发送与输入框) | P0 托管会话发送报错与输入框改版 | 待 DSH 实机回归图文、停止和新界面 |
| [BUG-018](docs/tasks.md#bug-018--托管空会话) | P1 CC 与 Codex 空会话、图片、模型和连续创建 | 已重打 .19（SHA256 693d2366…），待实机复验 |
| [BUG-019](docs/tasks.md#bug-019--托管模型切换与列表) | P2 托管模型切换报错与 Codex 列表混入第三方模型 | 根因均为环境，插件侧两项改进待办 |
| [TASK-017](docs/tasks.md#task-017--移动端托管会话入口) | P1 手机新建 CC/Codex 对话时一直重连、无法创建 | 待 Android 脱敏日志定因（重连原因与创建失败阶段） |
| [BUG-020](docs/tasks.md#bug-020--托管会话输入框功能缺口) | P1 托管输入框接管后的功能缺口 | 图片读回、队列坞已修复；余下缺口待拆分 |
| [BUG-021](docs/tasks.md#bug-021--手机连接被拒绝) | P0 手机连接被拒绝 | 用户确认已解决，现象未再复现；根因未取证，待发布与上线验证 |
| [BUG-022](docs/tasks.md#bug-022--原生模型目录兼容) | P0 DSH 0.3 原生模型目录加载失败 | 映射已实现并通过测试，待真机，未发版 |
| [BUG-023](docs/tasks.md#bug-023--手机图片块-name-字段被拒) | P0 手机在 CC/Codex 托管会话发图被拒 | 用户确认真机发图已恢复；待发布与上线验证 |
| [BUG-025](docs/tasks.md#bug-025--手机消息后桌面会话列表不刷新) | P1 手机消息后桌面会话列表时间/生成中/未读不刷新 | 两版 tgz 同名致对照失效，"修正版引入空白"降级未证实；空白/生成中/时间戳均待取证，未读归下一批 |
| [BUG-026](docs/tasks.md#bug-026--托管会话模型目录加载缓慢) | P2 创建 CC/Codex 托管会话模型目录加载缓慢 | 真首版对照完成：仅 codex 慢、cc 正常，独立缺陷非修正版引入；取证方向已收窄到 codex 进程/目录，待开工 |
| [BUG-027](docs/tasks.md#bug-027--手机同步与发送失效) | P0 手机同步不了信息且发送不出去 | 用户确认同步与发送已恢复；根因未钉死，待发布与上线验证，留观察 |

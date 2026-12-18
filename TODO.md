# Xagent 未关闭任务

[任务详情](docs/tasks.md) · [开发流程](docs/development-workflow.md) · [关闭记录](DONE.md) · [历史索引](docs/archive/README.md) · [任务归属](docs/development-workflow.md#任务归属)

| 编号与详情 | 主题 | 下一步 |
| --- | --- | --- |
| [BUG-020](docs/tasks.md#bug-020--托管会话输入框功能缺口) | P1 托管输入框接管后的功能缺口 | 图片读回、队列坞已修复；余下缺口待拆分 |
| [BUG-025](docs/tasks.md#bug-025--手机消息后桌面会话列表不刷新) | P1 手机消息后桌面会话列表时间/生成中/未读不刷新 | 两版 tgz 同名致对照失效，"修正版引入空白"降级未证实；空白/生成中/时间戳均待取证，未读归下一批 |
| [BUG-026](docs/tasks.md#bug-026--托管会话模型目录加载缓慢) | P2 创建 CC/Codex 托管会话模型目录加载缓慢 | 真首版对照完成：仅 codex 慢、cc 正常，独立缺陷非修正版引入；取证方向已收窄到 codex 进程/目录，待开工 |
| [FEAT-011](docs/tasks.md#feat-011--服务端网页) | 服务端网页改版 | 待界面和登录验收 |
| [TASK-009](docs/tasks.md#task-009--交付工具) | 插件安装和服务端自部署 | 隔离构建与启动验证 |
| [TASK-010](docs/tasks.md#task-010--文档边界) | 生产资料分离 | 确认长期私有存放与恢复 |
| [TASK-016](docs/tasks.md#task-016--远程发现测试偶发失败) | P3 远程发现测试偶发失败 | 待定位，非本轮引入 |

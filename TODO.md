# Xagent 未关闭任务

[任务详情](docs/tasks.md) · [开发流程](docs/development-workflow.md) · [关闭记录](DONE.md) · [历史索引](docs/archive/README.md) · [任务归属](docs/development-workflow.md#任务归属)

| 编号与详情 | 主题 | 下一步 |
| --- | --- | --- |
| [BUG-020](docs/tasks.md#bug-020--托管会话输入框功能缺口) | P1 托管输入框接管后的功能缺口 | 图片读回、队列坞已修复；余下缺口待拆分 |
| [BUG-025](docs/tasks.md#bug-025--手机消息后桌面会话列表不刷新) | P1 手机消息后桌面会话列表时间/生成中/未读不刷新 | 两版 tgz 同名致对照失效，"修正版引入空白"降级未证实；空白/生成中/时间戳均待取证，未读归下一批 |
| [BUG-026](docs/tasks.md#bug-026--托管会话模型目录加载缓慢) | P2 创建 CC/Codex 托管会话模型目录加载缓慢 | 已增按工作区/配置隔离的模型目录缓存（5min 新鲜 + 30min stale-while-revalidate）与后台预热，随新 `.19` 包待真机复验 |
| [TASK-017](docs/tasks.md#task-017--移动端托管会话入口) | P1 手机新建 CC/Codex 对话时一直重连、切换会话报同步中断 | 已将单连接流上限放宽至 64、修 `$events` 基线预填与容错、补零克隆元数据缓存与分页读、修 login-shell 僵尸进程并重打 `.19` 包，待无线 relay 真机复验 |

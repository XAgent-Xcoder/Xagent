# Xagent 开发入口

本仓库维护 DSH 桌面插件、Server、协议、加密、WebRTC 与 Client Core。移动端在 Xagent-IOS、Xagent-Android 独立开发。旧 apps/android 停止维护，Browser、VS Code、TUI 与 TUI Plugin 暂停迭代。当前支持原生 DSH 和 Xagent 托管的 Claude Code、Codex。规划见[路线图](docs/roadmap.md)。

## 开始工作

1. 核对分支、工作区、已有改动及模块规则。只读请求不写文件。先读[当前任务](TODO.md)，按模块、平台、路径和关联编号查找未完成验收，再查[已关闭记录](DONE.md)中的相关回归。
2. **主动提醒**。开始相关开发或修复时，在进度消息中列出关联未验收项、操作、预期和还缺的证据，纳入本轮回归。无关项不打扰，同一轮不重复催促。提醒不阻断已获授权的工作。
3. 在 TODO 更新原任务或登记新条目。明确目标、影响范围、验收条件。普通修复核实根因后实施，独立功能先简述方案。跨端接口、身份授权、迁移和架构调整先说明兼容性、风险与恢复办法，等用户确认方案。
4. 阅读实际实现和测试。按[研发流程](docs/development-workflow.md)记录证据。由开发 Agent 自检，不要求独立审查 Agent，不建立定时提醒。

## 协作与权限

- origin 为 https://github.com/XAgent-Xcoder/Xagent.git，默认 main。简单修改可用 main，复杂功能用独立分支。并行修改同一文件时使用独立 worktree。保留他人修改，不擅自清理、覆盖或合并。
- 通常完成后中文提交，仅包含本任务文件。按用户本轮指令可不提交。推送、合入 main 需明确授权，使用 ljx149 凭据。外部贡献见[贡献指南](CONTRIBUTING.md)。
- 仅明确要求打包发布时才升版、重建发布 bundle、打标签和发布，遵循[插件发布流程](docs/plugin-release.md)。部署与生产数据修改分别授权。旧 v* 工作流不用于 Xagent 插件。
- 保留 xagent 包名与命令、vip.xcodex.remote、xcodex-remote 内部空间、已有数据目录及 Orca 许可。根包的 DSH patch、exports、bin、cordis.patch.yml 和 index.js 是安装边界。仅跟踪发布所需的 packages/plugin/dist/index.js 与 client.github.js 两个 dist 文件。
- 不提交凭据、环境文件、私有部署台账、日志、备份、依赖和个人配置。历史生产记录待私有迁移，不向公开文档补充现场细节。

## 工程约束

- 协议变更同步 [v1 契约](docs/protocol.md)、共享类型、fixtures 与跨端兼容说明。按双方协商能力判断可用性。使用官方 Typert carrier，保留固定 allowlist。插件只建立出站连接。外部 WebRTC helper 探测保留 ELECTRON_RUN_AS_NODE=1。
- Server 成员权限和 Host 本地信任均须满足。业务消息仅经认证加密通道传送。身份、目标、重放或连接异常一律拒绝。v1 审批只允许 allow_once、deny。日志不得包含凭据、密钥、配对码、提示词、源码或工具输出。
- 文件、终端和预览沿用官方接口与既有授权范围。禁止新增通用文件写入、工具 RPC、任意转发或公网监听。终端按设备隔离，重连不重放输入。预览只访问明确授权的本机端口。保留[模块约束](docs/development-workflow.md#工程约束)。
- 从可信上下文取得账号、Host、工作区。保留原会话 ID 与操作幂等性，投递结果未知时先核对，不盲目重发。不要把外部 CLI 进程当作托管会话。
- 全仓构建串行。生产机检查须经 python3 scripts/check-with-budget.py COMMAND ...，串行，最多空闲资源三分之一且不超过单核和 2 GiB。预算不可用就停止，结束清理检查进程，勿干扰生产服务。

## 文档归属

优先更新原有章节。任务、验收和交接写入同一条 TODO，结项移入 DONE。决策更新路线图或对应技术专题。不要为每次开发、排查或版本单独建文档。确需独立维护时，在[文档目录](docs/README.md)登记入口并说明范围，其他页面直接引用。

## 交接与关闭

- 完成开发时报告改动、实际验证、缺口及下一步。开发、测试、验收、发布和上线验证独立更新。真机、真实账号和跨网结论需对应实测，禁止用 mock 替代。
- 发布前汇总本版未验收项、缺陷、跨端依赖、回滚点和风险。阶段总结主动列出已发布未验证、长期无进展及需用户操作的事项。只在工作中触发。
- 满足全部适用条件后，在同一次修改中将任务从 TODO 移至 DONE，保留编号、范围、日期、结果、证据与版本。受阻、待验收和待上线验证项继续留在 TODO。

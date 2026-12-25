# Xagent 文档

| 你要做什么 | 从这里开始 |
| --- | --- |
| 安装插件或连接手机 | [快速开始](../README.md) · [iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) · [Android](https://github.com/XAgent-Xcoder/Xagent-Android) |
| 部署服务或升级插件 | [自部署](../apps/server/README.zh.md) · [插件发布与回退](plugin-release.md) · [版本记录](CHANGELOG.md) |
| 了解系统 | [系统架构](architecture.md) · [通知规则](architecture.md#任务状态与手机通知) · [产品路线图](roadmap.md) |
| 判断任务归属与技术取舍 | [范围与交接](development-workflow.md#任务归属) · [技术决策](decisions/README.md) |
| 查任务或做验收 | [待办与验收](../TODO.md) · [任务详情](tasks.md) · [已关闭任务](../DONE.md) |
| 参与开发 | [贡献指南](../CONTRIBUTING.md) · [研发规范](development-workflow.md) · [Agent 规则](../AGENTS.md) |

## 技术参考

- **连接与协议**　[通信协议](protocol.md) · [网络选路](architecture/network.md) · [恢复条件](architecture/recovery.md) · [加密边界](architecture/end-to-end-encryption.md)
- **账号与设备**　[认证契约](protocol/xcodex-account-auth.md) · [浏览器登录](protocol/xcodex-account-auth.md#浏览器授权) · [兑换失败排查](protocol/xcodex-account-auth.md#兑换失败排查)
- **后端接入**　[Host 插件](integrations/plugin-integration.md) · [远程工具](integrations/plugin-integration.md#远程工具) · [Codex](integrations/codex-remote.md) · [ACP 后端与适配器](integrations/acp-remote.md)
- **托管会话**　[输入框设计与任务拆分](design/managed-composer.md) · [独立运行时设计（草案：按需下载本地守护进程与 P0–P6 迁移）](design/xagent-runtime.md) · [技术决策](decisions/README.md)

[历史索引](archive/README.md)保留旧安装方式、实验方案和当时的验证记录。正式安装请使用上方快速开始。旧 Android 已停止维护，浏览器扩展、VS Code 和 TUI 暂停迭代。

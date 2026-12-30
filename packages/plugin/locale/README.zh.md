# Xagent

在手机或另一台电脑上继续工作电脑上的 DSH、Claude Code 和 Codex 会话。任务在工作电脑运行；待审批、待回答、完成或失败时可提醒手机（需配置客户端与服务端推送）。

## 用途

在 DSH 工作区继续原生 DSH 对话，或创建由 Xagent 插件托管的 Claude Code、Codex 会话；在手机或另一台电脑打开原会话，查看进度、发送消息、回答提问和处理审批。任务沿用工作电脑的目录、CLI 和登录配置。

## 支持的会话

- 原生 DSH 对话。
- 由 Xagent 插件托管的 Claude Code、Codex 会话。
- 在外部终端或其他应用中启动的进程不会自动出现在这里。

## 首次设置

1. **工作电脑登录**。打开 DSH 中已安装的 Xagent 插件页，点「远程设置」进入账号区，再点「在浏览器中登录 ↗」完成 Xcodex 账号授权。默认远程服务是 [agent.xcodex.vip](https://agent.xcodex.vip)，确认工作电脑在线。

尚未安装插件时，在 DSH 插件管理输入 `https://github.com/XAgent-Xcoder/Xagent.git` 并重启 DSH；指定版本从 [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) 获取。旧版 Xcodex Remote 请先停用。

## 从手机连接

1. 安装 [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) 或 [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android)，登录与工作电脑相同的 Xcodex 账号。
2. **Android**：初始可能停在「当前主机：本机」。需在主机选择器中选择「连接电脑或服务器」进入 DSH Remote，再用同一 Xcodex 账号登录。
3. 选择工作电脑、工作区和对话，打开原会话。

## 从另一台电脑连接

1. 在另一台电脑的 DSH 安装并打开 Xagent 插件，同样从「远程设置」登录同一 Xcodex 账号。
2. 选择「连接其他电脑」，选择在线设备，进入工作区后打开已有对话。

## 使用条件

- 工作电脑运行 DSH 0.2.0-rc.1 及以上版本，插件已启用并保持在线。
- 各端使用同一 Xcodex 账号与同一服务地址；默认是 [agent.xcodex.vip](https://agent.xcodex.vip)。
- 使用 Claude Code 或 Codex 会话前，先在工作电脑安装并配置对应 CLI；模型目录由工作电脑提供。
- 自行托管时，按[服务端部署指南](https://github.com/XAgent-Xcoder/Xagent/blob/main/apps/server/README.zh.md)从仓库构建服务端，让工作电脑和客户端连接同一服务地址。APNs 和 FCM 需单独配置。

## 相关链接

[项目主页](https://github.com/XAgent-Xcoder/Xagent) · [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) · [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) · [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android) · [服务端部署](https://github.com/XAgent-Xcoder/Xagent/blob/main/apps/server/README.zh.md) · [agent.xcodex.vip](https://agent.xcodex.vip) · [ds-harness-remote](https://github.com/liguobao/ds-harness-remote) · [MIT](https://github.com/XAgent-Xcoder/Xagent/blob/main/LICENSE) · [Orca](https://github.com/XAgent-Xcoder/Xagent/blob/main/packages/plugin/ORCA-LICENSE)

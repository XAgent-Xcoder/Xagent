# ds-harness-remote-tui

DeepSeek Harness TUI 的独立 Remote Host 组合包，复用同版本 `ds-harness-remote` 的认证、加密传输和 Host runtime，并装配官方 Remote API。

在 TUI profile 的插件管理中安装 `ds-harness-remote-tui`。使用 `ds-harness-remote` CLI 登录和查看状态；命令用法见 `ds-harness-remote --help`。需要 Node.js >=24.9 和 Harness 0.2.2-rc.1。

同一 profile 仅启用一个 Remote Host entry；不要同时启用 Desktop Remote entry，也不要让多个进程共用同一设备身份。首次启动会检查官方 Remote event source，缺失时拒绝启动。

本包暂停维护，旧 npm 自动发布流程已移除。上文仅说明历史运行方式。当前 Xagent 插件的安装、版本和发布见[插件手册](../../docs/plugin-release.md)。

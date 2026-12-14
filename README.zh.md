<p align="center">
  <img src="icon.png" width="80" alt="Xagent">
</p>

<h1 align="center">Xagent 桌面插件</h1>

<p align="center"><strong>任务在电脑继续跑，需要你时手机会提醒。</strong></p>

<p align="center">
  在 DeepSeek Harness 工作区使用 DSH、Claude Code 和 Codex。<br>在手机或另一台电脑打开原会话，接着看进度、回答提问和处理审批。
</p>

<p align="center">
  <a href="#安装-dsh-插件">安装插件</a> · <a href="#第一次连接">连接设备</a> · <a href="https://github.com/XAgent-Xcoder/Xagent-IOS">iOS 客户端</a> · <a href="https://github.com/XAgent-Xcoder/Xagent-Android">Android 客户端</a> · <a href="#本地开发">本地开发</a>
</p>

<p align="center">
  <a href="README.en.md">English</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="docs/assets/readme/cross-device-sync.png"><img src="docs/assets/readme/cross-device-sync.png" width="100%" alt="桌面 DSH、iPhone 和 Android 的跨端协作示意"></a>
</p>

## 电脑上开始，换个设备继续

### 在 DSH 工作区选用 Agent

打开日常工作的 DSH 工作区，可以继续原生 DSH 对话，也可以新建由 Xagent 插件托管的 Claude Code 或 Codex 会话。任务在工作电脑上执行，沿用该电脑的目录、CLI 和登录配置。模型目录由运行 Agent 的电脑提供。

| Agent | 谁管理会话 | 从哪里开始 |
| --- | --- | --- |
| **DeepSeek Harness** | DSH 原生引擎 | 打开工作区里的原生对话，或走 DSH 的新建入口 |
| **Claude Code** · **Codex** | Xagent 插件及相应 CLI | 在工作电脑配置 Agent，再从当前工作区的 Agent 会话入口创建 |

### 在手机或另一台电脑打开原会话

比如你在工作电脑开了一个 Codex 会话，出门后用手机选择那台电脑和原工作区，就能回到同一条会话继续看输出和发消息。在另一台电脑上，打开 DSH 内的 Xagent 插件，选择「连接其他电脑」，也可以从远程工作区列表打开原会话。模型、审批、提问和其他操作随对应 Agent 的能力提供。

可续接原生 DSH 会话和通过 Xagent 创建的 Claude Code、Codex 会话。在外部终端或其他应用中启动的进程不会自动出现在这里。

### 需要你时再拿起手机

在插件里可以为指定手机添加事件提醒。iPhone 还会按手机端设置接收同账号提醒，取消插件里的勾选不会关闭这类提醒。离开电脑后，待审批、待回答、完成或失败时可以收到提醒，点通知回到原会话。iPhone 可在锁屏和灵动岛看进度，Android 可在支持的系统界面查看实时任务卡。后台提醒取决于客户端与服务端推送配置。

<p align="center">
  <a href="docs/assets/readme/desktop-plugin-panel.jpg"><img src="docs/assets/readme/desktop-plugin-panel.jpg" width="100%" alt="DSH 中 Xagent 的设备管理、Agent 选择与手机通知面板"></a>
</p>

## 目录

- [安装 DSH 插件](#安装-dsh-插件) · [连接设备](#第一次连接)
- [系统架构](#系统架构) · [从源码追一条链路](#从源码追一条链路)
- [自部署与后续计划](#自部署与后续计划) · [本地开发](#本地开发) · [文档、反馈与许可](#文档反馈与许可)

## 安装 DSH 插件

在工作电脑打开 **DSH → 插件管理**，输入以下仓库地址，安装后重启 DSH。

```text
https://github.com/XAgent-Xcoder/Xagent.git
```

要安装或回退到指定版本，从 [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) 下载对应的 `xagent-<版本>.tgz` 和同次发布的 `SHA256SUMS.txt`。在下载目录校验后，用 DSH 插件管理安装，或在命令行运行：

```sh
shasum -a 256 -c SHA256SUMS.txt
dsh plugin --profile desktop add -w /path/to/xagent-VERSION.tgz
```

将路径换成实际文件路径。使用 DSH Web profile 时把 `desktop` 改为 `web`，安装后重启 DSH。升级已有安装时，核对当前 profile 实际加载的版本。仓库地址安装可能沿用锁定提交，指定版本以 Release 附件为准。 [安装、更新与回退流程](docs/plugin-release.md)

## 第一次连接

1. **工作电脑**。在 DSH 打开 Xagent 插件页，登录 Xcodex 账号。默认远程服务是 [agent.xcodex.vip](https://agent.xcodex.vip)。确认电脑在线，并准备一条已有工作区会话。
2. **从手机连接**。安装 [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) 或 [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android)，登录同一个账号，再选电脑、工作区和对话。
3. **从另一台电脑连接**。在那台电脑的 DSH 安装并打开 Xagent 插件，登录同一账号。在「连接其他电脑」里选择在线设备，进入工作区后打开已有对话。

设备列表没有显示电脑时，先检查工作电脑上的 DSH 与 Xagent 插件是否仍在运行，以及账号是否一致。可以连接但缺少 Claude Code 或 Codex 时，检查工作电脑上的 CLI 配置和插件提供的 Agent 列表。

## 系统架构

本仓库维护 **DSH 插件、远程服务和共享协议**。工作电脑持有会话及进程。远程服务负责设备注册、信令和中继。桌面插件可以作为主机，也可以从另一台电脑浏览远程会话。

<p align="center">
  <a href="docs/assets/readme/xagent-system-architecture.jpg"><img src="docs/assets/readme/xagent-system-architecture.jpg" width="100%" alt="Xagent 系统架构，展示客户端、远程服务、工作电脑与 APNs / FCM"></a>
</p>

### 同一会话如何被找到

插件通过 `managedAgent/agents` 提供可用 Agent，通过 `managedAgent/create` 在指定工作区创建托管会话。原生 DSH 走自己的创建接口。网关按会话归属处理请求，把插件托管会话并入目录。客户端使用主机上的会话 ID 打开原对话，以 `session/follow` 接收快照和后续事件，并通过全局事件流接收审批和提问。 [托管会话实现](packages/plugin/src/managed-agent-gateway.ts)

### 会话数据与后台状态走哪条路径

远程连接先发现设备和交换信令，再在直连或中继通道上建立端到端 Noise 会话。后台提醒走另一条路径：Host 上报任务状态，服务端按设备和通知配置向移动系统投递。iOS 实时活动更新还需要为当前活动登记对应 token。 [网络与中继](docs/architecture/network.md) · [加密设计](docs/architecture/end-to-end-encryption.md) · [任务状态与通知投递](apps/server/src/store.ts)

### 从源码追一条链路

| 场景 | 实现入口 |
| --- | --- |
| DSH 加载插件，从插件页连接其他电脑 | [插件装配](packages/plugin/src/index.ts) · [设备、工作区与远程会话面板](packages/plugin/src/client/panel.ts) |
| 在工作区创建 Claude Code 或 Codex 会话 | [托管网关](packages/plugin/src/managed-agent-gateway.ts) · [会话与模型后端](packages/plugin/src/managed-agent-backend.ts) · [Agent 运行时](packages/plugin/src/managed-agents/) |
| 找到主机、协商连接与处理协议 | [服务端网关](apps/server/src/gateway.ts) · [协议类型](packages/protocol/) · [加密实现](packages/crypto/) |
| 从电脑推送任务状态到手机 | [原生 DSH 状态采集](packages/plugin/src/native-live-activity.ts) · [APNs](apps/server/src/apns.ts) · [FCM](apps/server/src/fcm.ts) |

## 自部署与后续计划

使用默认服务时，只需安装插件和客户端。自行托管时，请按[服务端部署指南](apps/server/README.zh.md)从本仓库构建服务端，让工作电脑和客户端连接同一个服务地址。APNs 和 FCM 需要单独配置。

当前由你在工作区选择 Agent。下一阶段计划在一个入口接收任务，按任务类型自动分配给不同 Agent，并支持为数字员工设置 UI 设计、交互设计或开发等职责。

## 本地开发

插件发布流程固定使用 Node 24.9.0 和 pnpm 9.15.4。在仓库根目录安装锁定依赖、生成插件的 Host 与前端 bundle，并验证 DSH 安装包入口。

```sh
pnpm install --frozen-lockfile
NODE_ENV=production pnpm --workspace-concurrency=1 --filter '{packages/plugin}...' -r build
node scripts/verify-dsh-plugin.mjs
pnpm --dir packages/plugin check
```

按变更选择[托管网关测试](packages/plugin/tests/managed-agent-gateway.test.ts)、[模型目录测试](packages/plugin/tests/managed-model-directory.test.ts)或[原生任务跟踪测试](packages/plugin/tests/live-activity-native.test.ts)。安装和升级在隔离的 DSH profile 实测，分别确认插件加载、Host 上线和原会话续接。部署与发布按各自流程办理。 [开发规范](docs/development-workflow.md) · [插件发布](docs/plugin-release.md) · [服务端部署](apps/server/README.zh.md)

## 文档、反馈与许可

[架构详解](docs/architecture.md) · [协议](docs/protocol.md) · [文档目录](docs/README.md) · [开发待办](TODO.md) · [问题反馈](https://github.com/XAgent-Xcoder/Xagent/issues)

请先阅读[贡献指南](CONTRIBUTING.md)。欢迎提交 Pull Request，文档、翻译、测试、修复和功能改进都欢迎。想先讨论想法，也可以开 Issue。 [Pull Requests](https://github.com/XAgent-Xcoder/Xagent/pulls)

Xagent 采用 [MIT 许可证](LICENSE)，参考了 [ds-harness-remote](https://github.com/liguobao/ds-harness-remote)。Agent 管理中复用的 Orca 代码保留[原许可证](packages/plugin/ORCA-LICENSE)，来源和移植范围见[实现记录](packages/plugin/src/managed-agents/EXTRACTION.md)。

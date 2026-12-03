# Xagent 架构文档

> 本文档基于当前 `Xagent` 仓库结构（`0.7.1-xagent.1`），并结合相邻客户端仓库 `Xagent-iOS` 与 `Xagent-Android` 的对接关系梳理整体架构。
> 线协议细节以 [protocol.md](protocol.md) 为准，安全与传输细节见 [end-to-end-encryption.md](end-to-end-encryption.md) 和 [network.md](network.md)。

---

## 1. 全局拓扑：三仓协同架构

整个 Xagent 生态由 **桌面端 Host 插件 + 云端薄服务端 + 多端客户端** 组成，端到端业务数据全程经 Noise IK 加密，服务端仅承担身份认证、信令转发与密文 Relay：

```mermaid
flowchart TB
  subgraph Mobile["移动端客户端（相邻独立仓库）"]
    IOS["Xagent-iOS<br/>Flutter + Swift（纯远程客户端）<br/>WidgetKit / Live Activity"]
    AND["Xagent-Android<br/>Flutter + Kotlin / ArkTS<br/>远程连接 + 本机 PRoot/Node 引擎"]
  end

  subgraph BuiltinClients["本仓库内置端（apps/）"]
    RN["apps/android (RN/Expo)"]
    EXT["apps/browser (Chrome/Edge MV3)"]
    VSC["apps/vscode (VS Code 扩展)"]
  end

  subgraph Server["薄服务端（apps/server）"]
    SRV["agent.xcodex.vip<br/>账号认证 · 设备绑定 · WebRTC 信令<br/>TURN 凭证 · 密文 Relay · APNs 推送"]
  end

  subgraph Host["电脑端 Host（packages/plugin，运行于 DSH 内）"]
    PLG["xagent / xcodex-remote 插件<br/>Noise IK 握手 · RPC 路由 · 进程与工作区托管"]
    DSH["DSH 原生会话<br/>Typert Gateway"]
    MA["Managed Agents<br/>Claude Code / Codex"]
    ACP["ACP / Codex Gateway<br/>Cursor / AGY / Pi / OpenCode / Hermes"]
    PLG --> DSH
    PLG --> MA
    PLG --> ACP
  end

  IOS -->|"packages/dsh_remote<br/>(WebRTC / LAN / Relay)"| SRV
  AND -->|"packages/dsh_remote<br/>(远程模式)"| SRV
  BuiltinClients -->|"client-core / webrtc"| SRV
  SRV <-->|"E2EE 密文通道 + 控制信令"| PLG
  IOS -.->|"APNs Live Activity 推送"| SRV
```

### 仓库职责边界

| 仓库 | 定位 | 与 `Xagent` 的关系 |
|---|---|---|
| **`Xagent`（本仓库）** | **核心底座与 Host 宿主**：包含 DSH Host 插件、共享协议/加密/传输包、薄服务端以及轻量内置端。 | 提供电脑端运行环境、加密线协议与中心信令/中继服务。 |
| **`Xagent-iOS`** | **iOS 原生远程客户端**（基于 `dsh-go` 的 Flutter + Swift 实现）。 | 通过纯 Dart 包 `packages/dsh_remote` 与 `packages/dsh_client` 直连 `Xagent` Server/Host；Swift 原生层承接 Live Activity 与系统通道。 |
| **`Xagent-Android`** | **Android / 鸿蒙全能客户端**（基于 `dsh-go` 的 Flutter + Kotlin/ArkTS 实现）。 | **远程模式**复用 `packages/dsh_remote` 连接 `Xagent` Host（或走 SSH）；**本机模式**在手机 PRoot Ubuntu 24.04 / 进程内 Node 运行本地 DSH 引擎，不依赖电脑端 `Xagent`。 |

---

## 2. 本仓库目录地图

```text
Xagent/
├── packages/
│   ├── plugin/        # 核心：DSH Host 插件（xcodex-remote / xagent），含桌面端注入 UI 与多 Agent 托管
│   ├── protocol/      # 线协议 Schema、关闭语义、Loopback 与 Wire JSON 契约
│   ├── crypto/        # Noise IK 握手与对称加密原语
│   ├── webrtc/        # WebRTC DataChannel、分片、背压与自适应传输（LAN/P2P/TURN/Relay）
│   ├── client-core/   # TypeScript 客户端核心（RemoteGateway、Codex、ACP、Harness Alpha）
│   ├── tui/           # 终端 TUI 客户端界面
│   └── tui-plugin/    # DSH TUI 插件事件源探测
├── apps/
│   ├── server/        # 可自部署的薄服务端（HTTP API、WS 信令/Relay、Xcodex 鉴权、ICE、APNs）
│   ├── android/       # 仓库内 React Native / Expo 远程客户端
│   ├── browser/       # Chrome/Edge MV3 扩展（设备登录与快速跳转）
│   └── vscode/        # VS Code 远程连接扩展
├── scripts/           # 资源受限测试脚本 (check-with-budget.py)、WebRTC/DSH 打包校验、安装脚本
├── docs/              # 协议、安全、网络、设计文档与部署记录
├── locale/            # 插件多语言资源
├── index.js           # 插件包主入口
└── dsh-plugin.json    # DeepSeek Harness 插件清单
```

---

## 3. 核心层详细设计

### 3.1 Host 插件 (`packages/plugin`)

插件以 `xcodex-remote` 命名空间挂载在 DeepSeek Harness（Cordis 框架）中，兼容 DSH `0.2.0`–`0.2.2` 系列版本，同时向本机 DSH 界面注入「Agent 会话」入口与远程管理面板。

1. **入口与生命周期**
   - [src/index.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/index.ts)：Cordis 插件注册、配置 schema 解析、默认身份目录准备及各个 Runtime 装配。
   - [src/service.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/service.ts)：`HostPluginRuntime`，管理 Host 上线状态、Server 连接生命周期与网关切换。
   - [src/server-connection.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/server-connection.ts) & [src/server-api.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/server-api.ts)：维护与 `apps/server` 的 WebSocket 控制通道、凭据刷新锁及浏览器设备登录。

2. **多后端数据面（Data Plane）**
   Host 将不同来源的 Agent 运行时统一投影为远程客户端可消费的会话与事件流：
   - **DSH 原生会话**：通过 [src/remote-typert-gateway.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/remote-typert-gateway.ts) 与 [src/typert-gateway-switch.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/typert-gateway-switch.ts) 对接官方 Typert Remote Gateway，执行严格的方法 allowlist 过滤。
   - **Managed Agents（受管原生 Agent）**：位于 [src/managed-agents/](file:///Users/joseph/projects/Xagent/packages/plugin/src/managed-agents) 与 [src/managed-agent-backend.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/managed-agent-backend.ts)，[src/managed-agent-gateway.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/managed-agent-gateway.ts)。直接托管 **Claude Code**（`claude-adapter.ts`）与 **Codex**（`codex-adapter.ts`）子进程，负责进程归属保护（`process-ownership.ts`）、流式投影、执行中消息排队（`claude-message-queue.ts`）、结构化提问（`questions.ts`）及持久化目录（[src/managed-session-store/](file:///Users/joseph/projects/Xagent/packages/plugin/src/managed-session-store)）。
   - **ACP / 外部 Agent 网关**：位于 [src/acp/](file:///Users/joseph/projects/Xagent/packages/plugin/src/acp) 与 [src/acp/adapters/](file:///Users/joseph/projects/Xagent/packages/plugin/src/acp/adapters)，通过虚拟事件载体与进程适配器接入 **Cursor、Antigravity (AGY)、Pi、OpenCode、Hermes、Claude** 等后端，并在内存中投影为统一的会话模型。

3. **客户端注入 UI (`src/client/`)**
   - 通过 `package.json` 中的 `dsh.client.inject` 注入 DSH 桌面/Web 侧栏与设置面板（[src/client/panel.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/client/panel.ts)、[src/client/managed-agent.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/client/managed-agent.ts)、[src/client/browser-login.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/client/browser-login.ts)），让用户无需离开 DSH 即可在同一工作区创建/切换 Claude Code 与 Codex 会话、管理模型与推理强度。

4. **工作区工具与安全边界**
   - **RPC 路由与权限**：[src/rpc-router.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/rpc-router.ts)、[src/terminal-policy.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/terminal-policy.ts) 校验设备固定归属（Pinned Trust）、连接输入权与路径 containment。
   - **文件与终端**：支持只读文件预览（`remote-file-content-provider.ts`）、受限工作区上传（`workspace-upload.ts`）及原生终端控制（`remote-terminal-controller.ts`）。
   - **Loopback 预览**：[src/loopback-preview.ts](file:///Users/joseph/projects/Xagent/packages/plugin/src/loopback-preview.ts) 仅允许访问明确白名单端口的 `127.0.0.1` 服务。

---

### 3.2 共享协议、加密与传输底座

| 模块 | 关键实现 | 职责 |
|---|---|---|
| **`packages/protocol`** | [src/index.ts](file:///Users/joseph/projects/Xagent/packages/protocol/src/index.ts)、[close-semantics.ts](file:///Users/joseph/projects/Xagent/packages/protocol/src/close-semantics.ts) | 定义 Host/Server/Client 线协议、RPC 信封、WebRTC 信令与关闭语义；Dart 客户端（`Xagent-iOS`/`Xagent-Android` 的 `dsh_remote`）与 TS 端保持契约对齐。 |
| **`packages/crypto`** | [src/noise.ts](file:///Users/joseph/projects/Xagent/packages/crypto/src/noise.ts) | 基于 Noise IK 模式完成双向身份验证与会话密钥协商，确保 Server 无法窥探业务载荷。 |
| **`packages/webrtc`** | [src/adaptive-transport.ts](file:///Users/joseph/projects/Xagent/packages/webrtc/src/adaptive-transport.ts)、[rtc-data-channel.ts](file:///Users/joseph/projects/Xagent/packages/webrtc/src/rtc-data-channel.ts) | 实现 **LAN → P2P → TURN → 加密 Relay** 自适应选路、大数据包分片重组及 WebSocket 背压控制。 |
| **`packages/client-core`** | [src/remote-gateway.ts](file:///Users/joseph/projects/Xagent/packages/client-core/src/remote-gateway.ts)、[codex-client.ts](file:///Users/joseph/projects/Xagent/packages/client-core/src/codex-client.ts) | 为 TypeScript 客户端（`apps/android`、`apps/vscode` 等）提供统一的远程网关与多后端会话调用封装。 |

---

### 3.3 薄服务端 (`apps/server`)

`apps/server` 是一个可独立部署的轻量服务（当前线上实例对应 `agent.xcodex.vip`），设计原则是**无明文业务状态**：

- **HTTP / WS 主入口**：[src/server.ts](file:///Users/joseph/projects/Xagent/apps/server/src/server.ts) 与 [src/main.ts](file:///Users/joseph/projects/Xagent/apps/server/src/main.ts)。
- **账号与设备管理**：
  - [src/xcodex-auth.ts](file:///Users/joseph/projects/Xagent/apps/server/src/xcodex-auth.ts)：支持 Xcodex/Supabase 多账号（Google PKCE、邮箱验证码、邮箱密码），将上游凭证加密保存于服务端，不暴露给客户端。
  - [src/device-login.ts](file:///Users/joseph/projects/Xagent/apps/server/src/device-login.ts)：设备绑定 + PKCE 浏览器登录换取独立设备凭据。
  - [src/store.ts](file:///Users/joseph/projects/Xagent/apps/server/src/store.ts)：文件级持久化，支持设备归属校验、Token 刷新恢复与吊销隔离。
- **连接协调与中继**：
  - [src/gateway.ts](file:///Users/joseph/projects/Xagent/apps/server/src/gateway.ts)：处理在线状态、`hello.ack` 能力协商、`signal.offer|answer|ice` 转发、`transport.selected` 切换与加密帧 Relay。
  - [src/ice.ts](file:///Users/joseph/projects/Xagent/apps/server/src/ice.ts)：按 coturn REST API 签发短期 STUN/TURN 凭证。
- **移动端后台状态推送**：
  - [src/apns.ts](file:///Users/joseph/projects/Xagent/apps/server/src/apns.ts)：接收已认证 Host 上报的轻量任务状态（`runRef`、`revision`、通用状态枚举），通过 APNs 投递给 `Xagent-iOS` 的 Live Activity（灵动岛/锁屏卡片），不含会话标题、代码或命令等敏感明文。

---

### 3.4 客户端矩阵

| 客户端 | 位置 | 技术栈 | 架构角色与现状 |
|---|---|---|---|
| **Xagent-iOS** | 上级目录 `../Xagent-iOS` | Flutter + Riverpod + Swift | **主力 iOS 远程端**：通过 `packages/dsh_remote` + `packages/dsh_client` 对接 `Xagent`；Swift 层承接 `flutter_webrtc`、语音与 Live Activity。 |
| **Xagent-Android** | 上级目录 `../Xagent-Android` | Flutter + Riverpod + Kotlin / ArkTS | **主力 Android / 鸿蒙端**：远程模式同样通过 `packages/dsh_remote` 对接 `Xagent`；本机模式在手机 PRoot Ubuntu / 进程内 Node 运行自带引擎。 |
| **Built-in Android** | `apps/android` | React Native / Expo | 本仓库自带的 RN 远程客户端实现。 |
| **Browser Extension** | `apps/browser` | TypeScript (MV3) | 轻量扩展：设备凭据兑换、查看在线 Host、跳转同源 Remote Web。 |
| **VS Code Extension** | `apps/vscode` | TypeScript + `werift` | 在 VS Code 中连接并操作远程 Harness / 工作区。 |

---

## 4. 关键数据流

### 4.1 设备建连与 E2EE 通道建立

1. **认证与发现**：Host (`packages/plugin`) 与 Client（如 `Xagent-iOS` / `Xagent-Android` 的 `dsh_remote`）使用同一账号登录 `apps/server`，各自持有独立的设备密钥对与设备凭据。
2. **信令协商**：Client 通过 `apps/server` 的 WebSocket 网关发起连接，`server` 校验同账号归属与设备未吊销后，在双方之间转发 `signal.offer|answer|ice` 并提供短期 TURN 凭证。
3. **Noise IK 握手**：无论底层最终选路为 **LAN 直连、WebRTC P2P、TURN 还是 Server Relay**，Client 与 Host 均在传输通道之上执行 Noise IK 握手并核验本地 Pinned Trust（固定公钥指纹）。
4. **加密 RPC 多路复用**：握手完成后，所有 `session/*`、`workspace/*`、`managedAgent/*`、文件预览与终端数据均作为密文帧在隧道内传输。

### 4.2 会话与多 Agent 投影

- **客户端统一视图**：客户端（如 `dsh_client` / `client-core`）通过 `session/list`、`session/follow`、`session/page` 订阅事件流，无需关心底层具体是 DSH 原生、Claude Code、Codex 还是 ACP 进程。
- **Host 适配转换**：`packages/plugin` 在 Host 侧完成能力发现（如模型目录 `managed-model-directory.ts`）、进程生命周期保护、流式事件归并，以及将各后端工具调用/审批/提问（`questions.ts`）归一化为统一协议事件。

---

## 5. 演进方向

当前仓库内 [docs/design/xagent-digital-worker-architecture.md](file:///Users/joseph/projects/Xagent/docs/design/xagent-digital-worker-architecture.md) 记录了向「个人数字助理 → 数字员工」演进的长期架构思考：
- **本地优先的守护进程**：保持 Host 拥有全部状态与执行权，未来可将核心编排层进一步解耦为不依赖 DSH 的 headless 守护进程（SQLite + 追加写事件日志作为唯一事实来源）。
- **Server 继续保持薄**：仅负责账号、信令、Relay、推送与外部入口，不持有业务明文与执行状态。

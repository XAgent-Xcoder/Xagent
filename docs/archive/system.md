# 早期架构与服务端设计

原始设计包含独立站点的设想。自部署请查[服务端指南](../../apps/server/README.zh.md)。

## 早期系统拓扑

<details>
<summary>展开原始记录</summary>

> 本文档基于当前 `Xagent` 仓库结构（`0.7.1-xagent.1`），并结合相邻客户端仓库 `Xagent-iOS` 与 `Xagent-Android` 的对接关系梳理整体架构。
> 线协议细节以 [protocol.md](../protocol.md) 为准，安全与传输细节见 [end-to-end-encryption.md](../architecture/end-to-end-encryption.md) 和 [network.md](../architecture/network.md)。

---

### 1. 全局拓扑：三仓协同架构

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

#### 仓库职责边界

| 仓库 | 定位 | 与 `Xagent` 的关系 |
|---|---|---|
| **`Xagent`（本仓库）** | **核心底座与 Host 宿主**：包含 DSH Host 插件、共享协议/加密/传输包、薄服务端以及轻量内置端。 | 提供电脑端运行环境、加密线协议与中心信令/中继服务。 |
| **`Xagent-iOS`** | **iOS 原生远程客户端**（基于 `dsh-go` 的 Flutter + Swift 实现）。 | 通过纯 Dart 包 `packages/dsh_remote` 与 `packages/dsh_client` 直连 `Xagent` Server/Host；Swift 原生层承接 Live Activity 与系统通道。 |
| **`Xagent-Android`** | **Android / 鸿蒙全能客户端**（基于 `dsh-go` 的 Flutter + Kotlin/ArkTS 实现）。 | **远程模式**复用 `packages/dsh_remote` 连接 `Xagent` Host（或走 SSH）；**本机模式**在手机 PRoot Ubuntu 24.04 / 进程内 Node 运行本地 DSH 引擎，不依赖电脑端 `Xagent`。 |

---

### 2. 本仓库目录地图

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

### 3. 核心层详细设计

#### 3.1 Host 插件 (`packages/plugin`)

插件以 `xcodex-remote` 命名空间挂载在 DeepSeek Harness（Cordis 框架）中，兼容 DSH `0.2.0`–`0.2.2` 系列版本，同时向本机 DSH 界面注入「Agent 会话」入口与远程管理面板。

1. **入口与生命周期**
   - [src/index.ts](../../packages/plugin/src/index.ts)：Cordis 插件注册、配置 schema 解析、默认身份目录准备及各个 Runtime 装配。
   - [src/service.ts](../../packages/plugin/src/service.ts)：`HostPluginRuntime`，管理 Host 上线状态、Server 连接生命周期与网关切换。
   - [src/server-connection.ts](../../packages/plugin/src/server-connection.ts) & [src/server-api.ts](../../packages/plugin/src/server-api.ts)：维护与 `apps/server` 的 WebSocket 控制通道、凭据刷新锁及浏览器设备登录。

2. **多后端数据面（Data Plane）**
   Host 将不同来源的 Agent 运行时统一投影为远程客户端可消费的会话与事件流：
   - **DSH 原生会话**：通过 [src/remote-typert-gateway.ts](../../packages/plugin/src/remote-typert-gateway.ts) 与 [src/typert-gateway-switch.ts](../../packages/plugin/src/typert-gateway-switch.ts) 对接官方 Typert Remote Gateway，执行严格的方法 allowlist 过滤。
   - **Managed Agents（受管原生 Agent）**：位于 [src/managed-agents/](../../packages/plugin/src/managed-agents) 与 [src/managed-agent-backend.ts](../../packages/plugin/src/managed-agent-backend.ts)，[src/managed-agent-gateway.ts](../../packages/plugin/src/managed-agent-gateway.ts)。直接托管 **Claude Code**（`claude-adapter.ts`）与 **Codex**（`codex-adapter.ts`）子进程，负责进程归属保护（`process-ownership.ts`）、流式投影、执行中消息排队（`claude-message-queue.ts`）、结构化提问（`questions.ts`）及持久化目录（[src/managed-session-store/](../../packages/plugin/src/managed-session-store)）。
   - **ACP / 外部 Agent 网关**：位于 [src/acp/](../../packages/plugin/src/acp) 与 [src/acp/adapters/](../../packages/plugin/src/acp/adapters)，通过虚拟事件载体与进程适配器接入 **Cursor、Antigravity (AGY)、Pi、OpenCode、Hermes、Claude** 等后端，并在内存中投影为统一的会话模型。

3. **客户端注入 UI (`src/client/`)**
   - 通过 `package.json` 中的 `dsh.client.inject` 注入 DSH 桌面/Web 侧栏与设置面板（[src/client/panel.ts](../../packages/plugin/src/client/panel.ts)、[src/client/managed-agent.ts](../../packages/plugin/src/client/managed-agent.ts)、[src/client/browser-login.ts](../../packages/plugin/src/client/browser-login.ts)），让用户无需离开 DSH 即可在同一工作区创建/切换 Claude Code 与 Codex 会话、管理模型与推理强度。

4. **工作区工具与安全边界**
   - **RPC 路由与权限**：[src/rpc-router.ts](../../packages/plugin/src/rpc-router.ts)、[src/terminal-policy.ts](../../packages/plugin/src/terminal-policy.ts) 校验设备固定归属（Pinned Trust）、连接输入权与路径 containment。
   - **文件与终端**：支持只读文件预览（`remote-file-content-provider.ts`）、受限工作区上传（`workspace-upload.ts`）及原生终端控制（`remote-terminal-controller.ts`）。
   - **Loopback 预览**：[src/loopback-preview.ts](../../packages/plugin/src/loopback-preview.ts) 仅允许访问明确白名单端口的 `127.0.0.1` 服务。

---

#### 3.2 共享协议、加密与传输底座

| 模块 | 关键实现 | 职责 |
|---|---|---|
| **`packages/protocol`** | [src/index.ts](../../packages/protocol/src/index.ts)、[close-semantics.ts](../../packages/protocol/src/close-semantics.ts) | 定义 Host/Server/Client 线协议、RPC 信封、WebRTC 信令与关闭语义；Dart 客户端（`Xagent-iOS`/`Xagent-Android` 的 `dsh_remote`）与 TS 端保持契约对齐。 |
| **`packages/crypto`** | [src/noise.ts](../../packages/crypto/src/noise.ts) | 基于 Noise IK 模式完成双向身份验证与会话密钥协商，确保 Server 无法窥探业务载荷。 |
| **`packages/webrtc`** | [src/adaptive-transport.ts](../../packages/webrtc/src/adaptive-transport.ts)、[rtc-data-channel.ts](../../packages/webrtc/src/rtc-data-channel.ts) | 实现 **LAN → P2P → TURN → 加密 Relay** 自适应选路、大数据包分片重组及 WebSocket 背压控制。 |
| **`packages/client-core`** | [src/remote-gateway.ts](../../packages/client-core/src/remote-gateway.ts)、[codex-client.ts](../../packages/client-core/src/codex-client.ts) | 为 TypeScript 客户端（`apps/android`、`apps/vscode` 等）提供统一的远程网关与多后端会话调用封装。 |

---

#### 3.3 薄服务端 (`apps/server`)

`apps/server` 是一个可独立部署的轻量服务（当前线上实例对应 `agent.xcodex.vip`），设计原则是**无明文业务状态**：

- **HTTP / WS 主入口**：[src/server.ts](../../apps/server/src/server.ts) 与 [src/main.ts](../../apps/server/src/main.ts)。
- **账号与设备管理**：
  - [src/xcodex-auth.ts](../../apps/server/src/xcodex-auth.ts)：支持 Xcodex/Supabase 多账号（Google PKCE、邮箱验证码、邮箱密码），将上游凭证加密保存于服务端，不暴露给客户端。
  - [src/device-login.ts](../../apps/server/src/device-login.ts)：设备绑定 + PKCE 浏览器登录换取独立设备凭据。
  - [src/store.ts](../../apps/server/src/store.ts)：文件级持久化，支持设备归属校验、Token 刷新恢复与吊销隔离。
- **连接协调与中继**：
  - [src/gateway.ts](../../apps/server/src/gateway.ts)：处理在线状态、`hello.ack` 能力协商、`signal.offer|answer|ice` 转发、`transport.selected` 切换与加密帧 Relay。
  - [src/ice.ts](../../apps/server/src/ice.ts)：按 coturn REST API 签发短期 STUN/TURN 凭证。
- **移动端后台状态推送**：
  - [src/apns.ts](../../apps/server/src/apns.ts)：接收已认证 Host 上报的轻量任务状态（`runRef`、`revision`、通用状态枚举），通过 APNs 投递给 `Xagent-iOS` 的 Live Activity（灵动岛/锁屏卡片），不含会话标题、代码或命令等敏感明文。

---

#### 3.4 客户端矩阵

| 客户端 | 位置 | 技术栈 | 架构角色与现状 |
|---|---|---|---|
| **Xagent-iOS** | 上级目录 `../Xagent-iOS` | Flutter + Riverpod + Swift | **主力 iOS 远程端**：通过 `packages/dsh_remote` + `packages/dsh_client` 对接 `Xagent`；Swift 层承接 `flutter_webrtc`、语音与 Live Activity。 |
| **Xagent-Android** | 上级目录 `../Xagent-Android` | Flutter + Riverpod + Kotlin / ArkTS | **主力 Android / 鸿蒙端**：远程模式同样通过 `packages/dsh_remote` 对接 `Xagent`；本机模式在手机 PRoot Ubuntu / 进程内 Node 运行自带引擎。 |
| **Built-in Android** | `apps/android` | React Native / Expo | 本仓库自带的 RN 远程客户端实现。 |
| **Browser Extension** | `apps/browser` | TypeScript (MV3) | 轻量扩展：设备凭据兑换、查看在线 Host、跳转同源 Remote Web。 |
| **VS Code Extension** | `apps/vscode` | TypeScript + `werift` | 在 VS Code 中连接并操作远程 Harness / 工作区。 |

---

### 4. 关键数据流

#### 4.1 设备建连与 E2EE 通道建立

1. **认证与发现**：Host (`packages/plugin`) 与 Client（如 `Xagent-iOS` / `Xagent-Android` 的 `dsh_remote`）使用同一账号登录 `apps/server`，各自持有独立的设备密钥对与设备凭据。
2. **信令协商**：Client 通过 `apps/server` 的 WebSocket 网关发起连接，`server` 校验同账号归属与设备未吊销后，在双方之间转发 `signal.offer|answer|ice` 并提供短期 TURN 凭证。
3. **Noise IK 握手**：无论底层最终选路为 **LAN 直连、WebRTC P2P、TURN 还是 Server Relay**，Client 与 Host 均在传输通道之上执行 Noise IK 握手并核验本地 Pinned Trust（固定公钥指纹）。
4. **加密 RPC 多路复用**：握手完成后，所有 `session/*`、`workspace/*`、`managedAgent/*`、文件预览与终端数据均作为密文帧在隧道内传输。

#### 4.2 会话与多 Agent 投影

- **客户端统一视图**：客户端（如 `dsh_client` / `client-core`）通过 `session/list`、`session/follow`、`session/page` 订阅事件流，无需关心底层具体是 DSH 原生、Claude Code、Codex 还是 ACP 进程。
- **Host 适配转换**：`packages/plugin` 在 Host 侧完成能力发现（如模型目录 `managed-model-directory.ts`）、进程生命周期保护、流式事件归并，以及将各后端工具调用/审批/提问（`questions.ts`）归一化为统一协议事件。

---

### 5. 演进方向

当前仓库内 [产品路线图](../../docs/roadmap.md) 记录了向「个人数字助理 → 数字员工」演进的长期架构思考：
- **本地优先的守护进程**：保持 Host 拥有全部状态与执行权，未来可将核心编排层进一步解耦为不依赖 DSH 的 headless 守护进程（SQLite + 追加写事件日志作为唯一事实来源）。
- **Server 继续保持薄**：仅负责账号、信令、Relay、推送与外部入口，不持有业务明文与执行状态。

</details>

## 完整站点草案

<details>
<summary>展开原始记录</summary>

状态：Draft v0.1
日期：2026-08-15
实现状态：**完整站点位于独立 Server 仓库；本仓库 `apps/server` 提供最小自部署子集。**

### 0. 仓库边界（规范性）

本文保留完整 Server 的设计与互操作契约。用户于 2026-09-19 授权在当前仓库实现最小自部署版本，其运行方式与支持的 API 见 [最小 Server 说明](../../apps/server/README.zh.md)。

最小版本参考独立仓库的账号/设备 API、WebSocket Gateway 与 Hub 逻辑，使用环境变量单账号和 JSON 文件持久化，支持 Control/Noise handshake forwarding、WebRTC signaling 转发、短期 TURN credential 与 opaque Relay。Web 提供登录与设备状态页。后文记录独立 Server 项目的完整设计。

### 1. 定位

DSH Remote Server 是一个自部署的**协调与中继服务**。它负责账号授权设备注册、在线状态、连接授权、WebRTC signaling、短期 TURN credential、加密 Relay 和站点管理；它不执行 Harness 任务，也不保存会话明文。

Server、Remote Web 和 Admin 是一个站点：

- 一个 `REMOTE_PUBLIC_URL`
- 一个 FastAPI 进程/API 入口
- 一个 React 构建
- 一个 SQLite 数据库
- 一个 WebSocket endpoint
- `/app` 为 Remote 用户区
- `/app/admin` 为白名单账号可见的管理区（`/admin` 为旧站点路由别名）

独立 Server 项目内部可以按 Python 后端与 React 前端分层，但生产部署不可拆成两个用户站点。这里描述的是外部 Server 项目的目标结构，不是当前仓库目录规划。

### 2. 目标与非目标

#### 目标

- Host 在 NAT 后只通过出站 WSS 即可上线。
- Web/其他 Client 登录账号后直接获得同账号 Host 的访问权限。
- 只允许同一账号下的 Client 与 Host signaling/relay。
- P2P 失败时无缝回退到 TURN 或加密 Relay。
- Admin 能诊断设备、连接和 TURN 健康。
- 单机 SQLite + Docker Compose 即可自部署。
- Server 被入侵时，攻击者仍不能直接读取会话或控制 Host。

#### 非目标

- 不保存 prompt、conversation、workspace 文件、tool output 或 shell history。
- 不提供 Harness RPC 的 HTTP 代理。
- 不提供 terminal、SSH、VNC、远程文件系统或模型代理。
- MVP 不引入 Redis、Kafka、RabbitMQ、Celery、Postgres 或 Kubernetes。
- Admin 不拥有会话解密能力。
- MVP 不做组织、RBAC、SSO、计费和多人协作。

### 3. 系统边界

```text
Host Plugin                    Browser Launcher / Remote Web
    |                                  |
    | WSS outbound                     | HTTPS / HTTPS + WSS
    v                                  v
             DSH Remote Server
       +---------------------------+
       | Account + Device API      |
       | WebSocket Connection Hub  |
       | WebRTC Signaling          |
       | Opaque Encrypted Relay    |
       | TURN Credential Service   |
       | Admin API + React Static  |
       +---------------------------+
                    |
                  SQLite
```

控制面包含设备、membership、连接和 signaling 元数据。数据面中的 Harness RPC/Event 在 Host 和 Client 之间端到端加密；Relay 只转发 ciphertext。

### 4. 技术约束

- Python 3.12+
- FastAPI
- SQLAlchemy 2
- Alembic
- Pydantic v2
- SQLite（WAL）
- uvicorn
- React + Vite + TypeScript（统一站点前端）
- coturn（标准部署可选启用）

### 5. 站点路由

| 路由 | 内容 |
| --- | --- |
| `/` | 项目介绍（Landing Page，公开） |
| `/guide` | 使用指南（公开） |
| `/app/access` | 同账号工作电脑远程访问（需登录） |
| `/app/hosts` | Host 接入与状态（需登录） |
| `/app/*` | Remote 用户区（需登录） |
| `/admin/*` | Admin 管理区 |
| `/api/v1/*` | Remote REST API |
| `/api/v1/admin/*` | Admin REST API |
| `/ws/v1/connect` | Host/Client 统一 WebSocket |
| `/health` | liveness |
| `/ready` | readiness，按部署策略限制细节 |

生产环境由 FastAPI 托管 `apps/web/dist`。API/WebSocket route 必须先于 SPA fallback 注册；未知 `/api/*` 返回 JSON 404，不能返回 `index.html`。

### 6. 身份模型

#### Device

每个 Host/Client 持有随机 `deviceId` 和本地 X25519 identity key。Server 保存 device descriptor 与 public key，不保存 private key。

每个设备同时绑定 `owner_account`。账号归属决定设备间访问边界，device token 只用于
后续 control plane 身份认证；E2EE peer identity 继续绑定具体 connection。

#### Membership

Membership 是 Server 根据相同 `owner_account` 自动维护的 Host/Client 授权边。只有
active membership 且双方账号仍一致时才能：

- 查看 Host presence。
- 创建 Host/Client connection。
- 交换 signaling。
- 使用 Relay。
- 请求该 connection 的 TURN credential。

#### Admin

Admin 无独立入口：只有白名单账号（`DSH_ADMIN_EMAILS` / `DSH_ADMIN_ZHIHU_OPEN_IDS`）
可作为管理员。Admin API 仅接受 web Bearer 令牌（`typ=web` + 白名单）；Remote
device Bearer 与普通 web 账号均不能访问 Admin API。

### 7. 设备注册

Host 与 Client 的首次账号归属必须携带站点账号 token 注册随机身份并获取 Server credential。
Host 还可用账号网页生成的一次性主机匹配码接入。注册行为按 IP/账号限速；重复
deviceId 不允许覆盖已有 public key、role 或 owner。

Server credential 使用短 access token + 可旋转 refresh token，凭据以摘要保存。刷新响应丢失时允许恢复尚未再次轮换、撤销或过期的直接后继；过时 token 被拒绝，但不撤销当前有效凭据。恢复边界与自部署 Server 持久化方式见 [协议 §8.2](../protocol.md#82-refresh)。

Host/Client private key 始终留在设备本地。

同一 Plugin 安装在任一角色已经归属账号后，可用该角色 device credential 注册本机的
相反角色。Server 只继承 owner，仍要求两个角色使用不同 deviceId、identity key 和
token pair。

### 8. 账号授权设计

- Host 和 Client 注册后，Server 查找同账号下所有未撤销的异角色设备并建立
  `device_memberships` 行。
- 无论 Host 先注册还是 Client 先注册，最终授权结果一致。
- 同账号设备重新注册会恢复被撤销的派生授权边；撤销整个设备仍使其 token 与连接失效。
- REST 设备详情、presence、TURN 与 WebSocket connect 都继续校验 membership，防止 IDOR。
- WebSocket connect 在创建 connection 前再次校验双方 `owner_account` 完全一致。
- Host 收到 `connect.incoming.authorization = "account"` 后通过受 membership 保护的
  设备详情接口交叉校验 Client descriptor，再写入本机 pinned trust 并进入安全握手；
  不存在额外设备码、确认事件或本机人工确认 UI。

主机匹配码是另一件事：它只授权一个 Host 加入账号，采用 8 位无歧义 Base32、
10 分钟 TTL、单次消费和 keyed hash 存储。

### 9. REST API

#### Remote API

| Method | Path | Auth | 说明 |
| --- | --- | --- | --- |
| `POST` | `/api/v1/devices/register` | Account | 注册账号拥有的 Host 或 Client，并同步授权边 |
| `POST` | `/api/v1/devices/register-owned-role` | Device | 为同一安装注册账号拥有的相反角色 |
| `POST` | `/api/v1/account/host-registration-codes` | Account | 生成一次性主机匹配码 |
| `POST` | `/api/v1/devices/register-with-code` | rate limited | 使用主机匹配码注册 Host |
| `POST` | `/api/v1/auth/browser-authorizations/exchange` | Account | 用当前 Web 授权注册 Browser Client |
| `GET` | `/api/v1/account/devices` | Account | 返回账号拥有的 Host 及当前在线状态 |
| `GET` | `/api/v1/devices` | Client | 返回该 Client 同账号可访问的 Host |
| `GET` | `/api/v1/devices/{id}` | membership | Host 元数据 |
| `POST` | `/api/v1/auth/refresh` | refresh token | 旋转 token |
| `GET` | `/api/v1/turn/credentials` | active connection | 短期 TURN credential |

具体 request/response 和错误 envelope 见 [protocol.md](../protocol.md)。

#### Admin API

| Method | Path | 说明 |
| --- | --- | --- |
| `GET` | `/api/v1/admin/health` | Server/DB/WebSocket/TURN 健康 |
| `GET` | `/api/v1/admin/devices` | 全站设备元数据 |
| `POST` | `/api/v1/admin/devices/{id}/revoke` | 撤销设备、token、连接 |
| `GET` | `/api/v1/admin/connections` | 连接元数据 |
| `GET` | `/api/v1/admin/settings` | 脱敏的生效配置 |

Admin API 不提供 conversation、workspace、session title、prompt 或 tool output 字段。

### 10. WebSocket Gateway

统一入口 `/ws/v1/connect`。连接必须在短超时内发送 hello；未认证连接不能进入 ConnectionHub。

状态：

```text
ACCEPTED -> AUTHENTICATING -> READY -> DRAINING -> CLOSED
    |             |            |
    +----------> CLOSED <-------+
```

hello 校验：

- protocol version
- role (`host` / `client`)
- deviceId 与 access token subject 一致
- device 未撤销
- token 未过期
- Origin 合法（浏览器 Client）
- clientVersion 与 Host harnessVersion 格式（提供时）
- capabilities 格式与 frame 大小

同一 device 新连接的处理策略必须明确：MVP 采用新连接替换旧连接，旧连接收到 `CONNECTION_REPLACED` 后关闭。

### 11. Signaling

Server 转发 `signal.offer`、`signal.answer` 和 `signal.ice`，但必须校验：

- connectionId 属于发送方。
- targetDeviceId 与 active membership 匹配。
- 发送方/目标角色正确。
- SDP/candidate 大小、频率和总数在限制内。
- connection 已进入允许 signaling 的状态。

Server 不修改 SDP，不参与 DataChannel 业务协议。

同一 `connectionId` 发往同一目标的 `signal.*`、`transport.selected` 与
`secure.handshake` 必须通过单一有序发送队列转发，禁止为不同 frame 启动彼此独立的
fire-and-forget send task。尤其不能让 `secure.handshake` 越过先收到的
`transport.selected`；否则 Client 和 Host 可能把同一条 Noise channel 绑定到不同数据面。
`lan` 是 `transport.selected` 的一等线协议值；双方声明 `transport.lan` capability 时必须
原样转发。只有目标旧 RC2 Host 未声明该 capability 时，才允许兼容降级为 `p2p`。

### 12. Relay

Relay 是 P2P/TURN 不可用时的数据面 fallback。

外层 envelope 可见字段仅用于路由：protocol、connectionId、sender、target、counter、ciphertext 长度。ciphertext 内是完整 Remote Protocol message。

Server 必须：

- 将 payload 视为 opaque bytes。
- 不记录 payload、nonce、完整 message size 序列或解密失败细节。
- 校验 active membership 和 connection ownership。
- 限制单 frame、每秒 frame、每连接队列和总带宽。
- 使用有界发送队列；慢消费者触发 `SLOW_CONSUMER` 断开。
- device revoke 后立即关闭相关 channel。

### 13. TURN

TURN credential 由 `TURN_SECRET` 动态生成，TTL 与 connection 建立窗口匹配。只有 active membership 且处于连接建立阶段的设备可获取。

Server 不向前端返回 `TURN_SECRET`。Admin 只能看到 TURN URL、是否配置、credential 生成是否正常和可选探测结果。

### 14. 数据模型

#### `devices`

`id`, `name`, `role`, `platform`, `public_key`, `owner_account`, `version`, `created_at`, `last_seen_at`, `revoked_at`

#### `host_registration_codes`

`id`, `code_hash`, `owner_account`, `status`, `created_at`, `expires_at`, `consumed_at`, `consumed_device_id`

#### `device_memberships`

`id`, `host_device_id`, `client_device_id`, `created_at`, `last_connected_at`, `revoked_at`

#### `refresh_tokens`

`id`, `device_id`, `membership_id`, `token_hash`, `family_id`, `issued_at`, `expires_at`, `rotated_at`, `revoked_at`

#### `connections`

`id`, `host_device_id`, `client_device_id`, `transport`, `connected_at`, `disconnected_at`, `disconnect_code`, `bytes_relayed`, `p2p_established_ms`

#### `admin_sessions`

`id`, `session_hash`, `created_at`, `expires_at`, `revoked_at`, `last_seen_at`

#### `user_accounts`

站点账号（邮箱或知乎衍生账号 id）：`account`(PK), `password_hash`(argon2id，可空),
`created_at`, `updated_at`, `archived_at`

#### `oauth_identities`

知乎 open_id 与账号的绑定及 access token（hash 存储）：`id`, `account`(FK),
`zhihu_open_id`(unique), `access_token`, `access_token_expires_at`, `created_at`, `updated_at`

#### `user_profiles`

展示资料：`account`(PK/FK), `open_id`, `name`, `headline`, `avatar_url`, `source`(password|oauth), `updated_at`

#### `invite_codes`

一次性邀请码：`invite_code`(PK), `inviter_account`(FK), `invitee_account`, `generation_month`, `created_at`, `used_at`

> 旧 `admin_sessions`（密码会话）表已随白名单 Admin 移除（迁移 `6f2d3e4a5b6c`）。

数据库 schema 明确禁止加入 conversation payload、workspace、session message、tool output 或密钥字段。

### 15. 配置

| 环境变量 | 生产要求 |
| --- | --- |
| `REMOTE_PUBLIC_URL` | 必填，HTTPS URL |
| `REMOTE_SECRET_KEY` | 必填，高熵，不允许默认值 |
| `DATABASE_URL` | 默认 `sqlite:////data/remote.db` |
| `DSH_ADMIN_EMAILS` | Admin 白名单邮箱（逗号分隔）；可选 |
| `DSH_ADMIN_ZHIHU_OPEN_IDS` | Admin 白名单知乎 open_id（逗号分隔）；可选 |
| `STUN_URLS` | 可选 |
| `TURN_URL` | TURN 启用时必填 |
| `TURN_SECRET` | TURN 启用时必填 |
| `HOST_REGISTRATION_CODE_TTL_SECONDS` | 主机匹配码有效期，默认 600 秒 |
| `ACCESS_TOKEN_TTL_SECONDS` | 短 TTL |
| `REFRESH_TOKEN_TTL_SECONDS` | 可配置并支持轮换 |
| `DSH_ZHIHU_OAUTH_APP_ID` | 可选；配置后启用知乎授权登录 |
| `DSH_ZHIHU_OAUTH_APP_KEY` | 可选；同上 |
| `DSH_WEB_LOGIN_TTL_SECONDS` | web 会话有效期，默认 28 天 |
| `DSH_INVITE_CODE_MONTHLY_LIMIT` | 每账号每月邀请码上限，默认 10 |
| `DSH_INVITE_CODE` | 可选；站点通用邀请码，配置后任何人可直接用它注册（可重复使用、无 inviter、不占每月配额） |
| `LOG_LEVEL` | 默认 `INFO` |

启动时校验配置、数据库迁移、可写性和 secret 强度。生产安全配置缺失时拒绝启动。

### 15a. 站点账号登录

Host 插件的账号登录、设备注册、凭证轮换和 WebSocket 接入约定见
[Host 插件接入指南](../integrations/plugin-integration.md)。

- 站点路由 `/app/*` 需要登录；`/guide`、`/` 公开；站点管理
  `/app/admin`（兼容旧 `/admin`）仅白名单账号。
- 登录方式一：知乎 OAuth（`/api/v1/auth/oauth/start` → 知乎授权 →
  `/api/v1/auth/oauth/callback` → 回跳 `?token=`）。state 为内存短时映射 +
  HttpOnly Cookie 校验；未配置凭据时回跳 `?error=oauth_not_configured`。
- 登录方式二：GitHub OAuth（`/api/v1/auth/oauth/github/start` → GitHub 授权 →
  `/api/v1/auth/oauth/github/callback`）；使用不可变 GitHub user id 绑定站点账号。
- Android Client 可对两种 OAuth 使用固定 `dshremote://oauth` 回跳并领取一次性
  Web token 来注册本机 device；其他外部 `return_to` 仍必须拒绝或规范化为 `/app`。
- 桌面扫码登录由 `POST /api/v1/auth/oauth/qr/start?provider=zhihu|github` 创建短期
  一次性会话，原插件轮询 `GET /api/v1/auth/oauth/qr/{qrId}` 领取结果。省略 provider
  时默认知乎以兼容旧客户端；两种 provider 的 Web token 都不进入二维码、手机回调 URL 或日志。
- 登录方式三：邮箱密码，注册需要邀请码
  （`POST /api/v1/auth/register` / `POST /api/v1/auth/login`）。
- web 会话为 HS256 JWT（`typ=web`），与设备令牌隔离；账号接口
  `/api/v1/auth/me|invite-code|invite-codes` 仅接受 web 令牌。
- Browser Launcher 不实现账号、密码或 OAuth 登录。它从已登录的同源 Remote Web 页面临时
  读取 web token，并调用 `POST /api/v1/auth/browser-authorizations/exchange`，用当前 Web 授权和
  自己的独立 identity 换取 Browser device token pair。web token 不得写入扩展存储、日志或 URL。
- Browser Launcher 不承载 Remote Client runtime。取得自己的 Browser device token 后只查询
  Host 和 presence；点击在线 Host 直接打开同源 `/app/remote/{hostDeviceId}`，复用浏览器现有
  Web 登录状态，任何 token 都不得进入 URL。完整约束见 `protocol.md` §8.3。
- 邀请码由已注册用户在 `/api/v1/auth/invite-code` 生成（每月限量），一次性使用，
  不能由创建者本人使用；被使用后记录 `invitee_account` 与 `used_at`。
- 可选 `DSH_INVITE_CODE`（站点通用邀请码）：`register_account` 优先匹配该配置值
  （大小写/空格归一后比较），命中即放行注册——不生成 `invite_codes` 行、不记录
  inviter/invitee、可重复使用；其余码仍走一次性邀请码校验。

### 15b. Admin（白名单，无独立入口）

- Admin 无密码登录/独立会话。账号命中 `DSH_ADMIN_EMAILS`（邮箱精确匹配）或
  `DSH_ADMIN_ZHIHU_OPEN_IDS`（该账号绑定的知乎 open_id 命中）即为管理员。
- 判定函数 `account_service.is_admin_account()`；Admin API 统一依赖
  `web_bearer` + `admin_account`（非白名单 → 403 `AUTH_INVALID`）。
- 前端：站点管理并入 `/app` 用户区（`AppArea`：远程访问 + 工作电脑 + 站点管理 标签页），
  标签页仅对 `isAdmin` 为真的账号渲染；`/me` 返回 `isAdmin` 供前端判断；
  非管理员直接访问 `/app/admin`（或旧 `/admin`）显示 403 页。导航栏无 Admin 入口。
- `admin_sessions` 表与 `ADMIN_PASSWORD_HASH` 已废弃移除；CSRF 双提交不再需要
  （Admin API 只接受 Bearer web 令牌）。

### 16. SQLite 与迁移

- SQLAlchemy 2 typed models。
- Alembic 管理所有 schema 变更。
- 开启 foreign keys、WAL 和 busy timeout。
- 事务完成设备注册、账号授权边同步和 token 签发。
- 清理任务只删除过期临时 Host code/token，不删除审计所需的 revoke 事实。
- 单进程/少量 worker 是 SQLite MVP 的部署边界；扩展到多实例前迁移 Postgres 和外部 presence store。

### 17. 日志与指标

允许记录：requestId、connectionId、截断 deviceId、route、status、transport、duration、bytes、error code、状态迁移。

禁止记录：Authorization、Cookie、refresh token、主机匹配码明文、private/shared key、TURN secret、E2EE payload、prompt、source code、workspace、tool output。

MVP 指标：

- active Host/Client connections
- Host 接入成功/失败/过期/限速
- P2P/TURN/Relay 比例
- connection establishment time
- reconnect/disconnect count
- relay bytes 和 slow consumer
- DB/TURN readiness

### 18. 安全控制

- REST 使用严格 Pydantic schema；未知字段按 endpoint 风险决定拒绝。
- Host code、login、refresh、register、WebSocket hello 独立限速。
- 所有设备查询从 token subject 的 membership 反查，防止 IDOR。
- Admin 无 cookie/密码会话：仅白名单账号（email / 知乎 open_id）经 web Bearer
  令牌访问，普通与设备令牌一律拒绝（401/403）。
- WebSocket 浏览器 Origin 只允许 `REMOTE_PUBLIC_URL`。
- Static 站点启用严格 CSP、HSTS、`X-Content-Type-Options` 和 frame 限制。
- Token hash 存储、refresh rotation 和 reuse detection。
- Device revoke 同时撤销 token、membership 和现有连接。
- Server 不具有 E2EE identity private key，无法伪造可信 Client。

### 19. Admin 功能

Admin 页面并入同一 React 站点的 `/app` 用户区（`/app/admin`，兼容旧 `/admin`），
导航栏没有独立 Admin 入口；白名单管理员在用户区多一个「站点管理」标签页，
`/api/v1/admin/*` 统一依赖 `web_bearer` + `admin_account`（server.md §15b）。

MVP 页面：Health、Devices、Connections、Settings。Settings 对环境变量驱动字段只读并脱敏。Admin 能撤销设备，但不能查看 Remote 会话内容。

### 20. 核心测试策略

只覆盖 Server 核心安全和状态行为：

- 账号授权边自动建立、跨账号拒绝与 IDOR
- Host 匹配码 expire/single-use/rate-limit
- token rotation/reuse/revoke
- WebSocket hello auth、origin、replacement
- signaling target authorization
- relay membership、frame limit、backpressure
- device revoke 后实时断连
- Admin/Remote auth 隔离
- 数据模型和日志不接收业务明文

静态页面托管、Admin 普通筛选、视觉样式、状态标签和非关键 doctor 展示不单独写测试。

### 21. 部署

标准 Compose：

```text
remote-server
  - FastAPI
  - React dist
  - /data/remote.db

coturn
  - shared TURN secret

caddy/nginx（可选）
  - TLS
  - HTTPS/WSS reverse proxy
```

对外只有一个站点 URL；TURN 另开放其协议所需端口。备份 `/data/remote.db` 与 Server secret，绝不备份客户端/Host private key（它们不应存在于 Server）。

### 22. 实现顺序

1. 配置、数据库、迁移和统一站点静态路由。
2. 账号登录、设备注册、token 与 Host 匹配码。
3. 同账号 membership 自动同步与设备查询授权。
4. WebSocket hello 和 ConnectionHub。
5. signaling 与 opaque Relay。
6. Admin health/devices/connections/settings。
7. rate limit、revoke、backpressure 和日志脱敏。
8. TURN credential 和 Docker Compose。
9. 根据 [protocol.md](../protocol.md) 完成互操作验收。


### WebRTC control recovery

Optional `transport.webrtc.resume.v1` preserves authenticated LAN/P2P/TURN
DataChannels across a temporary control outage using a two-sided, five-minute
authorization lease. See [the contract and rollout limits](../architecture/recovery.md#webrtc-控制连接恢复).
This is separate from WebSocket Relay and TURN credential TTL; the relay-only
self-hosted Server does not enable it. Production/native acceptance is not implied.

</details>

## 共享组件设计

<details>
<summary>展开原始记录</summary>

更新时间：2026-10-08。

### 包与应用边界

| 包/应用 | 职责 |
| --- | --- |
| `protocol` | Control / Relay、业务 tunnel 和领域 capability 的类型与运行时 schema |
| `crypto` | X25519、HKDF、ChaCha20-Poly1305、Noise IK 与确定性 vector |
| `webrtc` | Relay / LAN / P2P / TURN 和自适应传输状态 |
| `client-core` | RPC 关联、流/事件分发、Harness / CodeX / ACP Client |
| `plugin` | Host/本地 Remote、账号设备接入、信任、各领域 allowlist 与内存 UI carrier |
| Android / VS Code | 各自 Client 生命周期、凭据与平台 UI |
| Browser | 独立凭据授权与在线 Host Launcher，不建立 Remote transport |
| 最小 Server | 单账号、设备凭据文件持久化、Control/握手转发和 opaque Relay |

[协议](../protocol.md)定义 wire contract；完整 Server 与 Remote Web 由独立仓库实现。
各领域共用身份和加密传输，但不共享业务 authority、RPC 命名空间或会话持久化。

### 身份与授权

Host / Client 使用独立 deviceId 与 X25519 identity。Plugin 身份、credential 和 trusted peer 按规范化 Server origin 与角色隔离，私钥保留设备本地。
Client 凭据与 Host 凭据、浏览器扩展凭据分别隔离。

账号密码、GitHub/知乎授权及主机匹配码由 Server 支持范围决定。匹配码用于 Host 加入账号，不是 Client/Host 配对码。
业务建立前 Client 固定受 membership 保护的 Host descriptor key；Host 同时验证 Server account authorization 和本地 pinned trust。
既有 deviceId 的 key 改变必须拒绝；不能由 presence、名称或 UI 选中状态授予信任。

Plugin 刷新凭据使用跨进程目录锁和锁内重读，不按时间强行抢锁；握手拒绝后最多恢复一次。
连接被替换时停止自动抢占。异常锁恢复见根 README，并行 Host 使用不同 DSH_HOME。

### 加密与传输

Noise IK 绑定双方 identity、Host/Client、connectionId；业务只进入认证后的加密 channel。
AEAD counter、target、连接状态和消息限额共同执行 fail-closed 校验。
Server 可见路由与设备/连接元数据，不读取 Relay 业务明文。最小 Server 可配置 WebRTC signaling/TURN credential 与加密 Relay，不实现独立 Relay attach/resume。

完整 transport 选路使用 LAN / P2P / TURN / Relay；STUN/TURN、ICE、signaling 和 werift/Android 原生互操作已有验证。
网络切换、代理、休眠唤醒、rekey 与长期稳定性仍有独立待办，不能由基础互操作推断全部环境可用。

### 独立业务域

- Harness：`harness.remote.*`，保持官方 Typert 的请求、事件与权限语义。
- CodeX：`codex.app.*`，App Server 固定 allowlist 和 Project / Thread authority。
- ACP：`agent.acp.*`，Cursor / AGY 独立 capability；Host 会话/backend 归属，浏览器只消费 Host 接口。
- File Viewer：`fileviewer.call`，provider 内受限 stat/readRange/list。
- Loopback：`loopback.call`，Host 本地白名单端口和 HTTP/WebSocket 限制。

工具通过既有领域的固定 endpoint 接入。CodeX / ACP 使用 Host 验证的独立会话 scope，不能由 Client 自报 cwd 或通用 RPC 绕过 authority。
终端归属/输入权独立于 Agent 审批；Remote 不得改插件自身访问设置。
图片和超限业务 envelope 使用有界 transfer，限制类型、总量、并发、顺序、空闲期限与连接归属；不扩展为任意文件上传。

### Capability 与兼容

`harness.transport.describe` 在加密通道中探测 carrier、领域与工具支持，老 Host 保留 legacy 降级。
当前 Host 可提供 `workspaceTypes`，Client 同时检查已协商 capability 与 `available`，启用开关不等于实际就绪。
后端初始化不阻塞 Harness，配置热更新只影响对应后端；不可用后端不能替换成另一个后端。
兼容 profile 以[版本说明](distribution.md#历史兼容矩阵)及源码为准，不复制或翻译任意 Harness wire format。

### 断线与恢复

断线关闭连接所属 pending RPC、stream、transfer 和审批句柄；Desktop Harness 回落 Local。
CodeX / ACP 虚拟载体只存在 Client 内存，不进入 DSH SessionStore、Workspace 数据库或 Harness 日志。
恢复重新认证、打开流、获取历史 baseline，丢弃迟到结果，不自动重放 mutation 或终端输入。
Android 已有后端专属恢复行为；共享 pending call/stream 的完整恢复与长期稳定性仍按 TODO 跟踪。

### 安全与测试

Plugin 不监听公网，预览 Client 只监听本机；日志不得包含 token、私钥、匹配码、Prompt、源码与工具输出。
AGY 私有图片 tmp 是有界、按会话隔离的例外，不允许项目写入、任意路径或符号链接逃逸。
未知 method、错误 connection/target、越权会话、identity mismatch、篡改、重放和无效权限回答均拒绝。

核心测试保护 protocol schema、身份加密、账号授权、allowlist、RPC/stream、隔离、恢复与 transport 状态机。
共享 fixture 由所属包验证，跨端验证在真实 runtime 执行；不以 Node 重跑共享代码冒充 Android 原生验收。
待验证项见[TODO](legacy-tasks.md)，协议对齐过程见[Schema 对齐](../development-workflow.md#协议变更核对)。

</details>

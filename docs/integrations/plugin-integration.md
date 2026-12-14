# Host 插件接入

插件通过账号取得设备授权，使用独立设备凭据建立连接。以下以本仓库服务端为准。扫码与主机匹配码属于历史扩展。即使客户端仍保留匹配码方法，本仓库 Server 也没有注册 `register-with-code` 路由。

## 连接前检查

1. 确认插件和客户端连接相同的服务，默认地址为 https://agent.xcodex.vip 。切换服务时隔离本地身份、信任记录和凭据。
2. 按[账号登录与设备授权](../protocol/xcodex-account-auth.md)选择密码登录或浏览器授权。检查 Host 注册是否完成，再检查连接状态。
3. 同一安装可以同时作为 Host 和 Client。两者使用不同设备身份，不能互换令牌。设备管理界面合并展示不改变角色归属。

## 设备身份

首次接入某个 Server 时，插件在本机生成并安全保存：

- `deviceId`：UUIDv7 或 ULID；
- X25519 static identity key pair；
- `identityKey`：32 字节 X25519 公钥的无 padding base64url，通常为 43 字符。

私钥只能保存在本机安全存储中，禁止上传 Server、写日志或随诊断包导出。建议本地存储按 `serverUrl` 分区。

## 远程工具

The Host plugin can expose its `remote_*` tools to the local Harness session. These tools let a session discover trusted Remote Hosts and workspaces, then perform explicitly requested operations such as reading sessions, sending messages, waiting, uploading, or downloading files.

Injection is **enabled by default**. Turn off **Inject Remote Tools** in the detailed Remote settings when a session should not receive these tools. The setting is stored with the Host profile and takes effect after restarting the Host. Disabling it removes the tools from newly started sessions; it does not revoke existing Remote authorization or change the encrypted transport.

The tools are bounded by the same account, device trust, workspace authority, permission, and operation receipt checks as the native Remote UI. Tool descriptions treat Host and workspace names as untrusted data, and mutation tools require user authorization and an operation ID.

中文说明：Host 插件可以把 `remote_*` 工具注入本地 Harness 会话，用于发现受信任的 Remote Host/工作区，以及在用户明确请求后读取会话、发送消息、等待、上传或下载文件。该开关**默认开启**，在详细 Remote 设置中关闭「注入 Remote Tools」即可停用，重启 Host 后生效。关闭只影响新启动会话中的工具注入，不会撤销已有授权或改变加密连接。

## 连接与恢复参考

账号注册和 HTTP 错误以[认证契约](../protocol/xcodex-account-auth.md)为准，连接能力以双方协商结果为准。

### 凭证保存和刷新

建议按以下结构保存，字段名仅供参考：

```json
{
  "serverUrl": "https://agent.xcodex.vip",
  "authorizationMethod": "account",
  "account": "user@example.com",
  "deviceId": "0198...",
  "deviceAccessToken": "...",
  "deviceAccessTokenExpiresAt": 1786000000000,
  "deviceRefreshToken": "...",
  "deviceRefreshTokenExpiresAt": 1789000000000
}
```

本地账号名仅用于展示接入状态，服务端使用凭据判定归属。

刷新设备 token：

```http
POST /api/v1/auth/refresh
Content-Type: application/json

{
  "deviceId": "0198...",
  "refreshToken": "current-refresh-token"
}
```

Server 每次首次刷新都会轮换 refresh token。插件必须将整组新凭证原子落盘后再废弃旧值。按 [协议 §8.2](../protocol.md#82-refresh)，刷新响应丢失可恢复尚未再次轮换、撤销或过期的直接后继；若恢复 pair 的 access 已过期，保存后用其 refresh token 继续正常轮换。过时 token 被拒绝但不会撤销当前有效凭据；旧版 Server 可能仍采用重用即撤销策略。不要并发刷新，同一设备应使用 single-flight/互斥锁。

Plugin 在凭据文件旁保存 `server-credentials.json.refresh-lock` 文件。文件内容为
`DSH_REFRESH_LOCK_V2`。它标记 V2 刷新队列，也阻止 0.6.3 创建同名目录锁。
每个刷新进程用独立 Holder 文件排队。进程退出后，新进程清理已确认死亡的 Holder。
获得队列后，Plugin 重新读取凭据，再执行刷新和原子落盘。等待 15 秒后仍未入队时，
Plugin 返回 `SERVER_CREDENTIALS_BUSY`。进程状态不明时，Plugin 保留 Holder。
硬链接不可用时，Plugin 返回 `SERVER_CREDENTIALS_LOCK_UNSUPPORTED`，不执行刷新。
默认目录迁移和刷新共用目录外的闸门。迁移等待活跃刷新，并清理死亡 Holder。
迁移识别队列写入留下的 `.tmp` 文件；这些文件不授予队列所有权。
刷新失败日志只标记 `phase: credential_refresh` 与错误码，不记录响应正文或 token。

此锁正式支持 Linux 单机本地 ext4 和 XFS。WSL2 ext4.vhdx 用于开发和测试。
不要将 `DSH_HOME` 放在 NFS 或 SMB 共享目录。不要让两台主机共用凭据目录。
Windows Harness Host 的锁恢复未在本次范围内完成验收。Windows 上不明 PID 状态会保留锁。

升级时先停止所有 Harness Host 和 CLI 进程。确认旧进程退出后再启动新版。
旧版不能读取 V2 Marker。新版也不能接管旧版的活跃目录锁。
如需降级到 0.6.3，优先恢复升级前的完整 `$DSH_HOME` 备份。
没有备份时，先停止全部进程并备份当前 `$DSH_HOME`。
然后检查每个 `server-credentials.json.refresh-lock*` 文件，确认没有活跃 Holder。
删除 V2 Marker、Holder 和队列 `.tmp` 文件。将 `$DSH_HOME/ds-harness-remote`
改名为 `$DSH_HOME/remote`，再安装 0.6.3。不要同时保留两个根目录。
0.6.3 的凭据 schema 只接受 `account`、`host_registration_code` 和 `owned_device`。
如凭据使用新字段，保留备份并在 0.6.3 中重新授权。0.6.3 不能直接读取这些凭据。

同一 deviceId 只保留一个控制连接。收到 `4003` 时 Plugin 进入 `CONNECTION_REPLACED`
并停止自动重连；同时运行的 Host 应使用独立 `DSH_HOME` 并分别授权。
收到 `4002` 时，Plugin 使用被拒绝的 access token 对照锁内最新凭据，必要时刷新，
随后重试握手一次；新凭据仍被拒绝时停止恢复，成功完成握手才重置恢复预算。

建议在 access token 到期前 60 秒刷新。收到 `TOKEN_EXPIRED` 可刷新后重试一次；收到 `AUTH_INVALID` 或 `DEVICE_REVOKED` 应停止自动重试，清理设备凭证并提示用户重新登录/接入。

用户随后在 Remote 登录界面使用账号密码重新授权时，Plugin 会把这次显式登录视为新的授权边界：若原
`deviceId` 已被 Server 移除，则先轮换本机 identity、重建 Host 控制连接，再用刚取得的账号 token
注册新设备。这样不需要先进入设置页执行一次完整退出；后台连接仍保持 fail-closed，不会自行抢占或恢复被移除的设备。

### 建立 WebSocket

连接：

```text
wss://agent.xcodex.vip/ws/v1/connect
```

自定义 Server 则从 HTTPS origin 派生 `wss` URL。access token 必须放在首个 `hello` frame 中，禁止放在 URL query：

```json
{
  "v": 1,
  "id": "0198...",
  "type": "hello",
  "timestamp": 1786000000000,
  "payload": {
    "role": "host",
    "deviceId": "0198...",
    "accessToken": "device-access-jwt",
    "protocols": [1],
    "clientVersion": "0.2.9",
    "harnessVersion": "0.1.0-rc.8",
    "capabilities": ["transport.p2p", "transport.turn", "transport.relay"]
  }
}
```

Host 在启动时从当前运行入口定位 `@deepseek-ai/dsh`
运行包读取版本：CLI 入口位于该包根目录之下，沿入口祖先链查找；0.2.0 Desktop 由
`app.asar` 内的 `@deepseek-ai/dsh-desktop-host` 入口拉起、Harness 包是其兄弟目录，则按入口的
模块作用域解析 `@deepseek-ai/dsh/package.json`。读取成功时，Host 在设备注册
descriptor 和首次 `hello` 中作为 `harnessVersion` 上报。读取都失败时省略字段，不能
阻止控制连接。Server 对缺失字段保留已有值。

连接建立后 5 秒内未发送合法 `hello` 会被关闭。成功响应 `hello.ack`：

```json
{
  "v": 1,
  "id": "0198...",
  "type": "hello.ack",
  "timestamp": 1786000000000,
  "payload": {
    "protocol": 1,
    "serverVersion": "0.1.0",
    "connectionSessionId": "0198...",
    "heartbeatIntervalMs": 25000,
    "maxControlFrameBytes": 65536,
    "maxRelayFrameBytes": 1048576,
    "capabilities": ["transport.relay"]
  }
}
```

Server 会发送 `ping`，插件必须及时返回相同 nonce 的 `pong`。同一 deviceId 建立新 WebSocket 时，旧连接会以 `4003 CONNECTION_REPLACED` 关闭，因此插件内部也应保证只有一个连接管理器。

断线重连建议使用带 jitter 的指数退避。认证失败时先刷新设备 access token；设备被撤销时停止重连。

### 账号授权与连接事件

Web 或其他客户端使用同一个账号登录并注册 `role=client` 后，Server 会自动为它与该账号下的 Host 建立授权边。没有创建、领取或确认设备码的接口。

Client 发起 `connect.request` 且 Host 在线时，Host WebSocket 收到：

```json
{
  "v": 1,
  "id": "0198...",
  "type": "connect.incoming",
  "timestamp": 1786000000000,
  "payload": {
    "connectionId": "0198...",
    "clientDeviceId": "0198...",
    "clientIdentityKey": "base64url-x25519-public-key",
    "authorization": "account",
    "preferredTransports": ["lan", "p2p", "turn", "relay"]
  }
}
```

插件只接受 `authorization: "account"`，并校验 `clientDeviceId`、`clientIdentityKey` 与字段格式。随后使用 Host device token 调用 `GET /api/v1/devices/{clientDeviceId}`，确认返回的 role、membership 和 identity key 与事件完全一致；本机已有相同 deviceId 但 key 不同则 fail closed。验证通过后把 descriptor 写入本机 pinned trust，无需弹出人工确认窗口，即可进入安全握手。

`clientIdentityKey` 是本次端到端安全握手的远端静态公钥。插件必须把它绑定到该 `connectionId`，握手期间或连接建立后都不得被替换。Client 同样通过 `GET /api/v1/devices/{hostDeviceId}` 获取并固定 Host 的 `identityKey`。Server 只路由密文，不能替代端到端密钥校验。

Host 必须按 `connectionId` 同时维护来自不同 `clientDeviceId` 的安全通道和对应 Harness bridge（Typert Remote）；
手机 Web 与电脑 Web 等不同设备可以同时在线。每个连接独立计算 pending RPC 和 stream 上限，
其 stream frame 只返回原连接。同一 `clientDeviceId` 重连时只替换该设备的旧连接，不影响其他
Client。

Server 通过原有 `error` frame 的可选 `payload.connectionId` 关闭单条逻辑连接。字段存在时
插件只清理对应 tunnel、RPC router 与原生流，Control WebSocket 和其他 Client 保持在线；字段
不存在时沿用原来的 Control/操作级错误处理。为兼容旧插件，Server 对低于 `0.2.13`、未上报
或版本格式无效的 Host 保持 last-client-wins，不会同时下发多个 Client connection。

### 账号设备查询

使用账号 token 查询当前账号拥有的 Host：

```http
GET /api/v1/account/devices
Authorization: Bearer <accountToken>
```

响应中的每个 Host 都包含 `deviceId`、名称、平台、版本、`lastSeenAt` 与
`online`。`online` 表示当前是否有该 Host 的 WebSocket 连接，可直接用于网页或
插件的主机状态展示。

该接口用于插件登录后的设备恢复/展示，不替代本机私钥。若 Server 返回某个 Host，
但本机没有对应私钥，插件不能冒充或自动认领该设备，应创建新的 device identity。

完整 hosted Server 的网页管理和 Android 使用以下接口修改账号拥有的 Host 名称：

```http
PATCH /api/v1/account/devices/{deviceId}
Authorization: Bearer <accountToken-or-authorized-client-device-token>
Content-Type: application/json

{"name":"书房电脑"}
```

请求名称去除首尾空白，长度为 1–128 个字符；成功响应包含服务端保存的 `name`。
Host 在线或离线均可修改名称，设备 ID、身份密钥和 membership 保持原值。
Android 使用已授权的 Client device token，不保存账号 token 或重新注册 Host；
服务端仍负责检查账号设备归属。此接口尚未在本仓库的最小自部署 Server 中实现，
不支持的 Server 会返回错误，Android 保留编辑内容供重试。

### 最小状态机

```text
NO_SERVER
  → CHOOSE_ENROLLMENT
      ├─ PASSWORD_LOGIN → ACCOUNT_AUTHENTICATED
      └─ ENTER_HOST_CODE → CODE_READY
  → DEVICE_REGISTERED
  → DEVICE_TOKEN_READY
  → WS_CONNECTING
  → ONLINE

access token expired → REFRESHING → WS_CONNECTING
AUTH_INVALID         → ACCOUNT_LOGIN_REQUIRED
DEVICE_REVOKED       → REVOKED（停止重连）
server changed       → NO_SERVER（切换到该 Server 独立的本地状态）
```

### 日志与安全要求

插件日志不得包含：

- 账号密码、账号 token；
- device access/refresh token；
- X25519 private key；
- 尚未使用的主机匹配码；
- Noise handshake secret 或解密后的业务 payload。

可以记录经过截断或哈希处理的 deviceId、connectionId、错误码和连接阶段。生产环境必须校验证书，不允许“忽略 TLS 错误”。



[旧版插件接入记录](https://github.com/XAgent-Xcoder/Xagent/blob/cfd252efd7724fd0f3a2c42026f9d5ff66a60fbb/docs/plugin-integration.md)保留其他服务端的匹配码、扫码与早期接入示例。

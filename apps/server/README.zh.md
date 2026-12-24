# Xagent 自部署服务端

**中文** · [English](README.md) · [桌面插件](../../README.md)

服务端负责账号、设备发现、信令、密文中继和任务通知。工作区与 Agent 进程留在电脑上。默认使用本地单账号，配置 `DSH_SERVER_AUTH_MODE=xcodex` 可接入 [Xcodex 多账号认证](../../docs/protocol/xcodex-account-auth.md)。插件与服务端独立发布。

## 自部署页面

首页地址是 `/`，点击“开始使用”进入登录页；登录成功后进入 `/app/remote` 设备列表。隐私政策位于 `/privacy`。Host 和客户端都填写同一个 Server 地址，并使用相同的账号密码登录。设备凭据由 Server 保存，Web 登录会话使用 HttpOnly Cookie。

## 刷新响应丢失恢复

刷新成功但响应丢失时，重试旧 refresh token 会返回同一组后继凭据，Server 重启后也可恢复。恢复持续到后继再次轮换、撤销或过期，不延长任何 token 的生命周期。若恢复的 access token 已过期，可用恢复的 refresh token 再次轮换。更早的旧 token 会被拒绝，但不撤销当前有效凭据。

已有设备数据保持兼容。升级前已经消耗的 token 没有恢复元数据，无法恢复；已撤销或过期的凭据仍需重新登录。仅更新 Plugin 不会增加此 Server 行为。恢复元数据不保存明文 bearer token，详见 [刷新协议](../../docs/protocol.md#82-refresh)。

## Docker 部署

[Compose 配置](compose.yaml)从本仓源码构建服务端。首次安装、从旧版迁移或切换提交时先显式构建，避免复用旧镜像。已有部署保持原 Compose 项目名与数据卷，先备份状态和配置。首次部署时在仓库根目录执行以下命令。已有 `.env` 时保留原文件。

```sh
cd apps/server
test -f .env || cp .env.example .env
# 编辑 .env，设置账号、密码和公开访问地址
docker compose build server
docker compose up -d --no-build --pull never server
docker compose ps
```

默认在 <http://localhost:8080> 检查登录和设备列表。远程访问请配置 HTTPS 反向代理，让 Host 与客户端使用同一个地址。升级前备份配置和持久化数据，切换到目标提交后重新执行构建与启动命令。保留 `server-data` 卷，避免执行 `down -v`。

### 升级验收与恢复

1. 升级前在受控位置记录源码提交、运行镜像 ID、Compose 项目名、数据与配置备份。确认备份能恢复。不要将原始日志、账号或推送凭据提交到仓库。
2. 用 `docker compose images server` 核对运行镜像。按实际端口访问 `/healthz`，再用隔离账号验证登录、设备发现、原会话续接、跨设备审批和撤权。单独验证长连接、普通推送和实时活动。健康检查通过仅代表服务可响应。
3. 登录或会话异常时暂停升级。核实旧版本能读取现有数据，再从已验证的提交重新构建并沿用原项目名和数据卷。若数据格式不兼容，先停止写入，在隔离环境演练恢复并核对可能丢失的新数据，取得授权后才恢复生产。复验原失败场景。

### 页面白屏或静态资源返回 403

`DSH_SERVER_PUBLIC_URL` 必须与浏览器实际访问的 origin 一致，包括 `http` / `https`、域名和非默认端口；不要填写容器内部地址或页面路径。例如通过 `https://remote.example.com` 访问时，在 `.env` 设置：

```dotenv
DSH_SERVER_PUBLIC_URL=https://remote.example.com
```

修改后执行 `docker compose up -d --no-build --pull never --force-recreate server`；仅 `docker compose restart` 不会更新环境变量。保留现有数据卷，不要执行 `down -v`。

如果 JS/CSS 返回 403，且响应 JSON 中为 `AUTH_INVALID`，优先核对上述配置与请求的 `Origin`。Server 在静态资源处理前执行 origin 校验；因此首页可能打开，JS/CSS 却被拒绝，浏览器随后报告 MIME 为 `application/json` 并白屏。不要通过修改 MIME 或删除 origin 校验来绕过。若响应来自反向代理，则检查代理访问规则；代理应保留浏览器原始 `Origin`。

源码 Docker 构建报 protocol 入口无法解析时，也检查文件权限（`ls -ld packages/protocol packages/protocol/package.json`）。镜像会规范化发布文件的读取/目录遍历权限，并在最终 `node` 用户下校验模块加载。

## 本地启动

需要 Node.js 22、pnpm 9.15.4。在仓库根目录执行：

```bash
pnpm install
pnpm --filter @dsh-remote/protocol build
pnpm --filter @dsh-remote/server build
test -f apps/server/.env || cp apps/server/.env.example apps/server/.env
```

编辑 `apps/server/.env`，设置账号和至少 12 字符的密码，然后启动：

```bash
cd apps/server
node --env-file=.env dist/main.js
```

打开 <http://localhost:8080>。Host 和客户端填写同一 Server 地址，使用同一账号密码登录。建议账号使用邮箱格式，以兼容现有客户端。

| 环境变量 | 用途 / 默认值 |
| --- | --- |
| `DSH_SERVER_ACCOUNT` | 必填，登录账号 |
| `DSH_SERVER_PASSWORD` | 必填，至少 12 字符 |
| `DSH_SERVER_PUBLIC_URL` | 浏览器访问地址，默认 `http://localhost:8080` |
| `DSH_SERVER_HOST` | 监听/端口映射地址，默认 `127.0.0.1`；局域网设为 `0.0.0.0` |
| `DSH_SERVER_PORT` | 默认 `8080` |
| `DSH_SERVER_DATA_FILE` | 默认 `data/state.json`，相对启动目录 |
| `DSH_SERVER_TRUSTED_PROXY_IPS` | 受信任反向代理 peer IP 列表，逗号分隔；留空（默认）时忽略转发 IP |
| `DSH_SERVER_STUN_URLS` | 下发给 Host/Client 的 STUN URL，逗号分隔；留空（默认）时只使用 host candidate |
| `DSH_SERVER_TURN_URLS` | TURN URL，逗号分隔；必须同时配置 `DSH_SERVER_TURN_SECRET` 或 `DSH_SERVER_TURN_USERNAME` + `DSH_SERVER_TURN_PASSWORD` |
| `DSH_SERVER_TURN_SECRET` | coturn REST API 共享密钥；不会下发给客户端 |
| `DSH_SERVER_TURN_USERNAME` | 无法使用共享密钥的部署的静态 TURN 用户名；与 `DSH_SERVER_TURN_SECRET` 互斥 |
| `DSH_SERVER_TURN_PASSWORD` | 静态 TURN 密码；必须与 `DSH_SERVER_TURN_USERNAME` 同时配置 |
| `DSH_SERVER_TURN_TTL_SECONDS` | TURN credential 有效期秒数，60–3600，默认 `300`（仅对短期凭据生效） |

公网使用 HTTPS 反向代理，并将 `DSH_SERVER_PUBLIC_URL` 设为实际域名；代理需支持 `/ws/v1/connect` 的 WebSocket Upgrade，空闲超时大于 75 秒。

## WebRTC 与 TURN

Server 协调与托管 Server 相同的四条路径：`LAN -> P2P -> TURN -> Relay`。

- 在已授权连接的两台设备之间转发 WebRTC `signal.offer` / `signal.answer` / `signal.ice`，并转发发起方的 `transport.selected`（包含对旧 Host 的 `lan -> p2p` 兼容降级）。
- 仅向正在建立的连接的两台设备签发短期 STUN/TURN 配置：`GET /api/v1/turn/credentials`。TURN credential 采用 coturn REST API：`username=<过期秒级时间戳>:<deviceId>`，`credential=base64(HMAC-SHA1(secret, username))`。
- Server 不读取也不解密业务流量：WebRTC 直接承载 Noise 密文，TURN 只转发 WebRTC 数据包，Relay 通过 WebSocket 转发密文。
- WebRTC/TURN 不可用时客户端会自动回退到加密 Relay；`DSH_SERVER_STUN_URLS` / `DSH_SERVER_TURN_URLS` 留空即保持原来的 Relay-only 行为。

需要单独部署 coturn，配置 `use-auth-secret` 且 `static-auth-secret` 与 `DSH_SERVER_TURN_SECRET` 一致，开放 TURN 端口（通常为 3478/UDP、TCP 以及 relay 端口段），并让 STUN/TURN URL 指向 Host 与 Client 都能访问的地址。HTTPS 反向代理只需承载控制 WebSocket 与 REST API，WebRTC/TURN 流量不经过它。

无法使用共享密钥的 TURN 部署可改设 `DSH_SERVER_TURN_USERNAME` + `DSH_SERVER_TURN_PASSWORD`（与 `DSH_SERVER_TURN_SECRET` 互斥，二者不可同时配置）；Server 会把静态凭据下发给连接参与方。优先使用 REST API 短期凭据——静态凭据在轮换前被所有连接共用。

### 反向代理下的限流

默认按 socket peer IP 限流并忽略 `X-Forwarded-For`。使用反向代理时所有连接都来自代理，全部客户端会共用 240/min 的 API 限额和 20/min 的登录限额。将 `DSH_SERVER_TRUSTED_PROXY_IPS` 设为受信任代理 peer IP 的逗号分隔列表，即可按真实客户端 IP 分别限流：

```dotenv
DSH_SERVER_TRUSTED_PROXY_IPS=172.18.0.2,2001:db8::2
```

只接受纯 IPv4 / IPv6 字面量；端口（`10.0.0.1:8080`）、CIDR 网段（`10.0.0.0/8`）和域名会在启动时报错，也不会默认信任任何私网网段。IPv4-mapped IPv6（`::ffff:127.0.0.1`）会规范化为 `127.0.0.1`，两种写法匹配同一条配置。

来自受信任 peer 的请求必须带且仅带一个 `X-Forwarded-For` 头，且值为单个 IP 字面量。缺失、重复、逗号分隔多 IP、`IP:port` 或域名都会返回 HTTP 400 `INVALID_MESSAGE`。其他 peer 的请求一律按 socket IP 处理，客户端无法自行伪造该头来冒充别的地址。

受信任代理必须**覆盖** `X-Forwarded-For` 为真实客户端 IP（不要追加或透传客户端自带的值），并且 Server 端口不能直接暴露到公网，否则信任边界会被绕过。在 Docker 中应填写代理**在 Server 容器内看到的地址**（可用 `docker network inspect <网络名>` 查看），不是 `127.0.0.1`：容器内该地址是 Server 自身。WebSocket 连接和共享同一公网 NAT IP 的客户端仍按同一 IP 共享限额。

修改后执行 `docker compose up -d --no-build --pull never --force-recreate server`；`docker compose restart` 不会重新加载环境变量。

## 功能

- 支持设备注册、凭据刷新、设备发现、Control、WebRTC LAN/P2P/TURN 协调与端到端加密 Relay。
- 单进程运行；持久化保存 `data` 目录。重启后设备凭据保留，Web 需重新登录；修改密码后设备需重新授权。

验证：`pnpm --filter @dsh-remote/server test`。真实跨机与长期连接仍待回归。UI 复用来源见 [web/UPSTREAM.md](web/UPSTREAM.md)。

## 手机推送

Host 单独上报任务状态。普通提醒使用 APNs 或 FCM，灵动岛还需注册活动令牌。默认 Compose 没有传入 `DSH_APNS_*` 和 `DSH_FCM_*`，请按[启动配置](src/main.ts)将所需变量注入服务进程，凭据保存在仓库外。分别验证普通提醒和锁屏状态更新。

## 设备浏览器登录

[登录流程](../../docs/protocol/xcodex-account-auth.md#浏览器授权)使用 `DSH_DEVICE_LOGIN_REDIRECT_URIS` 配置精确回调地址，多个地址以逗号分隔。留空时使用轮询。不要在 URL 或日志中写入领取令牌或 PKCE verifier。

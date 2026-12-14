# 移动端早期方案

当前 Xagent 尚未开放扫码登录。会话和通知以[系统架构](../architecture.md)为准。

## 扫码协议

<details>
<summary>展开原始记录</summary>

状态：服务端已实现；Remote / DSH-Go 需按本文实现，尚未进行双端真机联调或生产部署。

### 用户流程与信任边界

电脑插件展示二维码 → 手机扫码、人工确认 → 手机显示 8 位验证码 → 用户在电脑插件界面输入并点击“确认绑定” → Server 仅校验一次 → 双端分别保存凭证 → 手机连接该 Host。

Host 是 DS Harness 插件，不要求 CLI。验证码不向 Host API、通知、日志或模型工具公开。手机不得代替电脑提交确认。服务端能够验证 X25519 私钥持有和手机验证码，**不能仅凭 HTTP 请求证明真人点击**。Remote 必须将最终提交放在专用本机用户界面，禁止模型工具、远程 Client 或普通远程 RPC 调用；loopback/owner principal 本身不是可信人机隔离。若 DS Harness 无可信原生用户交互能力，需要明确该限制，不能宣称完全阻止本机自动化。

所有正式通信使用 HTTPS；仅本地开发沿用既有 HTTP 策略。二维码服务器 origin 必须先展示给手机用户确认；不同 origin 的旧凭证绝不混用。服务端不提供 DeepSeek 身份认证，不传输 DeepSeek 密码、Cookie 或 Token。

### 数据与兼容性

- 新 Host、新手机共同配对：创建随机 `dsh-device:<UUID>` 内部账号，`account_kind=device_only`，无密码。
- 一端已经登记：沿用该端所有者；另一端新设备归入同一内部账号，但只创建本次 Host—手机关系。
- 双端已有相同所有者：只明确授权本次关系。若这对关系此前撤销，本次重新扫码和验证码确认才允许恢复这一对；其他撤销关系不恢复。
- 双端属于不同内部账号：终态失败 `PAIRING_ACCOUNT_CONFLICT`，不合并账号、不转移设备。手机端不得静默覆盖自己已有的其他账号凭证。
- 设备 ID 对应不同公钥、角色、已撤销身份、已注销账号或管理员管理的云 Host：拒绝。被撤销设备不能用此流程复活。
- 新配对设备 `pairing_restricted=1`。新 Host `role=host,inbound_only=1`，独立 installation，不创建 Client。
- 新手机 `role=client,inbound_only=0`。既有设备保留原权限与配置；例如既有手机主动设置了 inbound-only，本流程不会自动解除。
- 配对设备不能使用 `register-owned-role`；通用注册不能重新登记配对设备、为其恢复全账号自动 Membership。
- 旧普通设备间的原有自动授权保持兼容，但自动授权排除配对受限设备。
- Device-only 在密码登录、Web Token 签发/校验及 Admin 判定均被拒绝。设备 Token 不能兑换 Web 权限。
- 配对手机不能通过账号设备删除接口删除整个 Host；可退出自身设备或撤销自己的具体关系。
- 不修改 Noise IK、P2P、TURN、Relay 协议。连接继续要求有效设备身份、同一 owner、正确角色和有效 Membership。

### 编码与设备描述

JSON UTF-8，时间为 Unix 毫秒，二进制为无 padding 的 canonical base64url。设备公钥为 32 字节 X25519；拒绝非法长度、非规范编码及低阶点。Host、手机 ID 与公钥必须分别不同。

设备描述沿用现有注册结构：

```json
{
  "deviceId": "019a0000-0000-7000-8000-000000000001",
  "name": "My computer",
  "role": "host",
  "platform": "desktop",
  "identityKey": "<32-byte-X25519-public-key-base64url>",
  "clientVersion": "optional",
  "harnessVersion": "optional"
}
```

手机必须 `role=client`。ID 沿用现有 UUID / ULID 格式；会话 ID 为 Server 生成的 UUID。名称等字段沿用现有注册校验。

可选 `deepseekUserId` 是 1～256 字符字符串，只能来自实际可用的非敏感用户信息接口；无法取得时省略，不能解析或上传认证材料。Server 用带用途隔离的 HMAC-SHA256 保存摘要及 `verified=false`；未验证摘要不作为认证、找回、合并或授权依据。既有账号的非空元数据不被后续配对覆盖。客户端可提示不一致，但不能声称完成 DeepSeek 身份验证。

所有配对请求最多 8192 UTF-8 字节；拒绝额外字段和重复 JSON 属性。无数据的 POST 也必须发送 `{}`。不要把秘密放进 URL。

### 私钥持有证明

Server 每个会话生成一个临时 X25519 密钥，只返回公钥 `serverPublicKey`。私钥加密存储，随会话清理。设备长期私钥不上传。

除创建会话外，每个配对 POST 都携带：

```http
X-DSH-Pairing-Proof: <base64url(HMAC-SHA256(proofKey, message))>
```

计算如下：

```text
shared = X25519(localDevicePrivateKey, serverPublicKey)
side = "host" 或 "mobile"（claim 使用 mobile）
proofKey = HKDF-SHA256(
  IKM = shared,
  salt = UTF8(sessionId),
  info = UTF8("dsh-pairing-v1/" + side),
  L = 32
)
bodyHash = lowercaseHex(SHA256(UTF8(rootJsonText)))
message = UTF8("POST\n" + exactPath + "\n" + bodyHash)
```

`exactPath` 如 `/api/v1/device-pairing/sessions/<sessionId>/host/confirm`，不含 origin、查询参数，区分大小写。

`rootJsonText` 是实际发送 JSON 根对象的原始文本，保留内部空白、属性顺序和转义；排除根对象前后的空白。推荐只序列化一次、无外层空白、无 BOM，直接对该字符串签 MAC 并发送相同字节。不能先签一种序列化、再用网络库重新序列化。**这不是 JCS。**

Node / Dart 可直接使用既有 X25519 实现，加 RFC 5869 HKDF-SHA256 和 HMAC-SHA256。不能把 X25519 误用为 Ed25519 签名密钥。固定互操作向量见 `clients/fixtures/pairing/v1/proof.json`。

证明绑定操作和请求内容；不单独签二维码秘密。状态操作的同请求重放没有额外权限；状态迁移、领取及最终提交通过数据库终态和幂等限制。

### API

#### 1. Host 创建会话

`POST /api/v1/device-pairing/sessions`，无需 Bearer / proof：

```json
{"v":1,"device":{"deviceId":"...","name":"...","role":"host","platform":"desktop","identityKey":"..."},"deepseekUserId":"optional"}
```

响应：

```json
{
  "v": 1,
  "sessionId": "<UUID>",
  "expiresAt": 1790000000000,
  "serverPublicKey": "<base64url>",
  "scanSecret": "<32-random-byte-base64url>",
  "host": {"deviceId":"...","name":"...","role":"host","platform":"desktop","identityKey":"...","clientVersion":null,"harnessVersion":null}
}
```

会话有效期固定 180 秒。创建本身不登记设备、不创建用户、不签发 Token；后续 Host 操作需证明持有该公钥的私钥。创建响应丢失时可创建新会话，旧会话自行过期。

兼容旧格式如下。新 Remote 优先使用下面说明的短凭据格式，旧 JSON 二维码仍有效：

```json
{
  "type": "dsh.remote.pairing",
  "v": 1,
  "serverUrl": "https://agent.xcodex.vip",
  "sessionId": "<from-response>",
  "expiresAt": 1790000000000,
  "serverPublicKey": "<from-response>",
  "scanSecret": "<from-response>",
  "host": {"deviceId":"...","name":"...","role":"host","platform":"desktop","identityKey":"...","clientVersion":null,"harnessVersion":null}
}
```

`serverUrl` 为插件实际使用且手机用户确认的规范 origin，不可带 userinfo、路径、查询或 fragment。Host 公钥指纹建议双方统一为 `lowercaseHex(SHA256(decodedIdentityKey))`，界面可分组显示，不要截取原公钥作为安全指纹。二维码中的秘密不能作为最终授权。

#### 2. 手机确认并领取验证码

用户在手机确认后才调用：

`POST /api/v1/device-pairing/sessions/{id}/claim`，mobile proof：

```json
{"scanSecret":"<from-QR>","device":{"deviceId":"...","name":"My phone","role":"client","platform":"android","identityKey":"..."},"deepseekUserId":"optional"}
```

响应：

```json
{"state":"claimed","verificationCode":"00123456","expiresAt":1790000000000}
```

第一份有效 claim 固定本会话的手机身份。完全相同的请求字节和 mobile proof 可恢复同一个验证码；改变请求内容或另一部手机不得接管。不要在恢复时重新生成设备身份。会话进入终态后不能再恢复验证码。

只在手机安全界面展示验证码，保留前导零，不自动复制、分享、记录日志或发到聊天中。Host 端的查询永远不返回验证码。手机不调用 `host/confirm`。

#### 3. 双端查询

```text
POST /api/v1/device-pairing/sessions/{id}/host/status
POST /api/v1/device-pairing/sessions/{id}/mobile/status
```

发送 `{}`，分别携带 host / mobile proof。手机只有在 claim 后才能查询。建议每 2～3 秒轮询，后台暂停并处理 429。

响应：

```json
{
  "v":1,
  "sessionId":"...",
  "state":"claimed",
  "expiresAt":1790000000000,
  "recoverUntil":1790000300000,
  "failureReason":null,
  "attemptConsumed":false,
  "submissionId":null,
  "host":{"deviceId":"...","name":"...","role":"host","platform":"...","identityKey":"...","clientVersion":null,"harnessVersion":null},
  "mobile":{"deviceId":"...","name":"...","role":"client","platform":"...","identityKey":"...","clientVersion":null,"harnessVersion":null},
  "credentials":null
}
```

`mobile` 在未 claim 时为 null；`submissionId` 只向 Host 返回。手机需将响应 Host 身份与二维码核对，不能静默接受公钥替换。

`state`：`created → claimed → approved → completed`。

- `approved`：唯一验证码已正确校验并持久化，登记事务尚待完成；**尚无访问授权**。Host 必须用原提交内容和原 submissionId 重试 confirm，不能让用户重新猜码。普通 status 不自动完成登记。
- `failed`：验证码错误或绑定条件冲突，终态。错误验证码 `failureReason=verification_failed`；其他绑定失败用稳定 API 错误代码。
- `cancelled` / `expired`：终态。
- `completed`：持有对应侧身份才能取得该侧 credentials，绝不返回另一侧 Token。

完成后的 `credentials`：

```json
{
  "account":"dsh-device:<UUID>",
  "accountKind":"device_only",
  "device":{"deviceId":"...","name":"...","role":"client","platform":"android","identityKey":"...","clientVersion":null,"harnessVersion":null},
  "inboundOnly":false,
  "pairingRestricted":true,
  "tokens":{
    "accessToken":"...",
    "accessTokenExpiresAt":1790000000000,
    "refreshToken":"...",
    "refreshTokenExpiresAt":1790000000000
  }
}
```

已有普通账号时 `accountKind=standard`，仍不签发 Web Token。新 Host 的 `inboundOnly=true`。既有 Host 可保留原有效凭证，不必覆盖；本会话新签发的两端凭证独立。

结果可恢复至创建后 480 秒（expiresAt + 300 秒），到期返回 404。领取恢复返回相同 Token，而非不断增发。已撤销设备或 Membership 不允许恢复凭证。已领取后沿用正常 `/api/v1/auth/refresh` 机制；不要不断用旧会话状态覆盖已刷新的凭证。安全保存成功后才发布登录成功并自动连接。

#### 4. Host 唯一最终提交

仅电脑专用本机界面人工操作：

`POST /api/v1/device-pairing/sessions/{id}/host/confirm`，host proof：

```json
{"submissionId":"<stable-random-id-at-least-16-chars>","verificationCode":"00123456"}
```

`submissionId` 为 16～128 字符、每次新会话使用新的随机值。验证码必须为恰好 8 位 ASCII 数字。字段格式错误返回 422，不进行验证码校验；完整有效格式的最终提交仅允许一次。

- 正确或错误都先持久化此次 submissionId、请求 HMAC 和结果，清除验证码材料。
- 正确后另一个事务原子建立用户、设备、单条 Membership 和双端凭证。
- 错误返回 HTTP 200、`state=failed,failureReason=verification_failed`，整个会话作废。
- 同一 submissionId **且完全相同的 JSON 请求字节**重试返回既定结果；如为 approved 可继续完成登记。不同属性顺序也视为不同请求。
- 不同 submissionId 或内容变更返回 409 `PAIRING_ATTEMPT_USED`，不会再次校验。
- 并发提交只允许一个取得机会。客户端在首次提交前冻结请求字节及标识；超时只查状态或重发原请求，不能修改验证码。
- 结果未知时不能向用户展示“再输一次”。若无法恢复原请求，只能取消并发起全新扫码流程。
- 首次提交在期限内正确但完成前超时，approved 会话仍受原有效期约束；过期后重新扫码。

响应结构同 status。失败后重新生成二维码、手机重新确认；禁止后台自动新建会话继续猜旧验证码。

#### 5. 拒绝、取消

```text
POST /api/v1/device-pairing/sessions/{id}/host/cancel
POST /api/v1/device-pairing/sessions/{id}/mobile/cancel
```

`{}`，对应侧 proof。Host 拒绝等同 host/cancel。created/claimed/approved 可取消；终态不被改写，重复取消返回当前状态。completed 之后需撤销 Membership，不以 cancel 撤销已完成绑定。

#### 6. 已授权关系查询、撤销

```text
GET /api/v1/device-memberships?limit=50&cursor=<last-membership-id>
DELETE /api/v1/device-memberships/{peerDeviceId}
```

使用现有设备 Access Bearer，不使用配对 proof。列表仅包含调用设备自身的有效关系：

```json
{"items":[{"membershipId":"...","authorizedAt":1790000000000,"peer":{"deviceId":"...","name":"...","role":"...","platform":"...","identityKey":"...","clientVersion":null,"harnessVersion":null}}],"nextCursor":null}
```

limit 1～100。DELETE 撤销本设备与目标设备的这一条关系，不删除设备或账号，不影响其他手机的关系；无有效关系返回 403。Server 发布授权变更，并请求 Gateway 只断开此设备对；通知失败时由现有授权监控收敛，不影响持久化撤销。断网的端到端 P2P 无法由服务端物理保证瞬时断流，仍沿用既有授权与连接生命周期。

退出并撤销本设备沿用 `DELETE /api/v1/devices/self`；续期沿用 `POST /api/v1/auth/refresh`。手机成功保存凭证后使用原设备列表、Host 公钥固定及连接 API；自动连接目标必须是本次批准的 Host。

### 错误、限额和清理

错误沿用 `{ "error": { "code", "message", "requestId", "retryable" } }`。

| HTTP | code | 客户端动作 |
| --- | --- | --- |
| 422 | INVALID_MESSAGE | 修复格式；不自动猜码 |
| 401 | PAIRING_PROOF_INVALID / PAIRING_SCAN_INVALID | 拒绝继续，检查会话和设备身份 |
| 404 | PAIRING_NOT_FOUND | 会话不存在或结果恢复窗口已结束，重新扫码 |
| 409 | PAIRING_NOT_CLAIMED / PAIRING_CLOSED | 查询状态，终态则重新扫码 |
| 409 | PAIRING_ATTEMPT_USED | 禁止改码重试，恢复原提交或重新扫码 |
| 409 | PAIRING_DEVICE_CONFLICT | 身份已撤销/冲突，不复活旧身份 |
| 403 | WEB_ACCESS_DENIED / DEVICE_SCOPE_REQUIRED / PAIRING_REQUIRED | 不尝试 Web、账号级操作或绕过扫码 |
| 429 | RATE_LIMITED / PAIRING_BUSY | 退避，不自动新建会话猜码 |
| 503 | AUTHORIZATION_SYNC_PENDING | 变更可能已保存；查询状态，不换码重试 |

正确码后遇到 `PAIRING_ACCOUNT_CONFLICT`、`HOST_DEVICE_LIMIT_REACHED` 等业务错误以 HTTP 200 的 failed/failureReason 终态返回。SQLite 暂时失败可为 503，查询状态后重发同一提交；唯一尝试一经持久化不会重新开放。

- `PAIRING_CREATE_RATE_LIMIT` 默认每 IP `5/min`。
- `PAIRING_REQUEST_RATE_LIMIT` 默认每 IP `120/min`，包含轮询。
- 全库最多 1000 个未过期的活动会话，限制跨 API 进程共享。
- IP 滑动限流沿用当前进程内实现；多副本不是分布式全局 IP 限流，需沿用入口防滥用措施，不能宣称可防无限分布式攻击。
- 每分钟清理过期验证码及超过恢复窗口的整个会话（包括加密临时私钥、加密双端结果）。请求路径始终检查有效期，不依赖清理任务及时运行。
- 创建会话也清理到期数据；审计保留 30 天，仅记录会话、事件、设备 ID、时间，不含码、Token、私钥或 DeepSeek 原值。
- 响应 `Cache-Control: no-store`。生产框架禁止记录完整请求 URL；本功能秘密均位于 body/header，客户端也不得记录。

### 迁移、测试与接入顺序

迁移 `0005-device-pairing.sql`，旧账号默认 standard、旧设备默认不受 pairing_restricted 限制。独立 runtime 仅登记版本。历史 SQL / checksum 不改。

按 `docs/database-migrations.md` 在授权的维护窗口、所有写入者停止后执行原生 --migrate；本任务没有对人工固定数据库或生产数据库执行迁移，也没有部署/重启。

本地隔离检查：

```sh
dotnet run --project tests/dotnet-pairing/Checks.csproj -c Release
./scripts/check-dotnet.sh
```

建议 Remote 和 DSH-Go 先跑 proof 固定向量，再对隔离服务完成二维码、手机确认、单次错误、重试恢复和自动连接联调。旧 Server 对新路径返回 404 时显示“不支持扫码设备配对”，不能自动降级到缺少人工确认的方式。

#### Login discovery

`GET /api/v1/auth/oauth/providers` preserves its OAuth `items` array and adds
`capabilities: { "devicePairing": "dsh-pairing-v1" }`. Clients show the DSH-Go
pairing method only after a successful response with this exact capability.
Missing/unknown capability, legacy fallback and discovery failure must not enable
pairing. Discovery uses `Cache-Control: no-store`; refetch after changing Server.
This advertises Host pairing, not Client/controller authorization.

### 短凭据二维码（fragment-ticket-v1）

登录方式发现接口仍为 `GET /api/v1/auth/oauth/providers`，新增独立字段：

```json
{"capabilities":{"devicePairing":"dsh-pairing-v1","devicePairingQr":"fragment-ticket-v1"},"items":[]}
```

新 Remote 仅在服务端明确声明 `devicePairingQr` 时生成短二维码，否则保留旧 JSON 格式；旧 Remote 的创建响应和配对 API 不变。既有未完成的 JSON 二维码继续有效，重启后保留会话原格式。能力发现的网络/非法响应错误不能静默当成不支持；旧发现接口 404 可以保留 JSON 格式。

```text
https://agent.xcodex.vip/pair#v1.<ticket>
```

`ticket` 是现有 `scanSecret`：32 随机字节的 canonical base64url，无 padding，43 个字符（256 位熵），不是可猜测数字短码。二维码不再包含 sessionId、Host 信息或公钥。服务端只存其 SHA-256 摘要，无新增数据库字段或迁移。

手机必须直接解析扫码文本，不先打开网页、不经过第三方短链服务、不跟随重定向。严格校验 scheme/origin、路径恰为 `/pair`、无 userinfo/query、fragment 匹配 `^v1\.[A-Za-z0-9_-]{43}$`，并验证解码长度与 canonical 编码。限制扫码文本长度（建议最多 2048 UTF-8 字节）。默认要求 HTTPS；HTTP 仅沿用明确允许的本地开发/自托管策略，不能因扫码任意绕过安全策略。先让用户确认服务 origin，再向该 origin 发送无账号凭据的请求；不可携带 Web Cookie、旧 Token、手机私钥或 DeepSeek 凭据。

```http
POST /api/v1/device-pairing/resolve
Content-Type: application/json

{"ticket":"<fragment中v1.之后的43字符>"}
```

响应为现有创建响应，格式完全相同：`v, sessionId, expiresAt, serverPublicKey, scanSecret, host`。手机必须校验 `v === 1`、`scanSecret === ticket`、有效期、Host role/ID、canonical 公钥等原有字段，结合已确认的扫码 origin 建立本次配对上下文；响应不另提供可切换的 serverUrl。只允许 `created` 且未过期的会话解析。未知、错误、已领取、取消、失败、完成或过期的 ticket 均返回 `404 PAIRING_NOT_FOUND`；字段长度或额外字段错误返回 422。响应 `Cache-Control: no-store`。按来源 IP 限流，默认 30/min，超限 429；沿用 8192 字节请求上限。

解析是只读操作，**不消耗领取机会**，网络丢包可安全重发相同 ticket。真正的一次性消费仍在带手机密钥证明的原子 `claim` 中完成；并发手机只允许一个成功。解析不创建用户、不绑定设备、不返回验证码或设备凭据。解析后，先展示服务器和 Host 身份给用户，手机主动确认后再提交 claim。claim 及后续 proof、8 位验证码单次尝试、Host 最终人工确认、权限和凭证恢复协议均不变。claim 响应丢失应重发原 claim，不重新 resolve。

手机须固定首次 resolve 的 Host ID/公钥和服务端会话公钥，后续状态/完成响应必须一致。与旧完整 JSON 的离线携带公钥不同，短格式的首次信息来源是用户确认 origin 的 HTTPS 服务；不能声称它额外提供了独立的 Host 公钥验证。若服务端被攻破，短格式没有独立于该服务的身份保证。

fragment 不进入 HTTP 请求 URL；但 ticket 依旧是秘密，不得进入日志、分析、崩溃上报、剪贴板或外部浏览器历史。POST 请求体也必须在代理和客户端日志中脱敏。GET `/pair` 仅返回无脚本/外部资源的引导文案，不解析、不 claim；设置 no-store、no-referrer 和严格 CSP，通用相机打开页面不会绑定设备。

DSH Go 实现顺序：识别短格式并确认 origin → resolve → 校验并固定会话/Host 信息 → 展示 Host 并由手机用户确认 → 复用原 claim/验证码/轮询/安全存储/自动连接流程。同时保留下面的旧 JSON 扫码解析，用于旧服务和已显示二维码；未知格式明确拒绝，不猜测协议。Dart/Android 实现和真机扫码尚未完成。

</details>

## 配对接入

<details>
<summary>展开原始记录</summary>

服务端与 Remote 插件已实现。DSH-Go 需要实现本文的手机侧流程，尚未完成 Dart / Android 真机验收。

权威协议：[device-pairing-v1.md](#扫码协议)。先执行该协议的固定密钥证明向量，再接入界面和自动连接；不要自行改动 API、状态名称或证明字节编码。

### 用户看到的流程

1. 在 DSH-Go 的 Remote 入口选择扫描电脑二维码。
2. 展示服务器、Host 名称及公钥指纹，用户在手机主动确认。
3. 手机提交 claim 后显示 Server 返回的 8 位验证码，保留前导零。
4. 提示用户到**电脑本机 Remote 插件设置**输入验证码、点击“确认绑定”。手机绝不替电脑提交。
5. 手机轮询等待；Server 完成后安全保存本手机的设备凭证、固定 Host 公钥，自动连接二维码指定的 Host。

文案必须说明：**验证码只有一次校验机会，电脑输错后整个会话失效，需重新生成二维码、扫码和手机确认。**

手机不得提供“替电脑确认”、自动回填、复制/分享验证码到聊天或后台自动猜码的功能。验证码不进入日志、通知正文、分析事件、普通配置或剪贴板。前后台切换、截图及后台预览保护按平台能力落实，并保留无障碍操作。

### 在现有源码中的接入位置

此前源码审查基于 DSH-Go `219f2d1`；实施前复核当前分支，路径或函数变化时按实际实现调整：

| 位置 | 建议改造 |
| --- | --- |
| `packages/dsh_remote/lib/src/server/server_api.dart` | 二维码校验、mobile proof、claim、mobile/status、mobile/cancel 请求 |
| `packages/dsh_remote/lib/src/account/remote_account.dart` | 独立设备身份复用、配对状态、凭证导入、安全存储、Host 公钥固定 |
| `app/lib/remote/relay/dsh_remote_backend.dart` | 向 App 暴露扫码配对状态，完成后复用现有连接路径 |
| `app/lib/state/hosts_state.dart` | 目标 Host 选择、取消/退出/服务器切换竞态隔离 |
| `app/lib/remote/secret_store.dart` | 复用 flutter_secure_storage，不新增普通设置中的秘密存储 |
| App Remote 界面 | 相机扫码、手机确认、验证码展示、等待/失败/重试状态 |

配对是设备登录路径，不走 `_registerWithAccountToken`，不调用 `/auth/register`、`/auth/login`、网站 OAuth 或 `/devices/register`。可以复用其中的身份准备、Token 校验、凭证持久化和状态发布步骤，但不要再请求 Web Token。

新增方法名由 DSH-Go 自行决定；本文没有宣称其已存在或已实现。

### 二维码

### 短凭据二维码（fragment-ticket-v1）

登录方式发现接口仍为 `GET /api/v1/auth/oauth/providers`，新增独立字段：

```json
{"capabilities":{"devicePairing":"dsh-pairing-v1","devicePairingQr":"fragment-ticket-v1"},"items":[]}
```

新 Remote 仅在服务端明确声明 `devicePairingQr` 时生成短二维码，否则保留旧 JSON 格式；旧 Remote 的创建响应和配对 API 不变。既有未完成的 JSON 二维码继续有效，重启后保留会话原格式。能力发现的网络/非法响应错误不能静默当成不支持；旧发现接口 404 可以保留 JSON 格式。

```text
https://agent.xcodex.vip/pair#v1.<ticket>
```

`ticket` 是现有 `scanSecret`：32 随机字节的 canonical base64url，无 padding，43 个字符（256 位熵），不是可猜测数字短码。二维码不再包含 sessionId、Host 信息或公钥。服务端只存其 SHA-256 摘要，无新增数据库字段或迁移。

手机必须直接解析扫码文本，不先打开网页、不经过第三方短链服务、不跟随重定向。严格校验 scheme/origin、路径恰为 `/pair`、无 userinfo/query、fragment 匹配 `^v1\.[A-Za-z0-9_-]{43}$`，并验证解码长度与 canonical 编码。限制扫码文本长度（建议最多 2048 UTF-8 字节）。默认要求 HTTPS；HTTP 仅沿用明确允许的本地开发/自托管策略，不能因扫码任意绕过安全策略。先让用户确认服务 origin，再向该 origin 发送无账号凭据的请求；不可携带 Web Cookie、旧 Token、手机私钥或 DeepSeek 凭据。

```http
POST /api/v1/device-pairing/resolve
Content-Type: application/json

{"ticket":"<fragment中v1.之后的43字符>"}
```

响应为现有创建响应，格式完全相同：`v, sessionId, expiresAt, serverPublicKey, scanSecret, host`。手机必须校验 `v === 1`、`scanSecret === ticket`、有效期、Host role/ID、canonical 公钥等原有字段，结合已确认的扫码 origin 建立本次配对上下文；响应不另提供可切换的 serverUrl。只允许 `created` 且未过期的会话解析。未知、错误、已领取、取消、失败、完成或过期的 ticket 均返回 `404 PAIRING_NOT_FOUND`；字段长度或额外字段错误返回 422。响应 `Cache-Control: no-store`。按来源 IP 限流，默认 30/min，超限 429；沿用 8192 字节请求上限。

解析是只读操作，**不消耗领取机会**，网络丢包可安全重发相同 ticket。真正的一次性消费仍在带手机密钥证明的原子 `claim` 中完成；并发手机只允许一个成功。解析不创建用户、不绑定设备、不返回验证码或设备凭据。解析后，先展示服务器和 Host 身份给用户，手机主动确认后再提交 claim。claim 及后续 proof、8 位验证码单次尝试、Host 最终人工确认、权限和凭证恢复协议均不变。claim 响应丢失应重发原 claim，不重新 resolve。

手机须固定首次 resolve 的 Host ID/公钥和服务端会话公钥，后续状态/完成响应必须一致。与旧完整 JSON 的离线携带公钥不同，短格式的首次信息来源是用户确认 origin 的 HTTPS 服务；不能声称它额外提供了独立的 Host 公钥验证。若服务端被攻破，短格式没有独立于该服务的身份保证。

fragment 不进入 HTTP 请求 URL；但 ticket 依旧是秘密，不得进入日志、分析、崩溃上报、剪贴板或外部浏览器历史。POST 请求体也必须在代理和客户端日志中脱敏。GET `/pair` 仅返回无脚本/外部资源的引导文案，不解析、不 claim；设置 no-store、no-referrer 和严格 CSP，通用相机打开页面不会绑定设备。

DSH Go 实现顺序：识别短格式并确认 origin → resolve → 校验并固定会话/Host 信息 → 展示 Host 并由手机用户确认 → 复用原 claim/验证码/轮询/安全存储/自动连接流程。同时保留下面的旧 JSON 扫码解析，用于旧服务和已显示二维码；未知格式明确拒绝，不猜测协议。Dart/Android 实现和真机扫码尚未完成。

旧格式（兼容保留）：

```json
{
  "type":"dsh.remote.pairing",
  "v":1,
  "serverUrl":"https://agent.xcodex.vip",
  "sessionId":"<UUID>",
  "expiresAt":1790000000000,
  "serverPublicKey":"<32-byte-base64url>",
  "scanSecret":"<32-byte-base64url>",
  "host":{
    "deviceId":"<UUID-or-ULID>",
    "name":"My computer",
    "role":"host",
    "platform":"desktop",
    "identityKey":"<32-byte-base64url>"
  }
}
```

可含协议定义的 nullable/optional 版本字段。限制扫描文本长度、字段长度和协议版本；拒绝非法公钥、设备角色、过期会话和无效 origin。

`serverUrl` 只能是规范 origin，不含路径、query、fragment、userinfo。默认 HTTPS；本地开发及自托管遵循现有策略。手机确认新 origin 前不发送任何既有凭证；跨服务器存储隔离不得被二维码绕过。旧 JSON 模式的服务器返回 Host 身份必须与二维码一致；短模式与首次 resolve 固定值一致，不静默接受更换后的公钥。

双方界面统一显示完整指纹 `lowercaseHex(SHA256(decodedIdentityKey))`，可按组展示，但底层比较完整公钥。

### 准备手机身份和证明

为该 Server 生成或复用手机自己的 X25519 身份；私钥只在本机安全存储。重试、前后台切换和恢复过程中不能更换 deviceId 或密钥。

对每个 mobile POST：

```text
shared = X25519(phonePrivateKey, QR.serverPublicKey)
proofKey = HKDF-SHA256(shared,
    salt=UTF8(QR.sessionId),
    info=UTF8("dsh-pairing-v1/mobile"), L=32)
raw = 实际发送的 JSON 字符串（只序列化一次，无外层空白）
message = UTF8("POST\n" + path + "\n" + lowercaseHex(SHA256(UTF8(raw))))
X-DSH-Pairing-Proof = base64urlWithoutPadding(HMAC-SHA256(proofKey, message))
```

所有请求使用 UTF-8。哈希的是实际 JSON 文本，不是排序后的对象；属性顺序、内部空白和 Unicode 转义变化都会改变 proof。网络库不能再次序列化。X25519 不是签名算法，不转换为 Ed25519。

固定向量：Server `clients/fixtures/pairing/v1/proof.json`；Remote `fixtures/pairing/v1/proof.json`，两份相同。覆盖 mobile/status 和 Host 证明，Dart 首先核对 mobile 向量。向量中的私钥是公开测试材料，不能用于真实设备。

### 手机确认和验证码

用户主动确认后发送：

```http
POST /api/v1/device-pairing/sessions/{sessionId}/claim
Content-Type: application/json
X-DSH-Pairing-Proof: <mobile-proof>
```

```json
{"scanSecret":"<QR.scanSecret>","device":{"deviceId":"<phone-id>","name":"My phone","role":"client","platform":"android","identityKey":"<phone-public-key>"}}
```

响应：

```json
{"state":"claimed","verificationCode":"00123456","expiresAt":1790000000000}
```

此时**还没有 Remote 登录或连接权限**。

保存本次 claim 的准确请求字节以便受保护地短期恢复；响应丢失可携同一身份和完全相同的请求恢复同一个验证码，不能修改描述字段或为同一会话生成新码。不要把 claim 请求或验证码放入普通配置。临时配对材料必须按 origin、会话和手机身份隔离并在终态清理。

`deepseekUserId` 为可选非敏感元数据。没有实际可用接口时省略；不要为取得它上传或解析 DeepSeek 密码、Cookie、Token。它未经验证，不用于账号合并、设备找回或授权。

### 等待电脑和领取结果

每 2～3 秒：

```http
POST /api/v1/device-pairing/sessions/{sessionId}/mobile/status
Content-Type: application/json
X-DSH-Pairing-Proof: <mobile-proof-for-this-path>

{}
```

| state | 手机行为 |
| --- | --- |
| claimed | 显示验证码，等待电脑人工提交 |
| approved | 电脑验证码已正确提交，等待服务端完成；仍不连接、不发布登录成功 |
| completed | 校验并保存本手机 credentials，固定 Host 公钥后自动连接 |
| failed | 清除验证码，说明配对失败，需要重新扫码；不能继续使用旧码 |
| cancelled | 清除临时状态，回到 Remote 入口 |
| expired | 清除临时状态，要求电脑重新生成二维码 |

completed 响应的 credentials：

```json
{
  "account":"dsh-device:<UUID>",
  "accountKind":"device_only",
  "device":{"deviceId":"<phone-id>","name":"My phone","role":"client","platform":"android","identityKey":"<phone-public-key>"},
  "inboundOnly":false,
  "pairingRestricted":true,
  "tokens":{"accessToken":"...","accessTokenExpiresAt":1790000000000,"refreshToken":"...","refreshTokenExpiresAt":1790000000000}
}
```

必须校验：sessionId、二维码 Host 公钥和 ID、本手机 ID/公钥/role、有效的 Token 字段。不要把 Host 凭证作为手机凭证使用。先完成安全存储，再发布登录成功；存储失败可在恢复窗口重取同一组凭证。不能用旧轮询结果覆盖已经刷新的凭证。

本会话结果在 `expiresAt + 300 秒` 后不可领取（创建后共 480 秒）。验证码有效期仍为创建后 180 秒；恢复窗口不增加验证码尝试机会。

自动连接复用原有 RemoteAccount/Host 信任固定、Noise IK、WebRTC/P2P/TURN/Relay 逻辑，目标必须是本次二维码的 Host，不能随意选择列表中的第一台。手机后台时暂停不必要轮询，恢复前先验证当前 origin、账号及配对代次。

### 取消、续期和撤销

用户取消：`POST .../{sessionId}/mobile/cancel`，body `{}`、mobile proof。completed 后不能靠 cancel 撤销绑定。

完成后沿用设备 Token：

- `POST /api/v1/auth/refresh`：正常设备凭证轮换。
- `GET /api/v1/devices`：仅发现已经授权的 Host。
- `GET /api/v1/devices/{hostId}`：获取并核对公钥和 Membership。
- `GET /api/v1/device-memberships`：查看本手机自己的授权关系。
- `DELETE /api/v1/device-memberships/{hostId}`：只撤销本手机与该 Host 的关系。
- `DELETE /api/v1/devices/self`：退出并撤销本手机身份及其授权。

不要调用账号级 Host 删除接口删除整台电脑。绑定不赋予手机 Web、Admin、云资源或其他设备的管理权限。

### 既有账号与异常

- Device-only 不允许 Remote Web 登录；不要提供“继续登录网页”来完成配对。
- 新手机配对既有 Host 时，沿用 Host 内部所有者，只授权这一对。
- 手机已注册在另一个内部账号，而目标 Host 已有不同所有者：Server 返回 failed / `PAIRING_ACCOUNT_CONFLICT`。不自动注销、覆盖已有凭证、合并账号或转移 Host；先向用户解释，让其明确选择后续操作。
- `PAIRING_CLOSED`、`PAIRING_ATTEMPT_USED`：查询结果或重新扫码，不更换验证码继续尝试。
- 429：退避，不能自动生成新会话绕过限制。
- 503 / `AUTHORIZATION_SYNC_PENDING`：变更可能已保存，查询状态；不重新 claim 为另一身份。
- 旧 Server 404：明确不支持；不退回跳过电脑验证码的流程。
- 手机从不调用 `/host/confirm`；原提交恢复由电脑端负责。

新 Host 默认仅被控，不派生 Client 身份。DSH-Go 不能在配对后替 Host 打开主控权限。

### 验收清单

1. Dart 实际运行 mobile proof 固定向量通过。
2. 手机人工确认前不提交 claim；电脑成功提交前无 Token、无远程访问。
3. 手机显示的码保留前导零、只有一个有效期，不向 Host 查询接口或日志泄露。
4. 电脑首次输错，手机进入失败终态；同二维码/验证码不能继续尝试。
5. 手机断网、退出、切后台、重复扫码、服务器切换及迟到响应不能串用身份。
6. 正确完成后安全存储、Host 公钥固定、自动连接；冷启动后按现有设备凭证恢复。
7. 凭证存储失败可在窗口内恢复；已刷新的凭证不被旧结果覆盖。
8. Host 公钥替换、错误会话、错误手机身份、撤销及账号冲突均 fail closed。
9. 正常账号原有密码/OAuth 登录、恢复和连接保持兼容。
10. Android 真机执行完整流程及原有 E2EE/P2P/Relay 回归。Node 模拟手机的通过不等同于 Dart 或真机验收。

### 已完成的跨仓库验证

Remote `scripts/check-device-pairing.ts` 使用隔离临时数据库、实际 C# API/Gateway、Remote HostPairing、HostServerConnection 和 Node 模拟手机，覆盖：配对前无凭证、正确配对、独立凭证、重启恢复、Host hello、Noise/Relay 加密 RPC、具体关系撤销。

它不会连接生产，不使用固定人工账号，不替真实用户批准配对。

运行前构建 Server 的两个 C# 项目；在 Remote 仓库使用 Node 24.9+：

```sh
DSH_PAIRING_SERVER_ROOT=/absolute/path/to/deepseek-harness-server pnpm exec tsx scripts/check-device-pairing.ts
```

完整 wire schema、错误码、限额和迁移说明以权威协议及 Server OpenAPI 为准。

</details>

## 旧托管能力

<details>
<summary>展开原始记录</summary>

### 范围

基于插件 `0.7.0-xcodex.4`，补充 Android / iOS 的能力发现契约与直接续接修复。本次不修改远程登录、中继服务、Nginx、DNS 或任何服务启动配置。代码尚不代表已发布的新插件包。

- 手机 `managedAgent/agents` 读取已注册 Agent 的 id、name、icon、capabilities。`available` / `registered` 只表示注册；`availability: unverified` 不承诺 CLI 已安装或已登录。
- `managedAgent/create` 请求的 `request` 对象包含 `workspaceId`、`agentId`、`operationId`；客户端显式重试必须复用同一 operationId，不得回退原生 `session/create`。
- 列表及 follow 快照使用 `projections.values.managedAgent` 提供身份与能力；手机不能根据标题或模型名猜 Agent。
- 会话模型使用 `session/modelCatalog`，带 `request.sessionId`；无 sessionId 的原生全局目录不改变。
- 支持文本、模型选择、重命名、归档和恢复；Codex 推理强度由其目录提供。当前不支持托管附件、插话/排队、置顶、工作区移动、分叉、回退、压缩、线程目标及完整上下文用量。
- 非空附件收据明确返回 `MANAGED_ATTACHMENTS_NOT_SUPPORTED`，不能静默丢弃。
- Host 重启后，可信 owner 直接按会话 ID follow 时先恢复持久化会话归属，避免错误落到原生处理器。非 owner 不触发此发现，既有所有权检查保留。

### 验证与发布待办

- 后端与网关定向单测：36 项通过；`tsc --noEmit` 通过。
- 手机两仓库分支：`feat/xcodex-managed-agents`；各自 `docs/managed-agent-mobile.md` 记录基线、自动化结果和真机待办。
- 待构建/发布包含此协议的插件包，并与新 Android/iOS 安装包进行真实账号、双端消息、断线恢复、单设备撤销验收。
- 不将单测结果当成真机、真实 CLI 或线上部署通过。

</details>

## 实时活动设计

<details>
<summary>展开原始记录</summary>

目标仓库为 Xagent，建议归档于 docs/design/ios-live-activity.md。本文是待实施方案。配套设计见相邻 Xagent-IOS 仓库 docs/fork/2026-11-23-ios-移动端连接与同步增强-design.md 第五节。

### 用户场景

用户在手机发起或查看一轮正在运行的任务，随后锁屏。电脑上的 Claude Code 或 Codex 请求权限时，锁屏和灵动岛显示“待审批”。从电脑批准后恢复“运行中”，结束后显示结果。首版由 iOS 在前台创建 Live Activity。电脑独立发起任务时远程新建卡片留待后续。

### Host 插件

1. 先沿 packages/plugin/src/managed-agents/runtime.ts、claude-adapter.ts、codex-adapter.ts 和 questions.ts 核对两个 harness 的真实事件。原生 dsh 的真实事件来自 Gateway 的 $events 流；tui-event-source.ts 只探测 ready 帧。首版覆盖 managed Claude Code 和 Codex。记录各模式能可靠识别哪些转换；缺事件的模式应明确标明。尤其检查手机断开后事件源是否继续工作。
2. 为每轮执行分配稳定、不透明的 runRef，建立与本机 host、会话、轮次的映射。向经既有归属校验的 iOS 客户端提供 runRef。一个会话的下一轮获得新的标识。子任务事件归并时，以本轮仍待处理的请求集合决定状态。
3. 在 Host 确认状态变化时上报下表事件。每轮维护递增 revision、最新状态及发生时间。离线时保存最新待发送状态，重连后重试，重复上报应幂等。保持事件采集独立于手机的 session/follow 或 WebRTC 订阅。

| 活动状态 | Managed Claude Code | Managed Codex | 原生 dsh |
| --- | --- | --- | --- |
| running | 本轮 turn-started | turn/started | 未验证 |
| waiting_approval | 本轮未决 approval | 本轮未决 approval | 未验证 |
| waiting_input | 本轮有 question 且无待审批项 | 同左 | 未验证 |
| running（恢复） | 最后一项已确认处理且本轮仍在执行 | 同左，响应发送失败时需核对真实状态 | 未验证 |
| done / failed | result 在 claude-adapter.ts 按 is_error 投影，须用真实结果核验取消场景 | turn/completed 对应已确认完成或失败 | 未验证 |
| stopped | 当前缺可靠信号，需验证所用 SDK 的中断结果 | turn.status 为 interrupted | 未验证 |

以上是代码事件覆盖，真机链路待验收。取消请求只记录本轮取消意图；确认中断后才发 stopped。若只确认结束且原因不明，双方应先冻结通用“已结束”的协议表示，避免误报成功。终态优先于清理未决请求引发的变化；Map 删除不能单独证明任务已恢复。

令牌输出和计时跳秒不产生推送。Host 掉线只说明状态可能过期，不应生成失败或完成事件。

### Server 与 iOS 协议

优先评估将推送模块加入 apps/server。检查 src/server.ts、gateway.ts、store.ts、config.ts 的路由、身份、持久化和配置接入点。以下为拟新增操作，先与 iOS Agent 冻结字段、状态枚举、时间单位和样例，再实现双方。保持现有加密会话和 relay 协议兼容。

| 操作 | 调用方 | 内容与校验 |
| --- | --- | --- |
| 注册／轮换活动 | iOS → Server | hostDeviceId、runRef、activityId、活动专用 push token。校验设备身份、Host 归属及本轮订阅授权。环境按签名构建和服务端部署配置匹配。替换旧 token 后补发最新状态 |
| 上报状态 | Host → Server | runRef、revision、state、occurredAt。身份取自已认证 Host，只接受其拥有的任务；原子保存较新版本。允许先收到状态再注册活动 |
| 结束订阅 | iOS／Server | 用户关闭活动、解绑设备或 APNs 报告 token 失效时停发。设备解绑同时撤销该设备全部绑定，避免重试队列继续发出 |

建议由 Host 在已有会话访问校验通过后，向 Server 登记限于 hostDeviceId、runRef 和具体 iOS deviceId 的订阅许可。Server 从设备认证上下文确定调用者，检查归属、撤销状态、runRef 所属 Host 和许可。客户端传入的 hostDeviceId 只用于定位。覆盖同账号另一设备无许可、跨 Host 替换 runRef、解绑后重试三种拒绝用例。

服务端将状态分发给匹配且有效的订阅。推送仅含通用枚举、必要时间和不透明标识。会话标题、命令、路径、问题和回答留在加密业务通道。禁止记录原始 token 和密钥。

### APNs 投递

- iOS 负责前台创建活动、观察 pushTokenUpdates、注册和轮换 token、点击后恢复会话。普通通知的 device token 与活动 token 分开存储。
- Server 使用服务端密钥调用 APNs，开发与生产隔离。使用 liveactivity 推送类型及 <主应用 Bundle ID>.push-type.liveactivity 主题。aps 包含 Unix 秒 timestamp、event 和与 Swift ContentState 完全一致的 content-state。按任务串行发送，合并过时事件，重试前再次比对 revision，覆盖同秒连续转换。
- 建议完成时先发送显示终态的 update，再由可恢复的延迟任务发送 end 并携带最终状态。与 iOS 约定展示窗口、stale-date 和过期文案。只在状态有变化时推送，App 回到前台以 Host 真实状态校正。
- 按 APNs 响应分别处理接受、永久失败和可重试失败。对限流／临时故障退避重试，失效 token 仅撤销对应绑定。记录脱敏关联标识、revision、APNs 响应及错误类别。

### 交付顺序与验收

1. 先提交共享协议样例及两个 harness 的事件映射，再实现 Host 与 Server。服务端用模拟发送器验证乱序、重复、token 注册滞后、轮换、解绑、跨账号订阅拒绝，以及两轮任务并行。遵循 Xagent 仓库的测试资源约定。
2. 在联调环境部署带推送模块的 Server，配置相应 APNs 凭据，更新测试电脑上的 Host 插件，与带 Widget Extension 的 iOS 构建联调。旧客户端和旧插件应能继续正常使用既有会话。
3. 分别用 Claude Code 和 Codex 在真机执行：手机发起任务 → 锁屏 → 电脑触发审批 → 电脑批准 → 继续执行 → 完成；另测待回答、失败、点岛定位及漏推后回前台恢复。分别记录 Host 事件、APNs 接受结果、真机显示结果。
4. 发布记录标明 Server 版本、插件版本、iOS 构建及实际通过的场景。推送模块应可独立停用，不影响对话和审批。生产发布按仓库现行流程单独执行。

Apple 协议参考：[Starting and updating Live Activities with ActivityKit push notifications](https://developer.apple.com/documentation/activitykit/starting-and-updating-live-activities-with-activitykit-push-notifications)。

协议冻结时同步 docs/protocol.md 和共享类型。若在 apps/server 实现，作为可选 APNs 投递模块，默认可无凭据运行既有服务；同步 docs/server.md、apps/server/README.md、apps/server/README.zh.md 的配置、能力及验证边界。正式部署另行安排。

</details>

## 活动协议草案

<details>
<summary>展开原始记录</summary>

日期：2026-11-25。配套设计见 `ios-live-activity.md`（同一目录）。本文是交付顺序第 1 条要求的共享协议样例与两个 harness 的事件映射，冻结后才实现 Host 与 Server。尚未实现，未运行测试，未部署。v3 对齐 iOS 仓库更新后的实施计划：ContentState 收回四字段（`runRef`/`state`/`revision`/`occurredAt`），runRef 与 host/sessionId 放进不可变的 ActivityAttributes，Widget 按 state 本地生成文案，revision 作乱序防护。v2 里基于旧版 iOS 计划的八字段（kind/chip/mood/eventId/version）作废。

### 1. 状态枚举（线上共 7 个）

`running` / `waiting_approval` / `waiting_input` / `done` / `failed` / `stopped` / `ended`

- `running`：本轮执行中（包括阻塞请求全部解除后的恢复，与初始开始是同一状态）。
- `waiting_approval`：本轮有未决权限请求。
- `waiting_input`：本轮有未决问题且**无**待审批项；两者并存时 `waiting_approval` 优先。
- `done` / `failed`：本轮结束且原因已确认。
- `stopped`：本轮结束且已确认被中断。
- `ended`：已确认本轮结束，但结束原因未知。稳定的中性终态，iOS 显示「已结束」。覆盖两类情况：SDK 中断结果尚未验证（Claude Code，见 §5），以及用户在电脑端直接中断而 Host 未记录到取消意图。Host 掉线或进程失联时，连「本轮已结束」都未确认，不进入任何终态，显示状态可能过期。

Codex 的 `turn-completed` 三态（completed / interrupted / failed，`codex-adapter.ts:114`）与 `done / stopped / failed` 一一对应，无占位需求。

### 2. runRef

Host 为本轮分配的不透明标识（UUID v4），建立与本机 Host 设备、会话、轮次的映射；会话的下一轮获得新 runRef。线上传输与存储中不携带任何路径、会话 ID、标题或主机名。Host 掉线、重连都不改变 runRef。

> **与 iOS ActivityAttributes/ContentState 的对账（已对齐）**：iOS 计划把 `runRef`、`host`、`sessionId` 放进**不可变**的 `ActivityAttributes`（活动创建时设定，更新推送不再发送），把 `state`、`revision`、`occurredAt` 放进**可变**的 `ContentState`（随 APNs 更新推送）。taskKey 用 runRef 本身，不用 `host|sessionId|sinceMs`（done/failed 时 sinceMs 曾为 null，见 iOS 计划）。Widget 按 `state` 本地生成岛上文案，不依赖服务端下发 chip/mood。本轮开始时间 sinceMs 用于累计计时，在 ActivityAttributes 或首次 ContentState 中设定，系统自动推进计时，后续更新不重复携带。

> **一期本地 runRef → 接 Host 后的切换约定**：iOS 一期纯本地驱动，runRef 由 Manager 生成本地 UUID；接入 Host 推送后必须改用 Host 分配的 runRef（3.0 返回），否则两端 runRef 对不上，订阅许可与状态归属都无法建立。因为 ActivityAttributes 不可变，切换方式：本地驱动的活动在收到第一条 Host 推送前，先 end 旧活动再用 Host runRef create 新活动；若本地活动已是当前轮（用户刚发起），则用 Host 返回的 runRef 作 3.0/3.1/3.3 的标识，本地 UUID 只在推送到达前的过渡期用于 Widget 计时。冻结时确认这一过渡逻辑由 iOS Manager 实现，不在推送载荷里混用两种 runRef。

### 3. 五个操作与传输

前三个走 Host/iOS 与 Server 既有的已认证通道（现有加密会话与 relay 协议不变，新增操作不改既有帧格式）。身份一律取自认证上下文，不接受调用方自报。

#### 3.0 申请跟踪当前轮次（iOS → Host，加密业务通道）

- iOS 在现有加密业务连接上，指定用户正在查看的会话与轮次。Host 从**当前连接的路由上下文**取 `peerDeviceId`（`connection-controller.ts` 在 Noise/成员校验与本机信任校验通过后写入；`service.ts` 创建 `RpcRouter` 时已能拿到），无需 iOS 自报设备身份，直连场景同样成立。
- **实际授权粒度（已核实）**：当前 managed 会话的访问判断在 `managed-agent-gateway.ts`——`isLiveOwner`（:23）只判 `principal.kind === 'owner'` 且连接 signal 未中止；`managedAgentOwnsRequest`（:35）对 `session/*`、`workspace/*` 判 `backend.ownsSession(id)`。**没有按设备的会话访问控制**：任何活的 owner peer 都能看到后端拥有的全部 managed 会话，`peerDeviceId` 不参与会话级限制。因此「这台手机是否有权看这个会话」在现有粒度下等价于「它是 owner peer 且该会话归本 Host 后端所有」，跨设备的会话级隔离目前不存在。
- 3.1 的订阅许可（按 `runRef + deviceId` 区分）因而成为**实际生效的设备级闸门**，不能依赖既有的会话访问检查做设备隔离。若需要真正的按设备会话授权，须另行新增，并在协议里记录。
- 请求期间如果已经换轮，返回「轮次已变更」，iOS 重新申请，避免订到下一轮。

**样例**（加密业务通道上的 RPC，走 3.0 新增入口，端点名冻结时定）：

请求：
```json
{ "sessionId": "<managed-session-id>", "turnRef": "<本轮在客户端已知的轮次标识，若已知>" }
```
成功响应：
```json
{ "runRef": "9f1c…", "state": "running", "revision": 1, "occurredAt": 1700000000123, "sinceMs": 1700000000000 }
```
轮次已变更（申请到响应之间换了轮）：
```json
{ "error": { "code": "TURN_CHANGED", "message": "本轮已结束，当前轮次 runRef 已变更。" } }
```

#### 3.1 登记订阅许可（Host → Server）

Host 完成 3.0 的会话访问校验后，用自己的认证身份给这台手机登记该 `runRef` 的许可：

```json
{
  "runRef": "9f1c…",
  "deviceId": "ios-device-uuid",
  "grantedAt": 1700000000000
}
```

- `deviceId` 是 Server 侧设备身份（来自该 iOS 设备的认证上下文），不是客户端自报。
- Server 按 `(runRef, deviceId)` 存储许可；同一 runRef 允许多台设备各自许可；重复登记幂等。
- **归属建立**：经认证的 Host 在**首次登记许可或首次上报状态（3.2）时都原子建立 `runRef → Host` 归属**，后续操作校验同一个 Host。登记成功后 Host 向 iOS 返回 `runRef` 与成功结果；iOS 拿到许可结果与 Activity token 后再执行 3.3。设备解绑时 Server 撤销该设备全部许可与活动绑定。

#### 3.2 上报状态（Host → Server）

```json
{
  "runRef": "9f1c…",
  "revision": 3,
  "state": "waiting_approval",
  "occurredAt": 1700000000123
}
```

- 身份取自已认证 Host；Server 在**首次上报状态时原子建立 `runRef → Host` 归属**（与 3.1 等价），只接受其拥有的 runRef。
- revision 每轮从 1 递增；Server 原子保存较新版本，拒绝回退（`revision ≤ 已保存` 直接丢弃并回 `ALREADY_NEWER`）。
- `occurredAt` 为本次状态变化时间（Unix 毫秒）。sinceMs 不进本操作——它在 3.0 响应中一次性交给 iOS，放进 ActivityAttributes，整轮不变。
- **允许先绑定活动、等待第一条状态**：iOS 可以只凭 3.1 许可完成 3.3 注册，Server 保存最新状态，首条状态到达后补发。
- 重复上报幂等（相同 revision 不重复推送）。

#### 3.3 注册／轮换活动（iOS → Server）

```json
{
  "hostDeviceId": "host-uuid",
  "runRef": "9f1c…",
  "activityId": "uuid",
  "pushToken": "ActivityKit 返回的原始字节转 hex",
  "environment": "development"
}
```

- `hostDeviceId` 只用于定位目标 Host；实际手机身份取自设备认证上下文。
- 校验顺序：① 设备身份有效；② `hostDeviceId` 属同账号且被该设备信任；③ runRef 归属该 Host（3.1/3.2 任一已建立）；④ 存在 3.1 许可且未撤销；⑤ `environment` 与服务端部署配置匹配。
- 任一失败返回明确原因码（`UNKNOWN_HOST` / `RUN_NOT_OWNED_BY_HOST` / `NO_PERMISSION` / `RESCINDED` / `ENVIRONMENT_MISMATCH`），不注册。
- 成功：保存活动绑定，补发当前最新状态（若尚无状态则不推送，等待 3.2）。
- **多设备 token 作用域**：活动绑定按 `hostDeviceId + runRef + iOS deviceId + activityId` 四元组区分，两台手机订阅同一轮互不覆盖。token 轮换只替换本活动；旧 token 的失效响应晚到时，只处理与该旧 token 匹配的绑定。
- 必须覆盖的拒绝用例：同账号另一设备无许可、跨 Host 替换 runRef、解绑后重试、两台手机同轮注册互不覆盖。

#### 3.4 结束订阅（iOS → Server）

```json
{
  "hostDeviceId": "host-uuid",
  "runRef": "9f1c…",
  "activityId": "uuid",
  "reason": "dismissed"
}
```

- `reason`：`dismissed`（用户关闭活动）/ `unbound`（设备解绑）/ `token-invalid`（APNs 报告失效）。
- `unbound` 同时撤销该设备全部绑定与许可，停止重试队列发出；`token-invalid` 只撤销对应绑定。

### 4. APNs 投递（完整报文样例）

HTTP 请求头（不是 JSON 字段）：

```
apns-push-type: liveactivity
apns-topic: com.xagent.app.push-type.liveactivity
apns-priority: 10
apns-expiration: 0            # update 用 0；end 可用更晚时间戳，见下
apns-collapse-id: 9f1c…       # 可选，同 runRef 折叠
```

`update` 请求体（JSON，`aps` 内放时间戳、事件、content-state）：

```json
{
  "aps": {
    "timestamp": 1700000000,
    "event": "update",
    "content-state": {
      "runRef": "9f1c…",
      "state": "running",
      "revision": 1,
      "occurredAt": 1700000000123
    }
  }
}
```

`end` 请求体：

```json
{
  "aps": {
    "timestamp": 1700000060,
    "event": "end",
    "content-state": {
      "runRef": "9f1c…",
      "state": "done",
      "revision": 4,
      "occurredAt": 1700000060000
    },
    "stale-date": 1700000060
  }
}
```

需要标记过期时（如展示窗口超过约定阈值），在 `aps` 内追加 `stale-date`（Unix 秒）。

**ContentState 字段（两端统一，四字段，同时用于服务端编码测试与 Swift 解码测试）**：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `runRef` | string | 本轮不透明标识，与不可变 ActivityAttributes 中的 runRef 相同 |
| `state` | string | 7 态枚举之一；iOS 对未知 state 按 running 样式兜底 |
| `revision` | number | 单调递增，iOS 丢弃更小 revision 的更新（乱序防护） |
| `occurredAt` | number | 本次状态变化时间，Unix 毫秒 |

> `runRef` 在两处同时出现：不可变的 ActivityAttributes（活动创建时设定，作 taskKey 与拼 widgetURL，更新推送不再发送）和可变的 ContentState（随 update/end 推送）。ContentState 里的 runRef 供 App 核对这条推送是否属于当前活动，两者不一致时丢弃该推送。Server 编码与 iOS 解码的 JSON 样例统一以本四字段为准。

- 会话标题、命令、路径、问题和回答不进推送，只走加密业务通道。
- 按 runRef 串行发送；合并过时事件；重试前再次比对 revision，覆盖同秒连续转换。
- 完成时先发 `event: "update"` 显示终态，再由可恢复的延迟任务发 `event: "end"` 携带最终状态。
- 只在状态有变化时推送；App 回前台以 Host 真实状态校正。
- 原始 push token 与 APNs 密钥不落日志；记录脱敏关联标识、revision、APNs 响应与错误类别。

### 5. Host 事件 → 状态映射（两个 harness 的事件名取自 `packages/plugin/src/managed-agents/types.ts`）

| 适配器事件 | 映射 | 规则 |
| --- | --- | --- |
| `turn-started` | `running` | 新轮次 revision=1，记录 sinceMs |
| `approval`（新增未决项） | `waiting_approval` | 无条件 |
| `question`（新增未决项） | `waiting_input` | 仅当无待审批项；已有 `waiting_approval` 时不降级 |
| `question-closed` / 审批回应成功，且本轮未决集为空、轮次仍在执行 | `running` | 见下方重算规则 |
| `turn-completed` `completed` | `done` | |
| `turn-completed` `failed` | `failed` | |
| `turn-completed` `cancelled` | `stopped` | 仅 Codex 会发出（`turn.status === 'interrupted'`） |
| `turn-completed` `completed` 且结束原因未确认（含本轮有记录的取消意图，或用户在电脑端直接中断而 Host 无取消意图记录） | `ended` | Claude 适配器当前只发 `completed`/`failed` 两态（`claude-adapter.ts:85`），中断轮的结束原因须以 SDK 结果验证判定；验证有可靠中断信号后，仅把有证据的事件改映射为 `stopped`。Codex 不出现此组合 |
| `unavailable` | 不产生推送 | 进程退出只表示状态可能过期，不产生终态 |

**重算规则（防误报 + 覆盖状态切换）**：每次新增或确认处理一个阻塞请求（审批 / 问题）后，重新计算整轮状态，而不是只改单条事件——本轮还有未决审批就显示 `waiting_approval`，只有未决问题就显示 `waiting_input`，两者都空且本轮仍在执行才恢复 `running`。触发恢复的判定：最后一个阻塞请求已确认处理（审批回应已发送 / 问题已提交），**且**轮次仍在执行（未到 `turn-completed`），Claude 侧还需 SDK 流未终止。响应发送失败时核对真实状态，不上报 `running`。pending Map 的删除本身不触发任何推送——Codex 适配器先删 Map 项再发送响应（`codex-adapter.ts:177-181`），Map 清空可能领先于真实恢复。

**令牌输出与计时跳秒不产生推送**。Host 掉线不生成失败或完成事件。

### 6. Server 侧验收场景（模拟发送器）

乱序与重复上报、token 注册滞后于首个状态、token 轮换后补发、设备解绑后停发与撤销、同账号另一设备无许可拒绝、跨 Host 替换 runRef 拒绝、两轮任务并行互不串流、`ended`/`stopped` 与 `done` 的区分、两台手机同轮注册互不覆盖。

**专项用例：同一轮、两台手机、许可先于状态到达**
1. Host 先为手机 A 登记 3.1 许可（runRef → Host 归属由此建立），此时尚无 3.2 状态。
2. 手机 A 凭许可完成 3.3 注册 → Server 接受，补发最新状态（空，不推送）。
3. Host 首次 3.2 上报状态 → Server 校验归属（已由 3.1 建立，非首次状态建立），保存 revision=1，推送给手机 A。
4. 手机 B 用另一 deviceId 登记 3.1 许可 → Server 接受（同一 runRef 多台设备），归属不变。
5. 手机 B 完成 3.3 注册 → Server 接受，补发当前最新状态（revision=1）。
6. Host 上报 revision=2 → 两台手机各收到一条，各自 token 不被对方覆盖。
7. 手机 A 解绑 → 只撤销 A 的绑定与许可，手机 B 继续收到后续状态。
8. 反向顺序：先 3.2 上报建立归属，再 3.1 登记许可，再 3.3 注册——同样通过，不重复建立归属。

</details>

## 原生跟踪与推送设计

<details>
<summary>展开原始记录</summary>

日期：2026-12-03
目标仓库：`Xagent`（`packages/protocol`、`packages/plugin`、`apps/server`）
状态：**Host 统一 `liveActivity/track`（含原生 DSH 采集 + 白名单放行）与 Server 独立 `/api/v1/android/fcm/*` 模块代码已落地**；待完成预算内单测门禁与测试环境双端真机联调（移动端配套接线见下方关联文档）。
关联移动端设计：
- Android：`../Xagent-Android/docs/design/android-conversation-live-updates.md`、`../Xagent-Android/docs/design/2026-12-03-subsecond-resume-reconnect.md`
- iOS：`../Xagent-iOS/docs/fork/2026-12-01-ios-remote-session-recovery.md`、`../Xagent-iOS/docs/fork/2026-12-03-ios-subsecond-resume-reconnect.md`、本仓 `docs/design/ios-live-activity-protocol.md`

---

### 1. 背景与设计切分原则

移动端（iOS / Android）的本地秒开缓存、2s 唤醒探活、单机直查与已配对主机串行快切已在各自客户端侧闭环。`Xagent` 仓库（电脑端 Host 插件 + `agent.xcodex.vip` Server）承接剩余的**全会话状态采集**与**离线远程推送**底座，需同时支撑 iOS 与 Android 两端。

为保持最小改动面、零耦合与向后兼容，采用 **「上游采集共用一份，下游推送接口平级分开」** 的架构切分：

1. **Host 插件状态采集只写一份（iOS + Android 共用）**：电脑上的原生 DSH、Claude Code、Codex 处于什么状态与手机系统无关。Host 插件统一提供 `liveActivity/track`（保留 `managedAgent/trackLiveActivity` 兼容旧端），将原生 DSH 纳入与托管会话一致的 `runRef + revision` 7 态采集与 Server 许可/状态上报。
2. **Server 推送接口按平台彻底分开（互不破坏）**：
   - **iOS 侧保持现有 `/api/v1/ios/liveActivity/*` 与 `apns.ts` 不变**（匹配 Apple ActivityKit 每张卡片独立临时 token + `activityId` + 延迟 `end` 机制）；
   - **Android 侧平行新增 `/api/v1/android/fcm/*` 与 `fcm.ts`**（匹配 Google FCM 整机单长效设备 token + Data-only 消息唤醒原生通知机制，无需 `activityId` 与延迟 `end`）。
3. **严守端到端加密（Noise IK）隐私边界**：`sessionId`、会话标题、命令、文件路径、审批参数和提问正文只留在加密业务通道与手机本地 `runRef ↔ { hostId, sessionId, title }` 映射中，**严禁进入 Host → Server 上报体、数据库、日志或 APNs/FCM 载荷**。

---

### 2. 源码核查发现的 3 个现存问题（需在本轮一并修复）

经逐行核对本仓现有代码，在扩展新能力前需同步修补以下三处现存缺陷：

1. **`HARNESS_REMOTE_ALLOWLIST` 漏放行跟踪 RPC（P0 阻断）**
   - **位置**：`packages/plugin/src/harness-remote-bridge.ts:166-168`、`assertAllowed()`（`:701-704`）。
   - **现象**：白名单目前仅有 `'managedAgent/agents'` 与 `'managedAgent/create'`，未包含 `'managedAgent/trackLiveActivity'`。移动端经加密隧道 `harness.remote.call` 调用跟踪接口时会被直接拦截为 `METHOD_NOT_ALLOWED`，无法到达 `ManagedAgentBackend.trackLiveActivity`。
   - **修复**：在 `HARNESS_REMOTE_ALLOWLIST` 中同时加入 `'managedAgent/trackLiveActivity'` 与新入口 `'liveActivity/track'`。

2. **设备解绑未级联清理推送绑定与订阅许可（P1 越权残留）**
   - **位置**：`apps/server/src/server.ts:441-443`（`DELETE /api/v1/devices/self`）→ `apps/server/src/store.ts:213`（`revoke(id)`）。
   - **现象**：`store.revoke(id)` 仅标记设备 `revoked = true` 并删除登录 `tokens`，未调用 `clearLiveActivityForDevice(id)`，也未清理 `liveActivityBindings` 中的该设备记录，解绑后仍会继续收到该轮状态推送。
   - **修复**：在 `store.revoke(id)` 中级联清理该设备的 `liveActivityPermissions`、`liveActivityBindings` 及新增的 Android FCM 设备绑定。

3. **跃迁提醒去重账本与 iOS 零改动裁定（已确认）**
   - **裁定**：本轮 **`apps/server/src/apns.ts` 与 `/api/v1/ios/liveActivity/*` 保持零改动**（iOS 的 `aps.alert` 需后续与 iOS 客户端本地化 `loc-key` 配套后再开启）；将「首次进入 `waiting_approval / waiting_input / done / failed` 触发单次提醒、同状态新 `revision` 静默刷卡」抽为独立纯函数先在新增的 **Android FCM 模块**落地生效。

---

### 3. 具体改动清单与实现设计

#### 3.1 `packages/protocol`：协议 Schema 向后兼容扩展

**修改文件**：`packages/protocol/src/index.ts`（及对应导出测试）

1. **`liveActivityStateReportSchema`（Host → Server 状态上报体）**：
   在保留既有 4 个必填字段的基础上，增加两个可选字段（旧版插件不传仍合法）：
   ```ts
   export const liveActivitySourceSchema = z.enum(['dsh', 'claude', 'codex'])

   export const liveActivityStateReportSchema = z.object({
     runRef: z.string().min(1).max(64),
     revision: z.number().int().positive(),
     state: liveActivityStateSchema, // 'running' | 'waiting_approval' | 'waiting_input' | 'done' | 'failed' | 'stopped' | 'ended'
     occurredAt: z.number().int().nonnegative(),
     sinceMs: z.number().int().nonnegative().optional(),
     source: liveActivitySourceSchema.optional(),
   }).strict()
   ```
   - `sinceMs`：本轮开始时间（Unix 毫秒），供 Android 在进程被杀期间收到离线 FCM 时仍能准确显示正计时器。
   - `source`：任务来源枚举（`'dsh' | 'claude' | 'codex'`），供移动端锁屏/展开卡展示来源标识。

2. **新增错误码常量（若 `errorCodes` 集中维护）**：
   - 保持 `TURN_CHANGED`、`RUN_NOT_OWNED_BY_HOST`；新增通用无活跃轮次错误码 `TURN_NOT_ACTIVE`（旧入口继续保留或兼容 `MANAGED_TURN_NOT_ACTIVE`）。

---

#### 3.2 `packages/plugin`：Host 全会话统一跟踪与原生 DSH 采集

**涉及文件**：
- 新增：`packages/plugin/src/native-live-activity.ts`
- 修改：`packages/plugin/src/managed-agent-backend.ts`
- 修改：`packages/plugin/src/managed-agent-gateway.ts`
- 修改：`packages/plugin/src/harness-remote-bridge.ts`
- 修改：`packages/plugin/src/index.ts`

##### （1）新增原生 DSH 轮次状态采集器 `native-live-activity.ts`
- **独立事件源**：在插件启动时通过本机 `rawGateway.open('$events', { args: {} }, signal)` 订阅 DSH Gateway 全局事件流（**严禁依赖某台手机的 `session/follow` 连接**，确保手机锁屏断连后电脑端仍持续采集并上报）。断流时带有限退避重连，插件关闭时 abort。
- **单会话状态机与重算规则（与 `ManagedAgentBackend` 完全对齐）**：
  - 按 `sessionId` 维护活跃轮次捕获 `{ runRef, sinceMs, revision, state, occurredAt, pendingApprovals: Set<string>, pendingQuestions: Set<string> }`：
  - **轮次开始**（`turn/start`）：生成新 UUID `runRef`，`sinceMs = eventTime || Date.now()`，`revision = 1`，`state = 'running'`，触发 `reporter({ runRef, revision, state, occurredAt, sinceMs, source: 'dsh' })`。
  - **阻塞请求增删重算**（每次变更重算整轮状态，状态未变不上报）：
    - 收到本会话未决审批（`approval/request`）→ 加入 `pendingApprovals`；收到审批响应/撤回（`approval/resolved` / `request/cancelled`）→ 移除；
    - 收到本会话未决提问（`userQuestions` / `question` 挂起）→ 加入 `pendingQuestions`；问题回答或取消 → 移除；
    - 优先级：`pendingApprovals.size > 0` ⇒ `'waiting_approval'`；否则 `pendingQuestions.size > 0` ⇒ `'waiting_input'`；否则（轮次未结束）⇒ `'running'`。
  - **轮次结束**（`turn/end`）：
    - `completed` / `max-tokens` ⇒ `'done'`
    - `aborted` / `interrupted` ⇒ `'stopped'`
    - `error` / `blocked` ⇒ `'failed'`
    - 其他已确认结束但原因未知 ⇒ `'ended'`
    - 递增 `revision` 上报终态（带 `sinceMs`、`source: 'dsh'`），并清理该 `sessionId` 的活跃捕获（令牌流 `assistant/stream` 与计时跳秒绝不触发上报；Host 自身断网缓存最新待发状态，恢复连接后幂等重报）。

##### （2）托管会话补齐 `source` 与 `sinceMs` 上报（`managed-agent-backend.ts`）
- `liveCapture()`（`:85-96`）上报时带上 `sinceMs: capture.sinceMs` 和 `source: normalizeSource(session.agentId)`（Claude Code 归一为 `'claude'`，Codex 归一为 `'codex'`）。
- `trackLiveActivity()`（`:110-124`）返回值新增 `source` 字段：
  ```ts
  return {
    runRef: current.runRef,
    state: current.state,
    revision: current.revision,
    occurredAt: current.occurredAt,
    sinceMs: capture.sinceMs,
    source: normalizeSource(session.agentId),
  }
  ```
  - 归一化规则（已核对 `managed-agents/index.ts`）：`'claude'` / `'claude-code'` → `'claude'`，`'codex'` → `'codex'`；遇到其他扩展 ACP agent（如 `'pi'` / `'opencode'`）时返回 `undefined`（省略可选的 `source` 字段），绝不抛校验异常。

##### （3）统一路由入口 `liveActivity/track`（`managed-agent-gateway.ts` + `harness-remote-bridge.ts`）
- 在 `HARNESS_REMOTE_ALLOWLIST`（`harness-remote-bridge.ts:166`）加入：
  - `'liveActivity/track'`
  - `'managedAgent/trackLiveActivity'`
- 在 `installManagedAgentGateway`（或独立安装的 LiveActivity 路由层，兼顾 `managedAgents.enabled === false` 的纯原生 DSH 场景！）处理 `liveActivity/track`：
  1. 校验 `isLiveOwner(peer)`，并从连接级 `peer.peerDeviceId` 提取已认证手机 `deviceId`（缺失则报 `DEVICE_IDENTITY_REQUIRED`，绝不读取请求体自报身份）；
  2. 解析请求 `{ request: { sessionId } }`；
  3. 若 `managedBackend` 启用且拥有该 `sessionId`（先查内存，未命中调一次 `backend.catalog(signal)` 覆盖 Host 重启后直连恢复），委托给 `managedBackend`；
  4. 否则委托给 `NativeLiveActivityTracker.track(sessionId, deviceId, signal)`：先校验原生会话存在，读取当前活跃 `capture`（不存在则抛 `code: 'TURN_NOT_ACTIVE'`），调用 `runtime.registerLiveActivityPermission(capture.runRef, deviceId)` 向 Server 登记 `(runRef, deviceId)` 许可，返回前再次核对 `current?.runRef === capture.runRef`（若期间换轮则抛 `code: 'TURN_CHANGED'`）。

---

#### 3.3 `apps/server`：新增平级独立的 Android FCM 模块（不动 iOS 现有接口）

**涉及文件**：
- 新增：`apps/server/src/fcm.ts`
- 修改：`apps/server/src/config.ts`、`apps/server/src/main.ts`（环境变量解析，可选启用）
- 修改：`apps/server/src/store.ts`
- 修改：`apps/server/src/server.ts`

##### （1）Server 配置项（`Config.liveActivityFcm`，可选无凭据启动）
与 `liveActivityApns` 对称，未配置时 Server 正常启动并存储状态/绑定，投递层静默跳过：
```ts
liveActivityFcm?: {
  projectId: string
  clientEmail: string
  /** Service Account PKCS#8 private key PEM */
  privateKeyPem: string
  /** 可选覆盖，便于本地单测模拟 OAuth2 与 FCM HTTP v1 端点 */
  tokenUrl?: string
  endpointOrigin?: string
  requestTimeoutMs?: number
}
```
- `apps/server/src/fcm.ts` 使用 Node 内置 `node:crypto`（`createSign('RSA-SHA256')`）签发 Google Service Account JWT 向 `https://oauth2.googleapis.com/token` 换取短期 Bearer token（内存缓存，提前 5 分钟续期），再通过 `fetch` 调用 `POST ${endpointOrigin}/v1/projects/${projectId}/messages:send`，**不引入庞大的 `firebase-admin` 依赖**。
- 日志严禁输出 `fcmToken`、`privateKeyPem` 和 OAuth `access_token`。

##### （2）新增 Android 独立 HTTP 路由（`apps/server/src/server.ts`）
与 `/api/v1/ios/liveActivity/*` 平级并列，全部要求 `deviceAuth(req)` 且 `role === 'client'`，`deviceId` 一律取自鉴权上下文：

1. **注册/更新设备 FCM Token 与通知偏好：`POST /api/v1/android/fcm/register`**
   - 请求体（Zod `.strict()`）：
     ```json
     {
       "fcmToken": "<1..4096 chars>",
       "prefs": {
         "enabled": true,
         "live": true,
         "approval": true,
         "question": true,
         "done": true,
         "failed": true
       }
     }
     ```
     （`prefs` 可选，缺省默认全 `true`。）
   - 行为：按 `androidDeviceId` 幂等覆盖保存该设备的 `fcmToken` 与 `prefs`（若同一 `fcmToken` 曾挂在同一账号旧 `deviceId` 下，清理旧记录防止一机双推）。返回 `200 { registered: true }`。
   - **关键优势**：Android 整机只有一个长效 `fcmToken`，App 登录或 token 轮换时调一次即可；每轮任务开始时，Host 调 `/api/v1/host/liveActivity/permission` 登记 `(runRef, deviceId)` 后自动命中该设备的 `fcmToken`，**手机每轮无需再发额外注册请求**。

2. **注销设备 Token 或退订指定轮次：`POST /api/v1/android/fcm/unregister`**
   - 请求体（Zod `.strict()`）：
     ```json
     {
       "fcmToken": "<可选：匹配时才删设备 token，防旧请求误删新轮换 token>",
       "runRef": "<可选：仅撤销本设备对该 runRef 的订阅许可，用于手机换卡或划掉通知>"
     }
     ```
   - 行为：
     - 传了 `runRef`：仅从 `liveActivityPermissions[runRef].devices` 移除当前 `deviceId`，不影响整机 `fcmToken` 和后续新轮次；
     - 未传 `runRef`：移除当前 `deviceId` 的 `androidFcmBindings`（若传了 `fcmToken` 则仅当 token 一致时移除）。
   - 返回 `200 { unregistered: true }`。

3. **设备解绑级联清理（修补 `store.revoke`）**：
   - `DELETE /api/v1/devices/self` → `store.revoke(deviceId)` 同步清理：
     - `liveActivityPermissions` 中所有包含 `deviceId` 的条目；
     - `liveActivityBindings`（iOS）中 `iosDeviceId === deviceId` 的所有条目；
     - `androidFcmBindings`（Android）中 `deviceId` 对应的条目及在途重试状态。

##### （3）状态分发、逐设备提醒去重与重试（`apps/server/src/store.ts`）

1. **存储结构扩展（兼容既有 `dataFile` JSON 迁移，缺省为空对象 `{}`）**：
   - `liveActivity[runRef]`：扩充保存可选的 `sinceMs` 与 `source`；
   - `androidFcmDevices[deviceId]`：`{ ownerId, deviceId, fcmToken, prefs, updatedAt }`；
   - `androidRunDeliveries["${runRef}|${deviceId}"]`：`{ hostDeviceId, runRef, deviceId, deliveredRevision, pendingRevision?, pushInFlight?, retryCount?, nextRetryAt?, permanentFailedRevision?, lastAlertedState? }`（已完成终态投递或超过 24 小时的陈旧记录在 `tick` / 保存时定期淘汰，避免文件无限增长）。

2. **单次跃迁提醒判定规则（`shouldAlert`，iOS 与 Android 一致）**：
   - 需提醒的目标状态集合：`ALERT_STATES = {'waiting_approval', 'waiting_input', 'done', 'failed'}`。
   - 对每台目标设备独立计算：
     - 当前 `state ∈ ALERT_STATES`；
     - 该设备对本轮记录的上一次状态 `lastSeenState !== state`（即**首次跃迁进入该状态**；同一状态下的新 `revision` 不重复响铃；若从 `waiting_approval` 恢复 `running` 后再次进入 `waiting_approval`，因状态发生了变化，允许再次提醒）；
     - 设备 `prefs.enabled === true` 且对应状态开关（`approval / question / done / failed`）为 `true`；
     - 满足以上全部条件则 `alert = true`，否则 `alert = false`。

3. **FCM HTTP v1 Data-only 报文格式（`apps/server/src/fcm.ts`）**：
   必须使用 **纯 `data` 消息**（禁止带顶层 `notification` 字段，否则 Android App 后台被杀时系统会弹默认简陋通知而不进 `FcmPushService.kt` 渲染灵动岛/锁屏卡）：
   ```json
   {
     "message": {
       "token": "<fcmToken>",
       "android": {
         "priority": "high",
         "ttl": "3600s",
         "collapse_key": "live_<runRef>"
       },
       "data": {
         "v": "1",
         "hostDeviceId": "<hostDeviceId>",
         "runRef": "<runRef>",
         "state": "waiting_approval",
         "revision": "3",
         "occurredAt": "1764748000000",
         "sinceMs": "1764747950000",
         "source": "dsh",
         "expiresAt": "1764751600000",
         "alert": "1"
       }
     }
   }
   ```
   - `priority`：`alert === "1"` 时为 `"high"`（穿透 Android Doze 立即唤醒提醒），`alert === "0"` 时可用 `"high"`（保障灵动岛实时跳变）或按需降为 `"normal"`；
   - `expiresAt`：终态（`done / failed / stopped / ended`）按首次进入终态时间 `+ 3_600_000`（1 小时窗口，与客户端 `ENDING_TIMEOUT_MS` 对齐），非终态按 `occurredAt + 600_000`。
   - **错误分类与重试**：
     - HTTP `200`：更新 `deliveredRevision = state.revision` 及 `lastSeenState`；
     - FCM `UNREGISTERED`（404）或 token 格式失效（400 `INVALID_ARGUMENT` 且原因为 bad registration token）：仅删除该设备的 `androidFcmDevices[deviceId]`（若 token 未轮换），停止重试；
     - HTTP `429` / `5xx` / 网络超时：保留 `pendingRevision`，复用 `server.ts` 现有的 1s `tickLiveActivityDelivery()` 指数退避重发**当前最新状态**（与 iOS `redeliverPendingLiveActivity` 一致，合并中间过时版本）；
     - 其他 4xx（如服务端凭据错误 `SENDER_ID_MISMATCH` / `THIRD_PARTY_AUTH_ERROR`）：记录 `permanentFailedRevision` 与脱敏日志，禁止同一 revision 死循环重试。

---

### 4. 实施顺序与测试门禁（遵循本仓 `AGENTS.md`）

> **测试预算硬约束**：所有本地类型检查、单测与构建必须通过 `scripts/check-with-budget.py` 串行运行，资源不超过空闲 CPU/内存的三分之一（生产机上限单核 / 2 GiB），测试结束释放全部子进程，日常开发在 `dev` 或特性分支进行，未经授权不触碰生产服务。

#### 分步落地顺序

1. **Step 1 — 协议与白名单先行（`packages/protocol` + `packages/plugin`）**
   - 扩充 `liveActivityStateReportSchema`（可选 `sinceMs`、`source`）；
   - 修补 `HARNESS_REMOTE_ALLOWLIST` 放行 `'managedAgent/trackLiveActivity'` 与 `'liveActivity/track'`；
   - 给 `ManagedAgentBackend.trackLiveActivity` 补 `source` 返回与 `sinceMs/source` 上报。

2. **Step 2 — 原生 DSH 状态采集器与统一 `liveActivity/track`（`packages/plugin`）**
   - 实现 `native-live-activity.ts`（订阅本机 `$events` 流，7 态归约 + 重算规则）并接入 `liveActivity/track` 路由（含 `managedAgents.enabled === false` 时的纯原生 DSH 场景）。
   - **必补单测**：
     - 原生 DSH：`turn/start → approval/request → 批准恢复 running → question → 回答恢复 running → turn/end (completed / aborted / error)` 全链路 `revision` 单调递增；
     - 手机经过真实 `HarnessRemoteBridge` 调用 `liveActivity/track` 与 `managedAgent/trackLiveActivity` 不再被 `METHOD_NOT_ALLOWED` 拒绝；
     - 无活跃轮次返回 `TURN_NOT_ACTIVE`，登记许可期间换轮返回 `TURN_CHANGED`，无 `peerDeviceId` 拒绝授权。

3. **Step 3 — Server Android FCM 独立通道与解绑修复（`apps/server`）**
   - 修复 `store.revoke(deviceId)` 级联清理；
   - 实现 `apps/server/src/fcm.ts`（RS256 OAuth2 token 换取与缓存 + HTTP v1 Data 发送器，支持注入模拟端点测试）；
   - 在 `store.ts` 与 `server.ts` 接入 `/api/v1/android/fcm/register`、`/api/v1/android/fcm/unregister`、逐设备单次提醒判定、乱序合并重试与 `UNREGISTERED` 失效清理。
   - **必补单测（模拟 APNs + 模拟 FCM 双通道同时挂载）**：
     - 同一账号下 1 台 iPhone + 1 台 Android 同时订阅同一 `runRef`：Host 上报一次状态，iPhone 收到 APNs `liveactivity`、Android 收到 FCM `data`，互不干扰；
     - 同一 `waiting_approval` 连续上报两次不同 `revision`，`alert` 仅首次为 `"1"`、第二次为 `"0"`；恢复 `running` 后再次进入 `waiting_approval`，`alert` 重新为 `"1"`；
     - 同账号未调用 `track` 授权的第二台 Android 手机收不到该轮推送；跨 Host 伪造 `runRef` 返回 `409 RUN_NOT_OWNED_BY_HOST`；
     - FCM 返回 `429/503` 后退避重发最新 `revision`（跳过中间已过时状态）；返回 `404 UNREGISTERED` 仅摘除失效 token；`DELETE /api/v1/devices/self` 彻底停止该设备后续推送；
     - `dataFile` 旧存档无新增字段时平滑加载，不丢既有用户与设备数据。

4. **Step 4 — 四端联调验收**
   - 部署带 APNs + FCM 配置的测试环境，升级测试机 Host 插件；
   - 分别用 **原生 DSH、Claude Code、Codex** 在 iPhone 与 Android 真机验证：发起任务 → 锁屏 / 杀后台 → 电脑触发审批 → 手机灵动岛/任务卡实时变「待审批」且仅响一次 → 电脑批准恢复「运行中」→ 完成后保留 1 小时结果卡并可点击回原会话。

</details>

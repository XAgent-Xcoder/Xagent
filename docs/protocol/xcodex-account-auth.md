# 账号登录与设备授权

以[插件请求](../../packages/plugin/src/server-api.ts)、[服务端路由](../../apps/server/src/server.ts)和[设备登录校验](../../apps/server/src/device-login.ts)为实现依据。下表路径相对当前服务的 `/api/v1`。自部署默认使用本地单账号，Xcodex 模式单独配置。

| 场景 | 请求 | 下一步 |
| --- | --- | --- |
| 插件邮箱密码登录 | POST `/auth/account/password` | 取得账号会话，再向 `/devices/register` 注册设备 |
| 设备发起浏览器授权 | POST `/auth/device/start` | 网页完成绑定，原设备轮询并兑换设备凭据 |
| 同机补齐另一角色 | POST `/devices/register-owned-role` | 用已有设备凭据注册同账号另一角色，设备 ID 和角色均须不同 |
| 兼容旧客户端 | POST `/auth/login` | 使用当前认证模式支持的登录逻辑 |

[设备授权](#浏览器授权) · [兑换失败](#兑换失败排查) · [账号错误](#http-错误处理) · [服务端配置](#配置与旧账号迁移)

## 密码登录与设备注册

默认 Server URL 为 `https://agent.xcodex.vip`，保留自建服务器配置。入口显示“使用 xcodex 账号登录”，邮箱密码表单只提交给 Remote。

1. `POST /api/v1/auth/account/password`，JSON 为 `{ "email": "用户邮箱", "password": "用户密码" }`。
2. 成功响应保留原有 `token`、`expiresAt`（Unix 毫秒）、`account`、`profile`、`isAdmin`，新增不透明 `userId`。不要解析或自己生成 userId。此 token 是 Remote 账号会话，不是设备或 xcodex token。
3. 使用 `Authorization: Bearer <账号 token>` 调用现有 `POST /api/v1/devices/register`；请求仍为 `{v:1,device:原有设备描述}`。手机 role 为 `client`，电脑为 `host`。**不要提交 ownerId/userId 作为归属依据**，服务器从会话决定。
4. 注册响应、设备 access/refresh token、Noise 身份、刷新请求和 `/ws/v1/connect` 保持现有协议。凭证安全保存；不保存密码。
5. 手机以设备 access token 调用 `GET /api/v1/devices`，只返回本账号的 host；沿用 online 状态和现有 connect.request / Noise 握手。空列表表示本账号还没有电脑，不是登录失败。浏览器账号设备页使用 `/api/v1/account/devices`。
6. `POST /api/v1/auth/refresh` 继续使用 `{deviceId,refreshToken}`。`GET /api/v1/auth/me` 查询账号会话，`GET /api/v1/me` 查询设备，不能混用两种 token。
7. 退出手机账号需先以设备 token `DELETE /api/v1/devices/self`，再清除本地凭证和账号会话；`POST /api/v1/auth/logout` 只注销当前账号登录会话，**不会让已注册电脑下线**。不承诺“退出全部设备”。撤销后沿用原有重建本地设备身份流程。

遇到 DEVICE_REVOKED，插件仅在显式登录且提供身份恢复回调时轮换身份并重试注册。已经撤销的设备凭据不能复用。身份轮换和会话保留见[验收台账](../tasks.md#bug-001--身份轮换)。

## 浏览器授权

直接登录网站只创建浏览器会话。由设备发起授权时，网页完成账号绑定后，仍需原设备兑换并保存凭据。不要把浏览器 Cookie 或上游令牌交给设备。

默认基址 `https://agent.xcodex.vip/api/v1`，自部署时替换服务地址。以下新增接口都返回 JSON，错误沿用 `{error:{code,message,retryable}}`。POST 使用 application/json。

### POST /auth/device/start

客户端复用现有设备 ID/公钥，生成新的 32 字节随机 verifier（base64url）和 state；challenge 为 SHA-256(verifier) 的 base64url，无 padding。

请求体为 `{device:AccountDeviceDescriptor,codeChallenge:string,state:string,redirectUri?:string,storefrontGroup?:string}`。device.role 为 host 或 client。不得提交 ownerId。私钥和 verifier 不上传。

iOS 可附带 `storefrontGroup`，只接受 `mainland`、`international` 或 `unknown`。服务端校验后丢弃该提示，不保存、不用于授权。其他未声明的字段仍会被拒绝。

响应：`{requestId,loginUrl,pickupToken,expiresAt,interval:2}`。时间为 Unix 毫秒；有效期10分钟。pickupToken 留在插件 Node/App 内存，不放 URL、不发送给浏览器、不记录日志。loginUrl 的 URL fragment（`#device_login=…`）含独立随机浏览器凭据，不进入 HTTP 请求路径和访问日志，与 pickupToken 不同。每次创建取代客户端自己上一轮等待，不复用过期链接。

移动端 redirectUri 必须在 `DSH_DEVICE_LOGIN_REDIRECT_URIS` 配置的精确白名单中，无通配符。值为逗号分隔 URI。允许 HTTPS App/Universal Link 或明确配置的应用 scheme，禁止 HTTP、脚本/data URL、fragment、userinfo。默认白名单为空。电脑不传 redirectUri，使用轮询，不启动公网监听或临时 HTTP 回调端口。

### POST /auth/device/complete（仅网页登录使用）

请求 `{browserToken}`，必须有同源 Origin 和当前 Remote 登录会话。服务端验证账号状态，绑定 ownerId，生成一次性 code，不立即注册设备。重复完成同一账号返回相同结果；其他账号不能重新绑定。返回 `{status:'complete',redirectUrl?:string}`。

网页仅在用户确认当前账号后调用此接口。Google、Apple 回跳和退出换账号都保留当前 `device_login`。有移动端回调时，redirectUrl 为白名单地址附加 `code`、`state`、`requestId`。无回调时网页提示用户返回插件或 App。

### POST /auth/device/poll

请求 `{requestId,pickupToken}`。响应 `{status:'pending'|'expired'|'cancelled'}` 或 `{status:'ready',code,state}`。至少间隔2秒；429/503退避，网络失败保留当前请求，不无限自动创建新请求。

### POST /auth/device/exchange

请求 `{requestId,pickupToken,code,codeVerifier}`。验证领取凭据、PKCE、code、有效期及账号状态后，按初始绑定的设备描述注册，返回 `{deviceId,account,...原有DeviceTokenPair}`。不得在兑换时更换设备 ID、角色或公钥。

一次 code 只能触发一次注册；相同证明的短期重试（60秒内）返回相同凭证，处理响应丢失，不重复注册/轮换。凭证失效或撤销后不能靠重试恢复。不能只拿回调 code 兑换。客户端验证 deviceId 后持久化设备凭证，再建立原有连接。

### POST /auth/device/cancel

请求 `{requestId,pickupToken}`。取消尚未兑换请求；已兑换不会撤销已注册设备，返回冲突。客户端关闭等待时尽力取消并清除本地临时状态。服务端重启后未完成流程失效，重新登录即可。

### 授权错误

- DEVICE_LOGIN_INVALID（401）：请求或证明无效。
- DEVICE_LOGIN_EXPIRED（410）：过期或服务重启，重新发起。
- DEVICE_LOGIN_CANCELLED（410）：已取消。
- DEVICE_LOGIN_CONFLICT（409）：账号绑定冲突或已完成后不能取消。
- DEVICE_LOGIN_REDIRECT_DENIED（400）：回调未允许。
- DEVICE_REVOKED（403）：设备身份曾撤销；沿用插件现有明确重登录时的身份恢复机制，重新创建请求。
- 账号停用/重新认证/上游不可用与既有身份接口一致。

## 兑换失败排查

`Content-Type: application/json`；JSON body 最大 16384 字节。

真实校验 schema（`apps/server/src/device-login.ts`）：

```ts
const proof = z.string().regex(/^[A-Za-z0-9_-]{43}$/)
export const deviceExchangeSchema = z.object({
  requestId: proof,
  pickupToken: proof,
  code: proof,
  codeVerifier: proof,
}).strict()
```

四个字段必填、类型 string、恰好 43 个 ASCII 字符，只接受 A–Z、a–z、0–9、下划线和连字符。没有 base64 `=` padding；不能有空格、加号、斜杠，不做 trim 或类型转换，不接受 null。严格拒绝额外字段。

- `requestId`、`pickupToken`：使用 `/auth/device/start` 返回的原始字段。
- `code`：使用 `/auth/device/poll` 返回 `status: ready` 后的 code，不能使用邮箱验证码、Google code 或 token 替代。
- `codeVerifier`：使用本次 start 前保存在客户端的原始 verifier。当前实现为 32 随机字节的无 padding base64url，共 43 字符。`codeChallenge = BASE64URL_NO_PADDING(SHA256(UTF8(codeVerifier)))`。
- `state`：由客户端检查 poll/callback 的值是否匹配发起时的 state；不放进 exchange body。`device`、`redirectUri` 也不在 exchange body 内。
- 通过形状校验后继续验证一次性流程、code、PKCE、过期、用户状态、设备归属；全部保持原逻辑。

### 400 安全诊断

校验失败仍返回 HTTP 400 / `error.code: INVALID_MESSAGE`，新增 `error.details.failures`。每条只包含：

- `field`：固定协议字段名或常见误传字段名；其他任意字段名显示 `<unrecognized-field>`，防止凭据被放进对象 key 后出现在日志。
- `actualType`：`missing` / `null` / `string` / `number` / `boolean` / `array` / `object`。
- `length`：只对字符串和数组给出长度；不会记录字符串内容、数组元素或嵌套对象。
- `reason`：`required`、`invalid_type`、`invalid_length`、`invalid_characters`、`unrecognized_field`。

最多 16 条；不是 JSON 对象时 field 为 `$body`。非法 JSON 在解析前失败，不会有字段明细。Content-Type 错误为 415，body 超限为 413。

以下为合成响应示例。

```json
{
  "error": {
    "code": "INVALID_MESSAGE",
    "message": "INVALID_MESSAGE",
    "requestId": "server-generated-diagnostic-id",
    "retryable": false,
    "details": {
      "failures": [
        { "field": "codeVerifier", "actualType": "string", "length": 64, "reason": "invalid_length" }
      ]
    }
  }
}
```

服务端 WARN 事件 `device_exchange_rejected` 使用相同 error.requestId，记录 errorCode/httpStatus/stage/failures。这里的 error.requestId 是新生成的诊断关联 ID，不是请求中的设备登录 requestId；不能混用。无请求原文、验证码、token、verifier、Cookie/Authorization 或上游错误原文。

## HTTP 错误处理

仍使用 `{error:{code,message,retryable}}` 包装；按 code 判断，不依赖英文 message。

| HTTP / code | 客户端行为 |
| --- | --- |
| 401 `AUTH_INVALID` | 登录时提示邮箱或密码不正确；设备接口按现有刷新逻辑处理 |
| 401 `REAUTH_REQUIRED` | 重新登录；不要无限刷新 |
| 403 `ACCOUNT_DISABLED` | 提示账号已停用，停止自动重试 |
| 403 `EMAIL_NOT_VERIFIED` | 提示先完成 xcodex 邮箱验证 |
| 403 `AUTH_ACCESS_DENIED` | 提示账号暂不能使用服务，不归因为密码错误 |
| 409 `ACCOUNT_IDENTITY_CONFLICT` | 停止连接，提示重新登录并联系支持 |
| 503 `AUTH_SERVICE_UNAVAILABLE` | 鉴权服务暂不可用，退避重试，保留本地设备凭证 |
| 429 `RATE_LIMITED` | 退避重试 |
| 404 `DEVICE_NOT_FOUND` | 目标不存在或不属于当前账号，不暴露他人设备 |

WS 为兼容旧协议，将永久身份失败映射为 `AUTH_INVALID`、暂时不可用映射为 `CONNECTION_FAILED`。客户端可以通过 HTTP 刷新/登录取得详细原因。

## 网页登录与回调

页面：`https://agent.xcodex.vip/app/login`。注册/找回密码仍链接官网；此次未复制完整注册、改密或账户中心。验证码登录不隐式创建账号（`create_user=false`），使用现有邮件模板中的数字验证码；未实现邮件 magic-link 直接返回 Remote。

**Supabase 后台配置示例（自部署时使用自己的公开地址）**：在 Authentication → URL Configuration → Redirect URLs 添加：

```text
https://agent.xcodex.vip/api/v1/auth/supabase/callback?remote_state=*
```

不要修改原 Site URL，也不要删除官网已有回调。Google 提供方继续使用同一个 Supabase 项目原有的 Google 回调地址，不需要把 Remote 地址填进 Google 的 redirect_uri。`remote_state` 为每次随机值，仅此查询参数使用通配符。配置依据见 [Supabase Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)。

**启用 Apple 网页登录**

1. 确认 `DSH_SERVER_AUTH_MODE=xcodex`，且 `DSH_XCODEX_SUPABASE_ORIGIN` 与门户返回的 Supabase 项目一致。Apple 与 Google 共用上面的 Xagent 回调。
2. 在 Apple 网页登录的 Services ID 中登记 Supabase 的回调地址 `https://<项目域名>/auth/v1/callback`。在该项目的 Apple 提供方配置 Services ID 和有效的 Client Secret。Xagent 无需 Apple 私钥或 Client Secret。
3. 将 `DSH_SERVER_APPLE_LOGIN_ENABLED` 设为 `true`，重启更新后的服务。默认值为 `false`，关闭后重启即可隐藏入口并停用 Apple 登录发起接口。

**服务端流程**

- `GET /api/v1/auth/methods` 返回当前模式和登录入口。网页根据 `apple` 决定是否显示按钮。用户点击时，服务端还会检查 Supabase 是否已启用 Apple。
- `POST /api/v1/auth/supabase/google` 和 `POST /api/v1/auth/supabase/apple` 分别发起登录。每次生成独立的 PKCE verifier/challenge、十分钟一次性状态及 HttpOnly、SameSite=Lax 的浏览器绑定 Cookie。并行登录不会互相覆盖。
- `GET /api/v1/auth/supabase/callback?remote_state=...&code=...` 校验浏览器绑定和有效期。Apple 跨站导航没有带回 Cookie 时允许一次同源重试，仍需原 Cookie。通过后服务端消费状态，兑换 Supabase 凭证并设置 Remote 会话。Apple 登录按签发方和 Supabase 用户 UUID 识别账号，不按邮箱迁移设备。
- 普通登录回到 `/app/remote`，设备登录回到确认页。已验证浏览器绑定的用户取消登录时可以沿用原设备请求重试。失败只返回受控错误码，服务重启后未完成登录需重新发起。
- `POST /api/v1/auth/supabase/otp/send` 请求体 `{email}`；同邮箱一分钟一次，保留全局/IP 限流。
- `POST /api/v1/auth/supabase/otp/verify` 接收 `{email,code}`，从 Supabase 验证成功的响应获取用户身份。
- `POST /api/v1/auth/supabase/password` 接收 `{email,password}`，从 Supabase password grant 响应获取用户身份。旧 `/auth/login` 保留供现有客户端兼容。
- 上述新增 POST 是**浏览器同源接口**，必须有匹配 Remote origin 的 `Origin`；不能让第三方页面发起登录 CSRF。上游 access/refresh token 只在服务端加密保存，不返回前端，不放进跳转 URL 或浏览器 localStorage。

## 上游身份与凭据

以下为兼容登录使用的身份来源。配置 Xcodex 身份服务且提供 passwordLogin 时，插件的 `/auth/account/password` 直接调用该方法。

- `https://xcodex.vip/api/portal/config` 提供本地登录开关和 Supabase 公共配置。
- 本地账号调用 `/api/portal/auth/login`，仅当返回 404 且业务错误恰为 `该邮箱不是本地账户` 时，转入配置中固定允许的 Supabase password grant。密码错误、停用、网络错误均不回退。
- 旧 Supabase 账号使用其 `/auth/v1/token?grant_type=password`；目标 origin 必须与服务端固定配置一致，禁止重定向，客户端不能指定上游。
- 两种登录均须再通过 `/api/portal/me` 校验，使用返回的 UUID 建立身份。邮箱只用于展示，不用于合并账号。
- 源码及匿名/无效凭证的现场响应已核对。真实两类账号成功登录及真实停用尚未验证；不能把模拟提供方测试视为线上接口验收。
- `/me` 没有通用 `status` 字段，通过成功/拒绝判断可用性；其内部依赖计费服务。Remote 不直接查库。

## 服务端实现与安全边界

- `xcodex-auth.ts`：上游适配、固定目的地、错误分类、账号复核、AES-256-GCM 加密会话。
- `store.ts`：v2 users + devices.ownerId；身份键由固定 issuer 和 `/me.id` 生成。设备 token 仍只持久化摘要。
- `server.ts`：账号/设备凭证分离、所有查询与注册归属检查。
- `gateway.ts`：连接、信令、中继与心跳检查账号，不能凭猜中的设备 ID 或连接 ID 跨用户操作。
- 不保存/记录密码或明文上游 token。为后续 `/me` 复核，持久化加密后的上游 access token；Supabase refresh token 亦加密。解密密钥不存入 state，不提交 Git。
- 成功验证缓存最多 60 秒；活跃账号后台复核，过期缓存失败关闭。暂时上游故障不会删除设备凭证，但可能中断控制连接。确认停用/身份无效会清除该账号设备 token、登录会话并断开控制/Relay。
- 本地 token 无已知续期接口，最长约 7 天后需重新登录。Supabase 可刷新；旋转后的凭据先加密保存，再调用 `/me`，避免后者故障导致刷新凭据丢失。
- 停用不是瞬时推送：受缓存、请求超时及心跳周期影响。独立 P2P 数据通道是否随控制断开终止需要 Host 配合和真机验证，服务端不能单独保证已建立 P2P 立即停止。
- 同账号普通设备直接互连，授权边界是账号；账号被盗会影响该账号下电脑。Noise 加密和设备密钥校验仍保留。
- 仍是单进程 JSON 存储，不支持多副本同时写。每账号最多 256 个未撤销设备、全局 4096 个设备/用户；不是完整 SaaS 管理平台。

## 配置与旧账号迁移

默认 `DSH_SERVER_AUTH_MODE=local`，旧单账号使用方式不变。启用新功能须从本分支构建，不可假设上游 `latest` 镜像包含改造。

| 配置 | 含义 |
| --- | --- |
| `DSH_SERVER_AUTH_MODE=xcodex` | 登录改用 xcodex |
| `DSH_XCODEX_ORIGIN=https://xcodex.vip` | 固定可信门户 |
| `DSH_XCODEX_SUPABASE_ORIGIN` | 固定允许的 Supabase origin，默认与当前门户一致 |
| `DSH_XCODEX_CREDENTIAL_KEY` | 随机 32 字节十六进制密钥；从部署秘密配置注入，跨重启保留 |
| `DSH_SERVER_ALLOW_LEGACY_LOGIN=false` | 默认关闭新旧管理员登录入口；设 true 才启用 `/api/v1/auth/legacy/login` |

继续保留原 `DSH_SERVER_ACCOUNT/PASSWORD`，不要在迁移时修改。旧设备和凭证归属 `legacy` 身份，保留但不自动授予任何 xcodex 用户。即使邮箱相同也不合并；旧账号映射另行明确后实施。现有旧设备继续按 legacy 权限使用，不受 xcodex 停用检查管理。

首次读取 v1 state 会创建同目录 `state.json.v1-backup`，再迁移 v2；已有不同内容的备份会阻止迁移。升级前仍须单独备份服务版本、state 和秘密配置。已包含 xcodex 用户的 v2 不允许简单切回 local 模式；密钥错误时启动失败，不抹掉用户数据。

## 联调与历史资料

按[登录与恢复验收](../tasks.md#task-008--登录与恢复)分别检查网页授权、设备注册、Host 上线及跨网恢复。诊断记录只能使用脱敏错误分类与服务端错误关联 ID。早期测试包已撤下，安装请使用[当前说明](../../README.md)。

旧版[实施记录](https://github.com/XAgent-Xcoder/Xagent/blob/cfd252efd7724fd0f3a2c42026f9d5ff66a60fbb/docs/device-browser-login-plan.md)与[兑换诊断记录](https://github.com/XAgent-Xcoder/Xagent/blob/cfd252efd7724fd0f3a2c42026f9d5ff66a60fbb/docs/device-exchange-diagnostics.md)仅供追溯。

# agent.xcodex.vip 自部署记录

> 历史现场记录，待私有迁移。停止在此追加生产数据。通用部署见[自部署指南](../apps/server/README.zh.md)。

## 2026-12-10：通知设置可保存本账号尚未登记推送地址的手机（当前线上）

- 当前构建 `pref-save-20261210-f1a302a`，来源为仓库提交 `f1a302a`（`main`，署名 Joseph）。回滚目标依次为 `pref-save-20261210-2374aef`、`notify-pref-20261210-3fa5a54`，两者都有下述保存被拒的问题。
- 问题：主机“通知我的手机”设置要求每个勾选的手机都已登记推送地址，否则拒绝整次保存并返回 `MEMBERSHIP_REQUIRED`。已保存的选择里有手机失去推送注册（当天实例：从账号移除的 iPhone 模拟器、两台不再有推送注册的安卓）时，被移除的手机不在设备列表里、无法取消勾选；新勾选一台尚未登记推送地址的手机（当天实例：一台 iOS 1.0.16 的 iPhone）同样被拒。
- 上线内容：只拒绝他账号的设备或不是本账号设备的 ID。本账号尚未登记推送地址的手机可以保存，返回结果每台手机带 `pushReady`；已从账号移除的旧选择在保存和读取时自动剔除。实际投递仍以推送地址为准，未登记的手机在登记前收不到通知。插件 0.12 在这些手机旁提示“暂时收不到通知”。相对前一版只有 `dist/store.js` 变化，其余沿用前一版。
- 验证：按 `scripts/check-with-budget.py` 串行完成 Server check、test（12 文件 / 167 tests）与 build。隔离端口 33062 上新代码读取生产状态副本正常，回滚目标在新代码保存后的状态上可启动。
- 切换：仅备份状态文件，原子切换 `current` 并重启 `ds-harness-remote-server.service`，启动到就绪约 1.56 秒。59 条设备记录、6 个用户、193 条 liveActivity 记录、49 条权限、3 条 Android 与 1 条 iPhone 推送地址、主机通知设置完整保留；重启后无告警。当天此前的 `pref-save-20261210-2374aef` 因只放行旧选择、未覆盖新勾选无推送地址的手机，未能解决用户遇到的保存失败，由本版取代。
- 环境文件：未读取改写，切换前后 SHA-256 一致，运行中的进程已加载 3 个 `DSH_FCM_*` 变量。**任何回滚都不得用早于 2026-12-07 16:31 的 `final.env` 备份覆盖环境文件。**
- 回滚：把 `current` 指回上一版并重启，不恢复状态和环境文件。
- 边界：线上尚未由主机在线保存一次验证。当天那台 iPhone（`01a25f6d`）没有推送地址，勾选并保存成功后在它登记推送地址之前仍收不到通知，需要在该手机上打开应用并允许通知。
- 留档 `/root/xagent-deploy-pref-save-20261210/`（0700）：`final-state-orig.json`、`final-state.json`、`final-state-2.json`（均 0600）、`stage-test.sh`、`stage-test-2.sh`、`cutover.sh`、`cutover-2.sh` 及日志。

## 2026-12-10：主机“通知我的手机”开关 + iOS 更新检查接口

- 当前构建 `notify-pref-20261210-3fa5a54`，来源为仓库提交 `3fa5a54`（`main`，署名 Joseph）。前一版 `device-mgmt-20261209-b17183b` 保留为回滚目标。
- 上线内容：新增主机的“通知我的手机”设置（`GET/PUT /api/v1/host/notification-preferences`，仅主机设备可用，所选手机必须属同一账号并已登记推送地址）；新增公开的 `GET /ios/latest.json`；任务状态记录可带发起端字段。相对前一版 `dist/main.js`、`server.js`、`store.js` 与协议包 dist 变化，依赖清单与网页产物不变，`node_modules` 其余部分沿用前一版。
- 提醒范围（按用户 2026-12-10 的决定，记录在 `TODO.md`）：iPhone 保持账号范围——账号下已登记的 iPhone 都收到待审批、待回复、已完成、失败四种提醒，不受是否跟踪轮次和开关影响。安卓在开关关闭时仍只有正在跟踪任务的手机收到；开关打开后，所选手机在勾选的事件上收到提醒，不需要跟踪任务，也不要求任务由本机发起。旧版插件不调用新接口，上报格式不变，继续可用。
- 验证：按 `scripts/check-with-budget.py` 串行完成 protocol check/build、Server check、test（12 文件 / 166 tests）与 build。协议包的 `conformance-fixtures` 测试文件自 11-25 起加载失败（`fixtures/protocol/v1/live-activity/content-state.json` 三个用例 `expect` 为 `null`），与本次改动无关，未修复。隔离端口 33059 上新代码读取生产状态副本正常，新接口对匿名请求返回 401，FCM 令牌交换预检返回 HTTP 200；回滚目标在新格式的状态副本上可启动。
- 切换：仅备份状态文件，原子切换 `current` 并重启 `ds-harness-remote-server.service`，启动到就绪约 0.79 秒。54 条设备记录、6 个用户、133 条 liveActivity 记录、79 条权限、39 条 iOS 订阅、3 条 Android 与 3 条 iPhone 推送地址完整保留；重启后 1 分钟内 Mac 与 Windows 主机重新连回。
- 环境文件：未读取改写，切换前后 SHA-256 一致，运行中的进程已加载 3 个 `DSH_FCM_*` 变量。**任何回滚都不得用早于 2026-12-07 16:31 的 `final.env` 备份覆盖环境文件。**
- 回滚：把 `current` 指回前一版并重启，不恢复状态和环境文件。前一版不认识主机通知设置，运行后会丢弃已保存的开关，回到新版后主机需要重新保存一次。
- 边界：`/ios/latest.json` 当前返回 404，尚未放置发布信息文件（默认路径 `/var/lib/ds-harness-remote-server/ios-latest.json`，或用 `DSH_IOS_LATEST_FILE` 指定）。开关的真机通知、深链、两台主机独立配置尚未在 iPhone/Android 真机上验收。
- 留档 `/root/xagent-deploy-notify-pref-20261209/`（0700）：`final-state.json`（0600）、检查日志、`preflight-fcm.mjs`、`stage-test.sh`、`cutover.sh`。

## 2026-12-09：主机端设备管理 + FCM 凭据错误分类

- 当前构建 `device-mgmt-20261209-b17183b`，来源为仓库提交 `b17183b`（`main`，与 `origin/main` 一致）。前一版 `fcm-scope-20261207-5db920c` 保留为回滚目标。
- 上线内容：`/api/v1/account/devices` 列表与设备改名同时接受插件自身的设备凭据；新增 `DELETE /api/v1/devices/{id}` 移除同账号的其他设备（删除自己 409、跨账号 404）。FCM 令牌交换失败按状态码分类：4xx 判永久凭据错误停止重试，429/5xx 与网络故障继续重试。相对上一版仅 `dist/fcm.js` 与 `dist/server.js` 变化，协议包、依赖清单与网页产物不变，`node_modules` 沿用上一版。
- 验证：按 `scripts/check-with-budget.py` 串行完成 Server check、test（12 文件 / 163 tests）与 build。切换前用线上真实配置做令牌交换预检，返回 HTTP 200；隔离端口 33059 上新代码读取生产状态副本正常，新增与改动的 4 个接口对匿名请求和伪造凭据均返回 401。
- 切换：仅备份状态文件，原子切换 `current` 并重启 `ds-harness-remote-server.service`，启动到就绪约 1.56 秒。51 条设备记录、6 个用户、132 条凭证、95 条 liveActivity 记录、53 条权限、31 条 iOS 订阅、2 条 Android 推送地址与 3 条 iPhone 推送地址完整保留。重启后约 1 分钟内 Mac 主机、Windows 主机和手机重新连回。
- 环境文件：未读取改写，切换前后 SHA-256 一致，运行中的进程已加载 3 个 `DSH_FCM_*` 变量。**任何回滚都不得用早于 2026-12-07 16:31 的 `final.env` 备份覆盖环境文件。**
- 启动日志有两条 `ws_message_error` / `CONNECTION_FAILED` 警告（重启后 0.4 秒和 1.4 秒）：判断为客户端先于主机重连、恢复旧连接时对端不在线所致（`gateway.ts` 的连接对端缺失分支），之后无新增告警，各端均已重新连回。
- 回滚只需把 `current` 指回前一版并重启，不恢复状态和环境文件。旧版代码回写状态时不认识本次新增的数据，但本次未新增状态字段，回滚不丢数据。
- 边界：设备管理接口只用测试和匿名拒绝验证，未在真实插件 0.11 上做列表、改名、移除的联调；FCM 的 4xx 停止重试分支未用真实错误凭据触发。
- 留档 `/root/xagent-deploy-device-mgmt-20261209/`（0700）：`final-state.json`（0600）、检查日志、`preflight-fcm.mjs`、`stage-test.sh`、`cutover.sh`。

## 2026-12-07：FCM 服务账号 JWT 补 scope

- 当前构建 `fcm-scope-20261207-5db920c`，来源为仓库提交 `5db920c`（`main`，署名 ljx149）。前一版 `apns-alert-20261207-6f6b587` 保留为回滚目标。
- 上线内容：`fcmToken()` 签发的 Google 服务账号 JWT 补上 `scope: https://www.googleapis.com/auth/firebase.messaging`，此前 Google 令牌交换返回 `400 invalid_scope`。仅替换 `apps/server` 的 dist（与前一版相差 `fcm.js` 及其类型和映射文件），依赖与网页产物不变。
- 验证：按 `scripts/check-with-budget.py` 串行完成 Server check、test（12 文件 / 157 tests，含新增 `fcm-token.test.ts`）与 build。切换前用线上真实配置做令牌交换预检，新代码返回 HTTP 200 并取得访问令牌（只记录状态码与有效期）；隔离端口 33059 上新代码读取生产状态副本正常。
- 切换：仅备份状态文件，原子切换 `current` 并重启 `ds-harness-remote-server.service`，启动到就绪约 0.82 秒。41 条设备记录、5 个用户、67 条凭证、既有 liveActivity 记录与 1 条 iPhone 推送地址登记完整保留。
- 环境文件：本次未读取改写、未备份用于恢复，切换前后 SHA-256 一致；运行中的进程已加载 3 个 `DSH_FCM_*` 变量。**该文件在 2026-12-07 16:31 新增了 FCM 配置，早于该时间的 `final.env` 备份都不含这 3 个变量，任何回滚都不得用旧备份覆盖环境文件。**
- 回滚只需把 `current` 指回前一版并重启，不恢复状态和环境文件。
- 边界：只验证到令牌交换成功，真实 Android 设备的推送送达未验证；线上 `androidFcmDevices` 当前为空，需 Android 客户端登记推送地址后才会发送。
- 留档 `/root/xagent-deploy-fcm-scope-20261207/`（0700）：`final-state.json`（0600）、检查日志、`preflight-fcm.mjs`、`stage-test.sh`、`cutover.sh`。

## 2026-12-07：iOS APNs 横幅通知通道

- 当前构建 `apns-alert-20261207-6f6b587`，来源为仓库提交 `6f6b587`（`main`，署名 ljx149）；`SOURCE_COMMIT` 记录完整 SHA。前一版 `fcm-brand-20261204-ea49856` 保留为回滚目标。
- 上线内容：Server 新增 iOS 设备推送地址登记接口 `POST /api/v1/ios/apns/register` / `unregister`（仅 client 角色），以及按任务状态向 Host 所属账号的全部 iPhone 发送 APNs 横幅通知的逻辑（同状态不重复提醒，支持重试退避与失效令牌清理）。Host 插件与 iOS 客户端改动不在本服务范围。
- 依赖清单与 lockfile 相对上一版无变化，协议包无变化；`node_modules` 沿用上一版，仅替换 `apps/server` 的 dist，网页产物与上一版逐字节相同。
- 验证：按 `scripts/check-with-budget.py` 串行完成 Server check、test（11 文件 / 155 tests，提交前运行）与 build。隔离端口 33059 上新代码读取生产状态副本正常（41 条设备记录、5 个用户、67 条凭证及既有 liveActivity 记录完整），旧代码可在含 `iosApnsDevices` / `iosApnsRuns` 的状态上启动。
- 切换：第一次切换因校验条件过严（要求登录凭证逐字节不变）触发自动回滚，回滚后线上恢复正常；查明是重启后在线客户端重新登录所致，修正校验条件后第二次切换成功。备份状态与环境文件后原子切换 `current`，仅重启 `ds-harness-remote-server.service`，启动到就绪约 0.84 秒；41 条设备记录、5 个用户及其账号归属、凭证、salt/verifier 完整保留。
- 公网 `/healthz`、`/`、`/app/login`、`/app/remote` 返回 200，匿名访问 iOS 登记接口返回 401；本次启动日志无 APNs 配置告警。未修改或重载共享 Nginx、DNS、证书及 systemd 定义，入口配置文件 SHA-256 切换前后一致。
- 环境：本服务已配置 `DSH_APNS_*`（Team ID / Key ID / Bundle ID / 环境 / 私钥），当前为开发环境（对应 Xcode 直接安装的包）；TestFlight / App Store 包需改为 production。凭据内容不记录。
- 边界：iOS 客户端的推送地址上报已在 iOS 工程源码中实现（原生层申请系统推送地址、Dart 登记到 `/api/v1/ios/apns/register`），但尚未在 Mac 上编译和安装，线上 `iosApnsDevices` 仍为空，真实横幅送达未验证；灵动岛 / Live Activity 更新链路本次未改动，仍待排查。
- 留档 `/root/xagent-deploy-apns-alert-20261207/`（0700）：`final-state.json`、`final.env`（0600）、检查日志、`stage-test.sh`、`cutover.sh`。回滚时先保留当前状态，再切换回前一版发布链接；旧版本启动后会丢弃 `iosApnsDevices` / `iosApnsRuns`，客户端重新登记即可恢复。

## 2026-12-04：Android FCM 通道 + Xagent 品牌

- 当前构建 `fcm-brand-20261204-ea49856`，来源为仓库提交 `ea49856`（`main`，与 `origin/main` 一致）；`SOURCE_COMMIT` 记录完整 SHA。前一版 `ios-live-activity-2-20261130-0c8e3b5` 保留为回滚目标。
- 上线内容：Server 新增 Android FCM 独立推送通道与设备解绑级联清理、`liveActivityStateReport` 协议扩展，以及 Web 品牌重命名为 Xagent（`--xa-*` 主题令牌）。Host 插件改动不在本服务范围，由用户各自升级插件。
- 依赖清单与 lockfile 相对上一版无变化；`node_modules` 沿用上一版，仅替换 `@dsh-remote/protocol` 的 dist。
- 验证：按 `scripts/check-with-budget.py` 串行完成 protocol build、Server check、test（10 文件 / 140 tests）与 build。隔离端口 33059 上新代码读取生产状态副本正常，旧代码读取含 `androidFcmDevices` / `androidRunDeliveries` 的新格式状态可启动（回滚安全，但旧代码回写时会丢弃这两个字段）。
- 切换：备份状态与环境文件后原子切换 `current`，仅重启 `ds-harness-remote-server.service`，启动到就绪约 1.56 秒。23 条设备记录、5 个用户映射、101 条凭证、salt/verifier 与既有 liveActivity 记录完整保留，状态仍为 v2。
- 公网 `/healthz`、`/`、`/app/login`、`/app/remote` 与新 JS 资源返回 200，页面标题为 Xagent；匿名访问设备列表与 FCM 注册接口均返回 401。切换后观察 30 秒健康检查持续 200，原 2 条 3005 连接已重连，重启后无错误日志。
- 未修改或重载共享 Nginx、DNS、证书及 systemd 定义；入口配置文件 SHA-256 在本次切换前后一致。该文件当前值已不同于 2026-11-13 记录的 `c261ccbf…`，说明其间被其他操作修改过，本次未调查其原因。
- **FCM 与 APNs 均未配置凭据**：环境文件中没有 `DSH_FCM_*` / `DSH_APNS_*`，推送功能当前不生效（Server 只存储登记，不发送）。启用需补充 `DSH_FCM_PROJECT_ID`、`DSH_FCM_CLIENT_EMAIL`、`DSH_FCM_PRIVATE_KEY` 后重启本服务。
- 留档 `/root/xagent-deploy-fcm-brand-20261204/`（0700）：`final-state.json`、`final.env`（0600）、检查日志、`stage-test.sh`、`cutover.sh`。回滚时先保留当前状态，再恢复配套旧发布链接与环境；敏感文件不得提交。本次未运行 33 目标站点监测，也未验证真实账号登录、手机推送或 Host 插件。

未记录的中间发布：2026-11-30 当天 `/opt/ds-harness-remote-server/releases/` 下另有 `auth-error-classify-20261130-bdf487d0db5b`、`identity-me-retryable-20261130-8a832d662577`、`identity-without-me-20261130-52a406217ce5`、`me-removed-20261130-5bf3fca` 与 `ios-live-activity-2-20261130-0c8e3b5` 五个版本，对应身份与登录修复及 iOS Live Activity 二期，留档位于 `/root/xagent-deploy-ios-live-activity-2-20261130/`；本文未逐一补记其验证过程。

## 2026-11-13：xcodex Remote 品牌统一

- 当前构建 `xcodex-brand-20261113-c84a5b59fb6f`，源码快照 SHA-256 `5ad3a5ba3384358c3c16ab34649a07fa7a799a0ce16d1c217d38cee794d6bba8`；仍为未提交工作区构建。
- 旧 AgentPort A 标识替代鲸鱼；首页/登录/设备页/页脚及标题统一 xcodex Remote，配色参考官网深灰/浅蓝并适配浅色主题。实际插件安装包名不变。见 branding-xcodex.md。
- 类型检查、构建、隔离旧账号 Relay/刷新和恢复演练通过；Chromium 390px/1280px 深浅主题、图标、首页/登录布局检查通过，隔离模拟登录及设备页检查通过。公网相同页面验证通过。
- 仅重启本服务，原 3 条设备、用户、凭证与密钥保留；公网新 SVG 返回正确类型，Google 跨站回跳修复保留。共享 Nginx、DNS、证书不变。
- 按用户授权延迟只告警：33 个请求目标共 1287 次请求无新增状态/TLS/可达性异常，0 条延迟告警；既有 TLS keepalive 跨切换保持约 193 秒。
- 备份/日志 `/root/ds-remote-brand-20261113/`；回滚目标 `oauth-nav-fix-20261113-e7d786b4a005` 与配套 final-state.json/final.env。敏感文件不提交。


## 2026-11-13：Google 回跳 403 修复部署（当前线上）

- 当前构建 `oauth-nav-fix-20261113-e7d786b4a005`；来源为未提交工作区，源码快照 SHA-256 `fec4d7a30e01b7dcb65cab1420b91b6a561b019cc6d2393d6a8acd2660d7855b`。前一版保留为回滚目标。
- 修复全局跨站校验误拦截 OAuth 回跳后的公开页面；Google callback 303 后设备页 403 的日志证据已确认。公网携带 cross-site 头访问登录/设备 HTML 为 200，访问账号 API 仍为 403。
- 94 项服务端测试、类型检查和构建通过；Chromium 两种宽度的不同站点重定向链验证通过，真实 Google 账号仍需用户重新发起验收。
- 隔离 Relay/刷新、旧版本恢复演练通过。仅重启 DS Remote，原 3 条设备、用户、凭证与加密密钥保留；Nginx/DNS/证书未改。
- 按用户已授权的“延迟仅记录，可达性仍阻断”标准，33 个目标 693 次请求无新增状态/TLS/可达性异常；0 条延迟告警，TLS keepalive 跨切换保持约 95 秒。旧有 502 不记作本次新增。
- 运行/备份留档 `/root/ds-remote-oauth-fix-20261113/`，敏感数据不进入仓库；`SUCCESS.json` 已生成。回滚保留当前数据后恢复配套 final-state.json/final.env 与前一版发布链接。


## 2026-11-13：Supabase 网页登录重试部署成功（当前线上）

用户确认已添加 Supabase Redirect URLs，并明确接受测试期间偶发延迟；本次监测将延迟退化改为记录告警，仍检查可达性、TLS、既有 HTTP 状态基线、监测存活和入口配置完整性。保留前一次阻断记录，没有删除历史异常。

- 当前构建 `supabase-web-20261113-25fd524fd383`，已切换 `/opt/ds-harness-remote-server/current`；仅重启 DS Remote 服务，3005 切换前无已建立连接，启动到就绪约 0.535 秒。
- 3 条原设备记录、用户映射与设备凭证全部保留；原加密密钥保留。Nginx、DNS、证书、systemd 定义未修改。
- 公网 `/app/login` 已提供 Google、邮箱验证码和密码登录。方法发现、HTTPS healthz/TLS、Google 授权发起/PKCE/回调目标检查通过，Supabase 授权入口实际返回 302 到 Google。
- Chromium 390px/1280px 公网页面布局和密码/验证码切换通过，未提交真实凭证。完整 Google 回调及验证码邮件送达仍由用户联调；用户报告已配置回调，不等同于已完成真实回调验收。
- 33 个既有请求目标共 561 次请求无新增状态/TLS异常，本次未触发滚动延迟告警；已有 TLS keepalive 跨切换保持约 74 秒、15 次请求。原有 4 个 502 仍按既有基线记录。
- 备份与记录 `/root/ds-remote-supabase-20261113-retry1/`：`final-state.json`、`final.env`、`prepared.json`、`SUCCESS.json` 和监测结果。目录 0700，敏感文件 0600。上一版 `xcodex-20261113-f24687b67690` 保留；回滚需保存当前数据后恢复配套旧版本/state/env，仅操作本服务。
- 源码仍是未提交工作区；没有推送 Git，也没有发布 npm 包。

下文是先前部署历史，当前状态以本节为准。

## 2026-11-13：Supabase 网页登录候选（部署被门槛阻止，未上线）

- 候选 `supabase-web-20261113-25fd524fd383`，路径 `/opt/ds-harness-remote-server/releases/supabase-web-20261113-25fd524fd383`。
- 93 项服务端测试、类型检查、构建、Chromium 390px/1280px 三方式模拟登录、隔离旧账号 Relay/刷新和旧版本恢复演练通过。真实 Supabase authorize 302 到 Google；未验证真实用户登录和邮件。
- 留档目录 `/root/ds-remote-supabase-20261113/`（0700），源码快照 `server-source.tgz` SHA-256 `6cc9d9f79270aa505c51c368563472a49198daa3558043e50aa5be574b7c1401`。沿用现有凭证加密密钥，未旋转生产密钥。
- 上线前监测发现 `ic.xshow.live/` 延迟异常：初始中位数 0.043917s，本轮阈值 0.4s，最后五次中位数 0.418719s（单次最高 1.618362s），HTTP 仍为 200。未定位其原因，不认定由本次代码导致。
- `cutover.py` 在初始 guard 阶段退出，尚未停止/重启生产服务或修改生产配置/发布指针；无需回滚。共享入口未修改。不得删除异常记录或直接放宽阈值后宣称通过。
- 当前线上仍为 `xcodex-20261113-f24687b67690`，新的 Google/验证码登录页未上线。后续需重新确认既有服务稳定与监测完整，再开始新的发布尝试。


## 2026-11-13：xcodex 多用户试运行部署

已按用户“部署一下试试看”授权部署，供真实账号与客户端联调；不代表真实账号/手机对话已验收。

- 当前构建：`xcodex-20261113-f24687b67690`，发布路径 `/opt/ds-harness-remote-server/releases/xcodex-20261113-f24687b67690`。
- 基于 `d48a11c63318db27ebe188d828db05dd20d7067d` 加本地未提交修改；没有伪称为新的 Git 提交，没有推送远端。
- 源码快照 `/root/ds-remote-deploy-20261113-xcodex/server-source.tgz`，SHA-256 `fef3cc33afc1ff197cc3cb4a9f2fe6d8d4747e7e2bbfc831f1dc58e07c6a9b8b`。
- 启用 `DSH_SERVER_AUTH_MODE=xcodex`；专用加密密钥仅在本机私有配置中保存。`DSH_SERVER_ALLOW_LEGACY_LOGIN=false`：普通登录使用 xcodex，旧管理员密码不再用于普通登录；旧设备不自动并入同邮箱账号。
- state 从 v1 迁移到 v2，原有 3 条设备记录与所有设备凭证完整保留。旧管理员独立归属保留，未自动映射到 xcodex 用户。
- 仅更新本服务发布链接和环境文件，重启 `ds-harness-remote-server.service`。切换前 3005 无已建立连接；启动至就绪约 0.534 秒。仍监听 `127.0.0.1:3005`，systemd 定义未修改。
- 沿用域名、DNS、证书和 Nginx，未修改/重载共享入口，入口配置校验值与 11 月 12 日相同。
- 构建、独立 33059 端口迁移、旧账号 Noise/双向加密 Relay/凭证刷新及恢复旧快照启动旧版本演练通过。实际 xcodex 上游错误凭证返回预期 `401 AUTH_INVALID`。
- 公网 HTTPS 首页、登录、设备页及 healthz 返回 200，TLS 校验通过；匿名设备列表 401，关闭的 legacy 登录入口 404；切换后持续观察超过 60 秒。
- 其他站点 33 个探测目标共 1056 次请求无新增状态/TLS/滚动延迟异常；原站点同一 TLS keepalive 跨切换保持约 154 秒、30 次请求。4 个原有 502 仍为原基线，未修复。
- 待验收：真实本地邮箱与旧 Supabase 账号成功登录、手机和电脑同账号消息收发、第二真实账号隔离、断网恢复及 P2P 撤权。公网测试从本机发起，不替代手机运营商网络。

备份与回滚留档：`/root/ds-remote-deploy-20261113-xcodex/`（0700）；`final-state.json` 和 `final.env` 为切换时备份，文件 0600，禁止提交或分享内容。原发布目录保留。异常时仅停止本服务，先保留当前 v2 state 和密钥配置，再恢复上述配套旧 state/env 与旧发布链接，启动本服务并复测；不让旧代码读取 v2。回滚会撤掉本次上线后新增注册和凭证变更，须明确告知测试者。目录内 `cutover.py` 是一次性部署记录，不可重复执行作为回滚命令。

以下为 11 月 12 日历史部署记录，当前版本以本节为准。

日期：2026-11-12。状态：Server 已部署并完成下述验收，真实 Host/手机客户端对话尚待用户接入验证。

## 范围与版本

- 用户指定部署本仓库 `/root/joseph/ds-harness-remote`，沿用原 AgentPort 域名。操作前旧 `agentport.service` 已停止并禁用，3005 无监听。
- 源码提交：`d48a11c63318db27ebe188d828db05dd20d7067d`；根包 0.6.4，Server 子包 0.5.21。按实际提交部署，不以子包旧版本号推断源码新旧。
- 地址：`https://agent.xcodex.vip/`；登录：`https://agent.xcodex.vip/app/login`；登录后设备页：`/app/remote`。
- 本次是 `apps/server` 的单账号自部署版本，不包含完整 Remote Web 聊天界面。DSH Host 插件和客户端均需配置此服务地址及同一账号。
- 未修改业务源码，未发布 npm 包、镜像或 GitHub Release。旧 AgentPort 数据与文件保留，不迁移其账户或配对。

## 运行位置

| 项目 | 位置或值 |
| --- | --- |
| 主机 | `ecs110-us`（原任务称 ecs110-us-raw） |
| systemd 服务 | `ds-harness-remote-server.service`，active / enabled |
| 监听 | `127.0.0.1:3005`，不对公网开放后端端口 |
| 服务定义 | `/etc/systemd/system/ds-harness-remote-server.service` |
| 发布目录 | `/opt/ds-harness-remote-server/releases/d48a11c63318db27ebe188d828db05dd20d7067d` |
| 当前链接 | `/opt/ds-harness-remote-server/current` |
| Node | 独立复制到 `/opt/ds-harness-remote-server/bin/node`，v22.22.0；未修改系统 Node |
| 环境文件 | `/etc/ds-harness-remote-server/server.env`，目录 0700、文件 0600，仅 root 可读 |
| 状态数据 | `/var/lib/ds-harness-remote-server/state.json`，systemd StateDirectory 管理 |
| 验证留档 | `/root/ds-remote-deploy-20261112/`，不提交其中运行时数据、凭据及日志 |

账号使用 `admin@xcodex.vip`，随机密码仅保存在环境文件的 `DSH_SERVER_PASSWORD` 中，本文不记录密码。账号为本次新服务独立配置，与旧 AgentPort 账户无关。

服务使用 DynamicUser 非 root 运行，启用 ProtectHome、ProtectSystem、私有临时目录、0700 状态目录及资源限制（512 MiB、1 CPU、128 tasks）。开机自启，失败自动重启。这里只运行中继 Server，不在该进程启动 DSH Host 或远程终端。

## 入口及未变更项

实际 80/443 入口位于独立 Docker daemon：`unix:///run/xcamshow-docker.sock`，容器 `xcm-stage-edge`，host 网络。不要误操作默认 Docker 中的其他 Nginx，也不要使用宿主机 nginx.service。

- 配置源：`/root/xcamshow-uswest-migration/nginx-edge-stage.conf`，单文件挂载到 `/etc/nginx/nginx.conf`。
- 部署前后 SHA-256：`c261ccbf75a94b8d17639fd034be9570181ba7a78c40a8e2ede569e8ab0af232`。
- 保留既有域名站点：HTTP 跳转 HTTPS，HTTPS 代理到 `127.0.0.1:3005`，已有 WebSocket Upgrade 和 3600 秒代理超时。
- DNS 仍为 `agent.xcodex.vip -> 43.110.147.146`，无新增/修改记录，因此无本次 DNS RecordId。
- 沿用 `/etc/letsencrypt/live/agent.xcodex.vip/` 证书，签发时间 2026-11-10 06:18:36 UTC，到期 2027-02-08 06:18:35 UTC。证书和既有续期方式均未修改；本次未重验续期任务。
- **没有修改或重载共享 Nginx，没有重启容器，没有修改防火墙、其他服务或旧数据库。** Nginx master/worker PID 前后仍为 24192/25209。

## 验收及边界

- 使用锁定依赖，pnpm 9.15.4；Protocol/Crypto/WebRTC/Client Core 先构建，Server 类型检查、62 项测试、生产构建及包外模块加载通过。首次测试因 Plugin 测试引用的 workspace 未安装完整失败，补齐其依赖后全量通过，未跳过测试。
- 在独立回环端口 33059 和隔离数据目录先验证同一 runtime；完成后停止临时进程。
- 生产 HTTPS 首页、登录路由、设备路由、JS/CSS、健康检查通过；`curl --resolve` 保持 TLS 校验，结果 HTTP 200、证书校验 0。
- 账号及 HttpOnly/Secure/SameSite Cookie、未授权/错误密码/错误 Origin 拒绝通过。
- 实际注册测试 Host/Client，通过公网域名完成认证 WebSocket、在线状态、Noise IK 握手、双向加密 Relay、重放拒绝及凭据刷新。WebSocket 持续 90 秒并保持心跳；测试设备已撤销，测试登录会话已退出。
- Chromium 实际输入和点击：390px 与 1280px 均能登录、进入设备页和退出；不是手机真机验收。
- 其他站点 33 个请求目标累计 1716 次探测，状态/TLS/滚动延迟相对基线无新增异常；既有站点一条 TLS keepalive 连接跨部署保持约 264 秒、50 次请求未更换 socket。
- 基线已有 `admin.xcamshow.live`、`bill.xmodels.ai`、`platform.xmodels.ai`、`xcamshow.live` 首页返回 502，部署后保持同样状态。本次未修复，不能描述为所有既有站点均健康。
- 上述公网域名测试从部署环境发起，不替代独立外网/运营商网络实测。真实 DSH Host、手机客户端、真实模型回复及工具审批待验证。
- 未配置额外 STUN/TURN，未开放新端口；使用可用的默认传输行为，以加密 Relay 实测为准，不宣称公网 P2P/TURN 已验收。
- 现有代理使用追加式 X-Forwarded-For，因此没有启用要求覆盖单 IP 的 `DSH_SERVER_TRUSTED_PROXY_IPS`。本版本按回环代理 IP 共用默认 API 240/min、登录 20/min 限额；若扩展使用规模，需单独评估该域名代理头及限流适配。

## 运维与回滚

状态检查：`systemctl status ds-harness-remote-server.service`；健康检查：`curl --fail https://agent.xcodex.vip/healthz`。

本次回滚基线是“旧服务已停止”，不是恢复旧 AgentPort 在线。新服务异常时仅执行：

```sh
sudo systemctl disable --now ds-harness-remote-server.service
```

这会让该域名回到上游不可用的 502 状态，不会落入其他默认站点；保留新服务数据与凭据供排查。共享 Nginx/DNS/证书不需要回滚。未经明确要求，不重启旧 AgentPort，不删除或合并两套身份数据。

后续更新应先备份本服务的环境文件、状态数据与发布指针，在隔离端口验证候选版本，再更新本服务；不照搬上游 Compose 的默认公网映射或操作共享入口。

## 2026-11-13 设备浏览器登录候选：已回退

- 候选 `device-login-20261113-0a46c1069965`，备份和证据目录 `/root/ds-remote-device-login-20261113/`（含私有状态/环境备份，不得提交）。
- 隔离上游模拟、实际 DSH 插件安装与自动上线、迁移/回滚、旧版 Relay/凭证、真实上游无效密码拒绝均通过。
- 试切换启动耗时 0.546 秒；3 条既有设备、用户与凭证保留。首轮持续验收通过，HTTPS 页面、API、新 start/poll/cancel 与匿名包下载安装通过。
- 延长监测于 15:34:51 发生 `TLS/request failed api.moyisgs.com/`（curl 10 秒请求上限），33 项目标监测中断。未据此断言是本次部署导致。依照门槛中止上线并回退。
- 当前生产构建恢复 `xcodex-brand-20261113-c84a5b59fb6f`。新设备登录 API 和插件下载 URL 未保持在线；不要将切流脚本先前的 SUCCESS 视为最终发布通过，最终状态以 ROLLED_BACK 为准。
- 无数据格式变更，旧代码可读取现有 v2 状态；回退前备份当前状态并保留全部实时用户/设备/凭证，逐字节确认回退未改数据。只切回 Remote 服务二进制。共享 Nginx、DNS、证书和其它服务未修改。
- 测试包 `artifacts/xcodex-device-login/ds-harness-remote-0.6.4-xcodex.1.tgz`；SHA-256 `e332e038442555a4fb58990e68a40359c2acee9cccb7a5ba3e61336c9dc70090`。未提交/推送或覆盖上游 npm。
- 完整实施计划与手机交接契约见 [设备浏览器授权](protocol/xcodex-account-auth.md#浏览器授权)。

回退后 33/33 目标状态/TLS 均与基线一致；`api.moyisgs.com/` 返回 200，耗时 0.049939 秒。共享入口 SHA-256 保持 `c261ccbf75a94b8d17639fd034be9570181ba7a78c40a8e2ede569e8ab0af232`。这次恢复不能单独证明超时原因。监测累计记录 1188 条探测结果，最终因一次请求超时失败，不计为完整通过。

## 2026-11-13 用户调整门槛后重试：已上线

- 用户明确接受个别慢请求/偶发超时，要求既有服务仍可访问即可继续。监测改为每个失败目标最多重试 3 次，每次 20 秒，记录原始失败；持续不可达仍阻断。没有放宽账户隔离、TLS 校验或共享入口约束。
- 当前版本 `device-login-20261113-0a46c1069965`；仅切换并重启 Remote 服务，启动耗时 0.543 秒。3 条既有设备、全部用户/凭证保留；共享 Nginx、DNS、证书、其它服务未修改。
- 监测 33 个目标，共 660 条探测记录，重试告警 0 条；既有站点同一 TLS 长连接保持 87.7 秒，18 次请求，无新增失败。4 个既有 502 按自身基线处理。
- 公开 HTTPS 页面、健康检查、Google/邮箱登录入口发现、无效密码拒绝、设备 start/poll/cancel 验收通过；真实账号及手机真机仍待联调。
- 新证据目录 `/root/ds-remote-device-login-retry-20261113/`。旧回退目录作为历史保留，不代表当前线上状态。
- 包经 ECS 的 OSS 内网 endpoint 上传，公网匿名下载 SHA-256 与测试包一致；未改 bucket ACL。该测试包已撤下，见[历史说明](protocol/xcodex-account-auth.md#联调与历史资料)。

### OSS 对象撤回

用户明确要求不使用 ecjoy OSS。已仅删除本次 `xcodex/releases/ds-harness-remote/0.6.4-xcodex.1/ds-harness-remote-0.6.4-xcodex.1.tgz` 对象；相关 OSS 下载/安装链接撤销。线上 Remote 服务和本地测试包保留。后续上传使用用户指定位置。

## 2026-11-13 独立插件密码鉴权发布

- 当前 release：`/opt/ds-harness-remote-server/releases/xcodex-plugin-auth-20261113-2bddbdc1ccb2`，旧 release `device-login-20261113-0a46c1069965` 保留；仅本项目服务切换，启动 0.542 秒。
- 新增 `/api/v1/auth/account/password`，插件密码登录与网页使用相同 Supabase provider；旧客户端登录接口保留。Google 登录提示只通过 fragment 传递 UI 意图，原设备 PKCE/账号隔离不变。
- 新包 `xcodex-remote@0.6.4-xcodex.2` 可从 `/assets/xcodex-remote-0.6.4-xcodex.2.tgz` 匿名下载；旧测试包路径也保留。SHA-256 `76cfad250e555d36b6cda5eb2af389a6236ea1ae8a936a9cabfad96388e70a69`，匿名下载与试装包一致。
- 现有 5 个设备、账号映射与凭据原样保留。共享 Nginx SHA-256 仍为 `c261ccbf75a94b8d17639fd034be9570181ba7a78c40a8e2ede569e8ab0af232`，未改/重载 Nginx、DNS 或证书。
- 33 个既有目标 792 次探测，状态/TLS 无基线变化，0 重试/延迟告警；旧站同一 TLS 长连接持续 114 秒、22 次请求跨发布保留。4 个既有 502 仍按原基线记录，不宣称已修复。
- 隔离端口验证旧协议 Relay、真实上游错误密码拒绝、旧版本回滚均通过。正式服务健康、无凭据拒绝、Google 入口及新密码错误拒绝、旧下载链接/新包可用；真实用户账号登录和手机连接待验收。
- 发布证据位于 `/root/xcodex-plugin-20261113/deploy/`；该目录含私有数据备份，不得上传或打入发行包。回滚只切旧版本和环境，保留兼容 v2 状态以免丢失发布后操作。
- OSS 仍未上传：现有本机凭据只列出 3 个 ecjoy 桶，用户已禁止使用；等待用户指定其他 bucket/目录。不要创建新桶或修改桶 ACL 来绕过此限制。


## 2026-11-13 Exchange 字段诊断

当前 release `exchange-diagnostics-20261113-4492148c416b`，回滚版本 `xcodex-plugin-auth-20261113-2bddbdc1ccb2`。仅重启 Remote 服务（0.546 秒，活跃控制连接需重连），不改变共享入口。7 个设备/账号映射/凭据保留；进行中的内存登录流程需要重新发起。协议校验未放宽，仅新增不含值的失败明细与诊断关联 ID。103 tests、隔离 relay/回滚、生产错误响应和安全日志匹配通过。人工错误请求用 64 字符 verifier，不能归因于用户的旧 400。证据与私有备份在 `/root/exchange-diagnostics-20261113/`，不得上传该目录。

本次监测完成：33 个既有目标 924 次探测无基线变化，旧站同一 TLS 长连接保持 129.6 秒 / 26 次请求；未出现监测错误。发布后尚无真实客户端 exchange 400 诊断事件（合成探测除外）。

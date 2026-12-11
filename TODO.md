# Xagent 开发待办

开发和验收均在原条目更新，完成后移入 [DONE.md](DONE.md)。旧任务可在[历史记录](docs/TODO.md)查阅。

## Host 身份轮换后保留本机 Claude Code / Codex 会话

**状态**　2026-12-09 代码已按建议实施方案落地（identity-store 轮换边 + 启动/即时补迁 + rehostMany 链改绑，5 tests 通过，cli 7/7、identity-store 47、managed-session-store rehost 3 无回归），待隔离 profile 真机验收。

- **现场**　12 月 8 日（太平洋时间）19:31 插件重装结束，19:37:22 本机 Host 与 Client 相隔 11 毫秒生成新身份。面板退出和重置全部身份均符合现象，具体触发入口待证。查询时服务端只有一个 macOS Host，三个历史 Host ID 均未出现在账号设备列表中。离线 Windows Host 的物理归属尚未确认，本任务不涉及撤销设备。
- **代码入口**　`managed-agent-backend.ts` 的 `visible()` 按账号、当前 Host 和工作区筛选。提交 `1e16edd` 已在 `service.ts` 的四个登录侧自动轮换点接入 `rotateHostIdentity()`。面板退出的 `clearHostAuthorization()` 和 `cli.ts` 的 `logout()` 直接重置身份。另需覆盖设置页授权的重置分支，明确面板和 CLI 显式重置 Host 或全部身份时的历史保留行为。
- **实现要求**　保留账号、Host 和工作区隔离。轮换时持久记录本机旧、新 Host ID 的对应关系，使独立 CLI 进程、会话库尚未打开、连续轮换或迁移中断时仍可补迁。沿用原会话 ID、providerSessionId 和事件历史。现有 `onIdentityRotation` 只在 Host 进程内调用，回调错误会被吞掉，接手时需覆盖这两种情况。
- **验收**　在隔离 profile 分别验证正常升级、面板退出重登、CLI 退出重登、服务端撤销后重登和显式重置。正常升级复用身份，同账号重登可从原工作区打开原会话。验证换账号或切换到另一台同账号 Host 后的隔离，模拟连续轮换及写入失败后重启，确认可重试且无重复。历史可读、原生会话可续聊、进行中的审批或队列能否接续分别记录实测结果。

**建议实施方案（待实现）**

1. 在 `packages/plugin/src/identity-store.ts` 收敛 Host 轮换。建议在解析后的 Host 身份目录保存私有文件 `host-rotations.json`，格式为 `{version:1, edges:[{from,to}]}`。仅记录本目录经校验的完整 Host ID。CLI 与 Desktop 通过相同的 `serverStorageDirectory(..., 'host')` 找到它。文件采用已有原子写入方式和 0600 权限，并同步维护迁移目录白名单、临时文件校验及重置清理规则。
2. 在现有跨进程身份锁内读旧身份、预生成新 ID 与密钥，先持久化边，再安装对应的新身份。启动时只沿着以**当前已验证身份**为终点的边回溯。若中断时旧身份仍完整，忽略未生效的边；若密钥对不完整，走显式修复，禁止凭孤立映射认领历史。覆盖写边前后、写密钥与元数据之间的失败。Client-only 重置不写 Host 映射。有效旧身份的显式 Host 重置保留本机对话，旧凭据、设备信任与审批授权仍按原流程撤销。
3. CLI 只记录交接关系。由 `packages/plugin/src/index.ts` 中已打开 `ManagedSessionStore` 的唯一写进程，在取得当前授权身份后、首次列目录前，以及运行中身份变更后执行补迁。沿链收集全部旧 ID，按当前 owner 和当前库范围一次性持久化；扩展现有 `rehost(from,to)` 支持按 owner 限定。记录保留供同服务器其他 entry 的独立会话库补迁。重复消费应无改动，失败应可见并可重试。登录侧已有回调可作即时触发。单测同时覆盖 A→B→C 中途未开会话库、账号切换后再切回、两个 entry 和 CLI 与 Desktop 重叠运行。

## 恢复本机三个旧 Host ID 下的 66 条托管会话

**状态**　2026-12-09 数据迁移已执行并逐条核对，待重启 DSH 打开会话验收。此项单独跟踪，修复未来的轮换不会自动补齐既有历史。

- **恢复范围**　本机 ACP 会话库核查时共 67 条，同属一个账号。三个旧 Host ID 前缀分别为 `01a1d403`（38 条）、`01a24077`（3 条）、`01a240e4`（25 条），当时的当前 Host 为 `01a258e0`（1 条）。67 条中有 30 条包含 DSH 用户消息事件，原生全文完整性尚未逐条验证。
- **执行**　从本机身份文件和会话库重新读取完整 ID、核对账号与最新数量。先预览待迁移行并备份会话库，通过持有写锁的会话库执行，或在所有写入进程退出后操作。仅将核实的三组记录重新归属到当前 Host，保留已有及期间新增的会话。私有备份和对话内容留在本机。
- **验收**　按迁移前后的会话 ID 逐条比对，确认目标 66 条仅变更 Host 归属，原生会话引用和事件记录一致，总数与迁移前相同。重启 DSH 后从原工作区分别打开有历史的 CC 和 Codex 会话，核对正文；再次运行应有零条待迁移。将实际数量、验证结果和备份位置记录在本机交接记录中。

- **执行入口**　`packages/plugin/src/index.ts` 按 serverUrl 和 entryId 派生 scopeKey；`packages/plugin/src/managed-session-store/index.ts` 的 `ManagedSessionStore.open(directory)` 获取独占写锁，`rehost(from,to,ownerId)` 按完整旧 Host ID 修改该库内匹配行，`ownerId` 由任务 1 引入并限定归属以防误伤其他账号。离线执行时先停止写入进程，持锁后重新核对备份及预览，确认三个 ID 匹配的所有行都属于目标 owner，再依次调用三次并在 finally 中 close。遇到活跃写锁应停止操作；部分成功后按最初备份和原会话 ID 核对剩余行再续跑。
- **2026-12-09 实际执行**　备份在 `~/.dsh/xcodex-remote-agent-sessions/1a4f0afa531f411b172d00c8.backup-20261209`（67 行）。用户先退出占用写锁的 DSH Desktop，确认后持锁迁移三组旧 Host（`01a1d403` 38、`01a24077` 3、`01a240e4` 25）至当前 Host `01a258e0`，`ownerId` 限定为唯一账号。逐条核对：迁移前后总数均 67，应迁移的 66 条仅 `hostId` 从旧改到 `01a258e0`，`ownerId`/`id`/`agentId`/`providerId`/`providerSessionId`/`workspaceId`/`workspacePath`/`title`/`createdAt`/`updatedAt` 及 `events`/`operations`/`createOperationId`/`createFingerprint` 逐条一致；原本属于 `01a258e0` 的 1 条原样保留；迁移后旧 Host 残留 0 条，hostId 分布归一为 `{01a258e0: 67}`。幂等复跑返回 `hostsMigrated: 0`。原生会话正文待重启 DSH 后从原工作区分别打开有历史的 CC 和 Codex 会话核对，尚未验证。

## 插件新版提醒与插件内更新

**状态**　代码已实现（2026-12-08），待真机验收。检查器已接通启动/每小时检查；官方 `pluginManager/updateBundle` 对无 pin 的 `github:` spec 拒绝（已验证），进程内自更新走 `pnpm add -w file:tgz`，SHA256SUMS 校验，四态相位机，footer 按钮与远程版本标记区分。剩余：宿主真实 pnpm v11.28.5 store 下端到端同步三处记录、重启后新版确认自己、校验失败旧版仍可用、仓库链接与 tgz 两种安装来源、新版无法加载时从插件外恢复。

2026-12-11 真机问题：0.11 自更新永久停留「安装中」。已修（未发布）：回滚自身失败时相位不再卡死、改用宿主自带的包管理器、失败原因显示在按钮上并写入 `.xagent-update/self-update.log`。剩余：发布含修复的版本；用户当前安装的 0.12 自更新仍会卡住，需先手工更新到新版本；在 Mac 桌面版上验证一次真实安装成功并确认原因代码与日志一致。

- 接通启动检查、每小时检查和手动检查。发现新版后在插件内提示，沿用正式版与预发布版的通道规则。区分本机更新按钮与远程电脑版本提示。
- 用户确认后，下载对应 GitHub Release 的 tgz，用同次发布的 `SHA256SUMS.txt` 校验。界面分别显示可更新、安装中、待重启和已生效；由用户选择重启时机。
- 先在隔离的 Electron Desktop profile 验证宿主安装入口能否覆盖同名插件并同步依赖记录。CLI 已明确拒绝 desktop profile。若采用目录替换，要处理锁文件仍指向旧提交、替换中断，以及新版无法加载时如何从插件外恢复。
- **验收**　覆盖仓库链接和 tgz 安装来源。旧版能发现并安装新版，校验失败时旧版仍可用；重启后由运行中的插件确认版本，随后管理其他插件仍保留新版。验证失败恢复、账号凭据及既有会话。

## 主机端设备管理与移除

**状态**　2026-12-09 界面细节已补齐，待真实设备验收。同名设备尾号、重命名/移除失败显示并可重试均已落地（`device-management.ts` 三态 + `client-locale.ts` 两个新 key），`tsc` 零报错，本机页与设置页复用同一组件故两处一致。剩余全部为真机：移除在线设备后直连/Relay 断开、旧身份无法重连、推送停止、跨账号删除被拒、当前主机误删保护。

- **实际插点**　`packages/plugin/src/client/device-management.ts` 的 `createDeviceManagement(React)` 渲染设备列表、重命名、移除确认和本机保护。`client/panel.ts` 的本机页及 `client/settings.ts` 两个设置分支复用该组件。已有数据流为组件 → `host.account.device.list/rename/remove` → `control-runtime.ts` → `service.ts` → `server-api.ts` → `apps/server/src/server.ts`。列表走 GET /api/v1/account/devices，移除走 DELETE /api/v1/devices/{id}。服务端回归用例见 `apps/server/tests/multi-user.test.ts`。
- **剩余改动**　优先在共享组件补同名设备的 ID 尾号，让移除确认也能辨别目标。当前重命名和移除失败只有 finally 解锁，需显示操作错误并允许重试；检查本机页与设置页两处结果一致。

- 在「本机 → 设备管理」展示账号下在线和离线设备，显示名称、平台、最近在线时间并标记本机。同名设备可通过设备 ID 末位区分；支持重命名和移除其他设备。
- 操作标为「从账号移除」。确认框说明该设备将失去对本账号所有主机的访问和后续推送。保留工作区、文件和会话历史。仅禁止某设备访问某台 Host 属于另一个需求。
- 复用账号设备列表、重命名及服务端撤销逻辑。验收现有账号归属与自删保护，使用真实 Desktop 设备凭据验证。服务端确认后再更新列表。
- **验收**　在两台 Host、iPhone 和 Android 场景验证：移除在线设备后直连和 Relay 均断开，旧身份无法重连，停止向该设备投递后续推送，其他设备保持可用。离线设备也能移除，重启后列表结果一致。覆盖跨账号删除被拒和当前主机的误删保护。

## 本机发起的任务可选择提醒到手机

**状态**　2026-12-09 协议字段、server 偏好路由与统一接收者选取、插件全链读写与面板 UI、托管 CC/Codex 发起端判定均已落地（`initiator` 字段、`plainAlertRecipients`、`GET/PUT /api/v1/host/notification-preferences`、`PhoneNotificationSettings` 组件、`initiatorFromPeer` 判定，发起端 3 tests 过、既有 102 条无回归，server/plugin `tsc` 干净）。适用于 Xagent 能跟踪的 Claude Code、Codex 和原生 DSH 顶层任务。待真机验收，且有一条代码边界未动：原生 DSH 的 `requestId/turnId` 与 `turn/start` 的关联实验（建议顺序第 2 步后半），TODO 明确"先用本机和手机各发一轮确认能对应，关联不上记 unknown，禁止按没有手机订阅推断本机"——这条是行为验证而非现有代码可推断，故原生 DSH 的发起端本轮保持不上报。其余验收（两台 Host 独立配置、三种 harness、未打开会话也能收到、深链回原会话、同状态重复上报与二次审批、取消设备后重试、重启保留、账号隔离、iOS/Android 真机锁屏）尚未执行。

**2026-12-10 用户决定（以本段为准，下文与之冲突的描述按本段理解）**　一是保留原有 iPhone 提醒范围：账号下已登记的 iPhone 始终按自身通知设置收到四种状态提醒，与是否跟踪轮次、Host 开关是否开启无关。二是开关开启后，所选手机在匹配勾选事件时收到提醒，不再要求轮次由本机发起——原生 DSH 不上报发起端，旧版 Host 也不上报，按发起端判断会让开关对这些场景始终不生效。发起端字段继续上报和保存，但不参与接收者判断。代价是从手机 A 发起的轮次也会提醒所选的手机 B。服务端已按此修改 `plainAlertRecipients` 与 `deliverIosApnsAlert`，server 166 tests 通过，已部署 `notify-pref-20261210-3fa5a54`，待真机验收；插件仅更新了开关的标题与说明文案，需随 0.11 重新打包。

**2026-12-10 保存通知设置报 `MEMBERSHIP_REQUIRED`（已改规则，待部署验证）**　原因是服务端要求每个勾选的手机都已登记推送地址，否则拒绝整次保存：一是已保存的选择里有手机后来失去推送注册（退出登录、重装后换了设备号、从账号移除），插件每次保存都把整份旧列表原样发回，被移除的手机又不在设备列表里、无法取消勾选，设置无法再修改；二是新勾选的手机还没有推送注册（当天的实例是一台尚未登记推送地址的 iPhone）。`setHostNotificationPreference` 现在只拒绝他账号或不是本账号设备的 ID；本账号尚未登记推送地址的手机可以保存，返回结果里用 `pushReady: false` 标出，插件在这些手机旁提示“暂时收不到通知：请在这台手机上打开应用并允许通知”；已从账号移除的旧选择在保存和读取时自动剔除。推送地址仍决定实际投递，未登记的手机在登记前收不到通知。server 167 tests、server check 通过，待部署后由主机在线保存一次验证；插件提示随 0.12 发布。

**2026-12-11 通知候选名单不随设备删除同步（已改，待发版与界面验收）**　用户在插件设备管理里删除手机后，「手机通知」的候选名单没有减少。服务端删除已生效（账号设备列表只剩未移除的手机），问题在面板：设备管理和手机通知两张卡片各读一份名单，通知卡片只在面板打开时读取一次。现在设备管理改名或删除后会通知通知卡片重新读取名单，并去掉名单里已不存在的勾选；读取失败时保留上次的名单，不影响尚未保存的编辑。类型检查与客户端相关测试通过，未在真实界面验收，随 0.13 之后的版本发布。

- **入口与范围**　在插件「本机 → 手机通知」提供「将本机的任务通知到手机」开关，按账号和 Host 保存。新配置建议默认关闭。开启时从账号已登记的手机中选择接收者，可多选；无可用设备时提示先在手机登录并允许通知。
- **提醒内容**　默认勾选需要审批、需要回复、已完成、失败，可分别关闭。开始、运行中、手动停止和子任务结束保持静默。记录发起端与原会话定位信息；发起端不参与接收者判断（见上方 2026-12-10 决定）。
- **接收体验**　手机即使从未打开该会话也能收到勾选的提醒。显示主机名、harness 和状态，点开进入原主机的原会话，审批时核对当前请求。手机权限和设备侧偏好优先。同一轮同一次状态变化每台手机只提醒一次，恢复运行后遇到新的审批仍提醒。设置变更只作用于之后的状态变化，取消选择或移除设备后取消尚未发送的重试。
- **投递实现**　现有 iOS 普通横幅按账号选设备，Android FCM 依赖逐轮许可。服务端对普通提醒统一按 Host 设置、所选设备与事件类型选取接收者，合并已有订阅并去重；保留用户主动跟踪轮次的实时卡片更新。iOS 保留按账号遍历，不用上述集合收窄。普通提醒无需创建灵动岛活动。区分没有符合条件的设备、手机关闭通知和保存失败。
- **验收**　两台 Host 独立配置，一台选 iPhone 和 Android；分别从电脑与手机在同一会话开新轮次，覆盖三种 harness。验证未打开会话也能收到、点回原会话、同状态重复上报与二次审批、关闭完成提醒、取消设备后重试、重启后设置保留、其他 Host 和账号隔离。iOS 和 Android 各用真机锁屏验证。

**建议实施顺序（以下接口和字段均待新增）**

1. **保存 Host 偏好。** 在 `apps/server/src/server.ts` 增加 Host 自身通知偏好的 GET/PUT 路由（建议 `/api/v1/host/notification-preferences`）。从已认证的 Host 取 ownerId 和 hostDeviceId。在 `store.ts` 增加按两者保存的 `{enabled, deviceIds, events}` 及旧数据默认值。服务端校验设备属同账号并已注册对应移动推送；返回可选设备标识与平台，不返回 token。插件沿 `server-api.ts → service.ts → control-runtime.ts` 增加读写，在 `client/panel.ts` 本机页的设备管理卡片旁挂通知组件。总开关、事件和设备一次保存，失败保留编辑值。
2. **记录每轮发起端。** 在托管 CC/Codex 的 `managed-agent-backend.ts` 从收到输入的 `dispatch(...,peer)` 追到创建 runRef 的轮次；排队输入也携带已判定的来源。由可信本机提交入口标记 local，认证远程 peer 标记 remote，手机与另一台电脑发来的请求均不触发本机群发。原生 DSH 的 `native-live-activity.ts` 只通过事件流看见轮次，第一步需用本机和手机各发一轮，确认提交入口的 requestId/turnId 能与 turn/start 对应。缺少可靠关联时记录 unknown，禁止按“没有手机订阅”推断本机。不能证明本机来源时，此场景留待验收。来源在一轮内固定，切换轮次重新判定。
3. **协议与跳转。** 在 `packages/protocol/src/index.ts` 的 `LiveActivityStateReport` 和校验 schema、两种 tracker、Server 的持久化记录与通知载荷中接入可选发起端及原会话定位信息。既有 source 表示 harness，另设字段。优先复用现有路由引用；用从未打开过该会话的手机验证能解析 host、workspace、session。若现有 runRef 映射仅存在于订阅手机，需同时补移动端载荷解析和跳转。旧 Host 缺字段按 unknown；先升级可接收新字段的 Server，再启用新 Host 上报。
4. **统一选择普通提醒接收者。** 在 `apps/server/src/store.ts` 抽取两平台共用的选择函数。基础集合为有该轮许可的设备；对 Host 开关开启且匹配勾选事件的轮次，追加已选手机。按 deviceId 合并，过滤撤销、账号不符、token 失效及设备偏好。iOS 的 `deliverIosApnsAlert` 保持现有同账号遍历（2026-12-10 决定）；Android 在 `deliverAndroidFcmUpdate` 区分已有订阅的静默状态刷新与新增普通提醒，新增接收者无需写入订阅权限。ActivityKit 的 binding 和推送仍走原路径。旧客户端升级后的 iOS 账号级横幅范围不变（2026-12-10 决定）。
5. **重试与验收。** 初次选出的普通提醒接收者按 Host、runRef、状态转换 revision、deviceId 去重并持久化，重试只重查这些设备是否仍有资格；后来新增的设备不补发旧事件。审批→运行→再次审批应收到两次。扩展 `apps/server/tests/ios-apns-alert.test.ts`、`live-activity-fcm.test.ts` 与插件侧 capture/native 用例，再按上列两台 Host、三种 harness 和两种手机做锁屏与深链验收。

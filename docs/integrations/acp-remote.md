# ACP Remote / Agent adapter 技术说明

本文记录 Remote 内通用 Agent ACP gateway（#65）与 Cursor backend adapter 的边界。
线协议以 [Remote Protocol v1](../protocol.md) 为准。

本文区分后端实现与正式产品支持。实验性 adapter 的存在不代表桌面和移动端已验收。当前支持范围见[路线图](../roadmap.md)。

[新增后端](#新增-acp-后端) · [适配器记录](#适配器记录) · [OpenCode 归档](#opencode-归档细节)

## 定位

Host Plugin 提供 backend-neutral 的 **Agent ACP gateway**：

```text
ACP Client
  -> 已认证 Remote channel（agent.acp.*）
  -> Host ACP gateway
  -> Cursor `agent acp` adapter（本阶段）
```

- 公共 capability / RPC：`agent.acp.v1`、`agent.acp.*`
- Host 配置键 `cursor.enabled` / `cursor.binary` 只控制 **Cursor adapter**，不是线协议名
- 按 Remote connection 隔离；编译期固定 allowlist；未授权 method fail closed
- 现有 `codex.app.*` 保持不变；**暂不**把 Codex 迁到 ACP adapter

## 启动与后端配置

`acp.enabled` 控制 gateway；`acp.backends` 内各后端独立使用 `enabled`、`command`、`args`、
可选 `cwd`。当前支持 `cursor` / `antigravity` / `pi` / `opencode` / `claude`，不按 binary 名称推测 adapter，也不把不可用后端的
请求转发到其他后端。仅配置旧 `cursor` 字段时，只启用 Cursor。

对于 `opencode`，Host 运行 `opencode acp` 子进程接入标准 ACP 协议，采用标准 `initialize` 握手（避免发送 Cursor 私有 `cursor_login` 鉴权方法）。默认优先探测官方安装位置的 `~/.opencode/bin/opencode`、`~/.local/bin/opencode` 及系统 PATH。独立 capability 声明为 `agent.acp.opencode.v1`。工作区目录来自标准 `session/list` 返回的 cwd，历史通过独立临时进程的 `session/load` 回放生成，不写入 Harness SessionStore。

启动前通过同一命令的 `--help` 检测参数能力，不硬编码主版本号。仅当 CLI 同时声明
`--hostname`、`--port`、`--mdns` 时追加私有 loopback 参数并启用原生归档；三者均不支持时
移除这些旧网络参数，仅通过 stdio ACP 工作。检测失败、输出超限或仅支持部分参数时显式
返回 `OPENCODE_CLI_PROBE_FAILED`，不猜测监听地址或盲目重试另一套参数；关闭后端会取消检测。
官方 v1 使用 npm `opencode-ai`，v2 使用 `@opencode/cli`。已分别以真实 `1.19.3` / `2.0.32`
验证 Host 本地 ACP 主流程；v2 的内部私有服务不开放网络端口，详见
[官方 ACP 文档](https://opencode.ai/v2/docs/cli/acp/)。这不等同于跨设备或 Prompt 验收。

Cursor/Claude 的 Desktop/Android 模型选择读取真实会话 catalog，并等待上游确认。Cursor 为避免进程级模型设置串会话，每个活动会话使用独立进程。Claude 显示名统一为 Claude，工作区与历史投影见 [接入说明](acp-remote.md#适配器记录)。

ACP 在后台启动，各后端独立初始化，不阻塞 Harness Remote 注册和 Client 初始化。
能力声明表示已启用的协议支持，`workspaceTypes.available` 表示实际就绪；关闭期间会清理
正在启动的 CLI，迟到的初始化结果不得重新注册实例。后端配置保存后立即生效，仅更新发生变化的后端。

设置页根据 Host 上配置的命令及运行时支持的候选位置检测后端是否可发现。
检测不可用时工作区开关显示关闭并禁用；手动检测失败会保存该后端的关闭状态，
并立即更新 Host 运行时，适用于 Cursor、AGY、CodeX 和自定义 ACP 条目。
重新检测通过后可以手动开启，不自动恢复为开启。命令可发现不代表已登录或协议就绪，
真实 Remote 可用性仍以 `workspaceTypes.available` 为准。

AGY 会话发现按数据库中的 file URI 解码后与项目目录完整匹配，支持编码目录名和
原生路径分隔符。指定目录缺少数据库归属信息时返回空列表，不把所有 transcript
推测为该目录的会话。历史读取限制在 AGY brain 内的真实 transcript，拒绝越界 ID
和符号链接。切换会话后，客户端丢弃迟到的历史与订阅结果。

## 公共方法（allowlist）

| 方法 | 用途 |
| --- | --- |
| `initialize` | Gateway 返回能力描述（不转发 Cursor 私有 initialize） |
| `session/new` | 在 Host 上已存在的绝对目录创建会话（强制 `mcpServers: []`） |
| `session/load` | 恢复会话 |
| `session/prompt` | Cursor 文本 Prompt；AGY 文本/受限图片 Prompt |
| `session/cancel` | 中断 |
| `dsh/directoryList` | Host 只读单层目录浏览（选 cwd；Remote 扩展） |
| `dsh/workspaceList` | 指定后端的 Host 工作区发现 |
| `dsh/sessionList` | AGY 持久化会话发现 |
| `dsh/sessionHistory` | 历史读取（有界 ACP transfer） |
| `dsh/sessionArchive` | OpenCode 原生归档；要求独立 capability |

线 RPC：`agent.acp.call|respond|stream.*|transfer.*`<br>
事件：`agent.acp.frame` / `agent.acp.stream.closed` / `agent.acp.catalog.changed`

## OpenCode 原生归档

Desktop/Android 的 OpenCode 归档经 `dsh/sessionArchive` 直接调用同一个 Host
`opencode acp` 进程的原生 HTTP API，设置 `time.archived`，原生确认后才移除默认目录成员。
Host 声明 `agent.acp.opencode.archive.v1`，成功后以 `agent.acp.catalog.changed` 同步其他连接。
归档状态由 OpenCode 持久保存，Host 重启后仍隐藏；历史保留可读。活动回复、加载、模型写入和
待审批时拒绝归档，不隐式停止或删除会话。其他 ACP 后端尚无原生归档，不返回本地伪成功。
纯 stdio ACP 构建没有可用的私有 HTTP API 时返回 `OPENCODE_ARCHIVE_UNAVAILABLE`，
会话列表与历史直接使用标准 ACP，不尝试访问未启动的 HTTP 端口。
当前不提供恢复或已归档列表；实现和上游版本边界见[原生归档设计](#opencode-归档细节)。

## Web 兼容边界

共享浏览器投影接收标准 `session_info_update.title`。OpenCode 的标题生成独立于回复，
V2 ACP 未必转发原生 rename，因此回复后以有界重试在二十秒内恢复列表标题；关闭投影
取消重读。`New session - <ISO 时间>` / `Child session - <ISO 时间>` 视为占位，
原生标题缺失时仅在内存中使用首条提问前 60 个字符，打开历史时同样恢复；后续正式标题
可替换临时标题，但占位、迟到读取不能覆盖较新的投影，手动改名优先。不写 OpenCode
或 Harness 数据库。独立 Remote Web 需同步该投影后部署，不能视为线上已生效。

Web、Desktop 和 Android 共用独立 `agent.acp.*` RPC / stream / transfer / event。
`dsh/` 扩展只存在于 ACP call 内，不注册到 Harness 或 Codex 业务 API。
`virtual-harness.ts` 是可在浏览器使用的内存 UI 投影，不读取本机 AGY 文件；工作区和历史
由 Host ACP 返回。AGY 工作区仅接受 `antigravity:cwd:` ID，不兼容旧 `cursor:cwd:` ID
或无前缀路径。Cursor / AGY 分别需 `agent.acp.cursor.v1` / `agent.acp.antigravity.v1`；
`agent.acp.v1` 仅表示公共数据面，不据此推断后端。不提供早期 ACP 配置或工作区 ID 的迁移；该限制不表示 ACP 尚未实现或发布。
独立 Remote Web runtime 的接入和跨设备 E2E 仍待在独立 Server 仓库验证。

## 配置

Cursor adapter 默认**关闭**。开启前请在 Host 本机完成 `agent login`，或配置
`CURSOR_API_KEY`。也可在 Desktop 插件设置中切换开关（立即生效）。

```yaml
ds-harness-remote:
  cursor:
    enabled: true
    binary: agent   # 或 ~/.local/bin/agent 的绝对路径
```

## 实现入口

| 路径 | 作用 |
| --- | --- |
| `packages/plugin/src/acp/gateway.ts` | ACP gateway / 会话归属 / 审批 |
| `packages/plugin/src/acp/method-policy.ts` | 公共 allowlist |
| `packages/plugin/src/acp/peer-bridge.ts` | 每连接 stream / transfer |
| `packages/plugin/src/acp/adapter.ts` | backend adapter 契约 |
| `packages/plugin/src/acp/adapters/cursor-process.ts` | Cursor `agent acp` stdio |
| `packages/plugin/src/acp/adapters/cursor.ts` | Cursor adapter 工厂 |
| `packages/plugin/src/acp/adapters/opencode-process.ts` | OpenCode `opencode acp` stdio |
| `packages/plugin/src/acp/adapters/opencode.ts` | OpenCode adapter 工厂 |
| `packages/plugin/src/acp/virtual-harness.ts` | Desktop Virtual Harness（cwd → Workspace / Session / Composer） |
| `packages/client-core/src/acp-client.ts` | 共享 Client（`AgentAcpClient`） |
| `packages/plugin/src/client-runtime.ts` | 探测独立后端 capability 和就绪状态、打开 Virtual Harness |
| `packages/plugin/src/client.ts` | Remote 模态框列出 / 添加 Cursor 工作区 |

## Desktop 使用

1. Host：设置中开启 **Agent 后端 → Cursor**（`acp.backends` 的 `cursor.enabled`），完成本机 `agent login`，保存后立即生效。
2. Client：侧栏 Remote → 选择在线 Host → 在 **Cursor virtual workspace** 分组点 `+`，浏览并确认 Host 上已有绝对目录。
3. 打开后复用原生 Workspace / Session / Composer；会话 id 形如 `cursor:<acpSessionId>`，不写入 DSH SessionStore。

## Android Client

内存投影（不写入 SessionStore）：

1. 探测 Host capability `agent.acp.cursor.v1` 并确认工作区类型就绪后启用 Cursor 工作区分组。
2. 新建 Cursor workspace = 选择 Host 上已有绝对目录；会话经 `AgentAcpClient`（`agent.acp.*`）创建与流式更新。
3. 文本 Prompt / cancel / approval（`allow-once` | `reject-once`）；暂不支持图片。
4. Workspace backend id 仍为 `'cursor'`（仅 UI）；线协议为 `agent.acp.*`。

## 验证状态

- [x] Host gateway、capability、RPC 路由（`agent.acp.v1`）
- [x] Cursor adapter initialize + authenticate（Host 本地）
- [x] Client `initialize` 公共面（gateway 短路）
- [x] 方法策略单测
- [x] Desktop 设置开关 `settings.cursor.set`（adapter）
- [x] Desktop Virtual Harness（cwd workspace + session/prompt/stream/approval）
- [x] Android Client 投影（`AgentAcpClient` / 内存 Cursor workspace）
- [x] Android 真机：文本 Prompt、思考/正文流式帧、`prompt_completed` catch-up、多轮气泡分离
- [ ] Desktop ↔ 异机 Client 完整 E2E（审批 / cancel / 长工具轮次）
- [ ] 断线重连后 stream 重建与会话内 History 恢复
- [x] Android：重连保留 Cursor 会话并自动重建 ACP stream
- [ ] `session/load` 与跨设备会话列表体验

## 近期后续（不含 Codex→ACP）

1. Android / Desktop：transport 抖动后自动 `stream.open` + `claimSession`
2. Host 侧按 session 保留可分页的展示用 History（不写 DSH SessionStore）
3. 审批 / 提问 UI 与 `agent.acp.respond` 真机矩阵
4. 跨机长时间稳定性与 WebRTC/Relay 丢帧回归

## Android AGY (2026-10-07)

Android 的 `antigravity` 工作区独立使用 AGY catalog/history/prompt 与 ACP stream。首次连接
和刷新均发现 Host 既有目录与会话；新建会话保持空白，回复后更新标题，重连重新加载历史并
订阅 stream。图片通过私有 tmp 缓存与有界 ACP transfer；不调用 Harness Prompt 或写入
SessionStore。批量读取列表不触发预热，选中目录才预热。Hermes 打包及真实 AGY 的
in-process 数据链路已验证；Android 真机与加密跨设备验收尚未完成。

## OpenCode 归档细节

Remote 直接调用 Host 上 OpenCode 原生 HTTP API 设置归档时间。归档状态由 OpenCode
持久保存；不维护 Remote 归档索引，不修改 OpenCode 数据库，也不调用会话删除接口。
当前只实现 OpenCode，不把其他 ACP 后端的本地列表移除视为归档成功。

### 上游接口与进程

核对并实际验证的版本为 OpenCode v1.19.3：

- 原生应用调用 `session.update({ sessionID, directory, time: { archived: Date.now() } })`。
- Host 使用同一个 `opencode acp` 进程自带的 HTTP server，先 GET 校验会话，再
  `PATCH /session/:sessionID?directory=...`，唯一写入字段为 `time.archived`。
- 返回的 session ID、真实目录和有限归档时间必须匹配；原生确认后才返回成功。
  已归档会话重复操作幂等，不重写时间。
- ACP `session/list` 可能仍返回原生已归档会话。Host 对每页条目以最多四个并发 GET
  核对原生归档状态，保留分页 cursor，遍历后再应用 Remote limit。已归档条目的可信
  cwd 仍用于只读历史授权，但不进入默认会话和工作区发现结果。

Host 先读取配置命令的 `--help`，仅当同时声明 `--hostname`、`--port`、`--mdns` 时
启动原生 HTTP listener。三者均不支持时移除旧网络参数，以纯 stdio ACP 启动，不建立
原生归档 API；列表、历史和对话仍可用，归档明确返回 `OPENCODE_ARCHIVE_UNAVAILABLE`。
部分参数支持、检测失败或超限则拒绝启动，避免对旧 CLI 丢失私有监听约束。
检测有时间/输出限额，关闭后端立即取消；不记录 CLI 输出，也不按版本号猜测接口。

启用时监听强制使用 `127.0.0.1`、临时端口及 `--mdns=false`，覆盖配置中的网络 flags；
每个进程使用随机 Basic auth 密码。HTTP URL、认证和 payload 不由 Client 提供，
禁止重定向，响应上限 64 KiB、单次请求超时 20 秒，进程关闭时中止请求。
不额外启动 `opencode serve`，不向 Remote 暴露 HTTP listener。

上游参考：
[原生归档调用](https://github.com/anomalyco/opencode/blob/v1.19.3/packages/app/src/pages/session/session-archive.ts)、
[ACP 入口](https://github.com/anomalyco/opencode/blob/v1.19.3/packages/opencode/src/cli/cmd/acp.ts)。
该发布版 ACP 没有归档方法；dev 分支的 `session/delete` 调用原生 remove，不能替代归档。
当前 HTTP 契约没有确认可用的解除归档语义，本版不实现恢复或已归档列表入口。

### Remote 契约

能力：`agent.acp.opencode.archive.v1`，与 `agent.acp.opencode.v1` 配合使用。
能力表示 Host 实现了该接口；实际后端未就绪或原生接口不兼容时显式失败。

`agent.acp.call` 内固定扩展：

```json
{"method":"dsh/sessionArchive","params":{"backend":"opencode","sessionId":"ses_example"}}
```

响应：`{ backend: "opencode", sessionId: "ses_example", archived: true }`。
ID 必须是原生安全 ID，不能包含 `opencode:` 前缀；不接受 cwd、URL、任意原生方法或 payload。
Host 经 catalog、backend binding 和 realpath 校验解析 authority，并核对原生返回目录。

成功后，向当前已认证的 ACP peers 发布 `agent.acp.catalog.changed`，data 与响应相同。
这是目录失效通知，不是回复完成事件；断线不重放，重连重新读取原生 catalog。
不增加 Harness/Codex allowlist 或另外的业务数据面。

### 并发、历史与客户端

- 空闲会话允许其他已授权同账号连接归档，无需抢占原 session owner。
- 加载、Prompt 准备/执行、模型切换或待审批时拒绝归档；归档期间拒绝这些新写操作。
  不隐式取消回复、批准请求、删除历史或关闭 Host 终端。
- 归档后拒绝 Prompt、session/load 及模型切换，返回 `ACP_SESSION_ARCHIVED`。
  只读历史不取得 owner，通过独立 history reader 读取保留的原生记录。
- 上游失败、目录不匹配、响应未确认、后端替换或关闭均不能返回归档成功。
  冲突为 `ACP_SESSION_BUSY`，原生接口异常为 `OPENCODE_ARCHIVE_UNAVAILABLE`。
  不确定结果由刷新确认，不自动重放其他操作。
- Desktop 内存投影和 Android 均等待原生确认，再移除默认目录成员；失败保留原状态。
  当前连接收到归档事件时同步目录。历史记录保留，未写 DSH SessionStore 或 Workspace 数据库。
  旧 Host 无 capability 时明确报不可用，其他 ACP 后端不再伪造本地归档成功。

### 验证边界

核心测试覆盖原生认证与目录校验、失败确认、重启后目录过滤、活动/并发归档隔离、
后端替换、客户端确认及过期连接结果隔离。真实 OpenCode v1.19.3 在独立临时数据目录
完成新建、跨连接归档、原生时间确认、幂等重试、重启后隐藏及历史读取验证，无 Prompt。
本机验证不等于 Windows、APK/真机、跨设备加密 E2E 或独立 Remote Web 已验收。

CLI 参数检测修复后，1.19.3 的初始化、新建、目录、原生归档、归档目录核对及独立历史读取
已在隔离目录重新验证。官方 v2 npm 包已改为 `@opencode/cli`，真实
`@opencode/cli-darwin-arm64@2.0.32` 校验 integrity 后在临时目录通过初始化、新建、目录、
42 个模型目录与模型切换、独立历史、重启列表与加载；归档明确不可用。两版均未发送 Prompt。
部分支持/失败/超限与启动中关闭由进程 fixture 覆盖；帮助格式分别覆盖 v1 的 `-h, --help`
与 v2 的 `--help, -h`，不将这些验证描述成 Windows 或加密跨设备验收。

v2 参考：[安装与包名](https://opencode.ai/v2/docs/)、
[ACP 协议与进程](https://opencode.ai/v2/docs/cli/acp/)。v2 ACP 启动内部私有服务，不连接
共享后台服务，也不开放网络端口；其 `session/delete` 是删除，不能代替归档。


## 新增 ACP 后端

仅向 `acp.backends` 添加 command/args 不会自动实现 adapter。当前 gateway 明确识别 Cursor / Antigravity / Pi / OpenCode / Claude，不按可执行文件名称猜测后端。

1. **实现进程 adapter**：参考 [adapter.ts](../../packages/plugin/src/acp/adapter.ts) 的 `start / close / isReady / call / respond / respondError / onInbound / onUnavailable` 契约，在 `acp/adapters/` 实现固定后端 ID、请求关联、通知与退出清理。原生 ACP 可参考 Cursor；其他协议需像 AGY 一样明确适配。
2. **注册 Host 生命周期**：在 [gateway.ts](../../packages/plugin/src/acp/gateway.ts) 接入后端创建、支持列表、后台启动、就绪检测和 reconfigure。关闭时取消启动，迟到初始化不能重新注册；不可用后端不能静默降级。
3. **定义安全契约**：在 [method-policy.ts](../../packages/plugin/src/acp/method-policy.ts)、共享 Protocol 和 [协议](../protocol.md) 同步固定方法、字段、backend capability、工作区/会话 ID 和限额。按连接隔离 stream、transfer 和审批；不扩大 Harness 或 Codex allowlist。
4. **接入工作区与展示**：在 Host 实现 backend 明确的 catalog 和 session scope，Client 只消费 Host 接口。更新 [虚拟 carrier](../../packages/plugin/src/acp/virtual-harness.ts)、Client 类型/就绪判断和 Android 内存投影；不引入 Node 依赖到浏览器，不写 Harness 持久化。
5. **接入可选能力**：历史、图片、模型和只读文件/终端分别声明 capability。工作区工具必须使用 Host 验证的会话根、固定 endpoints 与终端输入权，不能接受任意 Client cwd 或通用文件上传。
6. **验证核心边界**：覆盖 allowlist、后端/会话归属、权限、RPC/事件顺序、启动中关闭和断线恢复；真实跨设备、目标 runtime 和 CLI 验收单独记录。展示、文案、布局不单独新增测试。

新增后端是源码开发工作，不能把未经实现的注册项列成已支持产品。Codex 继续使用独立领域，当前不迁入 ACP gateway。

## 适配器记录

<details>
<summary>Pi、Claude、Hermes 与其他后端的配置和历史验证</summary>

### Pi Agent（Issue #97，实验性）

在 Host 运行 `npm install -g @earendil-works/pi-coding-agent pi-acp`。先通过 `pi` 配置模型与授权并完成本机对话；Remote 默认自动检测并初始化 Pi Agent，成功后开放工作区。未安装或初始化失败时不可用，不影响其他后端；明确设置 `enabled: false` 或关闭 ACP 总开关时不启动。Remote 设置 → Agent 后端可关闭 Pi Agent。默认命令为 `pi-acp`，参数为空；`pi` 本身的 RPC 模式不是 ACP，不能将命令直接替换为 `pi`。

OpenAI 兼容端点通过 Pi 用户目录的 `models.json` 配置 `baseUrl`、`api`（如 `openai-responses`）和模型；密钥使用 Pi 私有凭据、环境变量或私有 credential command，不放入 Remote 配置。参考 [pi-acp 上游说明](https://github.com/svkozak/pi-acp)。

Pi 工作区使用 `pi:cwd:`，会话展示使用 `pi:`，需要 `agent.acp.pi.v1`。Host 通过标准 ACP `session/list` / `session/load` 发现目录、恢复历史，不读取 Client 本机的 Pi 文件。每个活动会话使用独立 wrapper，历史读取另用临时 wrapper，避免上游加载会话时关闭其他会话。Client 断线只释放订阅及归属，运行中的回复继续；恢复后从 Host 重新读取历史。不写 Harness SessionStore 或 Workspace 数据库。每个 Host Pi adapter 最多保留 30 个活动/已加载会话，另保留 catalog 与一个历史读取槽；达到配额显式失败，可在 Host 关闭后端并重新启用以清理进程。历史最多 8 MiB / 10,000 条 ACP 更新，超限报错而非静默截断。

首版文字 Prompt、流式回复、Tool Call、中断与历史恢复通过 ACP 接入；Pi 工具按 Host 用户权限执行，不承诺额外的 Remote 工具审批隔离。模型与 Thinking 选项只来自适配器的实际 catalog，使用现有 `dsh/sessionModels` / `dsh/selectModel`，不向 Harness/Codex 添加端点。Windows、独立 Remote Web、Android 原生及加密跨设备验收需另行完成。

#### Pi 工具审批与历史读取边界

- Pi 默认使用 Host 用户的 OS 权限，**不会自动对每个内置工具请求审批**。若 Host 的 Pi 扩展在 `tool_call` 中等待 `ctx.ui.confirm`，pi-acp 会转成 `session/request_permission`；Remote 仅允许单次允许、拒绝或取消，按本次上游选项 ID 回传，不提供会话级永久授权。普通 Prompt 不会自动为 Pi 安装审批扩展。Pi 扩展 `select` 若把多个选项都编码为 `allow_once`，当前单次审批契约无法安全区分，保持拒绝，不把选择菜单伪装成工具授权。
- 本机真实 Gateway / Pi / 扩展确认链已验证（包括 `gpt-6-sol` 实际发起的 bash 工具调用，两种决定均正常结束回复）：拒绝不执行、允许一次只执行一次；另一连接不能抢答且不消费合法句柄；待审批时断线不放行，消费/断线后的句柄不可重放。这不是加密跨设备或原生 UI 验收。
- 历史从 Host 的有界 transfer 读取，用户/助手文本及工具结果映射为原生事件；工具调用和输出分开，保留失败状态、bash terminal 输出，连续文本 chunk 合并。目录/历史读取失败不能当成成功的空列表或空对话，也不能因此偷偷新建会话；并发读取同一会话历史共用一次请求。
- `pi-acp@0.0.34` 的 `session/load` 不重放原始 thinking、原始消息 ID/时间或完整工具输入。Remote 不读取 Pi 私有文件来绕过协议：使用稳定的投影消息 ID，未知时间记为 `0`，不宣称无损恢复。实时 Pi bash 输出预览最多保留 1,048,576 个字符，超限显式提示通过有界历史重新读取，而不是伪装为完整输出。
- 已用本机真实模型验证 Gateway → ACP Client → Desktop 内存投影的实时 read/bash 输出与 write diff、进程重启后的历史/分页与继续对话；Android 核心接入测试不等于 APK/真机验收。标准 catalog 的 `nextCursor: null` 也作为正常结束处理，不误报空目录或协议异常。

#### 恢复与重配的竞态边界

- Pi 初次 `session/load` 的文本、思考和工具通知属于历史回放，不发布至实时 stream；只合并匹配会话、上游确认的模型/Thinking 配置。load 期间的 callback 直接拒绝，加载成功后才接受 live 通知和审批。
- Android Pi/AGY 打开会话时不复用旧展示缓存作为新订阅的基线；有界历史返回后合并本次订阅期间收到的实时文本、工具及完成 catch-up，不用打开前的 `running` 值覆盖它们。历史失败显式报错；缺少共同 cursor/原始消息 ID 时只做有 ID/工具调用锚点的边界去重，不凭重复短文本猜测消息身份。
- Claude/Pi catalog 以及缓存 cwd 的目录校验绑定当前后端实例；每次异步读取返回后检查实例仍有效。重配、禁用或关闭期间迟到的旧 catalog 结果不得重建 authority，也不得被当成成功的空列表。
- Pi 首次准备 Prompt 的 cwd/load 尚未完成时也可取消；取消后不启动 Prompt，旧准备任务结束不会清除后续重试。已运行的回复仍通过上游确认停止，Client 断线本身不视为取消。Desktop 的 turn/assistant finish 区分正常完成、失败、中断与 token 上限；Android 恢复后端标签时独立校验 Pi/AGY 的可用性。
- 上述回放隔离与恢复竞态由核心状态机测试覆盖，真实本机 Gateway → ACP Client → Desktop 烟测也确认重启后首次继续对话不会重复插入历史工具结果。不代表新增 Android APK、原生真机或加密跨设备验收。

### Claude（Issue #125）

Host 注册后端 ID 为 `claude`，默认关闭，默认命令为 `claude-agent-acp`、参数为空。使用 [Claude ACP adapter](https://github.com/zed-industries/claude-agent-acp)，需用户在 Host 自行安装并完成 Claude 本机授权；Remote 不自动安装、不发起登录，也不发送 Cursor 专属 `cursor_login` 认证。`claude` CLI 本身不是 ACP 服务，不能配置为 `claude acp`。

Host 的 `acp.backends` 可配置 `{ "id": "claude", "enabled": true, "command": "claude-agent-acp", "args": [] }`，也可指定绝对命令路径与 `cwd`。Host 已接通独立 ACP gateway 的初始化、会话、文字 Prompt、中断、上游 catalog 与有界历史恢复，复用连接归属、单次审批和热重配边界；Desktop/Android 已接入 Claude 工作区、历史、文字会话与模型选择，模型与 effort 仅来自上游 catalog 并等待切换确认。工作区前缀为 `claude:cwd:`，会话前缀为 `claude:`；所有投影仅保留内存。支持直接 Files/Terminal 访问，复用 Host 工作区路径隔离与终端权限设置；Claude 图片输入暂不支持；独立 Remote Web、APK/真机及加密跨设备 E2E 仍待验收。

本机真实接入烟测：使用 `@agentclientprotocol/claude-agent-acp@0.91.0` 及已有 OpenAI 兼容 provider 的同一凭据与 `gpt-6-sol`。该端点实测也支持 Anthropic `/v1/messages`（HTTP 200）；不是把 OpenAI Responses 直接传给 Claude SDK，也未增加协议转换代理。仅在测试子进程设置 `ANTHROPIC_API_KEY`、`ANTHROPIC_BASE_URL`（去掉末尾 `/v1`）和 `ANTHROPIC_MODEL`，各默认模型同样映射至该模型；使用隔离临时工作目录与 `CLAUDE_CONFIG_DIR`，不修改已有用户配置。真实 `ClaudeAcpClient` 初始化、新建会话及文字 Prompt 完成，收到一个文本 chunk（2 字符）、`end_turn`；未调用工具或触发权限请求。该结果验证 Claude Agent SDK/ACP 运行时搭配兼容端点，不代表调用的是 Anthropic Claude 模型，也不代表 Remote Gateway/加密传输、工具审批、中断或历史已完成 E2E。

#### 工具审批：真实 Host Gateway 验证

沿用上述 adapter、兼容端点和模型，已在隔离临时目录验证真实 `Write` 工具，经 `AcpRemoteGateway` → per-connection peer stream → `respond` 走完整本机审批链：

- 拒绝：收到上游 `reject_once` 选项（真实 ID 为 `reject`），工具未创建目标文件，回复正常结束。
- 单次允许：映射上游 `allow_once`，只创建预期文件且内容匹配；同一会话下一轮再次调用 `Write` 会重新请求审批，拒绝后第二个文件不存在。
- 对真实待审批句柄，另一连接响应、持久授权 `allow-always`、附带任意 `result` 的越权响应均被拒绝，且不消费有效句柄；合法决定仍可提交，提交后重放被拒绝。

Host 按 `options[].kind` 映射真实 `optionId`，不硬编码拒绝 ID。审批绑定连接、会话、backend 与进程实例；无主、旧实例、歧义选项或未知上游请求 fail closed，不向其他设备广播。自动化核心回归另覆盖断线、后端重配、请求字段伪造等边界。

这是本机真实 ACP/Gateway 工具审批验收，不是加密跨设备或 Desktop/Android 原生 UI 验收。仅测试临时文件写入，不新增 Remote 文件写入 RPC、通用上传或 Harness/Codex allowlist。

#### 中断与历史恢复：真实 Host Gateway 验证

Claude 会话与目录来自上游标准 `session/list`；无效 envelope、异常/循环 cursor 或超过 100 页仍未完成的分页显式失败，合法空列表保持为空。Host 对其 cwd 执行 realpath/目录校验，`session/load` 不接受 Client 自报 cwd。未知会话历史失败前不预占会话所有权。历史通过独立临时 adapter 的 `session/load` replay 获取，再转换为文本、推理和工具调用/结果事件，不读取 Claude 私有 transcript。每次最多 8 MiB / 10,000 更新，超限或上游错误显式失败；历史请求不参与工具审批，遇到请求直接拒绝/取消。同一 Host 最多保留 30 个 live/loading Session、一个 history reader；同一已加载 Session 重复 load 本地短路，不重放污染 live stream。未知时间用 `0` 和稳定投影 ID，不宣称恢复上游未提供的原始时间/消息 ID。

沿用现有端点与 `gpt-6-sol` 的真实验证已通过：

- 上游 catalog 发现原会话与 cwd；Host history 恢复用户/助手消息及先前的随机标记。真实 `Bash printf` 的工具输出也在独立 `tool/result` 历史事件中恢复，不把用户 Prompt 中的同名文本误当成工具输出。
- 待审批 `Write` 中断返回 `cancelled`，旧审批句柄失效，文件未创建；其他连接不能取消所属会话。
- 前台 `Bash sleep 45` 运行期间读取独立 history，原 turn 保持运行；随后取消，返回上游 `cancelled`。安全工具可能无需审批，因此中断测试按工具开始事件触发，不等待权限请求。
- 关闭并重新创建整个 Gateway/adapter 后，重新从 catalog 恢复 cwd、load/history 并继续对话，模型准确记住之前的随机标记；不重放原 Prompt 或工具操作。

上述为本机真实 SDK/Host Gateway 验证，不等于客户端重连 UI、Windows、APK/真机或加密跨设备 E2E。

### Hermes Agent（Nous Research）

Host 注册后端 ID 为 `hermes`，默认**关闭**（未安装 Hermes 的 Host 不会被触发拉起），默认命令 `hermes`、参数 `["acp"]`。

Hermes 自带标准 ACP 服务端（`hermes acp`，另有 `hermes-acp` 兼容入口），因此不需要额外的 adapter 或协议转换：

```yaml
acp:
  backends:
    - id: hermes
      enabled: true
      command: hermes   # 或 hermes-acp（此时 args 留空）
      args: [acp]
```

- 认证：Hermes 使用 Host 本机已有的 provider 与密钥配置，不向 Client 发起登录；Remote 只在初始化时发送 `initialize`，不发送 `authenticate`。
- 目录与会话：`session/list` 按 cwd 列出 Hermes 已持久化的会话（标题、更新时间），`session/load` 在响应前回放历史。
- 历史：由独立进程读取并转换为原生事件，模型来源标记为 `hermes`，不写入 Harness SessionStore。
- 模型：`session/new`（或 `session/load`）返回的 `models.availableModels` 即 Host 上的 Hermes 模型清单，切换走标准 `session/set_model`。
- 审批：Hermes 自己的审批策略决定何时请求确认，危险终端操作会通过 `session/request_permission` 交给 Client 单次允许/拒绝。
- 图片：支持多模态图片 Prompt，图片作为标准 ACP `image` 内容块随文本一起透传至 `hermes acp`，规格与 AGY 一致（PNG / JPEG / WebP / GIF，单张最多 8 MiB、边长不超过 8192、像素不超过 4000 万，每条消息最多 4 张）。与 AGY 不同，Hermes 直接内联 base64，不写 Host tmp 缓存，因此不存在缓存过期问题。
- 限制：与 Claude 一样不开放 ACP workspace 文件/终端工具入口。

真实验收记录：本机 Host Gateway → `hermes acp` 已完成工作区列举、会话新建、流式回复（`agent_message_chunk`）、工具执行（`terminal` 输出回传）与历史回放。图片 Prompt 的透传与附件回读目前由核心测试（adapter 透传、虚拟会话与附件读取）覆盖，尚未在真实 Host Gateway → `hermes acp` 上做图片验收。

## 启用已有后端

1. 在 Host 安装对应 CLI，完成其本机授权，并确认命令能运行：Cursor 使用 `agent`，AGY 使用 `agy`，Codex 使用 `codex`。
2. 打开 Host 的 **Remote 设置 → Agent 后端**，检测对应命令；需要时设置绝对命令路径。
3. 开启所需后端并保存。配置热生效，仅更新变化的后端，无需重启整个 DSH；CLI 可发现不代表已登录或协议就绪。
4. 在 Client 登录同账号，选择在线 Host，再选择已就绪的后端工作区。Desktop 与 Android 使用现有工作区/会话界面。

Codex 默认开启，Cursor 默认关闭；AGY 以 Host 配置为准。未就绪的后端不能自动替换为其他后端。
工作目录须在 Host 上已存在；Codex 新增 Project 仅注册真实目录，不创建目录或写入 Harness 存储。

| 后端 | Host 接入 | 使用范围 |
| --- | --- | --- |
| Cursor | `agent acp` stdio，每个会话独立进程 | 文字 Prompt、流式回复、中断、单次审批、真实模型选择 |
| Claude | `claude-agent-acp` stdio | 工作区/历史、文字、流式工具、中断、单次审批、模型/effort |
| OpenCode | `opencode acp` stdio | 工作区/历史、文字、流式回复、中断、模型/effort |
| AGY | `agy --input-format stream-json --output-format stream-json` adapter | 工作区/历史、文字与受限图片、流式回复、模型选择 |
| Pi Agent | `pi-acp` stdio（内部启动 `pi --mode rpc`） | 工作区/历史、文字、流式工具、中断、模型/Thinking |
| Hermes | `hermes acp` stdio（Hermes Agent 自带 ACP 服务端） | 工作区/历史、文字与多模态图片、流式思考与工具、中断、单次审批、模型选择 |
| Codex | `codex app-server` stdio | Project/Thread、历史、文字/图片、模型/权限、中断与审批 |

图片规格对 AGY 与 Hermes 相同：每张最多 8 MiB、每条消息最多 4 张（合计不超过 32 MiB），支持 PNG / JPEG / WebP / GIF，单边不超过 8192 像素且不超过 4000 万像素。AGY 将图片写入 Host 专用私有 tmp 缓存，保留 24 小时，系统提前清理 tmp 后图片可能不可用；Hermes 以 base64 内联透传，不写 tmp 缓存。
工具可用性以 Host capability 和会话 scope 为准。最新工具、AGY 加密跨设备链路、Windows、APK/真机与长期稳定性仍有待验证项，见 [TODO](../../TODO.md)。

</details>

Codex 使用[独立 App Server 数据面](codex-remote.md)。Claude 与 Hermes 的文件和终端入口受工作区、连接归属和终端开关约束。

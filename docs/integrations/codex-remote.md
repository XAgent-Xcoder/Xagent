# Codex Remote 技术说明

本文记录 Codex Remote 的实现边界、配置方式和当前验证状态。用户入口请看根
[README](../../README.md)；线协议和安全约束以 [Remote Protocol v1](../protocol.md) 为准。

## 定位

Codex Remote 是现有 Remote Plugin 内的实验性可选领域，不是独立插件，也不是 Server runtime。
它复用 Remote 已有的账号授权、Host 选择、端到端加密连接和客户端入口，让用户在远端设备上打开
Host 上的 Codex 项目。

Remote 只做展示和操作转发。Codex 的 Thread、Turn、History、运行状态和审批状态继续由 Codex
App Server 管理；Remote 不导入、不复制，也不另建一套 Codex 数据库。

## 用户界面

连接 Host 后，Remote 工作区选择器可以展示 Codex 工作区。用户选择后继续使用现有 Harness 或
Android 会话界面：

- Desktop 复用 Harness 原生 Workspace、Session、Conversation、Composer、工具卡片和审批控件。
- Android 复用移动端已有 Workspace、Session、Chat、模型、权限、图片、停止和审批控件。
- Desktop Remote 选择器和 Android Workspace 页面都可选择 Host 上的真实目录并新增 Codex 项目。
- 不增加独立 Codex 页面、本地模式入口或第二套 Thread 导航。

虚拟 Workspace 和 Session 只存在于内存展示层。退出 Codex 模式、切换 Host 或断开连接时，对应
展示状态、订阅和审批状态都必须销毁。

## Workspace 来源

可见 Workspace 优先来自 Codex App Server 的 `project/list`。当该接口不可用或没有可用根目录时，
Host 可以使用 `thread/list` 已返回的绝对 `cwd` 精确生成只读后备 Workspace。

新增 Workspace 通过固定白名单中的 `project/create` 写入 Codex 项目目录。Host 只接受单个现存绝对
目录，并在调用 App Server 前执行 `realpath` 和目录类型校验；成功后 Client 重新读取 `project/list`，
不会把项目写入 DSH Workspace 存储。后备 Workspace 不支持此创建流程。

新建 Thread 的目录只能来自上述 authority root 内的真实子目录。Host 必须同时执行词法路径校验和
`realpath` 校验，拒绝 `..`、符号链接逃逸和 Client 自报的越界路径，也不得推测共同父目录。

## 数据映射

Desktop 端会把 Codex Thread 映射成临时 DSH Session，把 History 和实时 frame 映射成原生 Session
事件。Android 端直接消费同一 Codex 领域，并只在移动端内存中生成展示投影。

实时投影覆盖 assistant、reasoning、plan、命令输出、文件输出、文件变更摘要、MCP progress、
Thread 状态和模型切换。Web Search、Subagent、Image、Compaction 和 Review Mode 复用原生工具卡片。
大段实时工具输出只保留有界内存窗口；文件 patch 只传递路径和变更类型，不把原始 diff 写成
Workspace 文件内容。

History 由 Host 按 DSH 消息边界分页后再传输。Client 只在当前可见 Thread 的标题、预览、目录和
标识中做本地搜索。

## 操作与权限

Project create、Thread create、rename、archive、restore、prompt、interrupt 和 approval 操作都必须路由回 Codex App Server
的固定白名单方法。Remote 不能通过反射、任意 method name、process/config 入口或通用文件系统协议
扩权。

Web 与 Desktop Remote 的审批模式按 Thread 显示 Host 已确认的设置。尚未获知时显示沿用 Host
设置，不把 `workspace-write` 误报为已有会话的当前值。显式切换需 Host 成功确认，并同步观察者；
普通发送和 fork 不重放缓存的 preset，新 Thread 使用 `workspace-write`。纯查看只读取 Host 的
内存快照，不恢复会话；Host 重启后，尚未再次获知的模式回到未知状态。

Codex 支持文本 Prompt，以及 Desktop 剪贴板粘贴或 Android 系统图片选择器提供的 PNG、JPEG、WebP、
GIF 图片 Prompt。图片走受限的加密分块传输；通用文件附件、外部 URL、Host path 直接引用和目录写入
不开放。

权限遵循 Remote 原有 Host 边界：同账号 membership、Host identity 固定、Noise 安全通道、自适应
传输和连接隔离都必须继续成立。虚拟 Workspace/Session 不得写入 DSH SessionStore、Workspace 存储、
Harness 日志或第二份 Codex 数据存储。

## 配置

Codex 默认开启，可在 DeepSeek Remote 设置卡片中关闭，修改后需要重启 DSH。

```yaml
ds-harness-remote:
  codex:
    enabled: false
    binary: codex
```

`binary` 必须指向支持 `codex app-server` 的 Codex CLI。在 macOS 保持默认 `codex` 时，Plugin 会先
尝试当前 ChatGPT App 内置的 Codex，再回退到 `PATH`；显式配置的 binary 始终原样使用。

已有安装若仍使用旧的 `dsh-remote` 设置命名空间，Plugin 会一次性复制到 `ds-harness-remote`，同时
保留旧配置作为回退。

## 当前验证状态

Codex Remote 已完成 Desktop 跨机、Android 真机、Web → Host、多客户端观察、大 History、Prompt、
approval、interrupt 和图片分块的真实设备验证，但仍以实验功能发布。后续恢复策略、跨平台矩阵和
长期稳定性以 [TODO](../../TODO.md) 为准；不应把 TODO 中的目标能力描述为已完成。

## 会话投影细节

更新时间：2026-10-08。文件名保留既有引用；本文描述当前设计，不再作为从零实现的任务提示词。

### 1. 定位与入口

CodeX 保留在 Remote Plugin 的 `packages/plugin/src/codex/` 独立领域，Host 使用 stdio App Server，Remote 使用 `codex.app.*`。
Desktop 通过临时 Typert carrier 复用原生 Workspace / Session / Conversation / Composer；Android 直接消费同一领域并在内存中投影。
VS Code 当前不增加 CodeX 会话入口。完整 Remote Web runtime 仍在独立 Server 仓库；本仓库最小 Server 只转发加密数据。

用户从 Remote Host 的工作区选择器进入 CodeX Project / Workspace，可选择既有目录或注册 Host 现存目录。
CodeX 默认开启，可在 Host 后端设置中关闭；capability 与 `workspaceTypes.available` 同时成立才进入工作区。
命令可发现不代表 App Server 已登录或就绪。

### 2. 数据所有权与 authority

App Server 保存 Project、Thread、Turn、Item、History、运行与审批状态；Client 仅维护临时映射和 stream。
不得写 DSH SessionStore、Workspace 数据库、Harness 日志或自建展示数据库，不读取 `~/.codex` 私有 JSONL/SQLite。

Workspace 优先由 `project/list` 得到；缺少可用根目录才使用 App Server `thread/list` 已返回的绝对 cwd 精确回退。
不推测共同父目录，不接受 Client 自报路径作为 authority。
`project/create` 仅接受 Host 已存在的单个绝对目录，Host 执行 realpath 和目录校验，App Server 返回新 Project 后才扩展 authority。
新 Thread 可使用 authority 根内经词法路径和 realpath 双重验证的真实子目录；带 threadId 的调用也校验 Thread 归属。

Workspace ID 使用 `codex-workspace:project:` 前缀，Session ID 使用 `codex:<threadId>`。
ID 只是映射，不能单独授权访问路径、Thread 或文件。

### 3. 数据流

```text
Desktop 原生 UI / Android Workspace、Session、Chat
  -> Client 内存展示投影
  -> CodexRemoteClient
  -> membership + pinned identity + Noise channel
  -> 每连接 Codex bridge 与固定 allowlist
  -> Host stdio Codex App Server
```

Desktop 虚拟 carrier 只实现 UI 需要的固定 endpoint；未知方法拒绝，不能回落到 Host 本地 Harness Session。
各版本 carrier 和 Session V3 兼容以[兼容说明](../archive/distribution.md#历史兼容矩阵)和源码为准。

### 4. 方法与原生操作

| UI 动作 | App Server 操作 |
| --- | --- |
| Project 列表 / 注册 | `project/list` / `project/create` |
| 新会话 / 打开历史 | `thread/start` / `thread/read` |
| Fork / Rename / Archive | `thread/fork` / `thread/name/set` / `thread/archive` |
| 发送 Prompt | `thread/resume` 后 `turn/start` |
| 运行中调整 | `turn/steer`，校验 expectedTurnId |
| 停止 | `turn/interrupt` |
| 审批 | Host `codex.app.respond`，单次允许或拒绝 |

打开历史不自动 resume；发送前恢复相应 Thread。账户、模型、unsubscribe/unarchive 等操作仍受编译期 allowlist 限制，
完整 schema 与限额见[协议](../protocol.md)及 `codex/method-policy.ts`。
禁止 raw App Server 代理、`command/*`、`process/*`、任意 config、Thread 删除/注入和远程 API Key 登录。

图片以受限 base64 input 经 CodeX transfer 传递，在 Host 转为 App Server data URL；不接收通用附件、外部 URL 或任意 Host path。
权限控件显示 Host 确认的会话策略，未知时标明沿用 Host 设置；切换确认后生效。

### 5. History 与实时事件

打开 Session 从 `thread/read(includeTurns: true)` 取得 baseline，按 Turn/Item 顺序生成原生展示事件。

| CodeX 数据 | 原生展示 |
| --- | --- |
| Turn 开始/结束 | turn start/end |
| User / Agent message | user/assistant message |
| Assistant / reasoning delta | 原生 chunk 和 reasoning |
| Plan | todo/write 与计划展示 |
| Command / MCP / tool / file change | tool call/result 与受限摘要 |
| Output delta / progress | 同一 tool result 的有界累计更新 |
| Thread / model 状态 | session status 与模型选择投影 |
| 未识别 Item | 安全忽略，不透传任意原始对象 |

snapshot 保持 header/cursor/records/hasMore 和事件顺序；实时流处理开始、delta、完成、状态与审批。
大 History 走有界 transfer，断线后新的持久化 baseline 替换临时 live 状态，不重放 mutation 或建立永久 replay buffer。

### 6. CodeX Files / Terminal

当前 CodeX 会话已接入受限工作区工具。`codex-workspace-bridge.ts` 由 Host 将 `codex:<threadId>` 解析为 Thread cwd，
独立创建文件 scope 和终端上下文；不把 CodeX ID 当作 Harness agent，也不扩大 App Server allowlist。
路径规范化、realpath、符号链接、尺寸与会话有效性校验和 Harness 工具一致，不能越过该 Thread cwd。

只读文件使用固定 `workspaceFiles/*` 语义。终端使用官方 `terminal/*` shape、快照、controllerId、follow/retain 与单调输出序号，
遵循 Host 开关、设备归属与连接输入权。CodeX / ACP 共用 `RemoteTerminalController`，通过 Host subprocess
探测默认 shell 与可选 shell，使用交互参数；有 PTY 时启用官方进程范围管理和可用的 shell activity。
Host xterm headless 保存有界屏幕并序列化重连快照，不再回放原始日志。重复创建幂等，断线释放输入权但保留进程；
后端重配或 Host 关闭等待清理，启动中关闭也回收迟到进程。两小时无持有者且持续明确 idle 才自动回收，unknown/busy 不回收。
无 subprocess 的兼容 pipe 不支持 PTY resize 或终端 job control。
这是受控会话工具入口，不能成为 raw App Server shell/command 或通用 filesystem RPC。

### 7. 生命周期与验证

切换领域/Host、退出 Remote、撤销、断线或关闭 CodeX 时清理对应内存载体、stream、pending waiter 和审批句柄。
Host 配置热更新只重启变化后端；其他后端保留。工具和审批按认证连接隔离，未知连接、identity mismatch、越权 root 和迟到回复拒绝。
日志不包含 token、私钥、Prompt、历史、源码或工具输出。

核心验证保护 authority、allowlist、History/live 顺序、RPC、审批、恢复和文件/终端隔离；纯展示不新增测试。
已有 CodeX Desktop/Android 主链路验收不等于 Project 新建、最新工具、Windows 与长连接全部通过。
剩余验收见[TODO](../../TODO.md)，使用与边界见[CodeX 技术说明](codex-remote.md)，实现约束见 [AGENTS](../../AGENTS.md)。

# Xagent 研发与交付

[Agent 操作规则](../AGENTS.md) · [外部贡献](../CONTRIBUTING.md) · [任务台账](../TODO.md) · [归档](../DONE.md)

## 任务如何流转

TODO 只列编号、主题、下一步和详情链接。进度、负责人、关联编号、验收条件与证据只在链接目标更新。小任务复用专题或任务详情中的一个章节，复杂需求才独立成文。五阶段状态保留在详情。跨仓任务由主仓汇总依赖，各端只对本端结果负责。关闭时移除索引行，DONE 记录结论并保留详情链接。已确认的场景不重复催验。

用 Markdown 管理。跨端需求由主仓分配 FEAT 编号。任务 TASK、缺陷 BUG、版本 REL 可关联父需求；独立仓库附平台前缀避免撞号。简单变更一条记录即可。编号不回收。

1. 分析需求，记录用户场景、相关模块、已证实的原因和待验证假设。查找相同模块的待验收项，触发关联提醒。
2. 确定验收条件与负责人。低风险改动直接处理，普通功能简述方案，涉及共同契约、权限、持久数据或核心架构时先确认方案。登记阻塞原因与解除条件。
3. 单 Agent 的小改动可直接在 main 做。大改动或多 Agent 并行时各用独立分支，工作目录有交叉时用不同 worktree。范围拿不准先问用户。开发前核对基线，交接记录基线、修改范围和依赖。提交前复核差异。中文提交，推送和合并分别遵循授权。
4. 开发者自行审查，按[测试范围](#自动化测试范围)选择验证。报告命令、目标环境、结果和未覆盖场景。失败时保留复现条件，修复后重新跑关联回归。
5. 按下表独立更新状态。若先发布测试版本再真机验收，保留待验收项。版本记录关联任务、提交、产物、已知风险和回滚点。上线后按安装、升级、核心路径验证。

| 维度 | 状态示例 | 通过依据 |
| --- | --- | --- |
| 开发 | 待分析、方案已定、进行中、已完成 | 实现位置、差异、自检记录 |
| 测试 | 未测、部分通过、失败、通过 | 场景和实际结果，区分自动化、隔离环境、联调 |
| 验收 | 待验收、未通过、通过 | 指定平台、步骤、预期与观察结果 |
| 发布 | 待发布、已打标签、已发布、已部署、已回滚 | 分模块记录标签、附件、商店版本或部署证据 |
| 上线验证 | 待验证、失败、通过 | 实际加载版本及发布后回归结果 |

未知写“未核实”。不适用注明原因。标签无法证明远程附件可下载，推送无法证明线上已更新。验收失败关联 BUG，记录影响范围与复验条件。所有适用项通过后转入 DONE；取消需记录决定与原因，不计入通过。

## 交接模板

- 编号、目标、优先级、模块与路径、负责人、最近进展日期
- 已确认事实、未决假设、选定方案、兼容性与恢复办法
- 五项状态与证据、关联提交或版本、依赖和阻塞
- 下一步操作、预期结果、仍需谁在什么设备上确认

## 三仓协作

各仓库独立维护 README、平台路线图、AGENTS、台账、测试和发布。主仓维护系统路线图与公共契约。平台文档保留可独立执行的本地规则；引用共享接口时记录适用版本或固定提交。每次跨端改动按 Host、Server、iOS、Android 记录影响、旧端降级、顺序及验证。未核对的平台标记未知。

## 文档维护

先查[文档目录](README.md)。同一问题只保留一份现行答案，按下表选位置。新增章节足以说明时不另建文件。只有读者、维护周期或接口边界独立且现有章节难以承载时才拆分，同步更新导航和引用。

| 要记录的内容 | 维护位置 |
| --- | --- |
| 计划与范围 | [路线图](roadmap.md) |
| 开发进展、复现、验收与交接 | [TODO 索引](../TODO.md)所链接的详情，关闭后移至 [DONE](../DONE.md) |
| 当前系统行为与接口 | [架构](architecture.md)及对应协议章节 |
| 发布步骤和用户可见变化 | [发布指南](plugin-release.md)和[版本记录](CHANGELOG.md) |



用户入口随产品行为更新，协议与类型同改，版本差异写入[变更记录](CHANGELOG.md)。设计注明草案、采用、替代或归档，分别说明实现和验收。重大取舍记录场景、备选、决定与影响。保留一处有效说明，其他页面链接引用。移动文档时检查相对链接、图片、历史入口和脚本依赖。历史资料按[归档索引](archive/README.md)查找。

## 工程约束

### 远程文件、终端与 Codex 独立数据面

- 按用户 2026-09-20 授权，支持官方原生文件树/只读预览、默认开启且可在详细 Remote 设置中关闭的 `terminal.enabled` 交互终端，以及 `loopback.ports` 明确授权的 HTTP/WebSocket 预览。文件通过官方 `workspaceFiles`/`officeToPdf` 或已有 dsh-file-viewer provider 读取，除既有 2026-10-18 workspace upload 与 2026-10-21 workspace/create 目录创建授权外，禁止新增直接 filesystem 写入、远程桌面或通用 Harness tool RPC。终端以 Host 用户权限运行，独立于 Agent 审批；按设备固定终端归属与连接输入权，断线不重放输入。loopback Host 只出站连接 `127.0.0.1` 白名单端口；Desktop Client 可监听随机本机端口承载独立预览 origin，禁止监听公网、任意目标、CONNECT 和通用 TCP 转发。
- Harness v0.1.1 rc.2 ApiProxy 已移除；v0.1.2 alpha.1–rc.1 与 v0.1.5 rc.1 / v0.1.6 alpha.1 Session V3 业务层只使用官方 `TypertGateway` Remote carrier；原生侧栏使用官方 `workspaceFiles` / `officeToPdf` / `terminal` 固定 allowlist；保留 dsh-file-viewer provider 通道。除下文的 CodeX 内存展示载体外，禁止增加 session/agent/workspace/permission adapter、另一套 Harness wire format 或通用文件系统协议。
- Codex 支持必须保留在现有 Remote Plugin 内，并作为 `packages/plugin/src/codex/` 独立业务领域实现；默认开启且可在设置中关闭，使用独立 capability/RPC/event/state。允许 Client Plugin 以临时 Typert 载体复用 DSH 原生 UI，也允许 Android 直接消费同一 `codex.app.*` 并只在内存中投影其移动端 Workspace/Session/Chat；两者都禁止写入 DSH SessionStore、Workspace 数据库或 Harness 日志。远端只允许编译期固定 App Server allowlist；Workspace authority 优先来自 CodeX App Server 的 `project/list`，该接口不可用或无可用根目录时才可回退到 App Server 已通过 `thread/list` 返回的绝对 `cwd`。`project/create` 只可注册 Host 上已存在的单个绝对目录，Host 必须执行 `realpath` 并确认目标是目录，且上游返回的新 Project 才能扩展 authority。新 Thread 还可使用这些 authority 根内经过词法路径与 `realpath` 双重校验的真实子目录，禁止推测共同父目录或越界接受 Client 自报路径。

上述 Codex 约束适用于独立 App Server 数据面。托管会话另见[存储约束](../packages/plugin/src/managed-session-store/README.md)。

### 自动化测试范围

用户要求非核心功能不写 Test。测试预算只用于：

- Protocol 编解码、版本和 schema
- 身份、加密、篡改和重放
- Account authorization、Host registration code、Control handshake、Relay authorization
- RPC correlation、权限 fail-closed、ApiProxy/Typert Remote endpoint allowlist、事件顺序和恢复
- Transport fallback/reconnect 等核心状态机

纯展示 UI、普通文案、静态说明、非关键脚本和样式调整不单独增加测试。

新增或保留测试应能说明所保护的核心协议、安全边界或状态转换。同一共享实现的同一输入
只在所属 package 测一次；Client 测试应覆盖其独有的接入与恢复行为，不复制共享包的完整
schema/fixture 用例。跨端 conformance 必须在真实目标 runtime 运行；在 Node 中重复运行
共享协议代码不计为 Android 原生验证。禁止用源码字符串、组件布局、图标、配色、文案或
自定义快捷提示的增删改断言扩充自动化测试；这些改动以类型检查和必要的人工烟测验证。
同一契约、同一状态转换的输入变体优先使用命名场景矩阵，避免每行单独注册测试。
场景之间必须复用原有 setup/teardown，保持 mock、计时器和临时资源隔离；失败需要报告
具体场景，并继续执行同组其他场景。测试数量指注册的契约测试数，不代表边界输入数。
不要为凑数量把互不相关的核心断言塞进一个测试，也不要通过 skip/exclude 隐藏测试。

## 协议变更核对

对照[通信协议](protocol.md)、共享类型、运行时校验和各端实现。已有样例仅覆盖特定场景，平台验收另行记录。早期差距见[历史台账](archive/legacy-tasks.md)。

### 对齐范围

- hello/hello.ack 的版本拒绝、capability 协商与 limits。
- Account authorization、Host 注册码、设备注册/刷新与 Browser 授权交换。
- Connect、Noise 握手 forwarding、Relay、Signaling、Error 和关闭状态。
- Harness Typert tunnel、事件及有界 transfer。
- CodeX / ACP 独立 RPC、stream、transfer、capability 和工作区类型。
- 原生只读文件、终端输入权、loopback 固定目标限制，以及各领域工具 scope。

不复制 Harness 官方业务对象的完整 schema，不新增另一套 Session / Message / Permission wire format。
本仓库最小 Server 复用规定的子集；完整 Server / Remote Web runtime 仍由独立仓库维护。

### 变更流程

1. 对照协议章节、共享 schema 和消费端列出具体差异。
2. 明确字段的必需性、未知字段策略、版本兼容、capability 与限额。
3. 同步更新协议、共享类型和实际 Host/Client 接入；新增字段采用可验证的加法兼容。
4. 为核心安全边界补正反场景；同一契约的变体用命名场景矩阵，共享 hooks，失败后报告具体场景并继续同组其他场景。
5. 将可跨仓库复用的场景保存在 `fixtures/protocol/v1`；不使用生产账号、真实凭据或用户数据。
6. 在消费端检查其独有的接入、状态与恢复行为；跨端 conformance 在真实目标 runtime 执行。

### 验证入口

- `packages/protocol/tests/conformance-fixtures.test.ts` 按操作及 Control frame 类型组织 fixtures。
- `fixtures/crypto/v1/noise-ik.json` 与 Crypto 测试验证确定性 Noise vector。
- Plugin、client-core 与 transport 测试分别覆盖 allowlist、关联、权限、隔离与恢复。
- 最小 Server 测试覆盖其授权、Control 和 Relay 子集；不代表完整 Server 或部署 E2E。

数量以当前 CI 为准，不因矩阵合并减少边界场景，不通过 skip/exclude 隐藏失败。
单纯源码字符串、布局、图标、配色、文案不属于协议测试预算。

### 完成标准

每项差异有文档/schema/消费端一致的证据，非法版本、字段、尺寸、counter、scope 与权限均 fail closed。
fixtures 可离线、隔离地执行；跨仓库合同和真实 runtime 的验收分别记录。
共享类型/生产构建、核心测试与 Bundle 校验通过后，仍需明确未覆盖的平台和部署边界。

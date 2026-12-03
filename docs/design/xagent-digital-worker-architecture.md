# Xagent 数字员工方向：架构笔记

> [!NOTE]
> 讨论记录，不是实施计划。当前共识：**IM 暂不接入**，**暂不排期**。外部项目信息来自网上检索，未读源码，引用前需核实许可证与实现细节。

## 1. 对标与定位

| | QoderWake（阿里） | WorkBuddy（腾讯） | Xagent 现状 |
|---|---|---|---|
| 形态 | 有身份、岗位、权限的「数字员工」，团队协作 | 桌面 Agent 工作台 + 远程助理 | 手机/浏览器 E2E 远程控制电脑上的编码 Agent |
| 核心能力 | 多触发、长流程、记忆、多岗位协同、高危审批 | 产出文件、远程下指令、桌面接管 | 安全连接、多端客户端、多 harness 适配、Host 常驻与进程保护、推送 |

Xagent 已有最难的底座，缺的是「员工化」那一层。建议先做**个人数字助理**，再演进到**团队数字员工**。

## 2. 总体架构：本地优先

```mermaid
flowchart LR
  C["客户端 App / Web / 桌面<br/>视图：运行记录、审批、发指令"] -->|"E2E"| S
  S["Server（薄）<br/>账号 · 信令 · Relay · 推送 · Webhook 入口<br/>不碰明文、不存业务状态"] -->|"E2E"| H
  H["Host 守护进程（大脑）<br/>状态 · 调度 · 策略 · 记忆 · 事件日志"] --> E["Harness<br/>Claude Code / Codex / DSH / ACP"]
```

- Host 拥有全部状态与执行权；云端常驻 = 在云上再跑一个 Host，架构不分叉。
- Host 内部按「核心领域 + 接口 + 适配器」分层，核心不依赖 DSH、网络或具体模型。
- **事件日志（追加写）是唯一事实来源**：崩溃续跑、客户端按游标补拉、审计、推送都订阅它；也在应用层解决了传输层不宜做的事件重放。
- 存储用 SQLite（Node 24 自带 `node:sqlite`）；原子写 JSON 保留给配置和凭据。
- 每个 Agent 独立进程，并发改同一仓库时用 git worktree 隔离。
- **不自研 Agent 内核**：思考和工具循环交给各 harness，xagent 只做编排。
- 长期方向：抽出不依赖 DSH 的 headless 守护进程，DSH 插件退化为一种宿主外壳。

## 3. xagent 是管理 harness 的中间层

### 角色与工作区分两层

| 概念 | 内容 | 类比 |
|---|---|---|
| **角色（Role）** | 提示词、skills、用哪个 harness、模型、权限策略、预算 | 岗位说明书（模板） |
| **工作区（Workspace）** | 角色 + 具体项目目录或 worktree + 独立记忆 + 会话历史 + 触发器 | 坐在某个工位上的员工 |

### 中立定义，启动时转换

xagent 保存与 harness 无关的角色定义，启动工作区时由适配器转换成原生配置：
- CC：`CLAUDE.md`、`.claude/skills`、`.claude/agents`，再加启动参数；
- Codex：`AGENTS.md`、skills 目录，再加 approval / sandbox 配置。

每个角色保留「harness 专属配置」直通口，不强行抹平各家差异。

### 权限必须由 xagent 自己执行

harness 跑起来后，工具调用发生在它自己的进程里。xagent 能控制的只有三处：
1. **harness 审批钩子**：CC 的 PreToolUse hook / `canUseTool`、Codex 的审批请求、ACP 的 `session/request_permission`；
2. **启动参数与沙箱**：工作目录、只读、网络开关、只注入该角色需要的凭据；
3. **操作系统隔离**：容器、独立用户、worktree。

## 4. 三层分工

```mermaid
flowchart TB
  T["任务层：谁来做、做什么、成果怎么验收<br/>岗位 · 汇报线 · 任务拆分与分派 · 任务级预算 · 成果验收与打回<br/>参考 Paperclip"]
  P["操作治理层：执行中每一步能不能做<br/>统一事件 · ALLOW / DENY / ASK 裁决 · 操作级预算 · 实时审批<br/>参考 Omnigent 策略管道"]
  X["执行层：harness 生命周期<br/>启动 · 监管 · 崩溃恢复 · 空闲回收 · worktree<br/>已有：从 Orca 提取的 managed-agents"]
  T --> P --> X
```

「审核」有两种，分属两层：
- **成果验收**（任务做完后谁验收、不合格打回给谁）在任务层，对应 Paperclip。
- **操作审批**（执行中每步操作前实时裁决）在操作治理层，对应 Omnigent。

类比：Paperclip 是经理（派活、定预算、验收），Omnigent 是门禁和财务审批（每次操作当场判定）。

## 5. 参考项目

| 项目 | 定位 | 用法 |
|---|---|---|
| **Paperclip**（`paperclipai/paperclip`，MIT） | 位于各家 harness 之上的组织与任务控制面，有公司模板库 `paperclipai/companies` | 重点研究任务层的数据模型；它以服务端为中心，与本地优先、E2E 的设计不同 |
| **Omnigent** | 统一编排多种 harness 的「元 harness」，带可组合的策略治理 | 只借鉴策略裁决的思路，不引入 Python 运行时 |
| **Orca** | 多 Agent 会话与 worktree 管理 | 已提取为执行层 |
| **Vibe Kanban**（Apache-2.0） | 看板调度多个编码 Agent，每个任务一个 worktree | 参考任务流程与 worktree 生命周期 |
| **Happy**（`slopus/happy`，MIT） | 手机远程控制 CC / Codex，E2E 加密 | 与现有远程功能正面竞品 |
| **ACP** | harness 接入协议 | 适配器层优先走 ACP，CC 和 Codex 再加原生增强 |

不把 CrewAI、LangGraph、MS Agent Framework、Docker cagent 当中间层用：它们都自己跑模型循环。只借鉴它们的角色定义格式。

## 6. 角色设计参考

- **直接采用的标准**：Agent Skills（`SKILL.md`，Linux 基金会旗下的 Agentic AI Foundation 维护）；`AGENTS.md`；CC subagents（`.claude/agents/*.md`）作为转换目标。
- **人设结构**：OpenClaw 工作区文件（`SOUL.md` / `IDENTITY.md` / `AGENTS.md` / `USER.md` / `MEMORY.md` + `memory/`）；CrewAI 的 role / goal / backstory；MetaGPT 按 SOP 定义岗位；cagent YAML 的字段（模型、工具集、子 Agent、交接）。
- **内容库**：`msitarzewski/agency-agents`、`paperclipai/companies`。

示意结构：

```text
roles/backend-dev/
├── role.yaml        # harness、模型、权限、预算、触发器、harness 专属配置
├── IDENTITY.md      # 名字、岗位
├── SOUL.md          # 工作风格、红线
├── AGENTS.md        # 操作手册、何时请示
└── skills/          # 标准 SKILL.md
workspaces/backend-dev@projectA/
├── MEMORY.md, memory/
└── → 项目目录或 worktree
```

## 7. 评估：Omnigent 式策略管道

**结论**：方向正确，值得借鉴，但不是核心壁垒，优先级随无人值守程度上升。

- **可借鉴**：先把事件归一化，再交给与 harness 无关的确定性裁决；DENY 优先、ASK 其次；每个会话独立计数；纯 TypeScript，体量小。
- **难点在覆盖率，不在裁决逻辑**：
  - Codex 当前是 `on-request` + `workspace-write`，工作区内的普通命令和改文件不会走审批；
  - CC 的 `canUseTool` 不覆盖它自己判定可放行的工具，需要 PreToolUse hook。

  harness 调不到的部分，要标注为「只能事后审计」。
- **需要补充的地方**：
  - 确定性规则容易被绕过，必须配合操作系统层隔离；
  - 规则都没命中时的默认值随岗位走，无人值守时为 ASK / DENY；
  - 事务性只覆盖策略层状态，token 用量只能事前判断、事后入账；
  - 审批要有超时（默认拒绝），并且幂等；
  - 预算分会话、岗位、全局三级；
  - 区分「视图改写」（脱敏后给日志和后续规则看）与「执行改写」（改实际参数，只有 CC 的 `updatedInput` 支持）。
- **优先级**：有人逐条审批时，现有流程够用；做定时、自动触发、多岗位接力等无人值守场景时才变成必需。顺序为：拦截覆盖 → 操作系统隔离 → 规则。

## 8. 仓库现状与差距

| 模块 | 状态 |
|---|---|
| `managed-agents`（Claude / Codex / ACP 适配器、注册表、进程归属） | 已有，作为执行层 |
| `guardrail.ts` | 已有归一化动作类型，只接了 `terminal-policy.ts`，默认放行；可在此基础上重写成策略管道 |
| `persistent-memory.ts` / `proactive.ts` / `model-scheduling.ts` / `desktop-takeover.ts` | 已实现，未接线 |
| 角色 / 工作区定义层、转换适配器、事件日志、任务调度 | 缺失，是中间层的核心 |
| `packages/plugin/src` 根目录 90+ 文件 | 连接、协议、业务、UI 混杂，需要逐步抽出核心包 |

## 9. 待决问题

- 先做个人助理，还是直接面向团队？
- 继续作为 DSH 插件，还是尽早抽出独立守护进程？
- IM 接入时机（已暂缓）。
- 是否深读 Paperclip / Omnigent 源码以确认边界。

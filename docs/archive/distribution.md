# 安装、兼容与品牌沿革

这里的命令和版本仅用于故障追溯。安装 Xagent 请使用[当前指南](../../README.md)。

## 旧品牌

<details>
<summary>展开原始记录</summary>

2026-11-13：按用户要求恢复此前 AgentPort 的 A 标识，站点统一使用 xcodex Remote，不再显示 DeepSeek Harness Remote / DSH Remote 品牌。

- 图标来源：旧项目 `happy/packages/happy-app/public/agentport-icon.svg`，原样复用，保存到 `apps/server/web/public/xcodex-mark.svg`。用于导航、登录页、设备页及 favicon。
- 配色参考 xcodex 官网 `Xcoder/app/globals.css`：深色背景 #0a0a0a、卡片 #141414、浅蓝强调色 #9db6ef；浅色主题采用灰白背景和深蓝强调色。保留主题切换。
- 首页、登录页、设备页、网页标题/描述和页脚统一名称；官网/指南链接指向 xcodex。移除误导为本站更新日志/下载入口的上游链接。
- 保留实际安装命令 `dsh plugin --profile web add ds-harness-remote@0.6.3`，不因品牌更换而虚构 npm 包名。
- 业务样式集中在 `apps/server/web/src/brand.css`，位于 upstream.css/selfhost.css 之后；Ant Design token 同步调整。上游来源与许可文件保留，不把视觉换牌当成源码原创声明。
- Server 为新增 SVG 图标配置正确的 image/svg+xml 响应；不改登录、设备归属、数据库、DNS、证书或共享 Nginx。

验证：Server 类型检查与构建；Chromium 手机390px/桌面1280px、深浅主题的首页/登录页布局、图标加载及品牌文案检查；模拟上游验证码/密码/Google跨站回跳与设备页通过。部署版本见 deployment-agent-xcodex-vip.md。

已上线构建：`xcodex-brand-20261113-c84a5b59fb6f`。公网首页/登录页在两种宽度和两种主题下复验通过。

</details>

## 旧插件隔离

<details>
<summary>展开原始记录</summary>

### 2026-11-13 实施计划

1. 将包、Component、Cordis、控制接口、设置与本地存储隔离为 xcodex-remote；不迁移、不禁用官方插件，不改线上传输协议与用户归属校验。首次安装重新登录。
2. 邮箱密码使用与网页登录相同的 Supabase 身份验证，保留旧客户端接口兼容。Google 通过系统浏览器完成设备授权。登录页移除旧 OAuth/扫码入口，保留自建服务器地址设置。
3. 统一 Xcodex Remote 显示名称，保留上游许可证与源码归属。
4. 执行核心认证测试、构建、包外安装与官方插件共存验证，再发布版本 0.6.4-xcodex.2。
5. OSS 仅上传用户指定的非 ecjoy bucket；等待目标信息不阻塞代码工作。

### 验收与未完成

代码、打包与服务端部署完成；真实用户 Google/邮箱登录、手机连接及 macOS/Windows 验收需区分模拟验证，不宣称已完成。

### 实现契约

- 包名/执行命令 `xcodex-remote`，Component ID `vip.xcodex.remote`，版本 `0.6.4-xcodex.2`。
- 独立 Cordis 服务、浏览器单例、CSS/事件、设置、HTTP 控制路径 `/xcodex-remote/*`、本地工具名 `xcodex_remote_*`；保留线上 RPC/Noise/设备归属协议兼容。
- 默认目录 `$DSH_HOME/xcodex-remote`（未设 DSH_HOME 为 `~/.dsh/xcodex-remote`）。不读取/迁移官方 `remote` 或 `ds-harness-remote` 目录、不禁用官方 loader。环境变量使用 `XCODEX_REMOTE_*`；DSH_HOME 仍为宿主通用变量。
- 新增原生客户端 `POST /api/v1/auth/account/password`，邮箱密码同网页走 provider.passwordLogin/Supabase。原 `/auth/login` 保留旧客户端契约。自建本地鉴权模式保留本地账号验证。
- Google 按钮沿用设备绑定/PKCE 流程，浏览器 URL fragment 添加一次性 UI 提示 `login_provider=google`，网页自动启动 Google。提示消费后清除，失败可手动重试，不把 token 放进 URL。
- 密码登录前取消未完成浏览器授权，阻止迟到的授权覆盖新登录；只在本机插件保存设备凭据。
- Google 注册但未设置密码的账号应使用 Google，错误提示说明此情况；不能保证任意 AUTH_INVALID 都是接口问题。
- 未发布受控 npm 更新源前，禁用 npm 自动更新提示，避免指向无关同名包。上游 MIT、作者与源码归属保留。

### 验证记录

- 服务端 6 文件 / 100 tests 通过，类型检查及构建通过。
- 插件全量已执行 650 tests 通过；Android browse subscription 测试文件在收集时因 @noble/ciphers/chacha 依赖解析失败，未算作通过。原扫码页面测试已改为共享登录组件的密码失败/成功、Google 设备 URL 和取消契约测试。
- 已验证官方 0.6.4（从 Git d48a11c 的已构建包产生）与新包同时安装、Host 模块及浏览器模块同时激活、独立身份；模拟身份上游下密码登录、设备浏览器交接及 Host online 通过。
- 环境 Linux，打包/服务端 Node 22.22.0；真实 DSH 0.2.2-rc.1 试装使用 Node 24.9.0。390px/1280px 实际 Harness 页面确认邮箱密码和 Google；网页六场景（OTP/密码/Google × 两宽度）通过，均为模拟身份上游。
- 包外 GitHub/npm 两种依赖闭包与真实 WebRTC fallback 双向 DataChannel 通过。
- 新包 SHA-256：`76cfad250e555d36b6cda5eb2af389a6236ea1ae8a936a9cabfad96388e70a69`。
- 真实 Google/邮箱账号、macOS/Windows 安装、手机真机连接待用户验收。OSS 等待指定非 ecjoy bucket；不能把旧 ecjoy 地址当下载地址。

### 发布状态

服务端 `xcodex-plugin-auth-20261113-2bddbdc1ccb2` 已上线。仅重启本项目服务，启动耗时 0.542 秒，保留现有 5 个设备和所有账号映射/凭据，未改共享入口。

同一份试装包已可匿名下载：
https://agent.xcodex.vip/assets/xcodex-remote-0.6.4-xcodex.2.tgz

```sh
dsh plugin --profile web add -w https://agent.xcodex.vip/assets/xcodex-remote-0.6.4-xcodex.2.tgz
```

下载摘要与本地试装包一致；OSS 上传尚未完成，等待用户指定非 ecjoy 存储位置。仓库工作区修改尚未提交/推送；对应基础提交 `d48a11c63318db27ebe188d828db05dd20d7067d`，不能把新包标作该提交的纯构建。

发布监测完成：33 个既有目标共 792 次探测、0 新增状态/TLS/延迟异常，旧站同一长连接 114 秒 / 22 次请求保持。实际 OSS 列表仅有 3 个 ecjoy 桶，均未上传；仍需用户指定其他目标。

</details>

## 上游安装说明

<details>
<summary>展开原始记录</summary>

[English](#upstream-installation)

安装入口只保留 `scripts/install.sh`，不提供 Windows、独立卸载或 Token 包装脚本。

### DSH 插件页在线更新

DSH 0.2.2 起，**从 npm 安装**的 Remote 可在 **扩展 / 插件管理 → ds-harness-remote** 中检查版本并确认更新。更新由 DSH 官方插件管理器执行；支持热更新的宿主会先停止旧版再安装新版，失败或取消时尝试恢复旧版。恢复也可能失败，请以插件页的最终结果为准；宿主要求重启时按提示重启。

GitHub、本地目录、`file:` 和 `link:` 安装不会出现官方在线更新入口。要改用 npm，在同一 Desktop 的官方 `dsh` 启动器中执行：

```sh
dsh plugin --profile desktop add -w ds-harness-remote@latest
```

Web Host 改用实际启动它的 `dsh`、`DSH_HOME` 和 profile（通常为 `web`）。切换安装来源后按宿主提示重启，再回插件页检查版本；不要删除 profile 或 Remote 凭据目录。

Remote 侧栏的版本徽标仍是更新提示，点击链接打开发布页；实际安装在本机 DSH 插件页完成。更新 Remote 会中断它承载的远程连接，请在运行该插件的本机操作。

### Linux：DSH + 一次性注册 + 开机自启

**Linux 必须以 root 运行。系统服务以 root 运行，Remote Host、Agent 工具和远程终端也具有 root 权限。请仅向可信账号开放此服务器。** 当前不支持通过此安装器配置非 root 服务用户。

#### 安装

下载并检查脚本后运行。下面的命令让 Token 在 root Shell 中隐藏输入，不写入命令行参数或 shell 历史：

```sh
curl -fsSL https://agent.xcodex.vip/app/install.sh -o install.sh
# 检查下载的脚本内容后执行：
sudo -H bash -c '
  read -r -s -p "一次性 Host 注册 Token: " token; printf "\n"
  DSH_REMOTE_REGISTRATION_TOKEN="$token" bash ./install.sh
'
```

若已在 root Shell 中，可去掉 `sudo -H`。使用仓库版本时，把 `./install.sh` 替换为 `./scripts/install.sh`。仓库更新不代表线上脚本已经部署，请先确认所用脚本包含本轮 Linux 完整安装功能。

脚本执行：

1. 检查已有 `DSH_COMMAND` 或 PATH 中的 DSH；存在则复用，不自动升级它。
2. 找不到 DSH 时，在 `/opt/ds-harness-remote/runtime.*` 中安装官方 Node.js 24.9.0、DSH 与插件管理所需的私有 pnpm 9.15.4。Node.js 归档按[官方校验清单](https://nodejs.org/dist/v24.9.0/SHASUMS256.txt)中的固定 SHA-256 校验。稳定 launcher 为 `/opt/ds-harness-remote/bin/dsh`，重复运行会复用。
3. 使用官方 `dsh plugin` 安装或更新所选 profile 的 Remote，默认 `web` profile 和 npm `latest`。
4. 传入 Token 时，通过既有 Host 注册码接口兑换并保存设备凭据。Token 不写入日志、服务配置或持久设备凭据字段；不是模型 API Key。
5. 检查 profile 确认启用了官方 Web Host 入口，配置 systemd **系统服务**，启用开机自启并启动/重启本安装器管理的匹配实例。无需登录或开启 linger。

脚本不修改系统 Node.js、全局 PATH 或 npm 配置，不通过 apt/yum 等安装系统依赖。首次引导要求 Linux x64/arm64、兼容官方 Node.js 二进制的运行库，以及已有的 `curl`、`tar`、`sha256sum`。自动服务需要 systemd 系统管理器可用；非 systemd 容器可用 `DSH_REMOTE_AUTOSTART=0` 跳过服务配置。

未传 Token 时跳过注册，可随后在 Remote 登录；服务进程运行不等于 Host 已完成账号授权或已经在线。首次启动还可能受网络、端口和模型服务配置影响。

#### 查看服务

默认 profile 的服务：

```sh
sudo systemctl status ds-harness-remote-web.service
sudo systemctl is-enabled ds-harness-remote-web.service
```

服务 Web 端口只绑定 `127.0.0.1`。脚本确认的是 systemd 进程状态，不代替客户端上的 Host 在线验收。

#### 重复安装和安全边界

Remote 凭据存于 `$DSH_HOME/ds-harness-remote`（默认 `~/.dsh/ds-harness-remote`）。安装器处理凭据时，以及升级后首次启动时，都会在读取或创建凭据前自动迁移旧 `remote` 目录，无需手动迁移命令或重新配对。

迁移前校验 Remote 已知目录结构、设备公私钥配对、信任指纹、凭据设备 ID 和 Server scope 哈希，不能只凭目录名认定归属；未知文件或记录不一致时停止迁移。整体移动保留身份、Server 隔离、Token 和信任记录。

已确认归属的目录若因权限、文件占用或跨文件系统而无法移动，且原目录仍完整、目标目录仍不存在，在凭据树外保存回退记录，本进程和后续进程统一使用原目录，不新建替代身份、不清空授权；无法保存回退记录时停止启动，但不改动凭据。升级/重启时应停止旧 Harness 实例；新旧目录同时存在，或发现锁、符号链接时，迁移停止，不合并、不覆盖凭据。

旧安装器使用 `/opt/dsh-remote` 和 `dsh-remote-<profile>.service`，新版不自动迁移这些名称；安装器发现归属本项目的旧服务仍运行或启用时，会在改包前拒绝继续。按新默认值重装前，先停用旧服务（默认 profile：`sudo systemctl disable --now dsh-remote-web.service`）。旧 `dsh-remote` 设置不再自动导入，重装后请重新配置 Remote。

- 普通更新无需再次提供 Token；一次性 Token 已消费后不能重复使用。
- 已有 Host 凭据时拒绝静默覆盖。换绑账号前，应停止原 Host 并通过官方入口退出登录，再使用新 Token。
- 若已注册成功、随后服务启动失败，凭据仍保留；修复环境后不带 Token 重跑。
- 服务带有规范化 `DSH_HOME` 归属标记。只允许更新匹配 home 的安装器管理服务；不同 home、无标记的旧服务和符号链接均不接管。
- profile 的 Web 能力和服务归属在 Token 兑换之前预检查。`headless`、SDK 和终端类 profile（含 `dsh-tui`）不自动生成 Web 服务；可设置 `DSH_REMOTE_AUTOSTART=0`，自行管理进程。dsh-TUI 集成本身不在本版本内。
- 仅启动/重启归属匹配的管理服务，不自动停止其他 DSH 进程。使用同一 home 的旧前台进程应先手动退出，避免连接抢占或端口冲突。
- 不自动迁移、删除旧服务、runtime 或凭据，不提供自动回滚。引导安装中途失败的私有目录可能保留，便于检查。

### macOS：复用已有 Desktop / CLI

macOS 使用普通用户：

```sh
curl -fsSL https://agent.xcodex.vip/app/install.sh | bash
```

优先使用 `~/Applications` 或 `/Applications` 的 Desktop 官方 launcher，否则 PATH 中的 `dsh`。两者都有时优先 Desktop；都没有才停止，不安装 Desktop、DSH 或 Node.js，不创建服务。

Desktop 默认 `desktop` profile，独立 CLI 默认 `web`，可用 `DSH_COMMAND` / `DSH_PROFILE` 显式选择。Token 注册使用同一安装入口，安装后仍需手动重启所选 Desktop/CLI 实例。不传 Token 时在 Remote 或 `/remote login` 登录。

Desktop 也可打开 **扩展 / 插件管理**，从 npm 安装：

```text
ds-harness-remote@0.6.3
```

普通独立 CLI 不能管理保留的 `desktop` profile，必须使用 Desktop 官方 launcher。

### 参数和环境变量

| 配置 | 含义 |
| --- | --- |
| `DSH_COMMAND` | 已有 launcher 路径；显式指定却找不到时失败，不静默换实例 |
| `DSH_PROFILE` | 所选 profile；独立默认 `web`，Desktop 默认 `desktop` |
| `DSH_HOME` | 保留已有值，注册凭据与运行实例使用同一 home；Linux 通常为 root 的 home 下 `.dsh` |
| `REMOTE_VERSION` | Remote 版本，默认 npm `latest` |
| `INTELLIGENT_UI` | 为 `1` 时同时把 Intelligent UI 安装到同一 profile；默认 `0` |
| `INTELLIGENT_UI_VERSION` | `INTELLIGENT_UI=1` 时的 Intelligent UI 版本，默认 npm `latest` |
| `DSH_VERSION` | Linux 缺少 DSH 时的新安装版本，默认 npm `latest`，不升级已有 DSH |
| `DSH_REMOTE_REGISTRATION_TOKEN` | 一次性 Host 注册 Token；推荐通过隐藏输入传入 |
| `DSH_REMOTE_AUTOSTART=0` | Linux 跳过系统服务配置/启动，仍要求 root |
| `DSH_INSTALL_ROOT` | Linux 私有引导安装根目录，默认 `/opt/ds-harness-remote`，必须是绝对路径 |
| `DSH_SYSTEMD_DIR` | 系统 unit 目录，默认 `/etc/systemd/system`；普通部署不要修改 |

也接受 `bash install.sh --token '<一次性Token>'` 或位置参数，但它们可能出现在进程列表和 shell 历史中。不要使用 shell trace/debug 执行带凭据的命令。Token 无效、过期或已消费时注册明确失败。

### 停用和卸载

先停用 Linux 系统服务（按实际 profile 替换 `web`）：

```sh
sudo systemctl disable --now ds-harness-remote-web.service
```

然后使用同一 launcher、profile 和 `DSH_HOME` 执行官方插件移除命令，例如新引导安装的默认路径：

```sh
sudo -H /opt/ds-harness-remote/bin/dsh plugin --profile web remove -w ds-harness-remote
```

Desktop 使用官方插件管理移除。不会自动删除 runtime、profile、设备凭据或服务 unit。Windows 用户仍可使用官方插件管理或已有 Harness 官方命令，但本仓库不再提供 Windows 安装脚本。

### 下载源与验证范围

域名不可访问时，将 `https://agent.xcodex.vip/app` 换为 `https://raw.githubusercontent.com/liguobao/ds-harness-remote/main/scripts`。

模拟下载、systemctl 和目标目录的烟测不等于干净 Linux 服务器的完整下载安装、真实 Token 兑换或重启自启验收。上线前应在目标服务器检查服务状态，并从客户端确认 Host 在线。本仓库修改不会自动部署线上脚本。

</details>

## Upstream installation

<details>
<summary>展开原始记录</summary>

[简体中文](#上游安装说明)

The sole installer is `scripts/install.sh`. There are no Windows, separate uninstall or token-wrapper scripts.

### Online updates in DSH Plugin management

Starting with DSH 0.2.2, Remote **installed from npm** can check for versions and update under **Extensions / Plugin management → ds-harness-remote**. The official DSH plugin manager owns the update. With hot reload, it stops the old version before installing the new one and attempts to restore the previous version if installation fails or is cancelled. Restoration can also fail; check the final result in Plugin management and restart when requested.

GitHub, local directory, `file:` and `link:` installations are not eligible for official online updates. To switch to npm, use the same Desktop's official `dsh` launcher:

```sh
dsh plugin --profile desktop add -w ds-harness-remote@latest
```

For a Web Host, use its actual launcher, `DSH_HOME` and profile (usually `web`). Restart when requested after switching sources, then check versions in Plugin management. Keep the profile and Remote credential directory.

The Remote sidebar version badge remains a notice linking to release notes. Install updates through the local DSH Plugin management page. Updating Remote interrupts the remote connections it carries, so perform this operation on the machine running the plugin.

### Linux: DSH, one-time registration and boot startup

**Linux requires root. The system service runs as root, so Remote Host, Agent tools and remote terminals also have root privileges. Only grant access to trusted accounts.** This installer currently does not configure a non-root service user.

#### Install

Download and inspect the script first. This example reads the token privately inside a root shell rather than putting it in command arguments or shell history:

```sh
curl -fsSL https://agent.xcodex.vip/app/install.sh -o install.sh
# Inspect the downloaded script before running:
sudo -H bash -c '
  read -r -s -p "One-time Host registration token: " token; printf "\n"
  DSH_REMOTE_REGISTRATION_TOKEN="$token" bash ./install.sh
'
```

Omit `sudo -H` when already in a root shell. For a repository checkout, replace `./install.sh` with `./scripts/install.sh`. Repository changes are not automatically deployed to the hosted endpoint; confirm your downloaded script includes the full Linux flow.

The installer:

1. Reuses `DSH_COMMAND` or an existing DSH on PATH without upgrading it.
2. If absent, installs official Node.js 24.9.0, DSH and private pnpm 9.15.4 under `/opt/ds-harness-remote/runtime.*`. The Node.js archive is pinned to the [official SHA-256 checksums](https://nodejs.org/dist/v24.9.0/SHASUMS256.txt). The stable launcher is `/opt/ds-harness-remote/bin/dsh`, reused on subsequent runs.
3. Installs/updates Remote using official `dsh plugin` management, defaulting to the `web` profile and npm `latest`.
4. If a token is supplied, exchanges it through the existing Host registration-code API and persists device credentials. The token is not written to logs, service configuration or persistent device-credential fields. It is not a model API key.
5. Verifies the profile has an active official Web Host startup, configures a systemd **system service**, enables boot startup, and starts/restarts the matching installer-managed instance. No login or linger is needed.

It does not change system Node.js, global PATH or npm configuration, or install OS dependencies through apt/yum. Initial bootstrap requires Linux x64/arm64 with libraries compatible with official Node.js binaries, plus existing `curl`, `tar` and `sha256sum`. Automatic services require a working systemd system manager; use `DSH_REMOTE_AUTOSTART=0` in non-systemd containers to skip service setup.

Without a token, registration is skipped; sign in through Remote later. A running service does not mean the Host is authorized or online. Network access, occupied ports and model-provider configuration can also affect initial operation.

#### Inspect the service

For the default profile:

```sh
sudo systemctl status ds-harness-remote-web.service
sudo systemctl is-enabled ds-harness-remote-web.service
```

Web binds only to `127.0.0.1`. The installer checks systemd process state, not end-to-end Host availability in a client.

#### Reinstallation and safety

Remote credentials live under `$DSH_HOME/ds-harness-remote` (default `~/.dsh/ds-harness-remote`). Installation credential setup and the first startup after an upgrade automatically move the old `remote` directory before reading or creating credentials. No manual migration command or re-pairing is needed.

Before moving, migration verifies the known Remote layout, device key pairs, trusted-peer fingerprints, credential device IDs and Server scope hashes. Unknown files or inconsistent records stop migration; a directory name alone is not treated as proof of ownership. The entire directory moves together, retaining identities, Server scopes, tokens and trusted peers.

If a verified directory cannot be moved because of permissions, a busy filesystem or a filesystem boundary, Remote records the fallback choice outside the credential tree, and this and subsequent processes continue using the same legacy directory. It does not create replacement identities or clear authorization. If this record cannot be saved, startup stops without changing credentials. This fallback requires the original directory to remain intact and the destination to remain absent. Stop old Harness instances as part of upgrading/restarting; if both directories exist, or locks or symlinks are found, migration stops without merging or overwriting credentials.

Older installer releases used `/opt/dsh-remote` and `dsh-remote-<profile>.service`. These names are not automatically migrated. The installer refuses to proceed if an owned legacy service is still active or enabled. Before reinstalling with the new defaults, stop and disable the old service (for the default profile: `sudo systemctl disable --now dsh-remote-web.service`). Old `dsh-remote` settings are no longer imported; configure Remote again after reinstalling.

- Routine updates do not need another token. A consumed one-time token cannot be reused.
- Existing Host credentials are never silently replaced. Stop the original Host and sign out through official controls before changing accounts with a fresh token.
- If registration succeeds but service startup fails, credentials remain. Repair the environment and rerun without a token.
- Units carry a canonical `DSH_HOME` ownership marker. Only matching installer-managed units are updated. Different homes, unmarked legacy units and symlinks are not taken over.
- Web capability and unit ownership are preflighted before token redemption. Headless, SDK and terminal-only profiles (including `dsh-tui`) do not get Web units; use `DSH_REMOTE_AUTOSTART=0` and manage those processes separately. dsh-TUI integration itself is not part of this release.
- Only matching managed services are started/restarted. Other DSH processes are not stopped automatically; exit old foreground processes using the same home to prevent connection replacement or port conflicts.
- Legacy services, runtimes and credentials are not migrated or deleted. There is no automatic rollback; failed bootstrap directories may remain for inspection.

### macOS: reuse Desktop / CLI

Run as a normal user:

```sh
curl -fsSL https://agent.xcodex.vip/app/install.sh | bash
```

The installer prefers Desktop's official launcher under `~/Applications` or `/Applications`, otherwise `dsh` on PATH. Both present is valid; neither present fails. It does not install Desktop, DSH or Node.js, or create services.

Desktop defaults to `desktop`; standalone CLI defaults to `web`. Override with `DSH_COMMAND` / `DSH_PROFILE`. Token registration uses the same installer; restart the selected Desktop/CLI manually afterward. Without a token, sign in through Remote or `/remote login`.

Alternatively, open Desktop **Extensions / Plugin management** and install from npm:

```text
ds-harness-remote@0.6.3
```

An ordinary standalone CLI cannot manage the reserved `desktop` profile; use Desktop's official launcher.

### Options and environment

| Setting | Meaning |
| --- | --- |
| `DSH_COMMAND` | Existing launcher; an invalid explicit selection fails rather than switching instances |
| `DSH_PROFILE` | Selected profile; standalone defaults to `web`, Desktop to `desktop` |
| `DSH_HOME` | Existing value is preserved; registration and runtime share one home, usually root's `.dsh` on Linux |
| `REMOTE_VERSION` | Remote release, default npm `latest` |
| `INTELLIGENT_UI` | `1` also installs the Intelligent UI companion into the same profile; default `0` |
| `INTELLIGENT_UI_VERSION` | Intelligent UI release when `INTELLIGENT_UI=1`, default npm `latest` |
| `DSH_VERSION` | New Linux DSH installation version, default npm `latest`; does not upgrade an existing DSH |
| `DSH_REMOTE_REGISTRATION_TOKEN` | One-time Host token; private interactive input is recommended |
| `DSH_REMOTE_AUTOSTART=0` | Skip Linux service setup/start; root is still required |
| `DSH_INSTALL_ROOT` | Linux private bootstrap root, default `/opt/ds-harness-remote`; absolute path required |
| `DSH_SYSTEMD_DIR` | System unit directory, default `/etc/systemd/system`; leave unchanged for ordinary deployments |

`bash install.sh --token '<one-time-token>'` and a positional token are also accepted, but may expose it through process listings or shell history. Do not use shell tracing/debugging with credentials. Invalid, expired or consumed tokens fail registration.

### Stop and remove

Disable the Linux system service first, replacing `web` with the actual profile:

```sh
sudo systemctl disable --now ds-harness-remote-web.service
```

Then use the same launcher, profile and `DSH_HOME` with official plugin removal. For the default newly bootstrapped launcher:

```sh
sudo -H /opt/ds-harness-remote/bin/dsh plugin --profile web remove -w ds-harness-remote
```

Use Desktop Plugin management on Desktop. Runtime directories, profiles, device credentials and unit files are not automatically deleted. Windows users can still use official Plugin management or an existing Harness CLI, but no Windows installer is maintained here.

### Download source and validation limits

If the domain is unavailable, replace `https://agent.xcodex.vip/app` with `https://raw.githubusercontent.com/liguobao/ds-harness-remote/main/scripts`.

Smoke checks with mocked downloads/systemctl and temporary target directories are not clean-server installation, production token redemption or reboot acceptance. Verify the service on the target server and confirm the Host is online in a client. Repository updates do not deploy hosted scripts automatically.

</details>

## 历史兼容矩阵

<details>
<summary>展开原始记录</summary>

### 版本兼容

### 当前兼容目标（2026-11-05）

当前适配基线为 `dsh-v0.2.2-rc.1`，保留上一版 `dsh-v0.2.1-rc.5`（以及 `0.2.0-rc.2`/rc.1）的官方 Typert / Session V3 接入。peer range 明确接纳 `0.2.1` 与 `0.2.2` 的 alpha/beta/RC 和正式版；本版已按 `0.2.2-rc.1` 发布内容完成 runtime 适配与本地验证。

0.2.2 的适配范围：

- 开发基线升级到 `0.2.2-rc.1`，随附 Cordis `4.1.0`、Loader `1.1.0`、Include `1.1.0` 与 Node.js `>=24.9`（0.2.2 的 engines 要求）。CI、`scripts/install.sh` 私有 runtime 与安装文档同步升级到 Node.js 24.9.0。
- 0.2.2 把 `session/attachment` 请求从 `attachmentId` 改为完整 `ImageAttachmentRef`（Host 校验格式、字节数与尺寸）。Android 发送完整引用；Host 桥按运行中 Harness 版本归一：旧 Host 自动降级为 `attachmentId`，旧客户端对新 Host 无法补齐校验字段时由官方 Gateway 显式拒绝。
- 0.2.2 把 `session/control` 的投影更新帧改为 `{ seq, changes: [{ key, val }] }`。CodeX/ACP 虚拟会话同时发送新旧字段，保证 0.2.0–0.2.2 官方客户端都能应用；虚拟 `session/page` 结果补充 `cursor`，并接受 `session/events` 别名。
- 0.2.2 的虚拟 `session/attachment` 请求同样携带完整引用，CodeX/ACP 虚拟载体两种形态都接受。
- Remote Host 固定 allowlist 增加 0.2.2 官方客户端会调用的端点：`toolResults/watch`、`schedule/edit`/`run`/`deleteInactive`/`deliveryLimits`、`pluginManager/listVersions`/`readBundleDetail`/`updateBundle`、`session/events`。`pluginManager/updateBundle` 允许受信任设备更新第三方组合包，但禁止远程更新 Remote 自身或包含它的组合包。
- 0.2.2 的 Session 投影摘要变为可选、`session/follow` 新增被动 `activate`、`session/page.throughSeq` 变为可选等变化均为向后兼容的加法；既有 Remote 客户端与 `remote_*` 工具继续工作。
- 0.2.2 的官方 Gateway 要求本地 carrier 携带存活调用 Peer，否则 `$events` 打开会以 `TypeError` 失败并让 Desktop 客户端重连循环。Host 激活时始终准备 owner Peer（官方 `Peer`/`OperatorPeer` 优先，缺失时回退官方 Connection 服务 `createPeer`），无 Peer 的本地 open 使用共享 fallback 或明确错误。`0.2.1-rc.5` 的同类 `<code>$events</code> 契约一致，同一构建已在 0.2.1 Host + 0.2.2 Client 组合上验证远程工作区可用。

验证：Plugin check、73 文件 / 531 tests、生产构建与 DSH bundle 校验通过；Android check 与 54 文件 / 520 tests 通过。另以独立 DSH 0.2.2-rc.1 + 本仓库开源自部署 Server + 已安装插件完成 Host 激活、Web UI 渲染、控制面/设置读写与远程工作区建立烟测。未做真实 Desktop/Android APK、跨设备加密 E2E 与 0.2.2 新 UI 的人工验收；新增 6 种官方 UI 语言的 Remote 文案仍待补齐。

0.6.3 不包含 dsh-TUI 集成，将在后续版本单独适配。当前公开 dsh-TUI `0.17.0` 的主适配线是 `dsh-v0.2.1-rc.3`，因此本仓库不把 dsh-TUI 与当前 Harness 基线的组合宣称为已完成 runtime 验收。

### 当前兼容目标（2026-10-31）

当前适配基线为 `dsh-v0.2.1-rc.5`，保留上一版 `dsh-v0.2.0-rc.2`（以及 rc.1）的官方 Typert / Session V3 接入。peer range 明确接纳 `0.2.1` 与 `0.2.2` 的 alpha/beta/RC 和正式版；后续 `0.2.2` RC 在官方 carrier 契约不变时无需仅为版本号改包。未来版本尚未发布，范围接纳不等于已完成其 runtime 验证。 本轮已按官方 `0.2.1-rc.5` 发布内容完成 Plugin check/build、DSH bundle 校验，以及思考内容流转烟测：Android reasoning reducer/自动滚动 18 个测试通过，Plugin ACP/Codex reasoning 投影 30 个测试通过。未做真实 Desktop/Android APK 或跨设备 UI 人工验收。

Remote Plugin 与 dsh-TUI 的适配基线是分开的。当前公开 dsh-TUI `0.17.0` 的主适配线是 `dsh-v0.2.1-rc.3`，因此本仓库不把 `dsh-TUI 0.17.0 + dsh-v0.2.1-rc.5` 宣称为已完成 runtime 验收的组合。

Host 插件、随包 Remote 客户端和 Android 已移除 Harness `0.1.1-rc.2` ApiProxy 兼容。请使用提供官方 Typert Remote carrier 的 Host；仅提供 ApiProxy 或不支持能力发现的旧 Host 会被拒绝，不再降级。CodeX/ACP 保留独立数据面，Desktop 内存投影统一使用 Typert。本轮不改独立 VS Code Client 或独立 Remote Web 仓库。

新版问答通过固定 `userQuestions/attachWait` stream 认领前台倒计时，通过 `$events/result` 回传窗口内回答或 `ASK_TIMED_OUT`；超时后仅根据官方 `userQuestions` projection 恢复可补答问题，补答走 `userQuestions/answer`，断线不重放输入。上一版 RC 的无限期问答保持原事件路径。

可选 Claude Code Mods 的展示和按钮仅允许 `claudeCodeMods/watchBand` / `pressBand`，不开放动态端点。带路径前缀的 Web 部署中，Remote 状态 SSE 与官方 RPC 都使用文档相对地址；代理仍需按 Harness 文档剥离前缀并配置可信 authority。

RC.1 Gateway 的每条已认证 Remote 连接使用独立的官方 owner Peer；RPC、事件回复、流和插件 Fetch 路由绑定同一 Peer，断线释放，不能借用另一连接的事件流回答审批。现有固定 allowlist 仍先于 Gateway 生效，新增只读 `remoteAccess/follow`。

RC.1 原生终端的 `terminal/attach` 双向流在本地转换为既有 Remote `follow/write/resize` 子集，Host 再对接官方 attach；Android 和旧客户端继续使用既有协议。输入有界排队，收到 Host ack 后才确认，保留设备归属、连接输入权和断线不重放。旧 Host 与 CodeX/ACP 终端为 RC.1 客户端补充输入缓冲上限。`session/projections` 支持新版结果类型标记；CodeX/ACP 的投影仅从各自的内存/历史读取。

验证覆盖 RC.1 npm 实现的真实 Gateway/Peer 隔离、核心终端状态转换、全仓类型检查、自动化测试、生产构建（含 Android Hermes 导出）与 DSH bundle 校验。Desktop UI、Android APK/原生真机、独立 Remote Web 和加密跨设备 E2E 尚待验收。

2026-10-17 启动兼容补充：RC.1 主题模块会直接读取新增字体字段，旧 `0.2.0-rc.2` Host 的合法 `ui-theme` 配置缺少这些字段时，会在主题初始化抛出 `undefined.split` 并阻塞依赖模块。Remote 在设置读取及成功写入的返回视图中补齐缺失显示默认值，不修改 Host schema、revision、持久化配置或写入授权。旧 Host 不支持的新字体设置仍可能被其拒绝。已用本机安装的官方 RC.1 主题 bundle 复现异常并验证修复后的初始化、旧 schema 校验与返回结果保真；Plugin check/build、相关 20 个 Gateway 测试和 bundle 校验通过，真实跨设备启动恢复尚未验收。

### 历史实现记录（不代表当前维护承诺）

**破坏性更新声明：** Plugin `0.4.1` 已移除早期实验性的 Remote 业务 RPC
（`sessions.*`、`session.*`、`permissions.respond`、`sync.from`）。Harness
该版本的会话流量通过官方 rc.2 `ApiProxy` 或 v0.1.2 Typert Remote Gateway 承载；
本插件不提供旧 RPC 的适配层或 wire format 翻译。

Plugin `0.5.0` 主要用于兼容 DeepSeek Harness `dsh-v0.2.0-rc.2`，同时保留 `dsh-v0.1.7-rc.1`，并保留
`dsh-v0.1.6-alpha.2` 及更早版本的 settings 兼容路径；它也兼容 `dsh-v0.1.1-rc.2` 与
`dsh-v0.1.2-alpha.1`–`rc.1`：rc.2 继续使用官方 legacy `ApiProxy`，v0.1.2 使用官方
Typert Remote Gateway；另外支持 `dsh-v0.1.5-rc.1`、`dsh-v0.1.6-alpha.1` 与 `dsh-v0.2.0-rc.2` 的 Session V3
官方 Typert Remote Gateway——`0.1.6` 上报的 patch 为 `6`，会选中同一个 Session V3
profile，不需要额外的 wire format 适配层。运行 rc.2 的 `0.4.13` Client 仍可通过
legacy capability 降级连接旧 rc.2 Host。`0.5.0` 还会同时从 CLI 入口与 0.2.0 Desktop
外壳的 `@deepseek-ai/dsh-desktop-host` 入口读取 Harness 版本，使当前 Desktop 启动的 Host
继续上报 `harnessVersion`，按版本生效的 Workspace 兼容路径（legacy `workspaceFiles/changes`、
字节范围读取）不会失效。

Remote Web/Desktop 和 Android App 还会把已发布旧会话中仍然上报的已退役 `code`
agent preset 归一为 `ptc`，因此旧会话可以在 `dsh-v0.1.5-rc.1` 或 `dsh-v0.1.6-alpha.1`
上恢复，而无需修改 DeepSeek Harness 本身。

Desktop 两端必须使用兼容的 Harness carrier。`0.5.0` 会在 Host 暴露 rc.2 ApiProxy 时
选择 legacy ApiProxy 路径，Session V3 Desktop Client 也可以通过 Remote 侧的历史与事件归一化
打开 legacy v0.1.2 Typert Remote Host。legacy Typert Client 仍会在切换原生 UI 或修改 Workspace
前拒绝 Session V3 Host。

`0.5.0` 的 `workspaceTypes` 仍是加密能力描述中的可选加法字段。未读取该字段的 Harness、CodeX 客户端继续使用既有 capabilities。Host 提供类型列表时，Desktop 与 Android 进入工作区前同时校验对应能力已协商且类型就绪，类型声明不能开启未经协商的 API。ACP 使用独立的 Cursor/AGY capability 和工作区 ID，不迁移未发布使用过的 ACP 配置或工作区标识。

</details>

## Legacy compatibility

<details>
<summary>展开原始记录</summary>

### Compatibility

### Current compatibility targets (2026-11-05)

The development baseline is `dsh-v0.2.2-rc.1`, retaining `dsh-v0.2.1-rc.5` (and `0.2.0-rc.2`/rc.1) on the official Typert / Session V3 carrier. Peer ranges admit the `0.2.1` and `0.2.2` alpha/beta/RC and stable releases; this round adapts and locally validates the `0.2.2-rc.1` release.

What the 0.2.2 adaptation covers:

- The development baseline moves to `0.2.2-rc.1` with Cordis `4.1.0`, Loader `1.1.0`, Include `1.1.0` and Node.js `>=24.9` (the 0.2.2 engine requirement). CI, the private runtime in `scripts/install.sh` and the installation docs move to Node.js 24.9.0.
- 0.2.2 changes the `session/attachment` request from `attachmentId` to the full `ImageAttachmentRef` (the Host verifies format, byte length and dimensions). Android sends the full reference; the Host bridge normalizes by running Harness version: older Hosts receive the durable id, while a legacy client talking to a 0.2.2 Host is rejected explicitly by the official Gateway because the verified fields cannot be supplied.
- 0.2.2 changes `session/control` projection updates to `{ seq, changes: [{ key, val }] }`. The CodeX/ACP virtual sessions send both old and new fields so 0.2.0–0.2.2 official clients apply them; the virtual `session/page` result now carries `cursor` and accepts the `session/events` alias.
- The virtual `session/attachment` request also carries the full reference in 0.2.2; the CodeX/ACP virtual carriers accept both shapes.
- The fixed Remote Host allowlist adds the endpoints the 0.2.2 official client calls: `toolResults/watch`, `schedule/edit`/`run`/`deleteInactive`/`deliveryLimits`, `pluginManager/listVersions`/`readBundleDetail`/`updateBundle` and `session/events`. `pluginManager/updateBundle` lets trusted devices update third-party bundles but never the Remote plugin itself (or a bundle containing it).
- The other 0.2.2 Session changes (optional projection summaries, passive `session/follow` `activate`, optional `session/page.throughSeq`) are additive; existing Remote clients and `remote_*` tools keep working.
- The 0.2.2 Gateway requires a live calling Peer on every local carrier; a peerless `$events` open fails with a `TypeError` and makes Desktop clients reconnect-loop. Host activation now always prepares an owner Peer (official `Peer`/`OperatorPeer` first, then the official Connection service `createPeer`), and peerless local opens use that shared fallback or fail with an actionable error. The same build was verified on a `0.2.1-rc.5` Host with a `0.2.2-rc.1` Client (remote workspace opens); both releases share the same Peer/`createPeer` contract.

Validation: Plugin check, 72 files / 527 tests, production build and DSH bundle verification pass; Android check and 54 files / 520 tests pass. A separate DSH 0.2.2-rc.1 instance with this repository's open-source Server and the installed plugin also passed Host activation, Web UI rendering, control-plane/settings reads and writes, and opening a Remote workspace. Real Desktop/Android APK, encrypted cross-device E2E and the new 0.2.2 UI still lack manual acceptance; Remote copy for the six new official UI languages remains to be added.

The Remote Plugin baseline and the dsh-TUI baseline are separate. The current public dsh-TUI `0.17.0` release lists `dsh-v0.2.1-rc.3` as its primary compatibility line, so this repository does not claim dsh-TUI `0.17.0` plus the new Harness baseline as runtime-validated.

### Current compatibility targets (2026-10-25)

The development baseline is `dsh-v0.2.1-rc.5`, retaining the previous `dsh-v0.2.0-rc.2` (and rc.1) official Typert / Session V3 carrier. Peer ranges explicitly admit `0.2.1` and `0.2.2` prereleases and stable releases. A future `0.2.2` RC with the same official carrier contract requires no version-only package edit; that future runtime has not been validated.

dsh-TUI integration is not part of release 0.6.3 and is deferred to a later version. The public dsh-TUI `0.17.0` release lists `dsh-v0.2.1-rc.3` as its primary compatibility line, so no dsh-TUI plus current-Harness pairing is claimed as runtime-validated here.

Harness `0.1.1-rc.2` ApiProxy support has been removed from the Host plugin, its bundled Remote client, and Android. Use a Host with the official Typert Remote carrier; ApiProxy-only Hosts and missing capability discovery are rejected. CodeX/ACP keep their independent data planes and use Typert for Desktop projection. This change does not update the standalone VS Code client or the independent Remote Web repository.

Timed questions claim `userQuestions/attachWait`, return foreground answers or `ASK_TIMED_OUT` through `$events/result`, and recover late replies only from the official `userQuestions` projection. Late replies use `userQuestions/answer`; disconnect never replays answers. The previous RC's indefinite question flow retains its existing event path.

Optional Claude Code Mods expose only `claudeCodeMods/watchBand` / `pressBand`. Remote status SSE uses document-relative URLs like the official RPC carrier, preserving a reverse proxy path prefix. The proxy must still strip that prefix and configure trusted authority as documented by Harness.

Each authenticated Remote connection owns an official RC.1 owner Peer. RPCs, event replies, streams and plugin Fetch routes share that Peer, which is disposed on disconnect; one Peer cannot answer another Peer's event stream. The fixed Remote allowlist remains authoritative and now includes read-only `remoteAccess/follow`.

The native RC.1 `terminal/attach` duplex stream is translated locally to the existing Remote `follow/write/resize` subset, then back to the official Host attach stream. Android and older clients keep their current protocol. Input is bounded and acknowledged only after the Host ack, preserving device ownership, connection input rights and no replay after disconnect. Older Host and CodeX/ACP terminal environments supply the RC.1 input buffer limit. `session/projections` supports the new result discriminator; CodeX/ACP projections read only their own memory/history.

Validation covers the actual RC.1 npm Gateway/Peer implementation, core terminal state transitions, workspace type checks, automated tests, production builds (including Android Hermes export) and DSH bundle verification. Desktop UI, Android APK/device, independent Remote Web and encrypted cross-device E2E acceptance remain pending.

2026-10-17 boot compatibility fix: the RC.1 theme reads new font fields directly. A valid `ui-theme` section from a `0.2.0-rc.2` Host lacks those fields, causing `undefined.split` during theme initialization and blocking dependent modules. Remote fills absent display defaults in settings reads and successful write responses, preserving Host schemas, revisions, persistence and write authorization. The older Host may still reject unsupported new font settings. The installed official RC.1 theme bundle reproduced the failure and passed initialization with the corrected view, including validation against the old schema and response preservation checks. Plugin check/build, 20 related Gateway tests and bundle verification passed; actual cross-device boot recovery remains unverified.

### Historical implementation (not current maintenance targets)

**Breaking change notice:** Plugin `0.4.1` removes the earlier experimental
Remote business RPC surface (`sessions.*`, `session.*`, `permissions.respond`,
`sync.from`). In that release, Harness session traffic used the official rc.2
`ApiProxy` or the v0.1.2 Typert Remote Gateway, and this plugin does not provide
an adapter or wire-format translation for the old RPC surface.

Plugin `0.5.0` targets DeepSeek Harness `dsh-v0.2.0-rc.2` and retains compatibility with `dsh-v0.1.7-rc.1`, while also supporting `dsh-v0.1.6-alpha.2` and earlier settings hosts. It supports `dsh-v0.1.1-rc.2` through the legacy
official `ApiProxy`, and `dsh-v0.1.2-alpha.1`–`rc.1` through the
official Typert Remote Gateway. It also supports
`dsh-v0.1.5-rc.1`, `dsh-v0.1.6-alpha.1`, and `dsh-v0.2.0-rc.2` Session V3 through the official Typert Remote
Gateway; a `0.1.6` Host reports patch `6` and therefore selects the same Session V3
profile with no wire-format adapter. A `0.4.13` Client running rc.2 remains compatible
with older rc.2 Hosts through the legacy capability fallback. `0.5.0` also reads the
running Harness version from the 0.2.0 Desktop shell's `@deepseek-ai/dsh-desktop-host`
entrypoint as well as from the CLI entrypoint, so Hosts started by the current Desktop app
keep reporting `harnessVersion` and the version-gated workspace compatibility paths
(legacy `workspaceFiles/changes`, byte-range reads) stay active.

Remote Web/Desktop and the Android app also normalize released sessions that
still report the retired `code` agent preset to `ptc`, so old sessions can
resume on `dsh-v0.1.5-rc.1` or `dsh-v0.1.6-alpha.1` without changing DeepSeek Harness itself.

Desktop endpoints must use a compatible Harness carrier. Plugin `0.5.0` selects the legacy
ApiProxy path for rc.2 Hosts when that Host exposes it, and Session V3 Desktop clients can open
legacy v0.1.2 Typert Remote Hosts through Remote-side history and event normalization. Legacy
Typert clients still reject Session V3 Hosts before switching the native UI or mutating a Workspace.

In `0.5.0`, `workspaceTypes` remains an optional addition to the authenticated transport description. Harness and CodeX clients that do not consume this field keep using the existing capabilities. When a Host supplies it, Desktop and Android require a matching negotiated capability and an available type before entering that workspace; declarations cannot enable an unnegotiated API. ACP uses independent Cursor/AGY capabilities and workspace IDs, with no migration of unpublished ACP configurations or workspace identifiers.

</details>

## 早期更新探测

<details>
<summary>展开原始记录</summary>

2026-11-19：现有更新检查只读 npm 的 `xcodex-remote` dist-tags，而当前发行物位于 `ljx149/ds-harness-remote` 的 GitHub Releases；另有更新链接遗留指向 `liguobao`。因此仅发布新 Release 不会触发旧插件的更新提示。

本次改为启动时及每小时检查自己 fork 的 Releases（最近 100 条）。只识别 `xcodex-remote-<版本>` 且已上传同版本 tgz 的发行，忽略草稿、其他组件和非本仓库下载地址。按语义版本比较；测试版安装可检测测试发行，正式版不自动进入测试通道。失败保留上次成功结果，不阻塞启动。使用匿名公开 API，不发送登录凭据。发布后的提示需等待检查和状态刷新，不是即时推送。

这修复的是插件自身侧栏和设备页的更新提示。DSH 0.2.2 的 `dsh-plugin-manager` 中 `updateRefusal()` 明确只允许安装来源为同名 registry 包的原生更新。GitHub tgz 安装仍不能使用原生一键更新。要做到这一点还需准备 registry 发布和迁移安装来源，或另行设计 URL 更新能力；本次未修改 DSH 核心、未发布 npm。

旧版本的检查逻辑不会自动变化，需要先手动安装包含此修复的新版。单纯提交分支也不会产生更新提示，必须发布带同版本 tgz 的 Release。本次提交未发布新安装包。

验证：4 项更新检测测试、TypeScript 类型检查、bundle 构建和包结构校验通过；匿名请求真实 GitHub API，成功识别 `0.7.0-xcodex.3`。未做本轮 DSH 真机更新提示验收。

2026-11-19：此修复随 `0.7.0-xcodex.4` 打包发布，旧版用户需安装一次新包。自动下载安装仍未实现。

</details>

## 旧分支基线

<details>
<summary>展开原始记录</summary>

2026-11-20。用户反馈当前版本仍无流式输出，明确要求回到手机双端适配完成时的插件版本重新发行。

- 分支：`release/baseline-0.7.0-xcodex.5`，起点 `c92b8444`（0.7.0-xcodex.5）。
- 保留旧包名 `xcodex-remote`，只提高到 `0.7.0-xcodex.6`；插件业务源码除版本常量外与起点相同。
- 不包含 40a5448a 起的高级管理、队列、启动配置、进程管理重构，也不混入后来的重启目录、模型目录/分页或流式修复。
- 新包用于用户对比旧版体验；不宣称恢复流式功能或已验证用户电脑的体验。
- 当前 Xagent 开发分支保持不变，服务端、Nginx、DNS、证书和生产服务未修改。

### 安装

在 DSH 停止当前会话任务后，停用当前 `@xcoder/xagent`，再通过插件管理安装本包；两者使用相同插件 ID `vip.xcodex.remote` 与 Cordis 实例 `xcodex-remote`，不要同时启用。保留原登录/配置/会话目录；安装前备份本机插件数据，不选择清除数据。

包名不同，不保证插件管理器会把安装识别为原位更新。此包版本低于 0.8 系列，使用显式包安装。需要恢复时，停用此包并重新安装保留的 0.8.1-xagent.4。

存储 schema 仍为 version 1，与当前版一致；不代表所有新版本事件/启动设置都能被旧版解释。先用新建测试会话比较，不在未核对状态前恢复旧版不认识的待执行任务。

### 验证

使用 Node.js 24.9.0 / Linux。构建依赖复用现有锁定版本（锁文件相比当前仅 workspace 包名别名不同），不更新依赖。所有测试与构建串行经过 `scripts/check-with-budget.py`，内存/CPU 上限取空闲资源三分之一与 2 GiB/单核较小值；结束清理检查组。

插件测试共 87 文件 / 722 项通过：首轮 721 项通过，另一个 Android 依赖测试在补齐新工作树依赖链接后单独复测通过。手机真机、用户 macOS 与真实 Agent 聊天待用户验收。

- 源码/测试类型检查、bundle 构建及校验通过；包含 329 文件，敏感配置文件名检查通过。
- 包外 npm 安装（跳过安装脚本及可选原生依赖），提供精确 rc.5 Host 的 Connection peer 后插件入口 import 通过，CLI --help 通过；不等同原生桌面/真实会话验收。
- Host bundle 与 c92b8444 比较，去除源码路径注释及版本常量后完全一致；Client bundle 无差异。
- 包路径：`/root/xagent-baseline-release/xcodex-remote-0.7.0-xcodex.6.tgz`。
- SHA-256：`5b34410ad7ab8b5a30717900557a2afa22e16d9a3911b3fb95fb73c00973e4cc`。
- 发布地址：https://github.com/ljx149/ds-harness-remote/releases/tag/xcodex-remote-0.7.0-xcodex.6
- GitHub 预览包；未发布 npm。源码提交以发行标签为准。

</details>

## 托管测试版

<details>
<summary>展开原始记录</summary>

仅供版本追溯，安装请看[当前说明](../../README.md)。

### Xcodex Remote 0.7.0-xcodex.1 测试版

在 DSH 原生侧栏按工作区创建和继续 Codex / Claude 会话，区分 Agent Logo，使用本机 CLI 模型目录。插件页面仅保留登录相关内容。新功能默认开启；显式 managedAgents.enabled=false 仍生效。

验证：原生 DSH 0.2.2 隔离界面、测试 Provider 聊天、模型菜单和目录隔离通过；真实 Claude 回复通过。真实 Codex 在当前测试机启动失败；手机/平板真机、原生审批 UI 和 Orca 高级管理迁移仍未完成。

安装：在 DSH 插件管理页使用附件 tgz 地址安装 xcodex-remote。同名旧版若提示已安装，需先移除旧插件再安装新版（会停止电脑插件的任务，请等会话结束再操作）。本次不更换插件标识，不修改官方插件。

DSH 原生更新按钮只支持 registry 来源。当前包尚未发布 npm；之前 tgz 安装不会自动出现更新按钮。后续需发布 npm 并一次性切换安装来源。

SHA-256: e09f0fffc01777a5cf42f8d0b2a3dbdcb84e821d812656b32918cd73ecc7ce3a

发布目标：用户 fork 的 feat/orca-agent-management 分支及同名版本 GitHub prerelease。生产服务不在本次变更范围。

### Xcodex Remote 0.7.0-xcodex.2

#### 修复空会话和自动标题

- 空白状态按用户是否发送过消息判断；模型初始化、模型选择、重命名及初始化诊断不会把草稿变为正式对话。切换其他会话后，DSH 原生列表隐藏未聊天草稿，不删除数据。
- 首条用户消息生成简短标题（文本回退标题，不额外调用模型）；持久化原生 session/title 事件。保留手动标题，重启后仍有效。
- 对旧版有消息但仍为默认名字的会话，从已有首条消息派生展示标题；不覆盖已有自定义名字。
- 手动重命名返回原生所需 seq，并同步持久事件。

验证：Backend/Gateway/Store 36 项测试通过；补充初始化诊断仍保持空白的回归测试后 Backend 20 项再次通过；TypeScript、构建与包结构校验通过。本轮未重新运行手机/桌面真机 UI，不将回归测试当作真机验收。

此版本仍是测试版；完整 Orca 迁移与手机真机验收未完成。安装方式与上版相同，旧 tgz 安装不能使用 registry 更新按钮。

SHA-256: f946608c4606e263d83e9d9e7234bfb3930a9c949280c86ea45de3cccef3d11a

### Xcodex Remote 0.7.0-xcodex.3

修复外部会话的归档与模型摘要命名，分支 `feat/orca-agent-management`。不修改生产服务、DNS、Nginx 或证书。

#### 行为

- 原生 `workspace/archiveSession` / `workspace/unarchiveSession` 接到插件会话存储；归档是可恢复隐藏，不永久删除历史。原生和插件归档列表在响应、工作区快照及增量订阅中合并。
- 正在执行的会话先返回原生 `workspace/session-active` 及活动信息，仅明确 `stopActivity: true` 才取消目标任务并归档。账号、Host、工作区归属检查不变。
- 首次接受消息后，使用对应 Agent 的当前模型（未选定时沿用本机 Agent 默认配置）独立生成摘要标题。Claude 禁用工具/MCP/钩子且不保存命名会话；Codex 使用 Orca 的临时只读后台命令模式。该请求不插入正常对话，不导入命名会话。
- 命名输入最多 8000 字符、进程输出最多 128 KiB、超时 45 秒；每条会话只尝试一次，不自动重试未知结果。失败保留首条消息标题。手动命名优先，退出账号后晚到结果不写入标题，Host 关闭会终止命名任务。
- 归档状态保存在现有 v1 操作记录中，旧快照可直接读取，未新增旧版不能解析的存储字段；退回旧插件会失去归档展示能力，但不会因新字段无法加载数据。

#### 验证

Linux / Node.js 24.9.0：插件全量 85 文件、710 项测试通过；最终归档存储兼容调整后重新运行 Backend/Gateway/Store/Title 46 项测试和类型检查。完整 TypeScript 编译、bundle 构建、包结构校验通过；tgz 包外解压后使用已安装 DSH 0.2.2 的共享 connection peer 成功导入 Host 入口。未把裸解压等同完整插件安装或原生 UI 验收。

真实 Claude 独立命名返回“排查登录接口401并修复凭证刷新”。真实 Codex 命名在当前服务器既有环境中启动失败，保留 fallback；不能声称 Codex 实际摘要命名已通过。无本轮 DSH 原生页面、手机/平板或 macOS/Windows 真机验收。完整 Orca 管理子系统迁移仍未完成。

#### 安装

GitHub Release 的 `.tgz` 安装方式与上版一致。尚未发布 npm registry，URL 安装不能使用 DSH 的 registry 更新按钮；更新时等待任务结束后安装新包。远程服务无需重启。

SHA-256: 52cba3e734981b94fb4f8b7853bfe1f42fa20fea9199a9137b68d355a5d9a271

### Xcodex Remote 0.7.0-xcodex.4

包含 `602c29f0` 的 GitHub Releases 更新发现修复，以及此前的会话归档/恢复和模型摘要标题。

- 启动时及每小时匿名检查 `ljx149/ds-harness-remote` Releases，按语义版本识别已上传插件 tgz 的发行。
- 测试版可发现新测试版；正式版不自动进入测试通道。错误和限流不阻塞启动，保留上次成功检查结果。
- 插件侧栏/设备页提示和下载入口指向自己的 fork。
- **这是自动检查并提示更新，不是自动下载/安装。** DSH 原生更新按钮仍不支持 URL/tgz 来源。旧用户先安装本版；以后看到提示仍需安装新版包。
- 本次不修改远程服务端、Nginx、DNS 或证书，不发布 npm registry。

验证：更新发现、托管会话相关测试、完整 TypeScript 编译、bundle 及包结构检查；最终验证结果和 SHA-256 在发布时补充。未将包外加载等同于 DSH 真机更新验收。

50 项针对性测试、完整编译、bundle/包结构检查通过。Linux / Node.js 24.9.0。

SHA-256: c0316278c905255ec156c08d9899aebba187660617252b79f732cafeff8e81fb

### Xcodex Remote 0.7.0-xcodex.5

修复电脑侧栏 Agent 新建入口：此前发现请求仅执行一次且吞掉错误，无可用列表时整个入口隐藏；没有现有活跃会话时按钮禁用。现始终保留入口、显示加载/失败并提供重试；可选工作区，空目录也能创建 Claude Code 或 Codex 会话。多个工作区且没有当前会话时要求明确选择，不默认其他目录。未知创建结果的显式重试复用 operationId。

原生 DSH 会话不添加 Logo，Claude Code 与 Codex 保留标识。包含前一提交的手机能力契约和重启后直接续接修复，未修改登录、中继服务、Nginx/DNS或证书。

入口仍是电脑左侧栏底部“+ Agent 对话”；DSH 自己的“新会话”按钮保持创建原生会话。不是在已经开始的会话中切换 Agent。

验证：41 项定向测试通过（5 项 UI 状态/动作测试、36 项后端和网关测试）。UI 测试是组件 Hook 状态与动作测试，不是真实 DSH 界面或真实 CLI 验收。类型、构建、包检查和 SHA-256 随发布结果补充。

测试在生产机上串行执行，限制两个 CPU 核心及最多4 GiB内存；没有停止或重启已有服务。用户电脑安装后需验证实际交互。

完整源码与测试类型检查、bundle 构建及包结构检查通过。正式包检查未包含 .env、.npmrc、Git 元数据或 credentials.json。

SHA-256: `65fe026dc6df3bf2b31268fd706783ef8c5858da766a2c43ef563e8784d49715`

发布包在仓库外解压并提供 DSH peer dependencies 后成功导入，确认插件入口可加载；未将独立加载视为 DSH 真机点击或真实 Agent 验收。

</details>

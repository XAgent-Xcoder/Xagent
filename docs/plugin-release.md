# Xagent 插件发布

DSH 插件管理的仓库安装地址为 `https://github.com/XAgent-Xcoder/Xagent.git`。每次正式交付以同一份 main 提交生成仓库根包和 GitHub Release 附件。Host 与桌面前端一起发布。手机 App 和服务端各自发布。

> 本仓插件只推送 `xagent-<版本>` 标签。Android 独立仓的 `vX.Y.Z` 约定不能套用到这里。旧组合发布与镜像推送已移除。只推送本次标签，不使用 `git push --tags`。旧 `scripts/install.sh` 仅提示迁移并返回失败，不安装软件或配置服务。

## 1. 准备版本

选用尚未发布且高于上一版的版本号。测试版沿用 `X.Y.Z-xagent.N`，稳定版使用 `X.Y.Z`。以下以 `0.7.1-xagent.2` 为例。确认远端 main 与待发改动，再执行：

```sh
version=0.7.1-xagent.2
node scripts/set-plugin-version.mjs "$version"
```

脚本更新根包、插件子包、两份 DSH manifest、运行时版本和安装示例。保留包名 `xagent`、Component ID `vip.xcodex.remote`、Cordis 实例 ID `xcodex-remote` 和已有数据目录。

## 2. 构建并验收

使用 Node 24.9.0 和 pnpm 9.15.4。在开发环境从仓库根目录串行执行。生产机的每条安装、构建、检查和测试命令都须通过 `python3 scripts/check-with-budget.py COMMAND ...` 执行。

```sh
pnpm install --frozen-lockfile
NODE_ENV=production pnpm --workspace-concurrency=1 --filter '{packages/plugin}...' -r build
node scripts/verify-dsh-plugin.mjs
pnpm --dir packages/plugin check
pnpm --dir packages/plugin test
```

检查差异并提交版本文件、安装示例以及两个构建产物 `packages/plugin/dist/index.js` 和 `packages/plugin/dist/client.github.js`，用中文说明本版改动。将发布提交合入 main。先用独立 DSH profile 验证仓库安装，重启后确认插件入口出现、Host 上线、设备端能继续已有会话。升级场景用装有上一版的测试 profile 核对账号、设备和会话是否保留。记录 DSH 版本、安装方式和实测结果。

## 3. 触发 GitHub Release

确认本次获准对外发布后，在含发布提交的 main 上执行：

```sh
git fetch origin main --tags
test "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" &&
  git tag -a "xagent-$version" -m "发布 Xagent 插件 $version" HEAD &&
  git push origin "refs/tags/xagent-$version"
```

GitHub Actions 的 **Xagent plugin release** 核对标签、版本和 main 归属，重新构建并比对已提交的两个 bundle，执行插件检查与测试。从标签提交的干净文件树打根包，逐项比对包内文件，上传 `xagent-<版本>.tgz` 和 `SHA256SUMS.txt`，从草稿回读并校验附件后公开。带 `-xagent.N` 的版本标记为预发布。此流程仅向本仓库 GitHub Releases 交付插件。

## 4. 发布后核对与恢复

- 在 [Releases](https://github.com/XAgent-Xcoder/Xagent/releases) 找到对应标签，下载两个附件并在同一目录执行 `shasum -a 256 -c SHA256SUMS.txt`。用独立 profile 从该 tgz 安装并重启，核对入口、Host 运行版本和本版修改。记录发布提交、Release 链接和实测结果。
- 仓库 URL 安装可能沿用 profile 锁定的旧提交。遇到“已安装但界面没变”，同时核对 profile 锁文件中的 Git SHA、已安装包版本和两个 bundle。要复现某个已发布版本，直接使用该版本的 tgz。
- 更新检查在启动时和之后每小时查询 GitHub Releases。稳定版只提示稳定版，测试版可以发现更高的测试版和稳定版。发布页公开且附件名正确后才能被识别。
- 网络或上传失败时在 Actions 重跑原任务，已有草稿可继续上传。需要改代码时修复后使用新版本、新标签。已公开的标签和附件保持原样。用户需要回退时，从上一版 Release 下载 tgz 安装，重启后核对版本与功能。

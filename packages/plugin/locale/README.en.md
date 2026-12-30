# Xagent

Continue DSH, Claude Code and Codex sessions from your phone or another computer. Tasks run on the work computer, and your phone can alert you to pending approvals, questions, completion or failure (client and server push must be configured).

## What it does

Continue a native DSH conversation or create a managed Claude Code or Codex session in a DSH workspace; open the same conversation on your phone or another computer to follow progress, send messages, answer questions and handle approvals. Tasks use the work computer's directories, CLI and sign-in configuration.

## Supported sessions

- Native DSH conversations.
- Claude Code and Codex sessions managed by the Xagent plugin.
- Processes started in an external terminal or another app are not attached automatically.

## First-time setup

1. **Sign in on the work computer.** On the installed Xagent plugin page in DSH, click "Remote settings" to open the account area, then click "Sign in via browser ↗" to authorize your Xcodex account. The default remote service is [agent.xcodex.vip](https://agent.xcodex.vip); confirm the work computer is online.

If the plugin is not installed yet, install `https://github.com/XAgent-Xcoder/Xagent.git` from DSH plugin management and restart DSH; get a specific version from [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases). Disable any legacy Xcodex Remote installation first.

## Connect from your phone

1. Install [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) or [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android), then sign in with the same Xcodex account as the work computer.
2. **Android:** the app may start on “当前主机：本机” (Current host: This device). In the host selector, choose “连接电脑或服务器” (Connect to a computer or server) to open DSH Remote, then sign in with the same Xcodex account.
3. Select the work computer, workspace and conversation to open the original session.

## Connect from another computer

1. Install and open the Xagent plugin in DSH on that computer, then sign in with the same Xcodex account from "Remote settings".
2. Select "Connect to a computer", choose the online device, open a workspace and select the existing conversation.

## Requirements

- The work computer runs DSH 0.2.0-rc.1 or later with this plugin enabled and online.
- All devices use the same Xcodex account and service URL; the default is [agent.xcodex.vip](https://agent.xcodex.vip).
- Before using Claude Code or Codex sessions, install and configure the matching CLI on the work computer; the model catalog comes from that computer.
- To self-host, build the server from this repository following the [server deployment guide](https://github.com/XAgent-Xcoder/Xagent/blob/main/apps/server/README.md) and point the work computer and clients to the same service URL. Configure APNs and FCM separately.

## Links

[Project](https://github.com/XAgent-Xcoder/Xagent) · [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) · [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) · [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android) · [Server deployment](https://github.com/XAgent-Xcoder/Xagent/blob/main/apps/server/README.md) · [agent.xcodex.vip](https://agent.xcodex.vip) · [ds-harness-remote](https://github.com/liguobao/ds-harness-remote) · [MIT](https://github.com/XAgent-Xcoder/Xagent/blob/main/LICENSE) · [Orca](https://github.com/XAgent-Xcoder/Xagent/blob/main/packages/plugin/ORCA-LICENSE)

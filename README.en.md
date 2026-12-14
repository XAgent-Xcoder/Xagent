<p align="center">
  <img src="icon.png" width="80" alt="Xagent">
</p>

<h1 align="center">Xagent Desktop Plugin</h1>

<p align="center"><strong>Leave the task running on your computer. Your phone will let you know when it needs you.</strong></p>

<p align="center">
  Use DSH, Claude Code, and Codex from a DeepSeek Harness workspace.<br>Continue the same conversation on your phone or another computer.
</p>

<p align="center">
  <a href="#get-started">Install and connect</a> · <a href="https://github.com/XAgent-Xcoder/Xagent-IOS">iOS client</a> · <a href="https://github.com/XAgent-Xcoder/Xagent-Android">Android client</a> · <a href="#development">Development</a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <a href="docs/assets/readme/cross-device-sync.png"><img src="docs/assets/readme/cross-device-sync.png" width="100%" alt="Cross-device workflow on desktop DSH, iPhone, and Android"></a>
</p>

## Start on your computer, continue on another device

- **Choose an agent.** Use native DSH sessions or start a managed Claude Code or Codex session in your DSH workspace. The tools run on the host computer with its own CLI and model configuration.
- **Open the original conversation.** Select the same computer, workspace, and conversation from a mobile client or the Xagent plugin on another computer.
- **Get notified when a task needs you.** Choose events and target devices in the desktop plugin. Approval, question, completion, and failure reminders are available when push delivery is configured. iOS can also show Live Activities. Android can show a system task card on supported devices.

<p align="center">
  <a href="docs/assets/readme/desktop-plugin-panel.jpg"><img src="docs/assets/readme/desktop-plugin-panel.jpg" width="100%" alt="Xagent device management, agent selection, and mobile notifications in DSH"></a>
</p>

## Get started

1. In DSH plugin management, install `https://github.com/XAgent-Xcoder/Xagent.git` and restart DSH.
2. Open Xagent and sign in with your Xcodex account. The default service is [agent.xcodex.vip](https://agent.xcodex.vip). Install and configure the Claude Code or Codex CLI on the host before starting a managed session.
3. Start a session in a DSH workspace. On another computer, select the host from the Xagent plugin. On mobile, sign in to the same account and select the host, workspace, and session.

To pin a version, download its `.tgz` and `SHA256SUMS.txt` from [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases). Verify the checksum, then install the archive in DSH plugin management or use the CLI:

```sh
shasum -a 256 -c SHA256SUMS.txt
dsh plugin --profile desktop add -w /path/to/xagent-VERSION.tgz
```

Use `web` for a Web profile and restart DSH after installation. The package is named `xagent`. Keep legacy packages disabled alongside it. See the [release and rollback guide](docs/plugin-release.md).

## How it works

Agents run on the host computer with its workspace and CLI configuration. The [plugin gateway](packages/plugin/src/managed-agent-gateway.ts) routes native DSH and managed sessions. Clients use the host session ID to resume the conversation, receive streaming replies and tool activity, and respond to approvals or questions. Model selection and other operations depend on capabilities advertised by the host. Standalone CLI and GUI processes started outside Xagent are not automatically attached.

The [remote service](apps/server/src/gateway.ts) handles device discovery, signaling, and relay. Client and host establish a Noise-encrypted session over the selected direct or relayed transport. Background notifications use a separate APNs or FCM delivery path when configured. [Architecture](docs/architecture.md) · [Network paths](docs/architecture/network.md) · [Encryption](docs/architecture/end-to-end-encryption.md)

The host reports task status to the server for notification delivery. Signed-in iPhones can still receive account alerts under their own preferences even when deselected in the plugin.

## Self-hosting and roadmap

To run your own service, [build the server from this repository](apps/server/README.md) and point the host and clients at the same URL. Configure APNs and FCM separately.

Today you choose the agent for a workspace session. We plan to add a single task inbox with automatic routing and roles such as UI designer, UX designer and developer.

## Development

Use Node 24.9.0 and pnpm 9.15.4. Run the commands from the repository root:

```sh
pnpm install --frozen-lockfile
NODE_ENV=production pnpm --workspace-concurrency=1 --filter '{packages/plugin}...' -r build
node scripts/verify-dsh-plugin.mjs
pnpm --dir packages/plugin check
```

[Plugin source](packages/plugin/src/) · [Server source](apps/server/src/) · [Development workflow](docs/development-workflow.md) · [Release process](docs/plugin-release.md) · [Documentation index](docs/README.md)

## Contributing

See the [contribution guide](CONTRIBUTING.md). Pull requests are welcome, including documentation, translations, tests, bug fixes and new features. Open an issue if you would like to discuss an idea first. [Pull Requests](https://github.com/XAgent-Xcoder/Xagent/pulls)

## License

[MIT](LICENSE). Xagent draws on [ds-harness-remote](https://github.com/liguobao/ds-harness-remote). Orca-derived Agent management code retains its [original license](packages/plugin/ORCA-LICENSE). See the [provenance notes](packages/plugin/src/managed-agents/EXTRACTION.md).

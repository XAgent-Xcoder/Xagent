<p align="center">
  <img src="icon.png" width="80" alt="Xagent">
</p>

<h1 align="center">Xagent デスクトッププラグイン</h1>

<p align="center"><strong>作業はパソコンで続行。対応が必要になったらスマートフォンに通知。</strong></p>

<p align="center">
  DeepSeek Harness のワークスペースで DSH、Claude Code、Codex を利用できます。<br>スマートフォンや別のパソコンから同じ会話を開けます。
</p>

<p align="center">
  <a href="#インストール">インストール</a> · <a href="https://github.com/XAgent-Xcoder/Xagent-IOS">iOS クライアント</a> · <a href="https://github.com/XAgent-Xcoder/Xagent-Android">Android クライアント</a>
</p>

<p align="center">
  <a href="README.md">简体中文</a> · <a href="README.en.md">English</a>
</p>

<p align="center">
  <a href="docs/assets/readme/cross-device-sync.png"><img src="docs/assets/readme/cross-device-sync.png" width="100%" alt="デスクトップ DSH、iPhone、Android の連携イメージ"></a>
</p>

## インストール

DSH のプラグイン管理に `https://github.com/XAgent-Xcoder/Xagent.git` を入力してインストールできます。バージョンを固定する場合は [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) の配布ファイルを使用してください。パッケージ名は `xagent` で、npm には未公開です。対応する `.tgz` を DSH のプラグイン管理からインストールするか、次のコマンドを使用してください。

同じリリースの `SHA256SUMS.txt` と配布ファイルを同じディレクトリに保存し、チェックサムを確認します。

```sh
shasum -a 256 -c SHA256SUMS.txt
dsh plugin --profile desktop add -w /path/to/xagent-VERSION.tgz
```

Web profile では `desktop` を `web` に変更してください。インストール後は DSH を再起動します。

プラグイン画面で Xcodex アカウントにログインします。既定のサーバーは [agent.xcodex.vip](https://agent.xcodex.vip) です。メールアドレスとパスワード、または Google ログインを利用できます。モバイル端末でも同じアカウントを使用します。

利用する Agent は PC にインストールして設定してください。旧 `@xcoder/xagent` パッケージとの同時有効化は避けてください。

機能・設定・検証範囲は [会話機能の記録](docs/design/baseline-chat-restoration.md)、今後の作業は [TODO](TODO.md) を参照してください。

<p align="center">
  <a href="docs/assets/readme/desktop-plugin-panel.jpg"><img src="docs/assets/readme/desktop-plugin-panel.jpg" width="100%" alt="DSH 内の Xagent デバイス管理、エージェント選択、スマートフォン通知の画面"></a>
</p>

## セルフホストと今後の計画

[サーバーの構築手順](apps/server/README.md)に従い、ホストとクライアントで同じ接続先を指定します。APNs と FCM は別途設定してください。プラグインで選択を解除しても、iPhone 側の設定に応じて同一アカウントの通知が届く場合があります。

現在はワークスペースで Agent を選びます。外部で起動した CLI には自動接続しません。今後は一つの窓口でタスクを受け付け、UI デザインや開発などの役割に応じて自動で振り分ける予定です。

## コントリビューション

[貢献ガイド](CONTRIBUTING.md)をご覧ください。ドキュメント、翻訳、テスト、不具合の修正、新機能など、プルリクエストを歓迎します。アイデアを相談したい場合は、Issue から始めることもできます。 [Pull Requests](https://github.com/XAgent-Xcoder/Xagent/pulls)

## 参考・ライセンス

本プロジェクトは [ds-harness-remote](https://github.com/liguobao/ds-harness-remote) の設計と実装を参考にしています。

[MIT ライセンス](LICENSE) を採用しています。Agent 管理に使用した Orca コードの [ライセンス](packages/plugin/ORCA-LICENSE) と [実装記録](packages/plugin/src/managed-agents/EXTRACTION.md) を含め、必要な著作権・ライセンス表記を保持しています。

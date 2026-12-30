# Xagent

スマートフォンや別のパソコンから、仕事用パソコンの DSH、Claude Code、Codex のセッションを続けられます。タスクは仕事用パソコンで実行され、承認待ち・回答待ち・完了・失敗をスマートフォンに通知できます（クライアントとサーバーのプッシュ設定が必要です）。

## 用途

DSH ワークスペースでネイティブの DSH 会話を続けるか、Xagent プラグインが管理する Claude Code・Codex セッションを作成します。スマートフォンや別のパソコンで元の会話を開き、進捗の確認、メッセージ送信、質問への回答、承認の操作ができます。タスクは仕事用パソコンのディレクトリ、CLI、ログイン設定をそのまま使います。

## 対応するセッション

- ネイティブの DSH 会話。
- Xagent プラグインが管理する Claude Code・Codex セッション。
- 外部ターミナルや他のアプリで起動したプロセスは自動的には表示されません。

## 初回設定

1. **仕事用パソコンでログイン**。DSH にインストール済みの Xagent プラグイン画面で「Remote settings」を開き、アカウント欄の「Sign in via browser ↗」から Xcodex アカウントを認可します。既定のリモートサービスは [agent.xcodex.vip](https://agent.xcodex.vip) です。仕事用パソコンがオンラインであることを確認してください。

プラグインが未インストールの場合は、DSH のプラグイン管理で `https://github.com/XAgent-Xcoder/Xagent.git` をインストールして DSH を再起動します。特定のバージョンは [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) から取得してください。旧 Xcodex Remote は先に無効にしてください。

## スマートフォンから接続

1. [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) または [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android) をインストールし、仕事用パソコンと同じ Xcodex アカウントでログインします。
2. **Android**：初期状態が「当前主机：本机」（現在のホスト：この端末）のままになる場合があります。ホスト選択で「连接电脑或服务器」（パソコンまたはサーバーに接続）を選んで DSH Remote に入り、同じ Xcodex アカウントでログインします。
3. 仕事用パソコン、ワークスペース、会話を選択し、元のセッションを開きます。

## 別のパソコンから接続

1. そのパソコンの DSH に Xagent プラグインをインストールして開き、同じく「Remote settings」から同じ Xcodex アカウントでログインします。
2. 「Connect to a computer」を選び、オンラインのパソコンを選択して、ワークスペースを開き既存の会話を開きます。

## 利用条件

- 仕事用パソコンで DSH 0.2.0-rc.1 以降が動作し、このプラグインが有効でオンラインであること。
- すべての端末が同じ Xcodex アカウントと同じサービス URL を使うこと。既定は [agent.xcodex.vip](https://agent.xcodex.vip) です。
- Claude Code・Codex のセッションを使う前に、仕事用パソコンに対応する CLI をインストールして設定してください。モデル一覧は仕事用パソコンから提供されます。
- セルフホストの場合は、[サーバー展開ガイド](https://github.com/XAgent-Xcoder/Xagent/blob/main/apps/server/README.md)に従ってこのリポジトリからサーバーを構築し、仕事用パソコンとクライアントで同じサービス URL を指定します。APNs と FCM は別途設定が必要です。

## リンク

[プロジェクト](https://github.com/XAgent-Xcoder/Xagent) · [GitHub Releases](https://github.com/XAgent-Xcoder/Xagent/releases) · [Xagent for iOS](https://github.com/XAgent-Xcoder/Xagent-IOS) · [Xagent for Android](https://github.com/XAgent-Xcoder/Xagent-Android) · [サーバー展開](https://github.com/XAgent-Xcoder/Xagent/blob/main/apps/server/README.md) · [agent.xcodex.vip](https://agent.xcodex.vip) · [ds-harness-remote](https://github.com/liguobao/ds-harness-remote) · [MIT](https://github.com/XAgent-Xcoder/Xagent/blob/main/LICENSE) · [Orca](https://github.com/XAgent-Xcoder/Xagent/blob/main/packages/plugin/ORCA-LICENSE)

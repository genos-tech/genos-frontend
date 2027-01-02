<!-- Generated from genos-docs/marketing/blog/ja/install-genos-plugin-claude-code.md. Run npm run blog:sync; do not edit this copy directly. -->

![設定の接続済みアプリ、AI を接続する:Claude Code タブに、Genos プラグインを追加してインストールする2行のコマンド](/lp/guide/ja/connect.webp)

Claude Code に、貼り付けた文章ではなく、実際のタスクを見て作業してほしい。Genos には、すぐ使えるコマンドの入ったプラグインがあると聞きました。ただ、プラグインは入れて満足すると、気づいたときには何版も古くなっているものです。

## 何が難しいのか

コネクタを手作業で設定するには、アドレスを探して追加し、サインインし、さらに自分の作業の進め方を Claude に説明し直す必要があります。最新に保つ作業は別にあり、誰も予定に入れません。

サードパーティのプラグイン配布元は、既定では Claude Code が自動で更新しません([Claude Code のドキュメント](https://code.claude.com/docs/en/discover-plugins))。頼りにしているスキルが、知らないうちに古くなります。

## Genos でできること

Genos プラグインは、Claude Code のチャットで実行する 2 行のコマンドで入ります。

```flow
プラグインを追加
/mcp でサインイン
/genos:setup を実行
更新して /genos:sync
```

1. `/plugin marketplace add genos-tech/genos-claude-plugin` を実行し、続けて `/plugin install genos@genos` を実行します。VS Code では代わりに `/plugins` と入力し、Marketplaces で `genos-tech/genos-claude-plugin` を追加してから、Plugins で genos（from genos）をインストールします。
2. `/mcp` を実行して、自分の Genos アカウントでサインインします。チームと、Claude に許可する内容を選びます。API キーは使いません。
3. `/genos:setup` を実行します。接続を確認し、「はい」と答えた場合だけ、Genos のルールを選んだメモリーファイルに保存します。

ターミナルでは、最新に保つために一度だけスイッチを入れます。**/plugin → Marketplaces → genos → auto-update** です。オンにすると、セッションの開始後に Claude Code がプラグインの新しい版を取り込みます。`/reload-plugins` を実行するか、新しいセッションを始めて読み込み、`/genos:sync` を実行します。ルールの変更点を見せたうえで、「はい」と答えた場合だけ Genos の部分を置き換えます。自分で書いた行は残ります。

新しい版が公開されると、フックが 1 日に 1 回までお知らせします。`GENOS_HOOKS=off` で止められます。

## 得られること

プラグインには、名前で呼べるスキルが 18 個入っています。たとえば、今日対応が必要なものを出す `/genos:catchup`、`/genos:create-task`、`/genos:plan-project`、`/genos:record-decision`、`/genos:meeting-notes`、`/genos:handoff` です。依頼の内容に合えば、Claude が自分で選ぶこともあります。

- 朝の確認と夕方の振り返りが、それぞれ 1 コマンドで済む。
- タスクが、置き場所とつながりを持って作られる。
- 決定や引き継ぎが、チームが探せる場所に残る。

claude.ai と Claude Desktop では、**AI を接続する** のパネルが Claude のディレクトリから始まり、zip は代わりの手段です。そちらの版はスキルが 17 個で、フックはなく、セットアップがファイルを書くこともありません。

## 始め方

1. **設定 → Developer → 接続済みアプリ → AI を接続する** を開き、**Claude Code** を選びます。
2. 上の方法でプラグインを追加し、`/mcp`、`/genos:setup` の順に実行します。ターミナルでは自動更新を一度オンにします。
3. `/genos:catchup` と入力してみます。

接続には Core プラン以上が必要です。キーなしのサインインは英語の記事 [Connect Claude without an API key](/blog/connect-claude-without-an-api-key) を、Genos の中で自分で書くスキルは英語の記事 [Type / to repeat what works](/blog/run-a-skill-with-slash) をご覧ください。

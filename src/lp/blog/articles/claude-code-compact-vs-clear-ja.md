<!-- Generated from genos-docs/marketing/blog/ja/claude-code-compact-vs-clear.md. Run npm run blog:sync; do not edit this copy directly. -->

```flow
同じ作業でコンテキストが一杯 → 残す内容を指定して /compact
作業が終わった・別の作業に移る → HANDOFF.md を書いてから /clear
翌日・別の人や別のマシン → 新しいセッションで HANDOFF.md を読む
```

2時間作業すると、コンテキストはほぼ一杯です。圧縮するか、リセットするか、いったん終えて明日やり直すか。プロンプトからは似た操作に見えますが、残るものが違います。その違いで、「なぜ固定間隔ではなく指数バックオフにしたのか」を Claude が覚えているかどうかが決まります。

以下は 2026-12-18 に Anthropic の Claude Code 公式ドキュメントで確認し、Claude Code 2.1.352 で試した内容です。

## 何が難しいのか

三つの操作で残るものは次のとおりです。

|                                               | `/compact`                                 | `/clear`                           | 新しいセッション       | `claude --continue` |
| --------------------------------------------- | ------------------------------------------ | ---------------------------------- | ---------------------- | ------------------- |
| 会話                                          | 要約に置き換わる                           | コンテキストから消える             | コンテキストから消える | すべて戻る          |
| プロジェクト直下の `CLAUDE.md`                | ディスクから読み直す                       | 新たに読み込む                     | 新たに読み込む         | 読み込む            |
| 自動メモリ(`MEMORY.md` の先頭200行または25KB) | ディスクから読み直す                       | 新たに読み込む                     | 新たに読み込む         | 読み込む            |
| プランモードで書いたプラン                    | ディスクから読み直す                       | 記載なし                           | 記載なし               | 会話と一緒に戻る    |
| バックグラウンドのコマンドとサブエージェント  | 動き続ける                                 | 記載なし                           | 記載なし               | 記載なし            |
| ディスク上のファイル・git                     | 変わらない                                 | 変わらない                         | 変わらない             | 変わらない          |
| `~/.claude/projects/` の会話ログ              | 残る(試したところ圧縮前の発言も残っていた) | 残る。`/resume` で前の会話を開ける | 残る                   | 同じファイルに追記  |

出典:[コマンド一覧](https://code.claude.com/docs/en/commands)、[コンテキストウィンドウ](https://code.claude.com/docs/en/context-window)の「What survives compaction」の表、[メモリ](https://code.claude.com/docs/ja/memory)、[よく使うワークフロー](https://code.claude.com/docs/en/common-workflows)。

公式の説明では、`/compact` は「これまでの会話を要約してコンテキストを空ける」、`/clear` は「空のコンテキストで新しい会話を始める」(別名 `/reset`、`/new`)です。要約は「依頼と主要なコードは残すが、会話の初めの細かい指示は失われることがある」とされています([How Claude Code works](https://code.claude.com/docs/en/how-claude-code-works))。

### 2分でできる確認

空のフォルダの `CLAUDE.md` に「コードネームは HERON」とだけ書き、`claude -p` と `--resume` で一歩ずつ試しました。

1. 決めごとを三つ伝える(D1 リトライは上限30秒の指数バックオフ、D2 Postgres のまま Redis は入れない、D3 リリースは 2027-01-12)。
2. `/compact Keep only the file names touched; drop everything else` を実行する。
3. ツールを使わずに「D1〜D3 とコードネームを。分からなければ unknown」と聞く。
4. 同じフォルダの新しいセッションで同じことを聞く。

圧縮後も三つの決めごとと HERON はすべて残りました。「ほかは捨てて」と指示したのにです。要約には、ユーザーの発言がすべて書かれていました。新しいセッションでは D1〜D3 は unknown、分かったのは `CLAUDE.md` にある HERON だけでした。

短い会話なら、圧縮で残るのは**自分が言ったこと**です。削られるのは **Claude が調べて考えたこと**:ツールの出力、行き止まりになった試み、決めた理由の細部です。長いセッションで「消えた」と報告されているのはこの部分です([issue #17428](https://github.com/anthropics/claude-code/issues/17428) 117リアクション、[issue #27242](https://github.com/anthropics/claude-code/issues/27242) 94)。自分の長いセッションでも、圧縮の前後に「重要な決めごと三つと理由」を聞いて比べてみてください。

### 使い分け

- **同じ作業でコンテキストが一杯:残す内容を書いて `/compact`。** 例:`/compact 決めたことと理由、変更したファイル、失敗しているテスト名を残す`
- **別の作業に移る:`/clear`。** [コストのページ](https://code.claude.com/docs/en/costs)も作業の切り替えで勧めています。`/compact` は会話全体を読むので大きな会話の圧縮はそれ自体が大きなリクエストになり、`/clear` はコストがかかりません。
- **間違った方向に進んだ:`/rewind`(Esc を2回)。** 要約せず、選んだ地点より後の発言を捨てます。
- **翌日、別のマシン、別の人:新しいセッションと引き継ぎファイル。** 会話は持ち運べませんが、ファイルは持ち運べます。

毎回の圧縮で守らせたいことは、プロジェクトの `CLAUDE.md` の `# Compact instructions` に書きます。使用量は `/context` で確認できます。自動圧縮のタイミングは `/autocompact`、設定 `autoCompactWindow`、環境変数 `CLAUDE_CODE_AUTO_COMPACT_WINDOW` で変えられ、`autoCompactEnabled` で止められます。

## 始め方

`/clear` や終了の前に、状態をファイルに書かせます。プロジェクトのスキルにしておけばコマンド一つです。`.claude/skills/handoff/SKILL.md` に保存します([スキル](https://code.claude.com/docs/en/skills))。

```markdown
---
description: Write HANDOFF.md so the next session can continue
disable-model-invocation: true
---
Overwrite HANDOFF.md in the repository root with these sections, short bullets only:

## Goal
## Done (with commit or file names)
## Decided, and why (one line each)
## Open questions
## Next step (one concrete action)

Only facts from this session. $ARGUMENTS
```

1. `/handoff` を実行し、ファイルを確認してから `/clear`。
2. 新しいセッションの最初に「HANDOFF.md を読んで Next step から続けて」。
3. `HANDOFF.md` の中身は `CLAUDE.md` に入れない。`CLAUDE.md` はいつも正しいこと(ビルド手順や規約)の置き場で、引き継ぎは1日で古くなります。

自動化するなら、`SessionStart` フックはセッションの始まり方(`startup`、`resume`、`clear`、`compact`)で分けられ、`PreCompact` と `PostCompact` は圧縮の前後に動きます([フック](https://code.claude.com/docs/en/hooks))。`clear` で `HANDOFF.md` を表示するフックにすれば、読み込み忘れがなくなります。

### よくある落とし穴

- **リーダーが圧縮されてチームを忘れる。**([issue #23620](https://github.com/anthropics/claude-code/issues/23620))チームの計画はリーダーが読み直すファイルに書きます。
- **やりかけの TODO を忘れて止まる。**([issue #1632](https://github.com/anthropics/claude-code/issues/1632)、クローズ済み)残りの作業はセッション内のリストだけでなく引き継ぎにも書きます。
- **ログには残っているのに見られない。**([issue #27242](https://github.com/anthropics/claude-code/issues/27242))`claude --resume` でセッションを開き直せます。`/clear` 前の会話は `/resume` の一覧にあります。

### 次に読むのが自分でないとき

`HANDOFF.md` は一人・一台なら十分です。チームの人や別のマシン、二つ目の Claude セッションが続きを引き取るなら、全員が読める場所に置く必要があります。`gh` で書く GitHub の issue コメントや、Claude が MCP で読み書きできるタスク管理ツールです。私たちが作っている [Genos](https://genosai.dev/demo-guide) では、Claude が引き継ぎをタスクのコメントに書き、次のセッションは作業の前にそれを読みます。どこに置いても中身は同じです:決めたことと理由、残っていること、次の一歩。

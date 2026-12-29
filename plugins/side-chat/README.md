# side-chat

Claude Code に、本編の会話とは別に話せるチャット欄を足すプラグインです。入力欄の右横にマスコット（戦国武将のドット絵）が出て、その下の「話す」を押すと開きます。起動画面のマスコットも同じ武将に変わります。武将は23人から選べます。

マスコットだけがほしいときは、このプラグインの代わりに [mascot-changer](../mascot-changer) を入れてください。side-chat には mascot-changer の中身が全部入っています。両方を入れると、マスコットが2つ出ます。

*A Claude Code plugin that adds a side chat beside the main conversation, opened from a pixel-art samurai mascot next to the prompt. It also replaces the welcome-screen mascot.*

![23人の武将の一覧](preview.png)

## できること

- **チャット欄で話す**：マスコットの下の「話す」を押すと、会話の右にチャット欄が開きます。本編の会話の内容を分かったうえで答えますが、チャット欄でのやり取りは本編の会話には足されません。
- **起動画面のマスコットを変える**：Claude Code を開いたときの画面に、選んだ武将が旗つきで出ます。
- **入力欄の右横にも出す**：同じ武将が、旗を外した形で入力欄の右横に出ます。会話が進んでも、同じ場所に出たままです。

## 入れ方

ターミナルで次のコマンドを実行します。Claude Code v2.1.292 以降が必要です。

```
claude plugin install side-chat --marketplace takagi-tech/my-claude-plugins
```

次に Claude Code を開くと、真田幸村が出ます。

武将を選んで入れることもできます。

```
claude plugin install side-chat --marketplace takagi-tech/my-claude-plugins --config busho=織田信長
```

## 武将を替える

Claude Code の入力欄に次のコマンドを打って、武将を選びます。替えた武将は、次に開いたときに出ます。

```
/plugin configure side-chat@my-claude-plugins
```

## チャット欄の使い方

| すること | 操作 |
| --- | --- |
| 開く | マスコットの下の「話す」を押す |
| 閉じる | マスコットの下の「閉じる」を押す |
| 新しい話を始める | `[ ＋ 新規 ]` |
| 前の話を開く | `[ 履歴 ]` |
| モデルを変える | モデルの名前のボタン |
| 開く場所を変える | `[ 下に開く ]` または `[ 右に開く ]` |
| いちばん下に戻る | 上に戻して読んでいるときに出る `[ ↓ Jump to bottom ]` |

チャット欄を開く場所は、会話の右か、会話のすぐ下（入力欄の上）かを選べます。選んだ場所は覚えていて、画面の幅を変えても変わりません。会話の右に開けるのは、画面の幅が110文字以上のときです。「右に開く」を選んだまま画面が狭いときは、チャット欄の代わりに `[ 下に開く ]` のボタンが出ます。

## 出る条件

| 出るもの | 条件 |
| --- | --- |
| 起動画面のマスコット | ターミナルで開いたとき。デスクトップアプリなどでは変わりません |
| 入力欄の右横のマスコット | 全画面表示（設定の `tui` が `fullscreen`）で、画面の幅が70文字以上のとき |
| 右横のマスコットが画像で小さく出る | Ghostty と、Ghostty を元にした cmux。tmux の中では、文字で描いたドット絵になります |

## マスコットを増やす

このリポジトリを手元に写します。

```
git clone https://github.com/takagi-tech/my-claude-plugins.git
```

`~/.claude/settings.json` の `env` に、写したフォルダの中の `plugins/side-chat` の場所を書きます。

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "~/my-claude-plugins/plugins/side-chat"
  }
}
```

写した `plugins/side-chat` のフォルダで Claude Code を開いて「長宗我部元親を追加して」のように頼むと、中に入っているスキルの手順で Claude が描きます。武将でないマスコットも、同じ手順で足せます。描いたドット絵は毎回同じにはならないので、一覧の画像を見ながら直してください。

GitHub から入れたものと両方あると重なるので、先に `claude plugin uninstall side-chat@my-claude-plugins` で外してください。

## 中身

| 場所 | 内容 |
| --- | --- |
| `hooks/register.tsx` | 起動画面と、入力欄の右横を描くフック |
| `hooks/arts.ts` | 23人のドット絵。1文字が1ドット |
| `hooks/chat.tsx` | チャット欄 |
| `hooks/tone.ts` | チャット欄の色を、マスコットの色から決める |
| `hooks/button.tsx` | マスコットの下のボタン |
| `types/index.d.ts` | チャット欄が覚えておく値の型 |
| `skills/side-chat/SKILL.md` | マスコットを増やすとき、直すときに Claude が読む手順 |
| `tools/busho.py` | 一覧、見本の画像、確認の道具 |
| `tools/busho.json` | 名簿。旗の種類と出典 |
| `tools/e2e/chat_e2e.py` | チャット欄を、実物の Claude Code で動かして確かめる試験 |

## 知っておいてほしいこと

- プラグインのフックは、使う人の権限で動くプログラムです。入れる前に `hooks/` のコードで確かめられます。このプラグインがしているのは、次のことです。
  - 起動画面と、入力欄の右横を描く
  - チャット欄の質問を、Claude Code を通してモデルに送る。このとき、本編の会話もいっしょに送ります
  - チャット欄のやり取りを、履歴としてこのパソコンの Claude Code の保存場所に残す
  - 画像を出せるターミナルかを見分けるために、環境変数（`TERM_PROGRAM`、`GHOSTTY_RESOURCES_DIR`、`CMUX_BUNDLE_ID`、`TMUX`）を読む
- チャット欄の質問にも、本編と同じように利用量がかかります。
- チャット欄で選べるモデルの一覧は、Claude Code v2.1.358 の `/model` の画面を写したものです。Claude Code の版が上がると、ずれることがあります。
- チャット欄の色は、明るい画面に合わせてあります。暗い画面の色は仮の値です。
- 旗は旗印や馬印を優先し、確かめられなかった武将は家紋にしています。史実として確かめきれていないものもあり、`tools/busho.json` に「未確認」と書いてあります。
- 個人が作った非公式のプラグインです。Anthropic とは提携しておらず、承認や後援も受けていません。Claude Code は Anthropic の製品で、その名前は、このプラグインが対応している製品を示すためだけに使っています。
- コードとドット絵は、作者が Claude Code に指示して作りました。
- ドット絵は、歴史上の武将を題材に、新しく描いたものです。旗の図柄は武将を表すためのもので、特定の企業・団体・自治体とは関係がなく、承認も受けていません。旗の図柄には、第三者が商標として登録しているものがあります（六文銭など）。

## ライセンス

[MIT](../../LICENSE)

MIT ライセンスの対象は、このリポジトリのコードとドット絵です。Claude Code と、第三者の商標は含みません。

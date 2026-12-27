# mascot-changer

Claude Code の起動画面のマスコットを、戦国武将のドット絵に変えるプラグインです。同じマスコットを入力欄の右横にも出します。武将は23人から選べます。

*A Claude Code plugin that replaces the welcome-screen mascot with pixel-art samurai of Japan's Sengoku period, and keeps it beside the prompt.*

![23人の武将の一覧](preview.png)

## できること

- **起動画面のマスコットを変える**：Claude Code を開いたときの画面に、選んだ武将が旗つきで出ます。
- **入力欄の右横にも出す**：同じ武将が、旗を外した形で入力欄の右横に出ます。会話が進んでも、同じ場所に出たままです。
- **小窓で話す**：マスコットの下の「話す」を押すと、会話の右に小窓が開きます。本編の会話の内容を分かったうえで答えますが、小窓でのやり取りは本編の会話には足されません。

## 入れ方

ターミナルで次のコマンドを実行します。Claude Code v2.1.292 以降が必要です。

```
claude plugin install mascot-changer --marketplace takagi-tech/my-claude-plugins
```

次に Claude Code を開くと、真田幸村が出ます。

武将を選んで入れることもできます。

```
claude plugin install mascot-changer --marketplace takagi-tech/my-claude-plugins --config busho=織田信長
```

## 武将を替える

Claude Code の入力欄に次のコマンドを打って、武将を選びます。替えた武将は、次に開いたときに出ます。

```
/plugin configure mascot-changer@my-claude-plugins
```

## 小窓の使い方

| すること | 操作 |
| --- | --- |
| 開く | マスコットの下の「話す」を押す。または、本編の入力欄で `→`（カーソルが文の終わりにあるとき） |
| 閉じる | 「閉じる」を押す。または、小窓の入力欄で `←`（何も打っていないとき） |
| 新しい話を始める | `[ ＋ 新規 ]` |
| 前の話を開く | `[ 履歴 ]` |
| モデルを変える | モデルの名前のボタン |

画面の幅が狭くて会話の右に出せないときは、小窓は入力欄の上に出ます。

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

`~/.claude/settings.json` の `env` に、写したフォルダの中の `plugins/mascot-changer` の場所を書きます。

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "~/my-claude-plugins/plugins/mascot-changer"
  }
}
```

写した `plugins/mascot-changer` のフォルダで Claude Code を開いて「長宗我部元親を追加して」のように頼むと、中に入っているスキルの手順で Claude が描きます。武将でないマスコットも、同じ手順で足せます。描いたドット絵は毎回同じにはならないので、一覧の画像を見ながら直してください。

GitHub から入れたものと両方あると重なるので、先に `claude plugin uninstall mascot-changer@my-claude-plugins` で外してください。

## 中身

| 場所 | 内容 |
| --- | --- |
| `hooks/register.tsx` | 起動画面と、入力欄の右横を描くフック |
| `hooks/arts.ts` | 23人のドット絵。1文字が1ドット |
| `hooks/chat.tsx` | 小窓 |
| `hooks/tone.ts` | 小窓の色を、マスコットの色から決める |
| `hooks/button.tsx` | マスコットの下のボタン |
| `types/index.d.ts` | 小窓が覚えておく値の型 |
| `skills/mascot-changer/SKILL.md` | マスコットを増やすとき、直すときに Claude が読む手順 |
| `tools/busho.py` | 一覧、見本の画像、確認の道具 |
| `tools/busho.json` | 名簿。旗の種類と出典 |
| `tools/e2e/chat_e2e.py` | 小窓を、実物の Claude Code で動かして確かめる試験 |

## 知っておいてほしいこと

- プラグインのフックは、使う人の権限で動くプログラムです。入れる前に `hooks/` のコードで確かめられます。このプラグインがしているのは、次のことです。
  - 起動画面と、入力欄の右横を描く
  - 小窓の質問を、Claude Code を通してモデルに送る。このとき、本編の会話もいっしょに送ります
  - 小窓のやり取りを、履歴としてこのパソコンの Claude Code の保存場所に残す
  - 画像を出せるターミナルかを見分けるために、環境変数（`TERM_PROGRAM`、`GHOSTTY_RESOURCES_DIR`、`CMUX_BUNDLE_ID`、`TMUX`）を読む
- 小窓の質問にも、本編と同じように利用量がかかります。
- 小窓で選べるモデルの一覧は、Claude Code v2.1.358 の `/model` の画面を写したものです。Claude Code の版が上がると、ずれることがあります。
- 小窓の色は、明るい画面に合わせてあります。暗い画面の色は仮の値です。
- 旗は旗印や馬印を優先し、確かめられなかった武将は家紋にしています。史実として確かめきれていないものもあり、`tools/busho.json` に「未確認」と書いてあります。
- 個人が作ったもので、Anthropic の公式のものではありません。

## ライセンス

[MIT](../../LICENSE)

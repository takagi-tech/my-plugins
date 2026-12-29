# mascot-changer

Claude Code の起動画面のマスコットを、戦国武将のドット絵に変えるプラグインです。同じマスコットを入力欄の右横にも出します。武将は23人から選べます。

*A Claude Code plugin that replaces the welcome-screen mascot with pixel-art samurai of Japan's Sengoku period, and keeps it beside the prompt.*

![23人の武将の一覧](preview.png)

マスコットの下の「話す」で開くチャット欄もほしいときは、このプラグインの代わりに [side-chat](../side-chat) を入れてください。side-chat には、このプラグインの中身が全部入っています。両方を入れると、マスコットが2つ出ます。

## できること

- **起動画面のマスコットを変える**：Claude Code を開いたときの画面に、選んだ武将が旗つきで出ます。
- **入力欄の右横にも出す**：同じ武将が、旗を外した形で入力欄の右横に出ます。会話が進んでも、同じ場所に出たままです。

## 入れ方

ターミナルで次のコマンドを実行します。Claude Code v2.1.292 以降が必要です。

```
claude plugin install mascot-changer --marketplace takagi-tech/my-plugins
```

次に Claude Code を開くと、真田幸村が出ます。

武将を選んで入れることもできます。

```
claude plugin install mascot-changer --marketplace takagi-tech/my-plugins --config busho=織田信長
```

## 武将を替える

Claude Code の入力欄に次のコマンドを打って、武将を選びます。替えた武将は、次に開いたときに出ます。

```
/plugin configure mascot-changer@my-plugins
```

## 出る条件

| 出るもの | 条件 |
| --- | --- |
| 起動画面のマスコット | ターミナルで開いたとき。デスクトップアプリなどでは変わりません |
| 入力欄の右横のマスコット | 全画面表示（設定の `tui` が `fullscreen`）で、画面の幅が70文字以上のとき |
| 右横のマスコットが画像で小さく出る | Ghostty と、Ghostty ベースの cmux（確かめたのは cmux だけです）。tmux の中では、文字で描いたドット絵になります |

## 知っておいてほしいこと

- プラグインのフックは、使う人の権限で動くプログラムです。入れる前に `hooks/` のコードで確かめられます。このプラグインがしているのは、次のことです。
  - 起動画面と、入力欄の右横を描く
  - 画像を出せるターミナルかを見分けるために、環境変数（`TERM_PROGRAM`、`GHOSTTY_RESOURCES_DIR`、`CMUX_BUNDLE_ID`、`TMUX`）を読む
- 旗は旗印や馬印を優先し、確かめられなかった武将は家紋にしています。史実として確かめきれていないものもあり、`tools/busho.json` に「未確認」と書いてあります。
- 個人が作った非公式のプラグインです。Anthropic とは提携しておらず、承認や後援も受けていません。Claude Code は Anthropic の製品で、その名前は、このプラグインが対応している製品を示すためだけに使っています。
- コードとドット絵は、作者が Claude Code に指示して作りました。
- ドット絵は、歴史上の武将を題材に、新しく描いたものです。旗の図柄は武将を表すためのもので、特定の企業・団体・自治体とは関係がなく、承認も受けていません。旗の図柄には、第三者が商標として登録しているものがあります（六文銭など）。

## ライセンス

[MIT](../../LICENSE)

MIT ライセンスの対象は、このリポジトリのコードとドット絵です。Claude Code と、第三者の商標は含みません。

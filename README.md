# my-claude-plugins

takagi-tech が作った、Claude Code のプラグインを置いているリポジトリです。

*Claude Code plugins by takagi-tech.*

## プラグインの一覧

| 名前 | できること |
| --- | --- |
| [side-chat](plugins/side-chat) | マスコットの下の「話す」で、本編に足さずに話せるチャット欄が開く。起動画面と入力欄の右横のマスコット（戦国武将のドット絵）も入っている |
| [mascot-changer](plugins/mascot-changer) | 起動画面のマスコットを戦国武将のドット絵に変えて、入力欄の右横にも出す。side-chat からチャット欄を除いたもの |

side-chat には mascot-changer の中身が全部入っています。入れるのは、どちらか片方です。

## 入れ方

ターミナルで次のコマンドを実行します。`mascot-changer` の所に、入れたいプラグインの名前を書きます。Claude Code v2.1.292 以降が必要です。

```
claude plugin install mascot-changer --marketplace takagi-tech/my-claude-plugins
```

入るのは、名前を書いたプラグインだけです。プラグインごとの使い方は、それぞれのフォルダの README に書いてあります。

## 知っておいてほしいこと

- プラグインは、使う人の権限で動くプログラムです。入れる前に、それぞれのフォルダのコードを確かめられます。
- 個人が作った非公式のプラグインです。Anthropic とは提携しておらず、承認や後援も受けていません。Claude Code は Anthropic の製品で、その名前は、このプラグインが対応している製品を示すためだけに使っています。
- コードとドット絵は、作者が Claude Code に指示して作りました。
- ドット絵は、歴史上の武将を題材に、新しく描いたものです。旗の図柄は武将を表すためのもので、特定の企業・団体・自治体とは関係がなく、承認も受けていません。旗の図柄には、第三者が商標として登録しているものがあります（六文銭など）。

## ライセンス

[MIT](LICENSE)

MIT ライセンスの対象は、このリポジトリのコードとドット絵です。Claude Code と、第三者の商標は含みません。

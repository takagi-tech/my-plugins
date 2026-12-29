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
- 個人が作ったもので、Anthropic の公式のものではありません。

## ライセンス

[MIT](LICENSE)

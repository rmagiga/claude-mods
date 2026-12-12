# Claude Mods

Claude Code の見た目や動きを変える Mod 集です。デスクトップアプリ版とターミナル版（CLI）の両方で動くように作っています。

## 使える Mod

| Mod | 内容 | アプリ版 | ターミナル版 |
| --- | --- | :-: | :-: |
| [bash-fail-status](mods/bash-fail-status/README.md) | Bash コマンドが失敗したら、そのコマンドをステータス行に表示する（新しい Mod の雛形を兼ねたサンプル） | ✓ | ✓ |
| [highlight-to-vault](mods/highlight-to-vault/README.md) | 選択した文章を、タグと関連ファイル付きの Markdown にして Obsidian などのフォルダに保存する | ✓ | ✓（`/vault`） |
| [token-cost](mods/token-cost/README.md) | サブスクリプションの使用上限・ペース・キャッシュ・コンテキストを、プロンプト上の帯と右ペインで表示する | ✓ | ✓ |

## インストール

Claude Code で次を実行します。このリポジトリがまだマーケットプレイスとして追加されていなければ、一緒に追加されます。

```text
/plugin install <mod-name> --marketplace <owner>/claude-mods
```

`<owner>` は GitHub の公開先のアカウント名、`<mod-name>` は上の表の名前です。

Claude Code 2.1.275 より前のバージョンでは、2 段階で入れます。

```text
/plugin marketplace add <owner>/claude-mods
/plugin install <mod-name>@claude-mods
```

### 更新・削除

```text
/plugin marketplace update claude-mods
/plugin update <mod-name>@claude-mods
/plugin uninstall <mod-name>@claude-mods
```

## Mod を作る

Mod の作り方・作業の流れ・スクリプトは [CONTRIBUTING.md](CONTRIBUTING.md) にあります。

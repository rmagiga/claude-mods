# Claude Mods

複数の Claude Mod を1つのリポジトリで管理するモノレポです。

## 構成

```
claude-mods/
├── .claude-plugin/marketplace.json   # 全Modの一覧（配布用マーケットプレイス）
├── mods/
│   └── <mod-name>/
│       ├── .claude-plugin/plugin.json
│       ├── hooks/hooks.json          # { "modules": ["./register.ts"] }
│       ├── hooks/register.ts         # export const register: Register = (on) => {...}
│       └── README.md
└── scripts/
    ├── new-mod.ps1                   # Mod雛形の作成 + marketplace登録
    └── validate-all.ps1              # 全Modの検証
```

## 新しいModを作る

```powershell
./scripts/new-mod.ps1 -Name my-mod -Description "説明"
```

## 開発中に読み込む

```powershell
claude --plugin-dir ./mods/bash-fail-status
```

複数同時に試す場合は環境変数 `CLAUDE_CODE_PLUGIN_DIRS` に各Modフォルダを指定します。

## 表示のモックを作る

実装前に、Mod で描ける範囲だけで表示のモックを作って確認できます（Claude Code では `mod-mock` スキル）。

```powershell
./scripts/new-mock.ps1 -Name my-mod -Description "説明"
node scripts/serve-mocks.mjs   # → http://localhost:4173/mocks/my-mod/
```

アプリ版とターミナル版を並べて表示し、そのサーフェスにない要素や存在しない prop を検証パネルで指摘します。

## 検証

```powershell
./scripts/validate-all.ps1
```

## ドキュメント

- [Mod の表示をリッチにする方法](docs/rich-display.md)
- [人気・おすすめ Mod のデザイン調査と分析](docs/popular-mods-design.md)
- [HTML のリッチな表現は Mod でどこまでできるか](docs/html-patterns-in-mods.md)

## 配布

GitHub に push 後、利用者は次でインストールできます。

```
/plugin install <mod-name> --marketplace <owner>/claude-mods
```

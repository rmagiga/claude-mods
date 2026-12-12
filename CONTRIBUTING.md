# Claude Mods の開発

Mod を作る・直す人向けの手順です。Mod を入れて使うだけなら [README](README.md) を見てください。

## 前提

- PowerShell 7（`scripts/*.ps1`）
- Node.js（`scripts/*.mjs`。モックの確認用サーバーと、モックから Mod を作るスクリプト）
- Claude Code の `claude` CLI（`claude plugin validate`・`claude plugin test` を使う）

## 開発方針

- アプリ版とターミナル版の両方に対応する。
- **アプリ版を先に** 作り、機能と表示を完成させる。ターミナル版の調整（文字幅・色・レイアウト・非対応 UI の代わりの表示など）はその後に行い、アプリ版の実装は崩さない。

## リポジトリの構成

```text
claude-mods/
├── .claude-plugin/marketplace.json   # 全 Mod の一覧（配布用のマーケットプレイス）
├── .claude/skills/                   # mod-mock・mock-to-mod スキル（モックのキットを含む）
├── docs/                             # 表示を作るときの参考資料
├── mocks/
│   └── <mod-name>/index.html         # 表示のモック
├── mods/
│   └── <mod-name>/
│       ├── .claude-plugin/plugin.json
│       ├── hooks/hooks.json          # { "modules": ["./register.ts"] }
│       ├── hooks/register.ts(x)      # export const register: Register = (on) => {...}
│       ├── hooks/*.test.tsx          # テスト（claude plugin test）
│       ├── types/index.d.ts          # $.state を使う場合だけ。plugin.json の "types" で指定する
│       └── README.md
└── scripts/                          # 下の「スクリプト」を参照
```

Mod の `name` はフォルダ名と同じにします（小文字・数字・ハイフン）。

## 作業の流れ

1. **モックを作る**: 実装の前に、Mod で描ける範囲だけで表示のモックを作り、見た目を確かめます（Claude Code では `mod-mock` スキル）。

   ```powershell
   ./scripts/new-mock.ps1 -Name my-mod -Description "説明"
   node scripts/serve-mocks.mjs
   ```

   ブラウザで http://localhost:4173/mocks/my-mod/ を開きます。アプリ版とターミナル版が並んで表示され、そのサーフェスにない要素や存在しない prop は検証パネルに出ます。✗ と ⚠ を 0 にしてから次へ進みます。

2. **モックから Mod を作る**（Claude Code では `mock-to-mod` スキル）。`mods/my-mod/` を作り、`marketplace.json` にも登録します。

   ```powershell
   node scripts/mock-to-mod.mjs my-mod
   ```

   モックを直したあとは `--view` で表示だけを反映します（データの処理は残ります）。

   ```powershell
   node scripts/mock-to-mod.mjs my-mod --view
   ```

   表示のない Mod や、表示を手で書く場合は、雛形から作ります（こちらも `marketplace.json` に登録します）。

   ```powershell
   ./scripts/new-mod.ps1 -Name my-mod -Description "説明"
   ```

3. **読み込んで試す**: そのセッションの間だけ Mod を読み込みます。

   ```powershell
   claude --plugin-dir ./mods/my-mod
   ```

   `--plugin-dir` は何回でも指定できます。`./mods` を指定すると、中の Mod をすべて読み込みます。

4. **検証とテスト**

   ```powershell
   ./scripts/validate-all.ps1
   claude plugin test mods/my-mod
   ```

   `validate-all.ps1` は、モックと Mod が同じものを描くか（一致テスト）も確かめます。「違いが … 件」と出たら、モックを直して `--view` で反映します。比べるのは描画ツリーまでなので、見た目とボタンを押したあとの動きは次の手順で確かめます。

5. **実機で確かめる**: アプリ版で確かめてから、ターミナル版で幅や表示を確かめます。確かめる項目は各 Mod の README に書きます。

## スクリプト

| スクリプト | 内容 |
| --- | --- |
| `scripts/new-mock.ps1` | モックの雛形を `mocks/<name>/` に作る |
| `scripts/serve-mocks.mjs` | モックを確認するための静的サーバー（http://localhost:4173） |
| `scripts/mock-to-mod.mjs` | モックから `mods/<name>/` を作り、`marketplace.json` に登録する。`--view` で表示だけを作り直す |
| `scripts/port-kit.mjs` | モックのキット（グラフ・部品）を Mod の `hooks/charts.ts`・`components.ts` に移す（`mock-to-mod.mjs` から呼ばれる） |
| `scripts/new-mod.ps1` | Mod の雛形を `mods/<name>/` に作り、`marketplace.json` に登録する |
| `scripts/check-mock-tree.mjs` | モックと、それから作った Mod が同じツリーを描くか確かめる。`--examples` でキットの見本を変換して確かめる |
| `scripts/gen-kit-spec.mjs` | 型定義からキットの検証用の表（`kit/mod-spec.js`）を作る。`--check` で手元の型定義と照らし合わせる |
| `scripts/validate-all.ps1` | 全 Mod を `claude plugin validate` で検証し、上の 2 つの確認とスクリプトの単体テストも行う |

## ドキュメント

表示（帯・Pane・テーマ・アニメーションなど）を作ったり変えたりする前に読みます。

- [Mod の表示をリッチにする方法](docs/rich-display.md): 表示の手段、サーフェス別の要素、アプリ版→ターミナル版の調整表、黙って失敗する落とし穴
- [人気・おすすめ Mod のデザイン調査と分析](docs/popular-mods-design.md): このリポジトリで取り入れる原則
- [HTML のリッチな表現は Mod でどこまでできるか](docs/html-patterns-in-mods.md): カード・ツールチップ・タブ・モーダルなど

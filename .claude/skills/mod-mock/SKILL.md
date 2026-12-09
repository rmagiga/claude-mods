---
name: mod-mock
description: Claude Mod の表示モック（見た目の試作・画面イメージ）を、Mod で実際に描ける範囲だけで作る。「Mod のモック」「見た目案」「表示の試作」「画面イメージを作って」「実装前にデザインを確認したい」と言われたとき、または新しい Mod の表示（Pane・帯・プロンプト横・ステータス行・ツール行・右クリックメニュー）を実装する前に使う。アプリ版とターミナル版を並べて表示し、そのサーフェスにない要素や存在しない prop を検証パネルで指摘する。
---

# Mod のモックを作る

Mod の表示を実装する前に、**本物の Mod と同じ書き方（`($, e, next)` のフックと `h(Box, …)` のツリー）** で動くモックを作り、アプリ版・ターミナル版の見た目を確認するためのスキル。

モックは `mocks/<mod-name>/index.html`。キット（`kit/mod-mock.js`）が、
- アプリ版（desktop）とターミナル版（terminal）の画面を模したフレームの中に、各描画サイトのフックの結果を描く
- `$.ui.resolve(e)` でサーフェスごとの要素テーブルを返し、範囲外のものを **検証パネル** に出す（✗ スキップ / ⚠ 黙って失敗 / △ 注意 / ℹ 情報）
- 場面（scenarios）・Pane の配置（dock / inline / widget）・ダーク／ライト・端末幅・フルスクリーン・処理中を切り替えられる
- Button / Input / Select の操作で状態を変えられる

**「Mod で表現できる範囲」を守ることがこのスキルの目的。** HTML や CSS を直接書いて見た目を作らない。本物で描けないものが混ざると、モックの意味がなくなる。

## 手順

### 1. 読む

作業前に次を読む（CLAUDE.md のルール）。
- `docs/rich-display.md`: 要素・サイト・テーマ・落とし穴
- `docs/popular-mods-design.md`: デザインの原則
- このスキルの [reference.md](reference.md): モックで使える要素・props・サイトの一覧（型定義 2.1.335 由来）

### 2. 要件を描画サイトに割り当てる

| ほしいもの | サイト | 密度 |
| --- | --- | --- |
| 詳細・一覧・操作 | `Pane`（`e.props.placement` が `dock` / `inline` / `widget`） | 詳細。widget はひと目で分かる要約だけ |
| 常に見える 1 行の要約 | `AbovePrompt`（帯、Mod ごとに 1 行） | 1 行 |
| 小さなバッジ・数値 | `BesidePrompt`（Box / Text / Client のみ。ターミナルはフルスクリーン時だけ） | 数文字 |
| 数値・状態（ターミナル） | `StatusLine` | 数文字 |
| ツール行への付け足し | `ToolUse`（`await next(e)` を含めて元の行を残す） | 1〜数行 |
| 会話の行 | `UserMessage` / `AssistantMessage` | — |
| 右クリック（アプリ版） | `ContextMenu`（Button / Link を返す） | 項目 |
| 一時的な知らせ | `toasts`（`$.ui.toast`） | 1 行 |

原則: 1 か所に 1 つの役割。同じ状態を密度を変えて描き分ける。しきい値で色を変え、アクセント色は「変化するもの」だけに使う。空のときは場所を取らない（`return next(e)`）。

### 3. 雛形を作る

```powershell
./scripts/new-mock.ps1 -Name <mod-name> -Description "説明"
```

`mocks/<mod-name>/` に `index.html`（テンプレート）と `mod-mock.js` / `mod-mock.css`（キットのコピー）ができる。既存のモックに対して実行すると、キットだけ最新にする（`-Force` で作り直し）。

書き方の見本は [examples/context-meter.html](examples/context-meter.html)（帯・Pane・BesidePrompt・StatusLine・ToolUse、Svg と Unicode の分岐）。

### 4. アプリ版から書く

CLAUDE.md の方針どおり、まずアプリ版（desktop）で完成させる。

- 場面（`scenarios`）は最低 3 つ: 通常・注意やエラー（しきい値を超えた状態）・空。
- Pane を使うなら `widget` も描く（`e.props.placement === 'widget'`）。widget ではクリックが届かないことがあるので、ボタンを置かない。
- 状態は `$.mock.state`、操作は `$.mock.set({...})`。

### 5. ターミナル版を調整する

アプリ版が固まってから、ツールバーで「ターミナル版」を見て調整する。アプリ版の書き方は崩さない。

- 分岐は `e.surface === 'terminal'` で 1 か所にまとめる（共通のツリー + 差分だけ別に）。
- Svg → Unicode グリフ（◉ ○ ● ◐ ✓ ✗ ▸ ▎ █ ░）か `Raster`（`ModMock.rasterCells` で cells を作る）。
- `size` / `weight` / `mono` は効かない。強調は `bold` と色で。
- 端末幅 80 列でも崩れないか見る（全角は 2 セル）。帯の幅は `e.props.bodyColumns`。
- Pane の dock はフルスクリーンかつ 110 列以上のときだけ。それ以外は inline になる。
- hover・クリックは届かない場合があるので `hotkey` を併用する。

### 6. 確認する

```
preview_start で name: "mocks"（.claude/launch.json）→ http://localhost:4173/mocks/<mod-name>/
```
（ターミナルからなら `node scripts/serve-mocks.mjs`）

- 検証パネルの **✗ と ⚠ を 0 にする**。△ は理由があれば残してよいが、ユーザーに伝える。
- 全部の場面 × ダーク／ライト × 端末幅 80 / 120 × Pane の配置を切り替えて見る。
- ブラウザペインが狭くて見づらいときは、ヘッドレスのブラウザでスクリーンショットを撮って確認してよい（Edge: `msedge --headless=new --window-size=1500,1400 --screenshot=<scratchpad>\shot.png <URL>`）。

### 7. ユーザーに見せる

ブラウザペインで開いたまま、何をどのサイトに置いたか・場面ごとの違い・残した △ と、モックで表現できなかったこと（下記）を短く伝える。共有したいと言われたら、`index.html`・`mod-mock.js`・`mod-mock.css` の 3 ファイルを Artifact として公開できる（`publish_files`）。

### 8. 実装へ移す

モックのフックはほぼそのまま `mods/<mod>/hooks/register.tsx` に移せる。

| モック | 本物の Mod |
| --- | --- |
| `h(Box, { gap: 1 }, …)` | `<Box gap={1}>…</Box>`（JSX は同じ `h` にコンパイルされる） |
| `sites: { AbovePrompt: hook }` | `on('ui.render', { component: 'AbovePrompt' }, hook)` |
| `sites.Pane` + `pane: { id, title }` | `$.ui.open({ id, title })` + `on('ui.render', { component: 'Pane', requestId: id }, hook)` |
| `$.mock.state.x` | `await read($, xAtom)`（`atom` を作り `types/index.d.ts` に宣言） |
| `$.mock.set({ x })` | `update($, xAtom, () => x)` |
| `toasts: s => [...]` / `status: s => '...'` | 状態が変わる場所で `$.ui.toast(text)` / `$.ui.status(text)` |
| `scenarios` | `*.test.tsx` で seed する状態（テストの場面にそのまま使う） |
| `ModMock.clients[module]` | `<Client module="./x.tsx">` の別ファイル |

移したら `scripts/validate-all.ps1` で検証し、README に「サーフェス別の対応表」を書く（検証パネル下の表がそのまま使える）。

## 書き方のルール

- 要素は必ず `const { Box, Text, … } = $.ui.resolve(e)` から取り出す。文字列のタグ名や HTML 要素は使わない。
- フックの中で DOM・CSS・`innerHTML` を触らない。見た目は props だけで作る。
- 文字は必ず `Text` で包む（Button / Link の中は可）。`Text` の中に `Box` を置かない。
- 色はテーマキー（`claude` `success` `warning` `error` `subtle` `suggestion` など）を優先する。生の色は ℹ が出る。
- `borderStyle` は `single double round bold classic arrow dashed quote` のどれか（`rounded` はない）。
- 並べた Button には固有の `key` を付ける。
- `next(e)` は `await` してからツリーに入れる。
- 実在のサービスのロゴや名前を模した表示は作らない。

## モックで表現できないもの

次のものは模擬しない。モックの `description` か、ユーザーへの説明に「実機で確認が必要」と書く。

- `$.theme.set`（約 100 色の colors、会話行の style、backdrop、sound）。アプリ版の色味だけ近づけたいときは `desktopPalette: { dark: { bg, surface, text, muted, accent, border }, light: {...} }` で外枠の色を変えられるが、本物のテーマとは別物。
- アニメーションの実際の速さ（`$.clock.every`、`$.ui.blit`、invalidate の頻度制限）。モックは静止画の場面で表す。
- `Client` モジュールの実際の動作（`ModMock.clients` で静止した中身を描くだけ）。
- `Image`（ターミナルの画像）は alt の箱で表す。
- 実際のテーマキーの色はユーザーのテーマで変わる。モックの色は近似。
- 帯の行数上限・スクロール、AskUserQuestion / Ask への付け足しなど、エンジン側の細かい制限。

## キットの更新

キットの範囲（要素・props・サイト）は Claude Code 2.1.335 の型定義に合わせている。ビルドが変わったら、型定義（`mods/<mod>/.claude-plugin/types/claude-code/index.d.ts`）で `BoxProps` `TextProps` などを確認し、`kit/mod-mock.js` 先頭のテーブルと [reference.md](reference.md) を一緒に直す。直したら `./scripts/new-mock.ps1 -Name <既存>` で各モックのキットを更新する。

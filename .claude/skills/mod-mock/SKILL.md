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
- このスキルの [reference.md](reference.md): モックで使える要素・props・サイトの一覧（Claude Code のバージョンは `kit/mod-spec.js` の先頭）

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

`mocks/<mod-name>/` に `index.html`（テンプレート）と `mod-spec.js` / `mod-mock.js` / `mod-mock.css`（キットのコピー）ができる。既存のモックに対して実行すると、キットだけ最新にする（`-Force` で作り直し）。

`mod-charts.js`（グラフ部品）と `mod-components.js`（表示部品）も一緒にコピーされる。

### 部品（コンポーネント）

カード・バッジ・メーター・ツールチップ・タブは、毎回書かずに `ModComponents` の部品を使う。アプリ版とターミナル版の描き分けと、黙って失敗する落とし穴（ツールチップの key、バッジの枠、色のキー）の対策が部品の中に入っている。

```js
const ui = $.ui.resolve(e)
const c = ModComponents.create({ h, ui, surface: e.surface, charts: ModCharts })
c.card({ key: 'fix', title: 'テストを直す', badge: { text: '実行中', tone: 'claude' }, actions: [...] })
c.meter({ key: 'ctx', label: 'コンテキスト', ratio: 0.45 })
```

- 一覧と使い方は [examples/components.html](examples/components.html)（部品カタログ。場面で部品を切り替える）と [reference.md](reference.md) の「部品」。
- 部品は DOM も `$` も使わない純粋な関数。本物の Mod には `node scripts/port-kit.mjs <mod> components` で `hooks/components.ts` を作って移す（グラフと同じ。Mod どうしは import できないので、直したら使っている Mod で作り直す）。
- 部品を足すのは、2 つ以上のモックで同じ形を書いたとき。足したら `examples/components.html` に見本を足し、検証パネルの ✗ と ⚠ が 0 であることを確認する。
- 部品で足りない形は、部品の props を増やさず、別の部品にするか、モックの中に直接書く。

書き方の見本:
- [examples/components.html](examples/components.html): 部品カタログ（Card / Badge / Meter / Tooltip / Tabs を呼び出しコードと実物で並べる）
- [examples/usage-dashboard.html](examples/usage-dashboard.html): アプリ版のグラフを一通り並べたダッシュボード（グラフのギャラリーを兼ねる）
- [examples/html-patterns.html](examples/html-patterns.html): カード・バッジ・ツールチップ・タブ・アコーディオン・ドロップダウン・表・ツリー・カンバンなど HTML でよくある表現を Mod の要素で組む見本（場面で 4 タブを切り替え）
- [examples/theme-style.html](examples/theme-style.html): テーマの style で会話の行を変える見本（付箋・紙とテープ・グラデーション・色名だけ・失敗例・読めない色）
- [examples/context-meter.html](examples/context-meter.html): 帯・Pane・BesidePrompt・StatusLine・ToolUse を密度を変えて描き分ける最小例

### グラフ

Mod にグラフ専用の要素はない。**アプリ版は `Svg`、ターミナル版は文字（`Text`）か `Raster`** で描く。キットの `ModCharts` がその両方を作る（本物の Mod にもそのまま移せる純粋な関数）。

| 見せたいもの | アプリ版（`h(Svg, { source })`） | ターミナル版（`h(Text, {}, …)`） |
| --- | --- | --- |
| 推移（小さく） | `ModCharts.svg.sparkline` | `ModCharts.text.spark`（▁▂▃▅▇） |
| 推移（軸つき・複数系列） | `ModCharts.svg.line`（凡例・ホバーで値） | `ModCharts.text.braille`（点字の折れ線） |
| 量の比較 | `svg.bars`（横）/ `svg.columns`（縦、最新だけ強調） | `text.bar` / `text.columns` |
| 全体の内訳 | `svg.stack`（積み上げ 1 本、目印線）/ `svg.donut` | `text.bar` を色違いで連結 / `text.pie`（○◔◑◕●） |
| 1 つの割合・メーター | `svg.ring` / `svg.gauge`（しきい値で色）/ `Progress` | `Progress` / `text.bar` |
| 曜日 × 時間など | `svg.heatmap` | `text.heat`（·░▒▓█）か `Raster` |
| 表 | `Markdown` の表、`Box overflowX="scroll"` に 1 行 1 `Text` | `Markdown` の表 |
| 文字のグラフをアプリ版でも | `Box mono` の中に `text.*` の結果（セルに揃う） | — |

グラフで守ること（Mod の制約と dataviz の原則）:
- `Svg` の `width` / `height` は **CSS ピクセル**（セル数ではない）。Pane の幅は約 340px を目安にする。
- フックには今のライト／ダークが渡されない。色は SVG の `<style>` に両方書き、`@media (prefers-color-scheme: dark)` で切り替える（`ModCharts` はそうしている。モックはツールバーの配色に合わせて解決して描く）。
- ツールチップ（`<title>`）と `:hover` は `isInteractive` を付けた `Svg` でだけ効く。スクリプトは動かないので、押す操作は外側の `Button` で受ける。
- `<image>`・`<foreignObject>`・埋め込みフォント・CDATA は拒否される。長さは 131,072 文字まで（目安 55,000 以下）。
- 系列色は決まった順番（`series1`〜）で使い、アクセント（`accent`）は増えていくものだけ。状態色（good / warning / critical）は記号と言葉と一緒に。文字に系列色を着けない。
- 2 系列以上なら凡例を付ける。軸は 1 本（2 軸のグラフは作らない）。数字はすべての点に書かない。
- 空のデータでは描かず、「まだデータがありません」と何が出るかを書く。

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
- 表示は URL でも指定できる: `?surface=desktop&mode=light&placement=widget&columns=80&scenario=<場面名>&working=1`（スクリーンショットや共有に使う）。

### 7. ユーザーに見せる

ブラウザペインで開いたまま、何をどのサイトに置いたか・場面ごとの違い・残した △ と、モックで表現できなかったこと（下記）を短く伝える。共有したいと言われたら、`index.html` とキットの 5 ファイル（`mod-spec.js`・`mod-mock.js`・`mod-mock.css`・`mod-charts.js`・`mod-components.js`）を Artifact として公開できる（`publish_files`）。

### 8. 実装へ移す

移すときは **`mock-to-mod` スキル**（`node scripts/mock-to-mod.mjs <mock-name>`）を使う。下の対応表どおりに書き換えた Mod の雛形・全場面のテストを作り、本物の制約（フックは関数リテラル、`$` を関数に渡せない、など）に合わせる。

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
| `ModCharts.svg.*` / `ModCharts.text.*` | `node scripts/port-kit.mjs <mod> charts` で `hooks/charts.ts` を作り、`import { charts } from './charts'` |
| `ModComponents.create({ h, ui, surface, charts })` | `node scripts/port-kit.mjs <mod> components` で `hooks/components.ts` を作り、`import { components } from './components'`。`h` は JSX が使うグローバルの `h`、`ui` は `$.ui.resolve(e)`、`surface` は `e.surface` |

`scripts/port-kit.mjs` は、キットの IIFE の包みを外し、`root.ModX = …` を `export const x: any = …` にして、先頭に `// @ts-nocheck` を付ける。**ファイルをそのままコピーして最後の行だけ書き換える方法は使えない**（`export` が関数の中に残り、`Unexpected export` で読み込めない）。生成した `.ts` は直接直さず、キットを直して作り直す。型は `any` なので、補完や型チェックは効かない。
| `theme: { style, ... }` | `session.start` で `await $.theme.set({ style, ... })`。style を受け付けないビルドに備えて catch し、style なしで設定し直す |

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

## テーマの style

会話の行（ユーザーの吹き出し・返答・見出し・ツール行）の見た目を変えるなら、`ui.render` で描き直さずに `$.theme.set({ style })` を使う。モックでは `config.theme` に `$.theme.set` へ渡す値をそのまま書く（状態で変えるなら `state => ({ style })`）。見本は [examples/theme-style.html](examples/theme-style.html)。

- アプリ版の会話の行にだけ当たる。ターミナル版は変わらない。ツールバーの「テーマ」で付け外しを比べる（URL は `theme=0|1`）。
- 範囲外の値（`fontSize` 11〜28、`lineHeight` は 12〜48 のポイント数で `fontSize` 以上、`radius` 0〜64、`rotate` -3〜3、ToolUse に文字の大きさは不可、など）は ✗。実機では `$.theme.set` が throw して何も設定しないので、モックも style を当てずに描く。
- 文字が下地（背景色・塗りのすべての色）に対して 3:1 未満の規則は ⚠。実機ではその規則だけアプリの色に戻る。
- 色名（`surface-1` `text-primary` `bg-accent` など）はライト／ダークに追従し、生の色は追従しない。色名の値はモック用の近似。
- 規則のリスト（UserMessage / AssistantMessage に 4 個まで）を使うと、前のやりとりも描いて 1 行ずつ規則が配られる様子を見せる。
- `fill` の gradient・vector・`slice`（9 スライス）、`shadow`、`rotate`、`overrideColorScheme` も描く。backdrop の上での見え方、アクセシビリティ設定で外れる様子は模擬しない。

## モックで表現できないもの

次のものは模擬しない。モックの `description` か、ユーザーへの説明に「実機で確認が必要」と書く。

- `$.theme.set` のうち colors（約 100 色）・backdrop・sound。会話行の `style` と `overrideColorScheme` は模擬できる（上の「テーマの style」）。アプリ版の色味だけ近づけたいときは `desktopPalette: { dark: { bg, surface, text, muted, accent, border }, light: {...} }` で外枠の色を変えられるが、本物のテーマとは別物。
- アニメーションの実際の速さ（`$.clock.every`、`$.ui.blit`、invalidate の頻度制限）。モックは静止画の場面で表す。
- `Client` モジュールの実際の動作（`ModMock.clients` で静止した中身を描くだけ）。
- `Image` は、アプリ版では png / rgba を画像で、ターミナル版では alt の箱で表す。
- 実際のテーマキーの色はユーザーのテーマで変わる。モックの色は近似。
- 帯の行数上限・スクロール、AskUserQuestion / Ask への付け足しなど、エンジン側の細かい制限。

## キットの更新

要素・props・テーマキー・サイトの props の表は `kit/mod-spec.js` にあり、型定義から作る（手で直さない）。型定義は Mod を読み込むと `mods/<mod>/.claude-plugin/types/` に書き出される。

```powershell
node scripts/gen-kit-spec.mjs --check
```

違いが出たら（`validate-all.ps1` でも出る）:

1. `node scripts/gen-kit-spec.mjs` で作り直す。変わった項目が一覧で出る。
2. 増えた props や要素の描き方・型にない制約（説明文だけに書かれているもの）を `kit/mod-mock.js` に足し、[reference.md](reference.md) を直す。
3. `./scripts/new-mock.ps1 -Name <既存>` で各モックのキットを新しくする。
4. `node scripts/check-mock-tree.mjs --examples` で見本の一致を確かめる。エンジンのツリーの書き換え方が変わって落ちたら、`scripts/lib/tree.mjs` の規則を直す。

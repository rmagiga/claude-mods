# モックで使える範囲（Claude Code 2.1.335 の型定義より）

`kit/mod-mock.js` はこの一覧どおりに検証する。ここにないものは検証パネルに ✗ か ⚠ で出る。

## 要素 × サーフェス

| 要素 | アプリ版 | ターミナル版 | 子 | 必須 props |
| --- | :-: | :-: | --- | --- |
| Box | ✓ | ✓ | 要素 | — |
| Text | ✓ | ✓ | 文字・Text | — |
| Button | ✓ | ✓ | 文字・Text | `onPress` |
| Link | ✓ | ✓ | 文字 | `href` |
| Input | ✓ | ✓ | なし | `key` `onSubmit` |
| Select | ✓ | ✓ | なし | `key` `options` `onSelect` |
| Code | ✓ | ✓ | なし | `source` |
| Markdown | ✓ | ✓ | なし | `text` |
| Progress | ✓ | ✓ | なし | `label` |
| Client | ✓ | ✓ | なし | `key` `module` |
| Svg | ✓ | – | なし | `source` `alt` |
| Raster | – | ✓ | なし | `key` `columns` `rows` `cells` |
| Image | – | ✓ | なし | `source` `columns` `rows` `alt` |

（Shader は Backdrop 専用なのでモックでは扱わない。vscode / mobile もモックでは扱わない）

## props

**Box**（`mono`: アプリ版で中身ごと等幅のセルに乗せる。文字で描くグラフ・アートに。`overflowX="scroll"`: 1 行 1 `Text` の表・グラフを横にまとめてスクロール。ターミナルは各行を端で切る）: `key` `hover` `position`(relative|absolute) `top` `left` `right` `bottom` `anchor`(above) `flexDirection`(row|column|row-reverse|column-reverse) `flexGrow` `flexShrink` `flexWrap`(nowrap|wrap|wrap-reverse) `alignItems`(flex-start|center|flex-end|stretch) `alignSelf`(flex-start|center|flex-end|auto) `justifyContent`(flex-start|center|flex-end|space-between|space-around|space-evenly) `gap` `columnGap` `rowGap` `width` `height` `minWidth` `minHeight` `margin*` `padding*`（X / Y / Top / Bottom / Left / Right） `borderStyle` `borderColor` `borderDimColor` `backgroundColor` `overflow`(visible|hidden) `overflowX`(visible|scroll) `display`(flex|none) `mono` `blur`

- 数値の寸法はセル数（横は 1 文字、縦は 1 行）。文字列は `"50%"`。間隔は数値か `xs` `sm` `md` `lg` `xl`。
- `borderStyle`: `single` `double` `round` `bold` `classic` `arrow` `dashed` `quote`
- `blur`: アプリ版だけぼかす（値はセル単位）。`position="absolute"` か absolute の子が必要、中身は Box / Text / 操作できない Svg だけ、1 ツリー 4 個まで。`next(e)` を含むツリーと BesidePrompt / AskUserQuestion / Ask / Backdrop / Underlay では使えない（キットは ✗ で指摘）
- `hover` が効くのは、いちばん近い key 付きの Box（自分を含む）の上にポインタがあるとき。`scope` を付けると、その名前のグループのどれかの上にあるとき。見えない Box にはポインタが乗らないので、ツールチップの key は外側の Box に付ける
- `hover`: `scope`（グループ名）`borderStyle` `borderColor` `borderDimColor` `backgroundColor` `display`(flex) `top` `left` `right` `bottom`

**Text**: `color` `backgroundColor` `dimColor` `bold` `italic` `underline` `strikethrough` `inverse` `size`(caption|footnote|body|heading|title) `weight`(regular|medium|semibold|bold) `mono` `tabular` `dir`(ltr|rtl) `wrap`(wrap|end|middle|truncate|truncate-start|truncate-middle|truncate-end|clip) `maxLines` `hover`（`scope` `color` `backgroundColor` `dimColor` `bold` `italic` `underline` `strikethrough` `inverse`）

- `size` `weight` `mono` はターミナル版では効かない。

**Button**: `key` `label` `hotkey`(1 文字) `action` `plain`(true) `dimColor` `variant`(primary|secondary) `role`(dismiss) `autoFocus`(true) `hover` `onPress`

**Link**: `href` `label`
**Input**: `key` `label` `placeholder` `value` `submitLabel` `rows` `autoFocus` `onInput` `onSubmit`
**Select**: `key` `label` `options`（`[{ value, label? }]`） `value` `autoFocus` `onSelect`
**Code**: `source` `language` `path` `startLine` `format`(source|diff) `wrap`(wrap|truncate-end)
**Markdown**: `text` `dimColor` `onLinkPress` `pressableLinks`
**Progress**: `label` `value` `max` `valueText` `color`
**Client**: `key` `module` `props` `width` `height` `flexGrow`
**Svg**: `source`（`<svg` で始まる、131,072 文字まで） `alt`（必須） `width` `height`（**CSS ピクセル**。省くと SVG 自身の幅、高さは比率どおり） `isInteractive`

- 既定では画像として描かれる。`isInteractive` を付けるとスクリプトなしの枠で描かれ、`:hover`・SMIL アニメーション・`<title>` のツールチップが効く（スクリプトと on〜 属性は常に取り除かれる）。
- `<image>`・`<foreignObject>`・埋め込みフォント・CDATA は拒否される。アプリ版は書き直すと最大 2 倍ほど長くなるので、55,000 文字以下が安全。
- フックは配色を知らないので、色は `<style>` に両方書いて `@media (prefers-color-scheme: dark)` で切り替える（アプリは今の配色を渡す ※実機で要確認）。
**Raster**: `key` `columns`(1〜512) `rows`(1〜256) `cells`（base64 の u32 三つ組 `[codePoint, fg, bg]`。色は `0x00RRGGBB`、端末の既定色は `0x01000000`）
**Image**: `source` `columns` `rows` `alt`

## 色

テーマキー（ユーザーのテーマに追従する）:
`text` `inverseText` `inactive` `subtle` `suggestion` `remember` `success` `error` `warning` `merged` `claude` `permission` `planMode` `autoAccept` `promptBorder` `bashBorder` `ide` `diffAdded` `diffRemoved` `diffAddedDimmed` `diffRemovedDimmed` `diffAddedWord` `diffRemovedWord`

生の色（`#rrggbb` `rgb()` `hsl()` CSS の色名）も使えるが、ライト／ダーク両方で確認が必要。`accent` `primary` のような名前はテーマキーにないので、黙って色が付かない。

## 描画サイト

| サイト | アプリ版 | ターミナル版 | モックでの `e.props` | 制限 |
| --- | :-: | :-: | --- | --- |
| Pane | ✓ | ✓ | `title` `isFocused` `bodyColumns` `placement` | widget はアプリ版のみ。ターミナルの dock はフルスクリーンかつ 110 列以上 |
| AbovePrompt | ✓ | ✓ | `isWorking` `isCollapsed` `hasSurvey` `maxRows` `bodyColumns` | Mod ごとに 1 行。幅は `bodyColumns` |
| BesidePrompt | ✓ | フルスクリーンのみ | — | Box / Text / Client のみ、hover 不可 |
| StatusLine | – | ✓ | `text` | — |
| Placed | – | ✓ | — | — |
| ContextMenu | ✓ | – | `row` | Button / Link を返す |
| ToolUse | ✓ | ✓ | `tool` `summary` `result`（モックの標準行） | `await next(e)` を含める |
| UserMessage / AssistantMessage | ✓ | ✓ | `isExpanded` `text` | isExpanded のときは `next(e)` に戻す |
| Spinner | ✓ | ✓ | — | 「処理中」をオンにすると出る |

## キットの API

```js
ModMock.mount({
  name, title, description,
  scenarios: { 場面名: 状態オブジェクト, ... },   // ツールバーで切り替え
  pane: { id, title },                               // Pane を使うとき
  toasts: state => string[],                         // $.ui.toast の模擬
  status: state => string,                           // $.ui.status の模擬（StatusLine の e.props.text）
  transcript: { user, assistant, tool: { name, summary, result } }, // 標準の会話行の文言
  desktopPalette: { dark: { bg, surface, text, muted, accent, border }, light: {...} },
  sites: { AbovePrompt: async ($, e, next) => tree, ... },
})

$.ui.resolve(e)   // 要素テーブル（サーフェスにない要素は ✗）
$.mock.state      // 現在の場面の状態
$.mock.set(patch) // 状態を変えて再描画（Button の onPress などから）
$.mock.isWorking  // 「処理中」トグル
ModMock.rasterCells(columns, rows, (x, y) => [char, fg, bg]) // Raster.cells を作る
ModMock.clients['./x.tsx'] = (props, { Box, Text, h }) => tree // Client の中身の模擬（使える要素は Box / Text / Button / Link / Input / Select / Code / Markdown。Svg はない）
ModMock.cellWidth(str) // 端末の表示幅（全角 2）
```

URL でも表示を指定できる: `?surface=desktop|terminal|both&mode=dark|light&placement=dock|inline|widget|closed&columns=80&fullscreen=1&working=1&scenario=<場面名>`

## グラフ部品（kit/mod-charts.js）

DOM も `$` も使わない純粋な関数。本物の Mod では `hooks/charts.ts` にコピーして使う。

色の指定: `'series1'`〜`'series8'`（系列。この順で使う）、`'good'` `'warning'` `'serious'` `'critical'`（状態）、`'accent'`（増えるもの）、`'muted'`、`'#rrggbb'`、`['#light', '#dark']`。

**アプリ版**（SVG 文字列を返す → `h(Svg, { source, alt, isInteractive? })`）

| 関数 | 引数 | 主なオプション |
| --- | --- | --- |
| `svg.sparkline(values, o)` | 数値の配列 | `width` `height` `color` `area` `min` `max` |
| `svg.line(series, o)` | `[{ name, values, color? }]` | `width` `height` `x`（ラベル） `format` `max` `ticks` `legend` `tooltips` |
| `svg.bars(items, o)` | `[{ label, value, color?, display? }]` | `width` `labelWidth` `max` `format` `color` |
| `svg.columns(values, o)` | 数値の配列 | `width` `height` `x` `highlightLast` `highlight` `color` `format` |
| `svg.stack(parts, o)` | `[{ label, value, color? }]` | `width` `thickness` `total`（残りは track） `marker`（0〜1 の目印線） `legend` `format` |
| `svg.donut(parts, o)` | `[{ label, value, color? }]` | `size` `thickness` `value` `caption` |
| `svg.ring(ratio, o)` | 0〜1 | `size` `thickness` `color` `thresholds` `value`（false で非表示） |
| `svg.gauge(ratio, o)` | 0〜1 | `width` `thickness` `thresholds`（既定 [0.7, 0.9]） `caption` `value` |
| `svg.heatmap(grid, o)` | `grid[row][col]` = 0〜1 | `cell` `gap` `rows` `cols` `color` `format` |

ツールチップ（`<title>`）とホバーは `isInteractive` を付けたときだけ効く。

**ターミナル版**（文字列か文字列の配列を返す → 1 行 1 `Text`）

| 関数 | 結果 |
| --- | --- |
| `text.spark(values)` | `▁▂▃▅▇` の 1 行 |
| `text.bar(ratio, width, { track })` | 1/8 セル刻みの横棒（残りは `░`） |
| `text.columns(values, height)` | 縦棒の行の配列 |
| `text.braille(values, width, height)` | 点字の折れ線の行の配列 |
| `text.heat(grid)` | `·░▒▓█` の行の配列 |
| `text.pie(ratio)` | `○◔◑◕●` の 1 文字 |

ほかに `ModCharts.severity(ratio, [warn, crit])`（`good` / `warning` / `critical`）、`ModCharts.compact(n)`（1,284 / 12.9K）。

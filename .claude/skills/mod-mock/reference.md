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

**Box**: `key` `hover` `position`(relative|absolute) `top` `left` `right` `bottom` `anchor`(above) `flexDirection`(row|column|row-reverse|column-reverse) `flexGrow` `flexShrink` `flexWrap`(nowrap|wrap|wrap-reverse) `alignItems`(flex-start|center|flex-end|stretch) `alignSelf`(flex-start|center|flex-end|auto) `justifyContent`(flex-start|center|flex-end|space-between|space-around|space-evenly) `gap` `columnGap` `rowGap` `width` `height` `minWidth` `minHeight` `margin*` `padding*`（X / Y / Top / Bottom / Left / Right） `borderStyle` `borderColor` `borderDimColor` `backgroundColor` `overflow`(visible|hidden) `overflowX`(visible|scroll) `display`(flex|none) `mono` `blur`

- 数値の寸法はセル数（横は 1 文字、縦は 1 行）。文字列は `"50%"`。間隔は数値か `xs` `sm` `md` `lg` `xl`。
- `borderStyle`: `single` `double` `round` `bold` `classic` `arrow` `dashed` `quote`
- `hover`: `scope`（祖先 Box の key）`borderStyle` `borderColor` `borderDimColor` `backgroundColor` `display`(flex) `top` `left` `right` `bottom`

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
**Svg**: `source`（`<svg` で始まる、131,072 文字まで） `alt` `width` `height` `isInteractive`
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
ModMock.clients['./x.tsx'] = (props, { Box, Text, h }) => tree // Client の中身の模擬
ModMock.cellWidth(str) // 端末の表示幅（全角 2）
```

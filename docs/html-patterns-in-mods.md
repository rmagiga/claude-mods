# HTML のリッチな表現は Mod でどこまでできるか

Web（HTML / CSS）でよく使うリッチな表現（カード、バッジ、ツールチップ、タブ、モーダル、アニメーションなど）について、Claude Mod で表現できるかを調べた結果。

- 対象ビルド: Claude Code 2.1.335（2026-12-09 時点）。根拠はエンジンの型定義（`claude-code/index.d.ts`）と plugin-authoring スキルの reference.md / look.md。写真（`Image`）と内側のスクロール領域の行は 2.1.345 の型定義に合わせた。
- 前提: Mod の `ui.render` は **HTML でも CSS でもない**。Box / Text などの決まった要素と、決まった props だけでツリーを作る。CSS を直接書けるのは `Svg` の中（とテーマの背景）だけ。
- 要素・props の一覧は [rich-display.md](rich-display.md)、グラフは mod-mock スキルの `kit/mod-charts.js` を参照。

## 判定の記号

| 記号 | 意味 |
| --- | --- |
| ◎ | 専用の仕組みがあり、そのまま作れる |
| ○ | 既存の要素の組み合わせで作れる（見た目は Web と少し違う） |
| △ | 一部だけ、または限られた場所・サーフェスでだけ作れる |
| × | 作れない（代わりの表現を使う） |

アプリ版 = デスクトップアプリ（desktop）、ターミナル版 = CLI（terminal）。

---

## 1. まとめ（先に結論）

**作りやすいもの**: カード（角丸の枠＋背景）、バッジ、数字のタイル、リスト、表、タブ、アコーディオン、モーダル、ツールチップ、トースト、通知、コードブロック（差分・コピー）、Markdown、グラフ、進捗バー、ショートカットキー。

**工夫が必要なもの**: 影（`blur` で近似、アプリ版のみ）、発光、スライダーやドラッグ（`Client` の中だけ）、アニメーション（再描画・`Client`・Svg）、グラデーション（Svg の中かテーマの背景だけ）、アバター（イニシャル・Svg・Image）。

**作れないもの**: 動画、Web フォント、任意の CSS（`box-shadow`・`transition`・`grid`・`backdrop-filter` など）、iframe での Web ページ埋め込み、ファイル選択・日付選択などのネイティブ部品。

いちばん大きな違いは、**Box には角丸の半径・影・グラデーションの指定がない**こと。これらはテーマの `style`（会話の行だけ）か、`Svg` の中でしか使えない。

---

## 2. コンテナ・レイアウト

| HTML の表現 | 判定 | Mod での作り方 | アプリ版 | ターミナル版 |
| --- | :-: | --- | :-: | :-: |
| カード（枠・背景・余白） | ○ | `Box borderStyle="round" backgroundColor paddingX paddingY` | ✓ | ✓（文字の枠） |
| カードの影・浮き上がり | △ | `ui.render` の Box に影はない。`blur` 付きの Box を `position="absolute"` で下にずらして置くと近似できる（下の制約あり）。Pane の widget はアプリが影付きで描く | ✓（近似） | – |
| 角丸の半径を自由に | △ | Box は `round` の 1 種類だけ。半径 0〜64 を選べるのはテーマの `style`（会話の行）だけ | △ | – |
| カードのタイトルを枠線に埋め込む | × | 枠の上の行にタイトルの Text を置く | – | – |
| グリッド（CSS grid） | ○ | `flexWrap="wrap"` + 子の `width`（セル数か `"50%"`） | ✓ | ✓ |
| 2 カラム・サイドバー | ○ | 横並びの Box。画面の横に常駐させるなら Pane（dock） | ✓ | ✓（フルスクリーン 110 列以上で dock） |
| 重ねる・浮かせる（z-index） | ○ | `position="absolute"` + `top/left/right/bottom`。周りを動かさずに上に描く | ✓ | ✓ |
| 内側のスクロール領域 | △ | 縦のスクロールは Pane・帯がまるごと持つ。ターミナル版の Pane では 1 つの Box だけを `overflowY="scroll"` でスクロールさせられる。横は `overflowX="scroll"`（1 行 1 Text の表・グラフ向け、ターミナルは端で切る）。`$.ui.scroll` で位置を動かせる | △ | △ |
| sticky ヘッダー | × | Pane の見出しを使う。表の見出しの固定はできない | – | – |
| リサイズできる分割ペイン | × | Pane の位置と幅はアプリが決める | – | – |
| 全画面アプリ | ○ | `$.ui.open({ id, placement: 'full' })` | ✓ | ✓ |
| レスポンシブ（ブレークポイント） | ○ | `e.props.bodyColumns` と `e.props.placement`（dock / inline / widget / full）で描き分ける | ✓ | ✓ |

**影（blur）の制約**（型定義の `BoxProps.blur`）: 描くのはアプリ版だけで、他では影のない Box になる。`blur` を付けた Box は `position="absolute"` か absolute の子を持ち、中身は Box / Text / 操作できない Svg だけ（Button・Input・Client・`hover` の display・`overflow: hidden` は不可）。1 つのツリーに 4 個まで。`next(e)` を含むツリーでは使えない。BesidePrompt・AskUserQuestion・Ask・Backdrop・Underlay では拒否される。

```tsx
// 影付きカード（アプリ版）。影の Box を先に置き、カードを上に重ねる
<Box>
  <Box position="absolute" top={0.4} left={0.6} width="100%" height={5} blur={1.5} backgroundColor="#0003" />
  <Box borderStyle="round" backgroundColor={CARD_BG} paddingX={2} paddingY={1} flexDirection="column">
    <Text bold>今日のトークン</Text>
    <Text size="title">296K</Text>
  </Box>
</Box>
```

**面の色に使えるテーマキーがない**: `ui.render` の色のテーマキー（`text` `subtle` `claude` `success` など 23 個）は文字・状態の色で、カードの面（surface）に当たるキーがない。背景を塗るなら生の色（ライト／ダークで同じ色になる）を使うことになるので、**枠だけのカード**にするか、半透明の色（`#8881` のような）で両モードに馴染ませるのが安全（透明度付きの色がターミナルでどう描かれるかは未確認）。上の `CARD_BG` もその前提で選ぶ。

---

## 3. 小さな部品

| HTML の表現 | 判定 | Mod での作り方 | アプリ版 | ターミナル版 |
| --- | :-: | --- | :-: | :-: |
| バッジ・チップ・ピル・タグ | ○ | `Box borderStyle="round" paddingX={1}` に Text。枠なしなら `Text backgroundColor` で前後に空白 | ✓ | ✓ |
| 通知の件数バッジ（右上の丸） | ○ | 親に `key`、子に `position="absolute" top={-1} right={-1}` の小さな Box | ✓ | ✓ |
| アイコン | ○ | Unicode のグリフ（◉ ✓ ✗ ▸ ⎇ ⏵）。アプリ版は小さな `Svg` も使える。アイコンフォントは不可 | ✓ | ✓（グリフのみ） |
| アバター | △ | イニシャルを丸い Box か Svg の円に入れる。写真は `Image`（四角のまま。丸く切り抜くなら画像側で） | △ | △ |
| 区切り線（hr） | ○ | 枠の 1 辺だけは描けないので、`─` を並べた dim の Text | ✓ | ✓ |
| 数字のタイル・KPI | ◎ | `Text size="title" tabular` + 補足の `dimColor` + スパークライン | ✓ | ✓（size は効かない） |
| ステータスの点・ランプ | ◎ | `Text color="success"` の `●`、`◐ ○` | ✓ | ✓ |
| キーボードのキー表示（kbd） | ○ | `Text inverse` か `backgroundColor` で囲む。押せるなら Button の `hotkey` が自動で示す | ✓ | ✓ |
| 注意書き・コールアウト | ○ | `borderStyle="quote"`（左の縦線）+ 色付きの見出し、または `▎` | ✓ | ✓ |
| 空の状態（イラスト付き） | ○ | アプリ版は Svg のイラスト、ターミナル版は短い文 | ✓ | ✓ |
| 発光・ネオン | ○ | `blur` の Box を文字の下に置く（制約は §2） | ✓ | –（くっきり描かれる） |

---

## 4. 操作できる部品

| HTML の表現 | 判定 | Mod での作り方 | アプリ版 | ターミナル版 |
| --- | :-: | --- | :-: | :-: |
| ボタン（主・副） | ◎ | `Button variant="primary"` / 既定、`plain`（枠なし）、`dimColor`（控えめ）、`role="dismiss"` | ✓ | ✓ |
| アイコンボタン | ○ | `Button plain` に 1 文字のラベル（`🔊` など）。それ自体が操作になる | ✓ | ✓ |
| クリックできるリスト行 | ◎ | `<Button key plain onPress>{name} <Text dimColor>2m</Text></Button>` | ✓ | ✓ |
| リンク | ◎ | `Link href`（https をアプリ側で開く）。Markdown のリンクは `onLinkPress` で受け取れる | ✓ | ✓ |
| テキスト入力・テキストエリア | ◎ | `Input`（`rows` で複数行、`onInput` で毎回、`onSubmit` で確定） | ✓ | ✓ |
| ライブ検索・絞り込み | ○ | `Input onInput` で `$.state` を更新し、一覧を描き直す | ✓ | ✓ |
| セレクト・ラジオ | ◎ | `Select options value onSelect` | ✓ | ✓ |
| チェックボックス・トグルスイッチ | ○ | 専用要素はない。`Button` のラベルを `☑ / ☐`、`◉ オン` に切り替える | ✓ | ✓ |
| セグメント（タブ風の切替） | ○ | 横並びの Button。選ばれたものだけ `variant="primary"` | ✓ | ✓ |
| タブ | ○ | 上と同じ。または `$.ui.open` を複数開くと Pane がアプリのタブとして並ぶ | ✓ | ✓ |
| アコーディオン・details | ○ | `▸ / ▾` 付きの Button で開閉を `$.state` に持つ | ✓ | ✓ |
| ドロップダウンメニュー | ○ | Button で開閉を切り替え、`position="absolute"` の Box にメニューの Button を並べる | ✓ | ✓ |
| 右クリックメニュー | ◎ | `ContextMenu` サイトで Button / Link を返す（2 つ以上は Box にまとめる。配列は拒否される） | ✓ | – |
| ツールチップ・ホバーカード | ○ | `key` 付きの Box の中に `display="none"` + `hover={{ display: 'flex' }}` の absolute Box。Svg なら `isInteractive` で `<title>` | ✓ | △（フルスクリーンのみポインタが届く） |
| ホバーで色が変わる | ○ | Box / Text / Button の `hover`（色・背景・枠・太字など） | ✓ | △ |
| スライダー・つまみ | △ | `Client` の中で `onPointer`（down / move / up）を受けて描く。手軽にするなら − / ＋ の Button | ✓（Client） | ✓（Client） |
| ドラッグ＆ドロップ | △ | `Client` の領域の中だけ（押してから離すまで pointer を持てる）。カードの移動は Button / hotkey で代える | △ | △ |
| モーダル・ダイアログ | ◎ | `$.ui.open({ id, focus: true, closeOnEscape: true, holdToasts: true, wait: true })` で閉じるまで待って値を受け取る。選択肢だけなら `$.ui.ask(question, options)` | ✓ | ✓ |
| ドロワー・サイドシート | ◎ | Pane（dock） | ✓ | ✓（フルスクリーン） |
| ショートカットキー | ◎ | Button の `hotkey`、エンジンの操作に結びつける `action` | ✓ | ✓ |
| コピーボタン | ◎ | `onPress: press => $.ui.copy({ text, surface: press.surface })` | ✓ | ✓ |
| 選択範囲を使う | ○ | `$.ui.selection()`、ContextMenu の `e.props.selection` | ✓ | ✓ |
| 日付・色・ファイルの選択 | × | 専用の部品はない。Input に書いてもらうか、選択肢を Select にする | – | – |

```tsx
// ツールチップ（アプリ版とフルスクリーンのターミナル版）
<Box key="ctx">
  <Text>◉ 52%</Text>
  <Box position="absolute" top={-3} left={0} display="none" hover={{ display: 'flex' }}
       borderStyle="round" backgroundColor={TOOLTIP_BG} paddingX={1} flexDirection="column">
    <Text bold>コンテキスト</Text>
    <Text dimColor>自動圧縮まで 43%</Text>
  </Box>
</Box>
```
（ツールチップは下の文字に重なるので、`TOOLTIP_BG` は不透明な生の色にする。§2 のとおり面のテーマキーはない）

---

## 5. 情報の表示

| HTML の表現 | 判定 | Mod での作り方 | アプリ版 | ターミナル版 |
| --- | :-: | --- | :-: | :-: |
| 表 | ○ | `Markdown` の表（揃え指定可）。行ごとに背景色を変える・押せる行にするなら Box の行を並べる | ✓ | ✓ |
| 並べ替えできる表 | ○ | 見出しを Button にして並び順を `$.state` に持つ | ✓ | ✓ |
| ゼブラ縞 | ○ | 1 行おきに `backgroundColor` | ✓ | ✓ |
| ツリー表示 | ○ | インデント + `▸ ▾ ├─ └─` + 開閉の Button | ✓ | ✓ |
| カンバン | ○ | 横並びの列 Box にカード。移動はボタンかキー（ドラッグは Client のみ） | ✓ | ✓ |
| タイムライン・ステッパー | ○ | `● ─ ○` のグリフと Text、アプリ版は Svg でも | ✓ | ✓ |
| 進捗バー | ◎ | `Progress`（`value` を省くと終わりが分からない進捗） | ✓ | ✓ |
| スピナー・スケルトン・シマー | △ | 静止なら dim の Text。動かすなら `Client` の `every`、アプリ版は `isInteractive` の Svg のアニメーション、ターミナル版は Raster + `$.ui.blit` | △ | △ |
| グラフ | ◎ | アプリ版は Svg、ターミナル版は文字か Raster（mod-mock の `mod-charts.js`） | ✓ | ✓ |
| コードブロック | ◎ | `Code`（`language` `path` `startLine`、`format: 'diff'` で差分） | ✓ | ✓ |
| リッチテキスト | ◎ | `Markdown`（見出し・リスト・表・コード・リンク。アシスタントの返信と同じ描画） | ✓ | ✓ |
| トースト | ◎ | `$.ui.toast(text)` | ✓ | ✓ |
| OS の通知 | ◎ | `$.ui.notify(text)`（ユーザーの通知設定を通る） | ✓ | ✓ |
| 帯・バナー | ◎ | `AbovePrompt`（Mod ごとに 1 行） | ✓ | ✓ |

---

## 6. 見た目全体・装飾

| HTML の表現 | 判定 | Mod での作り方 | アプリ版 | ターミナル版 |
| --- | :-: | --- | :-: | :-: |
| 配色テーマ・ダークモード | ◎ | テーマキーの色はユーザーのテーマに追従。アプリ全体は `$.theme.set({ colors })` | ✓ | ✓（テーマキー） |
| 会話の吹き出しのデザイン | ◎ | `$.theme.set({ style })`: 角丸・影・枠・余白・グラデーション・9-slice の飾り枠・傾き・書体 | ✓ | – |
| グラデーション | △ | Box の背景は単色だけ。グラデーションはテーマの背景・会話の行の `fill`、または Svg の中（`linearGradient`） | △ | – |
| すりガラス（backdrop-filter） | △ | テーマの背景の `glass`（`{ blur, tint, opacity }`）だけ。Box にはない | △ | – |
| 動く背景 | ○ | テーマの `backdrop: { scene }` + Backdrop サイトの Svg（ポインタに反応させるなら Shader）。※ 2026 年 12 月時点で描かれない不具合の報告あり | ○ | – |
| Web フォント | × | テーマの `style` で `sans` `serif` `mono` `code` `cursive` から選ぶだけ。Svg にも埋め込めない | – | – |
| 文字の大きさ・太さ | ○ | `size`（5 段階）・`weight`・`mono`・`italic`。ターミナル版は bold と色だけ | ✓ | △ |
| CSS のトランジション・キーフレーム | △ | Box に CSS は書けない。状態を変えて描き直す（`$.ui.invalidate` は秒間 10 回まで）、`Client` の `every`、Svg 内の CSS / SMIL（アプリ版は `isInteractive` のとき） | △ | △ |
| 紙吹雪などの演出 | ○ | `isInteractive` の Svg アニメーションか `Client`。reduced-motion を守る | ✓ | ✓（Client） |
| 効果音 | ○ | テーマの `sound` の cue、`$.audio.play({ asset })` | ✓ | ✓ |

---

## 7. メディア・埋め込み

| HTML の表現 | 判定 | Mod での作り方 | アプリ版 | ターミナル版 |
| --- | :-: | --- | :-: | :-: |
| 写真・PNG | ○ | `Image`（PNG / RGBA）。ターミナル版は kitty / Ghostty / iTerm2 3.5+ 以外で alt。Svg に `<image>` を入れると拒否される | ✓ | ○ |
| SVG のイラスト・図 | ◎ | `Svg`（131,072 文字まで、目安 55,000） | ✓ | – |
| ドット絵・セルの絵 | ○ | ターミナル版は `Raster`。アプリ版は `Box mono` に文字で描くか Svg | ✓ | ✓ |
| 動画 | × | – | – | – |
| Canvas / WebGL | △ | `Shader` は Backdrop 専用。Pane の中で自由に描く手段はない（Svg か Client の Box / Text） | – | – |
| iframe で Web ページを埋め込む | × | アプリ版の Svg の枠（`isInteractive`）はスクリプトなしの SVG 専用 | – | – |
| 画面の上にふわっと浮かぶ部品 | ○ | `BesidePrompt` の absolute Box（`floatRows`、`anchor="above"`）。ターミナル版の背景効果は `Underlay` | ✓ | ✓（フルスクリーン） |

---

## 8. 知っておく制約

- **面（surface）の色のテーマキーがない**: Box の背景をライト／ダークに追従させられない。枠だけ・半透明・生の色のどれかにする（§2）。
- **`Client` の中では Svg が使えない**: Client のツリーで使えるのは Box / Text / Button / Link / Input / Select / Code / Markdown だけ（型定義の `ClientElements`）。高頻度で描き直す部品は文字で作る。
- **Svg の中のスクリプトは動かない**: `isInteractive` でも、スクリプトと on〜 属性は取り除かれる。押す操作は外側の Button で受ける。
- **アプリ版の Svg は、`isInteractive` がないと画像として描かれる**: ホバーとツールチップは効かない。
- **ホバーはクリックではない**: クリックで開閉するものは Button + `$.state` で作る。ターミナル版はフルスクリーン以外ではポインタが届かないので、`hotkey` も付ける。
- **描き直しの頻度に上限がある**: `$.ui.invalidate` は秒間 10 回まで（ターミナルの表示中の要素は 30 回）。滑らかに動かすなら `Client` か Raster + `$.ui.blit`。
- **文字数の上限**: 1 つのツリーで描かれる文字は最初の 100,000 文字まで。
- **アクセシビリティの設定が優先される**: 透明度を下げる・コントラストを上げる設定では、`blur` やテーマの style は外される。

---

## 9. mod-mock で試すとき

mod-mock のキットは、§2〜§5 の多くをそのまま模擬できる。書き方の見本は [examples/html-patterns.html](../.claude/skills/mod-mock/examples/html-patterns.html)（カード・影・発光・数字のタイル・コールアウト／バッジ・件数バッジ・アバター・ツールチップ・タイムライン／セグメント・チェックボックス・アコーディオン・ドロップダウン・増減・セレクト・コピー／並べ替えできる表・リスト・ツリー・カンバン・Markdown の表）。

キットの検証パネルは次も指摘する。

- `blur` の制約: absolute が必要、中身は Box / Text / 操作できない Svg だけ、1 ツリー 4 個まで、`next(e)` と同居不可、使えないサイト（✗）
- `Client` のツリーで使えない要素（Svg など。BesidePrompt では Box / Text だけ）（✗）
- `hover` が効かない置き方: key 付きの Box の外にある、見えない Box 自身に key を付けたツールチップ（⚠）

テーマの `style`（会話の行の影・角丸・グラデーション・9 スライス・回転）も、`config.theme` に書けばアプリ版の会話の行に描かれ、範囲外の値（✗）と 3:1 未満の文字（⚠）を指摘する。見本は [examples/theme-style.html](../.claude/skills/mod-mock/examples/theme-style.html)。

## 出典

- 型定義: `BoxProps`（`position` `hover` `blur` `mono` `overflowX`）、`ButtonProps`（`variant` `plain` `action` `hotkey`）、`SvgProps`、`ClientElements` / `ClientSurface` / `ClientPointerEvent`、`PaneOpenArgs`（`focus` `closeOnEscape` `holdToasts` `placement` `wait`）、`$.ui`（`toast` `notify` `ask` `copy` `selection` `scroll` `open`）
- plugin-authoring スキル: reference.md（`ui.render` の各サイト、Raster / Image / Markdown、文字数の上限）、look.md（テーマの `style`・`backdrop`・`glass`・Svg の制約）
- 関連: [rich-display.md](rich-display.md)、[popular-mods-design.md](popular-mods-design.md)

# Mod の表示をリッチにする方法

Claude Code の Mod（関数フック型プラグイン）で表示をリッチにするための手段をまとめたドキュメント。

- 対象ビルド: Claude Code 2.1.335（2026-12-09 時点）。要素の表（§2.1）・`Image`（§5.3）・`overflowY` は 2.1.345 の型定義に合わせた。API はまだアーリーアクセスで、リリースごとに変わる。
- 一番正確な情報源は、エンジンが書き出す型定義 `mods/<mod>/.claude-plugin/types/claude-code/index.d.ts`（約3万行）。迷ったら `'ui.render'`、`BoxProps`、`ThemeStyle` などの名前で grep する。
- このリポジトリの方針（CLAUDE.md）に合わせて、**アプリ版（desktop）→ ターミナル版（terminal）** の順に整理している。

---

## 1. 全体像: 表示の手段は 4 階層

| 階層 | 手段 | 書く量 | 主な表示先 |
| --- | --- | --- | --- |
| ① 一行の通知 | `$.ui.status(text)`、`$.ui.toast(text)`、`$.ui.notice` | 1 行 | 全サーフェス |
| ② 既存 UI の描き換え | `on('ui.render', { component }, hook)` で要素ツリーを返す | 中 | サイトごとに異なる（§3） |
| ③ 独自の場所 | Pane（サイドパネル）、AbovePrompt（帯）、BesidePrompt、Placed、ContextMenu など | 中〜大 | §3 |
| ④ 見た目全体 | `$.theme.set({ colors, style, backdrop, sound })` | 中 | アプリ版（desktop / mobile）のみ |

さらに高度な描画として、Client モジュール・Raster・Image・Svg・Shader がある（§5）。

```tsx
// ui.render の基本形: どのサイトでも同じ
on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
  const { Box, Text } = $.ui.resolve(e)   // サーフェスごとの要素テーブル
  return (
    <Box gap={1}>
      <Text bold color="claude">●</Text>
      <Text dimColor>ready</Text>
    </Box>
  )
})
```

- `e.surface` は `terminal` / `desktop` / `vscode` / `mobile`。分岐すると `$.ui.resolve(e)` の戻り値の型も絞り込まれる。
- 書き方は 3 通り。**ツリーを返す**（置き換え）、**`next({ ...e, props })`**（props だけ変える）、**`next(e)`**（何もしない）。組み合わせもできて、`<Box>{await next(e)}<Text>…</Text></Box>` のように元の描画を包める。
- ツリーが検証に通らない場合（受け付けない prop を使った、必須の prop がないなど）は、そのフックだけがスキップされ、エンジンの標準描画に戻る。壊れても致命的ではないが、**何も表示されないまま気づかない**ことがある。

---

## 2. 要素（プリミティブ）

### 2.1 サーフェス別の要素テーブル

| 要素 | terminal | desktop | mobile | vscode | 用途 |
| --- | :-: | :-: | :-: | :-: | --- |
| Box / Text | ✓ | ✓ | ✓ | ✓ | レイアウト（flexbox）と文字 |
| Button / Link | ✓ | ✓ | ✓ | ✓ | 操作・リンク |
| Input / Select | ✓ | ✓ | △(※1) | ✓ | 入力 |
| Code | ✓ | ✓ | ✓ | ✓ | シンタックスハイライト、`format: 'diff'` で差分表示 |
| Markdown | ✓ | ✓ | ✓ | ✓ | アシスタント返信と同じ描画 |
| Progress | ✓ | ✓ | △(※1) | ✓ | 進捗バー（`label` + `value` 0〜1） |
| Client | ✓ | ✓ | – | – | 別ファイルの描画モジュール（§5.1） |
| Svg | – | ✓ | ✓ | ✓ | ベクター画像（131,072 文字まで） |
| Shader | – | ✓(※2) | ✓(※2) | – | GPU シェーダー（Backdrop 専用） |
| Raster | ✓ | – | – | – | セルのグリッド（スパークライン、ヒートマップ、ピクセルアート） |
| Image | ✓ | ✓ | △(※3) | △(※3) | PNG/RGBA 画像（§5.3） |

※1 アプリ側が `draws` で対応を宣言した場合のみ。対応していなければ空の Box（Progress は Box と Text）になる。
※2 Backdrop の中だけで使える。
※3 置けるが画像にはならず、常に `alt` の文字になる。

> **ポイント**: Svg はターミナル版になく、Raster はターミナル版にしかない。`Image` はどこにでも置けるが、画像になる条件がサーフェスで違う。「絵」を出すならサーフェスで分岐が必須（§6）。

### 2.2 リッチさに効く主な props

**Box**（`BoxProps`）
- レイアウト: `flexDirection`、`gap`、`columnGap`、`rowGap`、`alignItems`、`justifyContent`、`flexGrow`、`flexWrap`、`width`、`height`（数値はセル数、文字列は `"50%"`）
- 装飾: `borderStyle`（`single` `double` `round` `bold` `classic` `arrow` `dashed` `quote`。**`rounded` は存在せず、指定すると枠が描かれない**）、`borderColor`、`backgroundColor`、`padding*`、`margin*`
- 重ね合わせ: `position: 'absolute'` と `top` `left` などで周りをずらさずに上に描く。`anchor: 'above'` も使える
- ホバー: `key` と `hover: { … }` を付けた Box でホバー時のスタイルを変えられる。`display: 'none'` と `hover: { display: 'flex' }` を組み合わせるとツールチップ風のカードになる
- 発光: `blur` を付けた Box をくっきりした文字の下に置くとグローになる（desktop ではぼかしが効き、他のサーフェスではくっきり描かれる）
- 横スクロール: `overflowX="scroll"` の中に 1 行 1 `Text` を並べると、表やチャートの列がずれない
- 縦の部分スクロール: Pane の中の 1 つの Box に `overflowY="scroll"` を付けると、その Box だけがスクロールし、上下の見出しや入力欄は動かない（いまはターミナル版だけ。他はツリー全体がスクロールする）。1 ツリーに 1 つ、`height` は付けず、横に何も置かない

**Text**（`TextProps`）
- `color`、`backgroundColor`、`dimColor`、`bold`、`italic`、`underline`、`strikethrough`、`inverse`
- `size`（`caption` `footnote` `body` `heading` `title`）、`weight`（`regular` 〜 `bold`）、`mono`、`tabular`（等幅数字）※`size` と `mono` は VS Code では無視される
- `wrap`（`truncate-end` など）、`maxLines`

**Color** はテーマキー（例 `claude`、`success`、`error`、`warning`、`subtle`。ユーザーのテーマに追従する）か、生の色（`"#ff8800"`、`"red"`）。**テーマキーを優先する**と、ライト／ダークの両方で破綻しにくい。

**Button**: `variant="primary"`（主アクションをアクセント色に）、`hotkey`（1 文字のショートカット）、`plain`（括弧なし）、`role="dismiss"`（閉じるボタン）。Button の中に `Text` を入れて 1 行のリスト項目にできる:

```tsx
<Button key={id} plain onPress={open}>{name} <Text dimColor>2m</Text></Button>
```

リストの Button には必ず固有の `key` を付ける（`key` を省くとラベルが使われ、同じラベルの Button を区別できなくなる）。

---

## 3. 描画サイト（どこに描けるか）

`RenderComponent` の一覧（2.1.335）:
`AskUserQuestion` `Ask` `UserMessage` `AssistantMessage` `CodeBlock` `ToolUse` `ToolResult` `ToolGroup` `ToolProgress` `CommandOutput` `Spinner` `TurnDuration` `InfoNotice` `Welcome` `SessionMode` `PromptHint` `StatusLine` `Placeholder` `AbovePrompt` `AbovePromptList` `BesidePrompt` `BesidePromptList` `AgentRow` `CommandRow` `ContextMenu` `Pane` `Placed` `Backdrop` `Underlay` `UnderlayList`

### 3.1 自分の場所を持つサイト

| サイト | 開き方 | 表示先 | 向いているもの |
| --- | --- | --- | --- |
| **Pane** | `$.ui.open({ id, title })` → `{ component: 'Pane', requestId: id }` で描画 | 4 サーフェスすべて | ダッシュボード、ファイルツリー、ボード。desktop ではウィジェット（最小化した小さい表示）にもなる |
| **AbovePrompt** | フックを書くだけ（Mod ごとに 1 行） | 4 サーフェスすべて | メーター、状態の帯、ペット |
| **BesidePrompt** | フックを書くだけ | terminal（フルスクリーン）/ desktop Code タブ | 小さなバッジ、カウンタ（Box / Text / Client のみ） |
| **Placed** | `$.ui.place({ id })` | 4 サーフェスすべて | トランスクリプトの末尾に残す行 |
| **ContextMenu** | フックを書くだけ | desktop | 右クリックメニューの項目 |
| **Underlay** | フックを書くだけ | terminal（フルスクリーン） | 空いたセルに描く背景エフェクト |
| **Backdrop** | `$.theme.set({ backdrop: { scene } })` | desktop / mobile | 動く背景（§4.3） |
| **StatusLine** | フックを書くだけ | terminal | プロンプト下のステータス行。`e.props.text` を書き換えるか `next(e)` の周りに足す |

Pane で使う主な情報:
- `e.props.placement`: `dock`（横に並ぶ）/ `inline`（プロンプトの上）/ `widget`（desktop の最小化表示）。**同じ state から「詳細」と「ひと目で分かる要約」を描き分ける**のが定石。
  ```tsx
  return e.props.placement === 'widget' ? <Glance /> : <FullView />
  ```
- `e.props.bodyColumns`: 描画できる幅。ここに合わせてサイズを決める。
- `$.ui.open` のオプション: `focus` + `closeOnEscape` + `holdToasts` でダイアログとして動く、`backgroundColor` で背景色、`placement: 'full'` で全画面、`wait: true` で閉じるまで待って値を受け取る。

### 3.2 既存 UI を描き換えるサイト

| サイト | 内容 | 注意点 |
| --- | --- | --- |
| UserMessage / AssistantMessage | 会話の行 | `e.props.isExpanded`（ctrl+o）のときは `next(e)` に戻すのがマナー。描き換えても**モデルが読んだ内容は変わらない** |
| ToolUse / ToolResult / ToolGroup | ツール呼び出しの行 | `await next(e)` を自分のツリーに含めて元の行を残す。mobile では、`borderStyle` か `backgroundColor` 付きの Box で包むとカード表示になる |
| Spinner | 待機中の表示 | Raster + `$.ui.blit` でアニメーションさせる例がある（firstmate-calm） |
| CodeBlock | 返信中のコードフェンス（terminal のみ） | `props: { language }` でマッチ。mermaid を図に変える、などに使える |
| CommandOutput | スラッシュコマンドの出力行 | `{ component: 'CommandOutput', props: { command: 'mine' } }` |
| Welcome | 起動時のロゴ（terminal） | 空の Box を返すと消える |
| AskUserQuestion / Ask | 質問・許可ダイアログの上 | 置き換えはできず、上に足すだけ。行数制限あり（terminal は 12 行、他は 48 行） |

---

## 4. テーマ（アプリ版の見た目全体）

`$.theme.set({ colors, backdrop, overrideColorScheme, sound, style })` を `session.start` で **1 回、全部まとめて** 呼ぶ。後から呼ぶと全体が置き換わる。terminal と各エディタでは描かれない（`isDrawn: false` と `reason` が返る）。

### 4.1 colors

- 約 100 色のデザインシステム名があり、名前を間違えると**何も塗られず、エラーも出ない**。手書きしないこと。
- skill に付属する `make-colors.js` / `make-colors.d.ts` を Mod の `hooks/` にコピーして `makeColors()` を使う。
  - `anchors`: `surface-0`（ページ）〜`surface-3`（メニュー）、`text-primary` / `text-secondary` / `text-muted`
  - `roles`: `accent` `danger` `success` `warning` `pro`（コードのハイライトもここから決まる）
  - `problems` に `Desktop won't paint this theme` で始まる行がある間は、テーマ全体が無視される。
- 良いテーマの目安: グレーに色相を混ぜる、`text-primary` は 7:1 以上、danger は赤・success は緑のように意味を保つ、ダークは単なる反転ではなく「ランプに照らされた紙」のような別解にする。

### 4.2 style（会話行のスタイル）

`ui.render` なしで、会話の吹き出し・形・書体を変えられる。文字はアプリのテキストのままなので、選択・コピー・検索・スクリーンリーダーが壊れない。**見た目を変えるためにメッセージを Svg で描いてはいけない。**

| パーツ | 書体 | 箱 | 傾き |
| --- | :-: | :-: | :-: |
| `Text` / `Heading` | ✓ | – | – |
| `UserMessage` / `AssistantMessage` | ✓ | ✓ | ✓（-3〜3 度） |
| `ToolUse` | color / fontFamily のみ | ✓ | – |

- 書体: `fontFamily`（`sans` `serif` `mono` `code` `cursive` のどれか 1 つ）、`fontSize` 11〜28、`lineHeight` 12〜48（`1.5` のような倍率ではなくポイント数）
- 箱: `backgroundColor`、`radius`、`borderColor` / `borderWidth`、`shadow`、`padding`、`fill`（グラデーションやベクター）
- `fill.vector.slice` で 9-slice のベクター枠（破れた紙、テープ、吹き出しのしっぽなど）が作れる。
- メッセージのルールを最大 4 つ配列で渡すと、メッセージごとにどれか 1 つが選ばれて揺らぎが出る（付箋を交互に傾ける、など）。
- 文字と背景のコントラストが 3:1 未満のルールは、**黙ってアプリの標準色に戻される**。

### 4.3 backdrop（背景）

- 静的: `{ color }` / `{ gradient }` / `{ vector }`。フックは不要。
- 動的: `{ scene }` と `Backdrop` サイトのフックで `<Svg source={…} isInteractive />` を返す。CSS アニメーションは Svg の `<style>` に書く。`preserveAspectRatio="xMidYMid slice"` を付けると画面サイズに合わせて切り抜かれる。
- ポインタに反応させたいときは、Svg を `Shader` で包む（GPU）。クリックは `ui.pointer` で受け取る。
- 制約: 埋め込み画像・フォントは使えない、131,072 文字まで（実際には書き直しで膨らむので 55,000 文字程度が安全）、1 秒に 3 回を超える点滅は止められる、reduced-motion ではアニメーションが外される。
- 既知の問題（2026 年 12 月時点）: Backdrop scene が desktop で描かれない・アニメーションしない、という issue が複数立っている（anthropics/claude-code#109844、#109766、#109853）。**isDrawn: true でも実際に見えているかは目で確認する。**

### 4.4 sound

`sound: { ambience, cues }`。音声ファイルではなく、トーンとノイズのレイヤーを数値で指定する。cue は `send` `tool` `compact` `done` `ask` `error` `click`。ユーザーがタイトルバーのスピーカーを押すまで鳴らない。

### 4.5 フォールバックの定石

古いビルドは `style` や `sound` を受け付けずに throw するので、必ず段階的に試す。

```ts
try {
  const r = await $.theme.set(STYLED)          // style や sound を含むフル版
  if (!r.isDrawn) $.ui.status(`theme: ${r.reason}`)
} catch (error) {
  $.ui.log(String(error))
  await $.theme.set(BASE)                       // colors だけの安全版
}
```

---

## 5. 高度な描画

### 5.1 Client モジュール（自前の描画ループ）

`<Client key="…" module="./clock-face.tsx" props={…} />` で、別ファイルのモジュールが描画スレッドで動く。

- `surface.every(ms, fn)` でタイマー、`surface.onKey` / `surface.onPointer` で入力、`surface.setState` でローカル状態、`surface.post(data)` でフック側へ送信（フック側では `ui.message` で受け取る）。
- `$` は使えない。1 回の描画は 1 秒以内、ツリーは 20,000 ノード以内。
- ゲーム、時計、キー操作のある UI など、**再描画の頻度が高いもの**に向く。terminal と desktop で使える。

### 5.2 Raster（terminal のピクセル表現）

- 1 セルに「コードポイント・前景色・背景色」を詰めた 1 つの要素。**セルごとに Box を並べてはいけない。**
- 上半分ブロック `▀` で縦方向の解像度を 2 倍に、点字 `⣿` で 2×4 ドットの折れ線グラフが描ける。
- `$.ui.blit({ requestId, key, … })` で、再描画パスを通さずにその場で塗り替えられる（アニメーション向き。フル再描画が秒間 10 回程度に制限されるのに比べて高頻度にできる）。
- 最大 512 列 × 256 行。

### 5.3 Image（画像）

`<Image source={{ png }} columns={40} rows={12} alt="p95" />`。大きさはセル数（`columns` / `rows` は 1〜255）。`source` は PNG / RGBA のバイト列（base64、1 ツリー合計でデコード後 2 MiB まで）、ファイル、共有メモリ。子・`hover`・`onPress` は持てない。

| サーフェス | 描かれ方 |
| --- | --- |
| terminal | kitty / Ghostty は画像。iTerm2 3.5+ は `png` / `rgba` をフルスクリーン時だけ。それ以外は `alt` |
| desktop | `png` / `rgba` は静止画（枠に収めて中央）。`file` / `shm`、4096px を超える PNG、クラウドのセッションは `alt` |
| vscode / mobile | 常に `alt` |

どこでも `alt` になり得るので、**`alt` を意味のある文章にする**。`$.ui.blit` での差し替えはターミナル版だけ。

### 5.4 Svg（アプリ版の絵）

desktop / mobile / vscode で使える。アイコン、チャート、図に向く。131,072 文字まで。

### 5.5 アニメーションと再描画

- 描画が読む値は `$.state` に置き（`atom` / `read` / `update`、`types/index.d.ts` に型を宣言する）、ハンドラや別イベントから書き込む。書き込むと、その値を読んでいるインスタンスだけが自動で再描画される。
- モジュール変数はホットリロードで消えるので、描画用の状態には使わない。セッションをまたいで残すなら `$.store`。
- 定期更新は `$.clock.every(ms, fn)`。`$.ui.invalidate` は秒間 10 回（terminal の表示中要素は 30 回）に制限される。

---

## 6. アプリ版 → ターミナル版の調整方針

CLAUDE.md の方針に沿って、まずアプリ版で完成させてからターミナル版を調整する。調整時のチェックリスト:

| 観点 | アプリ版（desktop） | ターミナル版での代替 |
| --- | --- | --- |
| 絵・アイコン | Svg | Raster（ピクセル・点字）か Unicode グリフ（◉ ○ ● ✓ ✗ ▸ ▎） |
| 画像 | Image（`png` / `rgba`）か Svg | Image（kitty / Ghostty / iTerm2）→ 使えなければ `alt` |
| テーマ・背景 | `$.theme.set` | 描かれない。色は `ui.render` のツリーに直接持たせる（テーマキー推奨） |
| 会話行のスタイル | `style` | UserMessage / AssistantMessage を `ui.render` で包む（背景色付きの Box + padding） |
| 幅 | ピクセルで柔軟 | `e.props.bodyColumns` / `e.viewport.columns` に合わせる。全角文字は 2 セル幅になる点に注意 |
| ホバー・ポインタ | 使える | フルスクリーン以外ではクリックが届かない。`hotkey` を併用する |
| ステータス | BesidePrompt / ウィジェット | StatusLine / AbovePrompt |
| 色数 | フルカラー | 端末によっては 256 色以下。テーマキーなら端末のパレットに追従する |

分岐は 1 か所にまとめ、**共通のツリー + サーフェス差分だけ別関数** にすると、アプリ版の実装を崩さずに済む。

```tsx
const { Box, Text } = $.ui.resolve(e)
const icon = e.surface === 'terminal'
  ? <Text color="success">●</Text>                       // ターミナル版
  : <Svg source={DOT_SVG} alt="ok" width={2} height={1} /> // アプリ版（desktop / mobile / vscode）
```

古いビルドで新しい prop が拒否される場合に備えて、フックに `.catch` を付けて簡素な版を描くのも定石。

---

## 7. 検証と落とし穴

- `scripts/validate-all.ps1`（内部で `claude plugin validate`）で、フック・`$` の呼び出し・state キーを検証する。
- `tsc -p mods/<mod>` で型チェックする（読み込み後は `.claude-plugin/types/` に型が置かれる）。
- `claude plugin test mods/<mod>` で `*.test.tsx` を実行する（描画結果のテストもできる）。
- 黙って失敗するパターン:
  - `borderStyle="rounded"`（正しくは `round`）
  - テーマの colors に存在しないキーを書いた（`checkColors()` で確認できる）
  - コントラスト不足の style（3:1 未満）
  - Backdrop の scene を指定したのに、`Backdrop` サイトのフックがない
  - サーフェスにない要素（terminal で Svg など）を使った → その要素だけが空の Box になる。エラーも出ない（2.1.345 で確認）
- ホットリロード中は、フックの失敗がトランスクリプトに dim 行（`<plugin>: ui.render hook skipped: …`）で表示される。それ以外では `claude --debug` で確認する。

---

## 参考

- 公式ドキュメント: [Draw in the interface with a mod](https://code.claude.com/docs/en/plugins/mods/interface)、[Mods reference](https://code.claude.com/docs/en/plugins/mods/reference)
- ローカルの型定義（ビルドごとに再生成される）: `mods/<mod>/.claude-plugin/types/claude-code/index.d.ts`
- Backdrop 関連の issue: [#109844](https://github.com/anthropics/claude-code/issues/109844)、[#109766](https://github.com/anthropics/claude-code/issues/109766)、[#109853](https://github.com/anthropics/claude-code/issues/109853)
- 人気 Mod のデザイン分析: [popular-mods-design.md](popular-mods-design.md)

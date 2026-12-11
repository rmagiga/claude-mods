# mock-to-mod の参照

`scripts/mock-to-mod.mjs` が何をどう置き換えるか、本物の Mod の制約、データの出どころ。Claude Code 2.1.335 の型定義と `claude plugin validate` / `claude plugin test` で確かめた内容。

## 対応表

| モック | 生成される Mod | どこ |
| --- | --- | --- |
| `name` | Mod の名前（`--name` で変えられる） | plugin.json・marketplace.json |
| `description` | plugin.json の `description` | plugin.json |
| `scenarios` | 状態の型（全場面から推論）・初期値（「空」か `--initial`）・テストの場面 | `types/index.d.ts`・`state.ts`・`register.test.tsx` |
| `$.mock.state` | `const __state = await read($, modState)`（フックの先頭） | `register.tsx` |
| `$.mock.set(patch)` | `modChange(patch)` を `update($, modState, c.apply)` し、その場で `$.ui.status` / `$.ui.toast` | `register.tsx` |
| `$.mock.isWorking` | `e.props.isWorking`（AbovePrompt / BesidePrompt / StatusLine にだけある） | `register.tsx` |
| `sites.X` | `on('ui.render', { component: 'X' }, async ($, e, next) => { …中身… })` | `register.tsx` の `mock:sites` の間 |
| `sites.Pane` + `pane` | `{ component: 'Pane', requestId: '<id>' }` のフック、session.start で `$.ui.open`、`/<mod>` コマンド | `register.tsx` |
| `toasts: s => [...]` | `modToasts`。状態が変わったとき、前の状態になかった文言だけ `$.ui.toast` | `view.ts` |
| `status: s => '...'` | `modStatus`。状態が変わるたびに `$.ui.status` | `view.ts` |
| `theme` | `modTheme`。session.start で `$.theme.set`（style を受け付けないビルドでは style を外して再設定） | `view.ts`・`register.tsx` |
| `ModMock.mount` より前の補助コード | そのまま `view.ts` に置き、トップレベルの名前を export / import | `view.ts` |
| `ModCharts` / `ModComponents` | `port-kit.mjs` で `charts.ts` / `components.ts` を作り、同じ名前で export | `view.ts` |
| `ModMock.rasterCells` / `cellWidth` | キットから取り出して `mock-helpers.ts` | `view.ts` |
| `const { … } = $.ui.resolve(e)` | `… = $.ui.resolve(e) as any`（要素表がサーフェスで違い、TS が Svg などを認めないため。範囲はモックで検証済み） | `register.tsx` |
| `ModMock.clients` | 移さない（TODO）。`<Client module="./x.tsx">` の別ファイルを書く | — |
| `transcript` / `desktopPalette` | 移さない（モック専用） | — |

生成された名前（`modState` `MOD_INITIAL` `modChange` `modPane` `modStatus` `modTheme` `modToasts`）と同じ名前を補助コードで使っていると、スクリプトは止まる。モックの側で名前を変える。

## 本物の Mod の制約（validate が拒否するもの）

スクリプトはこれに合わせて書き換える。データの処理を手で書くときも守る。

- **フックは関数リテラル**: `on('ui.render', {…}, sites.Pane)` のように別の場所の関数を渡すと「the hook is not a function literal」。だからモックのフックの中身を `on(...)` の中に書き写す。
- **`$` を自分の関数に渡せない**: `helper($)`・`($, e, next) => sites.X($, e, next)` は「$ itself is passed as an argument」。`$.noun.method(…)` の形と、`claude-code` の `read($, …)` / `update($, …)` だけ使える。だから toast / status は `modChange` が文言を計算し、フックの中で `$.ui.*` を呼ぶ。
- **atom は同じファイルの const**: `read` / `update` に渡す atom は、そのファイルで `atom(...)` した const でなければならない（別ファイルから import した atom は「the state library's read takes a source the scan can read」）。だから `modState` は `register.tsx` にある。
- **自分の書き込みは自分の `state.set` のフックに届かない**: 「状態が変わったら toast」を `state.set` のフックで書いても、自分の `update` では動かない。
- **Shaped の値は `{ shape, value }` で保存される**: `atom(…, { shape: 'state-1' })` の値は、保存先では `{ shape: 'state-1', value: … }`。テストで `state.get` に値を渡すときもこの形にする。タグが違うと初期値として読まれる。
- **共有のサイトは `next(e)` を含める**: StatusLine は全 Mod で 1 つなので、`next(e)` を呼ばないとほかの Mod の表示を隠す（validate の advice）。ToolUse も元の行を残すため `await next(e)` を入れる。
- **フックの戻り値の型**: `h(…)` は `RenderNode | null | undefined` を返すので、`ui.render` のフックは `: Promise<any>` を付けて受ける（付けないと TS の警告）。

## サイトの props（本物）

モックの `e.props` は簡略化してある。本物の props（テストでもこの値で mount する）:

| サイト | props |
| --- | --- |
| Pane | `title` `isFocused` `bodyColumns` `placement`（dock / inline / widget / full） `scroll` `view` `isPromptCovered?` `anchoredEdges?` |
| AbovePrompt | `hasSurvey` `isCollapsed` `isWorking` `maxRows` `bodyColumns` `scroll` `view` |
| BesidePrompt | `maxColumns` `floatRows` `floatColumns` `isWorking` `view` |
| StatusLine | `text`（string か null） `isManaged` `isWorking` `maxRows` `columns`（ターミナルのみ） |
| ToolUse | `tool_use_id` `tool` `input` `isRunning` `isErrored` `isInterrupted` `isExpanded?` `output?`（モックの `summary` / `result` はない） |
| UserMessage | `text` `origin` `isExpanded` `task?` `from?` |
| AssistantMessage | `text` `isFirstOfReply` `isSummary?` |
| ContextMenu | `row?` `link?` `selection?` `code?`（アプリ版のみ） |
| Spinner | `word` `message` `suffix` `mode` |
| Placed | `id` `plugin`（ターミナルのみ） |

正確な形は型定義で `^      Pane: {` などを grep して確かめる。

## データの出どころ

モックの場面で切り替えていた値を、本物ではどのイベントで作るか。`e` の形は型定義で確かめる（例: `TurnCompleteFields` を grep）。

| 作りたい値 | イベント | 書き方 |
| --- | --- | --- |
| ターンの所要時間・トークン | `turn.complete`（`durationMs` `usage` `answer` `isAborted`） | `on('turn.complete', async ($, e, next) => { …; return next(e) })` |
| ツールの実行回数・失敗 | `tool.call` | `const ran = await next(e)` の後で `ran` を見る |
| 送られたプロンプト | `prompt.submit` | `next(e)` の前後で `e.text` を見る |
| セッションの開始・終了 | `session.start` / `session.end` | 初期化・後片付け |
| 圧縮 | `session.compact` | 圧縮のあとに状態を戻す |
| 時間で変わるもの | `$.clock.every(ms, fn)`（session.start で始める） | fn の中で update |
| セッションをまたいで残す | `$.store.get` / `$.store.set` | 起動時に読んで update |
| ボタン・入力 | モックの `onPress` / `onSubmit`（変換済み） | — |

状態を変える書き方（モックの `$.mock.set` と同じ働き）:

```tsx
const c = modChange(s => ({ count: s.count + 1 }))
await update($, modState, c.apply)
if (modStatus) $.ui.status(c.status())
for (const t of c.toasts()) $.ui.toast(t)
```

`modChange` には、描いたときに読んだ値ではなく、関数（`s => …`）で今の値から次の値を作って渡す（`update` は書き込みが競合したら関数を呼び直す）。

## テスト

`register.test.tsx`（生成、`--view` で作り直す）:

- 場面ごとに、`state.get` に場面の状態を `{ value: { shape, value }, version: 1 }` で渡す。
- `next(e)` の下に、エンジンの代わりとして `<Text>engine</Text>` を描くフックを置く。
- 全サイト × サーフェス（Pane は widget も）を mount し、`ui.drawn()` で描いたツリーを受け取る。サーフェスが描けないツリーなら `drawn()` が拒否する。
- フックが失敗して飛ばされると、ツリーに Mod が描いた部分（`part.plugin` が Mod の名前）が残らない。モックのフックを Node で動かして「`next(e)` をそのまま返す」組み合わせを `PASS_THROUGH` に書いてあり、それ以外で Mod の部分がなければ落とす。失敗メッセージの下に `… hook was skipped: <理由>` が出る。

データの処理のテストは別のファイル（例: `data.test.tsx`）に書く。エンジンの代わりのフックで `ui.status` / `ui.toast` を受けると、出た文言を確かめられる:

```tsx
import { expect, test } from 'claude-code/testing'

test('ボタンでステータスが変わる', async ($, on) => {
  const status: unknown[] = []
  on('state.get', () => ({ value: { value: { shape: 'state-1', value: { /* 場面の状態 */ } }, version: 1 } }))
  on('state.set', () => ({ value: { isSet: true, version: 2 } }))
  on('ui.status', (_, e) => { status.push(e); return { value: undefined } })
  on('ui.render', ($, e) => { const { Text } = $.ui.resolve(e); return <Text>engine</Text> })

  const ui = await $.ui.mount({ plugin: '<mod>', surface: 'desktop', component: 'AbovePrompt', props: { /* 上の表 */ } } as any)
  await ui.press({ key: '<Button の key>' })
  expect(JSON.stringify(status)).toContain('<出るはずの文言>')
})
```

イベントを起こすときは `$.session.start({ … })`・`$.tool.call({ tool: 'Bash', command: 'ls' })` など（plugin-authoring の `pane.test.tsx` が見本）。

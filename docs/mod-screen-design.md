# 画面定義を中心にした Mod の設計

状態: **設計案**（2026-12-11）。まだ実装していない。段階 0（一致テストと、型定義からの表の生成）だけ入っている。

## 1. 目的

モック作りと、モックから Mod を作る作業を、AI の手作業なしでできるだけ進められるようにする。使うほど精度が上がる構造にする。

| いまの手間 | 原因 | この設計での解決 |
| --- | --- | --- |
| モックから Mod への変換 | 表示のコードがモックの HTML の中にあり、文字列の置き換えで写している | モックと Mod が同じファイルを読む。変換をなくす |
| サーフェスごとの描き分け | 画面ごとに手書き（token-cost で 11 か所） | 意味の部品が「絵」と「文字」の描き方を持つ |
| 見た目の知見が次に残らない | モックの中のコメントにある | 部品・正規化・検査に置き場所を決める |

対象のサーフェスは **desktop / terminal / vscode / mobile の 4 つ**。

範囲外: データの集め方の共通化（段階 3。10 章に方針だけ書く）、複数の Mod にまたがる画面、Client と Shader（使える場所が限られるので `custom` でも扱わない。必要になったら足す）。

## 2. 全体の形

```text
State（types/index.d.ts）
  │  screen.ts の sites（純粋な関数）
  ▼
意味ツリー      tabs / trend / Box / Text / original / custom …     ← サーフェスを知らない
  │  lower(サーフェス, env)
  ▼
Mod ツリー      そのサーフェスにある要素だけ                         ← 中心の共通形式。mod-spec.js で検査
  ├─ emit ───▶ h(…) ──▶ エンジン ──▶ 実機
  └─ normalize ──▶ DOM ──▶ モックの画面
```

守ること:

1. **一方向**。人が直すのは State・画面定義・データの処理・部品だけ。生成物は直さない。逆変換は作らない。
2. **モックの DOM は、必ず Mod ツリーから作る**。意味の部品から直接 HTML を作る道は用意しない。Mod で描けないものは検査で止まる。
3. **サーフェスの分岐は `lower` の中だけ**。画面定義はサーフェスを受け取らない。
4. **1 対 1 を守るのは Mod ツリーから先**。意味ツリーから Mod ツリーへは、サーフェスごとに違う形に展開してよい。
5. **ツリーはデータ**。関数を入れない（`custom` を除く）。だから比べられ、保存でき、数えられる。

### 4 つのサーフェス

部品を 4 通り書くのは続かない。違いを 2 段に分け、**部品が書くのは「絵」と「文字」の 2 通り**にする。

| | desktop | vscode | mobile | terminal |
| --- | --- | --- | --- | --- |
| 描き方の系統（`family`） | 絵 | 絵 | 絵 | 文字 |
| Svg | ✓ | ✓ | ✓ | – |
| 横スクロール（`scrollsX`） | ✓ | –（行を切る） | ✓ | –（行を切る） |
| ホバー（`hasHover`） | ✓ | ✓ | – とみなす | ✓ |
| Input / Select（`hasField`） | ✓ | ✓ | – とみなす | ✓ |

- この表は `kit/mod/surfaces.ts` の 1 か所に置く。部品は `graphic` と `text` を必ず持ち、1 つだけ違うときに `mobile` や `vscode` を足して上書きする。
- mobile の Input / Select は、アプリが対応を宣言したときだけ描かれ、そうでなければ空の Box になる。**どちらになったかは Mod から分からない**ので、ないものとして扱う。選択は `choice` 部品が Button の並びに変える。文字の入力には代わりがないので、mobile で入力が要る画面は検査で ⚠ を出す。
- 画面定義はサーフェスではなく `env.columns`（幅）を見て並べ方を変える。mobile と、狭くした Pane が同じ作りで済む。
- 知らない名前のサーフェスには `text` を描く（型定義に、あとから増えるかもしれないと書いてある）。

**サイトが出る場所**（型定義の説明文「Raised on …」から）:

| サイト | desktop | vscode | mobile | terminal |
| --- | :-: | :-: | :-: | :-: |
| Pane / AbovePrompt / Placed | ✓ | ✓ | ✓ | ✓ |
| UserMessage / AssistantMessage / ToolUse / ToolResult / ToolGroup / CommandOutput / AgentRow / AskUserQuestion | ✓ | ✓ | ✓ | ✓ |
| Spinner | ✓ | ✓ | – | ✓ |
| PromptHint | ✓ | – | ✓ | ✓ |
| BesidePrompt / SessionMode / CommandRow | ✓ | – | – | ✓ |
| ContextMenu | ✓ | – | – | – |
| StatusLine / TurnDuration / Welcome など | – | – | – | ✓ |

- **主な情報は Pane と AbovePrompt に置く**。BesidePrompt・StatusLine・ContextMenu は、なくても困らない近道にする。ある Mod の情報が、出ないサーフェスを持つサイトだけにあるときは ⚠ を出す。
- テスト用の `$.ui.mount` は、本当は出ないサイトも描いてしまう（vscode の StatusLine なども通る）。そのため、この表は型定義から生成して、検査とモックで使う。

**同じセッションを複数のサーフェスで同時に見られる**（パソコンとスマホなど）。State は 1 つなので、片方でタブを切り替えると両方が変わる。これは受け入れる。クリップボードに写す操作だけは、押されたサーフェスに送る（`$.ui.copy` は、指定しないと最初につながったサーフェスに写す）。

## 3. ファイルの分担

```text
kit/
├── mod/                     # Mod に写して配るもの
│   ├── index.ts             #   要素・部品・lower・emit・change
│   ├── surfaces.ts          #   サーフェスの違いの表（2 章）
│   ├── parts/<name>.ts      #   意味の部品 1 つ 1 ファイル（見本の値も持つ）
│   ├── charts.ts            #   Svg と文字のグラフ（いまの mod-charts.js）
│   └── engine.ts            #   エンジンの正規化の規則（いまの scripts/lib/tree.mjs）
└── mock/                    # ブラウザだけで使うもの
    ├── viewer.ts            #   ツールバー・枠・検証パネル（いまの mod-mock.js の外側）
    ├── dom.ts               #   Mod ツリー → DOM（いまの RENDERERS）
    ├── mod-spec.js          #   型定義から生成（段階 0 で導入済み。4 サーフェスとサイトの表に広げる）
    └── mock.css

mods/<name>/
├── types/index.d.ts         # 手書き  State の型。ここに 1 回だけ書く
├── hooks/screen.ts          # 手書き  画面定義（場面・操作・表示）
├── hooks/data.ts            # 手書き  イベント → State。session.start もここ
├── hooks/data.test.tsx      # 手書き
├── hooks/register.tsx       # 固定    registerView と registerData を呼ぶだけ
├── hooks/view.tsx           # 生成    ui.render のフック
├── hooks/screen.test.tsx    # 写し    一致テスト（どの Mod も同じ中身）
└── hooks/kit/               # 写し    kit/mod/ のコピー
```

- **モックのファイルは持たない**。`http://localhost:4173/mocks/<name>/` を開くと、サーバーが `mods/<name>/hooks/screen.ts` を映すページを返す。URL は今と同じ。
- 画面だけを試したいときも、`new-mod` で検査に通る Mod を作り、`data.ts` を空のままにしておく。`marketplace.json` への登録は、データの処理ができてから行う（いまは作った時点で登録している）。
- `hooks/kit/` と `view.tsx` は `scripts/sync-mod.mjs <name>` が作る。`--check` で古いものを見つける。
- Mod どうしは import できず、`mods/<name>/` だけが配られるので、キットは Mod ごとに写す必要がある。

### 生成物と手書きをファイルで分ける

いまの `mock:sites` の印（1 つのファイルに生成と手書きが混ざる）はやめる。`hooks.json` に書けるモジュールは 1 つだけなので、`register.tsx` から 2 つの関数を呼ぶ。

```tsx
export const register: Register = (on, options) => {
  registerView(on, options)
  registerData(on, options)
}
```

| 決まりごと | 理由（`validate` で確かめた） |
| --- | --- |
| `session.start` は `data.ts` だけに書く | 条件のない同じイベントは 1 つの Mod で 1 回しか登録できない |
| `view.tsx` が持つのは `ui.render` と、Pane を開くコマンドの `command.run` だけ | 同上。条件（`component` / `command`）があるので `data.ts` とぶつからない |
| `state` の atom は `view.tsx` と `data.ts` の両方に同じ 1 行を書く | `read` / `update` に渡す atom は、同じファイルの const でなければならない。`sync-mod --check` で 2 行が同じか調べる |
| `screen.ts` は `../types` から State を読む（逆にしない） | `types/index.d.ts` は import を書けない |

## 4. 画面定義（`screen.ts`）

```ts
import type { State } from '../types'
import { Box, Button, Text, choice, custom, defineScreen, original, tabs, trend } from './kit/index'

export default defineScreen<State>()({
  name: 'usage-demo',
  pane: { id: 'usage-demo', title: '使用状況' },
  scenarios: {
    通常: { five: { pct: 58, history: [0, 15, 34, 58] }, tab: 'limits', plan: 100 },
    上限間近: { five: { pct: 92, history: [0, 40, 75, 92] }, tab: 'cost', plan: 100 },
    空: { five: null, tab: 'limits', plan: 100 },
  },
  initial: '空',
  actions: {
    openTab: (s, tab: State['tab']) => ({ set: { tab }, open: true }),
    setPlan: (s, value: string) => ({ set: { plan: Number(value) } }),
    copyPct: s => ({ copy: `${s.five?.pct ?? 0}%` }),
  },
  toasts: s => (s.five && s.five.pct >= 90 ? ['5時間枠が90%を超えました'] : []),
  sites: {
    AbovePrompt: s => s.five && Box({ gap: 1 }, Text({ dimColor: true }, '5h'), Text({ bold: true }, `${s.five.pct}%`), trend({ key: 't', label: '推移', values: s.five.history, max: 100 })),
    Pane: (s, { act }) => Box({ flexDirection: 'column', gap: 1 },
      tabs({ key: 'tab', value: s.tab, items: [{ id: 'limits', label: '上限', onPress: act.openTab('limits') }, { id: 'cost', label: '換算額', onPress: act.openTab('cost') }] }),
      s.tab === 'limits'
        ? custom({ key: 'c', why: '見本', graphic: () => Text({ size: 'title' }, '絵の版'), text: env => Text({}, '─'.repeat(Math.min(20, env.columns))) })
        : choice({ key: 'plan', label: '月額', value: String(s.plan), options: [{ value: '20' }, { value: '100' }], onSelect: act.setPlan })),
    ToolUse: (s, { site, act }) => site.tool === 'Bash' && Box({ flexDirection: 'column' }, original(), Text({ dimColor: true }, 'bash'), Button({ key: 'cp', onPress: act.copyPct() }, '写す')),
  },
})
```

### 項目

| 項目 | 内容 |
| --- | --- |
| `scenarios` | 場面ごとの State。モックの切り替えと一致テストの両方に使う。空の場面を必ず 1 つ入れる |
| `initial` | 初期値にする場面の名前 |
| `actions` | `(state, ...引数) => 結果`。**純粋な関数**（`update` は競合すると呼び直すので、副作用を書けない） |
| `toasts` / `status` / `theme` | いまのモックと同じ。State から決める |
| `sites.<サイト>` | `(state, { act, env, site }) => 意味ツリー`。`null` / `false` を返すと `next(e)`（場所を取らない） |

- `act`: `act.openTab('limits')` は「押したら openTab を 'limits' で呼ぶ」というデータを返す。値を受け取る操作（`onSelect` / `onInput` / `onSubmit`）には、呼ばずに `act.setPlan` をそのまま渡す。
- `env`: `columns`・`placement`・`isWorking`。**サーフェスは入れない**（並べ方は `columns` で変える）。
- `site`: そのサイトの本物の `e.props`（ToolUse の `tool` / `input` など）。
- `original()`: `next(e)` の中身。元の行を残して付け足すときに使う。

### 操作の結果

`$` は自分の関数に渡せないので、操作は「してほしいこと」を返し、`view.tsx` のフックが実行する。

| 返す項目 | 実行されること |
| --- | --- |
| `set` | State に浅くマージする |
| `open: true` | Pane を開く。置けないサーフェスでは、その理由をトーストで出す（`$.ui.open` の `isPlaced`） |
| `copy: 文字` | 押されたサーフェスのクリップボードに写す |
| `toast: 文字` | 1 回だけ知らせる（State から決まるものは `toasts` に書く） |

足りない項目は、使う画面が出てから増やす。増やす場所は `Effect` の型・`view.tsx` の雛形・モックの 3 か所で、`sync-mod` で全 Mod に届く。

### JSON / YAML にしない理由

条件・計算・文字の組み立てのために独自の式の言語が要り、作る側も直す側も負担が増える。TypeScript の関数なら、出てくるものはデータ（意味ツリー）のまま、書き方は普通の式でよい。前回の案にあった `value: s => …` のような項目ごとの関数もやめ、サイトごとに 1 つの関数にする。

### `.ts` にする理由

`validate` は `.js` の型を調べない。`.ts` にすると、State の項目名・操作の名前・引数の間違いが行番号つきで出る（試作で 3 種とも確かめた）。ブラウザには、サーバーが Node の `stripTypeScriptTypes` で型を消して渡す。import には拡張子を付けない（`.ts` を付けると `validate` が TS5097 を出す）。

## 5. 意味の部品

```ts
definePart<Props>('trend', {
  graphic: (p, env) => Mod の要素か、別の部品,   // desktop / vscode / mobile
  text: (p, env) => Mod の要素か、別の部品,      // terminal
  mobile: (p, env) => …,                         // 違うときだけ。desktop / vscode も書ける
})
```

- 部品は「何を伝えるか」で分け、形では分けない（`trend` = 推移。折れ線か点字かは部品が決める）。
- Svg・Raster・Image は、部品と `custom` の中だけで使う。画面定義で直接使えるのは、4 つすべてで描かれる Box・Text・Button・Link・Code・Markdown だけ。Input と Select は部品（`choice` など）を通す。
- 部品の中では `env.surface` と `env.caps`（2 章の表）を読める。細かい違い（横スクロールの有無など）は、上書きを書かずに `caps` で分ける。
- `custom` も `graphic` と `text` を必ず書く。片方を忘れると型のエラーになる。
- `samples`（見本の値。ふつう・空・最大・長い文字）を必ず持つ。部品カタログ・見本の保存・幅の検査に使う。

### 最初に作る部品

token-cost の 11 か所の描き分けと、繰り返し出てくる補助関数から選んだ。これ以外は `custom` で始める。

| 部品 | 伝えること | 絵 / 文字 | token-cost での出番 |
| --- | --- | --- | --- |
| `band` | 帯の 1 行。項目の組・区切り・右端の操作 | Box。円と文字の高さ合わせを含む / Box | 帯 |
| `tabs` | 切り替え | Button の並び（共通） | Pane |
| `choice` | 1 つ選ぶ | Select（共通）。mobile は Button の並び | 月額の選択 |
| `heading` `note` `status` | 見出し・補足・判定（記号と色と言葉） | Text（共通） | 見出し 11、補足 12 |
| `meter` | 上限に対する量。しきい値で色 | 円・輪・ゲージ / 記号か棒 | 5 時間枠・7 日枠・コンテキスト |
| `bars` | 項目ごとの比較 | Svg の横棒 / `text.bar` の行 | ペース・ヒット率・ターン |
| `columns` | 日や時間ごとの量 | Svg の縦棒 / `text.columns` | 7 日枠の日別 |
| `breakdown` | 全体の内訳 | Svg の積み上げ / 行ごとの棒 | キャッシュ・コンテキスト |
| `trend` | 推移 | sparkline / `text.spark` | エージェント |

ペースのグラフ（実績・予測・均等ペースを重ねる図）は token-cost だけのものなので `custom` に置く。

### `custom` から部品へ

`custom` は `why`（部品で足りない理由）を必須にする。`scripts/parts-report.mjs` が全 Mod の `custom` を一覧にし、ツリーの形（文字と数値を除いた要素の並び）が同じものをまとめる。**2 つ以上の画面で同じ形が出たら部品にする**。先回りしては作らない。

## 6. モック

モックは次の順に描く。1〜3 は Mod と同じコードを使う。

1. 場面の State で `sites.<サイト>` を呼ぶ
2. `lower` で Mod ツリーにする
3. `mod-spec.js` で検査する（✗ / ⚠ を出す）
4. `normalize` で、エンジンと同じ書き換えをかける
5. DOM にする

画面は 4 つのサーフェスを切り替えて見る（はじめは desktop と terminal を並べ、vscode と mobile は選ぶと出る）。mobile はスマホの幅の枠で出し、そのサイトが出ないサーフェスには「ここには出ない」と書く。vscode と mobile の枠と色は、実機と見比べるまでは目安である、とモックに出しておく。

4 はいまのモックにない。入れると、`bold` の太さ（モックは 700、型定義では semibold）や `Progress` の形が実機に近づく。規則は一致テストと同じ `engine.ts` を使うので、エンジンが変われば一致テストが落ち、直すとモックにも効く。

操作は `actions` をそのまま動かす。`open` や `copy` は、画面の中に「開いた」「写した」と出す。

## 7. テストと検査

| 何を | どこで | 見つかるもの |
| --- | --- | --- |
| 型 | `claude plugin validate` | State・操作・引数の間違い |
| 一致テスト | `screen.test.tsx`（Mod の中） | 全場面 × サイト × サーフェスで、描いたツリーが違う・エンジンが拒否した |
| 操作のテスト | 同上 | ツリーにある操作を全部動かし、State が `actions` の結果と違う |
| 部品の見本 | `kit/mod/parts/*.golden.json` | 部品を直したときの、意図しない変化 |
| 幅 | 同上（40 / 80 / 120 列） | ターミナルと vscode で列をはみ出す行（全角は 2 セル）。40 列はスマホと狭い Pane の代わり |
| 画面の決まり | `kit/mock/lint` | 情報が出ないサーフェスがある・mobile で入力が要る・ホバーでしか見えない情報がある・空の場面がない・トーストの文に毎秒変わる数字がある・画面定義で Svg を使っている など |
| 同期 | `sync-mod --check` | 古いキットの写し・古い `view.tsx`・2 つの atom の食い違い |

- 一致テストが Mod の中で完結するので、いまの `check-mock-tree.mjs`（一時フォルダに写して比べる）と、生成している `register.test.tsx`（token-cost で 1451 行）は要らなくなる。
- 一致テストの期待値も Mod と同じ `lower` で作るため、**部品そのものの間違いは見つからない**。それは部品の見本と目視で見る。
- **サーフェスにない要素は、エンジンが黙って空の Box に変える**（2.1.345。フックは飛ばされず、エラーも出ない）。ツリーを比べないと気づけないので、一致テストは 4 つすべてで動かす。
- エンジンの書き換えはサーフェスごとに違う。`engine.ts` に足す規則: vscode は `Progress` を desktop と同じ形に展開し、`overflowX: 'scroll'` の Box は行を切る形（`flexWrap: 'nowrap'`・`minWidth: 0`、中の Text に `wrap: 'truncate-end'`）に変える。mobile は `Progress` をそのまま残す。`bold` を semibold と読むのは terminal 以外の 3 つ。
- 実機の見た目は、どのテストでも分からない。自動の検査とは別に、実機で確かめる手順を残す。

## 8. 精度を上げる流れ

見つけた問題の種類ごとに、直す場所を 1 つに決めておく。

| 見つけた問題 | 直す場所 | 効く範囲 |
| --- | --- | --- |
| 実機で部品の見た目がおかしい | 部品 + 見本の値 | その部品を使う全 Mod |
| モックと実機でツリーが違う | `engine.ts` の規則 | 全モックと一致テスト |
| モックの DOM だけが実機と違う | `dom.ts` | 全モック |
| 描けないものを書いた | `mod-spec.js`（型にある）か検査（説明文だけにある） | 全画面 |
| 設計の失敗（数字だけの色分けなど） | 画面の決まり（lint） | 全画面 |
| 部品で足りない | `custom` → 2 回出たら部品 | 次の Mod から |

## 9. 移行（段階 1・2）

古い仕組みは、token-cost の移行が終わるまで残す。

**サーフェスの順番**: CLAUDE.md の方針どおり desktop を先に固め、次に terminal を直す。vscode と mobile は `graphic` がそのまま出るので、段階 1 から一致テストに入れる。見た目の調整は terminal のあとに行い、部品の上書きとして足す。

**段階 1: 同じファイルを読む**（見た目は変えない）

0. 段階 0 の仕組みを 4 サーフェスに広げる。`gen-kit-spec.mjs` で vscode / mobile の要素とサイトの表も作り、`tree.mjs` に 7 章の規則を足す。いまの token-cost を 4 サーフェスで描かせて、移行前のツリーとして保存する。

1. `kit/mod`・`kit/mock` を作り、いまのキットを分けて移す。部品はまだ `tabs` と `custom` だけ。
2. `sync-mod.mjs` と、`serve-mocks.mjs` の `/mocks/<name>/` 表示を作る。
3. token-cost を `screen.ts` に移す。描き分けている所は、いまのコードをそのまま `custom` に入れる。
4. 見本 5 本を移し、`mock-to-mod.mjs`・`port-kit.mjs`・`check-mock-tree.mjs`・`mocks/` を消す。スキル 2 つを 1 つにまとめる。

終わりの条件: 移行の前後で、token-cost のツリーが 4 サーフェスとも同じ（desktop / terminal はいまの 35 通り。vscode / mobile は手順 0 で保存したもの）。`data.test.tsx` が通る。モックの ✗ と ⚠ が 0。

**段階 2: 部品に置き換える**

5 章の順に部品を作り、1 つずつ token-cost の `custom` と置き換える。

終わりの条件: token-cost の `custom` がペースのグラフだけになる。画面定義の行数が、いまのモックの表示コード（約 400 行）の半分以下になる。

2 本目の Mod を、部品だけで作れるか試す。ここで部品の分け方を見直し、段階 3 に進むかを決める。

## 10. 段階 3 以降の方針

データの集め方も「純粋な関数 + 生成したフック」にする。

- データ源は `{ events, initial, reduce(前の値, イベント, 今の時刻) }` の形にする。フックは関数リテラルでなければならず `$` も渡せないので、`reduce` を呼ぶフックは `view.tsx` と同じように生成する。
- State は「データ源の値から計算するもの」と「操作で変わるもの（選んだタブなど）」に分ける。
- token-cost で使っているのは `session.measure`・`turn.complete`・`prompt.submit`・毎秒の時計・エージェントの一覧・`$.store` の 6 つ。最初のカタログはこの中から作る。

細部は、2 本目の Mod で必要なデータが分かってから決める。

## 11. 採用しない案

| 案 | 理由 |
| --- | --- |
| いまの `mock-to-mod` を育てる | 文字列の置き換えなので書き方の自由度が増えるほど壊れる。共有すれば変換自体が要らない |
| JSON / YAML の中間言語 | 4 章のとおり、式の言語が要る |
| 画面定義を `mocks/` に置き、Mod に写す | 写し忘れが起きる。いまの `--view` と同じ問題が残る |
| モックと Mod の双方向変換 | 両側を直せるようにするための規則と検査が要る。一方向で足りる |
| `view.tsx` を生成せず、サイトをループで登録する | 動くが、`validate` の一覧で対象のサイトが `component=?` になり、何を描く Mod か分からなくなる |
| 最適な部品を自動で選ぶ | 部品が十数個なら、名前で選ぶほうが速く、結果も読める |

## 12. 確かめたこと・まだのこと

試作の Mod を一時フォルダで作り、Claude Code 2.1.340 と 2.1.345 の `claude plugin validate` と `claude plugin test` で確かめた（4 サーフェスは 2.1.345）。4 章の例はその試作で動いたもの。型定義は手元にある 2.1.336 のもの。

| 前提 | 結果 |
| --- | --- |
| `register.tsx` から別ファイルの `registerView(on, options)` を呼ぶ | 通る。2 つのファイルの atom は同じ値を読み書きする |
| `hooks.json` に 2 つのモジュールを書く | 不可 |
| 同じ `screen.ts` をエンジン・Node・ブラウザ（Chrome）で読む | 3 か所とも動く（Node は import の解決を足す） |
| ツリーの中の操作をデータで持つ | 動く。3 場面 × 3 サイト × 4 サーフェスの 36 通りと、ボタンの操作 38 回が一致 |
| 部品を「絵」と「文字」の 2 通りで書き、mobile だけ上書きする | 動く。`trend` は 3 つで Svg・terminal で文字、`choice` は mobile だけ Button の並びになる |
| コピー先に、押されたサーフェスを渡す | 動く。4 つとも自分の名前で `ui.copy` に届く |
| サーフェスにない要素を使う | エラーにならず空の Box になる。一致テストで見つかる |
| `onSelect` に操作をそのまま渡す（`act.setPlan`） | 動く。選んだ値が State に入る |
| 一致テストを Mod の中に置く | 動く。操作の引数・子の欠け・描けない要素の 3 種の間違いを入れて、すべて検出した |

まだ確かめていないこと（段階 1 の中で確かめる）:

- **vscode と mobile の実機の見た目**: 確かめたのはエンジンが渡すツリーまで。色・余白・スマホでの Pane の出方は見ていない。mobile が実際に Input / Select を描くか、`bodyColumns` がいくつになるかも分からない。
- **絵の幅**: `bodyColumns`（セル数）と Svg の幅（CSS ピクセル）の換算。いまは 320px に固定している。スマホの幅では余りが少ない。実機で測って `env` に入れるか決める。
- **`stripTypeScriptTypes` は試験的な機能**: Node の更新で変わるかもしれない。使うのはモックの表示だけで、Mod の動作には関係しない。enum など消せない書き方は使わない。
- **文字の入力の操作**: `ui.press` と `ui.select` は試作で動いた。`ui.input`（`onInput` / `onSubmit`）は型定義にあるだけで、動かしていない。
- **モックの共有**: ファイルが複数になるので、Artifact で見せるには 1 つの HTML にまとめるスクリプトが要る。必要になったら作る。

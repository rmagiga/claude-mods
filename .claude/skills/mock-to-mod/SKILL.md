---
name: mock-to-mod
description: mod-mock スキルで作ったモック（mocks/<name>/index.html）から、本物の Claude Mod（mods/<name>/）を作る。「モックから Mod を作って」「モックを実装に移して」「このモックを Mod にして」「mocks/xxx を本物にして」と言われたとき、またはモックの見た目が固まって実装に進むときに使う。モックのフックを ui.render のフックに書き写し、状態を atom に、toast / status を本物の呼び出しに置き換え、全場面を描くテストを作り、validate と test を通すところまで行う。モックを直したあとの表示の反映（--view）にも使う。
---

# モックから Mod を作る

`mod-mock` スキルのモック（`mocks/<name>/index.html`）を、本物の Mod（`mods/<name>/`）にする。

変換は `scripts/mock-to-mod.mjs` が機械的に行う。モックのフックは本物と同じ `($, e, next)` と `h(Box, …)` で書かれているので、**中身はそのまま書き写し、モックにしかないもの（`$.mock.*`・場面・`ModMock`）だけを置き換える**。このスキルの仕事は、スクリプトを走らせる前後の判断（データをどこから取るか、TODO の直し方、確認）。

## 手順

### 1. モックが仕上がっているか確かめる

- `mocks/<name>/index.html` があること。なければ先に `mod-mock` スキルでモックを作る。
- モックをブラウザで開き（`preview_start` で name: `"mocks"` → `http://localhost:4173/mocks/<name>/`）、検証パネルの **✗ と ⚠ が 0** であることを確かめる。残っていたら、モックを直してから進む（Mod 側で直すと、モックと Mod がずれる）。
- 場面（`scenarios`）に「空」の場面があると、それが状態の初期値になる。なければ `--initial <場面名>` で選ぶ（起動直後にどう見えるべきかで決める。ふつうは空・データなしの場面）。

### 2. 状態をどこから作るか決める

モックの状態は場面で切り替えていたが、本物では **イベントから作る**。モックの最初の場面の項目ごとに、どのイベントで値が変わるかを決める（[reference.md](reference.md) の「データの出どころ」）。

- 例: `used`（コンテキストの使用率）→ `turn.complete` の `usage`、`count`（失敗した回数）→ `tool.call` の結果。
- 要件から決まらないものは、推測で作らずにユーザーに聞く（`AskUserQuestion`、候補のイベントを選択肢にする）。
- 決めたことは、手順 5 で `register.tsx` の「TODO(データ)」に書く。

### 3. 変換する

```powershell
node scripts/mock-to-mod.mjs <mock-name> [--name <mod-name>] [--initial <場面名>]
```

- `mods/<mod-name>/` に plugin.json・hooks.json・`register.tsx`・`view.ts`・`state.ts`・`register.test.tsx`・`types/index.d.ts`・README を作り、`.claude-plugin/marketplace.json` に登録する。グラフ（`ModCharts`）や部品（`ModComponents`）を使っていれば `port-kit.mjs` で `charts.ts` / `components.ts` も作る。
- 既に Mod があると止まる。全部作り直すなら `--force`（手で書いたデータの処理も消える）。
- 何が何になるかは [reference.md](reference.md) の「対応表」。

最後に **「手で直すこと」** が一覧で出る（README の TODO にも書かれる）。

### 4. TODO を直す

TODO は 2 種類ある。**モックの書き方が原因のものはモックを直して `--view` で反映する**。Mod 側だけ直すと、次の `--view` で消える。

| TODO | 直す場所 |
| --- | --- |
| StatusLine が `next(e)` を呼んでいない | モック（ツリーに `await next(e)` を入れる） |
| `$.mock.set({ … s.x … })` で描いたときの値から次の値を作っている | モック（`$.mock.set(s => ({ … }))` の形にする。変換後は `modChange(s => …)`） |
| ToolUse で `e.props.summary` / `result` を使っている | モック（本物の props は reference.md の「サイトの props」） |
| 補助コードで `$` / `$.mock` を使っている | モック（値を引数で渡す。本物では `$` を自分の関数に渡せない） |
| 補助コードの名前が生成する名前とぶつかる | モック（名前を変える） |
| `ModMock.clients`（Client の模擬） | Mod（`<Client module="./x.tsx">` の別ファイルを書く） |
| theme が状態の関数 | Mod（状態で変えるなら update の後で `$.theme.set`） |
| `desktopPalette` | 移さない（モック専用） |

モックを直したら:

```powershell
node scripts/mock-to-mod.mjs <mock-name> --name <mod-name> --view
```

`--view` は `view.ts`・`register.test.tsx` と、`register.tsx` の `mock:sites` の印の間だけを作り直す。印の外（データの処理）は残る。`register.tsx` の表示を手で直したくなったら、印の 2 行を消してから直す（以後 `--view` はフックを作り直さない）。

### 5. データの処理を書く

`register.tsx` の「TODO(データ)」に、手順 2 で決めたイベントのフックを書く。状態を変えるときは、モックの `$.mock.set` と同じく toast / status も出す:

```tsx
on('turn.complete', async ($, e, next) => {
  const c = modChange(s => ({ used: /* e から計算 */ }))
  await update($, modState, c.apply)
  if (modStatus) $.ui.status(c.status())
  for (const t of c.toasts()) $.ui.toast(t)

  return next(e)
})
```

- `$` は `$.noun.method(…)` と `read($, …)` / `update($, …)` 以外の形で使えない（自分の関数に渡すと validate が拒否する）。だから toast / status はフックの中で出す。
- イベントの `e` の形は型定義（plugin-authoring スキルが示す `claude-code.d.ts`）で `'turn.complete'` などを grep して確かめる。推測で書かない。
- データの処理には、`register.test.tsx` とは別に `*.test.tsx` を書く（イベントを起こして状態と表示を確かめる。書き方は reference.md の「テスト」）。

### 6. 検証する

```powershell
claude plugin validate mods/<mod-name>
```

```powershell
claude plugin test mods/<mod-name>
```

```powershell
./scripts/validate-all.ps1
```

- `validate-all.ps1` は一致テスト（`node scripts/check-mock-tree.mjs <mod-name>` だけでも動く）も行う。全場面 × サーフェス × サイトで、モックと Mod の描画ツリーを比べる。違いが出たらモックを直して `--view` で反映する。`register.tsx` の `mock:sites` の印を消して表示を手で直した Mod は、ここで違いが出続ける。
- validate の ✘（error）は 0 にする。`error TS…` の行は警告で、モックの型のない JS から来る（暗黙の any など）。動作には関係しないが、データの処理を書いた部分の警告は直す。
- `LICENSE` / icon の指摘は plugin directory に出すときのもので、このリポジトリでは無視してよい。
- `register.test.tsx` は描けることだけを見る（文字や色がモックと違っても通る。それは一致テストが見る）。全場面 × サーフェス × サイトで、ツリーがサーフェスに拒否されず、モックで描いていた組み合わせで本当に描いている（フックが飛ばされていない）ことを確かめる。落ちたら、メッセージの `… hook was skipped: <理由>` を読んでモックを直す。

### 7. 実機で確かめる

テストは表示の形しか見ない。CLAUDE.md の方針どおり、アプリ版を先に、ターミナル版を後に見る。

- ターミナル版: `claude --plugin-dir D:\work\claude-mods\mods\<mod-name>` で起動する。
- モックで「実機で確認が必要」としたもの（アニメーションの速さ、テーマの実際の色、Client の動き）を見る。
- 違いがあれば、まずモックを直せるか考える（モックで描ける範囲の違いなら、モック → `--view`）。

### 8. 仕上げ

- README の TODO を消し込み、「サーフェス別の対応」が実際と合っているか確かめる。
- 状態の形（`types/index.d.ts` の `State`）を変えたら、`register.tsx` の atom の `shape: 'state-1'` を上げる（前の版が保存した値を初期値として読ませるため）。`--view` はこのタグを読んでテストに使う。

## 生成されるファイルの分担

| ファイル | 中身 | `--view` で |
| --- | --- | --- |
| `hooks/register.tsx` | atom（`modState`）、session.start（テーマ・Pane を開く・`/<mod>` コマンド）、データの処理、`mock:sites` の印の間に ui.render のフック | 印の間だけ作り直す |
| `hooks/view.ts` | モックの補助コード、`modToasts` / `modStatus` / `modTheme` / `modPane`、`modChange` | 作り直す（手で直さない） |
| `hooks/state.ts` | `MOD_INITIAL`（初期値） | 残す |
| `hooks/register.test.tsx` | 全場面の描画テスト | 作り直す |
| `types/index.d.ts` | `State`（全場面から推論）と `PluginState` の宣言 | 残す |
| `hooks/charts.ts` など | キットの部品（`port-kit.mjs`） | 使っていれば作り直す |

## 注意

- 変換できるのは `mod-mock` のキットで書いたモックだけ（`ModMock.mount({ … })` を含む `<script>` が 1 つあること）。
- 本物の Mod の制約は [reference.md](reference.md) の「本物の Mod の制約」。スクリプトはこれに合わせて書き換えるが、データの処理を手で書くときも同じ制約に従う。
- 生成した Mod をこのセッションで動かしたいときも、`~/.claude/dev-mods` などには書かない。Mod はこのリポジトリの `mods/` に置く（CLAUDE.md）。

# 人気・おすすめ Mod のデザイン調査と分析

2026-12-09 時点の調査。表示をリッチにする際に参考になるデザインを集めて分析したもの。API の詳細は [rich-display.md](rich-display.md) を参照。

> **調査の前提と注意**
> - コミュニティのカタログ（claude-mods.com、claudemods.chat、GitHub のまとめリスト）と各リポジトリの README から集めた。Anthropic 公式のマーケットプレイスはない。
> - スター数はスナップショットの日付によって違う（例: prismantis は 554 と 118）。また、**複数の Mod を入れたリポジトリ全体のスター数**が表示されていることもある（firstmate-calm の 9.4k は Firstmate リポジトリの数）。順位は目安として扱う。
> - ほとんどは README から読んだもので、ソースコードまで確認したのは lain-theme、claude-mod、claude-code-themes、firstmate-calm の一部だけ。「描画サイト」欄は推定を含む。

---

## 1. 人気ランキングの概要

### claude-mods.com「The 10 best Claude Mods」（スター数順、2026-10-23 更新）

| # | Mod | ★ | 内容 | 表示の種類 |
| - | --- | -: | --- | --- |
| 1 | terminal-browser | 5.3k | トランスクリプトの横に Chromium ブラウザ | Pane |
| 2 | TextFold | 1.7k | 返信を 5 段階の要約で切り替え | 会話行の描き換え |
| 3 | Habblaud | 1.7k | エージェントごとにピクセルアートのキャラクターが働くオフィス | Web アプリ + 1 行通知 |
| 4 | shared-session | 1.4k | リンクでセッションを共有 | （表示はほぼなし） |
| 5 | Context Attachment Manager | 847 | 過去の画像のうち送るものを選ぶ | 添付の表示 |
| 6 | storybloq | 792 | `.story/` のチケットボード | Pane |
| 7 | Agent Time Machine | 770 | タイムライン | Pane |
| 8 | RemCTL | 705 | 今日の Apple リマインダー | AbovePrompt |
| 9 | prismantis | 554 | 15〜18 テーマで返信を再描画（表・コード・図・チャート） | 会話行 + テーマ |
| 10 | context-bar | 541 | コンテキストの内訳を積み上げバーで表示 | AbovePrompt |

その他の注目株: firstmate-calm（今週の急上昇 1 位）、filetree（538）、Flightdeck（395）、claude-skins（367）、ribbon（262）、Anthropic 公式の blast-radius / replay-theater / token-weather（各 1.6k）。

### カテゴリの傾向

- claude-mods.com（293 件）: Dashboards 74 / Interface 58 / While you wait 49 / Context & memory 39 / Automation 31 / Games 24 / Security 17
- **表示まわりで人気なのは「ダッシュボード（Pane）」「帯（AbovePrompt）」「会話のスキン」「ピクセルのキャラクター」の 4 系統**。

---

## 2. 個別 Mod の分析

### 2.1 会話スキン系（既存 UI の描き換え）

#### claude-skins（★367）— 一番参考になる
- **描画サイト**: ToolUse / ToolResult、Spinner、AbovePrompt、UserMessage、Pane、表・チャート・コードブロック
- **見た目**:
  - ツール行に種類ごとのアイコン、所要時間、縦のレール上のノード。`▸` で入出力を展開する。
  - desktop: `+N −M` と行番号付きの差分カード、シェルカード、ゼブラ縞の表カード、コンテキストと利用上限のリング、70% で Compact ボタンを出す。
  - terminal: セルのグリッドで描く表、17 種類の Mermaid 図をセルで描画、`> [!NOTE]` をボックス表示、ブロック文字のメーター、シマー（光が流れる）付きのスピナー文字。
- **サーフェス対応**: README にサーフェスごとの対応表がある唯一の Mod。desktop は Svg アイコン、terminal は Unicode、`/skin icons ascii` でさらに ASCII にも落とせる。
- **真似したい点**: `/skin calm`（動きなし・ツール 1 行）、描画要素を全部並べる `/skin gallery`、全カードに Copy ボタン、「既知の制限」の表、16 スキンすべてにライト／ダークがある、`terminal` スキンは ANSI 16 色を使うので端末のパレットに追従する。

#### prismantis（★554）
- **描画サイト**: AssistantMessage、CommandOutput、ToolUse、TurnDuration（フッター）、UserMessage
- **見た目**: Mermaid を枠付きの図・チャートに変換、表のスタイル 4 種（box / rules / grid / minimal）、Prism によるコードハイライト、プロンプトの吹き出し 6 種（bubble / framed / wide / bar / chevron / off）、`Ran npm test` 形式のツール行、差分カード、コピー用ボタン（⧉ ▣）。
- **サーフェス対応**: desktop / VS Code / mobile で同じ API を使う。`desktopColors: match` で desktop の Code タブもテーマ色に塗る。
- **真似したい点**: スタイルを名前付きのプリセットで選べるようにする。`toolOutput: quiet / rows` のように情報量の段階を用意しつつ、差分とエラーは常に見せる。

#### glass（★19）
- **見た目**: ターンの見出し `◆ You · 1:11 PM ────` と `◉ Claude`。ツール呼び出し 1 回につき 1 個のドットを並べる行（失敗は `✗`、実行中は中抜き）が最後に `5 actions · 2 edits · 1 failed` にまとまる。`├─ ✓ Bash …` のツリー表示、ファイル名を上の枠線に埋め込んだ角丸の差分カード、枠なしで揃えた表、質問している段落の横に `▎` のガター、「Bottom line」カード。
- **真似したい点**: 1 行のターン要約、`▎` で注意を引く、カードの色をユーザーの背景から 1 段だけずらす（`glass.ground`）、Unicode をコードポイント表で一元管理する（記号が化ける対策）。

#### claude-code-themes（danishmughal、★3）— タイポグラフィの手本
- AssistantMessage だけを描き換えて Monokai Pro の 6 パレットを当てる。
- 見出しの太さ、`1.` → `a.` → `i.` のリスト記号、返信の先頭の `⏺` など、**エンジン標準の見た目に合わせて**いるので浮かない。
- 再現できないもの（表・引用・未知の言語）はエンジンや `Markdown` 要素に任せる。

#### streetclips/claude-mod（★0）
- UserMessage / AssistantMessage を `backgroundColor` + `paddingX={2} paddingY={1}` の箱で包み、ターンの下にトークン数・時間・差分のフッターを付ける。ターミナル版の「箱で包む」スタイルの最小例。
- 自分が描かないメッセージ（タスク通知、エージェント間メッセージ）は `next(e)` で素通りさせる。

### 2.2 ダッシュボード系（Pane）

#### Flightdeck（★395）
- **構成**: StatusLine + プロンプト上のインライン要約 + ドックした Pane。パネルは main / architect / gate / agents / loops / receipt / log。
- **見た目**: 権限チェック 1 回につき色付きのセルを 1 つ（緑 = 許可、青 = 分類器かユーザー、琥珀 = 保留、赤 = 拒否、dim = サブエージェント）。エージェントは 3 枚までカードを横に並べ、それを超えると共通の時間軸のスイムレーンに切り替える。⟲ で圧縮のタイミングを示すコンテキストゲージ。
- **サーフェス対応**: 110 列以上でドックして 2 カラム、メイン画面では 8 行の要約、desktop では SVG の時間軸を追加、VS Code / mobile は静的。動きは処理中だけで、`motion: off` で止められる。
- **真似したい点**: 推定値に「(inferred)」「(estimated)」と書く、空のパネルは場所を取らない、判定結果をセルのグリッドで見せる。

#### cctop（★18）
- btop 風のダッシュボード。6 つのセル（context / limits / cache / spend / work / tools）を 80 列以上なら 3 個ずつ 2 行に並べる。角丸の枠、状態ランプ ○ ◐ ●、90% で赤くなる予算バー。
- チャートは kitty / Ghostty / iTerm2 なら Image、それ以外はセルで描いたチャートにする。
- **真似したい点**: 各チャートに「判定」と「次の 1 アクション」を添える、セル内に数字のホットキーを表示、NOW / NEXT / LATER の 1 枠だけの提案スロット、提案ボタンは空のプロンプトに入力するだけで送信はしない。

#### glowup（★44）
- 5 タブのドック Pane + 帯 + ステータス。帯にはアクション、サブエージェント、計画の進捗、ハート 5 個（1 個 = コンテキスト残量 20%）。点字でセッション中のコンテキストをチャート化、`┊` で自動圧縮の位置を示す積み上げバー。
- ピクセルのペット（Clawd）: 編集中はタイプ、読み込み中は歩く、サブエージェント 3 体以上でジャグリング、テストが落ちると汗、待機中は `?`。
- パック（classic / crt / cozy / arcade）でパレット・行スタイル・枠・スピナーをまとめて切り替える。テーマは `extends` で継承できる JSON。
- アクセシビリティ: すべての状態にグリフと単語の両方がある、点滅は秒間 2.5 回まで、reduced-motion ではペットを隠す。

#### filetree（★538）/ storybloq（★792）/ terminal-browser（★5.3k）
- サイドバーのファイルツリーで、Claude が読んだ・編集した・コミットしたファイルを光らせる（filetree）。チケットボード（storybloq）。Pane にブラウザを埋め込む（terminal-browser）。**「横に常駐して、Claude の動きと連動して光る」**が人気の型。

### 2.3 帯系（AbovePrompt）

#### context-bar（★541 ※リポジトリ全体）
- ヘッダーに使用トークン / ウィンドウサイズと自動圧縮の位置。圧縮までの 70% で黄、90% で赤になるパーセンテージのバッジ。
- 1 本の積み上げバーをカテゴリ別に色分け（system prompt / tools / MCP / memory / skills / messages）。伸びていく messages だけアクセントのオレンジ、空き領域は細い線、自動圧縮のバッファは網掛け、凡例にトークン数と割合。
- terminal と desktop の両方で動く。アニメーションはなし。
- **真似したい点**: しきい値で色が変わるバッジ、「増えるもの」だけにアクセント色を使う。

#### ribbon（★262）/ RemCTL（★705）/ Agent Standup band（★476）
- 利用残量・リセット時刻・キャッシュの状態、今日のリマインダー、他のセッションの待ち状態などを **1 行に凝縮**。帯は Mod ごとに 1 行なので、情報を絞り込むことが前提になっている。

### 2.4 キャラクター・アニメーション系

#### firstmate-calm（今週の急上昇 1 位）
- ToolUse / ToolResult / ToolGroup を高さ 0 の Box にして隠し、Spinner を **2 行の帆船の Raster** にして `$.ui.blit` で独自に再描画する（テーマの色を使う）。監視イベントは ⛵ ⚓ 付きの dim な 1 行通知。
- **真似したい点**: 「描画だけを変えて、保存されるトランスクリプトは変えない」calm モード、Raster + blit でフル再描画なしにアニメーションする、設定を保存する。

#### Habblaud（★1.7k）
- ピクセルのオフィス本体は `localhost:4747` の Web アプリで、Mod 側はほかのセッションが入力待ちのときに 1 行を出すだけ。
- 状態ごとの絵: 作業中はタイプ、待機中は手を挙げてアラートが点滅、長いシェルコマンドでは砂時計とタイマー、終了時に紙吹雪か雨雲、アイドル時はキッチンへ歩いていく。
- **真似したい点**: ひと目で分かる「状態 → 絵」の対応表。

#### その他
verbs（スピナーの 188 個の動詞それぞれにループするピクセル絵）、clawd-actor（スピナーの -ing の単語をキャラクターが演じる）、claude-familiar / pokemon（帯の右端にピクセルの相棒）、cc-arcade（待ち時間にプロンプト上で遊べる Snake / Tetris / 2048）。

### 2.5 テーマ系（`$.theme.set`、アプリ版のみ）

#### lain-theme（★1）
- `makeColors({ only: 'dark', roles, dark })` で、`#060010` から始まるとても暗い紫の surface と、ラベンダー色の文字 `#c4b5fd`、アクセント `#c77dff` を使う。`style` で全部を `mono` にし、吹き出しは `borderWidth: 1`、`radius: 2`、見出しは `letterSpacing: 1`。帯に「◈ WIRED」を表示。
- `STYLED` → 失敗したら `BASE` の 2 段フォールバックで、`isDrawn: false` なら理由をステータスに出す。

#### claude-desktop-themes（khmarochos、★0）
- paper / midnight / forest / field / lilac / terminal の 6 テーマ（terminal 以外はライト／ダーク両対応）。lilac は光の粒が漂う背景、terminal は走査線とちらつきのある CRT 背景と、5 回点滅して跳ねる緑のブロックカーソルのスピナー。reduced-motion で動きを止める。`/theme-custom off` で元に戻せ、選択はセッションをまたいで保存される。

---

## 3. 横断分析: 人気 Mod に共通するデザインの原則

### 3.1 情報設計
1. **1 か所に 1 つの役割**: 帯は 1 行の要約、Pane は詳細、StatusLine は数値。Flightdeck や glowup は同じ state を 3 か所に密度を変えて描き分けている。
2. **しきい値で色を変える**: 70% で黄、90% で赤（context-bar、cctop）。普段は落ち着いた色で、注意が必要なときだけ色が出る。
3. **アクセント色は「変化するもの」だけ**: context-bar の messages、glass の失敗の `✗`。
4. **推定値は正直にラベルを付ける**: 「(estimated)」「MEASURED / SYNTHETIC」（Flightdeck、ruvnet のガイド）。
5. **空のものは場所を取らない**: 空のパネル、空のウィジェットの区切りは消す（Flightdeck、ccstatusline）。
6. **次のアクションを添える**: Compact ボタン（claude-skins）、NOW / NEXT / LATER（cctop）。ただし勝手に送信はしない。

### 3.2 視覚言語
- **グリフの語彙はほぼ共通**: `◉ ○ ● ◐`（状態）、`✓ ✗`（結果）、`▸`（展開）、`▎`（ガター）、`├─ └─`（ツリー）、`⟲`（圧縮）、`┊`（しきい値）、ブロック `▁▂▃▅▇█` と点字 `⣀⣤⣶⣿`（チャート）。
- **角丸の枠**（`borderStyle="round"`）+ 上の枠線にタイトルを埋め込むカード。
- **エンジン標準に合わせる**: 見出しの太さやリスト記号を合わせると、Mod が浮かない（claude-code-themes）。
- **テーマキーや ANSI 16 色を使う**: ユーザーの端末やテーマに追従させる（claude-skins の `terminal` スキン）。

### 3.3 動き
- **動きは処理中だけ**、終わったら止める（Flightdeck）。
- **calm / motion: off のスイッチを必ず用意する**（claude-skins、firstmate-calm、Flightdeck）。reduced-motion を守る（glowup、khmarochos）。
- 点滅は秒間 2.5〜3 回まで（glowup、テーマの仕様でも 3 回を超えると止められる）。
- terminal のアニメーションは **Raster + `$.ui.blit`**（firstmate-calm）。

### 3.4 堅牢さ
- **自分が描かないものは `next(e)` で素通り**（claude-mod、claude-code-themes）。
- **段階的なフォールバック**: STYLED → BASE（lain-theme）、Svg → Unicode → ASCII（claude-skins）、Image → セルのチャート（cctop）。
- `.catch(($, e, next) => next(e))` で、フックが失敗したら標準描画に戻す。

### 3.5 アプリ版とターミナル版
- 人気 Mod の大半は**ターミナル版が先**で、アプリ版を別物としてきちんと作り込んでいるのは claude-skins と prismantis くらい。**アプリ版を先に作るこのリポジトリの方針は差別化になる。**
- claude-skins の「サーフェスごとの対応表」は、このリポジトリの各 Mod の README にもそのまま取り入れたい形式。

---

## 4. このリポジトリで取り入れたいこと（提案）

| 優先 | 取り入れること | 参考 |
| --- | --- | --- |
| 高 | Mod ごとの README に「サーフェス別の対応表」（desktop / terminal / vscode / mobile） | claude-skins |
| 高 | 共通のパレット・グリフ定義を `mods/` 共通の場所にまとめる（テーマキー優先、Unicode はコードポイント表で管理） | glass、claude-mod |
| 高 | `calm` / `motion: off` の設定を全 Mod の約束にする | claude-skins、firstmate-calm |
| 中 | Pane は `dock` / `inline` / `widget` の 3 段階の密度で描く | Flightdeck、ウィジェット |
| 中 | しきい値の色（例: 70% で warning、90% で error）を共通のルールにする | context-bar、cctop |
| 中 | `$.theme.set` は STYLED → BASE の 2 段フォールバックをテンプレート化する | lain-theme |
| 低 | 描画要素を全部並べるギャラリー用コマンド（見た目の確認用） | claude-skins `/skin gallery` |

---

## 出典

- カタログ: [claude-mods.com](https://claude-mods.com/)、[claudemods.chat](https://claudemods.chat/)、[Plagemes/claude-mods](https://github.com/Plagemes/claude-mods)、[testy-cool-awesome-claude-code-mods（fork）](https://github.com/varun369/testy-cool-awesome-claude-code-mods)
- 個別 Mod: [prismantis](https://github.com/NahumLitvin/prismantis)、[claude-skins](https://github.com/hellosverre/claude-skins)、[claude-flightdeck](https://github.com/scasella/claude-flightdeck)、[glowup](https://github.com/NovusEdge/glowup)、[glass](https://github.com/rashedInt32/glass)、[cctop](https://github.com/tomstagl/cctop)、[firstmate-calm](https://claude-mods.com/firstmate-calm/)、[context-bar](https://claude-mods.com/context-bar/)、[habblaud](https://claude-mods.com/habblaud/)、[lain-theme](https://github.com/RaccoonFacts/lain-theme)、[streetclips/claude-mod](https://github.com/streetclips/claude-mod)、[claude-code-themes](https://github.com/danishmughal/claude-code-themes)、[claude-desktop-themes](https://github.com/khmarochos/claude-desktop-themes)
- ガイド: [Claude Code Mods: a field guide（ruvnet）](https://gist.github.com/ruvnet/a485e930b148185197fc53fd38b429ea)
- 比較用（statusLine コマンド）: [sirmalloc/ccstatusline](https://github.com/sirmalloc/ccstatusline)（★13.8k）

# token-cost

サブスクリプションの使用上限・ペース・キャッシュを、プロンプト上の帯と右ペインの詳細で表示する

モック: [mocks/token-cost/index.html](../../mocks/token-cost/index.html)（`scripts/mock-to-mod.mjs` で生成）

## サーフェス別の対応

| 描画サイト | アプリ版 | ターミナル版 |
| --- | :-: | :-: |
| AbovePrompt | ✓ | ✓ |
| Pane | ✓ | ✓ |

Pane は `/token-cost` で開き直せる。

## 状態

`$.state` の `token-cost.state`（表示が読む値）と `token-cost.track`（計算のための記録）。型は [types/index.d.ts](types/index.d.ts)。場面: 通常 / ペースが速い / 上限間近 / 7日枠のペースが速い / キャッシュ切れ間近 / キャッシュ切れ / データなし（初期値は「データなし」）。

## データの出どころ

計算は [hooks/data.ts](hooks/data.ts)（純粋な関数）、イベントのフックは [hooks/register.tsx](hooks/register.tsx)。

| 表示 | どこから |
| --- | --- |
| 5時間枠・7日枠・リセット時刻 | `session.measure` / `$.session.usage()` の `rateLimits` |
| ペース（%/時）・推移のグラフ | 5時間枠の使用率のサンプル（直近 1 時間の伸び。1 時間に満たなければ枠の始めからの平均） |
| ターンごとの消費（+X%） | `prompt.submit` のときの使用率と、その後の測定の差 |
| キャッシュの残り・切れた原因・再読込トークン | `promptCache`（`expiresAt`・`lastMissCauses`・`recacheTokens`）。残り秒数は `$.clock.every(1000)` |
| キャッシュの読み書きの合計・ヒット率・ターンの行 | `turn.complete` の `usage`（メインの会話だけ） |
| コンテキスト・内訳・コンパクトの位置 | `context`（内訳は `breakdown: "summary"` の `categories`）、`session.compact` の前後のトークン数 |
| サブエージェント | `$.agent.list()`（5 秒ごと） |
| 7日枠のペース（%/日）・上限に届く日時 | 枠の始まりからの平均（始まって 6 時間までは予測しない）。推移のグラフは `weekDaily` の日ごとの記録 |
| 7日枠の日ごとの消費 | 日ごとの最後の使用率を `$.store` の `weekDaily` に保存し、その差 |
| 換算額（今日・7日・今月） | 累計コストの差を `$.store` の `costDays` に日ごとに足す。プランの月額は `plan` |

7日枠の日ごとの消費と換算額の今日以外は、このMod を入れてから記録した分だけ。

## 実機で確かめること

- [ ] アプリ版: 帯の 1 行・「詳しく ›」で右ペインが開くか・6 タブ・キャッシュの秒読み
- [ ] ターミナル版: `claude --plugin-dir ./mods/token-cost` で帯と Pane（inline）の幅
- [ ] 5時間枠・7日枠の値が `/usage` と合うか、トーストが 1 回ずつだけ出るか

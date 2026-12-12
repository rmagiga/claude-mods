// mocks/token-cost/index.html から scripts/mock-to-mod.mjs で生成し、名前の付いた型に分けた。
// State の形を変えたら register.tsx の modState の shape を上げる。
export type Five = { pct: number; start: string; resetAt: string; resetsIn: number; rate: number; turnDelta: number; history: number[] }
export type Week = {
  pct: number; resetAt: string; resetsInText: string; daysLeft: number; daily: number[]; days: string[]
  /** ペース（%/日）。枠の始まりからの平均。 */
  rate: number
  /** このペースだとリセット前に上限に届く日時（12/11(木) 18時 / 木18時）。届かなければ null。 */
  hitAt: string | null
  hitAtShort: string | null
  /** 枠の始まりから 1 日ごとの使用率と、最後に今の値。 */
  history: number[]
  /** 枠の日の境目の曜日（8 個）。 */
  axis: string[]
}
export type CacheMiss = { at: string; cause: string; tokens: number }
export type Cache = { warm: boolean; leftSec: number; ttl: string; hit: number; recache: number; read: number; write: number; uncached: number; miss: string[]; misses: CacheMiss[] }
export type Part = { label: string; value: number }
export type Context = { tokens: number | null; window: number; compactAt: number; compactions: { at: string; before: number; after: number }[]; parts: Part[] }
export type Turn = { at: string; text: string; delta: number; input: number; output: number; cacheRead: number; hit: number }
export type Agent = { name: string; desc: string; tokens: number; window: number; samples: number[]; running: boolean }
export type Cost = { session: number; today: number; week: number; month: number }

/** 表示が読む状態（モックの $.mock.state と同じ形）。 */
export type State = { now: string; tab: string; plan: number; five: Five | null; week: Week | null; cache: Cache | null; context: Context; turns: Turn[]; agents: Agent[]; cost: Cost }

/** 計算のための記録（表示は読まない）。 */
export type Track = {
  /** 5時間枠の使用率のサンプル（今の枠のぶんだけ）。ペースと推移の計算に使う。 */
  samples: { t: number; pct: number }[]
  /** 5時間枠・キャッシュの期限（$.clock.now() のミリ秒）。毎秒の残り時間の計算に使う。 */
  resetMs: number | null
  expiresAt: number | null
  /** 送信したときの 5時間枠の使用率と、そのプロンプト。ターンごとの消費を出すのに使う。 */
  turnBase: number | null
  prompt: string
  /** 前に見たキャッシュミスの原因（JSON）。変わったら記録に足す。 */
  lastMiss: string
  /** 前に見たセッションの累計コスト。差分を日別の合計に足す。 */
  lastUsd: number | null
  /** ターンの usage の合計（キャッシュから読んだ・書いた・キャッシュなし）と直近のヒット率。 */
  sums: { read: number; write: number; uncached: number; hit: number }
}

declare module 'claude-code' {
  interface PluginState {
    'token-cost': { state: Shaped<State>; track: Shaped<Track> }
  }
}

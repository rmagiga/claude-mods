// mocks/token-cost/index.html から scripts/mock-to-mod.mjs で生成し、本物の初期値に直した。
import type { State, Track } from '../types'

/** コンテキストの内訳の並び（view の alt が 5 番目をメッセージとして読むので、順番を変えない）。 */
export const PART_LABELS = ['システム', 'ツール', 'MCP', 'メモリ', 'メッセージ'] as const

/** 状態の初期値（モックの場面「データなし」）。atom は register.tsx にある（validate が同じファイルの const を求めるため）。 */
export const MOD_INITIAL: State = {
  now: '',
  tab: 'limits',
  plan: 100,
  five: null,
  week: null,
  cache: null,
  context: { tokens: null, window: 200000, compactAt: 167000, compactions: [], parts: PART_LABELS.map(label => ({ label, value: 0 })) },
  turns: [],
  agents: [],
  cost: { session: 0, today: 0, week: 0, month: 0 },
}

export const TRACK_INITIAL: Track = { samples: [], resetMs: null, expiresAt: null, turnBase: null, prompt: '', lastMiss: '', lastUsd: null, sums: { read: 0, write: 0, uncached: 0, hit: 0 } }

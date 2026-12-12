// 本物のイベントの値から、表示の状態（State）を作る純粋な関数。$ は使わない（register.tsx のフックから呼ぶ）。
import type { AgentInfo, SessionContextBreakdown, SessionUsage, TurnUsage } from 'claude-code'
import type { Agent, Cache, Context, Cost, Five, State, Track, Turn, Week } from '../types'
import { PART_LABELS } from './state'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const WINDOW = 5 * HOUR
const WEEKDAY = ['日', '月', '火', '水', '木', '金', '土']

const pad2 = (n: number) => String(n).padStart(2, '0')
const round1 = (n: number) => Math.round(n * 10) / 10

/** 13:12 のような時刻。 */
export const hhmm = (ms: number) => {
  const d = new Date(ms)
  return `${d.getHours()}:${pad2(d.getMinutes())}`
}

/** 2026-12-10 のような日付（日別の記録のキー）。 */
export const dateKey = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** 日付ごとの値（$.store に保存する形）。 */
export type Daily = Record<string, number>

/** 測定（$.session.usage() / session.measure）をまとめて反映した結果。 */
export type Applied = { patch: Partial<State>; track: Track; weekDaily: Daily; costDays: Daily }

/**
 * 測定の値を状態に反映する。
 * - 5時間枠: 使用率のサンプルを貯め、ペース（直近 1 時間の伸び）と 30 分ごとの推移を作る
 * - 7日枠: 日ごとの最後の使用率を保存し、その差を日ごとの消費にする
 * - キャッシュ: 期限から残り秒数、原因が変わったら「切れた記録」に足す
 * - コスト: 前の累計との差を今日の合計に足す
 */
export function applyUsage(
  s: State,
  track: Track,
  u: Pick<SessionUsage, 'context' | 'rateLimits' | 'cost' | 'promptCache'>,
  now: number,
  weekDaily: Daily,
  costDays: Daily,
  breakdown?: SessionContextBreakdown,
): Applied {
  const patch: Partial<State> = { now: hhmm(now) }
  let t: Track = { ...track }

  const fiveLimit = u.rateLimits.find(r => r.kind === 'five_hour')
  if (fiveLimit && fiveLimit.resetsAt) {
    const r = fiveFrom(fiveLimit.percentUsed, Date.parse(fiveLimit.resetsAt), t.samples, now, s.five)
    patch.five = r.five
    t = { ...t, samples: r.samples, resetMs: r.resetMs }
    // 送信してからの増えた分が「このターンの消費」
    if (t.turnBase !== null) {
      const delta = Math.max(0, round1(r.five.pct - t.turnBase))
      patch.five = { ...r.five, turnDelta: delta }
      const lastTurn = s.turns[s.turns.length - 1]
      if (lastTurn) patch.turns = [...s.turns.slice(0, -1), { ...lastTurn, delta }]
    }
  }

  let nextWeekDaily = weekDaily
  const weekLimit = u.rateLimits.find(r => r.kind === 'seven_day')
  if (weekLimit && weekLimit.resetsAt) {
    nextWeekDaily = { ...weekDaily, [dateKey(now)]: weekLimit.percentUsed }
    patch.week = weekFrom(weekLimit.percentUsed, Date.parse(weekLimit.resetsAt), now, nextWeekDaily)
    nextWeekDaily = keepLast(nextWeekDaily, 14)
  }

  if (u.promptCache) {
    const r = cacheFrom(u.promptCache, s.cache, t, now)
    patch.cache = r.cache
    t = { ...t, expiresAt: u.promptCache.expiresAt ?? null, lastMiss: r.lastMiss }
  }

  patch.context = contextFrom(u.context, s.context, breakdown)

  let nextCostDays = costDays
  if (u.cost) {
    const usd = u.cost.usd
    const added = t.lastUsd === null ? 0 : Math.max(0, usd - t.lastUsd)
    if (added > 0) nextCostDays = keepLast({ ...costDays, [dateKey(now)]: (costDays[dateKey(now)] ?? 0) + added }, 62)
    t = { ...t, lastUsd: usd }
    patch.cost = costFrom(usd, nextCostDays, now)
  }

  return { patch, track: t, weekDaily: nextWeekDaily, costDays: nextCostDays }
}

function fiveFrom(pct: number, resetMs: number, samples: Track['samples'], now: number, prev: Five | null) {
  const startMs = resetMs - WINDOW
  const kept = samples.filter(x => x.t >= startMs)
  const last = kept[kept.length - 1]
  if (!last || last.pct !== pct || now - last.t >= MIN) kept.push({ t: now, pct })
  const trimmed = kept.slice(-400)

  // ペース: 直近 1 時間の伸び。データが 1 時間に満たなければ、枠の始めからの平均
  const elapsedH = Math.max(0, (now - startMs) / HOUR)
  const hourAgo = [...trimmed].reverse().find(x => x.t <= now - HOUR)
  const rate = hourAgo
    ? (pct - hourAgo.pct) / ((now - hourAgo.t) / HOUR)
    : elapsedH >= 1 / 6 ? pct / elapsedH : 0

  // 推移: 枠の始めから 30 分ごとの値と、今の値（グラフは最後の点を「今」に置く）
  const history: number[] = []
  for (let k = 0; startMs + k * 30 * MIN < now; k++) {
    const at = startMs + k * 30 * MIN
    const seen = [...trimmed].reverse().find(x => x.t <= at)
    history.push(k === 0 ? 0 : seen ? seen.pct : history[history.length - 1] ?? 0)
  }
  history.push(pct)

  const five: Five = {
    pct: Math.round(pct),
    start: hhmm(startMs),
    resetAt: hhmm(resetMs),
    resetsIn: Math.max(0, Math.round((resetMs - now) / MIN)),
    rate: Math.max(0, Math.round(rate)),
    turnDelta: prev?.turnDelta ?? 0,
    history: history.map(v => Math.round(v)),
  }
  return { five, samples: trimmed, resetMs }
}

function weekFrom(pct: number, resetMs: number, now: number, daily: Daily): Week {
  const left = Math.max(0, resetMs - now)
  const d = Math.floor(left / DAY), h = Math.floor((left % DAY) / HOUR), m = Math.floor((left % HOUR) / MIN)
  const reset = new Date(resetMs)
  const values: number[] = [], days: string[] = []
  for (let i = 6; i >= 0; i--) {
    const at = now - i * DAY
    const key = dateKey(at)
    days.push(WEEKDAY[new Date(at).getDay()] ?? '')
    const value = daily[key]
    if (value === undefined) { values.push(0); continue }
    // 前に記録のある日の値との差。枠がリセットされて下がったら、その日の値がそのまま消費
    const before = Object.keys(daily).filter(k => k < key).sort().pop()
    const prev = (before ? daily[before] : undefined) ?? 0
    values.push(Math.round(value >= prev ? value - prev : value))
  }
  // ペース（%/日）: 枠の始まりからの平均。始まって 6 時間までは値が暴れるので 0（予測しない）
  const startMs = resetMs - 7 * DAY
  const elapsedDays = Math.max(0, (now - startMs) / DAY)
  const rate = elapsedDays >= 0.25 ? pct / elapsedDays : 0
  const etaMs = rate > 0 ? ((100 - pct) / rate) * DAY : Infinity
  const hit = pct < 100 && etaMs < left ? new Date(now + etaMs) : null

  // 推移: 枠の日の境目ごとの使用率。日別の記録はその日の最後の値なので、境目の前の日の記録を使う。
  // 前の枠の記録が混ざらないよう、今の値を超えず、前の境目の値を下回らないようにする
  const history: number[] = []
  for (let k = 0; startMs + k * DAY < now; k++) {
    if (k === 0) { history.push(0); continue }
    const before = Object.keys(daily).filter(key => key >= dateKey(startMs) && key < dateKey(startMs + k * DAY)).sort().pop()
    const prev = history[history.length - 1] ?? 0
    const value = before !== undefined ? (daily[before] ?? prev) : prev
    history.push(Math.round(Math.max(prev, Math.min(value, pct))))
  }
  history.push(Math.round(pct))

  return {
    pct: Math.round(pct),
    resetAt: `${reset.getMonth() + 1}/${reset.getDate()}(${WEEKDAY[reset.getDay()]}) ${reset.getHours()}:${pad2(reset.getMinutes())}`,
    resetsInText: d > 0 ? `${d}日${h}時間` : `${h}時間${m}分`,
    daysLeft: Math.max(left / DAY, 1 / 24),
    daily: values,
    days,
    rate: Math.round(rate),
    hitAt: hit ? `${hit.getMonth() + 1}/${hit.getDate()}(${WEEKDAY[hit.getDay()]}) ${hit.getHours()}時` : null,
    hitAtShort: hit ? `${WEEKDAY[hit.getDay()]}${hit.getHours()}時` : null,
    history,
    axis: Array.from({ length: 8 }, (_, k) => WEEKDAY[new Date(startMs + k * DAY).getDay()] ?? ''),
  }
}

function cacheFrom(pc: NonNullable<SessionUsage['promptCache']>, prev: Cache | null, track: Track, now: number) {
  const { lastMiss, sums } = track
  const leftSec = pc.isWarm && pc.expiresAt !== undefined ? Math.max(0, Math.round((pc.expiresAt - now) / 1000)) : 0
  const miss = [...(pc.lastMissCauses ?? [])]
  const missKey = JSON.stringify(miss)
  const recache = pc.recacheTokens ?? prev?.recache ?? 0
  let misses = prev?.misses ?? []
  const first = miss[0]
  if (first && missKey !== lastMiss) misses = [{ at: hhmm(now), cause: first, tokens: recache }, ...misses].slice(0, 10)
  const cache: Cache = {
    warm: pc.isWarm && leftSec > 0,
    leftSec,
    ttl: pc.ttl,
    hit: sums.hit,
    recache,
    read: sums.read,
    write: sums.write,
    uncached: sums.uncached,
    miss,
    misses,
  }
  return { cache, lastMiss: missKey }
}

/** コンテキスト。内訳は breakdown を受け取ったときだけ作り直す（並びは PART_LABELS）。 */
function contextFrom(c: SessionUsage['context'], prev: Context, breakdown?: SessionContextBreakdown): Context {
  const next: Context = { ...prev, tokens: c.tokens ?? null, window: c.window }
  // 内訳（本物のしきい値）が届くまでは、上限から見積もる。上限が変わったら（モデルの切り替えなど）見積もり直す。
  // 初期値の 167000 は 200k 用なので、1M のモデルでそのまま使うと「要約まで」が大きくずれる
  if (c.window !== prev.window) next.compactAt = Math.round(c.window * 0.835)
  if (!breakdown) return next
  const sum = (ids: string[]) => breakdown.categories.filter(x => !x.isDeferred && x.id && ids.includes(x.id)).reduce((a, x) => a + x.tokens, 0)
  const values = [
    sum(['system_prompt']),
    sum(['system_tools']),
    sum(['mcp_tools', 'mcp_instructions']),
    sum(['memory_files', 'skills', 'custom_agents']),
    sum(['messages']),
  ]
  return {
    ...next,
    compactAt: breakdown.autoCompactThreshold ?? Math.round(breakdown.rawMaxTokens * 0.835),
    parts: PART_LABELS.map((label, i) => ({ label, value: values[i] ?? 0 })),
  }
}

function costFrom(usd: number, days: Daily, now: number): Cost {
  const today = dateKey(now)
  const month = today.slice(0, 7)
  const weekKeys = new Set(Array.from({ length: 7 }, (_, i) => dateKey(now - i * DAY)))
  const keys = Object.keys(days)
  return {
    session: usd,
    today: days[today] ?? 0,
    week: keys.filter(k => weekKeys.has(k)).reduce((a, k) => a + (days[k] ?? 0), 0),
    month: keys.filter(k => k.startsWith(month)).reduce((a, k) => a + (days[k] ?? 0), 0),
  }
}

const keepLast = (d: Daily, n: number): Daily => Object.fromEntries(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)).slice(-n))

/** ターンが終わったとき: ターンの行を足し、キャッシュの読み書きを合計する。5時間枠の消費は次の測定で入る。 */
export function applyTurn(s: State, track: Track, usage: TurnUsage, now: number): { patch: Partial<State>; track: Track } {
  const prompt = track.prompt
  const total = usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens
  const hit = total ? usage.cache_read_input_tokens / total : 0
  const turn: Turn = {
    at: hhmm(now),
    text: prompt || '（プロンプトなし）',
    delta: 0,
    input: usage.input_tokens + usage.cache_creation_input_tokens,
    output: usage.output_tokens,
    cacheRead: usage.cache_read_input_tokens,
    hit,
  }
  const sums = {
    hit,
    read: track.sums.read + usage.cache_read_input_tokens,
    write: track.sums.write + usage.cache_creation_input_tokens,
    uncached: track.sums.uncached + usage.input_tokens,
  }
  const patch: Partial<State> = { turns: [...s.turns, turn].slice(-20) }
  if (s.cache) patch.cache = { ...s.cache, ...sums }
  return { patch, track: { ...track, sums } }
}

/** 毎秒: キャッシュの残り秒数と、5時間枠のリセットまでの分を進める。変わらなければ null。 */
export function applyTick(s: State, track: Track, now: number): Partial<State> | null {
  const patch: Partial<State> = {}
  if (s.cache && s.cache.warm && track.expiresAt !== null) {
    const leftSec = Math.max(0, Math.round((track.expiresAt - now) / 1000))
    if (leftSec !== s.cache.leftSec) patch.cache = { ...s.cache, leftSec, warm: leftSec > 0 }
  }
  if (s.five && track.resetMs !== null) {
    const resetsIn = Math.max(0, Math.round((track.resetMs - now) / MIN))
    if (resetsIn !== s.five.resetsIn) patch.five = { ...s.five, resetsIn }
  }
  const time = hhmm(now)
  if (time !== s.now) patch.now = time
  return Object.keys(patch).length ? patch : null
}

/** サブエージェントの一覧（$.agent.list()）を表示の形にする。 */
export function agentsFrom(list: AgentInfo[]): Agent[] {
  return list.map(a => ({
    name: a.name ?? a.type,
    desc: a.description,
    tokens: a.tokenCount,
    window: a.contextWindowSize ?? 200000,
    samples: a.tokenSamples.length ? a.tokenSamples : [a.tokenCount],
    running: a.taskStatus === 'running',
  }))
}

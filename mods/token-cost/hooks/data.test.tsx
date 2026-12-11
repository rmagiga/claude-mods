// データの処理（data.ts の純粋な関数と、register.tsx のイベントのフック）のテスト。
// 表示の形は register.test.tsx（生成）が全場面で確かめている。
import { expect, test } from 'claude-code/testing'
import { agentsFrom, applyTick, applyTurn, applyUsage, dateKey, hhmm } from './data'
import { MOD_INITIAL, TRACK_INITIAL } from './state'

const MIN = 60_000
const HOUR = 60 * MIN
// 2026-12-10 13:12（ローカル時刻）。5時間枠は 10:00〜15:00
const NOW = new Date(2026, 11, 10, 13, 12).getTime()
const RESET = new Date(2026, 11, 10, 15, 0).getTime()
const WEEK_RESET = new Date(2026, 11, 13, 9, 0).getTime()

const usage = (pct: number, extra: Record<string, unknown> = {}) => ({
  context: { tokens: 82400, window: 200000, percent: 41 },
  rateLimits: [
    { kind: 'five_hour' as const, percentUsed: pct, resetsAt: new Date(RESET).toISOString() },
    { kind: 'seven_day' as const, percentUsed: 48, resetsAt: new Date(WEEK_RESET).toISOString() },
  ],
  cost: { usd: 4.82 },
  promptCache: { isWarm: true, expiresAt: NOW + 212_000, ttl: '5m' as const },
  ...extra,
})

const turnUsage = { input_tokens: 1000, output_tokens: 2000, cache_read_input_tokens: 86000, cache_creation_input_tokens: 13000, model: 'claude-opus-5-5' } as any

test('測定から 5時間枠・7日枠・キャッシュ・コンテキストを作る', () => {
  const r = applyUsage(MOD_INITIAL, TRACK_INITIAL, usage(58), NOW, {}, {})
  expect(r.patch.now).toBe('13:12')
  expect(r.patch.five?.pct).toBe(58)
  expect(r.patch.five?.start).toBe('10:00')
  expect(r.patch.five?.resetAt).toBe('15:00')
  expect(r.patch.five?.resetsIn).toBe(108)
  // 1 時間前のサンプルがないので、枠の始めからの平均（58% / 3.2 時間）
  expect(r.patch.five?.rate).toBe(18)
  // 10:00 から 30 分ごとに 7 点 + 今
  expect(r.patch.five?.history.length).toBe(8)
  expect(r.patch.five?.history[7]).toBe(58)
  expect(r.patch.week?.pct).toBe(48)
  expect(r.patch.week?.resetAt).toBe('12/13(日) 9:00')
  expect(r.patch.week?.resetsInText).toBe('2日19時間')
  expect(r.patch.week?.days[6]).toBe('木')
  expect(r.patch.cache?.warm).toBe(true)
  expect(r.patch.cache?.leftSec).toBe(212)
  expect(r.patch.context?.tokens).toBe(82400)
  expect(r.weekDaily[dateKey(NOW)]).toBe(48)
})

test('要約の位置: 内訳が届くまでは上限から見積もり、届いたら本物のしきい値にする', () => {
  const big = { ...usage(58), context: { tokens: 300000, window: 1000000, percent: 30 } }
  const r = applyUsage(MOD_INITIAL, TRACK_INITIAL, big, NOW, {}, {})
  expect(r.patch.context?.compactAt).toBe(835000)
  const s = { ...MOD_INITIAL, context: r.patch.context! }
  // 同じ上限のままなら、届いた本物のしきい値を上書きしない
  const withReal = { ...s, context: { ...s.context, compactAt: 900000 } }
  expect(applyUsage(withReal, TRACK_INITIAL, big, NOW, {}, {}).patch.context?.compactAt).toBe(900000)
})

test('ペースは直近 1 時間の伸びで出す', () => {
  const track = { ...TRACK_INITIAL, samples: [{ t: NOW - 70 * MIN, pct: 40 }, { t: NOW - 30 * MIN, pct: 50 }] }
  const r = applyUsage(MOD_INITIAL, track, usage(58), NOW, {}, {})
  // 70 分で 18% → 約 15%/時
  expect(r.patch.five?.rate).toBe(15)
  // 枠の外（10:00 より前）のサンプルは捨てる
  const old = { ...TRACK_INITIAL, samples: [{ t: NOW - 4 * HOUR, pct: 90 }] }
  expect(applyUsage(MOD_INITIAL, old, usage(58), NOW, {}, {}).track.samples.every(x => x.t >= RESET - 5 * HOUR)).toBe(true)
})

test('送信時からの伸びをターンの消費にする', () => {
  const s = { ...MOD_INITIAL, turns: [{ at: '13:10', text: '直して', delta: 0, input: 1, output: 1, cacheRead: 1, hit: 0.5 }] }
  const r = applyUsage(s, { ...TRACK_INITIAL, turnBase: 55.6 }, usage(58), NOW, {}, {})
  expect(r.patch.five?.turnDelta).toBe(2.4)
  expect(r.patch.turns?.[0]?.delta).toBe(2.4)
})

test('7日枠の日ごとの消費は、前に記録した日との差', () => {
  const yesterday = dateKey(NOW - 24 * HOUR)
  const r = applyUsage(MOD_INITIAL, TRACK_INITIAL, usage(58), NOW, { [yesterday]: 38 }, {})
  expect(r.patch.week?.daily[5]).toBe(38)
  expect(r.patch.week?.daily[6]).toBe(10)
})

test('7日枠のペース: 枠の始まりからの平均で、リセット前に上限に届くならその日時を出す', () => {
  // 枠は 12/6(日) 9:00〜12/13(日) 9:00。今は 4.175 日目
  const week = (pct: number) => usage(58, { rateLimits: [
    { kind: 'five_hour', percentUsed: 58, resetsAt: new Date(RESET).toISOString() },
    { kind: 'seven_day', percentUsed: pct, resetsAt: new Date(WEEK_RESET).toISOString() },
  ] })
  const slow = applyUsage(MOD_INITIAL, TRACK_INITIAL, week(48), NOW, {}, {}).patch.week
  expect(slow?.rate).toBe(11)
  expect(slow?.hitAt).toBe(null)
  expect(slow?.axis).toEqual(['日', '月', '火', '水', '木', '金', '土', '日'])
  // 78% / 4.175 日 ≈ 18.7%/日 → 残り 22% は約 28 時間後（12/11 17:28）
  const daily = { '2026-12-06': 5, '2026-12-07': 20, '2026-12-09': 50 }
  const fast = applyUsage(MOD_INITIAL, TRACK_INITIAL, week(78), NOW, daily, {}).patch.week
  expect(fast?.rate).toBe(19)
  expect(fast?.hitAt).toBe('12/11(金) 17時')
  expect(fast?.hitAtShort).toBe('金17時')
  // 日の境目（9:00）ごとに、前の日の最後の記録。記録のない日は前の値のまま。最後が今
  expect(fast?.history).toEqual([0, 5, 20, 20, 50, 78])
})

test('キャッシュミスの原因が変わったら記録に足す（同じなら足さない）', () => {
  const u = usage(58, { promptCache: { isWarm: true, expiresAt: NOW + 300_000, ttl: '5m', lastMissCauses: ['tools_changed'], recacheTokens: 61000 } })
  const first = applyUsage(MOD_INITIAL, TRACK_INITIAL, u, NOW, {}, {})
  expect(first.patch.cache?.misses).toEqual([{ at: '13:12', cause: 'tools_changed', tokens: 61000 }])
  const s = { ...MOD_INITIAL, ...first.patch }
  const again = applyUsage(s, first.track, u, NOW + MIN, {}, {})
  expect(again.patch.cache?.misses.length).toBe(1)
})

test('コストは前の累計との差を今日に足す', () => {
  const first = applyUsage(MOD_INITIAL, { ...TRACK_INITIAL, lastUsd: 4 }, usage(58), NOW, {}, { [dateKey(NOW)]: 1 })
  expect(first.patch.cost?.session).toBe(4.82)
  expect(Math.round((first.patch.cost?.today ?? 0) * 100)).toBe(182)
  expect(first.track.lastUsd).toBe(4.82)
  // 起動直後（lastUsd が null）は足さない
  const start = applyUsage(MOD_INITIAL, TRACK_INITIAL, usage(58), NOW, {}, {})
  expect(start.patch.cost?.today).toBe(0)
})

test('ターンの終わりでターンの行とキャッシュの合計を作る', () => {
  const s = { ...MOD_INITIAL, cache: applyUsage(MOD_INITIAL, TRACK_INITIAL, usage(58), NOW, {}, {}).patch.cache ?? null }
  const r = applyTurn(s, { ...TRACK_INITIAL, prompt: 'テストを直して' }, turnUsage, NOW)
  expect(r.patch.turns?.[0]?.text).toBe('テストを直して')
  expect(r.patch.turns?.[0]?.input).toBe(14000)
  expect(r.patch.turns?.[0]?.hit).toBe(0.86)
  expect(r.patch.cache?.read).toBe(86000)
  expect(r.track.sums.write).toBe(13000)
})

test('毎秒の時計でキャッシュの残りとリセットまでを進める', () => {
  const first = applyUsage(MOD_INITIAL, TRACK_INITIAL, usage(58), NOW, {}, {})
  const s = { ...MOD_INITIAL, ...first.patch }
  expect(applyTick(s, first.track, NOW)).toBe(null)
  const later = applyTick(s, first.track, NOW + 212_000)
  expect(later?.cache?.leftSec).toBe(0)
  expect(later?.cache?.warm).toBe(false)
  expect(later?.five?.resetsIn).toBe(104)
  expect(later?.now).toBe(hhmm(NOW + 212_000))
})

test('サブエージェントの一覧を表示の形にする', () => {
  const agents = agentsFrom([{ id: 'a1', type: 'Explore', description: 'ファイルを探す', taskStatus: 'running', tokenCount: 30000, tokenSamples: [10000, 20000, 30000], contextWindowSize: 200000 } as any])
  expect(agents).toEqual([{ name: 'Explore', desc: 'ファイルを探す', tokens: 30000, window: 200000, samples: [10000, 20000, 30000], running: true }])
})

test('測定のイベントで帯に 5時間枠が出る', async ($, on) => {
  on('command.register', () => ({ value: { command: 'token-cost' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.usage', () => ({ value: usage(58) }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('clock.now', () => ({ value: NOW }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('agent.list', () => ({ value: [] }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await $.session.measure({ ...usage(83), changed: ['rateLimits'] } as any)

  for (const surface of ['desktop', 'terminal'] as const) {
    const ui = await $.ui.mount({ plugin: 'token-cost', surface, component: 'AbovePrompt', props: { bodyColumns: 120 } } as any)
    expect((await ui.find({ type: 'Text', text: /^83%$/ }))?.text).toBe('83%')
    await ui.unmount()
  }
})

// @ts-nocheck
// mocks/token-cost/index.html から scripts/mock-to-mod.mjs で生成。
// モックを直したら `node scripts/mock-to-mod.mjs token-cost --name token-cost --view` で作り直す（このファイルは手で直さない）。
import { charts } from './charts'
import { components } from './components'

export const ModCharts = charts
export const ModComponents = components
export const ModMock = { clients: {} }

// ── モックの補助コード（ModMock.mount より前） ──
// ───────── 計算の補助（本物の Mod にもそのまま移せる純粋な関数） ─────────
export const pad2 = n => String(n).padStart(2, '0')
export const fmtDur = min => `${Math.floor(min / 60)}:${pad2(Math.round(min % 60))}`
export const fmtSec = s => `${Math.floor(s / 60)}:${pad2(s % 60)}`
export const addMin = (hhmm, m) => { const [h0, m0] = hhmm.split(':').map(Number); const t = h0 * 60 + m0 + Math.round(m); return `${Math.floor(t / 60) % 24}:${pad2(t % 60)}` }
export const level = (pct, [warn, crit]) => (pct >= crit ? 'error' : pct >= warn ? 'warning' : 'success')
export const markOf = lv => (lv === 'error' ? '✗' : lv === 'warning' ? '△' : '●')
export const chartColor = lv => (lv === 'error' ? 'critical' : lv === 'warning' ? 'warning' : 'good')
export const tok = n => ModCharts.compact(n)
/** 12/13(土) 9:00 → 土9時（分があれば 土9:30）。帯の 7日枠のリセットに使う。 */
export const shortReset = t => t.replace(/^\d+\/\d+\((.)\) (\d+):(\d+)$/, (_, w, hr, mi) => (mi === '00' ? `${w}${hr}時` : `${w}${hr}:${mi}`))
export const usd = n => `$${n.toFixed(2)}`
export const FIVE_TH = [80, 90]
export const WEEK_TH = [70, 90]

/** ペースの予測: 今の消費速度で上限に届く時刻と、リセットまで持たせるための目安。 */
export function paceOf(five, now) {
  const remaining = 100 - five.pct
  const hoursLeft = five.resetsIn / 60
  const target = remaining / hoursLeft                         // リセットまで持たせる %/時
  const etaMin = five.rate > 0 ? (remaining / five.rate) * 60 : Infinity
  const willHit = etaMin < five.resetsIn
  const atReset = Math.min(100, Math.round(five.pct + five.rate * hoursLeft))
  return { target, etaMin, willHit, etaClock: willHit ? addMin(now, etaMin) : null, atReset }
}

/**
 * 7日枠のペースの予測（単位は日）。上限に届く日時（hitAt）は日付が要るので、本物ではデータの側で作る。
 * hitAt があれば「このペースだとリセット前に上限に達する」。
 */
export function weekPaceOf(week) {
  const remaining = 100 - week.pct
  const target = remaining / week.daysLeft                     // リセットまで持たせる %/日
  const etaDays = week.rate > 0 ? remaining / week.rate : Infinity
  const willHit = week.hitAt != null
  const atReset = Math.min(100, Math.round(week.pct + week.rate * week.daysLeft))
  return { target, etaDays, willHit, atReset }
}

// ───────── ペースのグラフ（Svg の文字列を作る純粋な関数。本物の Mod にもそのまま移せる） ─────────
// 色は ModCharts と同じ値。フックは配色を知らないので、ライト／ダークを @media で切り替える
export const TONE = {
  text: ['#1f1e1d', '#f5f4ef'], text2: ['#73726c', '#a6a39b'], grid: ['#ebe9e1', '#3b3a37'], track: ['#ebe9e1', '#3b3a37'],
  s1: ['#257de0', '#338ced'], muted: ['#9c9a92', '#77756e'], good: ['#0aac23', '#0aac23'], warning: ['#f2a600', '#fbb315'], critical: ['#dc3c3d', '#eb6263'], surface: ['#ffffff', '#30302e'],
}
export const toneCss = () => {
  const rules = i => Object.entries(TONE).map(([k, v]) => `.f-${k}{fill:${v[i]}}.s-${k}{stroke:${v[i]}}`).join('')
  return `<style>text{font-family:system-ui,'Segoe UI','Yu Gothic UI',sans-serif;font-size:11px;font-variant-numeric:tabular-nums}${rules(0)}@media (prefers-color-scheme: dark){${rules(1)}}</style>`
}
export const toneOf = lv => (lv === 'error' ? 'critical' : lv === 'warning' ? 'warning' : 'good')

/** ペース棒: 濃い部分が今の使用量、薄い部分がリセットまでに増える予測。100% に届くなら端に赤い印。 */
export function paceBarSvg(pct, projected, lv, width = 140) {
  const h = 16, y = 4, bh = 8, X = v => Math.round((Math.min(v, 100) / 100) * width * 10) / 10
  const tone = toneOf(lv)
  let body = `<rect x="0" y="${y}" width="${width}" height="${bh}" rx="4" class="f-track"/>`
  body += `<rect x="0" y="${y}" width="${X(projected)}" height="${bh}" rx="4" class="f-${tone}" opacity=".32"/>`
  body += `<rect x="0" y="${y}" width="${X(pct)}" height="${bh}" rx="4" class="f-${tone}"/>`
  if (projected >= 100) body += `<rect x="${width - 3}" y="1" width="3" height="${h - 2}" rx="1" class="f-critical"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${h}" width="${width}" height="${h}">${toneCss()}${body}</svg>`
}

/**
 * 帯のコンテキストの円: 満杯 = 自動コンパクト（会話の要約）が起きる位置。上限（window）は使わない。
 * 見出しの文字は置かない。マウスを乗せると <title> の説明が出る（Svg に isInteractive が要る）。
 */
export function ctxPieSvg(tokens, compactAt, near, tip) {
  const w = 16, h = 16, c = 8, r = 7
  const A = p => -Math.PI / 2 + Math.max(0, Math.min(1, p)) * Math.PI * 2
  const P = a => `${(c + r * Math.cos(a)).toFixed(1)} ${(8 + r * Math.sin(a)).toFixed(1)}`
  const v = Math.min(1, tokens / compactAt), tone = near ? 'warning' : 's1'
  let b = `<title>${tip}</title><rect width="${w}" height="${h}" fill="transparent"/>`
  b += `<circle cx="${c}" cy="8" r="${r}" class="f-track"/>`
  if (v >= 0.999) b += `<circle cx="${c}" cy="8" r="${r}" class="f-${tone}"/>`
  else if (v > 0) b += `<path d="M${c} 8L${P(A(0))}A${r} ${r} 0 ${v > 0.5 ? 1 : 0} 1 ${P(A(v))}Z" class="f-${tone}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${toneCss()}${b}</svg>`
}

/** ターミナル版のペース棒: █ 今の使用量、▒ リセットまでの予測、░ 残り。 */
export function paceBarText(pct, projected, width = 12) {
  const used = Math.round((pct / 100) * width), proj = Math.max(used, Math.round((Math.min(projected, 100) / 100) * width))
  return '█'.repeat(used) + '▒'.repeat(proj - used) + '░'.repeat(width - proj)
}

/**
 * ペースのグラフ（5時間枠・7日枠で共通）: 横軸が枠の時間、縦軸が使用率。
 * 実線 = 今までの使用量、点線 = このペースで続けた場合の予測、灰色の点線 = 均等に使った場合。上の赤い線が上限。
 * o: total（枠の長さ）/ nowT（今の位置）/ nowLabel / ticks（[位置, 文字]）/ gap（今と重なる目盛りを消す幅）/
 *    pts（[位置, %] の実績）/ pct / willHit / etaT（上限に届く位置）/ etaLabel / atReset / critical（赤で描くか）
 */
export function paceChart(o, { width = 320, height = 196 } = {}) {
  const left = 34, right = 14, top = 22, bottom = 40 // 下に時刻と凡例
  const pw = width - left - right, ph = height - top - bottom
  const X = t => Math.round((left + (Math.min(t, o.total) / o.total) * pw) * 10) / 10
  const Y = v => Math.round((top + ph - (Math.min(v, 100) / 100) * ph) * 10) / 10
  let b = ''
  for (const v of [0, 25, 50, 75]) b += `<line x1="${left}" x2="${width - right}" y1="${Y(v)}" y2="${Y(v)}" class="s-grid"/><text x="${left - 6}" y="${Y(v) + 4}" text-anchor="end" class="f-text2">${v}%</text>`
  b += `<line x1="${left}" x2="${width - right}" y1="${Y(100)}" y2="${Y(100)}" class="s-critical" stroke-width="1.5"/><text x="${left - 6}" y="${Y(100) + 4}" text-anchor="end" class="f-critical">上限</text>`
  const axisY = top + ph + 14
  // 目盛り（今と重なるものは出さない）
  for (const [t, label] of o.ticks) if (Math.abs(t - o.nowT) > o.gap) b += `<text x="${X(t)}" y="${axisY}" text-anchor="middle" class="f-text2">${label}</text>`
  // 均等に使った場合
  b += `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(o.total)}" y2="${Y(100)}" class="s-muted" stroke-width="1.5" stroke-dasharray="3 4"/>`
  // 今
  b += `<line x1="${X(o.nowT)}" x2="${X(o.nowT)}" y1="${top}" y2="${top + ph}" class="s-text2" stroke-width="1" opacity=".5"/><text x="${X(o.nowT)}" y="${axisY}" text-anchor="middle" class="f-text" font-weight="600">${o.nowLabel}</text>`
  // 実績
  b += `<path d="M${o.pts.map(([t, v]) => `${X(t)} ${Y(v)}`).join('L')}" fill="none" class="s-s1" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
  // 予測
  const tone = o.willHit ? (o.critical ? 'critical' : 'warning') : 's1'
  const endT = o.willHit ? Math.min(o.etaT, o.total) : o.total, endV = o.willHit ? 100 : o.atReset
  b += `<line x1="${X(o.nowT)}" y1="${Y(o.pct)}" x2="${X(endT)}" y2="${Y(endV)}" class="s-${tone}" stroke-width="2.5" stroke-dasharray="5 4" stroke-linecap="round"/>`
  if (o.willHit) {
    b += `<path d="M${X(endT) - 5} ${Y(100) - 5}l10 10m0 -10l-10 10" class="s-critical" stroke-width="2.5" stroke-linecap="round"/>`
    const anchor = X(endT) > width - 80 ? 'end' : X(endT) < left + 80 ? 'start' : 'middle'
    b += `<text x="${Math.min(X(endT), width - right)}" y="${Y(100) - 9}" text-anchor="${anchor}" class="f-critical" font-weight="600">${o.etaLabel}</text>`
  } else {
    b += `<circle cx="${X(o.total)}" cy="${Y(endV)}" r="3.5" class="f-s1"/><text x="${X(o.total) - 6}" y="${Y(endV) - 8}" text-anchor="end" class="f-s1" font-weight="600">リセット時 ${endV}%</text>`
  }
  // 今の値: 上限に近いときは線の下に書く（上の「上限」の文字と重ねない）
  const below = o.pct >= 85
  b += `<circle cx="${X(o.nowT)}" cy="${Y(o.pct)}" r="4.5" class="f-s1 s-surface" stroke-width="2"/><text x="${X(o.nowT) - 8}" y="${below ? Y(o.pct) + 16 : Y(o.pct) - 8}" text-anchor="end" class="f-text" font-weight="600">${o.pct}%</text>`
  // 凡例（下）
  const ly = height - 6
  b += `<line x1="${left}" x2="${left + 16}" y1="${ly - 4}" y2="${ly - 4}" class="s-s1" stroke-width="2.5"/><text x="${left + 21}" y="${ly}" class="f-text2">今まで</text>`
  b += `<line x1="${left + 70}" x2="${left + 86}" y1="${ly - 4}" y2="${ly - 4}" class="s-${tone}" stroke-width="2.5" stroke-dasharray="5 4"/><text x="${left + 91}" y="${ly}" class="f-text2">このペースの予測</text>`
  b += `<line x1="${left + 188}" x2="${left + 204}" y1="${ly - 4}" y2="${ly - 4}" class="s-muted" stroke-width="1.5" stroke-dasharray="3 4"/><text x="${left + 209}" y="${ly}" class="f-text2">均等ペース</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${toneCss()}${b}</svg>`
}

/** 5時間枠のペースのグラフ: 横軸は時刻（分）。 */
export function paceChartSvg(five, p, size) {
  const nowT = 300 - five.resetsIn
  const [h0, m0] = five.start.split(':').map(Number)
  return paceChart({
    total: 300, nowT, nowLabel: `今 ${addMin(five.start, nowT)}`, gap: 25,
    ticks: [0, 1, 2, 3, 4, 5].map(hr => [hr * 60, `${(h0 + hr) % 24}:${pad2(m0)}`]),
    pts: five.history.map((v, i) => [i === five.history.length - 1 ? nowT : i * 30, v]),
    pct: five.pct, willHit: p.willHit, etaT: nowT + p.etaMin, etaLabel: `${p.etaClock} に上限`, atReset: p.atReset, critical: five.pct >= 90,
  }, size)
}

/** 7日枠のペースのグラフ: 横軸は日（枠の始まりからの日数）。目盛りは曜日。 */
export function weekPaceChartSvg(week, p, size) {
  const nowT = 7 - week.daysLeft
  return paceChart({
    total: 7, nowT, nowLabel: '今', gap: 0.45,
    ticks: week.axis.map((d, i) => [i, d]),
    pts: week.history.map((v, i) => [i === week.history.length - 1 ? nowT : i, v]),
    pct: week.pct, willHit: p.willHit, etaT: nowT + p.etaDays, etaLabel: `${week.hitAt}ごろ上限`, atReset: p.atReset, critical: week.pct >= 90,
  }, size)
}

export const CAUSE = {
  ttl_expired_5m: '5分間 何も送らなかった（寿命切れ）',
  ttl_expired_1h: '1時間 何も送らなかった（寿命切れ）',
  tools_changed: 'ツールの一覧が変わった',
  model_changed: 'モデルを切り替えた',
  system_prompt_changed: 'システムプロンプトが変わった',
  messages_rewritten: '会話が書き換えられた（コンパクトなど）',
  effort_changed: '思考の深さ（effort）を変えた',
  fast_mode_changed: 'Fast モードを切り替えた',
  thinking_mode_changed: '思考モードを切り替えた',
  auto_mode_changed: 'Auto モードを切り替えた',
  cache_scope_or_ttl_changed: 'キャッシュの寿命・範囲が変わった',
  likely_server_side: 'サーバー側の都合（推定）',
  unknown: '原因を特定できなかった',
}

// ───────── 場面 ─────────
export const BASE = {
  now: '13:12', tab: 'limits', plan: 100,
  five: { pct: 58, start: '10:00', resetAt: '15:00', resetsIn: 108, rate: 14, turnDelta: 2.4, history: [0, 7, 15, 22, 34, 41, 52, 58] },
  // rate は %/日。hitAt / hitAtShort は、このペースだとリセット前に上限に届くときだけ（届かなければ null）。
  // history は枠の始まりから 1 日ごとの使用率と今の値、axis は枠の日の境目の曜日（8 個）
  week: { pct: 48, resetAt: '12/13(土) 9:00', resetsInText: '2日20時間', daysLeft: 2.8, daily: [6, 9, 3, 11, 0, 9, 10], days: ['木', '金', '土', '日', '月', '火', '水'],
    rate: 11, hitAt: null, hitAtShort: null, history: [0, 10, 22, 31, 42, 48], axis: ['土', '日', '月', '火', '水', '木', '金', '土'] },
  cache: { warm: true, leftSec: 212, ttl: '5m', hit: 0.86, recache: 84200, read: 1240000, write: 182000, uncached: 30200, miss: ['tools_changed'],
    misses: [{ at: '12:34', cause: 'tools_changed', tokens: 61000 }, { at: '11:05', cause: 'ttl_expired_5m', tokens: 48000 }] },
  context: { tokens: 82400, window: 200000, compactAt: 167000, compactions: [{ at: '11:42', before: 171000, after: 38000 }],
    parts: [{ label: 'システム', value: 6200 }, { label: 'ツール', value: 14800 }, { label: 'MCP', value: 9100 }, { label: 'メモリ', value: 3300 }, { label: 'メッセージ', value: 49000 }] },
  turns: [
    { at: '12:21', text: 'ログイン画面のテストを追加', delta: 4.1, input: 3100, output: 9800, cacheRead: 61000, hit: 0.9 },
    { at: '12:34', text: 'CI の失敗を調べて', delta: 6.8, input: 18400, output: 7200, cacheRead: 22000, hit: 0.42 },
    { at: '12:48', text: '型エラーを直す', delta: 1.9, input: 1200, output: 3400, cacheRead: 70000, hit: 0.93 },
    { at: '12:59', text: 'README を更新', delta: 1.2, input: 900, output: 2100, cacheRead: 74000, hit: 0.94 },
    { at: '13:10', text: 'リファクタリングの計画', delta: 2.4, input: 2600, output: 5100, cacheRead: 79000, hit: 0.86 },
  ],
  agents: [
    { name: 'Explore', desc: 'API の使い方を調査', tokens: 41200, window: 200000, samples: [2, 6, 11, 17, 22, 26, 30, 33, 35, 37, 38, 39, 40, 40, 41, 41], running: false },
    { name: 'general-purpose', desc: 'テストを並列で修正', tokens: 18700, window: 200000, samples: [0, 1, 2, 4, 5, 7, 8, 9, 11, 12, 13, 15, 16, 17, 18, 19], running: true },
  ],
  cost: { session: 4.82, today: 12.4, week: 61.3, month: 214.7 },
}

export const SCENARIOS = {
  通常: BASE,
  'ペースが速い': { ...BASE, five: { ...BASE.five, pct: 74, rate: 28, turnDelta: 6.8, history: [0, 9, 19, 30, 41, 53, 66, 74] } },
  '上限間近': { ...BASE, five: { ...BASE.five, pct: 92, rate: 30, turnDelta: 7.5, history: [0, 12, 25, 38, 52, 66, 80, 92] }, week: { ...BASE.week, pct: 78, daily: [9, 14, 6, 15, 2, 14, 18], rate: 19, hitAt: '12/11(木) 18時', hitAtShort: '木18時', history: [0, 15, 33, 49, 66, 78] } },
  '7日枠のペースが速い': { ...BASE, week: { ...BASE.week, pct: 62, daily: [8, 12, 5, 14, 1, 13, 15], rate: 15, hitAt: '12/12(金) 14時', hitAtShort: '金14時', history: [0, 12, 27, 40, 53, 62] } },
  'キャッシュ切れ間近': { ...BASE, cache: { ...BASE.cache, leftSec: 25 } },
  'キャッシュ切れ': { ...BASE, cache: { ...BASE.cache, warm: false, leftSec: 0, hit: 0, miss: ['ttl_expired_5m'], misses: [{ at: '13:12', cause: 'ttl_expired_5m', tokens: 84200 }, ...BASE.cache.misses] } },
  'まもなく要約': { ...BASE, context: { ...BASE.context, window: 1000000, compactAt: 835000, tokens: 818000 } },
  'データなし': { ...BASE, five: null, week: null, cache: null, context: { ...BASE.context, tokens: null, compactions: [] }, turns: [], agents: [], cost: { session: 0, today: 0, week: 0, month: 0 } },
}

// ── $.ui.toast / $.ui.status の模擬だったもの。change() が状態を変えるたびに評価する ──
export const modToasts: any = (s) => {
  const out = []
  if (s.five && s.five.pct >= 90) out.push(`5時間枠が90%を超えました（リセット ${s.five.resetAt}）`)
  else if (s.five && s.five.pct >= 80) out.push(`5時間枠が80%を超えました（リセット ${s.five.resetAt}）`)
  if (s.week && s.week.pct >= 70) out.push(`7日枠が70%を超えました（リセット ${s.week.resetAt}）`)
  if (s.cache && s.cache.warm && s.cache.leftSec <= 30) out.push('キャッシュがあと30秒以内に切れます')
  return out
}
export const modStatus: any = null

// ── $.theme.set に渡す値（null なら設定しない） ──
export const modTheme: any = null

export const modPane: any = {
  "id": "token-cost",
  "title": "使用状況"
}

/**
 * $.mock.set(patch) の置き換え。patch はオブジェクトか (state) => patch。浅くマージする。
 *   const c = modChange(patch)
 *   await update($, modState, c.apply)
 *   if (modStatus) $.ui.status(c.status())
 *   for (const t of c.toasts()) $.ui.toast(t)
 * （$ を関数に渡せないので、toast / status は呼ぶ側で出す）
 */
export const modChange = (patch: any) => {
  const c: any = {}
  c.apply = (s: any) => {
    c.before = s
    c.after = { ...s, ...(typeof patch === 'function' ? patch(s) : patch) }
    return c.after
  }
  c.status = () => (modStatus && c.after ? modStatus(c.after) || undefined : undefined)
  c.toasts = () => {
    if (!modToasts || !c.after) return []
    const shown = new Set(c.before ? modToasts(c.before) : [])
    return modToasts(c.after).filter((t: string) => !shown.has(t))
  }
  return c
}

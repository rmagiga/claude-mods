// mocks/token-cost/index.html から scripts/mock-to-mod.mjs で生成。
// 表示（mock:sites の間）はモックから作り直せる。それ以外（データの更新など）は手で直す。
import type { Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import { agentsFrom, applyTick, applyTurn, applyUsage, hhmm, type Daily } from './data'
import { MOD_INITIAL, TRACK_INITIAL } from './state'
import {
  BASE,
  CAUSE,
  FIVE_TH,
  ModCharts,
  ModComponents,
  ModMock,
  SCENARIOS,
  TONE,
  WEEK_TH,
  addMin,
  chartColor,
  ctxPieSvg,
  fmtDur,
  fmtSec,
  level,
  markOf,
  modChange,
  modPane,
  modStatus,
  modTheme,
  modToasts,
  paceBarSvg,
  paceBarText,
  paceChart,
  paceChartSvg,
  paceOf,
  pad2,
  shortReset,
  tok,
  toneCss,
  toneOf,
  usd,
  weekPaceChartSvg,
  weekPaceOf,
} from './view'

// 状態（モックの $.mock.state）。State の形を変えたら shape のタグを上げる（前の版が保存した値は初期値として読まれる）
const modState = atom({ plugin: 'token-cost', key: 'state' } as const, MOD_INITIAL, { shape: 'state-2' })
// 計算のための記録（サンプル・期限・送信時の値など）。表示は読まない
const trackState = atom({ plugin: 'token-cost', key: 'track' } as const, TRACK_INITIAL, { shape: 'track-1' })

// 毎秒の時計。リロードでモジュールが作り直されるので、前の時計はここで止める
let ticker: { cancel: () => void } | undefined
let savedPlan: number | undefined

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'token-cost', description: '使用状況（使用上限・ペース・キャッシュ）を開く' })

    // 保存しておいたプランの月額（換算額タブ）
    const plan = Number(await $.store.get('plan'))
    if (plan > 0) {
      savedPlan = plan
      await update($, modState, s => ({ ...s, plan }))
    }

    // 再開したセッションのぶんを最初に読む。起動時の累計コストは前回までに数えた分なので、差分の基準にするだけ
    const u = await $.session.usage({ breakdown: 'summary' }).catch(() => $.session.usage())
    const now = await $.clock.now()
    const weekDaily = ((await $.store.get('weekDaily')) ?? {}) as Daily
    const costDays = ((await $.store.get('costDays')) ?? {}) as Daily
    const track = { ...(await read($, trackState)), lastUsd: u.cost?.usd ?? null }
    let applied: ReturnType<typeof applyUsage> | undefined
    const c = modChange((s: any) => (applied = applyUsage(s, track, u, now, weekDaily, costDays, u.context.breakdown)).patch)
    await update($, modState, c.apply)
    if (applied) {
      const done = applied
      await update($, trackState, () => done.track)
      await $.store.set('weekDaily', done.weekDaily)
      await $.store.set('costDays', done.costDays)
    }

    // 毎秒: キャッシュの残り秒数・リセットまでの時間。5 秒ごとにサブエージェントの一覧
    ticker?.cancel()
    let n = 0
    ticker = $.clock.every(1000, () => {
      void (async () => {
        n++
        const at = await $.clock.now()
        const t = await read($, trackState)
        const patch = applyTick(await read($, modState), t, at)
        if (patch) {
          const tc = modChange(patch)
          await update($, modState, tc.apply)
          for (const text of tc.toasts()) $.ui.toast(text)
        }
        if (n % 5 === 0) {
          const agents = agentsFrom(await $.agent.list())
          const s = await read($, modState)
          if (JSON.stringify(s.agents) !== JSON.stringify(agents)) await update($, modState, cur => ({ ...cur, agents }))
          // 換算額タブでプランの月額を変えたら保存する
          if (s.plan !== savedPlan) {
            savedPlan = s.plan
            await $.store.set('plan', s.plan)
          }
        }
      })().catch(() => undefined)
    })

    return next(e)
  })

  on('session.end', async ($, e, next) => {
    ticker?.cancel()
    ticker = undefined
    return next(e)
  })

  on('command.run', { command: 'token-cost' }, async $ => {
    await $.ui.open({ id: modPane.id, title: modPane.title })

    return { text: '使用状況を開きました。' }
  })

  // 測定（ターンの後と、使用上限が 1 ポイント動いたとき）: 使用上限・キャッシュ・コンテキスト・コスト
  on('session.measure', async ($, e, next) => {
    const now = await $.clock.now()
    const breakdown = e.changed.includes('context')
      ? await $.session.usage({ breakdown: 'summary' }).then(u => u.context.breakdown).catch(() => undefined)
      : undefined
    const weekDaily = ((await $.store.get('weekDaily')) ?? {}) as Daily
    const costDays = ((await $.store.get('costDays')) ?? {}) as Daily
    const track = await read($, trackState)
    let applied: ReturnType<typeof applyUsage> | undefined
    const c = modChange((s: any) => (applied = applyUsage(s, track, e, now, weekDaily, costDays, breakdown)).patch)
    await update($, modState, c.apply)
    for (const text of c.toasts()) $.ui.toast(text)
    if (applied) {
      const done = applied
      await update($, trackState, () => done.track)
      if (e.changed.includes('rateLimits')) await $.store.set('weekDaily', done.weekDaily)
      if (e.changed.includes('cost')) await $.store.set('costDays', done.costDays)
    }

    return next(e)
  })

  // 送信: そのときの 5時間枠の使用率とプロンプトを覚えておく（ターンごとの消費の基準）
  on('prompt.submit', async ($, e, next) => {
    // 記録に失敗しても送信は止めない
    if (!e.isMeta && !e.command) {
      try {
        const s = await read($, modState)
        const prompt = (e.text.trim().split('\n')[0] ?? '').slice(0, 60)
        await update($, trackState, t => ({ ...t, turnBase: s.five ? s.five.pct : null, prompt }))
      } catch {
        // 次の送信で取り直す
      }
    }

    return next(e)
  })

  // ターンの終わり: ターンの行とキャッシュの読み書き（メインの会話だけ。サブエージェントは $.agent.list で見る）
  on('turn.complete', async ($, e, next) => {
    if (!e.agentId && e.usage) {
      const usage = e.usage
      const now = await $.clock.now()
      const track = await read($, trackState)
      let nextTrack = track
      const c = modChange((s: any) => {
        const r = applyTurn(s, track, usage, now)
        nextTrack = r.track
        return r.patch
      })
      await update($, modState, c.apply)
      await update($, trackState, () => nextTrack)
    }

    return next(e)
  })

  // コンパクト: 前後のトークン数を記録する
  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    const done = r as { skip?: unknown; tokensBefore?: number; tokensAfter?: number }
    if (!e.agentId && !done.skip && done.tokensBefore !== undefined && done.tokensAfter !== undefined) {
      const entry = { before: done.tokensBefore, after: done.tokensAfter }
      // 記録に失敗してもコンパクトの結果は変えない
      try {
        const at = hhmm(await $.clock.now())
        await update($, modState, s => ({ ...s, context: { ...s.context, compactions: [...s.context.compactions, { at, ...entry }].slice(-10) } }))
      } catch {
        // 記録しないだけ
      }
    }

    return r
  })

  // ── mock:sites ここから（--view で作り直す。手で直したらこの 2 行の印を消す） ──
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next): Promise<any> => {
    const __state = await read($, modState)
    const { Box, Text, Button, Svg } = $.ui.resolve(e) as any
    const s = __state
    if (!s.five && !s.cache) return next(e) // 最初の応答まではデータがないので場所を取らない
    const desk = e.surface !== 'terminal'
    const sep = key => h(Text, { key, dimColor: true }, '│')
    // 帯の円: アプリ版の Svg は画像で、帯の行は項目をベースラインで揃えるため、そのまま置くと
    // 画像の下端が文字のベースラインに乗って円が約 3px 上に浮く（Svg の余白・margin・top は効かない）。
    // 先頭に改行しない空白の Text を置くと Box のベースラインがその文字のものになり、
    // alignItems: 'center' で円がその文字の行の中央（= 数字の中心）に来る。
    // ゼロ幅スペースだと行の高さがほぼ 0 になり、円が 5px 下がりすぎる（実測）
    const pieBox = (key, props) => h(Box, { key, alignItems: 'center' }, h(Text, { key: 'nb' }, String.fromCharCode(0xa0)), h(Svg, { key: 'svg', ...props }))

    // 上段: 項目ごとにまとめ、間に区切り線を入れる（並びは コンテキスト → 5h → 7d → キャッシュ）
    const groups = []
    // コンテキスト: 自動コンパクト（会話の要約）までの予測。円の満杯 = 要約が起きる位置。
    // 上限（200k / 1M）は判断に使わないので、マウスを乗せたときの説明にだけ出す。
    // 要約まで 20k を切ったら黄色で「まもなく要約」
    if (s.context && s.context.tokens != null) {
      const x = s.context
      const near = x.compactAt - x.tokens < 20000
      const used = Math.min(100, Math.round((x.tokens / x.compactAt) * 100))
      const tip = `コンテキスト（この会話で Claude が覚えている量）\n${tok(x.tokens)} / 要約の位置 ${tok(x.compactAt)}（上限 ${tok(x.window)}）\n要約されるまで あと ${tok(x.compactAt - x.tokens)}`
      groups.push([
        // アプリ版は見出しの文字なしで円だけ。ターミナル版は円の文字（○◔◑◕●）
        desk
          ? pieBox('bx', { source: ctxPieSvg(x.tokens, x.compactAt, near, tip), alt: tip.replace(/\n/g, '。'), width: 16, height: 16, isInteractive: true })
          : h(Text, { key: 'bx', color: near ? 'warning' : undefined }, ModCharts.text.pie(x.tokens / x.compactAt)),
        h(Text, { key: 'ca', color: near ? 'warning' : undefined, bold: near, tabular: true }, near ? 'まもなく要約' : `残${100 - used}%`),
      ])
    }
    if (s.five) {
      const lv = level(s.five.pct, FIVE_TH)
      const elapsed = 1 - s.five.resetsIn / 300 // 5時間枠のうち経過した割合（目印の線 = 均等に使った場合の位置）
      groups.push([
        h(Text, { key: 'l5', dimColor: true }, '5h'),
        desk
          ? pieBox('b5', { source: ModCharts.svg.pie(s.five.pct / 100, { size: 16, color: chartColor(lv), marker: elapsed }), alt: `5時間枠 ${s.five.pct}%`, width: 16, height: 16 })
          : h(Text, { key: 'b5', color: lv }, ModCharts.text.pie(s.five.pct / 100)),
        h(Text, { key: 'p5', color: lv, bold: true, tabular: true }, `${s.five.pct}%`),
        h(Text, { key: 'r5', dimColor: true, tabular: true }, `残り${fmtDur(s.five.resetsIn)}`),
      ])
    }
    // 7日枠: 使用率、上限に届く日時（届くときだけ。△）、リセット日時。
    // 上限に届くときは、リセット日時を「↺土9時」に縮めて帯を 1 行に収める。
    // リセットは曜日と時刻だけ（7日枠は最長 7 日先なので曜日で足りる）
    if (s.week) {
      const wp = weekPaceOf(s.week)
      const lv0 = level(s.week.pct, WEEK_TH)
      const lv = lv0 === 'success' && wp.willHit ? 'warning' : lv0
      const g = [h(Text, { key: 'l7', dimColor: lv === 'success' }, '7d'), h(Text, { key: 'p7', color: lv === 'success' ? undefined : lv, dimColor: lv === 'success', bold: lv !== 'success', tabular: true }, `${s.week.pct}%`)]
      if (wp.willHit) g.push(h(Text, { key: 'e7', color: lv, bold: true, tabular: true }, `△${s.week.hitAtShort}`), h(Text, { key: 'r7', dimColor: true, tabular: true }, `↺${shortReset(s.week.resetAt)}`))
      else g.push(h(Text, { key: 'r7', dimColor: true, tabular: true }, desk ? `· ${shortReset(s.week.resetAt)}リセット` : `↺${shortReset(s.week.resetAt)}`))
      groups.push(g)
    }
    if (s.cache) {
      const c = s.cache
      groups.push([c.warm
        ? h(Text, { key: 'cc', color: c.leftSec <= 60 ? 'warning' : undefined, dimColor: c.leftSec > 60, bold: c.leftSec <= 60, tabular: true }, desk ? `⏱ Cache ${fmtSec(c.leftSec)}` : `⏱${fmtSec(c.leftSec)}`)
        : h(Text, { key: 'cc', dimColor: true }, desk ? '○ Cache切れ' : '○切れ')])
    }
    // 項目ごとの Box は縮めない（中の文字が折り返さない）。入りきらないときは右端の項目から切れる
    const top = groups.map((g, i) => h(Box, { key: `g${i}`, flexShrink: 0, gap: 1, alignItems: 'center' }, ...(i ? [sep(`s${i}`), ...g] : g)))
    // 「詳細 ›」: 右ペインを「上限」タブで開く（モックの $.ui.open は何もしない。ペインは常に描いている）
    const more = h(Button, { key: 'more', plain: true, hotkey: 'd', dimColor: true, onPress: () => { ((c) => update($, modState, c.apply).then(() => { if (modStatus) $.ui.status(c.status()); for (const t of c.toasts()) $.ui.toast(t) }))(modChange({ tab: 'limits' })); $.ui.open({ id: 'token-cost', title: '使用状況' }) } }, '詳細 ›')
    // 帯は必ず 1 行: 項目の側だけを縮めて（はみ出した分は切る）、「詳細 ›」は縮めず折り返させない
    return h(Box, { flexWrap: 'nowrap', gap: 1, alignItems: 'center' },
      h(Box, { key: 'items', flexWrap: 'nowrap', gap: 1, alignItems: 'center', flexGrow: 1, flexShrink: 1, minWidth: 0, overflow: 'hidden' }, ...top),
      h(Box, { key: 'm', flexShrink: 0 }, more))
  })

  on('ui.render', { component: 'Pane', requestId: "token-cost" }, async ($, e, next): Promise<any> => {
    const __state = await read($, modState)
    const ui = $.ui.resolve(e) as any
    const { Box, Text, Svg, Select, Markdown, Progress } = ui
    const c = ModComponents.create({ h, ui, surface: e.surface, charts: ModCharts })
    const s = __state
    const desk = e.surface !== 'terminal'
    const heading = (key, text) => h(Text, { key, bold: true, size: 'heading' }, text)
    const note = (key, text) => h(Text, { key, dimColor: true, size: 'footnote' }, text)

    // widget: ひと目で分かる要約だけ（ボタンは置かない）
    if (e.props.placement === 'widget') {
      if (!s.five) return h(Text, { dimColor: true }, '使用状況は最初の応答のあとに表示されます')
      const lv = level(s.five.pct, FIVE_TH)
      return h(Box, { gap: 1, alignItems: 'center' },
        h(Svg, { source: ModCharts.svg.ring(s.five.pct / 100, { size: 40, thickness: 5, thresholds: [0.8, 0.9], value: false }), alt: `5時間枠 ${s.five.pct}%`, width: 40, height: 40 }),
        h(Box, { flexDirection: 'column' },
          h(Text, { size: 'heading', tabular: true, color: lv === 'success' ? undefined : lv }, `${s.five.pct}%`),
          h(Text, { dimColor: true, size: 'caption', tabular: true }, `残り${fmtDur(s.five.resetsIn)}${s.cache && s.cache.warm ? ` ・ ⏱${fmtSec(s.cache.leftSec)}` : ''}`)))
    }

    const tabs = c.tabs({ prefix: 'tab', value: s.tab, onSelect: id => ((c) => update($, modState, c.apply).then(() => { if (modStatus) $.ui.status(c.status()); for (const t of c.toasts()) $.ui.toast(t) }))(modChange({ tab: id })), items: [
      { id: 'limits', label: '上限' }, { id: 'cache', label: 'キャッシュ' }, { id: 'context', label: 'コンテキスト' },
      { id: 'turns', label: 'ターン' }, { id: 'agents', label: 'エージェント' }, { id: 'cost', label: '換算額' },
    ] })

    const empty = text => h(Box, { flexDirection: 'column', gap: 1 }, tabs, h(Text, { dimColor: true }, text))
    let body = []

    if (s.tab === 'limits') {
      if (!s.five) return empty('まだデータがありません。最初の応答のあとに、5時間枠・7日枠の使用率とリセット時刻が表示されます（サブスクリプションのみ）。')
      const p = paceOf(s.five, s.now)
      const lv5 = level(s.five.pct, FIVE_TH), lv7 = level(s.week.pct, WEEK_TH)
      const verdict = p.willHit
        ? h(Text, { key: 'v', color: lv5 === 'error' ? 'error' : 'warning' }, `△ 今のペース（${s.five.rate}%/時）だと ${p.etaClock} に上限に達します。リセット（${s.five.resetAt}）まで持たせるには ${Math.floor(p.target)}%/時 以下に。`)
        : h(Text, { key: 'v', color: 'success' }, `✓ 今のペース（${s.five.rate}%/時）ならリセットまで持ちます。リセット時の予測は ${p.atReset}%。`)
      // 7日枠も同じ形で: 判定の文・ペースの棒・グラフ
      const wp = weekPaceOf(s.week)
      const tone7 = lv7 === 'error' ? 'error' : 'warning'
      const verdict7 = wp.willHit
        ? h(Text, { key: 'v7', color: tone7 }, `△ 今のペース（${s.week.rate}%/日）だと ${s.week.hitAt}ごろに上限に達します。リセット（${s.week.resetAt}）まで持たせるには 1日 ${Math.floor(wp.target)}% 以下に。`)
        : h(Text, { key: 'v7', color: 'success' }, `✓ 今のペース（${s.week.rate}%/日）ならリセットまで持ちます。リセット時の予測は ${wp.atReset}%。`)
      const proj7 = wp.willHit ? `100%（${s.week.hitAt}ごろ）` : `${wp.atReset}%（${s.week.resetAt}）`
      body = desk ? [
        h(Box, { key: 'g', gap: 2 },
          h(Box, { flexDirection: 'column', alignItems: 'center' },
            h(Svg, { source: ModCharts.svg.gauge(s.five.pct / 100, { width: 140, thresholds: [0.8, 0.9], caption: '5時間枠' }), alt: `5時間枠 ${s.five.pct}%`, width: 140 }),
            h(Text, { dimColor: true, size: 'footnote', tabular: true }, `リセット ${s.five.resetAt}（残り${fmtDur(s.five.resetsIn)}）`)),
          h(Box, { flexDirection: 'column', alignItems: 'center' },
            h(Svg, { source: ModCharts.svg.gauge(s.week.pct / 100, { width: 140, thresholds: [0.7, 0.9], caption: '7日枠' }), alt: `7日枠 ${s.week.pct}%`, width: 140 }),
            h(Text, { dimColor: true, size: 'footnote', tabular: true }, `リセット ${s.week.resetAt}`))),
        verdict,
        // ペースの棒: 濃い部分が今、薄い部分がリセットまでの予測
        // ペインは幅が狭い（約 340px）ので、棒と文字は上下に分ける
        h(Box, { key: 'pb', flexDirection: 'column' },
          h(Svg, { source: paceBarSvg(s.five.pct, p.willHit ? 100 : p.atReset, lv5, 300), alt: `今 ${s.five.pct}%、このペースだと ${p.willHit ? `100%（${p.etaClock}）` : `${p.atReset}%（${s.five.resetAt}）`}`, width: 300, height: 16 }),
          h(Box, { gap: 1 },
            h(Text, { tabular: true }, `今 ${s.five.pct}% →`),
            h(Text, { tabular: true, color: p.willHit ? (lv5 === 'error' ? 'error' : 'warning') : undefined, bold: p.willHit }, p.willHit ? `100%（${p.etaClock}）` : `${p.atReset}%（${s.five.resetAt}）`),
            h(Text, { dimColor: true, tabular: true }, `· 今回 +${s.five.turnDelta}%`))),
        heading('h1', '5時間枠のペース'),
        h(Svg, { key: 'pace', source: paceChartSvg(s.five, p), alt: `5時間枠のペース。今 ${s.five.pct}%、${p.willHit ? `このペースだと ${p.etaClock} に上限` : `リセット時の予測 ${p.atReset}%`}`, width: 320 }),
        note('pn', '青い実線が今までの使用量、点線がこのペースで続けた場合の予測です。灰色の点線（均等ペース）より上にいるほど、使うのが速いことを表します。'),
        heading('h1b', '1時間あたりの消費'),
        h(Svg, { key: 'rate', source: ModCharts.svg.bars([
          { label: '今のペース', value: s.five.rate, display: `${s.five.rate}%/時`, color: p.willHit ? 'warning' : 'series1' },
          { label: '持たせる目安', value: Math.floor(p.target), display: `${Math.floor(p.target)}%/時`, color: 'muted' },
        ], { width: 320, labelWidth: 84, max: Math.max(s.five.rate, p.target) * 1.15 }), alt: `今のペース ${s.five.rate}%/時、目安 ${Math.floor(p.target)}%/時`, width: 320 }),
        note('rn', p.willHit ? `目安より ${s.five.rate - Math.floor(p.target)}%/時 速いペースです。` : `目安まで ${Math.floor(p.target) - s.five.rate}%/時 の余裕があります。`),
        heading('h2p', '7日枠のペース'),
        verdict7,
        h(Box, { key: 'pb7', flexDirection: 'column' },
          h(Svg, { source: paceBarSvg(s.week.pct, wp.willHit ? 100 : wp.atReset, wp.willHit && lv7 === 'success' ? 'warning' : lv7, 300), alt: `今 ${s.week.pct}%、このペースだと ${proj7}`, width: 300, height: 16 }),
          h(Box, { gap: 1 },
            h(Text, { tabular: true }, `今 ${s.week.pct}% →`),
            h(Text, { tabular: true, color: wp.willHit ? tone7 : undefined, bold: wp.willHit }, proj7))),
        h(Svg, { key: 'pace7', source: weekPaceChartSvg(s.week, wp), alt: `7日枠のペース。今 ${s.week.pct}%、${wp.willHit ? `このペースだと ${s.week.hitAt}ごろ上限` : `リセット時の予測 ${wp.atReset}%`}`, width: 320 }),
        heading('h2', '7日枠: 日ごとの消費'),
        h(Svg, { key: 'cols', source: ModCharts.svg.columns(s.week.daily, { x: s.week.days, highlightLast: true, format: v => `${v}%`, width: 320, height: 110 }), alt: `7日枠の日ごとの消費。今日 ${s.week.daily[6]}%`, width: 320, isInteractive: true }),
        note('n1', `残り${s.week.resetsInText}で ${100 - s.week.pct}%。今のペースは 1日 ${s.week.rate}%、1日 ${Math.floor(wp.target)}% までなら持ちます。`),
      ] : [
        c.meter({ key: 'm5', label: `5時間枠 残り${fmtDur(s.five.resetsIn)}`, ratio: s.five.pct / 100, thresholds: [0.8, 0.9] }),
        c.meter({ key: 'm7', label: `7日枠 〜${s.week.resetAt}`, ratio: s.week.pct / 100, thresholds: [0.7, 0.9] }),
        verdict,
        h(Text, { key: 'h1', bold: true }, '5時間枠のペース'),
        h(Box, { key: 'pb', gap: 1 }, h(Text, { color: lv5 }, paceBarText(s.five.pct, p.willHit ? 100 : p.atReset, 20)), h(Text, { tabular: true }, `${s.five.pct}% → ${p.willHit ? `100%（${p.etaClock}）` : `${p.atReset}%（${s.five.resetAt}）`}`), h(Text, { dimColor: true, tabular: true }, `今回+${s.five.turnDelta}%`)),
        note('pl', '█ 今まで  ▒ このペースの予測  ░ 残り'),
        h(Box, { key: 'rt', flexDirection: 'column' },
          h(Box, { gap: 1 }, h(Box, { width: 14 }, h(Text, { dimColor: true }, '今のペース')), h(Text, { color: p.willHit ? 'warning' : 'claude' }, ModCharts.text.bar(s.five.rate / Math.max(s.five.rate, p.target), 12)), h(Text, { tabular: true }, `${s.five.rate}%/時`)),
          h(Box, { gap: 1 }, h(Box, { width: 14 }, h(Text, { dimColor: true }, '持たせる目安')), h(Text, { dimColor: true }, ModCharts.text.bar(p.target / Math.max(s.five.rate, p.target), 12)), h(Text, { tabular: true }, `${Math.floor(p.target)}%/時`))),
        h(Text, { key: 'h1c', bold: true }, '5時間枠の推移'),
        h(Box, { key: 'br', flexDirection: 'column' }, ...ModCharts.text.braille(s.five.history, 24, 3, { min: 0, max: 100 }).map((l, i) => h(Text, { key: `br${i}`, color: lv5 }, l))),
        h(Text, { key: 'h2p', bold: true }, '7日枠のペース'),
        verdict7,
        h(Box, { key: 'pb7', gap: 1 }, h(Text, { color: wp.willHit && lv7 === 'success' ? 'warning' : lv7 }, paceBarText(s.week.pct, wp.willHit ? 100 : wp.atReset, 20)), h(Text, { tabular: true }, `${s.week.pct}% → ${proj7}`)),
        h(Text, { key: 'h2', bold: true }, '7日枠: 日ごとの消費'),
        h(Box, { key: 'cl', flexDirection: 'column' }, ...ModCharts.text.columns(s.week.daily, 3).map((l, i) => h(Text, { key: `cl${i}`, color: lv7 === 'success' ? 'claude' : lv7 }, l.split('').map(ch => ch + ch).join(' '))), h(Text, { dimColor: true }, s.week.days.join(' '))), // 曜日は全角 2 セルなので棒も 2 セル幅にそろえる
        note('n1', `今のペース 1日 ${s.week.rate}% · 1日 ${Math.floor(wp.target)}% までなら持ちます`),
      ]
    }

    if (s.tab === 'cache') {
      const k = s.cache
      if (!k) return empty('まだデータがありません。最初の応答のあとに、プロンプトキャッシュの状態が表示されます。')
      const ttlSec = k.ttl === '5m' ? 300 : 3600
      const ttlText = k.ttl === '5m' ? '5分' : '1時間'
      const totalIn = k.read + k.write + k.uncached
      const readRatio = k.read / totalIn
      const worst = s.turns.length ? s.turns.reduce((a, t) => (t.hit < a.hit ? t : a)) : null
      const lowHit = 0.6
      // 1. 今の状態（残り時間を減っていく棒で）
      const status = k.warm
        ? h(Progress, { key: 'st', label: 'キャッシュの残り時間', value: k.leftSec, max: ttlSec, valueText: `${fmtSec(k.leftSec)} / ${ttlText}`, color: k.leftSec <= 60 ? 'warning' : 'success' })
        : h(Text, { key: 'st', color: 'warning', bold: true }, `○ キャッシュは切れています（${CAUSE[k.miss[0]] || k.miss[0]}）`)
      body = [
        status,
        // キャッシュの要約
        h(Text, { key: 'sum', tabular: true }, k.warm ? `直近のヒット率 ${Math.round(k.hit * 100)}% · 切れると再読込 ${tok(k.recache)} tokens` : `次の送信で再読込 ${tok(k.recache)} tokens`),
        note('what', `キャッシュは、直前までの会話を一時保存しておく仕組みです。保存がある間に送ると、会話の読み直しが安く済み、5時間枠の消費が減ります。最後の送信から${ttlText}で切れます。`),
        k.warm
          ? h(Text, { key: 'tip', color: k.leftSec <= 60 ? 'warning' : undefined }, `${fmtSec(k.leftSec)} 以内に送れば、${tok(k.recache)} tokens の読み直しを避けられます。`)
          : h(Text, { key: 'tip', color: 'warning' }, `次の送信で ${tok(k.recache)} tokens を読み直すため、5時間枠をいつもより多く使います。`),

        // 2. どれだけ効いているか
        heading('h1', 'キャッシュの効き具合（このセッション）'),
        desk
          ? h(Svg, { key: 'stk', source: ModCharts.svg.stack([
              { label: 'キャッシュから読めた', value: k.read, color: 'good' },
              { label: '新しく保存した', value: k.write, color: 'series4' },
              { label: 'キャッシュなし', value: k.uncached, color: 'series2' },
            ], { width: 320, thickness: 14, format: tok }), alt: `入力のうち ${Math.round(readRatio * 100)}% をキャッシュから読めました`, width: 320, isInteractive: true })
          : h(Box, { key: 'stk', flexDirection: 'column' }, ...[['キャッシュから読めた', k.read, 'success'], ['新しく保存した', k.write, 'warning'], ['キャッシュなし', k.uncached, 'error']].map(([l, v, col]) =>
              h(Box, { key: `in-${l}`, gap: 1 }, h(Box, { width: 20 }, h(Text, { dimColor: true }, l)), h(Text, { color: col }, ModCharts.text.bar(v / totalIn, 12)), h(Text, { tabular: true }, tok(v))))),
        h(Text, { key: 'eff', color: readRatio >= 0.8 ? 'success' : 'warning' }, `${readRatio >= 0.8 ? '✓' : '△'} 入力の ${Math.round(readRatio * 100)}% をキャッシュから読めています${readRatio >= 0.8 ? '（よく効いています）' : '（切れることが多いようです）'}`),

        // 3. ターンごとに見る
        heading('h2', 'ターンごとのヒット率'),
        ...(s.turns.length ? [
          desk
            ? h(Svg, { key: 'hits', source: ModCharts.svg.bars(s.turns.map(t => ({ label: t.at, value: Math.round(t.hit * 100), display: `${Math.round(t.hit * 100)}%`, color: t.hit < lowHit ? 'warning' : 'good' })), { width: 320, labelWidth: 48, max: 100 }), alt: `ターンごとのヒット率。最低は ${worst.at} の ${Math.round(worst.hit * 100)}%`, width: 320, isInteractive: true })
            : h(Box, { key: 'hits', flexDirection: 'column' }, ...s.turns.map(t => h(Box, { key: `h-${t.at}`, gap: 1 }, h(Text, { dimColor: true }, t.at), h(Text, { color: t.hit < lowHit ? 'warning' : 'success' }, ModCharts.text.bar(t.hit, 12)), h(Text, { tabular: true }, `${Math.round(t.hit * 100)}%`)))),
          worst.hit < lowHit ? note('worst', `${worst.at}「${worst.text}」はヒット率 ${Math.round(worst.hit * 100)}% で、5時間枠を +${worst.delta}% 使いました。`) : null,
        ] : [h(Text, { key: 'noturn', dimColor: true }, 'まだターンがありません')]),

        // 4. 切れた記録
        heading('h3', 'キャッシュが切れた記録'),
        ...(k.misses.length
          ? k.misses.map(m => h(Box, { key: `miss-${m.at}`, gap: 1 },
              h(Text, { dimColor: true, tabular: true }, m.at),
              h(Text, { wrap: 'truncate-end' }, CAUSE[m.cause] || m.cause),
              h(Box, { flexGrow: 1 }),
              h(Text, { dimColor: true, tabular: true }, `再読込 ${tok(m.tokens)}`)))
          : [h(Text, { key: 'nomiss', dimColor: true }, 'まだキャッシュは切れていません')]),
        note('hint', '席を外す前に、帯の ⏱ で残り時間を確認できます。'),
      ]
    }

    if (s.tab === 'context') {
      const x = s.context
      if (x.tokens == null) return empty('まだデータがありません。最初の応答のあとに、コンテキストの使用量と内訳が表示されます。')
      const ratio = x.tokens / x.window
      const toCompact = x.compactAt - x.tokens
      body = [
        c.meter({ key: 'm', label: 'コンテキスト', ratio, valueText: `${Math.round(ratio * 100)}%（${tok(x.tokens)} / ${tok(x.window)}）`, variant: 'ring' }),
        h(Text, { key: 'ac', color: toCompact < 20000 ? 'warning' : undefined }, `自動コンパクトまで あと ${tok(toCompact)} tokens`),
        heading('h1', '内訳（推定）'),
        desk
          ? h(Svg, { key: 'stk', source: ModCharts.svg.stack(x.parts, { width: 320, total: x.window, marker: x.compactAt / x.window, format: tok }), alt: `コンテキストの内訳。メッセージ ${tok(x.parts[4].value)}`, width: 320, isInteractive: true })
          : h(Box, { key: 'stk', flexDirection: 'column' }, ...x.parts.map(p => h(Box, { key: `p-${p.label}`, gap: 1 }, h(Box, { width: 12 }, h(Text, { dimColor: true }, p.label)), h(Text, { color: 'claude' }, ModCharts.text.bar(p.value / x.window, 14)), h(Text, { tabular: true }, tok(p.value))))),
        note('n1', desk ? '点線は自動コンパクトが始まる位置' : `自動コンパクトは ${tok(x.compactAt)} で始まります`),
        heading('h2', 'コンパクトの履歴'),
        ...(x.compactions.length
          ? x.compactions.map(k => h(Text, { key: `cp-${k.at}`, tabular: true }, `${k.at}  ${tok(k.before)} → ${tok(k.after)}（−${tok(k.before - k.after)}）`))
          : [h(Text, { key: 'nocp', dimColor: true }, 'このセッションではまだコンパクトしていません')]),
      ]
    }

    if (s.tab === 'turns') {
      if (!s.turns.length) return empty('まだターンがありません。ターンが終わるたびに、5時間枠の消費とトークン数が追加されます。')
      const max = Math.max(...s.turns.map(t => t.delta))
      body = [
        heading('h1', 'ターンごとの5時間枠の消費'),
        desk
          ? h(Svg, { key: 'bars', source: ModCharts.svg.bars(s.turns.map(t => ({ label: t.at, value: t.delta, display: `+${t.delta}%`, color: t.delta === max ? 'accent' : 'series1' })), { width: 320, labelWidth: 48 }), alt: `ターンごとの5時間枠の消費。最大 +${max}%`, width: 320, isInteractive: true })
          : h(Box, { key: 'bars', flexDirection: 'column' }, ...s.turns.map(t => h(Box, { key: `tb-${t.at}`, gap: 1 }, h(Text, { dimColor: true }, t.at), h(Text, { color: t.delta === max ? 'warning' : 'claude' }, ModCharts.text.bar(t.delta / max, 12)), h(Text, { tabular: true }, `+${t.delta}%`)))),
        heading('h2', '内訳'),
        ...s.turns.slice().reverse().map(t => h(Box, { key: `t-${t.at}`, flexDirection: 'column' },
          h(Box, { gap: 1 }, h(Text, { dimColor: true, tabular: true }, t.at), h(Text, { wrap: 'truncate-end', bold: t.delta === max }, t.text), h(Box, { flexGrow: 1 }), h(Text, { tabular: true, color: t.delta === max ? 'warning' : undefined }, `+${t.delta}%`)),
          h(Text, { dimColor: true, size: 'footnote', tabular: true }, `入力 ${tok(t.input)} ・出力 ${tok(t.output)} ・キャッシュ ${tok(t.cacheRead)} ・ヒット ${Math.round(t.hit * 100)}%`))),
        note('n1', '一番重いターンは、キャッシュのヒット率が低く入力が多い傾向があります'),
      ]
    }

    if (s.tab === 'agents') {
      if (!s.agents.length) return empty('このセッションではサブエージェントを使っていません。')
      const total = s.agents.reduce((a, g) => a + g.tokens, 0)
      body = [
        heading('h1', 'サブエージェント'),
        ...s.agents.map(g => h(Box, { key: `ag-${g.name}`, flexDirection: 'column', borderStyle: 'round', paddingX: 1 },
          h(Box, { gap: 1, alignItems: 'center' },
            h(Text, { color: g.running ? 'claude' : 'success', bold: true }, g.running ? '◐' : '✓'),
            h(Text, { bold: true }, g.name), h(Box, { flexGrow: 1 }),
            h(Text, { tabular: true }, `${tok(g.tokens)} tokens`)),
          h(Text, { dimColor: true, wrap: 'truncate-end' }, g.desc),
          h(Box, { gap: 1, alignItems: 'center' },
            desk
              ? h(Svg, { source: ModCharts.svg.sparkline(g.samples, { width: 120, height: 22, color: g.running ? 'accent' : 'series1' }), alt: `${g.name} のトークンの推移`, width: 120 })
              : h(Text, { color: 'claude' }, ModCharts.text.spark(g.samples)),
            h(Text, { dimColor: true, size: 'footnote', tabular: true }, `コンテキスト ${Math.round((g.tokens / g.window) * 100)}%`)))),
        note('n1', `エージェント合計 ${tok(total)} tokens。5時間枠はメインの会話と共有です。`),
      ]
    }

    if (s.tab === 'cost') {
      const k = s.cost
      const ratio = k.month / s.plan
      body = [
        h(Box, { key: 'big', gap: 1, alignItems: 'flex-end' }, h(Text, { bold: true, size: 'title', tabular: true }, usd(k.session)), h(Text, { dimColor: true }, 'このセッション（推定）')),
        h(Markdown, { key: 'tbl', text: ['| 期間 | API料金に換算 |', '| --- | --- |', `| 今日 | ${usd(k.today)} |`, `| 今週 | ${usd(k.week)} |`, `| 今月 | ${usd(k.month)} |`].join('\n') }),
        h(Select, { key: 'plan', label: 'プランの月額', value: String(s.plan), options: [{ value: '20', label: 'Pro（$20）' }, { value: '100', label: 'Max 5x（$100）' }, { value: '200', label: 'Max 20x（$200）' }], onSelect: v => ((c) => update($, modState, c.apply).then(() => { if (modStatus) $.ui.status(c.status()); for (const t of c.toasts()) $.ui.toast(t) }))(modChange({ plan: Number(v) })) }),
        k.month ? h(Text, { key: 'cmp', color: ratio >= 1 ? 'success' : undefined }, ratio >= 1 ? `✓ 今月はプラン料金の ${ratio.toFixed(1)} 倍分を使っています` : `今月はプラン料金の ${Math.round(ratio * 100)}% 分です`) : null,
        note('n1', 'API の定価で換算した推定値です。サブスクリプションでは、プランの範囲内の利用は請求されません。'),
      ]
    }

    return h(Box, { flexDirection: 'column', gap: 1 }, tabs, ...body)
  })
  // ── mock:sites ここまで ──
}

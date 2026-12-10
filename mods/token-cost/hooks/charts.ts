// @ts-nocheck
// kit/mod-charts.js から scripts/port-kit.mjs で生成。直すときはキットを直して作り直す。
/*
 * mod-charts.js — Claude Mod 用のグラフ部品。DOM を使わない純粋な関数だけで書いてある。
 *
 *   ModCharts.svg.*  : アプリ版（desktop）の <Svg source={...}> に渡す SVG 文字列を作る
 *   ModCharts.text.* : ターミナル版（と desktop の mono Box）で <Text> に入れる文字のグラフを作る
 *
 * 本物の Mod に移すときは `node scripts/port-kit.mjs <mod> charts` で mods/<mod>/hooks/charts.ts を作る。
 *
 * 色について
 * - フックには今のライト／ダークが渡されない。そこで SVG の <style> に両方の色を書き、
 *   `@media (prefers-color-scheme: dark)` で切り替える（アプリはアプリの配色をシーンに渡す）。
 * - 系列色は dataviz の検証済みパレット（順番どおりに使う）、状態色は good / warning / serious / critical、
 *   「増えるもの」には accent（Claude のオレンジ）。文字は系列色を着けず、本文色・補助色を使う。
 * - 色は名前（'series1'〜'series8' 'good' 'warning' 'serious' 'critical' 'accent' 'muted'）、
 *   '#rrggbb'（両モード共通）、['#light', '#dark'] のどれでも渡せる。
 *
 * 制約（Svg 要素）
 * - 131,072 文字まで（desktop は書き直すと長くなるので、目安 55,000 文字以下）。
 * - <script>・on〜属性・<image>・<foreignObject>・埋め込みフォント・CDATA は使わない。
 * - ツールチップ（<title>）と :hover は `isInteractive` を付けた Svg でだけ効く。
 */
  'use strict'

  const PALETTE = {
    series1: ['#257de0', '#338ced'], series2: ['#f47230', '#e76624'], series3: ['#00b894', '#00a888'], series4: ['#f2a600', '#d28e05'],
    series5: ['#ee7fac', '#e24d8b'], series6: ['#008a17', '#0aac23'], series7: ['#6a4ce2', '#9887ef'], series8: ['#ec4647', '#eb6263'],
    good: ['#0aac23', '#0aac23'], warning: ['#fbb315', '#fbb315'], serious: ['#f18a59', '#f18a59'], critical: ['#dc3c3d', '#dc3c3d'],
    accent: ['#d97757', '#d97757'], muted: ['#b9b7ae', '#5e5d58'],
    // 図の部品（アプリの面の色に合わせる）
    text: ['#1f1e1d', '#f5f4ef'], text2: ['#73726c', '#a6a39b'], grid: ['#ebe9e1', '#3b3a37'], axis: ['#c9c6bc', '#55534e'],
    track: ['#ebe9e1', '#3b3a37'], surface: ['#ffffff', '#30302e'],
  }
  const SERIES = ['series1', 'series2', 'series3', 'series4', 'series5', 'series6', 'series7', 'series8']
  const FONT = "system-ui,-apple-system,'Segoe UI','Hiragino Sans','Yu Gothic UI',sans-serif"

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const r1 = n => Math.round(n * 10) / 10
  const pair = c => (Array.isArray(c) ? c : PALETTE[c] || [c, c])
  const pct = v => `${Math.round(v * 100)}%`
  const compact = n => (Math.abs(n) >= 1e6 ? r1(n / 1e6) + 'M' : Math.abs(n) >= 1e4 ? r1(n / 1e3) + 'K' : Math.abs(n) >= 1000 ? n.toLocaleString('en-US') : String(r1(n)))

  /** ライト／ダーク両方の色をクラスにまとめる。 */
  function styles() {
    const used = []
    const idOf = (kind, c) => {
      const [l, d] = pair(c)
      let i = used.findIndex(u => u.kind === kind && u.l === l && u.d === d)
      if (i < 0) { used.push({ kind, l, d }); i = used.length - 1 }
      return `${kind}${i}`
    }
    return {
      fill: c => idOf('f', c),
      stroke: c => idOf('s', c),
      css(extra = '') {
        const rule = (u, v) => `.${u.kind}${used.indexOf(u)}{${u.kind === 'f' ? 'fill' : 'stroke'}:${v}}`
        const light = used.map(u => rule(u, u.l)).join('')
        const dark = used.filter(u => u.l !== u.d).map(u => rule(u, u.d)).join('')
        return `<style>text{font-family:${FONT};font-size:11px}.num{font-variant-numeric:tabular-nums}${light}${extra}${dark ? `@media (prefers-color-scheme: dark){${dark}}` : ''}</style>`
      },
    }
  }

  const svgOpen = (w, h, label) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label || '')}">`

  /** 端を丸めた横棒（基線側は角、データ側は半径 r）。 */
  function hbar(x, y, w, h, r) {
    if (w <= 0) return ''
    r = Math.min(r, h / 2, w)
    return `M${r1(x)} ${r1(y)}h${r1(w - r)}a${r} ${r} 0 0 1 ${r} ${r}v${r1(h - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${r}h${r1(-(w - r))}z`
  }
  /** 上端を丸めた縦棒。 */
  function vbar(x, y, w, h, r) {
    if (h <= 0) return ''
    r = Math.min(r, w / 2, h)
    return `M${r1(x)} ${r1(y + h)}v${r1(-(h - r))}a${r} ${r} 0 0 1 ${r} ${-r}h${r1(w - 2 * r)}a${r} ${r} 0 0 1 ${r} ${r}v${r1(h - r)}z`
  }
  function niceTicks(max, count = 4) {
    if (max <= 0) return [0, 1]
    const raw = max / count
    const mag = Math.pow(10, Math.floor(Math.log10(raw)))
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw)
    const ticks = []
    for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(r1(v))
    if (ticks[ticks.length - 1] < max) ticks.push(r1(ticks[ticks.length - 1] + step))
    return ticks
  }
  function arc(cx, cy, r, a0, a1) {
    const p = a => [r1(cx + r * Math.cos(a)), r1(cy + r * Math.sin(a))]
    const [x0, y0] = p(a0), [x1, y1] = p(a1)
    return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`
  }
  function legendRow(st, items, x, y, maxWidth) {
    let out = '', cx = x, cy = y
    for (const it of items) {
      const w = 14 + String(it.label).length * 6.6 + (it.value !== undefined ? String(it.value).length * 6.6 + 6 : 0) + 14
      if (cx + w > x + maxWidth && cx > x) { cx = x; cy += 16 }
      out += `<circle cx="${cx + 4}" cy="${cy - 4}" r="4" class="${st.fill(it.color)}"/><text x="${cx + 12}" y="${cy}" class="${st.fill('text2')}">${esc(it.label)}${it.value !== undefined ? `<tspan class="${st.fill('text')} num" dx="5">${esc(it.value)}</tspan>` : ''}</text>`
      cx += w
    }
    return { svg: out, bottom: cy }
  }

  // ───────────────────────── アプリ版: SVG ─────────────────────────

  const svg = {
    /** スパークライン。最後の点にドット。 */
    sparkline(values, o = {}) {
      const w = o.width || 120, h = o.height || 28, color = o.color || 'accent'
      const st = styles()
      const min = o.min !== undefined ? o.min : Math.min(...values), max = o.max !== undefined ? o.max : Math.max(...values)
      const pad = 4
      const x = i => pad + (i * (w - pad * 2)) / Math.max(1, values.length - 1)
      const y = v => h - pad - ((v - min) / (max - min || 1)) * (h - pad * 2)
      const pts = values.map((v, i) => `${r1(x(i))} ${r1(y(v))}`)
      const line = `M${pts.join('L')}`
      const area = o.area === false ? '' : `<path d="${line}L${r1(x(values.length - 1))} ${h - pad}L${pad} ${h - pad}Z" class="${st.fill(color)}" opacity=".12"/>`
      const last = values.length - 1
      const body = `${area}<path d="${line}" fill="none" class="${st.stroke(color)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${r1(x(last))}" cy="${r1(y(values[last]))}" r="3.5" class="${st.fill(color)} ${st.stroke('surface')}" stroke-width="2"/>`
      return svgOpen(w, h, o.label || 'trend') + st.css() + body + '</svg>'
    },

    /** 折れ線（複数系列可）。series: [{ name, values, color? }]、x: ラベルの配列。 */
    line(series, o = {}) {
      const w = o.width || 320, h = o.height || 160
      const st = styles()
      const fmt = o.format || compact
      const showLegend = series.length > 1 && o.legend !== false
      const top = showLegend ? 22 : 8, left = o.left || 34, right = 10, bottom = (o.x && o.x.length) ? 20 : 8
      const all = series.flatMap(s => s.values)
      const ticks = niceTicks(o.max !== undefined ? o.max : Math.max(...all), o.ticks || 4)
      const max = ticks[ticks.length - 1]
      const n = Math.max(...series.map(s => s.values.length))
      const pw = w - left - right, ph = h - top - bottom
      const X = i => left + (i * pw) / Math.max(1, n - 1)
      const Y = v => top + ph - (v / max) * ph
      let body = ''
      for (const t of ticks) body += `<line x1="${left}" x2="${w - right}" y1="${r1(Y(t))}" y2="${r1(Y(t))}" class="${st.stroke(t === 0 ? 'axis' : 'grid')}" stroke-width="1"/><text x="${left - 6}" y="${r1(Y(t)) + 3.5}" text-anchor="end" class="${st.fill('text2')} num">${esc(fmt(t))}</text>`
      if (o.x) {
        const every = Math.ceil(o.x.length / Math.max(1, Math.floor(pw / 44)))
        o.x.forEach((lab, i) => { if (i % every === 0 || i === o.x.length - 1) body += `<text x="${r1(X(i))}" y="${h - 5}" text-anchor="middle" class="${st.fill('text2')}">${esc(lab)}</text>` })
      }
      series.forEach((s, k) => {
        const c = s.color || SERIES[k]
        const d = 'M' + s.values.map((v, i) => `${r1(X(i))} ${r1(Y(v))}`).join('L')
        if (series.length === 1 && o.area !== false) body += `<path d="${d}L${r1(X(s.values.length - 1))} ${top + ph}L${left} ${top + ph}Z" class="${st.fill(c)}" opacity=".1"/>`
        body += `<path d="${d}" fill="none" class="${st.stroke(c)}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`
        const li = s.values.length - 1
        body += `<circle cx="${r1(X(li))}" cy="${r1(Y(s.values[li]))}" r="4" class="${st.fill(c)} ${st.stroke('surface')}" stroke-width="2"/>`
      })
      // ホバー: 列ごとの当たり判定に縦線と <title>（isInteractive のときだけ効く）
      if (o.tooltips !== false) {
        for (let i = 0; i < n; i++) {
          const x0 = i === 0 ? left : (X(i - 1) + X(i)) / 2, x1 = i === n - 1 ? w - right : (X(i) + X(i + 1)) / 2
          const tip = [(o.x && o.x[i]) || `#${i + 1}`].concat(series.map(s => `${s.name}: ${fmt(s.values[i])}`)).join('\n')
          body += `<g class="col"><rect x="${r1(x0)}" y="${top}" width="${r1(x1 - x0)}" height="${ph}" fill="transparent"/><line x1="${r1(X(i))}" x2="${r1(X(i))}" y1="${top}" y2="${top + ph}" class="xh ${st.stroke('axis')}" stroke-width="1"/><title>${esc(tip)}</title></g>`
        }
      }
      if (showLegend) body += legendRow(st, series.map((s, k) => ({ label: s.name, color: s.color || SERIES[k] })), left, 12, pw).svg
      return svgOpen(w, h, o.label || series.map(s => s.name).join(', ')) + st.css('.xh{opacity:0}.col:hover .xh{opacity:1}') + body + '</svg>'
    },

    /** 横棒。items: [{ label, value, color? }]。値は棒の先に書く。 */
    bars(items, o = {}) {
      const w = o.width || 320
      const row = o.row || 24, thick = Math.min(o.thickness || 12, 24)
      const labelW = o.labelWidth || 76, valueW = 44
      const h = items.length * row + 4
      const st = styles()
      const fmt = o.format || compact
      const max = o.max !== undefined ? o.max : Math.max(...items.map(i => i.value))
      const pw = w - labelW - valueW
      let body = ''
      items.forEach((it, i) => {
        const y = i * row + (row - thick) / 2 + 2
        const bw = max ? (it.value / max) * pw : 0
        body += `<g class="bar"><text x="${labelW - 8}" y="${y + thick / 2 + 4}" text-anchor="end" class="${st.fill('text2')}">${esc(it.label)}</text>`
        body += `<rect x="${labelW}" y="${y}" width="${pw}" height="${thick}" rx="4" class="${st.fill('track')}" opacity=".6"/>`
        body += `<path d="${hbar(labelW, y, bw, thick, 4)}" class="${st.fill(it.color || o.color || 'series1')}"/>`
        body += `<text x="${labelW + bw + 6}" y="${y + thick / 2 + 4}" class="${st.fill('text')} num">${esc(it.display !== undefined ? it.display : fmt(it.value))}</text>`
        body += `<title>${esc(`${it.label}: ${it.display !== undefined ? it.display : fmt(it.value)}`)}</title></g>`
      })
      return svgOpen(w, h, o.label || 'bars') + st.css('.bar:hover path{opacity:.85}') + body + '</svg>'
    },

    /** 縦棒（時系列のカウントなど）。values と x ラベル。最後の 1 本だけ強調色にできる（highlightLast）。 */
    columns(values, o = {}) {
      const w = o.width || 320, h = o.height || 120
      const st = styles()
      const fmt = o.format || compact
      const left = o.left || 30, bottom = o.x ? 18 : 6, top = 8, right = 4
      const ticks = niceTicks(o.max !== undefined ? o.max : Math.max(...values), 3)
      const max = ticks[ticks.length - 1]
      const pw = w - left - right, ph = h - top - bottom
      const band = pw / values.length
      const bw = Math.min(24, Math.max(2, band - 2))
      let body = ''
      for (const t of ticks) { const y = r1(top + ph - (t / max) * ph); body += `<line x1="${left}" x2="${w - right}" y1="${y}" y2="${y}" class="${st.stroke(t === 0 ? 'axis' : 'grid')}" stroke-width="1"/><text x="${left - 6}" y="${y + 3.5}" text-anchor="end" class="${st.fill('text2')} num">${esc(fmt(t))}</text>` }
      values.forEach((v, i) => {
        const bh = (v / max) * ph
        const x = left + i * band + (band - bw) / 2
        const c = o.highlightLast && i === values.length - 1 ? (o.highlight || 'accent') : (o.color || 'series1')
        body += `<g class="bar"><path d="${vbar(x, top + ph - bh, bw, bh, Math.min(4, bw / 2))}" class="${st.fill(c)}"/><rect x="${r1(left + i * band)}" y="${top}" width="${r1(band)}" height="${ph}" fill="transparent"/><title>${esc(`${o.x ? o.x[i] : `#${i + 1}`}: ${fmt(v)}`)}</title></g>`
      })
      if (o.x) {
        const every = Math.ceil(values.length / Math.max(1, Math.floor(pw / 40)))
        o.x.forEach((lab, i) => { if (i % every === 0) body += `<text x="${r1(left + i * band + band / 2)}" y="${h - 4}" text-anchor="middle" class="${st.fill('text2')}">${esc(lab)}</text>` })
      }
      return svgOpen(w, h, o.label || 'columns') + st.css('.bar:hover path{opacity:.8}') + body + '</svg>'
    },

    /** 積み上げ 1 本（全体の内訳）。parts: [{ label, value, color? }]。区切りは 2px の隙間。凡例つき。 */
    stack(parts, o = {}) {
      const w = o.width || 320, bh = o.thickness || 12
      const st = styles()
      const total = o.total !== undefined ? o.total : parts.reduce((a, p) => a + p.value, 0)
      const gap = 2
      let x = 0, body = ''
      const used = parts.reduce((a, p) => a + p.value, 0)
      body += `<clipPath id="r"><rect x="0" y="0" width="${w}" height="${bh}" rx="4"/></clipPath><g clip-path="url(#r)">`
      if (used < total) body += `<rect x="0" y="0" width="${w}" height="${bh}" class="${st.fill('track')}"/>`
      parts.forEach((p, i) => {
        const sw = (p.value / total) * w
        const drawW = Math.max(0, sw - (i < parts.length - 1 || used < total ? gap : 0))
        body += `<g class="seg"><rect x="${r1(x)}" y="0" width="${r1(drawW)}" height="${bh}" class="${st.fill(p.color || SERIES[i])}"/><title>${esc(`${p.label}: ${o.format ? o.format(p.value) : pct(p.value / total)}`)}</title></g>`
        x += sw
      })
      body += '</g>'
      if (o.marker !== undefined) { const mx = r1(o.marker * w); body += `<line x1="${mx}" x2="${mx}" y1="-3" y2="${bh + 3}" class="${st.stroke('text2')}" stroke-width="1.5" stroke-dasharray="2 2"/>` }
      let h = bh + 4
      if (o.legend !== false) {
        const lg = legendRow(st, parts.map((p, i) => ({ label: p.label, value: o.format ? o.format(p.value) : pct(p.value / total), color: p.color || SERIES[i] })), 0, bh + 18, w)
        body += lg.svg
        h = lg.bottom + 6
      }
      // 目印の線が上下にはみ出せるよう 4px 下げて描く
      return svgOpen(w, h + 4, o.label || parts.map(p => p.label).join(', ')) + st.css('.seg:hover rect{opacity:.85}') + `<g transform="translate(0 4)">${body}</g></svg>`
    },

    /** ドーナツ（構成比）。中央に値と見出し。 */
    donut(parts, o = {}) {
      const size = o.size || 120, t = o.thickness || 14
      const st = styles()
      const total = parts.reduce((a, p) => a + p.value, 0) || 1
      const c = size / 2, r = c - t / 2 - 1
      const gapA = parts.length > 1 ? 2 / r : 0
      let a = -Math.PI / 2, body = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" class="${st.stroke('track')}" stroke-width="${t}"/>`
      parts.forEach((p, i) => {
        const span = (p.value / total) * Math.PI * 2
        if (span > gapA) body += `<g class="seg"><path d="${arc(c, c, r, a + gapA / 2, a + span - gapA / 2)}" fill="none" class="${st.stroke(p.color || SERIES[i])}" stroke-width="${t}"/><title>${esc(`${p.label}: ${pct(p.value / total)}`)}</title></g>`
        a += span
      })
      if (o.value !== undefined) body += `<text x="${c}" y="${c + (o.caption ? 2 : 6)}" text-anchor="middle" class="${st.fill('text')} num" style="font-size:${Math.round(size / 6)}px;font-weight:600">${esc(o.value)}</text>`
      if (o.caption) body += `<text x="${c}" y="${c + 16}" text-anchor="middle" class="${st.fill('text2')}">${esc(o.caption)}</text>`
      return svgOpen(size, size, o.label || parts.map(p => p.label).join(', ')) + st.css('.seg:hover path{opacity:.85}') + body + '</svg>'
    },

    /** リング（1 つの割合）。thresholds を渡すと色がしきい値で変わる（good → warning → critical）。 */
    ring(ratio, o = {}) {
      const size = o.size || 64, t = o.thickness || 7
      const st = styles()
      const color = o.color || severity(ratio, o.thresholds)
      const c = size / 2, r = c - t / 2 - 1
      const v = Math.max(0, Math.min(1, ratio))
      let body = `<circle cx="${c}" cy="${c}" r="${r}" fill="none" class="${st.stroke('track')}" stroke-width="${t}"/>`
      if (v >= 0.999) body += `<circle cx="${c}" cy="${c}" r="${r}" fill="none" class="${st.stroke(color)}" stroke-width="${t}"/>`
      else if (v > 0) body += `<path d="${arc(c, c, r, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2)}" fill="none" class="${st.stroke(color)}" stroke-width="${t}" stroke-linecap="round"/>`
      if (o.value !== false) body += `<text x="${c}" y="${c + Math.round(size / 14)}" text-anchor="middle" class="${st.fill('text')} num" style="font-size:${Math.round(size / 4.2)}px;font-weight:600">${esc(o.value !== undefined ? o.value : pct(v))}</text>`
      return svgOpen(size, size, o.label || pct(v)) + st.css() + body + '</svg>'
    },

    /** 円グラフ（1 つの割合を塗りつぶしの扇形で）。marker は 0〜1 の目印の半径線。 */
    pie(ratio, o = {}) {
      const size = o.size || 16
      const st = styles()
      const color = o.color || severity(ratio, o.thresholds)
      const c = size / 2, r = c - 1
      const v = Math.max(0, Math.min(1, ratio))
      const A = p => -Math.PI / 2 + p * Math.PI * 2
      const P = a => `${r1(c + r * Math.cos(a))} ${r1(c + r * Math.sin(a))}`
      let body = `<circle cx="${c}" cy="${c}" r="${r}" class="${st.fill('track')}"/>`
      if (v >= 0.999) body += `<circle cx="${c}" cy="${c}" r="${r}" class="${st.fill(color)}"/>`
      else if (v > 0) body += `<path d="M${c} ${c}L${P(A(0))}A${r} ${r} 0 ${v > 0.5 ? 1 : 0} 1 ${P(A(v))}Z" class="${st.fill(color)}"/>`
      if (o.marker !== undefined) body += `<path d="M${c} ${c}L${P(A(Math.max(0, Math.min(1, o.marker))))}" class="${st.stroke('text')}" stroke-width="1.5" stroke-linecap="round"/>`
      return svgOpen(size, size, o.label || pct(v)) + st.css() + body + '</svg>'
    },

    /** 半円のゲージ。しきい値の帯を薄く、値の弧を状態色で。 */
    gauge(ratio, o = {}) {
      const w = o.width || 160, t = o.thickness || 12
      const st = styles()
      const th = o.thresholds || [0.7, 0.9]
      const c = w / 2, r = c - t / 2 - 2, h = Math.round(c + 18)
      const v = Math.max(0, Math.min(1, ratio))
      const A = p => Math.PI + p * Math.PI
      let body = ''
      const zones = [[0, th[0], 'good'], [th[0], th[1], 'warning'], [th[1], 1, 'critical']]
      for (const [a0, a1, col] of zones) body += `<path d="${arc(c, c, r, A(a0) + 0.01, A(a1) - 0.01)}" fill="none" class="${st.stroke(col)}" stroke-width="${t}" opacity=".18"/>`
      if (v > 0) body += `<path d="${arc(c, c, r, A(0), A(v))}" fill="none" class="${st.stroke(o.color || severity(v, th))}" stroke-width="${t}" stroke-linecap="round"/>`
      body += `<text x="${c}" y="${c - 4}" text-anchor="middle" class="${st.fill('text')} num" style="font-size:${Math.round(w / 7)}px;font-weight:600">${esc(o.value !== undefined ? o.value : pct(v))}</text>`
      if (o.caption) body += `<text x="${c}" y="${c + 13}" text-anchor="middle" class="${st.fill('text2')}">${esc(o.caption)}</text>`
      return svgOpen(w, h, o.label || pct(v)) + st.css() + body + '</svg>'
    },

    /** ヒートマップ（例: 曜日 × 時間の活動）。grid[row][col] は 0〜1。濃さは 1 色の不透明度の 5 段階。 */
    heatmap(grid, o = {}) {
      const cell = o.cell || 11, gap = o.gap || 2
      const st = styles()
      const left = o.rows ? (o.labelWidth || 22) : 0, top = o.cols ? 14 : 0
      const nr = grid.length, nc = Math.max(...grid.map(r => r.length))
      const w = left + nc * (cell + gap), h = top + nr * (cell + gap)
      const color = o.color || 'series1'
      const steps = [0.18, 0.38, 0.6, 0.8, 1]
      let body = ''
      grid.forEach((row, y) => {
        if (o.rows && o.rows[y]) body += `<text x="${left - 5}" y="${top + y * (cell + gap) + cell - 2}" text-anchor="end" class="${st.fill('text2')}" style="font-size:9px">${esc(o.rows[y])}</text>`
        row.forEach((v, x) => {
          const k = v <= 0 ? -1 : Math.min(4, Math.floor(v * 5))
          const cls = k < 0 ? st.fill('track') : st.fill(color)
          body += `<rect x="${left + x * (cell + gap)}" y="${top + y * (cell + gap)}" width="${cell}" height="${cell}" rx="2" class="${cls}"${k < 0 ? '' : ` opacity="${steps[k]}"`}><title>${esc(`${o.rows ? o.rows[y] + ' ' : ''}${o.cols ? o.cols[x] : x}: ${o.format ? o.format(v) : pct(v)}`)}</title></rect>`
        })
      })
      if (o.cols) o.cols.forEach((lab, x) => { if (lab) body += `<text x="${left + x * (cell + gap)}" y="9" class="${st.fill('text2')}" style="font-size:9px">${esc(lab)}</text>` })
      return svgOpen(w, h, o.label || 'heatmap') + st.css() + body + '</svg>'
    },
  }

  function severity(v, th) {
    const [a, b] = th || [0.7, 0.9]
    return v >= b ? 'critical' : v >= a ? 'warning' : 'good'
  }

  // ───────────────────────── ターミナル版: 文字のグラフ ─────────────────────────

  const BLOCKS = '▁▂▃▄▅▆▇█'
  const PARTIAL = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']

  const text = {
    /** ▁▂▃▅▇ のスパークライン（1 行）。 */
    spark(values, o = {}) {
      const min = o.min !== undefined ? o.min : Math.min(...values), max = o.max !== undefined ? o.max : Math.max(...values)
      return values.map(v => BLOCKS[Math.max(0, Math.min(7, Math.round(((v - min) / (max - min || 1)) * 7)))]).join('')
    },
    /** 横棒（1/8 セル刻み）。track: true で残りを ░ で埋める。 */
    bar(ratio, width = 20, o = {}) {
      const v = Math.max(0, Math.min(1, ratio)) * width
      const full = Math.floor(v), part = PARTIAL[Math.round((v - full) * 8)] || ''
      const used = full + (part ? 1 : 0)
      return '█'.repeat(full) + part + (o.track === false ? ' '.repeat(width - used) : '░'.repeat(Math.max(0, width - used)))
    },
    /** 縦棒の列（height 行の文字列の配列、上から）。 */
    columns(values, height = 4, o = {}) {
      const max = o.max !== undefined ? o.max : Math.max(...values) || 1
      const rows = []
      for (let r = height - 1; r >= 0; r--) {
        rows.push(values.map(v => {
          const level = (v / max) * height - r
          return level >= 1 ? '█' : level <= 0 ? ' ' : BLOCKS[Math.max(0, Math.round(level * 8) - 1)]
        }).join(''))
      }
      return rows
    },
    /** 点字の折れ線（1 文字 = 横 2 × 縦 4 点）。width 文字 × height 行の文字列の配列。 */
    braille(values, width = 20, height = 3, o = {}) {
      const min = o.min !== undefined ? o.min : Math.min(...values), max = o.max !== undefined ? o.max : Math.max(...values)
      const W = width * 2, H = height * 4
      const grid = Array.from({ length: H }, () => new Array(W).fill(false))
      const yOf = v => H - 1 - Math.round(((v - min) / (max - min || 1)) * (H - 1))
      let prev = null
      for (let x = 0; x < W; x++) {
        const t = (x / (W - 1)) * (values.length - 1)
        const i = Math.floor(t), f = t - i
        const v = values[i] + ((values[i + 1] !== undefined ? values[i + 1] : values[i]) - values[i]) * f
        const y = yOf(v)
        const from = prev === null ? y : prev
        for (let yy = Math.min(from, y); yy <= Math.max(from, y); yy++) grid[yy][x] = true
        prev = y
      }
      const bits = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]]
      const rows = []
      for (let r = 0; r < height; r++) {
        let line = ''
        for (let c = 0; c < width; c++) {
          let code = 0x2800
          for (let dy = 0; dy < 4; dy++) for (let dx = 0; dx < 2; dx++) if (grid[r * 4 + dy][c * 2 + dx]) code |= bits[dy][dx]
          line += String.fromCharCode(code)
        }
        rows.push(line)
      }
      return rows
    },
    /** ヒートマップを ·░▒▓█ で（行の文字列の配列）。 */
    heat(grid) {
      const ch = ' ░▒▓█'
      return grid.map(row => row.map(v => (v <= 0 ? '·' : ch[Math.max(1, Math.min(4, Math.ceil(v * 4)))])).join(''))
    },
    /** 割合を ○◔◑◕● の 1 文字で。 */
    pie(ratio) { return '○◔◑◕●'[Math.max(0, Math.min(4, Math.round(ratio * 4)))] },
  }

export const charts: any = { svg, text, palette: PALETTE, series: SERIES, severity, compact }

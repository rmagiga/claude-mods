/*
 * mod-components.js — Claude Mod 用の表示部品（Card / Badge / Meter / Tooltip / Tabs）。
 * DOM も $ も使わない純粋な関数。アプリ版とターミナル版の描き分けも部品の中に持つ。
 *
 *   const c = ModComponents.create({ h, ui: $.ui.resolve(e), surface: e.surface, charts: ModCharts })
 *   return h(Box, {}, c.tabs({...}), c.card({...}), c.meter({...}))
 *
 * 本物の Mod に移すときは、このファイルを mods/<mod>/hooks/components.ts にコピーし、
 * 最後の `root.ModComponents = …` を `export const components = …` に書き換える。
 * charts を使う部品（meter の ring）は mod-charts.js を hooks/charts.ts に置いて渡す。
 * Mod どうしは import できないので、直したときは使っている Mod にコピーし直す。
 *
 * バージョン: 2026-12-09（Claude Code 2.1.335 の型定義で確認）
 *
 * 部品に入れてある落とし穴の対策
 * - tooltip: hover は key 付きの Box の上にポインタがあるときだけ効く。見えない Box には乗らないので key は外側に付ける。
 * - badge: ターミナルの枠は 3 行になるので、背景色の文字にする。
 * - 色はテーマキーだけ（accent など無い名前は黙って色が付かない）。
 * - 数値の寸法はセル数、Svg の寸法は CSS ピクセル。
 */
;(function (root) {
  'use strict'

  // 面の色のテーマキーはないので、半透明の色を使う（両モードに馴染む）
  const SOFT = '#8881'
  // ツールチップ・メニューは両モードとも暗い面に明るい文字
  const TIP_BG = '#2b2b29'
  const TIP_FG = '#f5f4ef'
  const SEVERITY_COLOR = { good: 'success', warning: 'warning', critical: 'error' }

  function create({ h, ui, surface, charts }) {
    const desk = surface !== 'terminal'
    const { Box, Text, Button, Progress, Svg } = ui

    /** バッジ・チップ。tone はテーマキー（success / error / warning / claude / suggestion / subtle）。 */
    function badge({ text, tone = 'subtle', key }) {
      return desk
        ? h(Box, { key: key || `badge-${text}`, borderStyle: 'round', borderColor: tone, paddingX: 1 }, h(Text, { color: tone, size: 'footnote' }, text))
        : h(Text, { key: key || `badge-${text}`, backgroundColor: tone, color: 'inverseText' }, ` ${text} `)
    }

    /**
     * カード。title・badge・text・actions を縦に並べる。
     * tone を付けると枠の色が変わる（注意・エラーのとき）。shadow はアプリ版だけ。
     * actions: [{ key, label, primary?, onPress }]（widget には置かない）
     */
    function card({ key, title, badge: b, text, tone, actions, shadow = false, children }) {
      const inner = h(Box, { key, borderStyle: 'round', borderColor: tone, backgroundColor: desk && shadow ? SOFT : undefined, paddingX: 1, paddingY: desk ? 'sm' : 0, flexDirection: 'column', flexGrow: 1, gap: desk ? 'xs' : 0 },
        title || b ? h(Box, { justifyContent: 'space-between', gap: 1 },
          h(Text, { bold: true, wrap: 'truncate-end' }, title || ''), b ? badge(b) : null) : null,
        text ? h(Text, { dimColor: true }, text) : null,
        ...(children || []),
        actions && actions.length ? h(Box, { gap: 1, justifyContent: 'flex-end' },
          ...actions.map(a => h(Button, { key: a.key, variant: a.primary ? 'primary' : undefined, dimColor: !a.primary, onPress: a.onPress }, a.label))) : null)
      if (!(desk && shadow)) return inner
      // 影: blur の Box を下に重ねる（アプリ版のみ。blur は 1 ツリー 4 個まで）
      return h(Box, { minHeight: 4 },
        h(Box, { position: 'absolute', top: 0.5, left: 0.8, right: -0.8, bottom: -0.5, blur: 1.2, backgroundColor: '#0004' }),
        inner)
    }

    /**
     * メーター。ratio は 0〜1。しきい値（既定 70% / 90%）で success / warning / error に変わる。
     * variant: 'bar'（既定。両サーフェスで Progress）/ 'ring'（アプリ版は Svg の輪、ターミナル版は文字の棒）
     */
    function meter({ key, label, ratio, valueText, thresholds = [0.7, 0.9], variant = 'bar', width = 20 }) {
      const sev = charts ? charts.severity(ratio, thresholds) : ratio >= thresholds[1] ? 'critical' : ratio >= thresholds[0] ? 'warning' : 'good'
      const color = SEVERITY_COLOR[sev]
      const text = valueText || `${Math.round(ratio * 100)}%`
      // 状態は色だけに頼らず、記号と言葉も添える
      const mark = sev === 'critical' ? '✗' : sev === 'warning' ? '△' : '●'
      if (variant === 'ring' && desk && charts) {
        return h(Box, { key, gap: 1, alignItems: 'center' },
          h(Svg, { source: charts.svg.ring(ratio, { size: 44, thickness: 5, thresholds, value: false }), alt: `${label} ${text}`, width: 44, height: 44 }),
          h(Box, { flexDirection: 'column' },
            h(Text, { dimColor: true, size: 'caption' }, label),
            h(Text, { size: 'heading', bold: !desk, tabular: true }, text),
            h(Text, { color, size: 'footnote' }, `${mark} ${sev === 'good' ? '余裕あり' : sev === 'warning' ? '注意' : '上限が近い'}`)))
      }
      if (variant === 'ring' && charts) {
        return h(Box, { key, gap: 1 },
          h(Text, { dimColor: true }, label),
          h(Text, { color }, charts.text.bar(ratio, width)),
          h(Text, { color, bold: true }, `${text} ${mark}`))
      }
      return h(Progress, { key, label, value: Math.round(ratio * 100), max: 100, valueText: `${text} ${mark}`, color })
    }

    /**
     * ツールチップ。trigger の文字にポインタを乗せると lines が出る（アプリ版）。
     * ターミナル版は hover が届かないので、最初の 1 行を trigger の横に補助色で出す。
     * key は外側の Box に付く（見えない Box にはポインタが乗らないため）。
     */
    function tooltip({ key, trigger, lines, dx = 2 }) {
      if (!desk) {
        return h(Box, { key, gap: 1 }, h(Text, {}, trigger), h(Text, { dimColor: true }, `— ${lines[0]}`))
      }
      return h(Box, { key, paddingBottom: 1 + lines.length },
        h(Text, {}, trigger),
        h(Box, { position: 'absolute', top: 1, left: dx, display: 'none', hover: { display: 'flex' }, backgroundColor: TIP_BG, paddingX: 1, flexDirection: 'column' },
          ...lines.map((l, i) => h(Text, { key: `tip-${i}`, color: TIP_FG, bold: i === 0, dimColor: i > 0 }, l))))
    }

    /**
     * タブ（セグメント）。選ばれたものだけ primary。1〜9 のホットキー付き。
     * items: [{ id, label }]、value: 選択中の id、onSelect(id)
     */
    function tabs({ prefix = 'tab', items, value, onSelect }) {
      return h(Box, { gap: 1, flexWrap: 'wrap' },
        ...items.map((it, i) => h(Button, { key: `${prefix}-${it.id}`, variant: value === it.id ? 'primary' : undefined, hotkey: i < 9 ? String(i + 1) : undefined, onPress: () => onSelect(it.id) }, it.label)))
    }

    return { badge, card, meter, tooltip, tabs, SOFT, TIP_BG, TIP_FG }
  }

  root.ModComponents = { create }
})(typeof window !== 'undefined' ? window : globalThis)

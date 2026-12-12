/*
 * mod-mock.js — Claude Mod の表示モックを「Mod で表現できる範囲」だけで組むためのキット。
 *
 * - 本物の Mod と同じ形 `($, e, next)` のフックと `h(Box, props, ...children)` でツリーを書く。
 *   （JSX はこの h 呼び出しにコンパイルされるので、実装時はほぼそのまま register.tsx に移せる）
 * - `$.ui.resolve(e)` はサーフェスごとの要素テーブルを返す。そのサーフェスにない要素や
 *   存在しない prop・値を使うと検証パネルに出る（エンジンならフックがスキップされるもの）。
 * - 要素・props・テーマキーの範囲は mod-spec.js（型定義から scripts/gen-kit-spec.mjs で生成）を使う。
 *   ここにあるのは、型定義に書かれていないこと（サイトとサーフェスの対応・説明文だけの制約）と描き方。
 *   ビルドが上がったら mod-spec.js を作り直し、差分に合わせてこのファイルと reference.md を直す。
 *
 * 依存なし。file:// で開いても、Artifact として公開しても動く。
 */
;(function () {
  'use strict'

  const SPEC = window.ModSpec
  if (!SPEC) throw new Error('mod-spec.js が読み込まれていません。mod-mock.js より前に <script src="mod-spec.js"></script> を書きます')

  // ───────────────────────────── 範囲の定義（mod-spec.js ＋ 型にない制約） ─────────────────────────────

  const SURFACES = ['desktop', 'terminal']
  const SURFACE_LABEL = { desktop: 'アプリ版', terminal: 'ターミナル版' }

  /** サーフェスごとに `$.ui.resolve(e)` が返す要素。Shader は Backdrop 専用なので扱わない。 */
  const ELEMENTS = {}
  for (const s of SURFACES) ELEMENTS[s] = SPEC.elements[s].filter(n => n !== 'Shader')
  /** Client モジュールが描けるツリーの要素（型定義 ClientElements）。 */
  const CLIENT_ELEMENTS = ['Box', 'Text', 'Button', 'Link', 'Input', 'Select', 'Code', 'Markdown']
  const ALL_ELEMENTS = [...new Set(SURFACES.flatMap(s => SPEC.elements[s]))]

  /** 描画サイトとサーフェス。terminalFullscreen は「ターミナルのフルスクリーン時だけ」。 */
  const SITES = {
    Pane: { desktop: true, terminal: true, note: '$.ui.open({ id, title }) で開き { component: "Pane", requestId: id } で描く' },
    AbovePrompt: { desktop: true, terminal: true, note: 'プロンプトの上の帯。Mod ごとに 1 行' },
    BesidePrompt: { desktop: true, terminal: 'fullscreen', note: 'プロンプトの右。Box / Text / Client のみ（ターミナルは Image も）、hover 不可' },
    StatusLine: { desktop: false, terminal: true, note: 'プロンプト下のステータス行（e.props.text）' },
    Placed: { desktop: false, terminal: true, note: '$.ui.place({ id }) でトランスクリプト末尾に残す行' },
    ContextMenu: { desktop: true, terminal: false, note: '右クリックメニュー。Button / Link を返す（2 つ以上は Box にまとめる。配列は不可）' },
    ToolUse: { desktop: true, terminal: true, note: 'ツール行。await next(e) を含めて元の行を残す' },
    UserMessage: { desktop: true, terminal: true, note: 'ユーザーの行' },
    AssistantMessage: { desktop: true, terminal: true, note: 'アシスタントの行' },
    Spinner: { desktop: true, terminal: true, note: '処理中の表示' },
  }

  const SPACE_TOKENS = { xs: 0.5, sm: 1, md: 2, lg: 3, xl: 4 }
  const BORDER_STYLES = ['single', 'double', 'round', 'bold', 'classic', 'arrow', 'dashed', 'quote']
  const THEME_KEYS = SPEC.themeKeys

  // 型では string などとしか書かれていないものを、説明文に合わせて細かく検査する
  const REFINE = { Box: { borderStyle: 'border' }, Button: { hotkey: 'hotkey' }, Select: { options: 'options' } }
  // key は JSX としてどの要素にも書ける（型にない要素ではエンジンが捨てる）
  const PROPS = {}
  for (const name of Object.keys(SPEC.props)) PROPS[name] = Object.assign({ key: 'str' }, SPEC.props[name], REFINE[name])
  const BOX_HOVER = Object.assign({}, SPEC.hover.Box, REFINE.Box)
  const TEXT_HOVER = SPEC.hover.Text
  const REQUIRED = SPEC.required
  /** 子を持てない要素（Link と Button は文字の子を持てる）。 */
  const LEAVES = ['Input', 'Select', 'Code', 'Markdown', 'Progress', 'Svg', 'Raster', 'Image', 'Client']

  // テーマキーの近似色（ユーザーのテーマに追従する本物とは違う。目安）
  const PALETTE = {
    dark: { text: '#ffffff', inverseText: '#000000', inactive: '#999999', subtle: '#6b6b6b', suggestion: '#b1b9f9', remember: '#b1b9f9', success: '#4eba65', error: '#ff6b80', warning: '#ffc107', merged: '#af87ff', claude: '#d77757', permission: '#b1b9f9', planMode: '#48968c', autoAccept: '#af87ff', promptBorder: '#888888', bashBorder: '#fd5db1', ide: '#4782c8', diffAdded: '#225c2b', diffRemoved: '#7a2936', diffAddedDimmed: '#47584a', diffRemovedDimmed: '#69484d', diffAddedWord: '#38a660', diffRemovedWord: '#b3596b' },
    light: { text: '#000000', inverseText: '#ffffff', inactive: '#666666', subtle: '#afafaf', suggestion: '#5769f7', remember: '#5769f7', success: '#2c7a39', error: '#ab2b3f', warning: '#966c1e', merged: '#8700ff', claude: '#d77757', permission: '#5769f7', planMode: '#006666', autoAccept: '#8700ff', promptBorder: '#999999', bashBorder: '#ff0087', ide: '#4782c8', diffAdded: '#69db7c', diffRemoved: '#ffa8b4', diffAddedDimmed: '#c7e1cb', diffRemovedDimmed: '#fdd2d8', diffAddedWord: '#2f9d44', diffRemovedWord: '#d1454b' },
  }

  // ───────────────────────────── h() とトークン ─────────────────────────────

  const NEXT = Symbol('next')
  const ELEMENT = Symbol('element')

  function token(name, missing) { return { __mmToken: true, name, missing: !!missing } }

  function h(type, props, ...children) {
    if (typeof type === 'function') return type(Object.assign({}, props, { children }))
    return { $$: ELEMENT, type, props: props || {}, children: children.flat(Infinity) }
  }
  h.Fragment = token('Fragment')

  // ───────────────────────────── 描画コンテキスト ─────────────────────────────

  const LEVEL = {
    skip: { mark: '✗', label: 'スキップ', desc: 'エンジンならこのフックが拒否され、標準描画に戻る' },
    silent: { mark: '⚠', label: '黙って失敗', desc: 'エラーは出ないが意図どおりに描かれない' },
    warn: { mark: '△', label: '注意', desc: '動くが、方針・使い勝手・別サーフェスで問題になりやすい' },
    info: { mark: 'ℹ', label: '情報', desc: '実装時に知っておくこと' },
  }

  function cssColor(v) {
    try { return CSS.supports('color', v) } catch (_) { return false }
  }

  function makeCtx(base) {
    return Object.assign({ path: [], inText: false, issues: [], hoverRules: [], hoverSeq: 0 }, base)
  }

  function issue(ctx, level, message) {
    const where = `${SURFACE_LABEL[ctx.surface]} › ${ctx.site}${ctx.path.length ? ' › ' + ctx.path.join(' › ') : ''}`
    // ℹ は同じサイトの同じ内容を 1 行にまとめる（件数だけ数える）
    const key = level === 'info' ? `${level}${ctx.surface}${ctx.site}${message}` : level + where + message
    const dup = ctx.issues.find(i => i.key === key)
    if (dup) { if (level === 'info') { dup.count = (dup.count || 1) + 1; dup.where = `${SURFACE_LABEL[ctx.surface]} › ${ctx.site}（${dup.count} か所）` } return }
    ctx.issues.push({ key, level, where, message, site: ctx.site, surface: ctx.surface })
  }

  function resolveColor(v, ctx, propName) {
    if (v === undefined || v === null) return undefined
    if (typeof v !== 'string') { issue(ctx, 'skip', `${propName} は文字列（テーマキーか色）で渡す`); return undefined }
    if (THEME_KEYS.includes(v)) return PALETTE[ctx.mode][v]
    if (/^(#|rgb|hsl)/i.test(v) || cssColor(v)) {
      issue(ctx, 'info', `${propName}="${v}" は生の色。ライト／ダークの両方で読めるか確認する（テーマキー推奨）`)
      return v
    }
    issue(ctx, 'silent', `${propName}="${v}" はテーマキーにも色にもない（使えるキー: ${THEME_KEYS.slice(0, 11).join(', ')} など）`)
    return undefined
  }

  function checkValue(spec, value, name, ctx, elName) {
    if (value === undefined) return
    if (spec === 'any') return
    if (spec && spec.enum) {
      if (!spec.enum.includes(value)) issue(ctx, 'skip', `${elName}.${name}="${value}" は受け付けない（${spec.enum.join(' | ')}）`)
      return
    }
    switch (spec) {
      case 'str': if (typeof value !== 'string') issue(ctx, 'skip', `${elName}.${name} は文字列`); break
      case 'num': if (typeof value !== 'number' || !isFinite(value)) issue(ctx, 'skip', `${elName}.${name} は数値`); break
      case 'bool': if (typeof value !== 'boolean') issue(ctx, 'skip', `${elName}.${name} は true / false`); break
      case 'fn': if (typeof value !== 'function') issue(ctx, 'skip', `${elName}.${name} は関数`); break
      case 'size': if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+(\.\d+)?%$/.test(value))) issue(ctx, 'skip', `${elName}.${name} はセル数か "50%" のような割合`); break
      case 'space': if (typeof value !== 'number' && !(value in SPACE_TOKENS)) issue(ctx, 'skip', `${elName}.${name} は数値か xs / sm / md / lg / xl`); break
      case 'color': break // 描画時に resolveColor で検査
      case 'hotkey': if (typeof value !== 'string' || [...value].length !== 1) issue(ctx, 'skip', `${elName}.hotkey は 1 文字`); break
      case 'border':
        if (!BORDER_STYLES.includes(value)) {
          issue(ctx, 'silent', value === 'rounded'
            ? 'borderStyle="rounded" は存在せず、枠が描かれない。正しくは "round"'
            : `borderStyle="${value}" は存在せず、枠が描かれない（${BORDER_STYLES.join(' | ')}）`)
        }
        break
      case 'options':
        if (!Array.isArray(value) || value.some(o => !o || typeof o.value !== 'string')) issue(ctx, 'skip', 'Select.options は [{ value, label? }] の配列')
        break
      case 'boxHover': checkProps(BOX_HOVER, value, `${elName}.hover`, ctx); break
      case 'textHover': checkProps(TEXT_HOVER, value, `${elName}.hover`, ctx); break
    }
  }

  function checkProps(table, props, elName, ctx) {
    if (!props || typeof props !== 'object') return
    for (const name of Object.keys(props)) {
      if (name === 'children') continue
      if (!(name in table)) {
        issue(ctx, 'skip', `${elName} に ${name} という prop はない`)
        continue
      }
      checkValue(table[name], props[name], name, ctx, elName)
    }
  }

  // ───────────────────────────── 寸法 ─────────────────────────────

  const sp = v => (typeof v === 'number' ? v : SPACE_TOKENS[v] || 0)
  const cw = n => `calc(${n} * var(--mm-cw))`
  const rw = n => `calc(${n} * var(--mm-row))`
  const sizeX = v => (typeof v === 'string' ? v : cw(v))
  const sizeY = v => (typeof v === 'string' ? v : rw(v))

  /** 端末上の表示幅（全角 2 セル）。 */
  function cellWidth(str) {
    let n = 0
    for (const ch of String(str)) {
      const c = ch.codePointAt(0)
      n += (c >= 0x1100 && (c <= 0x115f || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1faff))) ? 2 : 1
    }
    return n
  }

  // ───────────────────────────── ツリー → DOM ─────────────────────────────

  function el(tag, cls, text) {
    const n = document.createElement(tag)
    if (cls) n.className = cls
    if (text !== undefined) n.textContent = text
    return n
  }

  function render(node, ctx, parentType) {
    const frag = document.createDocumentFragment()
    appendNode(frag, node, ctx, parentType, 0)
    return frag
  }

  function appendNode(parent, node, ctx, parentType, index) {
    if (node === null || node === undefined || node === false || node === true) return
    if (Array.isArray(node)) { node.forEach((c, i) => appendNode(parent, c, ctx, parentType, i)); return }
    if (node && typeof node.then === 'function') {
      issue(ctx, 'skip', 'ツリーの中に Promise がある（await next(e) / await read(...) の await 忘れ）')
      return
    }
    if (typeof node === 'string' || typeof node === 'number') {
      if (!ctx.inText && parentType !== 'Button' && parentType !== 'Link') {
        issue(ctx, 'skip', `文字列 "${String(node).slice(0, 20)}" が Text の外にある。<Text> で包む`)
      }
      parent.appendChild(document.createTextNode(String(node)))
      return
    }
    if (node.__next === NEXT) { parent.appendChild(ctx.renderDefault(node.e, ctx)); return }
    if (node.$$ !== ELEMENT) { issue(ctx, 'skip', `ツリーに描けない値がある: ${Object.prototype.toString.call(node)}`); return }

    const t = node.type
    if (t === h.Fragment || (t && t.name === 'Fragment')) { node.children.forEach((c, i) => appendNode(parent, c, ctx, parentType, i)); return }
    if (!t || !t.__mmToken) { issue(ctx, 'skip', `要素は $.ui.resolve(e) から取り出す（"${String(t)}" は使えない）`); return }

    const name = t.name
    const sub = Object.assign({}, ctx, { path: ctx.path.concat(`${name}${node.props.key ? `#${node.props.key}` : `[${index}]`}`) })
    sub.issues = ctx.issues; sub.hoverRules = ctx.hoverRules

    if (t.missing) {
      if (ctx.inClient) { issue(sub, 'skip', `Client のツリーでは ${name} を使えない（使えるのは ${ctx.siteElements.join(' / ')}）`); return }
      if (ALL_ELEMENTS.includes(name)) issue(sub, 'skip', `${name} は ${SURFACE_LABEL[ctx.surface]}にない要素（${ctx.surface === 'terminal' ? 'Svg → Image / Raster / Unicode グリフ' : 'Raster → Image / Svg'} で代替）`)
      else issue(sub, 'skip', `${name} という要素はない`)
      return
    }
    const siteAllowed = ctx.siteElements
    if (siteAllowed && !siteAllowed.includes(name)) { issue(sub, 'skip', `${ctx.site} に置けるのは ${siteAllowed.join(' / ')} だけ`); return }
    if (ctx.noHover && node.props.hover) issue(sub, 'skip', `${ctx.site} では hover を使えない`)
    if (ctx.inText && name !== 'Text') { issue(sub, 'skip', `Text の中に ${name} は置けない`); return }

    checkProps(PROPS[name], node.props, name, sub)
    for (const r of REQUIRED[name] || []) if (node.props[r] === undefined) issue(sub, 'skip', `${name} には ${r} が必須`)
    if (LEAVES.includes(name) && node.children.some(c => c !== null && c !== undefined && c !== false)) issue(sub, 'skip', `${name} は子を持てない`)

    let out
    try { out = RENDERERS[name](node, sub) }
    catch (err) { issue(sub, 'skip', `${name} を描けなかった（${err && err.message}）。props の値を確認する`); return }
    if (out) parent.appendChild(out)
  }

  function children(node, ctx, type) {
    const frag = document.createDocumentFragment()
    // Button が並ぶときは key 必須
    const buttons = node.children.filter(c => c && c.$$ === ELEMENT && c.type && c.type.name === 'Button')
    if (buttons.length > 1 && buttons.some(b => !b.props.key)) issue(ctx, 'warn', '並んだ Button には固有の key を付ける（省くとラベルで区別される）')
    node.children.forEach((c, i) => appendNode(frag, c, ctx, type, i))
    return frag
  }

  function applyBorder(n, style, color, dim, ctx) {
    if (!style || !BORDER_STYLES.includes(style)) return
    const c = color || (ctx.surface === 'terminal' ? 'currentColor' : 'var(--mm-border)')
    const w = ctx.surface === 'terminal' ? '1px' : '1px'
    const map = { single: `${w} solid`, double: '3px double', round: `${w} solid`, bold: '2px solid', classic: `${w} solid`, arrow: `${w} solid`, dashed: `${w} dashed`, quote: null }
    if (style === 'quote') { n.style.borderLeft = `2px solid ${c}`; n.style.paddingLeft = n.style.paddingLeft || cw(1) }
    else { n.style.border = `${map[style]} ${c}`; if (ctx.surface === 'terminal') n.style.margin = n.style.margin || '0' }
    if (style === 'round') n.style.borderRadius = ctx.surface === 'terminal' ? '6px' : '10px'
    else if (ctx.surface === 'desktop') n.style.borderRadius = '6px'
    if (dim) n.style.borderColor = `color-mix(in srgb, ${c} 45%, transparent)`
    // 端末の枠は 1 セルを使う
    if (ctx.surface === 'terminal') { n.style.padding = n.style.padding || `calc(var(--mm-row) * 0) calc(var(--mm-cw) * 0.5)` }
  }

  // hover が効く範囲（型定義 BoxProps.hover）: 「いちばん近い key 付きの Box（自分を含む）」の上にポインタがあるとき。
  // scope を付けると、その名前のグループ（同じ scope の要素・key がその名前の Box）のどれかの上にあるとき。
  let kidSeq = 0
  const scopeClass = name => `mm-scope-${String(name).replace(/[^\w-]/g, '_')}`

  function hoverClass(ctx, hover, kind, selfKid) {
    if (!hover) return null
    const cls = `mm-hv${++ctx.hoverSeq}-${Math.random().toString(36).slice(2, 6)}`
    const decl = []
    const c = k => resolveColor(hover[k], ctx, `hover.${k}`)
    if (kind === 'box') {
      if (hover.backgroundColor) decl.push(`background:${c('backgroundColor')} !important`)
      if (hover.borderColor) decl.push(`border-color:${c('borderColor')} !important`)
      if (hover.display === 'flex') decl.push('display:flex !important')
      for (const k of ['top', 'left', 'right', 'bottom']) if (typeof hover[k] === 'number') decl.push(`${k}:${k === 'top' || k === 'bottom' ? rw(hover[k]) : cw(hover[k])} !important`)
    } else {
      if (hover.color) decl.push(`color:${c('color')} !important`)
      if (hover.backgroundColor) decl.push(`background:${c('backgroundColor')} !important`)
      if (hover.bold) decl.push('font-weight:700 !important')
      if (hover.italic) decl.push('font-style:italic !important')
      if (hover.underline) decl.push('text-decoration:underline !important')
      if (hover.dimColor) decl.push('opacity:.55 !important')
    }
    let sel
    if (hover.scope) {
      sel = `.mm-root:has(.${scopeClass(hover.scope)}:hover) .${cls}`
    } else {
      const kid = selfKid || ctx.nearestKid
      if (kid) sel = `[data-mm-kid="${kid}"]:hover.${cls}, [data-mm-kid="${kid}"]:hover .${cls}`
      else if (kind === 'button') sel = `.${cls}:hover`
      else { issue(ctx, 'silent', 'hover が効かない: key 付きの Box の中に置くか、hover.scope でグループを指定する'); return null }
    }
    ctx.hoverRules.push(`${sel}{${decl.join(';')}}`)
    if (ctx.surface === 'terminal') issue(ctx, 'info', 'hover はフルスクリーン以外のターミナルでは届かない。hotkey などの代わりを用意する')
    return cls
  }

  /** blur の条件（型定義 BoxProps.blur）。破るとツリーごと拒否される。 */
  const BLUR_REFUSED_SITES = ['BesidePrompt', 'AskUserQuestion', 'Ask', 'Backdrop', 'Underlay']
  function checkBlur(node, ctx) {
    const p = node.props
    if (BLUR_REFUSED_SITES.includes(ctx.site)) issue(ctx, 'skip', `blur は ${ctx.site} では使えない`)
    if (ctx.tree) {
      ctx.tree.blur++
      if (ctx.tree.blur === 5) issue(ctx, 'skip', 'blur を付けた Box は 1 つのツリーに 4 個まで')
      if (ctx.tree.hasNext && !ctx.tree.blurNextReported) { ctx.tree.blurNextReported = true; issue(ctx, 'skip', 'next(e)（エンジンの標準描画）を含むツリーでは blur を使えない') }
    }
    const isAbs = n => n && n.$$ === ELEMENT && n.type && n.type.name === 'Box' && n.props.position === 'absolute'
    if (p.position !== 'absolute' && !node.children.some(isAbs)) issue(ctx, 'skip', 'blur を付けた Box は position="absolute" にするか、absolute の子を持たせる')
    const bad = new Set()
    const walk = (n, isRoot) => {
      if (n === null || n === undefined || typeof n !== 'object') return
      if (Array.isArray(n)) { n.forEach(c => walk(c, false)); return }
      if (n.__next === NEXT) { bad.add('next(e)'); return }
      if (n.$$ !== ELEMENT || !n.type) return
      const t = n.type.name
      if (t === 'Svg') { if (n.props.isInteractive) bad.add('isInteractive の Svg'); return }
      if (t !== 'Box' && t !== 'Text') { bad.add(t); return }
      if (t === 'Box' && !isRoot) {
        if (n.props.blur !== undefined) bad.add('2 つ目の blur')
        if (n.props.overflow === 'hidden') bad.add('overflow: "hidden"')
      }
      if (t === 'Box' && n.props.overflowX === 'scroll') bad.add('overflowX="scroll"')
      if (t === 'Box' && n.props.overflowY === 'scroll') bad.add('overflowY="scroll"')
      if (n.props.hover && n.props.hover.display) bad.add('hover の display')
      n.children.forEach(c => walk(c, false))
    }
    walk(node, true)
    if (bad.size) issue(ctx, 'skip', `blur を付けた Box の中に置けるのは Box / Text / 操作できない Svg だけ（${[...bad].join('・')} がある）`)
  }

  function containsNext(n) {
    if (!n || typeof n !== 'object') return false
    if (Array.isArray(n)) return n.some(containsNext)
    if (n.__next === NEXT) return true
    return n.$$ === ELEMENT ? n.children.some(containsNext) : false
  }

  /** overflowY="scroll" の条件（型定義 BoxProps.overflowY）。破ったときの挙動は書かれていないので注意にとどめる。 */
  function checkScrollY(node, ctx) {
    if (ctx.site !== 'Pane') issue(ctx, 'silent', `overflowY="scroll" は Pane の中でだけ効く（${ctx.site} では効かない）`)
    if (ctx.tree) {
      ctx.tree.scrollY = (ctx.tree.scrollY || 0) + 1
      if (ctx.tree.scrollY === 2) issue(ctx, 'warn', 'overflowY="scroll" の Box は 1 つのツリーに 1 つまで')
    }
    if (node.props.height !== undefined) issue(ctx, 'warn', 'overflowY="scroll" の Box には height を付けない（残りの行を使う）')
  }

  const scrollsY = n => n && n.$$ === ELEMENT && n.type && n.type.name === 'Box' && n.props.overflowY === 'scroll'

  /** 端末のモックには Pane の行数がないので、スクロールする Box はこの行数で切って見せる。 */
  const SCROLL_Y_ROWS = 12

  const RENDERERS = {
    Box(node, ctx) {
      const p = node.props
      const n = el('div', 'mm-box')
      const s = n.style
      s.flexDirection = p.flexDirection || 'row'
      if (p.flexGrow !== undefined) s.flexGrow = p.flexGrow
      if (p.flexShrink !== undefined) s.flexShrink = p.flexShrink
      if (p.flexWrap) s.flexWrap = p.flexWrap
      if (p.alignItems) s.alignItems = p.alignItems
      if (p.alignSelf) s.alignSelf = p.alignSelf
      if (p.justifyContent) s.justifyContent = p.justifyContent
      const g = p.gap !== undefined ? sp(p.gap) : undefined
      const cg = p.columnGap !== undefined ? sp(p.columnGap) : g
      const rg = p.rowGap !== undefined ? sp(p.rowGap) : g
      if (cg !== undefined) s.columnGap = cw(cg)
      if (rg !== undefined) s.rowGap = rw(rg)
      for (const [k, css] of [['width', 'width'], ['minWidth', 'minWidth']]) if (p[k] !== undefined) s[css] = sizeX(p[k])
      for (const [k, css] of [['height', 'height'], ['minHeight', 'minHeight']]) if (p[k] !== undefined) s[css] = sizeY(p[k])
      const box = (prefix, x, y) => {
        const all = p[prefix] !== undefined ? sp(p[prefix]) : 0
        const px = p[prefix + 'X'] !== undefined ? sp(p[prefix + 'X']) : all
        const py = p[prefix + 'Y'] !== undefined ? sp(p[prefix + 'Y']) : all
        const side = (k, d) => (p[prefix + k] !== undefined ? sp(p[prefix + k]) : d)
        return [side('Top', py), side('Right', px), side('Bottom', py), side('Left', px)]
      }
      const [pt, pr, pb, pl] = box('padding')
      if (pt || pr || pb || pl) s.padding = `${rw(pt)} ${cw(pr)} ${rw(pb)} ${cw(pl)}`
      const [mt, mr, mb, ml] = box('margin')
      if (mt || mr || mb || ml) s.margin = `${rw(mt)} ${cw(mr)} ${rw(mb)} ${cw(ml)}`
      const bg = resolveColor(p.backgroundColor, ctx, 'backgroundColor')
      if (bg) s.background = bg
      applyBorder(n, p.borderStyle, resolveColor(p.borderColor, ctx, 'borderColor'), p.borderDimColor, ctx)
      if (p.position === 'absolute') {
        s.position = 'absolute'
        if (p.top !== undefined) s.top = rw(p.top)
        if (p.bottom !== undefined) s.bottom = rw(p.bottom)
        if (p.left !== undefined) s.left = cw(p.left)
        if (p.right !== undefined) s.right = cw(p.right)
        s.zIndex = 5
      } else s.position = 'relative'
      if (p.overflow === 'hidden') s.overflow = 'hidden'
      if (p.overflowX === 'scroll') {
        n.classList.add('mm-scrollx')
        if (ctx.surface === 'desktop') { s.overflowX = 'auto'; s.flexWrap = 'nowrap' }
        else { s.overflow = 'hidden'; issue(ctx, 'info', 'overflowX="scroll" はターミナルでは横にスクロールせず、各行が端で切れる') }
      }
      if (p.overflowY === 'scroll') {
        checkScrollY(node, ctx)
        if (ctx.surface === 'desktop') issue(ctx, 'info', 'overflowY="scroll" はいまはターミナルだけ。アプリ版はツリー全体がスクロールする')
        else if (ctx.site === 'Pane') {
          s.overflowY = 'auto'
          s.maxHeight = rw(SCROLL_Y_ROWS)
          issue(ctx, 'info', `overflowY="scroll" の行数は Pane の残りで決まる。モックは ${SCROLL_Y_ROWS} 行で切って見せる`)
        }
      }
      if ((p.flexDirection || 'row').startsWith('row') && node.children.some(scrollsY) && node.children.filter(c => c && c.$$ === ELEMENT).length > 1) {
        issue(ctx, 'warn', 'overflowY="scroll" の Box の横には何も置かない（flexDirection="column" の中に置く）')
      }
      if (p.display === 'none') s.display = 'none'
      if (p.mono && ctx.surface === 'desktop') {
        // mono の Box は中身ごと等幅のセルに乗る（寸法・間隔もセル数）。文字で描くグラフ・アートに使う
        n.classList.add('mm-monobox')
        s.setProperty('--mm-cw', '1ch')
        s.setProperty('--mm-row', '1.3em')
      }
      if (p.blur !== undefined) {
        checkBlur(node, ctx)
        // 1 セル = 1 列ぶんのぼかし半径
        if (ctx.surface === 'desktop') s.filter = `blur(calc(${Math.max(0, p.blur)} * var(--mm-cw)))`
        else issue(ctx, 'info', 'blur はターミナルではくっきり描かれる（ぼかしはアプリ版だけ）')
      }
      let kid
      if (p.key) { kid = `k${++kidSeq}`; n.dataset.mmKid = kid; n.dataset.mmKey = p.key; n.classList.add(scopeClass(p.key)) }
      if (p.hover && p.hover.scope) n.classList.add(scopeClass(p.hover.scope))
      if (p.display === 'none' && p.hover && p.hover.display === 'flex' && !p.hover.scope && (kid || !ctx.nearestKid)) {
        issue(ctx, 'silent', '見えない Box（display: "none"）にはポインタが乗らないので、hover で表示されない。key は外側の見えている Box に付ける')
      }
      const hc = hoverClass(ctx, p.hover, 'box', kid)
      if (hc) n.classList.add(hc)
      n.appendChild(children(node, kid ? Object.assign({}, ctx, { nearestKid: kid }) : ctx, 'Box'))
      return n
    },

    Text(node, ctx) {
      const p = node.props
      const n = el('span', 'mm-text')
      const s = n.style
      let fg = resolveColor(p.color, ctx, 'color')
      let bg = resolveColor(p.backgroundColor, ctx, 'backgroundColor')
      if (p.inverse) { const f = fg || 'var(--mm-fg)'; fg = bg || 'var(--mm-bg)'; bg = f }
      if (fg) s.color = fg
      if (bg) s.background = bg
      if (p.dimColor) s.opacity = '0.55'
      if (p.bold) s.fontWeight = '700'
      if (p.italic) s.fontStyle = 'italic'
      const deco = []
      if (p.underline) deco.push('underline')
      if (p.strikethrough) deco.push('line-through')
      if (deco.length) s.textDecoration = deco.join(' ')
      if (ctx.surface === 'desktop') {
        const sizes = { caption: ['11px', 400], footnote: ['12px', 400], body: ['14px', 400], heading: ['16px', 600], title: ['20px', 700] }
        if (p.size && sizes[p.size]) { s.fontSize = sizes[p.size][0]; if (!p.bold && !p.weight) s.fontWeight = sizes[p.size][1] }
        if (p.weight) s.fontWeight = { regular: 400, medium: 500, semibold: 600, bold: 700 }[p.weight]
        if (p.mono) s.fontFamily = 'var(--mm-mono)'
      } else if (p.size || p.weight || p.mono) {
        issue(ctx, 'info', 'size / weight / mono はターミナルでは効かない（強調は bold と色で）')
      }
      if (p.tabular) s.fontVariantNumeric = 'tabular-nums'
      if (p.dir) n.dir = p.dir
      if (p.wrap && p.wrap.startsWith('truncate')) { s.whiteSpace = 'nowrap'; s.overflow = 'hidden'; s.textOverflow = 'ellipsis'; s.minWidth = '0'; if (p.wrap === 'truncate-start') s.direction = 'rtl' }
      if (p.wrap === 'clip') { s.whiteSpace = 'nowrap'; s.overflow = 'hidden' }
      if (p.maxLines) { s.display = '-webkit-box'; s.webkitLineClamp = String(p.maxLines); s.webkitBoxOrient = 'vertical'; s.overflow = 'hidden' }
      if (p.hover && p.hover.scope) n.classList.add(scopeClass(p.hover.scope))
      const hc = hoverClass(ctx, p.hover, 'text')
      if (hc) n.classList.add(hc)
      const sub = Object.assign({}, ctx, { inText: true })
      n.appendChild(children(node, sub, 'Text'))
      return n
    },

    Button(node, ctx) {
      const p = node.props
      const n = el('button', 'mm-button')
      n.type = 'button'
      if (p.variant === 'primary') n.classList.add('mm-primary')
      if (p.plain) n.classList.add('mm-plain')
      if (p.dimColor) n.style.opacity = '0.55'
      const label = document.createDocumentFragment()
      if (p.label !== undefined) label.appendChild(document.createTextNode(p.label))
      label.appendChild(children(node, Object.assign({}, ctx, { inText: true }), 'Button'))
      if (ctx.surface === 'terminal') {
        if (p.hotkey) { const k = el('span', 'mm-hotkey', p.hotkey); n.appendChild(k); n.appendChild(document.createTextNode(' ')) }
        if (!p.plain) n.appendChild(document.createTextNode('['))
        n.appendChild(label)
        if (!p.plain) n.appendChild(document.createTextNode(']'))
      } else {
        n.appendChild(label)
        if (p.role === 'dismiss') n.classList.add('mm-dismiss')
      }
      if (p.label === undefined && node.children.length === 0) issue(ctx, 'skip', 'Button に label も子もない')
      const bkid = `k${++kidSeq}`
      n.dataset.mmKid = bkid
      if (p.hover && p.hover.scope) n.classList.add(scopeClass(p.hover.scope))
      const hc = hoverClass(ctx, p.hover, 'button', bkid)
      if (hc) n.classList.add(hc)
      if (ctx.placement === 'widget') issue(ctx, 'warn', 'widget（最小化表示）ではクリックが届かないことがある。ひと目で読める表示にする')
      if (typeof p.onPress === 'function') n.addEventListener('click', ev => { ev.stopPropagation(); ctx.act(() => p.onPress({ mock: true })) })
      return n
    },

    Link(node, ctx) {
      const p = node.props
      const n = el('a', 'mm-link')
      n.href = '#'
      n.title = p.href || ''
      n.textContent = p.label || ''
      n.appendChild(children(node, Object.assign({}, ctx, { inText: true }), 'Link'))
      if (!n.textContent) n.textContent = p.href || ''
      n.addEventListener('click', ev => ev.preventDefault())
      return n
    },

    Input(node, ctx) {
      const p = node.props
      const wrap = el('label', 'mm-input')
      if (p.label) wrap.appendChild(el('span', 'mm-input-label', p.label))
      const field = p.rows > 1 ? el('textarea') : el('input')
      if (p.rows > 1) field.rows = p.rows
      field.placeholder = p.placeholder || ''
      field.value = p.value || ''
      if (typeof p.onInput === 'function') field.addEventListener('input', () => ctx.act(() => p.onInput(field.value, {}), true))
      wrap.appendChild(field)
      const submit = () => typeof p.onSubmit === 'function' && ctx.act(() => p.onSubmit(field.value, {}))
      field.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !(p.rows > 1)) { ev.preventDefault(); submit() } })
      if (p.submitLabel) { const b = el('button', 'mm-button', ctx.surface === 'terminal' ? `[${p.submitLabel}]` : p.submitLabel); b.type = 'button'; b.addEventListener('click', submit); wrap.appendChild(b) }
      if (ctx.placement === 'widget') issue(ctx, 'warn', 'widget では入力が届かないことがある')
      return wrap
    },

    Select(node, ctx) {
      const p = node.props
      const opts = Array.isArray(p.options) ? p.options : []
      const wrap = el('div', 'mm-select')
      if (p.label) wrap.appendChild(el('div', 'mm-input-label', p.label))
      if (ctx.surface === 'terminal') {
        for (const o of opts) {
          const row = el('div', 'mm-select-row')
          row.textContent = `${o.value === p.value ? '❯' : ' '} ${o.label || o.value}`
          if (o.value === p.value) row.style.color = PALETTE[ctx.mode].suggestion
          row.addEventListener('click', () => typeof p.onSelect === 'function' && ctx.act(() => p.onSelect(o.value, {})))
          wrap.appendChild(row)
        }
      } else {
        const s = el('select')
        for (const o of opts) { const op = el('option', '', o.label || o.value); op.value = o.value; s.appendChild(op) }
        if (p.value) s.value = p.value
        s.addEventListener('change', () => typeof p.onSelect === 'function' && ctx.act(() => p.onSelect(s.value, {})))
        wrap.appendChild(s)
      }
      return wrap
    },

    Code(node, ctx) {
      const p = node.props
      const wrap = el('div', 'mm-code')
      if (p.path) wrap.appendChild(el('div', 'mm-code-path', p.path))
      const pre = el('pre')
      const lines = String(p.source || '').replace(/\n$/, '').split('\n')
      lines.forEach((line, i) => {
        const row = el('div', 'mm-code-line')
        if (p.startLine !== undefined) row.appendChild(el('span', 'mm-code-no', String(p.startLine + i).padStart(3, ' ') + ' '))
        const t = el('span', '', line || ' ')
        if (p.format === 'diff') {
          if (line.startsWith('+')) row.style.background = PALETTE[ctx.mode].diffAdded
          else if (line.startsWith('-')) row.style.background = PALETTE[ctx.mode].diffRemoved
          else if (line.startsWith('@@')) row.style.opacity = '0.6'
        }
        row.appendChild(t)
        pre.appendChild(row)
      })
      if (p.wrap === 'wrap') pre.style.whiteSpace = 'pre-wrap'
      wrap.appendChild(pre)
      return wrap
    },

    Markdown(node, ctx) {
      const p = node.props
      const n = el('div', 'mm-md')
      if (p.dimColor) n.style.opacity = '0.55'
      let list = null
      const lines = String(p.text || '').split('\n')
      for (let li0 = 0; li0 < lines.length; li0++) {
        const raw = lines[li0]
        // 表: | a | b | の行が続き、2 行目が | --- | の区切り
        if (/^\s*\|.*\|\s*$/.test(raw) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[li0 + 1] || '')) {
          const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
          const align = cells(lines[li0 + 1]).map(c => (/^:-+:$/.test(c) ? 'center' : /-+:$/.test(c) ? 'right' : 'left'))
          const table = el('table', 'mm-md-table')
          const tr = el('tr')
          cells(raw).forEach((c, i) => { const th = el('th'); th.style.textAlign = align[i] || 'left'; inlineMd(th, c); tr.appendChild(th) })
          table.appendChild(tr)
          li0 += 2
          while (li0 < lines.length && /^\s*\|.*\|\s*$/.test(lines[li0])) {
            const row = el('tr')
            cells(lines[li0]).forEach((c, i) => { const td = el('td'); td.style.textAlign = align[i] || 'left'; inlineMd(td, c); row.appendChild(td) })
            table.appendChild(row)
            li0++
          }
          li0--
          list = null
          n.appendChild(table)
          continue
        }
        const m = raw.match(/^(#{1,3})\s+(.*)$/)
        const li = raw.match(/^\s*[-*]\s+(.*)$/) || raw.match(/^\s*\d+\.\s+(.*)$/)
        if (li) { if (!list) { list = el('ul'); n.appendChild(list) } const item = el('li'); inlineMd(item, li[1]); list.appendChild(item); continue }
        list = null
        if (m) { const hd = el('div', `mm-md-h${m[1].length}`); inlineMd(hd, m[2]); n.appendChild(hd) }
        else if (raw.trim() === '') n.appendChild(el('div', 'mm-md-gap'))
        else { const para = el('div'); inlineMd(para, raw); n.appendChild(para) }
      }
      return n
    },

    Progress(node, ctx) {
      const p = node.props
      const max = p.max || 1
      const ratio = Math.max(0, Math.min(1, (p.value || 0) / max))
      const color = resolveColor(p.color, ctx, 'color') || (ctx.surface === 'terminal' ? PALETTE[ctx.mode].claude : 'var(--mm-accent)')
      const valueText = p.valueText !== undefined ? p.valueText : `${Math.round(ratio * 100)}%`
      const n = el('div', 'mm-progress')
      if (ctx.surface === 'terminal') {
        const width = 20
        const full = Math.round(ratio * width)
        n.appendChild(document.createTextNode(`${p.label || ''} `))
        const bar = el('span', '', '█'.repeat(full)); bar.style.color = color
        n.appendChild(bar)
        const rest = el('span', '', '░'.repeat(width - full)); rest.style.opacity = '0.4'
        n.appendChild(rest)
        n.appendChild(document.createTextNode(` ${valueText}`))
      } else {
        const head = el('div', 'mm-progress-head')
        head.appendChild(el('span', '', p.label || ''))
        head.appendChild(el('span', 'mm-progress-value', valueText))
        const track = el('div', 'mm-progress-track')
        const fill = el('div', 'mm-progress-fill'); fill.style.width = `${ratio * 100}%`; fill.style.background = color
        track.appendChild(fill)
        n.appendChild(head); n.appendChild(track)
      }
      return n
    },

    Client(node, ctx) {
      const p = node.props
      const fn = ModMock.clients[p.module]
      const n = el('div', 'mm-client')
      if (p.width !== undefined) n.style.width = sizeX(p.width)
      if (p.height !== undefined) n.style.height = sizeY(p.height)
      if (p.flexGrow !== undefined) n.style.flexGrow = p.flexGrow
      issue(ctx, 'info', `Client "${p.module}" は描画スレッドで動く別モジュール（$ は使えない、1 回の描画は 1 秒以内）`)
      if (typeof fn === 'function') {
        // Client のツリーで使える要素は ClientElements（ターミナルの表から Client / Raster / Image / Progress を除いたもの）。Svg はない
        const allowed = ctx.site === 'BesidePrompt' ? ['Box', 'Text'] : CLIENT_ELEMENTS // BesidePrompt の Client は Box / Text だけ
        const els = Object.assign(resolveTable(ctx.surface, allowed), { h })
        const cctx = Object.assign({}, ctx, { inClient: true, siteElements: allowed, noHover: ctx.noHover, path: ctx.path.concat(`(${p.module})`) })
        n.appendChild(render(fn(p.props, els), cctx, 'Box'))
      } else n.textContent = `Client: ${p.module}（ModMock.clients["${p.module}"] で中身を模擬できる）`
      return n
    },

    Svg(node, ctx) {
      const p = node.props
      const src = String(p.source || '')
      if (src.length > 131072) issue(ctx, 'skip', `Svg.source が 131,072 文字を超えている（${src.length} 文字）`)
      if (!/^\s*<svg[\s>]/i.test(src)) issue(ctx, 'skip', 'Svg.source は <svg で始める')
      if (/<image[\s>]|@font-face|<foreignObject|<!\[CDATA\[/i.test(src)) issue(ctx, 'skip', 'Svg に <image>・<foreignObject>・埋め込みフォント・CDATA があると拒否される（純粋なベクターで描く）')
      if (/<script|\son[a-z]+\s*=/i.test(src)) issue(ctx, 'silent', 'Svg の <script> と on〜 属性は取り除かれる（isInteractive でもスクリプトは動かない）。押す操作は外側の Button で受ける')
      if (/\shref\s*=|xlink:href/i.test(src)) issue(ctx, 'warn', 'Svg の href（<use> やリンク）は取り除かれるか拒否される可能性が高い。形は直接書く')
      if (src.length > 55000 && src.length <= 131072) issue(ctx, 'warn', `Svg.source が ${src.length} 文字。アプリ版は書き直すと最大 2 倍ほどに膨らむので、55,000 文字以下が安全`)
      if (/<title>/.test(src) && !p.isInteractive) issue(ctx, 'info', 'Svg の <title> ツールチップと :hover は isInteractive を付けたときだけ効く')
      if (/<title>/.test(src) && p.isInteractive) issue(ctx, 'info', 'isInteractive の Svg はスクリプトなしの枠で描かれる（ツールチップと :hover が効く）。押す操作は外側で受ける')
      const dark = ctx.mode === 'dark'
      // フックは配色を知らないので、SVG 内の @media (prefers-color-scheme: dark) を今のモードで解決して描く
      const themed = src.replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/g, dark ? 'all' : 'not all').replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/g, dark ? 'not all' : 'all')
      const size = n => `${n}px`
      if (p.isInteractive) {
        const frame = el('iframe', 'mm-svg mm-svg-frame')
        frame.setAttribute('sandbox', '')
        frame.setAttribute('title', p.alt || '')
        frame.srcdoc = `<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:transparent;overflow:hidden}svg{display:block;width:100%;height:auto}</style>${themed}`
        const m = src.match(/viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/)
        const vw = m ? +m[1] : 300, vh = m ? +m[2] : 150
        const w = p.width !== undefined ? p.width : vw
        frame.style.width = size(w)
        frame.style.height = size(p.height !== undefined ? p.height : (w * vh) / vw)
        return frame
      }
      const img = el('img', 'mm-svg')
      img.alt = p.alt || ''
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(themed)
      if (p.width !== undefined) img.style.width = size(p.width)
      if (p.height !== undefined) img.style.height = size(p.height)
      img.style.maxWidth = '100%'
      return img
    },

    Raster(node, ctx) {
      const p = node.props
      const n = el('div', 'mm-raster')
      const cols = p.columns | 0, rows = p.rows | 0
      if (cols < 1 || cols > 512) issue(ctx, 'skip', 'Raster.columns は 1〜512')
      if (rows < 1 || rows > 256) issue(ctx, 'skip', 'Raster.rows は 1〜256')
      let words
      try {
        const bin = atob(p.cells || '')
        const bytes = new Uint8Array(bin.length)
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
        words = new Uint32Array(bytes.buffer, 0, Math.floor(bytes.length / 4))
      } catch (_) { issue(ctx, 'skip', 'Raster.cells が base64 になっていない'); return n }
      if (words.length !== cols * rows * 3) { issue(ctx, 'skip', `Raster.cells の長さが columns × rows × 3 個の u32 と合わない（${words.length / 3} セル / 期待 ${cols * rows}）`); return n }
      const color = c => (c & 0x01000000 ? null : '#' + (c & 0xffffff).toString(16).padStart(6, '0'))
      for (let y = 0; y < rows; y++) {
        const line = el('div', 'mm-raster-row')
        for (let x = 0; x < cols; x++) {
          const i = (y * cols + x) * 3
          const span = el('span', '', String.fromCodePoint(words[i] || 32))
          const fg = color(words[i + 1]), bg = color(words[i + 2])
          if (fg) span.style.color = fg
          if (bg) span.style.background = bg
          line.appendChild(span)
        }
        n.appendChild(line)
      }
      return n
    },

    Image(node, ctx) {
      const p = node.props
      for (const k of ['columns', 'rows']) {
        if (p[k] !== undefined && !(Number.isInteger(p[k]) && p[k] >= 1 && p[k] <= 255)) issue(ctx, 'skip', `Image.${k} は 1〜255 の整数`)
      }
      const picture = readImageSource(p.source, ctx)
      let url = null
      if (ctx.surface === 'desktop') {
        url = picture
        issue(ctx, 'info', 'Image はアプリ版では png / rgba が静止画になる（file / shm、4096px を超える PNG、クラウドのセッションは alt の文字）')
      } else issue(ctx, 'info', 'Image は kitty / Ghostty / iTerm2 3.5+（png / rgba はフルスクリーン時）だけで画像になり、他の端末では alt の文字が出る')
      const n = url ? el('img', 'mm-picture') : el('div', 'mm-image')
      n.style.width = cw(p.columns || 10)
      n.style.height = rw(p.rows || 3)
      if (url) {
        n.src = url
        n.alt = p.alt || ''
        n.style.objectFit = 'contain'
        n.style.alignSelf = 'flex-start'
      } else n.textContent = `[画像] ${p.alt || ''}`
      return n
    },
  }

  /** Image.source を調べ、ブラウザで描ける data URL を返す。アプリ版が alt にするもの（file / shm・大きすぎる PNG）は null。 */
  function readImageSource(source, ctx) {
    if (source === undefined) return null // 必須 props の指摘は呼び出し元が出す
    const bad = message => { issue(ctx, 'skip', message); return null }
    if (!source || typeof source !== 'object') return bad('Image.source は { png } / { rgba, width, height } / { file, format } / { shm, format, width, height }')
    if (typeof source.file === 'string' || typeof source.shm === 'string') return null
    const data = typeof source.png === 'string' ? source.png : source.rgba
    if (typeof data !== 'string') return bad('Image.source には png / rgba / file / shm のどれかを書く')
    let bin
    try { bin = atob(data) } catch (_) { return bad('Image.source が base64 になっていない') }
    if (bin.length > 2 * 1024 * 1024) return bad('Image.source はデコードして 2 MiB まで（1 つのツリーの Image の合計）')
    if (typeof source.png === 'string') {
      if (!bin.startsWith('\x89PNG') || bin.length < 24) return bad('Image.source.png が PNG ではない')
      const side = at => ((bin.charCodeAt(at) << 24) | (bin.charCodeAt(at + 1) << 16) | (bin.charCodeAt(at + 2) << 8) | bin.charCodeAt(at + 3)) >>> 0
      if (side(16) > 4096 || side(20) > 4096) return null
      return `data:image/png;base64,${data}`
    }
    const { width, height } = source
    if (![width, height].every(v => Number.isInteger(v) && v >= 1 && v <= 2048)) return bad('Image.source の width / height は 1〜2048')
    if (bin.length !== width * height * 4) return bad(`Image.source.rgba の長さが width × height × 4 と合わない（${bin.length} / ${width * height * 4}）`)
    const canvas = el('canvas')
    canvas.width = width
    canvas.height = height
    const g = canvas.getContext('2d')
    const pixels = g.createImageData(width, height)
    for (let i = 0; i < bin.length; i++) pixels.data[i] = bin.charCodeAt(i)
    g.putImageData(pixels, 0, 0)
    return canvas.toDataURL()
  }

  function inlineMd(parent, text) {
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g
    let last = 0, m
    while ((m = re.exec(text))) {
      if (m.index > last) parent.appendChild(document.createTextNode(text.slice(last, m.index)))
      const t = m[0]
      if (t.startsWith('**')) parent.appendChild(el('strong', '', t.slice(2, -2)))
      else if (t.startsWith('`')) parent.appendChild(el('code', '', t.slice(1, -1)))
      else { const mm = t.match(/^\[([^\]]+)\]/); parent.appendChild(el('span', 'mm-link', mm[1])) }
      last = m.index + t.length
    }
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)))
  }

  function resolveTable(surface, only) {
    const allowed = only || ELEMENTS[surface]
    const table = {}
    for (const name of ALL_ELEMENTS) table[name] = token(name, !allowed.includes(name))
    return new Proxy(table, { get: (t, k) => (typeof k === 'string' ? (t[k] || token(k, true)) : undefined) })
  }

  // ───────────────────────────── テーマの style（$.theme.set の style） ─────────────────────────────
  // アプリ版の会話の行（ユーザーの吹き出し・返答・見出し・ツール行）の文字と箱を変える。ui.render は要らない。
  // 色名（surface-1 など）はアプリのデザイントークン。下の値はモック用の近似で、実機の色とは少し違う。

  const DESIGN = {
    light: {
      'surface-0': '#faf9f5', 'surface-1': '#ffffff', 'surface-2': '#f0eee6', 'surface-3': '#e8e6dc',
      'text-primary': '#1f1e1d', 'text-secondary': '#3d3d3a', 'text-muted': '#73726c', 'text-disabled': '#b0aea5',
      'fill-primary': '#1f1e1d', 'on-primary': '#ffffff', border: '#e3e0d5', 'border-strong': '#d2cec1', 'border-stronger': '#b8b4a6',
      'fill-accent': '#c96442', 'text-accent': '#b4532f', 'bg-accent': '#f8e6de', 'on-accent': '#ffffff', 'border-accent': '#e0a48c',
      'fill-danger': '#c4383f', 'text-danger': '#b02e35', 'bg-danger': '#fbe4e4', 'on-danger': '#ffffff', 'border-danger': '#eba5a8',
      'fill-success': '#2f8a46', 'text-success': '#2c7a39', 'bg-success': '#e2f2e5', 'on-success': '#ffffff', 'border-success': '#9fd0aa',
      'fill-warning': '#b8860b', 'text-warning': '#8a5a00', 'bg-warning': '#fbf0d4', 'on-warning': '#1f1e1d', 'border-warning': '#e6c66e',
      'fill-pro': '#6a5acd', 'text-pro': '#5b4bc4', 'bg-pro': '#ece9fb', 'on-pro': '#ffffff', 'border-pro': '#b9b0ee',
    },
    dark: {
      'surface-0': '#262624', 'surface-1': '#30302e', 'surface-2': '#383835', 'surface-3': '#44443f',
      'text-primary': '#f5f4ef', 'text-secondary': '#d6d4cc', 'text-muted': '#a6a39b', 'text-disabled': '#6f6d66',
      'fill-primary': '#f5f4ef', 'on-primary': '#1f1e1d', border: '#3e3d39', 'border-strong': '#4d4c47', 'border-stronger': '#66645d',
      'fill-accent': '#d97757', 'text-accent': '#e8957a', 'bg-accent': '#4a2c22', 'on-accent': '#1f1e1d', 'border-accent': '#8a4a35',
      'fill-danger': '#e5484d', 'text-danger': '#ff8a8d', 'bg-danger': '#4a2224', 'on-danger': '#ffffff', 'border-danger': '#8a3a3d',
      'fill-success': '#46a758', 'text-success': '#7fd18e', 'bg-success': '#1f3a26', 'on-success': '#ffffff', 'border-success': '#3d7a4a',
      'fill-warning': '#e0a526', 'text-warning': '#f2c461', 'bg-warning': '#3f3218', 'on-warning': '#1f1e1d', 'border-warning': '#8a6a24',
      'fill-pro': '#8b7cf6', 'text-pro': '#b3a8ff', 'bg-pro': '#2f2a52', 'on-pro': '#ffffff', 'border-pro': '#5a4fb0',
    },
  }
  const MESSAGE_COLORS = ['bg-user-message', 'text-user-message', 'bg-assistant-message', 'text-assistant-message']
  const STYLE_FONTS = { sans: 'var(--mm-sans)', serif: "Georgia, 'Yu Mincho', 'Hiragino Mincho ProN', serif", mono: 'var(--mm-mono)', code: 'var(--mm-mono)', cursive: "'Segoe Print', 'Comic Sans MS', 'Klee One', cursive" }
  const STYLE_WEIGHTS = { regular: 400, medium: 500, semibold: 600, bold: 700 }
  const TYPE_KEYS = ['color', 'fontFamily', 'fontSize', 'fontWeight', 'italic', 'letterSpacing', 'lineHeight']
  const BOX_KEYS = ['backgroundColor', 'fill', 'radius', 'borderColor', 'borderWidth', 'shadow', 'padding', 'paddingX', 'paddingY', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']
  const STYLE_PARTS = {
    Text: { keys: TYPE_KEYS },
    Heading: { keys: TYPE_KEYS },
    UserMessage: { keys: [...TYPE_KEYS, ...BOX_KEYS, 'rotate'], list: true },
    AssistantMessage: { keys: [...TYPE_KEYS, ...BOX_KEYS, 'rotate'], list: true },
    ToolUse: { keys: ['color', 'fontFamily', ...BOX_KEYS] },
  }

  /** style の色を CSS の色にする。使えない値は null。 */
  function styleColor(v, mode, inputs) {
    if (typeof v !== 'string') return null
    if (MESSAGE_COLORS.includes(v)) {
      const given = inputs && inputs[mode] && inputs[mode][v]
      return given || DESIGN[mode][v.startsWith('bg-') ? 'surface-2' : 'text-primary']
    }
    if (DESIGN[mode][v]) return DESIGN[mode][v]
    if (v === 'transparent' || /^(#[0-9a-f]{3,8}|rgba?\(.*\)|hsla?\(.*\))$/i.test(v)) return cssColor(v) ? v : null
    return null
  }

  let probe
  /** 色を [r, g, b, a]（0〜255, 0〜1）に。 */
  function rgba(css) {
    probe = probe || document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css; probe.fillRect(0, 0, 1, 1)
    const d = probe.getImageData(0, 0, 1, 1).data
    return [d[0], d[1], d[2], d[3] / 255]
  }
  function over(top, under) { const a = top[3]; return [0, 1, 2].map(i => top[i] * a + under[i] * (1 - a)).concat(1) }
  function lum(c) { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]) }
  function contrastRatio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

  /** style を検証する。範囲外は $.theme.set が throw して何も設定しない（✗）。 */
  function validateStyle(style, report, inputs) {
    if (!style || typeof style !== 'object') { report('skip', 'style はオブジェクトで渡す'); return }
    let values = 0
    const count = v => { if (v && typeof v === 'object') Object.values(v).forEach(count); else values++ }
    count(style)
    if (values > 1500) report('skip', `style の値が ${values} 個ある（1,500 個まで）`)
    const len = JSON.stringify(style).length
    if (len > 65536) report('skip', `style が ${len} 文字ある（65,536 文字まで）`)
    const range = (v, lo, hi, path) => { if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) report('skip', `${path}=${JSON.stringify(v)} は ${lo}〜${hi} の数値`) }
    const color = (v, path) => { if (!styleColor(v, 'light', inputs)) report('skip', `${path}=${JSON.stringify(v)} は色名（surface-1 / text-primary / bg-user-message など）か #rgb / rgb() / hsl() / transparent`) }
    const tiling = (t, path) => {
      if (t.size !== undefined) { if (!Array.isArray(t.size) || t.size.length !== 2) report('skip', `${path}.size は [幅, 高さ]`); else t.size.forEach((n, i) => range(n, 1, 256, `${path}.size[${i}]`)) }
      if (t.repeat !== undefined && typeof t.repeat !== 'boolean') report('skip', `${path}.repeat は true / false`)
    }
    const fill = (f, path) => {
      if (!f || typeof f !== 'object' || (!!f.gradient === !!f.vector)) { report('skip', `${path} は { gradient } か { vector } のどちらか 1 つ`); return }
      if (f.gradient) {
        const g = f.gradient, p = `${path}.gradient`
        if (!Array.isArray(g.stops) || g.stops.length < 2 || g.stops.length > 16) report('skip', `${p}.stops は 2〜16 色`)
        else {
          let last = -1
          g.stops.forEach((s, i) => {
            const at = typeof s === 'object' ? s.at : i / (g.stops.length - 1)
            color(typeof s === 'object' ? s.color : s, `${p}.stops[${i}]`)
            if (typeof s === 'object') range(s.at, 0, 1, `${p}.stops[${i}].at`)
            if (at < last) report('skip', `${p}.stops の位置（at）が順に並んでいない`)
            last = at
          })
        }
        if (g.angle !== undefined) range(g.angle, -360, 360, `${p}.angle`)
        if (g.shape !== undefined && !['linear', 'radial'].includes(g.shape)) report('skip', `${p}.shape は linear | radial`)
        tiling(g, p)
      } else {
        const v = f.vector, p = `${path}.vector`
        const vb = Array.isArray(v.viewBox) ? v.viewBox : [v.viewBox, v.viewBox]
        if (vb.length !== 2) report('skip', `${p}.viewBox は数か [幅, 高さ]`); else vb.forEach((n, i) => range(n, 1, 256, `${p}.viewBox${Array.isArray(v.viewBox) ? `[${i}]` : ''}`))
        if (!Array.isArray(v.paths) || v.paths.length < 1 || v.paths.length > 64) report('skip', `${p}.paths は 1〜64 本`)
        else v.paths.forEach((q, i) => {
          const d = typeof q === 'string' ? q : q && q.d
          if (typeof d !== 'string' || !/^\s*[Mm]/.test(d) || /[^MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]/.test(d)) report('skip', `${p}.paths[${i}] の d がパスデータでない`)
          else if (d.length > 16384) report('skip', `${p}.paths[${i}] の d が 16,384 文字を超える`)
          if (typeof q === 'object' && q.strokeWidth !== undefined) range(q.strokeWidth, 0.1, 64, `${p}.paths[${i}].strokeWidth`)
          if (typeof q === 'object' && q.color !== undefined) color(q.color, `${p}.paths[${i}].color`)
          else if (v.color === undefined) report('skip', `${p}.paths[${i}] に色がない（path か vector に color を付ける）`)
        })
        if (v.color !== undefined) color(v.color, `${p}.color`)
        if (v.slice !== undefined) { const s = [].concat(v.slice); if (s.length !== 1 && s.length !== 4) report('skip', `${p}.slice は 1 つか 4 つ`); else s.forEach((n, i) => range(n, 0, 48, `${p}.slice${s.length > 1 ? `[${i}]` : ''}`)) }
        tiling(v, p)
      }
    }
    const rule = (r, part, path) => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) { report('skip', `${path} はオブジェクトで渡す`); return }
      for (const k of Object.keys(r)) if (!STYLE_PARTS[part].keys.includes(k)) report('skip', `${path}.${k} は ${part} に使えない（使えるのは ${STYLE_PARTS[part].keys.join(' ')}）`)
      if (r.color !== undefined) color(r.color, `${path}.color`)
      if (r.fontFamily !== undefined && !(Array.isArray(r.fontFamily) && r.fontFamily.length === 1 && STYLE_FONTS[r.fontFamily[0]])) report('skip', `${path}.fontFamily は ['sans'] のように 1 つだけ（sans | serif | mono | code | cursive）`)
      if (r.fontSize !== undefined) range(r.fontSize, 11, 28, `${path}.fontSize`)
      if (r.fontWeight !== undefined && !STYLE_WEIGHTS[r.fontWeight]) report('skip', `${path}.fontWeight は regular | medium | semibold | bold`)
      if (r.italic !== undefined && typeof r.italic !== 'boolean') report('skip', `${path}.italic は true / false`)
      if (r.letterSpacing !== undefined) range(r.letterSpacing, -1, 4, `${path}.letterSpacing`)
      if (r.lineHeight !== undefined) {
        range(r.lineHeight, 12, 48, `${path}.lineHeight`)
        if (r.lineHeight < (r.fontSize || 0)) report('skip', `${path}.lineHeight は fontSize 以上（倍率ではなくポイント数。24 など）`)
      }
      if (r.backgroundColor !== undefined) color(r.backgroundColor, `${path}.backgroundColor`)
      if (r.borderColor !== undefined) color(r.borderColor, `${path}.borderColor`)
      if (r.borderWidth !== undefined) range(r.borderWidth, 0, 8, `${path}.borderWidth`)
      if (r.radius !== undefined) { const a = [].concat(r.radius); if (a.length !== 1 && a.length !== 4) report('skip', `${path}.radius は 1 つか 4 つ`); else a.forEach(n => range(n, 0, 64, `${path}.radius`)) }
      for (const k of ['padding', 'paddingX', 'paddingY', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft']) if (r[k] !== undefined) range(r[k], 0, 48, `${path}.${k}`)
      if (r.shadow !== undefined && r.shadow !== 'none') {
        const s = r.shadow
        if (!s || typeof s !== 'object') report('skip', `${path}.shadow は { x, y, blur, color } か 'none'`)
        else {
          if (s.color === undefined) report('skip', `${path}.shadow に color がない`); else color(s.color, `${path}.shadow.color`)
          if (s.x !== undefined) range(s.x, -16, 16, `${path}.shadow.x`)
          if (s.y !== undefined) range(s.y, -16, 16, `${path}.shadow.y`)
          if (s.blur !== undefined) range(s.blur, 0, 32, `${path}.shadow.blur`)
        }
      }
      if (r.rotate !== undefined) range(r.rotate, -3, 3, `${path}.rotate`)
      if (r.fill !== undefined) fill(r.fill, `${path}.fill`)
    }
    for (const part of Object.keys(style)) {
      const spec = STYLE_PARTS[part]
      if (!spec) { report('skip', `style.${part} はない（${Object.keys(STYLE_PARTS).join(' / ')}）`); continue }
      const v = style[part]
      if (Array.isArray(v)) {
        if (!spec.list) report('skip', `style.${part} に規則のリストは渡せない（リストは UserMessage / AssistantMessage だけ）`)
        else if (v.length < 1 || v.length > 4) report('skip', `style.${part} のリストは 1〜4 個`)
        v.forEach((r, i) => rule(r, part, `style.${part}[${i}]`))
      } else rule(v, part, `style.${part}`)
    }
  }

  /** 行に当てる規則（リストなら n 番目の行が n % 個数 番目を取る）。 */
  function pickRule(style, part, index) {
    const v = style && style[part]
    if (!v) return undefined
    return Array.isArray(v) ? v[index % v.length] : v
  }

  function svgFromVector(v, mode, inputs) {
    const vb = Array.isArray(v.viewBox) ? v.viewBox : [v.viewBox, v.viewBox]
    const paths = v.paths.map(q => {
      const d = typeof q === 'string' ? q : q.d
      const c = styleColor((typeof q === 'object' && q.color) || v.color, mode, inputs) || 'transparent'
      return typeof q === 'object' && q.strokeWidth
        ? `<path d="${d}" fill="none" stroke="${c}" stroke-width="${q.strokeWidth}" vector-effect="non-scaling-stroke"/>`
        : `<path d="${d}" fill="${c}" fill-rule="evenodd"/>`
    }).join('')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb[0]} ${vb[1]}" width="${vb[0]}" height="${vb[1]}" preserveAspectRatio="none">${paths}</svg>`
    return { url: `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`, vb }
  }

  function fillColors(f, mode, inputs) {
    if (!f) return []
    if (f.gradient) return f.gradient.stops.map(s => styleColor(typeof s === 'object' ? s.color : s, mode, inputs))
    return f.vector.paths.map(q => styleColor((typeof q === 'object' && q.color) || f.vector.color, mode, inputs))
  }

  /**
   * 行の要素に style を当てる。part は Text 規則と重ねる（行の規則が勝つ）。
   * 文字が下地に対して 3:1 未満の規則は、実機ではアプリの色で描かれる（⚠ を出して当てない）。
   */
  function applyStyle(node, part, index, th, report) {
    const { style, mode, inputs } = th
    const r = pickRule(style, part, index)
    const textRule = part === 'UserMessage' || part === 'AssistantMessage' ? style.Text : undefined
    if (!r && !textRule) return
    const rule = Object.assign({}, textRule, r)
    const c = k => styleColor(rule[k], mode, inputs)
    const appBg = rgba(DESIGN[mode]['surface-0'])
    const appFg = rgba(DESIGN[mode]['text-primary'])
    const s = node.style
    // 文字の色: 指定がなく生の背景色があれば、読みやすいほうの黒か白
    let fg = rule.color !== undefined ? c('color') : undefined
    const bg = rule.backgroundColor !== undefined ? c('backgroundColor') : undefined
    const slice = rule.fill && rule.fill.vector && rule.fill.vector.slice !== undefined
    if (!fg && bg && !DESIGN[mode][rule.backgroundColor]) {
      const b = over(rgba(bg), appBg)
      fg = contrastRatio([0, 0, 0, 1], b) >= contrastRatio([255, 255, 255, 1], b) ? '#000000' : '#ffffff'
    }
    // 3:1 の確認（背景色・塗りのすべての色・何もなければアプリの背景）
    if (r) {
      const word = fg ? over(rgba(fg), appBg) : appFg
      const fills = fillColors(rule.fill, mode, inputs).filter(Boolean)
      let behind = slice ? fills : [bg, ...fills].filter(Boolean)
      if (!behind.length) behind = [DESIGN[mode]['surface-0']]
      const worst = Math.min(...behind.map(b => contrastRatio(word, over(rgba(b), appBg))))
      const sliceRescue = slice && worst < 3 && bg && contrastRatio(word, over(rgba(bg), appBg)) >= 3
      if (worst < 3 && !sliceRescue) {
        report('silent', `${part}${Array.isArray(style[part]) ? `[${index % style[part].length}]` : ''} の文字が下地に対して ${worst.toFixed(1)}:1（3:1 未満）。この規則はアプリの色で描かれる（${mode === 'dark' ? 'ダーク' : 'ライト'}）`)
        return
      }
      th.sliceUnderWords = sliceRescue
    }
    if (fg) s.color = fg
    if (rule.fontFamily) s.fontFamily = STYLE_FONTS[rule.fontFamily[0]]
    if (rule.fontSize) s.fontSize = `${rule.fontSize}px`
    if (rule.fontWeight) s.fontWeight = STYLE_WEIGHTS[rule.fontWeight]
    if (rule.italic) s.fontStyle = 'italic'
    if (rule.letterSpacing !== undefined) s.letterSpacing = `${rule.letterSpacing}px`
    if (rule.lineHeight) s.lineHeight = `${rule.lineHeight}px`
    if (!r) return
    if (bg && !slice) s.backgroundColor = bg
    if (rule.radius !== undefined && !slice) s.borderRadius = [].concat(rule.radius).map(n => `${n}px`).join(' ')
    if ((rule.borderColor !== undefined || rule.borderWidth) && !slice) {
      s.border = `${rule.borderWidth === undefined ? 1 : rule.borderWidth}px solid ${c('borderColor') || DESIGN[mode].border}`
    }
    const pad = side => rule[`padding${side}`] ?? (side === 'Top' || side === 'Bottom' ? rule.paddingY : rule.paddingX) ?? rule.padding
    const pads = ['Top', 'Right', 'Bottom', 'Left'].map(pad)
    const DEFAULT_PAD = { UserMessage: [9, 14, 9, 14], AssistantMessage: [0, 0, 0, 0], ToolUse: [8, 12, 8, 12] }[part]
    if (pads.some(v => v !== undefined)) s.padding = pads.map((v, i) => `${v !== undefined ? v : DEFAULT_PAD[i]}px`).join(' ')
    else if (part === 'AssistantMessage' && (bg || rule.fill || rule.borderColor || rule.borderWidth)) s.padding = '10px 14px'
    const shadow = rule.shadow && rule.shadow !== 'none' ? `${rule.shadow.x || 0}px ${rule.shadow.y || 0}px ${rule.shadow.blur || 0}px ${styleColor(rule.shadow.color, mode, inputs)}` : rule.shadow === 'none' ? 'none' : ''
    if (shadow && !slice) s.boxShadow = shadow
    if (rule.rotate) {
      // 背の高い箱ほど傾きが小さい（目安）
      const tall = node.textContent.length > 200 ? 0.4 : 1
      s.transform = `rotate(${rule.rotate * tall}deg)`
    }
    if (rule.fill && rule.fill.gradient) {
      const g = rule.fill.gradient
      const stops = g.stops.map((st, i) => (typeof st === 'object' ? `${styleColor(st.color, mode, inputs)} ${st.at * 100}%` : `${styleColor(st, mode, inputs)} ${(i / (g.stops.length - 1)) * 100}%`)).join(', ')
      const img = g.shape === 'radial' ? `radial-gradient(farthest-side, ${stops})` : `linear-gradient(${g.angle ?? 180}deg, ${stops})`
      s.backgroundImage = img
      if (g.size) { s.backgroundSize = `${g.size[0]}px ${g.size[1]}px`; s.backgroundRepeat = g.repeat ? 'repeat' : 'no-repeat' }
      else s.backgroundRepeat = 'no-repeat'
      s.backgroundClip = 'padding-box'
    } else if (rule.fill && rule.fill.vector) {
      const v = rule.fill.vector
      const { url, vb } = svgFromVector(v, mode, inputs)
      if (!slice) {
        s.backgroundImage = url
        s.backgroundSize = v.size ? `${v.size[0]}px ${v.size[1]}px` : '100% 100%'
        s.backgroundRepeat = v.repeat ? 'repeat' : 'no-repeat'
      } else {
        // 9 スライス: 角は 1 回、辺と中央は伸ばす（repeat なら敷き詰め）。箱の形そのものになり、影はその輪郭に沿う
        const sl = [].concat(v.slice); const [t, rr, b, l] = sl.length === 1 ? [sl[0], sl[0], sl[0], sl[0]] : sl
        const scale = v.size ? [v.size[0] / vb[0], v.size[1] / vb[1]] : [1, 1]
        const layer = el('div', 'mm-style-slice')
        Object.assign(layer.style, {
          borderStyle: 'solid', borderWidth: `${t * scale[1]}px ${rr * scale[0]}px ${b * scale[1]}px ${l * scale[0]}px`,
          borderImageSource: url, borderImageSlice: `${t} ${rr} ${b} ${l} fill`, borderImageRepeat: v.repeat ? 'round' : 'stretch',
        })
        if (shadow && shadow !== 'none') layer.style.filter = `drop-shadow(${shadow})`
        s.position = s.position || 'relative'
        s.isolation = 'isolate'
        node.prepend(layer)
        if (th.sliceUnderWords && bg) {
          // 文字が絵に対して 3:1 未満のときは、背景色を絵の上・文字の下にだけ敷く
          const words = el('span', 'mm-style-words')
          for (const n of [...node.childNodes]) if (n !== layer) words.appendChild(n)
          words.style.backgroundColor = bg
          node.appendChild(words)
        }
      }
    }
    node.classList.add('mm-styled')
  }

  /** 文字だけの行（見出し）に Heading 規則を当てる。 */
  function applyTypeRule(node, rule, mode, inputs) {
    if (!rule) return
    const s = node.style
    const fg = rule.color !== undefined ? styleColor(rule.color, mode, inputs) : undefined
    if (fg) s.color = fg
    if (rule.fontFamily) s.fontFamily = STYLE_FONTS[rule.fontFamily[0]]
    if (rule.fontSize) s.fontSize = `${rule.fontSize}px`
    if (rule.fontWeight) s.fontWeight = STYLE_WEIGHTS[rule.fontWeight]
    if (rule.italic) s.fontStyle = 'italic'
    if (rule.letterSpacing !== undefined) s.letterSpacing = `${rule.letterSpacing}px`
    if (rule.lineHeight) s.lineHeight = `${rule.lineHeight}px`
  }

  // ───────────────────────────── 標準描画（next(e) の中身） ─────────────────────────────

  function defaultRender(e, ctx) {
    const s = ctx.surface
    const P = PALETTE[ctx.mode]
    const box = el('div', 'mm-default')
    const sc = ctx.scenarioDefaults
    switch (e.component) {
      case 'ToolUse': {
        const tool = (e.props && e.props.tool) || sc.tool.name
        const arg = (e.props && e.props.summary) || sc.tool.summary
        const result = (e.props && e.props.result) || sc.tool.result
        if (s === 'terminal') {
          const l1 = el('div'); const dot = el('span', '', '⏺ '); dot.style.color = P.success; l1.appendChild(dot); l1.appendChild(el('strong', '', tool)); l1.appendChild(document.createTextNode(`(${arg})`))
          const l2 = el('div', '', `  ⎿  ${result}`); l2.style.opacity = '0.6'
          box.appendChild(l1); box.appendChild(l2)
        } else {
          box.classList.add('mm-d-tool')
          box.appendChild(el('span', 'mm-d-tool-icon', '›_'))
          box.appendChild(el('span', 'mm-d-tool-name', tool)); box.appendChild(el('span', 'mm-d-tool-arg', arg)); box.appendChild(el('span', 'mm-d-tool-result', result))
          if (ctx.theme) applyStyle(box, 'ToolUse', 0, ctx.theme, (l, m) => issue(ctx, l, m))
        }
        break
      }
      case 'UserMessage': {
        const text = (e.props && e.props.text) || sc.user
        if (s === 'terminal') { box.textContent = `> ${text}`; box.style.opacity = '0.75' }
        else {
          box.classList.add('mm-d-user'); box.textContent = text
          if (ctx.theme) applyStyle(box, 'UserMessage', ctx.theme.next('UserMessage'), ctx.theme, (l, m) => issue(ctx, l, m))
        }
        break
      }
      case 'AssistantMessage': {
        const text = (e.props && e.props.text) || sc.assistant
        if (s === 'terminal') { const d = el('span', '', '⏺ '); box.appendChild(d); box.appendChild(document.createTextNode(text)) }
        else {
          box.classList.add('mm-d-assistant')
          if (ctx.theme && ctx.theme.style.Heading) { const hd = el('div', 'mm-d-heading', 'テストの結果'); applyTypeRule(hd, ctx.theme.style.Heading, ctx.theme.mode, ctx.theme.inputs); box.appendChild(hd) }
          box.appendChild(document.createTextNode(text))
          if (ctx.theme) applyStyle(box, 'AssistantMessage', ctx.theme.next('AssistantMessage'), ctx.theme, (l, m) => issue(ctx, l, m))
        }
        break
      }
      case 'Spinner': {
        const t = el('span', '', s === 'terminal' ? '✻ Thinking… (esc to interrupt)' : '✻ Thinking…'); t.style.color = P.claude
        box.appendChild(t)
        break
      }
      case 'StatusLine': box.textContent = (e.props && e.props.text) || ''; box.style.opacity = '0.6'; break
      default: return document.createDocumentFragment()
    }
    return box
  }

  // ───────────────────────────── フックの実行 ─────────────────────────────

  async function runSite(app, site, surface, props, extra) {
    const hook = app.config.sites && app.config.sites[site]
    const e = Object.freeze({ surface, component: site, requestId: extra.requestId, props: Object.freeze(props), viewport: Object.freeze({ columns: extra.columns }) })
    const next = async ne => ({ __next: NEXT, e: ne || e })
    if (!hook) return { tree: { __next: NEXT, e }, e, hooked: false }
    const $ = app.dollar(surface)
    try {
      const tree = await hook($, e, next)
      return { tree, e, hooked: true }
    } catch (err) {
      return { tree: { __next: NEXT, e }, e, hooked: true, error: err }
    }
  }

  // ───────────────────────────── アプリ ─────────────────────────────

  const ModMock = {
    h,
    clients: {},
    elements: ELEMENTS,
    sites: SITES,
    themeKeys: THEME_KEYS,
    cellWidth,

    /** Raster.cells を作る（本物の Mod で書くコードと同じ形）。fn(x, y) → [codePoint, fg(0xRRGGBB|null), bg(0xRRGGBB|null)] */
    rasterCells(columns, rows, fn) {
      const DEF = 0x01000000
      const words = new Uint32Array(columns * rows * 3)
      for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        const [cp, fg, bg] = fn(x, y)
        const i = (y * columns + x) * 3
        words[i] = typeof cp === 'string' ? cp.codePointAt(0) : cp
        words[i + 1] = fg == null ? DEF : fg
        words[i + 2] = bg == null ? DEF : bg
      }
      const bytes = new Uint8Array(words.buffer)
      let bin = ''
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
      return btoa(bin)
    },

    mount(config) {
      const app = new App(config)
      app.start()
      return app
    },
  }

  class App {
    constructor(config) {
      this.config = config
      const names = Object.keys(config.scenarios || { 既定: {} })
      this.scenarioNames = names
      this.scenario = names[0]
      this.states = {}
      for (const n of names) this.states[n] = JSON.parse(JSON.stringify((config.scenarios || {})[n] || {}))
      const saved = (() => { try { return JSON.parse(localStorage.getItem('mod-mock:' + (config.name || '')) || '{}') } catch (_) { return {} } })()
      this.view = Object.assign({ surface: 'both', mode: 'dark', columns: 100, fullscreen: true, placement: config.pane ? 'dock' : 'closed', working: false, theme: true }, saved)
      // URL でも指定できる（共有・スクリーンショット用）: ?surface=desktop&mode=light&placement=widget&columns=80&scenario=名前&working=1
      try {
        const q = new URLSearchParams(location.search)
        for (const k of ['surface', 'mode', 'placement']) if (q.has(k)) this.view[k] = q.get(k)
        if (q.has('columns')) this.view.columns = Number(q.get('columns'))
        for (const k of ['fullscreen', 'working', 'theme']) if (q.has(k)) this.view[k] = q.get(k) === '1'
        if (q.has('scenario') && names.includes(q.get('scenario'))) this.scenario = q.get('scenario')
      } catch (_) {}
      if (!names.includes(this.scenario)) this.scenario = names[0]
      this.toasts = []
    }

    save() { try { localStorage.setItem('mod-mock:' + (this.config.name || ''), JSON.stringify(this.view)) } catch (_) {} }

    get state() { return this.states[this.scenario] }

    /** $.theme.set に渡す値（config.theme はオブジェクトか、状態を受け取る関数）。 */
    themeArgs() {
      const t = this.config.theme
      if (!t) return undefined
      try { return typeof t === 'function' ? t(this.state) : t } catch (err) { console.error(err); return undefined }
    }

    /** 検証して、当てられる style ならアプリ版の描画用の情報を返す。 */
    checkTheme(issues) {
      const args = this.themeArgs()
      this.themeOk = false
      if (!args || !args.style) return
      const before = issues.length
      validateStyle(args.style, (level, message) => issues.push({ level, where: 'アプリ版 › テーマ（$.theme.set）', message, site: 'theme', surface: 'desktop' }), args.colors && args.colors.inputs)
      if (args.overrideColorScheme !== undefined && !['light', 'dark'].includes(args.overrideColorScheme)) issues.push({ level: 'skip', where: 'アプリ版 › テーマ（$.theme.set）', message: 'overrideColorScheme は light | dark', site: 'theme', surface: 'desktop' })
      const bad = issues.slice(before).some(i => i.level === 'skip')
      if (bad) issues.push({ level: 'info', where: 'アプリ版 › テーマ（$.theme.set）', message: '範囲外の値があると $.theme.set は throw して何も設定しない。モックも style を当てずに描いている', site: 'theme', surface: 'desktop' })
      issues.push({ level: 'info', where: 'アプリ版 › テーマ（$.theme.set）', message: 'style は会話の行（吹き出し・返答・見出し・ツール行）だけを変える。許可の確認・質問・コードブロック・入力欄はアプリの見た目のまま。アクセシビリティ設定（フォント・高コントラスト）と印刷では外れる。ターミナル版の会話の行は変わらない。style を受け付けない古いビルドは set ごと throw するので、catch して style なしで設定し直す', site: 'theme', surface: 'desktop' })
      this.themeOk = !bad && this.view.theme
    }

    /** アプリ版の描画コンテキストに渡すテーマの情報（行ごとに規則を順に配る）。 */
    themeCtx(mode) {
      if (!this.themeOk) return undefined
      const args = this.themeArgs()
      const counters = {}
      return { style: args.style, inputs: args.colors && args.colors.inputs, mode, next: part => (counters[part] = (counters[part] ?? -1) + 1) }
    }

    /** 画面の配色（overrideColorScheme が付いたテーマはその配色に固定する）。 */
    desktopMode() {
      const args = this.themeOk ? this.themeArgs() : undefined
      return (args && args.overrideColorScheme) || this.view.mode
    }

    dollar(surface) {
      const app = this
      return {
        ui: {
          resolve: e => resolveTable((e && e.surface) || surface),
          toast: text => { app.toasts.push(String(text)) },
          copy: args => { app.flash = `コピーしました: ${String((args && args.text) || '').slice(0, 40)}`; return Promise.resolve({ isCopied: true }) },
          ask: (question, options) => Promise.resolve(Array.isArray(options) ? options[0] : (options && options.options ? options.options[0] : '')),
          status: text => { app.statusText = text },
          open: () => ({ isPlaced: true }),
          close: () => { app.view.placement = 'closed'; app.rerender() },
          invalidate: () => app.rerender(),
        },
        mock: {
          get state() { return app.state },
          set(patch) { Object.assign(app.state, typeof patch === 'function' ? patch(app.state) : patch) },
          get isWorking() { return app.view.working },
        },
      }
    }

    start() {
      document.title = this.config.title || `${this.config.name} モック`
      this.root = document.getElementById('mod-mock') || document.body.appendChild(el('div'))
      this.root.classList.add('mm-root')
      this.rerender()
    }

    act(fn, quiet) {
      try { const r = fn(); if (r && r.then) r.then(() => !quiet && this.rerender()); else if (!quiet) this.rerender() }
      catch (err) { console.error(err); this.rerender() }
    }

    async rerender() {
      const token = (this._tok = (this._tok || 0) + 1)
      this.toasts = []
      this.statusText = undefined
      const cfg = this.config
      if (typeof cfg.toasts === 'function') for (const t of cfg.toasts(this.state) || []) this.toasts.push(String(t))
      if (typeof cfg.status === 'function') this.statusText = cfg.status(this.state)
      if (this.flash) { this.toasts.push(this.flash); this.flash = undefined }
      const surfaces = this.view.surface === 'both' ? SURFACES : [this.view.surface]
      const built = []
      const issues = []
      this.checkTheme(issues)
      for (const surface of surfaces) {
        const ctxIssues = []
        const frame = await (surface === 'desktop' ? this.buildDesktop(ctxIssues) : this.buildTerminal(ctxIssues))
        built.push(frame)
        issues.push(...ctxIssues)
      }
      if (token !== this._tok) return
      // 範囲外のサイト
      for (const site of Object.keys(cfg.sites || {})) {
        if (!SITES[site]) issues.push({ level: 'skip', where: site, message: `${site} は${SPEC.sites[site] ? '本物にはあるが、モックでは描けない' : '存在しない描画サイト'}（モックで描けるのは ${Object.keys(SITES).join(', ')}）`, site, surface: '-' })
      }
      this.paint(built, issues)
    }

    renderTreeInto(container, res, ctxBase, issues) {
      const ctx = makeCtx(Object.assign({ act: (fn, q) => this.act(fn, q), renderDefault: defaultRender, scenarioDefaults: this.defaults() }, ctxBase))
      ctx.issues = issues
      if (res.error) {
        issue(ctx, 'skip', `フックが throw した: ${res.error && res.error.message}`)
      }
      const before = issues.length
      ctx.tree = { blur: 0, hasNext: containsNext(res.tree) }
      const frag = render(res.tree, ctx, 'Box')
      const node = el('div', 'mm-site')
      node.dataset.site = ctxBase.site
      node.appendChild(frag)
      if (ctx.hoverRules.length) { const st = el('style'); st.textContent = ctx.hoverRules.join('\n'); node.appendChild(st) }
      if (issues.slice(before).some(i => i.level === 'skip')) { node.classList.add('mm-has-skip'); node.title = 'エンジンならこのフックはスキップされる（検証パネル参照）' }
      if (res.hooked && ctxBase.label !== false) node.classList.add('mm-hooked')
      container.appendChild(node)
      return node
    }

    defaults() {
      const d = this.config.transcript || {}
      return {
        user: d.user || 'テストを実行して、失敗したら直して',
        assistant: d.assistant || 'テストを実行します。',
        tool: Object.assign({ name: 'Bash', summary: 'npm test', result: '42 passed (1.2s)' }, d.tool || {}),
      }
    }

    // ── アプリ版 ──
    // Claude デスクトップアプリの Code タブを模した画面。フックが描く場所以外（サイドバー・会話・入力欄）は飾り。
    async buildDesktop(issues) {
      const v = this.view
      const S = 'desktop'
      const cfg = this.config
      const frame = el('div', 'mm-frame mm-desktop')
      const mode = this.desktopMode()
      frame.dataset.mode = mode
      this.applyDesktopPalette(frame, mode)
      const theme = this.themeCtx(mode)

      // タイトルバー
      const bar = el('div', 'mm-d-titlebar')
      bar.appendChild(el('span', 'mm-d-dots', '● ● ●'))
      const tabs = el('div', 'mm-d-apptabs')
      for (const [t, on] of [['Chat', false], ['Code', true]]) tabs.appendChild(el('span', on ? 'on' : '', t))
      bar.appendChild(tabs)
      bar.appendChild(el('span', 'mm-d-title', (cfg.session && cfg.session.title) || 'テストの失敗を直す'))
      frame.appendChild(bar)

      const shell = el('div', 'mm-d-shell')
      frame.appendChild(shell)

      // サイドバー（セッション一覧）
      const side = el('aside', 'mm-d-side')
      const newBtn = el('div', 'mm-d-new', '＋ 新しいセッション')
      side.appendChild(newBtn)
      side.appendChild(el('div', 'mm-d-side-cap', '今日'))
      const sessions = (cfg.session && cfg.session.list) || [['テストの失敗を直す', 'run', true], ['README の更新', 'done', false], ['依存関係の整理', 'wait', false]]
      for (const [name, st, on] of sessions) {
        const row = el('div', `mm-d-sess${on ? ' on' : ''}`)
        row.appendChild(el('span', `mm-d-sess-dot ${st}`))
        row.appendChild(el('span', 'mm-d-sess-name', name))
        side.appendChild(row)
      }
      shell.appendChild(side)

      const body = el('div', 'mm-d-body')
      const main = el('div', 'mm-d-main')
      body.appendChild(main)
      shell.appendChild(body)

      // セッションのヘッダー
      const head = el('div', 'mm-d-head')
      head.appendChild(el('span', 'mm-d-head-title', (cfg.session && cfg.session.title) || 'テストの失敗を直す'))
      head.appendChild(el('span', 'mm-d-chip', '⎇ fix/tests'))
      const diff = el('span', 'mm-d-chip mm-d-diff')
      const add = el('span', 'add', '+12'); const del = el('span', 'del', '−3')
      diff.appendChild(add); diff.appendChild(document.createTextNode(' ')); diff.appendChild(del)
      head.appendChild(diff)
      main.appendChild(head)

      const transcript = el('div', 'mm-d-transcript')
      main.appendChild(transcript)

      const paneOn = cfg.pane && v.placement !== 'closed'
      const paneCols = v.placement === 'widget' ? 26 : 44
      const mainCols = paneOn && v.placement === 'dock' ? 80 : 110
      const base = { surface: S, mode, theme }
      const run = (site, props, extra) => runSite(this, site, S, props, Object.assign({ columns: 160 }, extra))
      const styleIssues = (l, m) => issues.push({ level: l, where: 'アプリ版 › テーマ（$.theme.set）', message: m, site: 'theme', surface: S })

      // テーマで規則のリストを使うときは、前のやりとりも描いて規則の配られ方を見せる
      if (theme && (Array.isArray(theme.style.UserMessage) || Array.isArray(theme.style.AssistantMessage))) {
        const u = el('div', 'mm-default mm-d-user mm-d-past', '前回のテストの結果を見せて')
        applyStyle(u, 'UserMessage', theme.next('UserMessage'), theme, styleIssues)
        const a = el('div', 'mm-default mm-d-assistant mm-d-past', '前回は 40 件が成功し、2 件が失敗していました。')
        applyStyle(a, 'AssistantMessage', theme.next('AssistantMessage'), theme, styleIssues)
        transcript.appendChild(u); transcript.appendChild(a)
      }

      // 会話（UserMessage → AssistantMessage → 飾りのツール行 → ToolUse）
      this.renderTreeInto(transcript, await run('UserMessage', { isExpanded: false }, {}), Object.assign({ site: 'UserMessage' }, base), issues)
      this.renderTreeInto(transcript, await run('AssistantMessage', { isExpanded: false }, {}), Object.assign({ site: 'AssistantMessage' }, base), issues)
      const group = el('div', 'mm-d-toolgroup')
      for (const [name, arg, res] of [['Read', 'src/math.test.ts', '84 行'], ['Edit', 'src/math.ts', '+12 −3']]) {
        const row = el('div', 'mm-default mm-d-tool mm-d-tool-static')
        row.appendChild(el('span', 'mm-d-tool-icon', name === 'Read' ? '◱' : '✎'))
        row.appendChild(el('span', 'mm-d-tool-name', name)); row.appendChild(el('span', 'mm-d-tool-arg', arg)); row.appendChild(el('span', 'mm-d-tool-result', res))
        if (theme) applyStyle(row, 'ToolUse', 0, theme, () => {})
        group.appendChild(row)
      }
      this.renderTreeInto(group, await run('ToolUse', { isExpanded: false }, {}), Object.assign({ site: 'ToolUse' }, base), issues)
      if (theme && theme.style.ToolUse) group.classList.add('mm-d-toolgroup-styled')
      transcript.appendChild(group)
      if (v.working) this.renderTreeInto(transcript, await run('Spinner', {}, {}), Object.assign({ site: 'Spinner' }, base), issues)

      // ContextMenu（アシスタント行の右クリックを想定）
      if (cfg.sites && cfg.sites.ContextMenu) {
        const res = await run('ContextMenu', { row: { component: 'AssistantMessage', requestId: 'msg_1' } }, {})
        const menu = el('div', 'mm-d-menu')
        menu.appendChild(el('div', 'mm-d-menu-cap', '右クリックメニュー（アシスタントの行）'))
        for (const t of ['コピー', 'ここから分岐']) menu.appendChild(el('div', 'mm-d-menu-item', t))
        menu.appendChild(el('div', 'mm-d-menu-sep'))
        const ctxCheck = makeCtx(Object.assign({ site: 'ContextMenu' }, base)); ctxCheck.issues = issues
        // 返せるのは next(e)・Button・Link と、それを入れた Box。配列はエンジンが「ツリーの要素ではない」と拒否する
        const isRow = n => !n || (Array.isArray(n) ? n.every(isRow) : n.__next === NEXT || (n.$$ === ELEMENT && !!n.type && (['Button', 'Link'].includes(n.type.name) || (n.type.name === 'Box' && [].concat((n.props && n.props.children) || n.children || []).every(isRow)))))
        if (Array.isArray(res.tree)) issue(ctxCheck, 'skip', 'ContextMenu は配列を返せない。Button / Link を Box（flexDirection: "column"）にまとめる')
        else if (!isRow(res.tree)) issue(ctxCheck, 'skip', 'ContextMenu に置けるのは Button / Link と、それを入れた Box だけ')
        this.renderTreeInto(menu, res, Object.assign({ site: 'ContextMenu', siteElements: ['Box', 'Button', 'Link', 'Text'] }, base), issues)
        transcript.appendChild(menu)
      }

      // 帯 + 入力欄
      const dock = el('div', 'mm-d-dock')
      const bandRes = await run('AbovePrompt', { isWorking: v.working, isCollapsed: false, hasSurvey: false, maxRows: 12, bodyColumns: mainCols - 5 }, { requestId: 'band' })
      if (bandRes.hooked) {
        const band = el('div', 'mm-d-band')
        this.renderTreeInto(band, bandRes, Object.assign({ site: 'AbovePrompt' }, base), issues)
        dock.appendChild(band)
      }
      const promptRow = el('div', 'mm-d-prompt-row')
      const prompt = el('div', 'mm-d-prompt')
      prompt.appendChild(el('div', 'mm-d-input', 'Claude に返信…'))
      const tools = el('div', 'mm-d-prompt-tools')
      tools.appendChild(el('span', 'mm-d-icon', '＋'))
      tools.appendChild(el('span', 'mm-d-pill', '⏵⏵ Auto'))
      tools.appendChild(el('span', 'mm-d-spacer'))
      tools.appendChild(el('span', 'mm-d-pill', 'Opus 5.5'))
      tools.appendChild(el('span', 'mm-d-send', '↑'))
      prompt.appendChild(tools)
      promptRow.appendChild(prompt)
      const besideRes = await run('BesidePrompt', {}, { requestId: 'beside' })
      if (besideRes.hooked) {
        const beside = el('div', 'mm-d-beside')
        this.renderTreeInto(beside, besideRes, Object.assign({ site: 'BesidePrompt', siteElements: ['Box', 'Text', 'Client'], noHover: true }, base), issues)
        promptRow.appendChild(beside)
      }
      dock.appendChild(promptRow)
      main.appendChild(dock)

      // Pane
      if (paneOn) {
        const res = await run('Pane', { title: cfg.pane.title || cfg.pane.id, isFocused: false, bodyColumns: paneCols, placement: v.placement }, { requestId: cfg.pane.id })
        const pane = el('div', v.placement === 'widget' ? 'mm-d-widget' : (v.placement === 'inline' ? 'mm-d-pane-inline' : 'mm-d-pane'))
        const ph = el('div', 'mm-d-pane-head')
        const tab = el('span', 'mm-d-pane-tab', cfg.pane.title || cfg.pane.id)
        ph.appendChild(tab)
        ph.appendChild(el('span', 'mm-d-pane-x', v.placement === 'widget' ? '⤢' : '×'))
        pane.appendChild(ph)
        const pb = el('div', 'mm-d-pane-body')
        this.renderTreeInto(pb, res, Object.assign({ site: 'Pane', placement: v.placement }, base), issues)
        pane.appendChild(pb)
        if (v.placement === 'dock') body.appendChild(pane)
        else if (v.placement === 'inline') dock.insertBefore(pane, dock.firstChild)
        else main.appendChild(pane)
      }

      // トースト
      if (this.toasts.length) {
        const ts = el('div', 'mm-d-toasts')
        for (const t of this.toasts) { const n = el('div', 'mm-d-toast'); n.appendChild(el('span', 'mm-d-toast-name', cfg.name || 'mod')); n.appendChild(el('span', '', t)); ts.appendChild(n) }
        frame.appendChild(ts)
      }
      for (const site of ['StatusLine', 'Placed']) {
        if (cfg.sites && cfg.sites[site]) issues.push({ level: 'info', where: `${SURFACE_LABEL[S]} › ${site}`, message: `${site} はアプリ版には描かれない。アプリ版では ${site === 'StatusLine' ? 'BesidePrompt か Pane の widget' : 'AbovePrompt か ToolUse'} で代わりを考える`, site, surface: S })
      }
      return { surface: S, node: frame }
    }

    applyDesktopPalette(frame, mode) {
      const p = this.config.desktopPalette && this.config.desktopPalette[mode || this.view.mode]
      if (!p) return
      const map = { bg: '--mm-bg', surface: '--mm-surface', text: '--mm-fg', muted: '--mm-muted', accent: '--mm-accent', border: '--mm-border' }
      for (const k of Object.keys(p)) if (map[k]) frame.style.setProperty(map[k], p[k])
    }

    // ── ターミナル版 ──
    async buildTerminal(issues) {
      const v = this.view
      const S = 'terminal'
      const cols = v.columns
      const frame = el('div', 'mm-frame mm-terminal')
      frame.dataset.mode = v.mode
      frame.style.setProperty('--mm-cols', cols)
      const P = PALETTE[v.mode]
      const paneOn = this.config.pane && v.placement !== 'closed'
      const canDock = v.fullscreen && cols >= 110
      let placement = v.placement === 'widget' ? 'inline' : v.placement
      if (placement === 'dock' && !canDock) placement = 'inline'
      const paneCols = placement === 'dock' ? Math.floor(cols * 0.4) : cols
      const leftCols = paneOn && placement === 'dock' ? cols - paneCols - 1 : cols
      const base = { surface: S, mode: v.mode }
      const run = (site, props, extra) => runSite(this, site, S, props, Object.assign({ columns: cols }, extra))

      const ruler = el('div', 'mm-t-ruler')
      ruler.textContent = `${cols} 列${v.fullscreen ? '・フルスクリーン' : ''}${paneOn ? `・Pane=${placement}${v.placement !== placement ? `（${v.placement} は不可）` : ''}` : ''}`
      frame.appendChild(ruler)

      const body = el('div', 'mm-t-body')
      const left = el('div', 'mm-t-left')
      left.style.width = `calc(${leftCols} * var(--mm-cw))`
      body.appendChild(left)
      frame.appendChild(body)

      const header = el('div', 'mm-t-line'); const star = el('span', '', '✻ '); star.style.color = P.claude; header.appendChild(star); header.appendChild(el('span', '', 'Claude Code')); header.style.opacity = '.8'
      left.appendChild(header)
      left.appendChild(el('div', 'mm-t-gap'))
      for (const site of ['UserMessage', 'AssistantMessage', 'ToolUse']) {
        const res = await run(site, { isExpanded: false }, {})
        this.renderTreeInto(left, res, Object.assign({ site }, base), issues)
        left.appendChild(el('div', 'mm-t-gap'))
      }
      if (this.config.sites && this.config.sites.Placed) {
        this.renderTreeInto(left, await run('Placed', {}, { requestId: 'placed' }), Object.assign({ site: 'Placed' }, base), issues)
        left.appendChild(el('div', 'mm-t-gap'))
      }
      if (v.working) { this.renderTreeInto(left, await run('Spinner', {}, {}), Object.assign({ site: 'Spinner' }, base), issues); left.appendChild(el('div', 'mm-t-gap')) }

      const paneNode = async () => {
        const res = await run('Pane', { title: this.config.pane.title || this.config.pane.id, isFocused: false, bodyColumns: paneCols - 4, placement }, { requestId: this.config.pane.id })
        const pane = el('div', 'mm-t-pane')
        const head = el('div', 'mm-t-pane-head')
        head.appendChild(el('span', '', ` ${this.config.pane.title || this.config.pane.id} `))
        head.appendChild(el('span', '', '[x]'))
        pane.appendChild(head)
        this.renderTreeInto(pane, res, Object.assign({ site: 'Pane', placement }, base), issues)
        return pane
      }
      if (paneOn && placement === 'inline') left.appendChild(await paneNode())

      const bandRes = await run('AbovePrompt', { isWorking: v.working, isCollapsed: false, hasSurvey: false, maxRows: 12, bodyColumns: leftCols - 5 }, { requestId: 'band' })
      if (bandRes.hooked) {
        const band = el('div', 'mm-t-band')
        this.renderTreeInto(band, bandRes, Object.assign({ site: 'AbovePrompt' }, base), issues)
        band.appendChild(el('span', 'mm-t-band-mark', '[-]'))
        left.appendChild(band)
      }
      const promptRow = el('div', 'mm-t-prompt-row')
      const prompt = el('div', 'mm-t-prompt', '> ')
      prompt.style.borderColor = P.promptBorder
      promptRow.appendChild(prompt)
      if (this.config.sites && this.config.sites.BesidePrompt) {
        if (v.fullscreen) {
          const res = await run('BesidePrompt', {}, { requestId: 'beside' })
          const beside = el('div', 'mm-t-beside')
          this.renderTreeInto(beside, res, Object.assign({ site: 'BesidePrompt', siteElements: ['Box', 'Text', 'Client', 'Image'], noHover: true }, base), issues)
          promptRow.appendChild(beside)
        } else issues.push({ level: 'info', where: `${SURFACE_LABEL[S]} › BesidePrompt`, message: 'BesidePrompt はターミナルのフルスクリーン時だけ描かれる。通常時の代わり（StatusLine / AbovePrompt）を用意する', site: 'BesidePrompt', surface: S })
      }
      left.appendChild(promptRow)

      // StatusLine
      const statusRes = await run('StatusLine', { text: this.statusText || '' }, {})
      if (statusRes.hooked || this.statusText) {
        const st = el('div', 'mm-t-status')
        this.renderTreeInto(st, statusRes, Object.assign({ site: 'StatusLine' }, base), issues)
        left.appendChild(st)
      }
      for (const t of this.toasts) { const n = el('div', 'mm-t-toast', `  ${t}`); left.appendChild(n) }

      if (paneOn && placement === 'dock') {
        const p = await paneNode()
        p.style.width = `calc(${paneCols} * var(--mm-cw))`
        body.appendChild(p)
      }
      if (this.config.sites && this.config.sites.ContextMenu) issues.push({ level: 'info', where: `${SURFACE_LABEL[S]} › ContextMenu`, message: 'ContextMenu はターミナルにない。コマンド（$.command.register）か Button の hotkey で代わりを用意する', site: 'ContextMenu', surface: S })
      return { surface: S, node: frame }
    }

    // ── 画面全体 ──
    paint(built, issues) {
      const cfg = this.config
      const v = this.view
      const root = this.root
      root.textContent = ''
      root.dataset.mode = v.mode

      const top = el('header', 'mm-top')
      const title = el('div', 'mm-top-title')
      title.appendChild(el('strong', '', cfg.title || cfg.name || 'Mod モック'))
      if (cfg.description) title.appendChild(el('span', 'mm-top-desc', cfg.description))
      top.appendChild(title)
      const controls = el('div', 'mm-controls')
      const seg = (label, key, options) => {
        const g = el('div', 'mm-seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', label)
        g.appendChild(el('span', 'mm-seg-label', label))
        for (const [val, text] of options) {
          const b = el('button', v[key] === val ? 'on' : '', text); b.type = 'button'
          b.addEventListener('click', () => { v[key] = val; this.save(); this.rerender() })
          g.appendChild(b)
        }
        controls.appendChild(g)
      }
      seg('表示', 'surface', [['both', '並べる'], ['desktop', 'アプリ版'], ['terminal', 'ターミナル版']])
      if (this.scenarioNames.length > 1) {
        const g = el('div', 'mm-seg'); g.appendChild(el('span', 'mm-seg-label', '場面'))
        for (const n of this.scenarioNames) { const b = el('button', this.scenario === n ? 'on' : '', n); b.type = 'button'; b.addEventListener('click', () => { this.scenario = n; this.rerender() }); g.appendChild(b) }
        controls.appendChild(g)
      }
      if (cfg.pane) seg('Pane', 'placement', [['dock', 'dock'], ['inline', 'inline'], ['widget', 'widget'], ['closed', '閉じる']])
      seg('配色', 'mode', [['dark', 'ダーク'], ['light', 'ライト']])
      seg('端末幅', 'columns', [[80, '80'], [100, '100'], [120, '120']])
      const toggles = el('div', 'mm-seg')
      for (const [key, text] of [['fullscreen', 'フルスクリーン'], ['working', '処理中'], ...(cfg.theme ? [['theme', 'テーマ']] : [])]) {
        const lab = el('label', 'mm-check'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = !!v[key]
        cb.addEventListener('change', () => { v[key] = cb.checked; this.save(); this.rerender() })
        lab.appendChild(cb); lab.appendChild(document.createTextNode(text)); toggles.appendChild(lab)
      }
      const reset = el('button', 'mm-reset', '状態を戻す'); reset.type = 'button'
      reset.addEventListener('click', () => { this.states[this.scenario] = JSON.parse(JSON.stringify((cfg.scenarios || {})[this.scenario] || {})); this.rerender() })
      toggles.appendChild(reset)
      controls.appendChild(toggles)
      top.appendChild(controls)
      root.appendChild(top)

      const stage = el('main', 'mm-stage')
      stage.dataset.count = built.length
      for (const b of built) {
        const col = el('section', 'mm-col')
        col.appendChild(el('h2', 'mm-col-title', SURFACE_LABEL[b.surface]))
        col.appendChild(b.node)
        stage.appendChild(col)
      }
      root.appendChild(stage)

      // 検証パネル
      const panel = el('section', 'mm-issues')
      const counts = {}
      for (const i of issues) counts[i.level] = (counts[i.level] || 0) + 1
      const head = el('h2', '', '検証')
      const summary = el('span', 'mm-issue-summary', issues.length ? Object.keys(LEVEL).filter(l => counts[l]).map(l => `${LEVEL[l].mark} ${LEVEL[l].label} ${counts[l]}`).join('　') : '✓ Mod で表現できる範囲に収まっています')
      head.appendChild(summary)
      panel.appendChild(head)
      const order = Object.keys(LEVEL)
      const list = el('ul')
      for (const i of issues.slice().sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level))) {
        const li = el('li', `mm-issue mm-${i.level}`)
        li.appendChild(el('span', 'mm-issue-mark', LEVEL[i.level].mark))
        li.appendChild(el('span', 'mm-issue-where', i.where))
        li.appendChild(el('span', 'mm-issue-msg', i.message))
        list.appendChild(li)
      }
      panel.appendChild(list)
      const legend = el('p', 'mm-legend')
      legend.textContent = order.map(l => `${LEVEL[l].mark} ${LEVEL[l].label}: ${LEVEL[l].desc}`).join(' ／ ')
      panel.appendChild(legend)

      // サイト × サーフェス表
      const used = Object.keys(cfg.sites || {}).filter(s => SITES[s])
      if (used.length) {
        const t = el('table', 'mm-matrix')
        const hr = el('tr'); hr.appendChild(el('th', '', '描画サイト'))
        for (const s of SURFACES) hr.appendChild(el('th', '', SURFACE_LABEL[s]))
        hr.appendChild(el('th', '', 'メモ'))
        t.appendChild(hr)
        for (const site of used) {
          const tr = el('tr'); tr.appendChild(el('td', '', site))
          for (const s of SURFACES) {
            const avail = SITES[site][s]
            const bad = issues.some(i => i.site === site && i.surface === s && i.level === 'skip')
            tr.appendChild(el('td', bad ? 'bad' : '', !avail ? '–' : bad ? '✗' : avail === 'fullscreen' ? '✓（フルスクリーン）' : '✓'))
          }
          tr.appendChild(el('td', 'note', SITES[site].note))
          t.appendChild(tr)
        }
        panel.appendChild(t)
      }
      root.appendChild(panel)
    }
  }

  // 公開
  window.ModMock = ModMock
  window.h = h
})()

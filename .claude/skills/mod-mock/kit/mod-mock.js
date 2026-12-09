/*
 * mod-mock.js — Claude Mod の表示モックを「Mod で表現できる範囲」だけで組むためのキット。
 *
 * - 本物の Mod と同じ形 `($, e, next)` のフックと `h(Box, props, ...children)` でツリーを書く。
 *   （JSX はこの h 呼び出しにコンパイルされるので、実装時はほぼそのまま register.tsx に移せる）
 * - `$.ui.resolve(e)` はサーフェスごとの要素テーブルを返す。そのサーフェスにない要素や
 *   存在しない prop・値を使うと検証パネルに出る（エンジンならフックがスキップされるもの）。
 * - 要素・props・サイトの範囲は Claude Code 2.1.335 の型定義（claude-code/index.d.ts）に合わせている。
 *   ビルドが上がったら reference.md と、このファイル先頭のテーブルを更新する。
 *
 * 依存なし。file:// で開いても、Artifact として公開しても動く。
 */
;(function () {
  'use strict'

  // ───────────────────────────── 範囲の定義（型定義 2.1.335 由来） ─────────────────────────────

  const SURFACES = ['desktop', 'terminal']
  const SURFACE_LABEL = { desktop: 'アプリ版', terminal: 'ターミナル版' }

  /** サーフェスごとに `$.ui.resolve(e)` が返す要素。Shader は Backdrop 専用なので扱わない。 */
  const ELEMENTS = {
    desktop: ['Box', 'Text', 'Button', 'Link', 'Input', 'Select', 'Code', 'Markdown', 'Progress', 'Client', 'Svg'],
    terminal: ['Box', 'Text', 'Button', 'Link', 'Input', 'Select', 'Code', 'Markdown', 'Progress', 'Client', 'Raster', 'Image'],
  }
  /** Client モジュールが描けるツリーの要素（型定義 ClientElements）。 */
  const CLIENT_ELEMENTS = ['Box', 'Text', 'Button', 'Link', 'Input', 'Select', 'Code', 'Markdown']
  const ALL_ELEMENTS = ['Box', 'Text', 'Button', 'Link', 'Input', 'Select', 'Code', 'Markdown', 'Progress', 'Client', 'Svg', 'Raster', 'Image', 'Shader']

  /** 描画サイトとサーフェス。terminalFullscreen は「ターミナルのフルスクリーン時だけ」。 */
  const SITES = {
    Pane: { desktop: true, terminal: true, note: '$.ui.open({ id, title }) で開き { component: "Pane", requestId: id } で描く' },
    AbovePrompt: { desktop: true, terminal: true, note: 'プロンプトの上の帯。Mod ごとに 1 行' },
    BesidePrompt: { desktop: true, terminal: 'fullscreen', note: 'プロンプトの右。Box / Text / Client のみ、hover 不可' },
    StatusLine: { desktop: false, terminal: true, note: 'プロンプト下のステータス行（e.props.text）' },
    Placed: { desktop: false, terminal: true, note: '$.ui.place({ id }) でトランスクリプト末尾に残す行' },
    ContextMenu: { desktop: true, terminal: false, note: '右クリックメニュー。Button / Link を返す' },
    ToolUse: { desktop: true, terminal: true, note: 'ツール行。await next(e) を含めて元の行を残す' },
    UserMessage: { desktop: true, terminal: true, note: 'ユーザーの行' },
    AssistantMessage: { desktop: true, terminal: true, note: 'アシスタントの行' },
    Spinner: { desktop: true, terminal: true, note: '処理中の表示' },
  }

  const E = (...values) => ({ enum: values })
  const SPACE_TOKENS = { xs: 0.5, sm: 1, md: 2, lg: 3, xl: 4 }
  const BORDER_STYLES = ['single', 'double', 'round', 'bold', 'classic', 'arrow', 'dashed', 'quote']
  const THEME_KEYS = ['text', 'inverseText', 'inactive', 'subtle', 'suggestion', 'remember', 'success', 'error', 'warning', 'merged', 'claude', 'permission', 'planMode', 'autoAccept', 'promptBorder', 'bashBorder', 'ide', 'diffAdded', 'diffRemoved', 'diffAddedDimmed', 'diffRemovedDimmed', 'diffAddedWord', 'diffRemovedWord']

  const spaceProps = {}
  for (const k of ['gap', 'columnGap', 'rowGap', 'margin', 'marginX', 'marginY', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'padding', 'paddingX', 'paddingY', 'paddingTop', 'paddingBottom', 'paddingLeft', 'paddingRight']) spaceProps[k] = 'space'

  const TEXT_STYLE = {
    color: 'color', backgroundColor: 'color', dimColor: 'bool', bold: 'bool', italic: 'bool', underline: 'bool', strikethrough: 'bool', inverse: 'bool',
  }
  const PROPS = {
    Box: Object.assign({
      key: 'str', hover: 'boxHover', position: E('relative', 'absolute'), top: 'num', left: 'num', right: 'num', bottom: 'num', anchor: E('above'),
      flexDirection: E('row', 'column', 'row-reverse', 'column-reverse'), flexGrow: 'num', flexShrink: 'num', flexWrap: E('nowrap', 'wrap', 'wrap-reverse'),
      alignItems: E('flex-start', 'center', 'flex-end', 'stretch'), alignSelf: E('flex-start', 'center', 'flex-end', 'auto'),
      justifyContent: E('flex-start', 'center', 'flex-end', 'space-between', 'space-around', 'space-evenly'),
      width: 'size', height: 'size', minWidth: 'size', minHeight: 'size',
      borderStyle: 'border', borderColor: 'color', borderDimColor: 'bool', backgroundColor: 'color',
      overflow: E('visible', 'hidden'), overflowX: E('visible', 'scroll'), display: E('flex', 'none'), mono: 'bool', blur: 'num',
    }, spaceProps),
    Text: Object.assign({
      key: 'str', hover: 'textHover', size: E('caption', 'footnote', 'body', 'heading', 'title'), weight: E('regular', 'medium', 'semibold', 'bold'),
      mono: 'bool', tabular: 'bool', dir: E('ltr', 'rtl'),
      wrap: E('wrap', 'end', 'middle', 'truncate', 'truncate-start', 'truncate-middle', 'truncate-end', 'clip'), maxLines: 'num',
    }, TEXT_STYLE),
    Button: { key: 'str', label: 'str', hotkey: 'hotkey', action: 'str', plain: E(true), dimColor: 'bool', variant: E('primary', 'secondary'), role: E('dismiss'), autoFocus: E(true), hover: 'textHover', onPress: 'fn' },
    Link: { key: 'str', href: 'str', label: 'str' },
    Input: { key: 'str', label: 'str', placeholder: 'str', value: 'str', submitLabel: 'str', rows: 'num', autoFocus: E(true), onInput: 'fn', onSubmit: 'fn' },
    Select: { key: 'str', label: 'str', options: 'options', value: 'str', autoFocus: E(true), onSelect: 'fn' },
    Code: { key: 'str', source: 'str', language: 'str', path: 'str', startLine: 'num', format: E('source', 'diff'), wrap: E('wrap', 'truncate-end') },
    Markdown: { key: 'str', text: 'str', dimColor: 'bool', onLinkPress: 'fn', pressableLinks: 'any' },
    Progress: { key: 'str', label: 'str', value: 'num', max: 'num', valueText: 'str', color: 'color' },
    Client: { key: 'str', module: 'str', props: 'any', width: 'size', height: 'size', flexGrow: 'num' },
    Svg: { key: 'str', source: 'str', alt: 'str', width: 'num', height: 'num', isInteractive: 'bool' },
    Raster: { key: 'str', columns: 'num', rows: 'num', cells: 'str' },
    Image: { key: 'str', source: 'any', columns: 'num', rows: 'num', alt: 'str' },
  }
  const BOX_HOVER = { scope: 'str', borderStyle: 'border', borderColor: 'color', borderDimColor: 'bool', backgroundColor: 'color', display: E('flex'), top: 'num', left: 'num', right: 'num', bottom: 'num' }
  const TEXT_HOVER = Object.assign({ scope: 'str' }, TEXT_STYLE)
  const REQUIRED = {
    Button: ['onPress'], Link: ['href'], Input: ['key', 'onSubmit'], Select: ['key', 'options', 'onSelect'], Code: ['source'], Markdown: ['text'],
    Progress: ['label'], Svg: ['source', 'alt'], Raster: ['key', 'columns', 'rows', 'cells'], Image: ['source', 'columns', 'rows', 'alt'], Client: ['key', 'module'],
  }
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
      if (ALL_ELEMENTS.includes(name)) issue(sub, 'skip', `${name} は ${SURFACE_LABEL[ctx.surface]}にない要素（${ctx.surface === 'terminal' ? 'Svg → Raster / Unicode グリフ' : 'Raster / Image → Svg'} で代替）`)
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
      const n = el('div', 'mm-image')
      n.style.width = cw(p.columns || 10)
      n.style.height = rw(p.rows || 3)
      n.textContent = `[画像] ${p.alt || ''}`
      issue(ctx, 'info', 'Image は kitty / Ghostty / iTerm2 3.5+ だけで画像になり、他の端末では alt の文字が出る')
      return n
    },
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
        }
        break
      }
      case 'UserMessage': {
        const text = (e.props && e.props.text) || sc.user
        if (s === 'terminal') { box.textContent = `> ${text}`; box.style.opacity = '0.75' }
        else { box.classList.add('mm-d-user'); box.textContent = text }
        break
      }
      case 'AssistantMessage': {
        const text = (e.props && e.props.text) || sc.assistant
        if (s === 'terminal') { const d = el('span', '', '⏺ '); box.appendChild(d); box.appendChild(document.createTextNode(text)) }
        else { box.classList.add('mm-d-assistant'); box.textContent = text }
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
      this.view = Object.assign({ surface: 'both', mode: 'dark', columns: 100, fullscreen: true, placement: config.pane ? 'dock' : 'closed', working: false }, saved)
      // URL でも指定できる（共有・スクリーンショット用）: ?surface=desktop&mode=light&placement=widget&columns=80&scenario=名前&working=1
      try {
        const q = new URLSearchParams(location.search)
        for (const k of ['surface', 'mode', 'placement']) if (q.has(k)) this.view[k] = q.get(k)
        if (q.has('columns')) this.view.columns = Number(q.get('columns'))
        for (const k of ['fullscreen', 'working']) if (q.has(k)) this.view[k] = q.get(k) === '1'
        if (q.has('scenario') && names.includes(q.get('scenario'))) this.scenario = q.get('scenario')
      } catch (_) {}
      if (!names.includes(this.scenario)) this.scenario = names[0]
      this.toasts = []
    }

    save() { try { localStorage.setItem('mod-mock:' + (this.config.name || ''), JSON.stringify(this.view)) } catch (_) {} }

    get state() { return this.states[this.scenario] }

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
      for (const surface of surfaces) {
        const ctxIssues = []
        const frame = await (surface === 'desktop' ? this.buildDesktop(ctxIssues) : this.buildTerminal(ctxIssues))
        built.push(frame)
        issues.push(...ctxIssues)
      }
      if (token !== this._tok) return
      // 範囲外のサイト
      for (const site of Object.keys(cfg.sites || {})) {
        if (!SITES[site]) issues.push({ level: 'skip', where: site, message: `${site} はモックが扱う描画サイトにない（${Object.keys(SITES).join(', ')}）`, site, surface: '-' })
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
      frame.dataset.mode = v.mode
      this.applyDesktopPalette(frame)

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
      const base = { surface: S, mode: v.mode }
      const run = (site, props, extra) => runSite(this, site, S, props, Object.assign({ columns: 160 }, extra))

      // 会話（UserMessage → AssistantMessage → 飾りのツール行 → ToolUse）
      this.renderTreeInto(transcript, await run('UserMessage', { isExpanded: false }, {}), Object.assign({ site: 'UserMessage' }, base), issues)
      this.renderTreeInto(transcript, await run('AssistantMessage', { isExpanded: false }, {}), Object.assign({ site: 'AssistantMessage' }, base), issues)
      const group = el('div', 'mm-d-toolgroup')
      for (const [name, arg, res] of [['Read', 'src/math.test.ts', '84 行'], ['Edit', 'src/math.ts', '+12 −3']]) {
        const row = el('div', 'mm-default mm-d-tool mm-d-tool-static')
        row.appendChild(el('span', 'mm-d-tool-icon', name === 'Read' ? '◱' : '✎'))
        row.appendChild(el('span', 'mm-d-tool-name', name)); row.appendChild(el('span', 'mm-d-tool-arg', arg)); row.appendChild(el('span', 'mm-d-tool-result', res))
        group.appendChild(row)
      }
      this.renderTreeInto(group, await run('ToolUse', { isExpanded: false }, {}), Object.assign({ site: 'ToolUse' }, base), issues)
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
        const list = [].concat(res.tree).flat(Infinity).filter(Boolean)
        if (list.some(n => !(n && n.__next === NEXT) && !(n && n.$$ === ELEMENT && n.type && ['Button', 'Link'].includes(n.type.name)))) issue(ctxCheck, 'skip', 'ContextMenu が返せるのは Button / Link（の配列）だけ')
        this.renderTreeInto(menu, res, Object.assign({ site: 'ContextMenu', siteElements: ['Button', 'Link', 'Text'] }, base), issues)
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

    applyDesktopPalette(frame) {
      const p = this.config.desktopPalette && this.config.desktopPalette[this.view.mode]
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
          this.renderTreeInto(beside, res, Object.assign({ site: 'BesidePrompt', siteElements: ['Box', 'Text', 'Client'], noHover: true }, base), issues)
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
      for (const [key, text] of [['fullscreen', 'フルスクリーン'], ['working', '処理中']]) {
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

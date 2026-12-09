// mod-mock のモック（mocks/<name>/index.html）から、本物の Mod の雛形を mods/<mod>/ に作る。
//
//   node scripts/mock-to-mod.mjs <mock-name | index.html のパス> [--name <mod>] [--initial <場面名>] [--view] [--force]
//
//   --name     Mod の名前（省略するとモックの name）
//   --initial  状態の初期値にする場面（省略すると「空」、なければ最初の場面）
//   --view     表示だけ作り直す（モックを直したあと）: hooks/view.ts・register.test.tsx と register.tsx の「mock:sites」の印の間
//   --force    既存の Mod を全部作り直す
//
// 作るもの（mods/<mod>/）
//   .claude-plugin/plugin.json   name / version / description / types
//   hooks/hooks.json             ./register.tsx
//   hooks/register.tsx           フックの本体。モックの sites を ui.render のフックとして中に書き写す
//   hooks/view.ts                モックの補助コード（ModMock.mount より前）と toasts / status / theme / pane
//   hooks/state.ts               状態の初期値（atom は register.tsx。validate が同じファイルの const を求める）
//   hooks/register.test.tsx      全場面 × サーフェス × サイトが描けることのテスト
//   hooks/charts.ts / components.ts   モックが使っていれば port-kit.mjs で作る
//   hooks/mock-helpers.ts        ModMock.rasterCells / cellWidth を使っていれば
//   types/index.d.ts             状態の型（全場面から推論）
//   README.md                    サーフェス別の対応表と TODO
// marketplace.json にも登録する。最後に「手で直すこと」を一覧で出す。
//
// 本物の Mod の制約（claude plugin validate が拒否する）に合わせている:
//  - on(...) のフックは関数リテラルでなければならない → モックのフックの中身を on(...) の中に書き写す
//  - $ を自分の関数に渡せない（read / update は可）→ $.mock.set(p) は modChange(p) で次の値と toast / status を
//    計算し、update($, modState, c.apply) の後でその場で $.ui.toast / $.ui.status を呼ぶ
//    （自分の state.set のフックは自分の書き込みを聞かないので、そこでは出せない）
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import vm from 'node:vm'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const kit = join(root, '.claude/skills/mod-mock/kit')

// ───────────── 引数 ─────────────
const args = process.argv.slice(2)
const flag = n => { const i = args.indexOf(n); if (i < 0) return undefined; const v = args[i + 1]; args.splice(i, 2); return v }
const bool = n => { const i = args.indexOf(n); if (i < 0) return false; args.splice(i, 1); return true }
const nameArg = flag('--name')
const initialArg = flag('--initial')
const viewOnly = bool('--view')
const force = bool('--force')
const [mockArg] = args
if (!mockArg) {
  console.error('使い方: node scripts/mock-to-mod.mjs <mock-name | index.html のパス> [--name <mod>] [--initial <場面名>] [--view] [--force]')
  process.exit(1)
}
const htmlPath = /[\\/]|\.html$/.test(mockArg) ? resolve(mockArg) : join(root, 'mocks', mockArg, 'index.html')
if (!existsSync(htmlPath)) { console.error(`${htmlPath} がありません`); process.exit(1) }
const html = readFileSync(htmlPath, 'utf8')
const mockRel = relative(root, htmlPath).replace(/\\/g, '/')

// ───────────── モックを読む ─────────────
const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1])
const script = scripts.find(s => s.includes('ModMock.mount('))
if (!script) { console.error('ModMock.mount( を含む <script> が見つかりません'); process.exit(1) }
const prefix = script.slice(0, script.indexOf('ModMock.mount(')).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '').trim()

// キットのグラフ・部品は本物を読み込み、ModMock だけ差し替えて config を受け取る
let config
const ctx = { console, btoa, atob, h: (type, props, ...children) => ({ type, props, children }), Fragment: 'Fragment' }
ctx.window = ctx; ctx.self = ctx
vm.createContext(ctx)
for (const f of ['mod-charts.js', 'mod-components.js']) vm.runInContext(readFileSync(join(kit, f), 'utf8'), ctx, { filename: f })
ctx.ModMock = { clients: {}, mount: c => { config = c }, rasterCells: () => '', cellWidth: s => String(s).length }
vm.runInContext(script, ctx, { filename: htmlPath })
if (!config) { console.error('ModMock.mount が呼ばれませんでした'); process.exit(1) }

const modName = nameArg || config.name
if (!/^[a-z0-9][a-z0-9-]*$/.test(modName || '')) { console.error(`Mod の名前が不正です: ${modName}（小文字・数字・ハイフン。--name で指定）`); process.exit(1) }
const modDir = join(root, 'mods', modName)
const hooksDir = join(modDir, 'hooks')
const description = config.description || `${modName}（${mockRel} から生成）`
const scenarios = config.scenarios || { 既定: {} }
const scenarioNames = Object.keys(scenarios)
const initialName = initialArg ?? (scenarioNames.includes('空') ? '空' : scenarioNames[0])
if (!scenarioNames.includes(initialName)) { console.error(`場面「${initialName}」がありません（${scenarioNames.join(' / ')}）`); process.exit(1) }
const sites = config.sites || {}
const siteNames = Object.keys(sites)
const pane = config.pane || null
if (siteNames.includes('Pane') && !pane) { console.error('sites.Pane があるのに pane: { id, title } がありません'); process.exit(1) }

const todos = []
const todo = s => todos.push(s)

// ───────────── JS のソースを扱う小道具 ─────────────
/** src[open] の括弧（( [ {）に対応する閉じ括弧の位置。文字列・テンプレート・コメントを飛ばす。 */
function matchClose(src, open) {
  const pairs = { '(': ')', '[': ']', '{': '}' }
  const stack = [pairs[src[open]]]
  for (let i = open + 1; i < src.length; i++) {
    const c = src[i]
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue }
    if (c === '/' && src[i + 1] === '*') { i = src.indexOf('*/', i + 2) + 1; continue }
    if (c === '"' || c === "'") { for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++; continue }
    if (c === '`') {
      for (i++; i < src.length && src[i] !== '`'; i++) {
        if (src[i] === '\\') i++
        else if (src[i] === '$' && src[i + 1] === '{') i = matchClose(src, i + 1)
      }
      continue
    }
    if (pairs[c]) stack.push(pairs[c])
    else if (c === stack[stack.length - 1]) { stack.pop(); if (!stack.length) return i }
  }
  throw new Error(`括弧が閉じていません: ${src.slice(open, open + 60)}`)
}

/** 関数のソースを { params, body（文の並び） } に分ける。 */
function splitFn(f) {
  let s = f.toString().trim().replace(/^async\s+/, '')
  // メソッド記法 `AbovePrompt($, e) {` → function
  if (!/^(function\b|\(|[A-Za-z_$][\w$]*\s*=>)/.test(s)) s = s.replace(/^[A-Za-z_$][\w$]*\s*(?=\()/, 'function ')
  let params, rest
  if (s.startsWith('function')) {
    const o = s.indexOf('('); const c = matchClose(s, o)
    params = s.slice(o, c + 1); rest = s.slice(c + 1).trim()
  } else if (s.startsWith('(')) {
    const c = matchClose(s, 0)
    params = s.slice(0, c + 1); rest = s.slice(c + 1).trim().replace(/^=>\s*/, '')
  } else {
    const m = s.match(/^([A-Za-z_$][\w$]*)\s*=>\s*/); params = `(${m[1]})`; rest = s.slice(m[0].length)
  }
  const body = rest.startsWith('{') ? dedent(rest.slice(1, matchClose(rest, 0))) : `return (${rest})`
  return { params, body: body.trim() }
}
function dedent(s) {
  const lines = s.split('\n')
  const min = Math.min(...lines.filter(l => l.trim()).map(l => l.length - l.trimStart().length))
  return lines.map(l => l.slice(Number.isFinite(min) ? min : 0)).join('\n')
}
const indent = (s, n) => s.split('\n').map(l => (l.trim() ? ' '.repeat(n) + l : '')).join('\n')
const fnSrc = f => { const { params, body } = splitFn(f); return `${params} => {\n${indent(body, 2)}\n}` }
const json = v => JSON.stringify(v, null, 2)

/** $.mock.set(p) → modChange(p) を update して toast / status を出す式、$.mock.state → __state、$.mock.isWorking → e.props.isWorking */
function rewriteMock(src, where) {
  let out = src
  for (let at = out.indexOf('$.mock.set('); at >= 0; at = out.indexOf('$.mock.set(', at)) {
    const open = at + '$.mock.set'.length
    const close = matchClose(out, open)
    out = `${out.slice(0, at)}((c) => update($, modState, c.apply).then(() => { if (modStatus) $.ui.status(c.status()); for (const t of c.toasts()) $.ui.toast(t) }))(modChange(${out.slice(open + 1, close)}))${out.slice(close + 1)}`
  }
  if (/\$\.mock\.isWorking/.test(out)) {
    todo(`${where}: $.mock.isWorking を e.props.isWorking に置き換えた。isWorking があるのは AbovePrompt / BesidePrompt / StatusLine だけ`)
    out = out.replace(/\$\.mock\.isWorking/g, '(e.props?.isWorking ?? false)')
  }
  return out.replace(/\$\.mock\.state/g, '__state')
}

// ───────────── 変換 ─────────────
const usesCharts = /\bModCharts\b/.test(script)
const usesComponents = /\bModComponents\b/.test(script)
const usesMockHelpers = /ModMock\.(rasterCells|cellWidth)/.test(script)
if (/ModMock\.clients/.test(script)) todo('ModMock.clients の中身（Client の模擬）は移していない。<Client module="./x.tsx"> の別ファイルとして書く')
if (/\$\.mock\b|\(\s*\$\s*[,)]/.test(prefix)) todo('補助コード（ModMock.mount より前）で $ か $.mock を使っている。本物では $ を自分の関数に渡せない。状態や値を引数で渡すか、フックの中に移す')

// 補助コードのトップレベルの名前は view.ts から export して register.tsx で import する
const helperNames = [...prefix.matchAll(/^(?:export\s+)?(?:const|let|var|class|(?:async\s+)?function\*?)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1])
if (/^(?:const|let|var)\s*[{[]/m.test(prefix)) todo('補助コードに分割代入（const { a } = …）がある。view.ts の export と register.tsx の import に手で足す')
const RESERVED = ['atom', 'read', 'update', 'register', 'modState', 'MOD_INITIAL', 'modChange', 'modPane', 'modStatus', 'modTheme', 'modToasts', 'ModMock', 'ModCharts', 'ModComponents', 'charts', 'components', 'rasterCells', 'cellWidth']
const clash = helperNames.filter(n => RESERVED.includes(n))
if (clash.length) { console.error(`補助コードの名前が生成するコードの名前とぶつかります: ${clash.join(', ')}（モックの側で名前を変える）`); process.exit(1) }
const viewNames = [...new Set([...helperNames, usesCharts && 'ModCharts', usesComponents && 'ModComponents', 'ModMock'].filter(Boolean))]

const siteHooks = siteNames.map(name => {
  const raw = sites[name].toString()
  if (name === 'ToolUse' && /e\.props\.(summary|result)\b/.test(raw)) todo('sites.ToolUse: モックの e.props.summary / result は本物にない。本物は tool / input / output / isRunning / isErrored')
  if (/\$\.mock\.set\(\s*\{[^}]*\bs\./.test(raw)) todo(`sites.${name}: $.mock.set({ … s.x … }) のように描いたときの値から次の値を作っている。modChange(s => ({ … })) の形に直す（押す前に状態が変わると古い値で上書きする）`)
  const { params, body } = splitFn(sites[name])
  const dollar = params.slice(1).split(',')[0].trim()
  if (dollar !== '$') todo(`sites.${name}: 第 1 引数が $ ではない（${dollar}）。$ に直す`)
  const usesState = /\$\.mock\.state/.test(body)
  if (name === 'StatusLine' && !/\bnext\(e\)/.test(body)) todo(`sites.${name}: next(e) を呼んでいない。このサイトは全 Mod で共有なので、ほかの Mod の表示を隠す。ツリーに await next(e) を入れる（モックも直す）`)
  // 要素表はサーフェスで違う（ターミナルに Svg がないなど）。モックの検証パネルで確認済みなので any で受ける
  const matcher = name === 'Pane' ? `{ component: 'Pane', requestId: ${JSON.stringify(pane.id)} }` : `{ component: '${name}' }`
  const inner = (usesState ? 'const __state = await read($, modState)\n' : '') + rewriteMock(body, `sites.${name}`).replace(/=\s*\$\.ui\.resolve\(e\)(?!\s*as\b)/g, '= $.ui.resolve(e) as any')
  return `  on('ui.render', ${matcher}, async ${params}: Promise<any> => {\n${indent(inner, 4)}\n  })`
})

if (config.desktopPalette) todo('desktopPalette はモック専用（外枠の色）なので移していない。色を変えたいなら $.theme.set の colors')
if (typeof config.theme === 'function') todo('theme が状態の関数になっている。session.start で初期値に対して 1 回だけ設定する。状態で変えるなら update の後で $.theme.set を呼ぶ')

// ───────────── 型の推論 ─────────────
function infer(values) {
  const kinds = new Set(); const objs = []; const arrs = []
  for (const v of values) {
    if (v === null) kinds.add('null')
    else if (Array.isArray(v)) arrs.push(v)
    else if (typeof v === 'object') objs.push(v)
    else kinds.add(typeof v)
  }
  const parts = [...kinds]
  if (objs.length) {
    const keys = [...new Set(objs.flatMap(Object.keys))]
    const lines = keys.map(k => {
      const present = objs.filter(o => k in o)
      const key = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)
      return `${key}${present.length < objs.length ? '?' : ''}: ${infer(present.map(o => o[k]))}`
    })
    parts.push(lines.length ? `{ ${lines.join('; ')} }` : 'Record<string, never>')
  }
  if (arrs.length) {
    const items = arrs.flat()
    const t = items.length ? infer(items) : 'unknown'
    parts.push(/[|{ ]/.test(t) ? `(${t})[]` : `${t}[]`)
  }
  return parts.length ? parts.join(' | ') : 'unknown'
}
const stateType = infer(Object.values(scenarios))

// ───────────── テスト用のサイトの props（本物の型どおり） ─────────────
const SITE_TEST = {
  Pane: { surfaces: ['desktop', 'terminal'], props: { title: pane?.title, isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} }, extra: { requestId: pane?.id }, also: [{ surface: 'desktop', props: { placement: 'widget' } }] },
  AbovePrompt: { surfaces: ['desktop', 'terminal'], props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 1, bodyColumns: 80, scroll: { offset: 0, bodyRows: 1 }, view: {} } },
  BesidePrompt: { surfaces: ['desktop', 'terminal'], props: { maxColumns: 20, floatRows: 1, floatColumns: 20, isWorking: false, view: {} } },
  StatusLine: { surfaces: ['terminal'], props: { text: null, isManaged: false, isWorking: false } },
  ContextMenu: { surfaces: ['desktop'], props: {} },
  ToolUse: { surfaces: ['desktop', 'terminal'], props: { tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false } },
  UserMessage: { surfaces: ['desktop', 'terminal'], props: { text: 'こんにちは', origin: { kind: 'user' }, isExpanded: false } },
  AssistantMessage: { surfaces: ['desktop', 'terminal'], props: { text: 'はい', isFirstOfReply: true } },
  Spinner: { surfaces: ['desktop', 'terminal'], props: { word: 'Working', message: null, suffix: '', mode: 'responding' } },
  Placed: { surfaces: ['terminal'], props: { id: 'x', plugin: modName } },
}
const testSites = []
for (const n of siteNames) {
  const t = SITE_TEST[n]
  if (!t) { todo(`sites.${n}: テストの props を用意していない。register.test.tsx に足す`); continue }
  for (const surface of t.surfaces) testSites.push({ id: `${n}/${surface}`, component: n, surface, ...(t.extra || {}), props: t.props })
  for (const a of t.also || []) testSites.push({ id: `${n}/${a.surface}/${a.props.placement}`, component: n, surface: a.surface, ...(t.extra || {}), props: { ...t.props, ...a.props } })
}

// モックのフックを場面ごとに Node で動かし、next(e) をそのまま返す（何も描かない）組み合わせを調べる。
// テストでは、それ以外の組み合わせでエンジンの代わりが描かれたら「フックが飛ばされた」として落とす。
const passThrough = {}
for (const [scene, value] of Object.entries(scenarios)) {
  passThrough[scene] = []
  for (const t of testSites) {
    const SENT = { sentinel: true }
    const fake$ = {
      ui: { resolve: () => new Proxy({}, { get: (_, k) => String(k) }) },
      mock: { state: JSON.parse(JSON.stringify(value)), set() {}, isWorking: false },
    }
    try {
      const r = await sites[t.component](fake$, { surface: t.surface, component: t.component, props: t.props }, async () => SENT)
      if (r === SENT) passThrough[scene].push(t.id)
    } catch (err) {
      todo(`場面「${scene}」の ${t.id}: モックのフックを Node で動かせなかった（${err.message}）。テストが落ちたら PASS_THROUGH を確かめる`)
    }
  }
}

// ───────────── 生成するファイル ─────────────
const header = `// ${mockRel} から scripts/mock-to-mod.mjs で生成。`
const regen = `node scripts/mock-to-mod.mjs ${mockRel.startsWith('mocks/') ? mockRel.split('/')[1] : mockRel} --name ${modName} --view`

const viewTs = `// @ts-nocheck
${header}
// モックを直したら \`${regen}\` で作り直す（このファイルは手で直さない）。
${usesCharts ? "import { charts } from './charts'\n" : ''}${usesComponents ? "import { components } from './components'\n" : ''}${usesMockHelpers ? "import { rasterCells, cellWidth } from './mock-helpers'\n" : ''}
${usesCharts ? 'export const ModCharts = charts\n' : ''}${usesComponents ? 'export const ModComponents = components\n' : ''}export const ModMock = { clients: {}${usesMockHelpers ? ', rasterCells, cellWidth' : ''} }

// ── モックの補助コード（ModMock.mount より前） ──
${prefix.replace(/^(?=(?:const|let|var|class|(?:async\s+)?function\*?)\s+[A-Za-z_$])/gm, 'export ')}

// ── $.ui.toast / $.ui.status の模擬だったもの。change() が状態を変えるたびに評価する ──
export const modToasts: any = ${config.toasts ? fnSrc(config.toasts) : 'null'}
export const modStatus: any = ${config.status ? fnSrc(config.status) : 'null'}

// ── $.theme.set に渡す値（null なら設定しない） ──
export const modTheme: any = ${config.theme == null ? 'null' : typeof config.theme === 'function' ? fnSrc(config.theme) : json(config.theme)}

export const modPane: any = ${pane ? json({ id: pane.id, title: pane.title }) : 'null'}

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
`

const stateTs = `${header}
import type { State } from '../types'

/** 状態の初期値（モックの場面「${initialName}」）。atom は register.tsx にある（validate が同じファイルの const を求めるため）。 */
export const MOD_INITIAL: State = ${json(scenarios[initialName])}
`

const typesTs = `${header}
// 全場面の状態から推論した型。名前の付いた型に分けるなど手で直してよい（形を変えたら state.ts の shape も上げる）。
export type State = ${stateType}

declare module 'claude-code' {
  interface PluginState {
    '${modName}': { state: Shaped<State> }
  }
}
`

const SITES_BEGIN = '  // ── mock:sites ここから（--view で作り直す。手で直したらこの 2 行の印を消す） ──'
const SITES_END = '  // ── mock:sites ここまで ──'
const sitesBlock = `${SITES_BEGIN}\n${siteHooks.join('\n\n')}\n${SITES_END}`
const viewImports = [...viewNames, 'modChange', 'modPane', 'modStatus', 'modTheme', 'modToasts'].sort()

const registerTsx = `${header}
// 表示（mock:sites の間）はモックから作り直せる。それ以外（データの更新など）は手で直す。
import type { Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import { MOD_INITIAL } from './state'
import {
${viewImports.map(n => `  ${n},`).join('\n')}
} from './view'

// 状態（モックの $.mock.state）。State の形を変えたら shape のタグを上げる（前の版が保存した値は初期値として読まれる）
const modState = atom({ plugin: '${modName}', key: 'state' } as const, MOD_INITIAL, { shape: 'state-1' })

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    if (modTheme) {
      const value = typeof modTheme === 'function' ? modTheme(await read($, modState)) : modTheme
      try {
        await $.theme.set(value)
      } catch {
        // style を受け付けないビルドでは style を外して設定し直す
        const { style: _style, ...rest } = value
        await $.theme.set(rest)
      }
    }
${pane ? `    await $.command.register({ name: '${modName}', description: '${pane.title} を開く' })
    void $.ui.open({ id: modPane.id, title: modPane.title })
` : ''}
    return next(e)
  })
${pane ? `
  on('command.run', { command: '${modName}' }, async $ => {
    await $.ui.open({ id: modPane.id, title: modPane.title })

    return { text: '${pane.title} を開きました。' }
  })
` : ''}
  // TODO(データ): モックでは場面で切り替えていた状態を、本物のイベントから作る。
  // 状態の項目: ${Object.keys(scenarios[initialName] || {}).join(', ') || '（なし）'}
  // 例:
  // on('tool.call', async ($, e, next) => {
  //   const ran = await next(e)
  //   const c = modChange(s => ({ /* … */ }))
  //   await update($, modState, c.apply)
  //   if (modStatus) $.ui.status(c.status())
  //   for (const t of c.toasts()) $.ui.toast(t)
  //   return ran
  // })

${sitesBlock}
}
`

const testTsx = `${header}
// 全場面 × サーフェス × 描画サイトで、ツリーがサーフェスに拒否されずに描けることを確かめる。
// 見た目はモックで確認済みの前提。ここで落ちたら、そのサイト・サーフェスで描けない要素や props がある。
import { expect, test } from 'claude-code/testing'

const PLUGIN = '${modName}'
const SCENARIOS: Record<string, unknown> = ${json(scenarios)}
const SITES = ${json(testSites)}
// 場面ごとに、モックのフックが next(e) をそのまま返す（何も描かない）サイト
const PASS_THROUGH: Record<string, string[]> = ${json(passThrough)}

const drewBy = (node: any, plugin: string): boolean =>
  !!node && typeof node === 'object' &&
  (node.part?.plugin === plugin || (Array.isArray(node.children) && node.children.some((c: any) => drewBy(c, plugin))))

for (const [name, value] of Object.entries(SCENARIOS)) {
  test(\`場面「\${name}」が全サイトで描ける\`, async ($, on) => {
    // 場面の状態を、保存されている値として渡す
    on('state.get', () => ({ value: { value: { shape: 'state-1', value }, version: 1 } }))
    // next(e) の下にいるエンジンの代わり
    on('ui.render', ($, e) => {
      const { Text } = $.ui.resolve(e)

      return <Text>engine</Text>
    })

    for (const { id, ...site } of SITES) {
      const ui = await $.ui.mount({ plugin: PLUGIN, ...site } as any)
      // サーフェスが描けないツリーなら drawn() が拒否する。
      // フックが失敗して飛ばされたら、この Mod が描いた部分（part.plugin）がツリーに残らない
      const tree: any = await ui.drawn()
      const drew = drewBy(tree, PLUGIN) ? '描いた' : '描かない'
      const want = PASS_THROUGH[name]?.includes(id) ? '描かない' : '描いた'
      expect(\`\${id}: \${drew}\`).toBe(\`\${id}: \${want}\`)
      await ui.unmount()
    }
  })
}
`

const surfaceRow = n => {
  const t = SITE_TEST[n]
  return `| ${n} | ${t?.surfaces.includes('desktop') ? '✓' : '–'} | ${t?.surfaces.includes('terminal') ? '✓' : '–'} |`
}
const readme = `# ${modName}

${description}

モック: [${mockRel}](${relative(modDir, htmlPath).replace(/\\/g, '/')})（\`scripts/mock-to-mod.mjs\` で生成）

## サーフェス別の対応

| 描画サイト | アプリ版 | ターミナル版 |
| --- | :-: | :-: |
${siteNames.map(surfaceRow).join('\n')}
${pane ? `\nPane は \`/${modName}\` で開き直せる。\n` : ''}
## 状態

\`$.state\` の \`${modName}.state\`（型は [types/index.d.ts](types/index.d.ts)）。場面: ${scenarioNames.join(' / ')}（初期値は「${initialName}」）。

## TODO

${todos.map(t => `- [ ] ${t}\n`).join('')}- [ ] register.tsx の「TODO(データ)」: 状態を本物のイベントから作る
`

// ───────────── 書き出し ─────────────
const write = (p, text) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, text.replace(/\r\n/g, '\n')); console.log('  ' + relative(root, p)) }

if (viewOnly) {
  const regPath = join(hooksDir, 'register.tsx')
  if (!existsSync(regPath)) { console.error(`mods/${modName}/hooks/register.tsx がありません。--view なしで作る`); process.exit(1) }
  console.log(`表示を作り直します: mods/${modName}`)
  write(join(hooksDir, 'view.ts'), viewTs)
  const reg = readFileSync(regPath, 'utf8').replace(/\r\n/g, '\n')
  // atom の shape を上げていたら、テストが渡す保存値もそのタグにする
  const tag = reg.match(/key: 'state' \} as const, MOD_INITIAL, \{ shape: '([^']+)' \}/)?.[1] ?? 'state-1'
  write(join(hooksDir, 'register.test.tsx'), testTsx.replace("shape: 'state-1'", `shape: '${tag}'`))
  const a = reg.indexOf(SITES_BEGIN); const b = reg.indexOf(SITES_END)
  if (a < 0 || b < 0) todo('register.tsx に mock:sites の印がないので、フックは作り直していない（view.ts だけ）。モックの sites の変更は手で移す')
  else write(regPath, reg.slice(0, a) + sitesBlock + reg.slice(b + SITES_END.length))
  todo('view.ts から export する名前が増えたら、register.tsx の import { … } from \'./view\' に足す')
} else {
  if (existsSync(modDir) && !force) { console.error(`mods/${modName} は既にあります。モックの表示だけ反映するなら --view、全部作り直すなら --force`); process.exit(1) }
  console.log(`作成します: mods/${modName}`)
  write(join(modDir, '.claude-plugin/plugin.json'), json({ name: modName, version: '0.1.0', description, types: './types/index.d.ts' }) + '\n')
  write(join(hooksDir, 'hooks.json'), '{ "modules": ["./register.tsx"] }\n')
  write(join(hooksDir, 'register.tsx'), registerTsx)
  write(join(hooksDir, 'view.ts'), viewTs)
  write(join(hooksDir, 'state.ts'), stateTs)
  write(join(hooksDir, 'register.test.tsx'), testTsx)
  write(join(modDir, 'types/index.d.ts'), typesTs)
  write(join(modDir, 'README.md'), readme)

  const mpPath = join(root, '.claude-plugin/marketplace.json')
  const mp = JSON.parse(readFileSync(mpPath, 'utf8'))
  if (!mp.plugins.some(p => p.name === modName)) {
    mp.plugins.push({ name: modName, source: `./mods/${modName}`, description })
    writeFileSync(mpPath, JSON.stringify(mp, null, 2) + '\n')
    console.log('  .claude-plugin/marketplace.json に登録')
  }
}

// キットの部品（--view のときも、使い始めたものは作る）
const kits = [usesCharts && 'charts', usesComponents && 'components'].filter(Boolean)
if (kits.length) execFileSync(process.execPath, [join(root, 'scripts/port-kit.mjs'), modDir, ...kits], { stdio: 'inherit' })
if (usesMockHelpers) {
  const src = readFileSync(join(kit, 'mod-mock.js'), 'utf8')
  const cw = src.match(/  function cellWidth\(str\) \{[\s\S]*?\n  \}/)
  const rc = src.match(/    rasterCells\(columns, rows, fn\) \{[\s\S]*?\n    \},/)
  if (!cw || !rc) { console.error('mod-mock.js から cellWidth / rasterCells を取り出せません'); process.exit(1) }
  write(join(hooksDir, 'mock-helpers.ts'), `// @ts-nocheck
// kit/mod-mock.js の ModMock.cellWidth / rasterCells を scripts/mock-to-mod.mjs で取り出したもの。
export ${dedent(cw[0]).trim()}

export function ${dedent(rc[0]).trim().replace(/,$/, '')}
`)
}

console.log('\n手で直すこと（README の TODO にも書いた）:')
for (const t of [...todos, 'register.tsx の「TODO(データ)」: 状態を本物のイベントから作る']) console.log(`  - ${t}`)

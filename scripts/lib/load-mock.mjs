// モック（mocks/<name>/index.html）を Node で読み込む。mock-to-mod.mjs と check-mock-tree.mjs が使う。
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

export const root = resolve(fileURLToPath(new URL('../..', import.meta.url)))
export const kit = join(root, '.claude/skills/mod-mock/kit')
const readKit = f => readFileSync(join(kit, f), 'utf8')

/** 型定義から作った表（kit/mod-spec.js の window.ModSpec）。 */
export function loadSpec() {
  const ctx = {}
  ctx.window = ctx
  vm.runInNewContext(readKit('mod-spec.js'), ctx)
  return JSON.parse(JSON.stringify(ctx.ModSpec))
}

/** kit/mod-mock.js の cellWidth / rasterCells のソース（ブラウザがなくても動く部分）。 */
export function helperSources() {
  const src = readKit('mod-mock.js').replace(/\r\n/g, '\n')
  const cellWidth = src.match(/  function cellWidth\(str\) \{[\s\S]*?\n  \}/)?.[0]
  const rasterCells = src.match(/    rasterCells\(columns, rows, fn\) \{[\s\S]*?\n    \},/)?.[0]
  if (!cellWidth || !rasterCells) throw new Error('mod-mock.js から cellWidth / rasterCells を取り出せません')
  return { cellWidth, rasterCells: rasterCells.trim().replace(/,$/, '') }
}

/** モックを読み、ModMock.mount に渡された config と、その前の補助コードを返す。 */
export function loadMock(htmlPath) {
  if (!existsSync(htmlPath)) throw new Error(`${htmlPath} がありません`)
  const html = readFileSync(htmlPath, 'utf8')
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1])
  const script = scripts.find(s => s.includes('ModMock.mount('))
  if (!script) throw new Error('ModMock.mount( を含む <script> が見つかりません')
  const prefix = script.slice(0, script.indexOf('ModMock.mount(')).replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '').trim()

  // キットのグラフ・部品は本物を読み込み、ModMock だけ差し替えて config を受け取る
  let config
  const ctx = { console, btoa, atob, h: (type, props, ...children) => ({ type, props: props || {}, children }), Fragment: 'Fragment' }
  ctx.window = ctx; ctx.self = ctx
  vm.createContext(ctx)
  for (const f of ['mod-charts.js', 'mod-components.js']) vm.runInContext(readKit(f), ctx, { filename: f })
  const helpers = helperSources()
  ctx.ModMock = { clients: {}, mount: c => { config = c }, ...vm.runInContext(`(() => { ${helpers.cellWidth}\n return { cellWidth, ${helpers.rasterCells} } })()`, ctx) }
  vm.runInContext(script, ctx, { filename: htmlPath })
  if (!config) throw new Error('ModMock.mount が呼ばれませんでした')
  return { script, prefix, config }
}

/** モックのフックを場面 1 つ・サイト 1 つで動かし、返ったツリーを受け取る。next(e) は engine を返す。 */
export async function drawMock(config, state, site, engine) {
  const $ = {
    ui: { resolve: () => new Proxy({}, { get: (_, k) => String(k) }) },
    mock: { state: JSON.parse(JSON.stringify(state)), set() {}, isWorking: false },
  }
  return config.sites[site.component]($, { surface: site.surface, component: site.component, props: site.props }, async () => engine)
}

/**
 * 描画サイトごとに、テストで mount するサーフェスと props（本物の型どおり）。
 * 必須の props がそろっているかは scripts/lib/lib.test.mjs が mod-spec.js と照らし合わせる。
 */
export const siteTests = (pane, plugin) => ({
  Pane: { surfaces: ['desktop', 'terminal'], props: { title: pane?.title, isFocused: false, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} }, extra: { requestId: pane?.id }, also: [{ surface: 'desktop', props: { placement: 'widget' } }] },
  AbovePrompt: { surfaces: ['desktop', 'terminal'], props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 1, bodyColumns: 80, scroll: { offset: 0, bodyRows: 1 }, view: {} } },
  BesidePrompt: { surfaces: ['desktop', 'terminal'], props: { maxColumns: 20, floatRows: 1, floatColumns: 20, isWorking: false, view: {} } },
  StatusLine: { surfaces: ['terminal'], props: { text: null, isManaged: false, isWorking: false, maxRows: 5, columns: 80 } },
  ContextMenu: { surfaces: ['desktop'], props: {} },
  ToolUse: { surfaces: ['desktop', 'terminal'], props: { tool_use_id: 'toolu_1', tool: 'Bash', input: { command: 'ls' }, isRunning: false, isErrored: false, isInterrupted: false } },
  UserMessage: { surfaces: ['desktop', 'terminal'], props: { text: 'こんにちは', origin: { kind: 'user' }, isExpanded: false } },
  AssistantMessage: { surfaces: ['desktop', 'terminal'], props: { text: 'はい', isFirstOfReply: true } },
  Spinner: { surfaces: ['desktop', 'terminal'], props: { word: 'Working', message: null, suffix: '', mode: 'responding' } },
  Placed: { surfaces: ['terminal'], props: { id: 'x', plugin } },
})

/** siteTests を、mount 1 回ぶんずつの一覧にする。 */
export function testSitesFor(siteNames, pane, plugin) {
  const table = siteTests(pane, plugin)
  const sites = [], unknown = []
  for (const n of siteNames) {
    const t = table[n]
    if (!t) { unknown.push(n); continue }
    for (const surface of t.surfaces) sites.push({ id: `${n}/${surface}`, component: n, surface, ...(t.extra || {}), props: t.props })
    for (const a of t.also || []) sites.push({ id: `${n}/${a.surface}/${a.props.placement}`, component: n, surface: a.surface, ...(t.extra || {}), props: { ...t.props, ...a.props } })
  }
  return { sites, unknown }
}

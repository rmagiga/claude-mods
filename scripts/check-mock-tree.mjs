// モックと、それから作った Mod が、同じものを描くか確かめる（一致テスト）。
//
//   node scripts/check-mock-tree.mjs [<mod-name> …]   mocks/ から作った Mod を調べる（省くと全部）
//   node scripts/check-mock-tree.mjs --examples       見本（mod-mock/examples）を一時フォルダで変換して調べる（変換スクリプトとキットの確認）
//
// 全場面 × サーフェス × 描画サイトで、モックのフックが返すツリーと、エンジンが実際に描いたツリーを比べる。
// 期待値のファイルは持たない。いまのモックといまの Mod を比べるので、モックを直して --view を忘れたときも、
// Mod だけ直したときも落ちる。リポジトリの中は書き換えない（Mod を一時フォルダに写し、そこでテストを動かす）。
//
// 比べないもの: 画面の見た目（ツリーから先）、ボタンを押したあとの状態、処理中（isWorking: true）の表示
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { drawMock, kit, loadMock, loadSpec, root, testSitesFor } from './lib/load-mock.mjs'
import { diffTrees, fromEngine, fromMock, partOf } from './lib/tree.mjs'

const args = process.argv.slice(2)
const examples = args.includes('--examples')
const names = args.filter(a => !a.startsWith('--'))
const unknown = args.filter(a => a.startsWith('--') && a !== '--examples')
if (unknown.length) { console.error(`不明な指定: ${unknown.join(' ')}`); process.exit(1) }

const spec = loadSpec()
const ENGINE = { type: 'Text', props: {}, children: ['engine'] }
const MARK = '@@TREE '
const CHUNK = 4000
const MAX_SHOWN = 12

/** mocks/ のモックから作られた Mod。register.tsx の 1 行目に書かれたモックのパスで見分ける。 */
function generatedMods() {
  return readdirSync(join(root, 'mods'), { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => {
    const path = join(root, 'mods', d.name, 'hooks/register.tsx')
    const from = existsSync(path) && readFileSync(path, 'utf8').match(/^\/\/ (\S+\.html) から scripts\/mock-to-mod\.mjs で生成/)
    return from ? [{ name: d.name, mod: join(root, 'mods', d.name), html: join(root, from[1]) }] : []
  })
}

/** Mod の写しに入れるテスト。描いたツリーを、比べずにそのまま出力する（長い行は分ける）。 */
const testSource = (plugin, scenes, sites, shapeTag) => `// @ts-nocheck
import { test } from 'claude-code/testing'

const SCENES = ${JSON.stringify(scenes)}
const SITES = ${JSON.stringify(sites)}

SCENES.forEach((value, scene) => {
  SITES.forEach(({ id, ...site }, at) => {
    test(\`\${scene}/\${at}\`, async ($, on) => {
      on('state.get', () => ({ value: { value: { shape: ${JSON.stringify(shapeTag)}, value }, version: 1 } }))
      on('ui.render', ($, e) => {
        const { Text } = $.ui.resolve(e)
        return <Text>engine</Text>
      })
      const ui = await $.ui.mount({ plugin: ${JSON.stringify(plugin)}, ...site })
      const text = JSON.stringify(await ui.drawn())
      for (let i = 0; i < text.length; i += ${CHUNK}) console.log(${JSON.stringify(MARK)} + JSON.stringify([scene, at, text.slice(i, i + ${CHUNK})]))
      await ui.unmount()
    })
  })
})
`

/** 1 組を比べて、違いの一覧を返す。modDir は書き換えてよい写し。 */
async function compare(html, modDir) {
  const { config } = loadMock(html)
  const plugin = JSON.parse(readFileSync(join(modDir, '.claude-plugin/plugin.json'), 'utf8')).name
  const hooks = join(modDir, 'hooks')
  const shapeTag = readFileSync(join(hooks, 'register.tsx'), 'utf8').match(/key: 'state' \} as const, MOD_INITIAL, \{ shape: '([^']+)' \}/)?.[1]
  if (!shapeTag) return { total: 0, problems: ['register.tsx の modState（shape のタグ）が見つかりません'] }
  const scenes = Object.entries(config.scenarios || { 既定: {} })
  const { sites, unknown: untested } = testSitesFor(Object.keys(config.sites || {}), config.pane, plugin)
  const problems = untested.map(n => `${n}: テストの props がない。scripts/lib/load-mock.mjs の siteTests に足す`)

  for (const f of readdirSync(hooks)) if (/\.test\.tsx?$/.test(f)) rmSync(join(hooks, f))
  writeFileSync(join(hooks, 'mock-tree.test.tsx'), testSource(plugin, scenes.map(([, s]) => s), sites, shapeTag))
  const run = spawnSync(`claude plugin test "${modDir}"`, { shell: true, encoding: 'utf8', maxBuffer: 1 << 28 })
  const output = `${run.stdout || ''}\n${run.stderr || ''}`
  const drawn = {}
  for (const line of output.split(/\r?\n/)) {
    if (!line.startsWith(MARK)) continue
    const [scene, at, part] = JSON.parse(line.slice(MARK.length))
    drawn[`${scene}/${at}`] = (drawn[`${scene}/${at}`] || '') + part
  }
  if (!Object.keys(drawn).length) {
    const tail = output.split(/\r?\n/).filter(l => l.trim()).slice(-15).join('\n      ')
    return { total: 0, problems: [`claude plugin test がツリーを 1 つも描かなかった:\n      ${tail}`] }
  }

  for (const [i, [scene, state]] of scenes.entries()) {
    for (const [j, site] of sites.entries()) {
      const where = `場面「${scene}」 ${site.id}`
      const text = drawn[`${i}/${j}`]
      if (!text) { problems.push(`${where}: Mod が描けなかった（claude plugin test で理由を見る）`); continue }
      const tree = JSON.parse(text)
      const raw = await drawMock(config, state, site, ENGINE)
      const part = partOf(tree, plugin)
      if (!part) {
        // モックも next(e) をそのまま返したなら、Mod の部分がないのが正しい
        if (raw !== ENGINE) problems.push(`${where}: モックは描いているが、Mod は何も描いていない（フックが失敗して飛ばされたか、next(e) を返した。理由は claude plugin test で出る）`)
        continue
      }
      const want = fromMock(raw, site.surface, spec)
      const got = fromEngine(part, site.surface, spec)
      for (const d of diffTrees(want, got)) problems.push(`${where}: ${d}`)
    }
  }
  return { total: scenes.length * sites.length, problems }
}

/** モックに写したキットが古いと、見た目も検証もいまのキットと違ってしまう。 */
function staleKit(html) {
  const dir = join(html, '..')
  return ['mod-spec.js', 'mod-mock.js', 'mod-mock.css', 'mod-charts.js', 'mod-components.js']
    .filter(f => !existsSync(join(dir, f)) || readFileSync(join(dir, f), 'utf8') !== readFileSync(join(kit, f), 'utf8'))
    .map(f => `${f} がキットと違う。./scripts/new-mock.ps1 -Name ${basename(dir)} で新しくする`)
}

const work = mkdtempSync(join(tmpdir(), 'mock-tree-'))
let failed = 0
try {
  let targets
  if (examples) {
    for (const d of ['.claude/skills', '.claude-plugin', 'scripts']) cpSync(join(root, d), join(work, d), { recursive: true })
    const dir = '.claude/skills/mod-mock/examples'
    targets = readdirSync(join(root, dir)).filter(f => f.endsWith('.html')).map(f => {
      const name = `example-${basename(f, '.html')}`
      const made = spawnSync(process.execPath, [join(work, 'scripts/mock-to-mod.mjs'), join(work, dir, f), '--name', name], { encoding: 'utf8' })
      return { name, html: join(root, dir, f), copy: join(work, 'mods', name), error: made.status ? made.stderr || made.stdout : '' }
    })
  } else {
    const all = generatedMods()
    const missing = names.filter(n => !all.some(t => t.name === n))
    if (missing.length) { console.error(`モックから作った Mod ではありません: ${missing.join(', ')}（対象: ${all.map(t => t.name).join(', ') || 'なし'}）`); process.exitCode = 1 }
    targets = all.filter(t => !names.length || names.includes(t.name))
    for (const t of targets) {
      t.copy = join(work, t.name)
      cpSync(t.mod, t.copy, { recursive: true })
    }
  }
  for (const t of targets) {
    let result
    try { result = t.error ? { total: 0, problems: [`変換できなかった: ${t.error.trim()}`] } : await compare(t.html, t.copy) }
    catch (err) { result = { total: 0, problems: [`調べられなかった: ${err.message}`] } }
    const problems = [...(examples || !existsSync(t.html) ? [] : staleKit(t.html)), ...result.problems]
    if (!problems.length) { console.log(`✓ ${t.name}: ${result.total} 通りすべて一致`); continue }
    failed++
    console.error(`✗ ${t.name}: 違いが ${problems.length} 件`)
    for (const p of problems.slice(0, MAX_SHOWN)) console.error(`    ${p}`)
    if (problems.length > MAX_SHOWN) console.error(`    …ほか ${problems.length - MAX_SHOWN} 件`)
    if (!examples && result.problems.length) console.error(`    モックを直したあとなら: node scripts/mock-to-mod.mjs ${basename(join(t.html, '..'))} --name ${t.name} --view`)
  }
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
if (failed) process.exitCode = 1

// モックのキット（mod-charts.js / mod-components.js）を、本物の Mod の hooks/ に .ts として移す。
//   node scripts/port-kit.mjs <mod-name | Modのフォルダのパス> [charts] [components]   （省略すると両方）
//   → mods/<mod-name>/hooks/charts.ts, components.ts
//
// キットは <script> で読めるように IIFE で包んである。Mod は ES モジュールなので、
//  - IIFE の包みを外す（export は関数の中に書けないため）
//  - `root.ModX = …` を `export const x: any = …` にする
//  - 型注釈のない JS なので、先頭に // @ts-nocheck を付ける（呼び出し側の型は any）
// 直接コピーして最後の行だけ書き換える方法は、`Unexpected export` で読み込めない。
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const kit = join(root, '.claude/skills/mod-mock/kit')
const FILES = {
  charts: { src: 'mod-charts.js', dst: 'charts.ts', global: 'ModCharts', exp: 'charts' },
  components: { src: 'mod-components.js', dst: 'components.ts', global: 'ModComponents', exp: 'components' },
}

const [mod, ...which] = process.argv.slice(2)
const isPath = mod && /[\\/]/.test(mod)
if (!mod || (!isPath && !/^[a-z0-9][a-z0-9-]*$/.test(mod))) {
  console.error('使い方: node scripts/port-kit.mjs <mod-name | Modのフォルダ> [charts] [components]')
  process.exit(1)
}
const modDir = isPath ? resolve(mod) : join(root, 'mods', mod)
const dir = join(modDir, 'hooks')
if (!existsSync(modDir)) { console.error(`${modDir} がありません`); process.exit(1) }
mkdirSync(dir, { recursive: true })

for (const name of which.length ? which : Object.keys(FILES)) {
  const f = FILES[name]
  if (!f) { console.error(`不明な部品: ${name}`); process.exit(1) }
  let t = readFileSync(join(kit, f.src), 'utf8')
  const open = /^;\(function \(root\) \{\r?\n/m
  const close = /\r?\n\}\)\(typeof window[^\n]*\s*$/
  const assign = new RegExp(`^  root\\.${f.global} = (.*)$`, 'm')
  if (!open.test(t) || !close.test(t) || !assign.test(t)) { console.error(`${f.src}: IIFE の形が想定と違います`); process.exit(1) }
  t = t.replace(open, '').replace(close, '\n').replace(assign, (_, v) => `export const ${f.exp}: any = ${v}`)
  t = `// @ts-nocheck\n// kit/${f.src} から scripts/port-kit.mjs で生成。直すときはキットを直して作り直す。\n${t}`
  writeFileSync(join(dir, f.dst), t.replace(/\r\n/g, '\n'))
  console.log(join(dir, f.dst))
}

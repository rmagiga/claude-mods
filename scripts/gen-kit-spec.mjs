// 型定義（claude-code/index.d.ts）から、モックのキットが検証に使う表（kit/mod-spec.js）を作る。
//
//   node scripts/gen-kit-spec.mjs [--types <index.d.ts>]           作り直す
//   node scripts/gen-kit-spec.mjs --check [--types <index.d.ts>]   手元の型定義と合っているか調べる（合わなければ終了コード 1）
//
// 型定義は Claude Code が Mod を読み込むときに mods/<mod>/.claude-plugin/types/ に書き出す（git には入れない）。
// --types を省くと、その中で一番新しいバージョンのものを使う。
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { specFromDts } from './lib/dts.mjs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const dest = join(root, '.claude/skills/mod-mock/kit/mod-spec.js')
const args = process.argv.slice(2)
const check = args.includes('--check')
const at = args.indexOf('--types')
if (at >= 0 && !args[at + 1]) { console.error('--types のあとに型定義のパスが必要です'); process.exit(1) }

const versionOf = text => text.match(/\d+(?:\.\d+)+/)?.[0] ?? '0'
const compare = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number)
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0)
  return 0
}
function newestTypes() {
  return readdirSync(join(root, 'mods'), { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => join(root, 'mods', d.name, '.claude-plugin/types/claude-code/index.d.ts'))
    .filter(existsSync)
    .map(path => ({ path, version: versionOf(readFileSync(path, 'utf8').slice(0, 200)) }))
    .sort((a, b) => compare(b.version, a.version))[0]?.path
}
const typesPath = at >= 0 ? resolve(args[at + 1]) : newestTypes()
if (!typesPath) {
  console.log('型定義がまだありません（claude --plugin-dir ./mods/<mod> で Mod を読み込むと作られます）')
  if (check) { console.log('kit/mod-spec.js の照合は省きました'); process.exit(0) }
  process.exit(1)
}
const spec = specFromDts(readFileSync(typesPath, 'utf8'))

/** 表の違いを「props.Box.gap: 前 → 後」の形で並べる。 */
function diff(a, b, path = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return []
  const isMap = v => v && typeof v === 'object' && !Array.isArray(v)
  if (isMap(a) && isMap(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].flatMap(k => diff(a[k], b[k], path ? `${path}.${k}` : k))
  if (Array.isArray(a) && Array.isArray(b)) {
    const added = b.filter(v => !a.includes(v)), gone = a.filter(v => !b.includes(v))
    if (added.length || gone.length) return [`${path}: ${[...added.map(v => `+${v}`), ...gone.map(v => `-${v}`)].join(' ')}`]
  }
  return [`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`]
}
let before
if (existsSync(dest)) {
  const ctx = {}
  ctx.window = ctx
  vm.runInNewContext(readFileSync(dest, 'utf8'), ctx)
  before = JSON.parse(JSON.stringify(ctx.ModSpec))
}
const changes = before ? diff({ ...before, version: 0 }, { ...spec, version: 0 }) : []

if (check) {
  if (!before) { console.error('kit/mod-spec.js がありません。node scripts/gen-kit-spec.mjs で作ります'); process.exit(1) }
  if (compare(spec.version, before.version) < 0) {
    console.log(`手元の型定義（${spec.version}）が kit/mod-spec.js（${before.version}）より古いので、照合は省きました`)
  } else if (changes.length) {
    console.error(`kit/mod-spec.js（${before.version}）が型定義（${spec.version}）と違います:`)
    for (const c of changes) console.error(`  ${c}`)
    console.error('node scripts/gen-kit-spec.mjs で作り直し、mod-mock.js の描画と reference.md が新しい範囲に合うか確かめます')
    process.exit(1)
  } else console.log(`kit/mod-spec.js は型定義（${spec.version}）と同じです`)
} else {
  // 1 行に詰めず、バージョンが上がったときの差分が項目ごとに見えるようにする
  const body = Object.entries(spec).map(([k, v]) => {
    if (typeof v !== 'object' || Array.isArray(v)) return `  ${k}: ${JSON.stringify(v)},`
    const rows = Object.entries(v).map(([name, x]) => (k === 'props' || k === 'hover')
      ? `    ${name}: {\n${Object.entries(x).map(([p, s]) => `      ${p}: ${JSON.stringify(s)},`).join('\n')}\n    },`
      : `    ${name}: ${JSON.stringify(x)},`)
    return `  ${k}: {\n${rows.join('\n')}\n  },`
  }).join('\n')
  writeFileSync(dest, `// scripts/gen-kit-spec.mjs で Claude Code ${spec.version} の型定義から生成。手で直さない。
// 型定義に書かれていないこと（どのサーフェスに描かれるか、説明文だけの制約など）は mod-mock.js にある。
window.ModSpec = {
${body}
}
`)
  console.log(`${relative(root, dest)}（型定義 ${spec.version}）`)
  if (changes.length) { console.log('変わったもの:'); for (const c of changes) console.log(`  ${c}`) }
}

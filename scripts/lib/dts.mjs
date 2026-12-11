// 型定義（claude-code/index.d.ts）から、モックの検証に使う表を読み取る。依存なし。
// TypeScript の完全な構文解析はしない。想定外の形に出会ったら、黙って飛ばさずに throw する。

/** コメントを消す（文字列の中の // や /* は残す）。 */
export const stripComments = src => src.replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, m => (m.startsWith('/') ? ' ' : m))

/** 括弧の外にある区切り文字で分ける。`=>` の > は括弧として数えない。 */
export function splitTop(src, seps) {
  const out = []
  let depth = 0, from = 0
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (c === "'" || c === '"' || c === '`') { for (i++; i < src.length && src[i] !== c; i++) if (src[i] === '\\') i++; continue }
    if ('({[<'.includes(c)) depth++
    else if (')}]'.includes(c) || (c === '>' && src[i - 1] !== '=')) depth--
    else if (depth === 0 && seps.includes(c)) { out.push(src.slice(from, i)); from = i + 1 }
  }
  out.push(src.slice(from))
  return out.map(s => s.trim()).filter(Boolean)
}

/** 型定義を読み、名前から型の本体を引けるようにする。 */
export function parseDts(text) {
  const version = text.match(/^\/\/ Written by Claude Code (\d+(?:\.\d+)+)/)?.[1]
  if (!version) throw new Error('型定義の 1 行目に Claude Code のバージョンがありません')
  const src = stripComments(text)

  const bodyOf = name => {
    const m = src.match(new RegExp(`\\b(?:(type)\\s+${name}\\s*=|interface\\s+${name}\\s*(?=\\{))`))
    if (!m) throw new Error(`型 ${name} が型定義にありません`)
    const rest = src.slice(m.index + m[0].length)
    if (m[1]) return splitTop(rest, ';')[0]
    const open = rest.indexOf('{')
    let depth = 0
    for (let i = open; i < rest.length; i++) {
      if (rest[i] === '{') depth++
      else if (rest[i] === '}' && --depth === 0) return rest.slice(open, i + 1)
    }
    throw new Error(`interface ${name} が閉じていません`)
  }

  /** オブジェクト型の項目。合併型（|）は、どちらかにあれば項目とし、全部で必須のときだけ必須にする。 */
  const membersOf = type => {
    const t = type.trim().replace(/^\|/, '').trim()
    const alts = splitTop(t, '|')
    if (alts.length > 1) {
      const each = alts.map(membersOf)
      const out = {}
      for (const name of new Set(each.flatMap(Object.keys))) {
        const found = each.filter(m => name in m).map(m => m[name])
        out[name] = { type: [...new Set(found.map(f => f.type))].join(' | '), optional: found.length < each.length || found.some(f => f.optional) }
      }
      return out
    }
    const parts = splitTop(t, '&')
    if (parts.length > 1) return Object.assign({}, ...parts.map(membersOf))
    if (/^[A-Za-z_]\w*$/.test(t)) return membersOf(bodyOf(t))
    if (!t.startsWith('{') || !t.endsWith('}')) throw new Error(`オブジェクト型として読めません: ${t.slice(0, 80)}`)
    const out = {}
    for (const item of splitTop(t.slice(1, -1), ';')) {
      const m = item.match(/^(?:readonly\s+)?([A-Za-z_$][\w$]*)(\?)?\s*:\s*([\s\S]+)$/)
      if (!m) throw new Error(`項目として読めません: ${item.slice(0, 80)}`)
      out[m[1]] = { type: m[3].replace(/\s+/g, ' ').trim(), optional: !!m[2] }
    }
    return out
  }
  return { version, bodyOf, membersOf }
}

/** 型の式を、キットの検査の種類（str / num / { enum } など）にする。 */
export function specOf(type) {
  const t = type.trim()
  const simple = { string: 'str', number: 'num', boolean: 'bool', Color: 'color', Space: 'space', BoxHoverProps: 'boxHover', TextHoverProps: 'textHover' }
  if (simple[t]) return simple[t]
  const alts = splitTop(t, '|')
  const literals = alts.map(a => (/^'[^']*'$/.test(a) ? a.slice(1, -1) : a === 'true' ? true : /^-?\d+(\.\d+)?$/.test(a) ? Number(a) : undefined))
  if (literals.every(l => l !== undefined)) return { enum: literals }
  if (alts.every(a => a.includes('=>'))) return 'fn'
  if (alts.length === 2 && alts.includes('number') && alts.includes('string')) return 'size'
  return 'any'
}

/** キットの表（mod-spec.js の中身）。 */
export function specFromDts(text, surfaces = ['desktop', 'terminal']) {
  const d = parseDts(text)
  const tables = d.membersOf('Elements')
  const elements = {}
  for (const s of surfaces) {
    if (!tables[s]) throw new Error(`Elements に ${s} がありません`)
    elements[s] = Object.keys(d.membersOf(tables[s].type))
  }
  const toSpec = members => Object.fromEntries(Object.entries(members).map(([k, v]) => [k, specOf(v.type)]))
  const required = members => Object.keys(members).filter(k => !members[k].optional)
  const props = {}, needs = {}
  for (const s of surfaces) {
    for (const [name, { type }] of Object.entries(d.membersOf(tables[s].type))) {
      const p = type.match(/^ElementConstructor<(\w+)>$/)?.[1]
      if (!p) throw new Error(`要素 ${name} の型が想定と違います: ${type}`)
      const members = d.membersOf(p)
      props[name] = toSpec(members)
      needs[name] = required(members)
    }
  }
  const sites = {}
  for (const [name, { type }] of Object.entries(d.membersOf('RenderPropsOf'))) {
    const members = d.membersOf(type)
    sites[name] = { required: required(members), optional: Object.keys(members).filter(k => members[k].optional) }
  }
  const themeKeys = specOf(d.bodyOf('ThemeKey')).enum
  if (!themeKeys) throw new Error('ThemeKey が文字列の合併型ではありません')
  return {
    version: d.version,
    elements,
    props,
    required: needs,
    hover: { Box: toSpec(d.membersOf('BoxHoverProps')), Text: toSpec(d.membersOf('TextHoverProps')) },
    themeKeys,
    sites,
  }
}

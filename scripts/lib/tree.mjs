// モックのツリー（h() の結果）と、本物のエンジンが描いたツリー（$.ui.mount(...).drawn()）を同じ形にして比べる。
//
// エンジンはフックが返したツリーを書き換えてから描く。その規則をモック側にもかけて、残った違いだけを「ずれ」とする。
// 規則は claude plugin test で実際に描かせて確かめたもの（2.1.340）。エンジンが変わって規則が合わなくなったら、
// 一致テストが落ちるので、ここを直す。
import { isDeepStrictEqual } from 'node:util'

const isNode = v => v && typeof v === 'object' && !Array.isArray(v)

/** 子を平らにする。null / 真偽値を捨て、数は文字にし、隣り合う文字列をつなげる（描かれる文字は同じ）。 */
function flatten(children) {
  const out = []
  for (const c of [children].flat(Infinity)) {
    if (c === null || c === undefined || typeof c === 'boolean' || c === '') continue
    if (isNode(c)) {
      if (c.type === 'Fragment') flatten(c.children).forEach(push)
      else out.push(c)
    } else push(String(c))
  }
  function push(c) {
    if (typeof c === 'string' && typeof out[out.length - 1] === 'string') out[out.length - 1] += c
    else out.push(c)
  }
  return out
}

/** 値が undefined のもの・関数を除く（エンジンのツリーには残らない）。 */
const plain = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== undefined && typeof v !== 'function'))
const textOf = n => (typeof n === 'string' ? n : flatten(n.children).map(textOf).join(''))

/** エンジンと同じに Progress を Box / Text へ展開する。 */
function expandProgress({ props: p }, surface) {
  const text = v => ({ type: 'Text', children: [`${p.label} `, { type: 'Text', props: { dimColor: true }, children: [v] }] })
  const ratio = p.value / (p.max ?? 1)
  if (!Number.isFinite(p.value) || !Number.isFinite(ratio) || (p.max ?? 1) <= 0) {
    return surface === 'desktop' ? text(p.valueText ?? 'Running…') : { type: 'Progress', props: plain({ ...p, key: undefined }) }
  }
  const percent = `${Math.round(Math.min(1, Math.max(0, ratio)) * 100)}%`
  const height = surface === 'desktop' ? 0.3 : 1
  return { type: 'Box', props: { flexDirection: 'column', width: '100%' }, children: [
    text(p.valueText ?? percent),
    { type: 'Box', props: { width: '100%', height, backgroundColor: 'userMessageBackground' }, children: [
      { type: 'Box', props: { width: percent, height, backgroundColor: p.color ?? 'suggestion' } }] }] }
}

/** 比べる形（{ type, props, children }）にする。fromMock なら、エンジンの書き換えの規則をかける。 */
function shape(node, { surface, spec, fromMock }) {
  if (typeof node === 'string') return node
  if (fromMock && node.type === 'Progress') return shape(expandProgress(node, surface), { surface, spec, fromMock: false })
  const props = plain(node.props)
  delete props.children
  let children = flatten(node.children)
  if (fromMock) {
    // key は、型に key がある要素でだけ残る
    if (spec.props[node.type] && !('key' in spec.props[node.type])) delete props.key
    if (node.type === 'Button') {
      // label がなければ子の文字になる。子が文字 1 つだけなら label に移る
      const onlyText = children.length === 1 && typeof children[0] === 'string'
      if (props.label === undefined) props.label = textOf(node)
      if (onlyText && props.label === children[0]) children = []
      if (typeof node.props?.onPress === 'function') props.press = true
    }
  } else {
    if (node.type === 'Button' && node.press) props.press = true
    if (node.hover) props.hover = node.hover
    delete props.isOwn // ターミナル版のプロンプト横で、エンジンが外側の Box に付ける印（型にはない）
  }
  if (props.hover) props.hover = plain(props.hover)
  // アプリ版は bold を weight: 'semibold' と読む（weight があれば weight が勝つ）
  if (node.type === 'Text' && surface === 'desktop') {
    const weight = props.weight ?? (props.bold ? 'semibold' : undefined)
    delete props.bold
    delete props.weight
    if (weight) props.weight = weight
  }
  return { type: node.type, props, children: children.map(c => shape(c, { surface, spec, fromMock })) }
}

/** 飾りのない Box 1 つで包まれているだけなら外す（エンジンは帯やプロンプト横のツリーを Box で包む）。 */
function unwrap(list) {
  const [n] = list
  const isBare = list.length === 1 && isNode(n) && n.type === 'Box' && !Object.keys(n.props).length && n.children.length === 1
  return isBare ? unwrap(n.children) : list
}

/** エンジンのツリーから、この Mod が描いた部分を取り出す。描いていなければ undefined。 */
export function partOf(tree, plugin) {
  if (!isNode(tree)) return undefined
  if (tree.part?.plugin === plugin) return tree
  for (const c of tree.children || []) { const found = partOf(c, plugin); if (found) return found }
  return undefined
}

const toList = (tree, options) => unwrap(flatten(tree).map(n => shape(n, options)))
export const fromMock = (tree, surface, spec) => toList(tree, { surface, spec, fromMock: true })
export const fromEngine = (tree, surface, spec) => toList(tree, { surface, spec, fromMock: false })

// モックの値は別の vm で作られていて prototype が違うので、JSON にそろえてから比べる
const json = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
const same = (a, b) => isDeepStrictEqual(json(a), json(b))
const show = v => (v === undefined ? 'なし' : isNode(v) && v.type ? `<${v.type}>` : JSON.stringify(v).slice(0, 80))

/** 違いを「Box › Text[1] の color: モック … / Mod …」の形で並べる。 */
export function diffTrees(mock, mod, path = []) {
  const at = path.join(' › ') || '（一番外）'
  if (typeof mock === 'string' || typeof mod === 'string' || !mock || !mod) {
    return same(mock, mod) ? [] : [`${at}: モック ${show(mock)} / Mod ${show(mod)}`]
  }
  if (Array.isArray(mock)) {
    return Array.from({ length: Math.max(mock.length, mod.length) }, (_, i) => {
      const n = mock[i] ?? mod[i]
      return diffTrees(mock[i], mod[i], path.concat(n.type ? `${n.type}${n.props.key ? `#${n.props.key}` : `[${i}]`}` : `文字[${i}]`))
    }).flat()
  }
  if (mock.type !== mod.type) return [`${at}: モック ${show(mock)} / Mod ${show(mod)}`]
  const props = [...new Set([...Object.keys(mock.props), ...Object.keys(mod.props)])]
    .filter(k => !same(mock.props[k], mod.props[k]))
    .map(k => `${at} の ${k}: モック ${show(mock.props[k])} / Mod ${show(mod.props[k])}`)
  return [...props, ...diffTrees(mock.children, mod.children, path)]
}

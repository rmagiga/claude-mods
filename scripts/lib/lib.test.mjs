// node --test scripts/lib/
import test from 'node:test'
import assert from 'node:assert/strict'
import { parseDts, specFromDts, specOf, splitTop, stripComments } from './dts.mjs'
import { loadSpec, siteTests } from './load-mock.mjs'
import { diffTrees, fromEngine, fromMock, partOf } from './tree.mjs'

const spec = loadSpec()
const h = (type, props, ...children) => ({ type, props: props || {}, children })
const compare = (mock, mod, surface = 'desktop') => diffTrees(fromMock(mock, surface, spec), fromEngine(mod, surface, spec))

test('コメントは消し、文字列の中の // は残す', () => {
  assert.equal(stripComments("a /* x; */ 'http://b' // c").trim(), "a   'http://b'")
})

test('括弧の中と => の > では分けない', () => {
  assert.deepEqual(splitTop('a: (x: A) => B<C; D>; b: { c; d }', ';'), ['a: (x: A) => B<C; D>', 'b: { c; d }'])
})

test('型の式を検査の種類にする', () => {
  assert.equal(specOf('string'), 'str')
  assert.equal(specOf('number | string'), 'size')
  assert.deepEqual(specOf("'a' | 'b'"), { enum: ['a', 'b'] })
  assert.deepEqual(specOf('true'), { enum: [true] })
  assert.equal(specOf('((e: A) => void) | ((e: A) => Promise<unknown>)'), 'fn')
  assert.equal(specOf('readonly string[]'), 'any')
})

test('想定外の型定義は、黙って飛ばさずに止まる', () => {
  assert.throws(() => specFromDts('export type A = string;'), /バージョン/)
  assert.throws(() => specFromDts('// Written by Claude Code 9.9.9.\nexport type A = string;'), /Elements/)
  const d = parseDts('// Written by Claude Code 9.9.9.\nexport type A = { [k: string]: number };')
  assert.throws(() => d.membersOf('A'), /項目として読めません/)
})

test('テスト用のサイトの props は、型の必須をすべて持ち、型にないものを持たない', () => {
  for (const [name, { props }] of Object.entries(siteTests({ id: 'p', title: 'p' }, 'm'))) {
    const { required, optional } = spec.sites[name]
    assert.deepEqual(required.filter(k => !(k in props)), [], `${name} に足りない`)
    assert.deepEqual(Object.keys(props).filter(k => ![...required, ...optional].includes(k)), [], `${name} にない`)
  }
})

test('エンジンの書き換えだけなら違いは出ない', () => {
  assert.deepEqual(compare(h('Text', { key: 'k', bold: true, color: undefined }, 'a', 1, null, 'b'), { type: 'Text', props: { bold: true, weight: 'semibold' }, children: ['a', '1', 'b'] }), [])
  assert.deepEqual(compare(h('Button', { key: 'b', onPress() {} }, 'はい'), { type: 'Button', props: { key: 'b', label: 'はい' }, press: { handle: 1 } }), [])
  assert.deepEqual(compare(h('Box', { hover: { display: 'flex' } }), { type: 'Box', hover: { display: 'flex' } }), [])
  assert.deepEqual(compare(h('Text', {}, 'a'), { type: 'Box', props: { isOwn: true }, children: [{ type: 'Text', children: ['a'] }] }, 'terminal'), [])
})

test('文字・色・種類・子の数・押せるかどうかの違いを見つける', () => {
  const button = { type: 'Button', props: { key: 'b', label: 'はい' }, press: { handle: 1 } }
  assert.match(compare(h('Button', { key: 'b', onPress() {} }, 'いいえ'), button)[0], /Button#b の label: モック "いいえ" \/ Mod "はい"/)
  assert.equal(compare(h('Button', { key: 'b' }, 'はい'), button).length, 1)
  assert.equal(compare(h('Text', { color: 'error' }, 'a'), { type: 'Text', props: { color: 'success' }, children: ['a'] }).length, 1)
  assert.equal(compare(h('Text', {}, 'a'), { type: 'Svg', props: {} }).length, 1)
  assert.equal(compare(h('Box', { gap: 1 }, h('Text', {}, 'a')), { type: 'Box', props: { gap: 1 }, children: [] }).length, 1)
  assert.equal(compare(h('Text', { bold: true }, 'a'), { type: 'Text', children: ['a'] }, 'terminal').length, 1)
})

test('Progress は値・色・文字まで比べる', () => {
  const drawn = (width, text) => ({ type: 'Box', props: { flexDirection: 'column', width: '100%' }, children: [
    { type: 'Text', children: ['週', ' ', { type: 'Text', props: { dimColor: true }, children: [text] }] },
    { type: 'Box', props: { width: '100%', height: 0.3, backgroundColor: 'userMessageBackground' }, children: [{ type: 'Box', props: { width, height: 0.3, backgroundColor: 'suggestion' } }] }] })
  assert.deepEqual(compare(h('Progress', { label: '週', value: 3, max: 8 }), drawn('38%', '38%')), [])
  assert.equal(compare(h('Progress', { label: '週', value: 3, max: 8 }), drawn('40%', '38%')).length, 1)
})

test('Mod が描いた部分だけを取り出す', () => {
  const mine = { type: 'Text', part: { plugin: 'a' }, children: ['x'] }
  assert.equal(partOf({ type: 'Box', children: [{ type: 'Text', part: { plugin: 'b' } }, mine] }, 'a'), mine)
  assert.equal(partOf({ type: 'Text', children: ['x'] }, 'a'), undefined)
})

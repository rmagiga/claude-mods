// イベントと操作から、ファイルに何が書かれるかを確かめる。
import { expect, test } from 'claude-code/testing'

const MENU = { plugin: 'highlight-to-vault', surface: 'desktop', component: 'ContextMenu' } as const
const PANE = {
  plugin: 'highlight-to-vault',
  surface: 'desktop',
  component: 'Pane',
  requestId: 'highlight-to-vault',
  props: { title: 'Vault', isFocused: true, bodyColumns: 40, placement: 'dock', scroll: { offset: 0, bodyRows: 20 }, view: {} },
} as const

const setup = (on: any, { vault = 'D:/Vault', fail = false, taken = 0 } = {}) => {
  const seen = { writes: [] as { path: string; data: string }[], toasts: [] as string[], store: {} as Record<string, any> }
  let state: any = { selection: null, draft: null, recent: [], vault, error: null, toast: null }
  let files: string[] = []
  let version = 1

  on('state.get', (_: any, e: any) => ({
    value: { value: JSON.stringify(e).includes('touched') ? files : { shape: 'state-1', value: state }, version },
  }))
  on('state.set', (_: any, e: any) => {
    const next = e.value
    if (Array.isArray(next)) files = next
    else state = next.value
    version += 1

    return { value: { isSet: true, version } }
  })
  on('store.get', (_: any, e: any) => ({ value: seen.store[e.key] }))
  on('store.set', (_: any, e: any) => {
    seen.store[e.key] = e.value

    return { value: undefined }
  })
  on('fs.write', (_: any, e: any) => {
    if (fail) throw new Error('permission denied')
    if (seen.writes.length < taken) {
      seen.writes.push({ path: e.path, data: '' })

      return { value: { isSet: false, version: 3 } }
    }
    seen.writes.push({ path: e.path, data: e.text })

    return { value: { isSet: true, version: 1 } }
  })
  on('clock.now', () => ({ value: new Date(2026, 11, 12, 10).getTime() }))
  on('session.root', () => ({ value: 'D:\\work\\demo' }))
  on('ui.toast', (_: any, e: any) => {
    seen.toasts.push(JSON.stringify(e))

    return { value: undefined }
  })
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)

    return <Text>engine</Text>
  })

  return { seen, state: () => state }
}

const SELECTED = { selection: { text: '## 巻き戻しは: ターミナルだけ\n二行目' } }

test('すぐ保存は、引用と日付とプロジェクト名を書く', async ($, on) => {
  const { seen } = setup(on)
  const ui = await $.ui.mount({ ...MENU, props: SELECTED } as any)
  await ui.press({ key: 'quick' })

  expect(seen.writes.length).toBe(1)
  expect(seen.writes[0]!.path.replace(/\\/g, '/')).toContain('D:/Vault/2026-12-12-巻き戻しは ターミナルだけ.md')
  expect(seen.writes[0]!.data).toContain('project: "demo"')
  expect(seen.writes[0]!.data).toContain('> 二行目')
  expect(seen.store.recent.length).toBe(1)
  expect(seen.toasts.join()).toContain('Vault に保存しました')
})

test('同じ名前があれば上書きせず番号を付ける', async ($, on) => {
  const { seen } = setup(on, { taken: 1 })
  const ui = await $.ui.mount({ ...MENU, props: SELECTED } as any)
  await ui.press({ key: 'quick' })

  expect(seen.writes[1]!.path).toContain('-2.md')
})

test('書けなければ下書きとエラーを残し、一覧には足さない', async ($, on) => {
  const { seen, state } = setup(on, { fail: true })
  const ui = await $.ui.mount({ ...MENU, props: SELECTED } as any)
  await ui.press({ key: 'quick' })

  expect(state().error).toContain('書き込めません')
  expect(state().draft.body).toContain('二行目')
  expect(seen.store.recent).toBeUndefined()
})

test('整えて保存は、直したタイトルとタグで書く', async ($, on) => {
  const { seen, state } = setup(on)
  const menu = await $.ui.mount({ ...MENU, props: SELECTED } as any)
  await menu.press({ key: 'edit' })
  expect(seen.writes.length).toBe(0)

  const pane = await $.ui.mount(PANE as any)
  await pane.input({ key: 'newtag', text: '#sq"lite' })
  await pane.input({ key: 'title', text: '直した題' })

  expect(seen.writes[0]!.path).toContain('2026-12-12-直した題.md')
  expect(seen.writes[0]!.data).toContain('tags: [claude-code, sqlite]')
  expect(state().draft).toBe(null)
})

test('保存先が未設定なら「すぐ保存」は出さず、絶対パスだけ受け付ける', async ($, on) => {
  const { seen, state } = setup(on, { vault: null as any })
  const menu = await $.ui.mount({ ...MENU, props: SELECTED } as any)
  expect(await menu.find({ key: 'quick' })).toBeUndefined()

  const pane = await $.ui.mount(PANE as any)
  await pane.input({ key: 'vault', text: 'notes' })
  expect(state().vault).toBe(null)
  await pane.input({ key: 'vault', text: 'D:\\Vault\\' })
  expect(state().vault).toBe('D:/Vault')
  expect(seen.store.vault).toBe('D:/Vault')
})

test('選択がなければメニューに何も足さない', async ($, on) => {
  setup(on)
  const ui = await $.ui.mount({ ...MENU, props: {} } as any)

  expect(await ui.find({ type: 'Button' })).toBeUndefined()
})

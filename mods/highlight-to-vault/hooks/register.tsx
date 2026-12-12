// mocks/highlight-to-vault/index.html から scripts/mock-to-mod.mjs で生成し、保存の処理を手で書いた。
// 表示を変えるときはモックも直す（scripts/check-mock-tree.mjs がツリーの一致を確かめる）。
import type { Register } from 'claude-code'
import { atom, read, update } from 'claude-code'

import { draftOf, tagOf, touchedWith, vaultPathOf, writeNote } from './notes'
import { MOD_INITIAL } from './state'
import {
  VAULT,
  fileNameOf,
  lastTags,
  markdownOf,
  modChange,
  modPane,
  saved,
  suggestedOf,
  titleOf,
  toggled,
} from './view'

// State の形を変えたら shape のタグを上げる（前の版が保存した値は初期値として読まれる）
const modState = atom({ plugin: 'highlight-to-vault', key: 'state' } as const, MOD_INITIAL, { shape: 'state-1' })
// このセッションで読んだ・編集したファイル（新しい順）
const touched = atom({ plugin: 'highlight-to-vault', key: 'touched' } as const, [] as string[])

const FILE_TOOLS = ['Read', 'Edit', 'Write', 'NotebookEdit']

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'vault', description: '選択した文章を Vault に保存する（/vault <フォルダ> で保存先を設定）' })
    // 保存先と保存の一覧はセッションをまたいで残す
    const vault = await $.store.get('vault')
    const recent = await $.store.get('recent')
    await update($, modState, s => ({
      ...s,
      vault: typeof vault === 'string' ? vault : null,
      recent: Array.isArray(recent) ? recent : [],
    }))

    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    const call = e as { tool: string; file_path?: string; notebook_path?: string }
    const path = call.file_path ?? call.notebook_path

    if (FILE_TOOLS.includes(call.tool) && path && !(ran as { deny?: unknown }).deny && !(ran as { isError?: boolean }).isError) {
      await update($, touched, files => touchedWith(files, path))
    }

    return ran
    // 記録に失敗しても、ツールの結果はそのまま返す
  }).catch(($, e, next) => next(e))

  // ターミナル版には右クリックメニューがないので、選択してから /vault で開く
  on('command.run', { command: 'vault' }, async ($, e) => {
    const args = e.args.trim()

    if (args) {
      const vault = vaultPathOf(args)
      if (!vault) return { text: `保存先は絶対パスで指定してください: ${args}` }
      await $.store.set('vault', vault)
      await update($, modState, s => ({ ...s, vault, error: null }))

      return { text: `保存先を ${vault} にしました。` }
    }

    const selected = (await $.ui.selection())?.text?.trim()
    // ほかのセッションで保存した分も一覧に出す
    const stored = await $.store.get('recent')
    if (Array.isArray(stored)) await update($, modState, s => ({ ...s, recent: stored }))

    if (selected) {
      const draft = draftOf(selected, {
        now: await $.clock.now(),
        root: await $.session.root(),
        files: await read($, touched),
        recent: (await read($, modState)).recent,
      })
      await update($, modState, s => ({ ...s, draft, error: null }))
    }

    await $.ui.open({ id: modPane.id, title: modPane.title })

    return { text: selected ? 'Vault を開きました。' : 'Vault を開きました。文章を選択してから /vault で保存できます。' }
  })

  on('ui.render', { component: 'ContextMenu' }, async ($, e, next): Promise<any> => {
    const s = await read($, modState)
    const { Box, Button, Text } = $.ui.resolve(e) as any
    // s.selection はモックの場面用。実機では常に null
    const selected: string | undefined = e.props.selection?.text ?? s.selection ?? undefined
    if (!selected?.trim()) return next(e)
    const tags: string[] = lastTags(s.recent)

    const open = async () => {
      const draft = draftOf(selected, {
        now: await $.clock.now(),
        root: await $.session.root(),
        files: await read($, touched),
        recent: (await read($, modState)).recent,
      })
      await update($, modState, state => ({ ...state, draft, error: null }))
      await $.ui.open({ id: modPane.id, title: modPane.title })
    }

    const quick = async () => {
      const state = await read($, modState)
      if (!state.vault) return open()
      const stored = await $.store.get('recent')
      const recent = Array.isArray(stored) ? stored : state.recent
      const draft = draftOf(selected, {
        now: await $.clock.now(),
        root: await $.session.root(),
        files: await read($, touched),
        recent,
      })
      const result = await writeNote((path, data) => $.fs.write(path, data, { ifVersion: 0 }), state.vault, draft)

      if (result.error !== undefined) {
        // 失敗したら下書きを残して、ペインで直せるようにする
        await update($, modState, current => ({ ...current, draft, error: result.error ?? null }))
        await $.ui.open({ id: modPane.id, title: modPane.title })
        $.ui.toast('Vault に保存できませんでした')

        return
      }

      const change = modChange(saved(draft, recent, result.fileName))
      await update($, modState, change.apply)
      await $.store.set('recent', change.after.recent)
      for (const text of change.toasts()) $.ui.toast(text)
    }

    // ContextMenu は配列を返せないので、縦の Box にまとめる
    return h(Box, { flexDirection: 'column' },
      // 保存先が未設定のときは、設定画面へ進む「整えて保存」だけを出す
      !s.vault ? null : h(Button, { key: 'quick', onPress: quick },
        'Vault にすぐ保存', h(Text, { dimColor: true }, tags.length ? `タグ: ${tags.join(', ')}` : 'タグなし')),
      h(Button, { key: 'edit', onPress: open },
        'Vault に整えて保存…', h(Text, { dimColor: true }, 'タイトルとタグを直す')),
    )
  })

  on('ui.render', { component: 'Pane', requestId: 'highlight-to-vault' }, async ($, e, next): Promise<any> => {
    const s = await read($, modState)
    const { Box, Text, Button, Input, Code } = $.ui.resolve(e) as any
    const d = s.draft
    const isTerminal = e.surface === 'terminal'
    const how = isTerminal ? '文章を選択して /vault（全画面表示のみ）' : '文章を選択して右クリック → Vault に保存'

    // 押した時点の下書きを保存する（描いた時点の値は古いことがある）
    const save = async () => {
      const state = await read($, modState)
      if (!state.draft || !state.vault) return
      const result = await writeNote((path, data) => $.fs.write(path, data, { ifVersion: 0 }), state.vault, state.draft)

      if (result.error !== undefined) {
        await update($, modState, current => ({ ...current, error: result.error ?? null }))

        return
      }

      const stored = await $.store.get('recent')
      const change = modChange(saved(state.draft, Array.isArray(stored) ? stored : state.recent, result.fileName))
      await update($, modState, change.apply)
      await $.store.set('recent', change.after.recent)
      for (const text of change.toasts()) $.ui.toast(text)
    }

    const setTitle = (title: string) =>
      update($, modState, state => (state.draft ? { ...state, draft: { ...state.draft, title } } : state))
    const toggle = (input: string) => {
      const tag = tagOf(input)

      return tag
        ? update($, modState, state => (state.draft ? { ...state, draft: toggled(state.draft, tag) } : state))
        : undefined
    }

    if (e.props.placement === 'widget') {
      return h(Box, { flexDirection: 'column' },
        h(Text, { bold: true, color: s.error ? 'error' : undefined }, s.error ? '✗ 保存に失敗' : d ? '● 保存待ち 1 件' : `保存 ${s.recent.length} 件`),
        h(Text, { dimColor: true, wrap: 'truncate-end' }, d ? d.title : s.recent[0]?.title ?? 'まだありません'),
      )
    }

    if (!s.vault) {
      return h(Box, { flexDirection: 'column', gap: 1 },
        h(Text, { color: 'warning', bold: true }, '△ 保存先が未設定です'),
        h(Text, { dimColor: true }, 'Obsidian の Vault か、Markdown を置くフォルダの絶対パスを入れてください'),
        s.error ? h(Text, { color: 'error' }, `✗ ${s.error}`) : null,
        h(Input, { key: 'vault', label: '保存先', placeholder: VAULT, submitLabel: '設定', onSubmit: async (input: string) => {
          const vault = vaultPathOf(input)
          if (vault) await $.store.set('vault', vault)
          await update($, modState, state => (vault ? { ...state, vault, error: null } : { ...state, error: '絶対パスで入れてください' }))
        } }),
      )
    }

    if (d) {
      const tags: string[] = suggestedOf(s.recent, d.tags)

      return h(Box, { flexDirection: 'column', gap: 1 },
        s.error ? h(Box, { borderStyle: 'round', borderColor: 'error', paddingX: 1, flexDirection: 'column' },
          h(Text, { color: 'error', bold: true }, '✗ 保存に失敗しました'),
          h(Text, { dimColor: true }, s.error)) : null,
        h(Input, { key: 'title', label: 'タイトル', value: d.title, onInput: setTitle, onSubmit: async (title: string) => {
          await setTitle(title)
          await save()
        } }),
        h(Box, { gap: 1, flexWrap: 'wrap' },
          ...tags.map(t => h(Button, { key: `tag-${t}`, variant: d.tags.includes(t) ? 'primary' : undefined, dimColor: !d.tags.includes(t), onPress: () => toggle(t) }, `${d.tags.includes(t) ? '✓ ' : ''}${t}`))),
        h(Input, { key: 'newtag', label: 'タグを追加', placeholder: '例: sqlite', submitLabel: '追加', onSubmit: (input: string) => toggle(input) }),
        h(Code, { source: markdownOf(d), language: 'markdown' }),
        h(Text, { dimColor: true, wrap: 'truncate-middle' }, `${s.vault}/${fileNameOf(d)}`),
        h(Box, { gap: 1, justifyContent: 'flex-end' },
          h(Button, { key: 'cancel', role: 'dismiss', dimColor: true, onPress: () => update($, modState, state => ({ ...state, draft: null, error: null })) }, 'やめる'),
          h(Button, { key: 'save', hotkey: 's', variant: 'primary', onPress: save }, s.error ? 'もう一度保存' : '保存')),
      )
    }

    return h(Box, { flexDirection: 'column', gap: 1 },
      h(Text, { dimColor: true, wrap: 'truncate-middle' }, `保存先: ${s.vault}`),
      s.recent.length === 0
        ? h(Box, { flexDirection: 'column' },
            h(Text, { bold: true }, 'まだ保存したメモはありません'),
            h(Text, { dimColor: true }, how))
        : h(Box, { flexDirection: 'column', gap: 1 },
            h(Text, { bold: true }, `最近の保存 ${s.recent.length} 件`),
            ...s.recent.slice(0, 5).map((r, i) => h(Box, { key: `r${i}`, flexDirection: 'column' },
              h(Text, { wrap: 'truncate-end' }, r.title),
              h(Text, { dimColor: true, wrap: 'truncate-end' }, `${r.date} · ${r.project} · ${r.tags.map(t => '#' + t).join(' ')}`))),
            h(Text, { dimColor: true }, how)),
    )
  })
}

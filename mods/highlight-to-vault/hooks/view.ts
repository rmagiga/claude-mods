// @ts-nocheck
// mocks/highlight-to-vault/index.html から scripts/mock-to-mod.mjs で生成。
// モックを直したら `node scripts/mock-to-mod.mjs highlight-to-vault --name highlight-to-vault --view` で作り直す（このファイルは手で直さない）。

export const ModMock = { clients: {} }

// ── モックの補助コード（ModMock.mount より前） ──
export const SELECTION = '$.session.load による巻き戻しはターミナル版だけで使える。アプリ版で分岐を切り替える Mod は作れない。'
// 最初の 1 件に付けるタグ。2 件目からは前に使ったタグを使う
export const FIRST_TAGS = ['claude-code']
export const lastTags = recent => recent[0]?.tags ?? FIRST_TAGS
export const suggestedOf = (recent, tags) => [...new Set([...FIRST_TAGS, ...recent.flatMap(r => r.tags), ...tags])].slice(0, 8)

// 選択の最初の行を、見出しの記号を落としてタイトルにする
export const titleOf = body => (body.split(/\r?\n/).find(line => line.trim()) ?? '').replace(/^[\s#>*\-`]+/, '').trim().slice(0, 40) || 'メモ'
export const VAULT = 'D:/Obsidian/Knowledge'
export const RECENT = [
  { title: '10秒の上限に $ 呼び出しの時間は含まれない', tags: ['mod'], date: '12-11', project: 'claude-mods' },
  { title: 'ターミナル版の Svg は空の Box になる', tags: ['mod', 'ハマりどころ'], date: '12-09', project: 'claude-mods' },
  { title: 'WAL モードはネットワークドライブで使わない', tags: ['sqlite'], date: '12-05', project: 'inventory-api' },
]
export const DRAFT = {
  title: '巻き戻しはターミナル版だけ',
  body: SELECTION,
  tags: ['mod', '設計判断'],
  files: ['docs/rich-display.md'],
  date: '2026-12-12',
  project: 'claude-mods',
}

export const markdownOf = d => [
  '---',
  `date: ${d.date}`,
  `project: ${JSON.stringify(d.project)}`,
  `tags: [${d.tags.join(', ')}]`,
  `files: [${d.files.map(f => JSON.stringify(f)).join(', ')}]`,
  '---',
  `# ${d.title}`,
  '',
  ...d.body.split(/\r?\n/).map(line => `> ${line}`),
  '',
].join('\n')

// Windows と Obsidian でファイル名に使えない文字を落とす
export const slugOf = title => title.replace(/[\\/:*?"<>|#^\[\]\u0000-\u001f]/g, '').trim().slice(0, 60).replace(/[. ]+$/, '') || 'メモ'

export const fileNameOf = (d, n = 1) => `${d.date}-${slugOf(d.title)}${n > 1 ? `-${n}` : ''}.md`

// $ はフックの中でしか使えないので、外の関数は「次の状態」を返すだけにする
export const saved = (draft, recent, fileName = fileNameOf(draft)) => ({
  selection: null,
  draft: null,
  error: null,
  recent: [{ title: draft.title, tags: draft.tags, date: draft.date.slice(5), project: draft.project }, ...recent].slice(0, 20),
  toast: `Vault に保存しました: ${fileName}`,
})

export const toggled = (draft, tag) => ({
  ...draft,
  tags: draft.tags.includes(tag) ? draft.tags.filter(t => t !== tag) : [...draft.tags, tag],
})

export const base = { selection: null, draft: null, recent: RECENT, vault: VAULT, error: null, toast: null }

// ── $.ui.toast / $.ui.status の模擬だったもの。change() が状態を変えるたびに評価する ──
export const modToasts: any = (s) => {
  return ((s.toast ? [s.toast] : []))
}
export const modStatus: any = null

// ── $.theme.set に渡す値（null なら設定しない） ──
export const modTheme: any = null

export const modPane: any = {
  "id": "highlight-to-vault",
  "title": "Vault"
}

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

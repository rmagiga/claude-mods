// 保存まわりの処理。$ は関数に渡せないので、必要な操作は呼ぶ側が関数で渡す。
import { fileNameOf, lastTags, markdownOf, titleOf } from './view'

const MAX_SAME_NAME = 50
const MAX_FILES = 5

const slashed = (path: string) => path.replace(/\\/g, '/').replace(/\/+$/, '')

/** 保存先に使えるのは絶対パスだけ。使えなければ null。 */
export const vaultPathOf = (input: string): string | null => {
  const path = input.trim().replace(/^"(.*)"$/, '$1')

  return /^([A-Za-z]:[\\/]|[\\/])/.test(path) ? slashed(path) : null
}

/** 触ったファイルの一覧。新しいものを先頭にして、同じものは 1 つにする。 */
export const touchedWith = (files: string[], path: string) =>
  [path, ...files.filter(file => file !== path)].slice(0, MAX_FILES)

/** タグに使うと YAML の配列が壊れる文字を落とす。 */
export const tagOf = (input: string) => input.replace(/[[\]{}",:#\n]/g, '').trim().slice(0, 30)

export const draftOf = (
  body: string,
  { now, root, files, recent }: { now: number; root: string; files: string[]; recent: any[] },
) => {
  const date = new Date(now)
  const pad = (n: number) => String(n).padStart(2, '0')
  const base = slashed(root)
  // プロジェクトの中のファイルは相対パスにする（Windows は大文字小文字を区別しない）
  const relative = (path: string) => {
    const full = slashed(path)

    return full.toLowerCase().startsWith(`${base.toLowerCase()}/`) ? full.slice(base.length + 1) : full
  }

  return {
    title: titleOf(body) as string,
    body: body.trim(),
    tags: lastTags(recent) as string[],
    files: files.map(relative),
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    project: base.split('/').pop() || base,
  }
}

/** 既にあるメモは上書きしない。同じ名前があれば -2, -3 … を付ける。 */
export const writeNote = async (
  writeIfAbsent: (path: string, data: string) => Promise<{ isSet: boolean }>,
  vault: string,
  draft: unknown,
): Promise<{ fileName: string; error?: undefined } | { error: string }> => {
  try {
    for (let n = 1; n <= MAX_SAME_NAME; n++) {
      const fileName: string = fileNameOf(draft, n)
      const written = await writeIfAbsent(`${vault}/${fileName}`, markdownOf(draft))

      if (written.isSet) return { fileName }
    }

    return { error: '同じ名前のメモが多すぎます。タイトルを変えてください' }
  } catch (error) {
    return { error: `${vault} に書き込めません（${error instanceof Error ? error.message : String(error)}）` }
  }
}

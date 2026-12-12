// mocks/highlight-to-vault/index.html から scripts/mock-to-mod.mjs で生成。
import type { State } from '../types'

/** 状態の初期値（モックの場面「Vault 未設定」）。atom は register.tsx にある（validate が同じファイルの const を求めるため）。 */
export const MOD_INITIAL: State = {
  "selection": null,
  "draft": null,
  "recent": [],
  "vault": null,
  "error": null,
  "toast": null
}

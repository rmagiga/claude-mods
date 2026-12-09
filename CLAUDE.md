# Claude Mods リポジトリ

複数のClaude Modを管理するモノレポ。

- 各Modは `mods/<mod-name>/` に置く（`.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/register.ts`）。
- 新規作成は `scripts/new-mod.ps1`。作成したModは `.claude-plugin/marketplace.json` にも登録する。
- Modの `name` はフォルダ名と一致させる（小文字・数字・ハイフン）。
- `$.state` を使うModは `types/index.d.ts` を持ち、`plugin.json` の `"types"` で指定する。
- 変更後は `scripts/validate-all.ps1` で検証する。

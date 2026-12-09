# Claude Mods リポジトリ

複数のClaude Modを管理するモノレポ。

- 各Modは `mods/<mod-name>/` に置く（`.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/register.ts`）。
- 新規作成は `scripts/new-mod.ps1`。作成したModは `.claude-plugin/marketplace.json` にも登録する。
- Modの `name` はフォルダ名と一致させる（小文字・数字・ハイフン）。
- `$.state` を使うModは `types/index.d.ts` を持ち、`plugin.json` の `"types"` で指定する。
- 変更後は `scripts/validate-all.ps1` で検証する。

## アプリ版・ターミナル版の対応方針

Claude の「アプリ版（デスクトップアプリ）」と「ターミナル版（CLI）」の両方に対応するModを作る。

- 開発は **アプリ版を先に** 行う。まずアプリ版で機能・表示を完成させる。
- アプリ版が固まった後に、**ターミナル版の表示などを調整** する（文字幅・色・レイアウト・非対応UIの代替表示など）。
- アプリ版での動作を基準とし、ターミナル版の調整はその後の作業として分ける（アプリ版の実装を崩さない）。

## 表示・デザインの参考資料

Modの表示（`ui.render`・Pane・帯・テーマ・アニメーションなど）を作る・変えるときは、作業前に次を読む。

- `docs/rich-display.md`: 表示をリッチにする手段、サーフェス別の要素、アプリ版→ターミナル版の調整表、黙って失敗する落とし穴
- `docs/popular-mods-design.md`: 人気Modのデザイン分析と、このリポジトリで取り入れる原則
- `docs/html-patterns-in-mods.md`: カード・ツールチップ・タブ・モーダルなど HTML のリッチな表現が Mod でどこまでできるか

## 表示のモック

新しい表示を実装する前に、`mod-mock` スキル（`.claude/skills/mod-mock/`）で `mocks/<mod-name>/index.html` にモックを作って見た目を確認する。モックは Mod で描ける範囲だけで書き、検証パネルの ✗ と ⚠ を 0 にしてから実装に移す。

実装に移すときは `mock-to-mod` スキル（`.claude/skills/mock-to-mod/`、`scripts/mock-to-mod.mjs`）でモックから `mods/<mod-name>/` を作る。モックを直したら `--view` で表示だけ反映する。

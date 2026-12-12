# 全 Mod の検証と、モックのキット・変換の確認をまとめて行う。
#   1. mods/ 以下の全 Mod を `claude plugin validate` で検証する
#   2. scripts/lib の単体テスト
#   3. kit/mod-spec.js が手元の型定義と同じか
#   4. モックと Mod が同じツリーを描くか（mocks/ から作った Mod と、キットの見本）
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$failed = @()
foreach ($d in Get-ChildItem (Join-Path $root 'mods') -Directory) {
  Write-Host "== $($d.Name)"
  claude plugin validate $d.FullName
  if ($LASTEXITCODE -ne 0) { $failed += "validate: $($d.Name)" }
}

$checks = [ordered]@{
  'スクリプトの単体テスト' = @('--test', '--test-reporter=dot', (Join-Path $PSScriptRoot 'lib/lib.test.mjs'))
  'キットの表と型定義' = @((Join-Path $PSScriptRoot 'gen-kit-spec.mjs'), '--check')
  'モックと Mod の一致' = @(, (Join-Path $PSScriptRoot 'check-mock-tree.mjs'))
  '見本の変換の一致' = @((Join-Path $PSScriptRoot 'check-mock-tree.mjs'), '--examples')
}
foreach ($c in $checks.GetEnumerator()) {
  Write-Host "== $($c.Key)"
  $arguments = $c.Value
  node @arguments
  if ($LASTEXITCODE -ne 0) { $failed += $c.Key }
}
if ($failed) { throw "失敗: $($failed -join ', ')" }

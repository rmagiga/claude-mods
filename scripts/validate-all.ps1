# mods/ 以下の全Modを `claude plugin validate` で検証する。
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$failed = 0
foreach ($d in Get-ChildItem (Join-Path $root 'mods') -Directory) {
  Write-Host "== $($d.Name)"
  claude plugin validate $d.FullName
  if ($LASTEXITCODE -ne 0) { $failed++ }
}
if ($failed) { throw "$failed mod(s) failed validation" }

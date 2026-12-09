# Mod の表示モックの雛形を mocks/<Name>/ に作る（.claude/skills/mod-mock のキットをコピーする）。
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9-]*$')][string]$Name,
  [string]$Description = '',
  [switch]$Force
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$kit = Join-Path $root '.claude/skills/mod-mock/kit'
$dest = Join-Path $root "mocks/$Name"

if ((Test-Path (Join-Path $dest 'index.html')) -and -not $Force) {
  # 既存のモックは上書きしない。キットだけ最新にする
  Copy-Item (Join-Path $kit 'mod-mock.js'), (Join-Path $kit 'mod-mock.css'), (Join-Path $kit 'mod-charts.js'), (Join-Path $kit 'mod-components.js') $dest -Force
  Write-Host "既存のモックのキットを更新しました: mocks/$Name"
  return
}
New-Item -ItemType Directory -Force $dest | Out-Null
Copy-Item (Join-Path $kit 'mod-mock.js'), (Join-Path $kit 'mod-mock.css'), (Join-Path $kit 'mod-charts.js'), (Join-Path $kit 'mod-components.js') $dest -Force
$html = Get-Content (Join-Path $kit 'template.html') -Raw -Encoding utf8
$html = $html.Replace('__MOD_NAME__', $Name).Replace('__DESCRIPTION__', $Description)
[System.IO.File]::WriteAllText((Join-Path $dest 'index.html'), $html, (New-Object System.Text.UTF8Encoding $false))
Write-Host "作成しました: mocks/$Name/index.html"

# 新しいModの雛形を mods/<name>/ に作成し、marketplace.json に登録する。
# 使い方: ./scripts/new-mod.ps1 -Name my-mod -Description "説明"
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9-]*$')][string]$Name,
  [string]$Description = "TODO: describe this mod"
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$dir = Join-Path $root "mods/$Name"
if (Test-Path $dir) { throw "mods/$Name already exists" }

$utf8 = New-Object System.Text.UTF8Encoding($false)
function Write-File($rel, $text) {
  $path = Join-Path $dir $rel
  New-Item -ItemType Directory -Force (Split-Path $path) | Out-Null
  [IO.File]::WriteAllText($path, $text, $utf8)
}

Write-File '.claude-plugin/plugin.json' (@{ name = $Name; version = '0.1.0'; description = $Description } | ConvertTo-Json)
Write-File 'hooks/hooks.json' "{ `"modules`": [`"./register.ts`"] }`n"
Write-File 'hooks/register.ts' @"
import type { Register } from 'claude-code'

export const register: Register = (on, options) => {
  // on('tool.call', { tool: 'Bash' }, (`$, e, next) => next(e))
}
"@
Write-File 'README.md' "# $Name`n`n$Description`n"

# marketplace.json に追記
$mpPath = Join-Path $root '.claude-plugin/marketplace.json'
$mp = Get-Content $mpPath -Raw | ConvertFrom-Json
$mp.plugins = @($mp.plugins) + [pscustomobject]@{ name = $Name; source = "./mods/$Name"; description = $Description }
[IO.File]::WriteAllText($mpPath, ($mp | ConvertTo-Json -Depth 10), $utf8)

Write-Host "Created mods/$Name and registered it in marketplace.json"

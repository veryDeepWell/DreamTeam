# Windows. Install a private copy outside the repository. No key in Codex config.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:LOCALAPPDATA 'DreamTeam\MCP'
$node = (Get-Command node.exe).Source
$codex = (Get-Command codex.exe).Source
if ([int](& $node -p "process.versions.node.split('.')[0]") -lt 22) { throw 'Node.js 22+ required' }
$key = Read-Host 'Paste DreamTeam read-only key (input hidden)' -AsSecureString
if ($key.Length -ne 70) { throw 'Invalid key length' }
New-Item -ItemType Directory -Force -Path $root | Out-Null
$server = Join-Path $root 'dreamteam-mcp.cjs'
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'dreamteam-mcp.cjs') -Destination $server -Force
$key | ConvertFrom-SecureString | Set-Content -LiteralPath (Join-Path $root 'read.key') -Encoding ascii
& $codex mcp add dreamteam -- $node $server
if ($LASTEXITCODE -ne 0) { throw 'Codex MCP registration failed' }
Write-Host 'DreamTeam installed. Restart Codex and call list_projects.'

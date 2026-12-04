# Vigia de sincronização da North no Windows: chamado pelo Agendador de Tarefas a cada minuto.
# Usa o Git Bash para rodar o mesmo vigia do Mac (scripts/sync/north-sync.sh).
$ErrorActionPreference = "SilentlyContinue"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$git = (Get-Command git.exe).Source
$bash = Join-Path (Split-Path (Split-Path $git)) "bin\bash.exe"
if (-not (Test-Path $bash)) { $bash = "C:\Program Files\Git\bin\bash.exe" }
Set-Location $repo
& $bash -c "cd '$($repo.Replace([char]92,[char]47))' && sh scripts/sync/north-sync.sh" | Out-Null

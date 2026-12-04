# INSTALAÇÃO DA NORTH NO WINDOWS (rodar uma vez, na pasta do projeto, no PowerShell):
#   powershell -ExecutionPolicy Bypass -File scripts\setup\instalar-windows.ps1
# Pré-requisitos: Git for Windows e Docker Desktop instalados e abertos.
$ErrorActionPreference = "Stop"
$repo = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
Set-Location $repo
Write-Host "North: instalando em $repo"

if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) { throw "Instale o Git for Windows: https://git-scm.com/download/win" }
if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) { throw "Instale e abra o Docker Desktop: https://www.docker.com/products/docker-desktop/" }
if ($repo -match "OneDrive|Dropbox|Google Drive") { Write-Warning "O projeto está numa pasta sincronizada ($repo). Mova para fora (ex.: C:\dev\north) para o .git não corromper." }

# 1. ganchos do git (envio automático e atualização do Docker a cada commit)
git config core.hooksPath .githooks
git config pull.ff only
Write-Host "1/4 ganchos do git ativados (.githooks)"

# 2. arquivo de segredos
if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Warning "2/4 Criei o .env a partir do .env.example. Preencha os valores (ou copie o .env da outra máquina por um meio seguro) e rode este script de novo."
  notepad .env
  exit 1
}
Write-Host "2/4 .env encontrado"

# 3. vigia de sincronização: a cada minuto, enquanto você estiver conectado
$vbs = Join-Path $repo "scripts\sync\north-sync-hidden.vbs"
$action = New-ScheduledTaskAction -Execute "wscript.exe" -Argument "`"$vbs`""
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 1)
$logon = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName "North Sync" -Action $action -Trigger @($trigger, $logon) -Settings $settings -Description "Sincroniza a North com o GitHub e atualiza o Docker (scripts/sync)" -Force | Out-Null
Write-Host "3/4 vigia 'North Sync' registrado no Agendador de Tarefas (a cada 1 minuto)"

# 4. subir a North
docker compose up -d --build
Write-Host "4/4 North no ar: http://localhost:8080  (e-mails de teste: http://localhost:8025)"
Write-Host "Log da sincronização: $repo\logs\north-sync.log"

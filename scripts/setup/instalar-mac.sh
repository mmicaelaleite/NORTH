#!/bin/sh
# INSTALAÇÃO DA NORTH NO MAC (rodar uma vez, no Terminal, dentro da pasta do projeto):
#   sh scripts/setup/instalar-mac.sh
# Pré-requisitos: Git (vem com as Xcode Command Line Tools) e Docker Desktop para Mac aberto.
# Funciona em Mac com chip Apple (M1–M4, MacBook Neo) e Intel.
set -e
repo=$(cd "$(dirname "$0")/../.." && pwd)
cd "$repo"
echo "North: instalando em $repo ($(uname -m))"

command -v git >/dev/null 2>&1 || { echo "Instale o Git: xcode-select --install"; exit 1; }
DOCKER_BIN=""
for d in /usr/local/bin /opt/homebrew/bin /Applications/Docker.app/Contents/Resources/bin; do
  [ -x "$d/docker" ] && DOCKER_BIN="$d" && break
done
[ -n "$DOCKER_BIN" ] || { echo "Instale e abra o Docker Desktop para Mac: https://www.docker.com/products/docker-desktop/"; exit 1; }
case "$repo" in
  *"Library/Mobile Documents"*|*iCloud*|*OneDrive*|*Dropbox*|*"Google Drive"*)
    echo "AVISO: o projeto está numa pasta sincronizada. Mova para fora (ex.: ~/dev/north) para o .git não corromper.";;
esac

# 1. ganchos do git
git config core.hooksPath .githooks
git config pull.ff only
chmod +x .githooks/* scripts/sync/north-sync.sh
echo "1/4 ganchos do git ativados (.githooks)"

# 2. arquivo de segredos
if [ ! -f .env ]; then
  cp .env.example .env
  echo "2/4 Criei o .env a partir do .env.example. Copie o .env do Windows por um meio seguro (gerenciador de senhas), substitua este e rode o script de novo."
  open -e .env
  exit 1
fi
echo "2/4 .env encontrado"

# 3. vigia de sincronização (launchd, a cada minuto e ao entrar na conta)
plist="$HOME/Library/LaunchAgents/com.north.sync.plist"
mkdir -p "$HOME/Library/LaunchAgents" "$repo/logs"
cat > "$plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>com.north.sync</string>
  <key>ProgramArguments</key>
  <array><string>/bin/sh</string><string>$repo/scripts/sync/north-sync.sh</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$DOCKER_BIN:/usr/local/bin:/opt/homebrew/bin:/usr/bin:/bin:/usr/sbin:/sbin</string></dict>
  <key>StartInterval</key><integer>60</integer>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$repo/logs/launchd.log</string>
  <key>StandardErrorPath</key><string>$repo/logs/launchd.log</string>
</dict>
</plist>
PLIST
launchctl unload "$plist" 2>/dev/null || true
launchctl load "$plist"
echo "3/4 vigia com.north.sync registrado (a cada 1 minuto)"

# 4. subir a North
PATH="$DOCKER_BIN:$PATH" docker compose up -d --build
echo "4/4 North no ar: http://localhost:8080  (e-mails de teste: http://localhost:8025)"
echo "Log da sincronização: $repo/logs/north-sync.log"

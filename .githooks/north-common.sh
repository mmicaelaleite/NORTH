#!/bin/sh
# Funções comuns dos ganchos e do vigia de sincronização da North.
# Só agem na máquina do humano (Windows ou Mac) com Docker no ar; dentro de containers
# (ex.: o agente northdb no Hermes) não fazem nada.

north_root() { git rev-parse --show-toplevel; }

north_log() {
  root=$(north_root)
  mkdir -p "$root/logs"
  printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*" >> "$root/logs/north-sync.log"
}

# 0 = pode agir (máquina do humano); 1 = não age.
north_can_act() {
  [ "${NORTH_AUTOSYNC:-1}" = "0" ] && return 1
  [ -f /.dockerenv ] && return 1          # dentro de um container (ex.: Hermes)
  [ -f /run/.containerenv ] && return 1
  return 0
}

north_has_docker() {
  command -v docker >/dev/null 2>&1 || return 1
  docker info >/dev/null 2>&1 || return 1
  docker compose version >/dev/null 2>&1 || return 1
  return 0
}

north_has_origin() { git remote get-url origin >/dev/null 2>&1; }

# Reconstrói e sobe a North no Docker com o código atual (em segundo plano, com log).
# Uma reconstrução por vez: se outra for pedida no meio, ela roda de novo ao terminar.
north_docker_update() {
  root=$(north_root)
  if ! north_has_docker; then
    north_log "docker: indisponível (Docker Desktop fechado?); a North não foi atualizada"
    return 0
  fi
  if [ ! -f "$root/.env" ]; then
    north_log "docker: falta o arquivo .env nesta máquina; rode o script de instalação"
    return 0
  fi
  mkdir -p "$root/logs"
  lock="$root/logs/.docker.lock"
  pending="$root/logs/.docker.pending"
  if ! mkdir "$lock" 2>/dev/null; then
    if [ -n "$(find "$lock" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then
      rmdir "$lock" 2>/dev/null; mkdir "$lock" 2>/dev/null || { : > "$pending"; return 0; }
    else
      : > "$pending"
      north_log "docker: já há uma atualização em andamento; esta versão entra logo depois"
      return 0
    fi
  fi
  (
    cd "$root" || exit 0
    while :; do
      rm -f "$pending"
      sha=$(git rev-parse --short HEAD)
      north_log "docker: atualizando para $sha"
      if docker compose up -d --build --remove-orphans >> "$root/logs/north-docker.log" 2>&1; then
        north_log "docker: atualizado para $sha"
      else
        north_log "docker: FALHOU ao atualizar para $sha (veja logs/north-docker.log)"
      fi
      [ -f "$pending" ] || break
    done
    rmdir "$lock" 2>/dev/null
  ) &
}

# Envia o branch main para o GitHub (sem pedir senha no terminal).
north_push() {
  north_has_origin || { north_log "push: sem repositório remoto (origin) configurado"; return 0; }
  branch=$(git rev-parse --abbrev-ref HEAD)
  [ "$branch" = "main" ] || { north_log "push: branch $branch não é enviado automaticamente"; return 0; }
  if GIT_TERMINAL_PROMPT=0 git push -q origin main >> "$(north_root)/logs/north-sync.log" 2>&1; then
    north_log "push: enviado $(git rev-parse --short HEAD)"
  else
    north_log "push: FALHOU (sem internet ou sem login no GitHub); o vigia tenta de novo"
  fi
}

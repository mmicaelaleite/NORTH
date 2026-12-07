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
  # Só reconstrói a partir de um commit: com alteração sem commit na pasta (ex.: o agente
  # no meio de uma tarefa), adia. O vigia tenta de novo a cada minuto e reconstrói
  # assim que a pasta estiver limpa (ver north_docker_catch_up).
  if north_tree_dirty; then
    north_docker_defer_log
    return 0
  fi
  docker_lock="$root/logs/.docker.lock"
  pending="$root/logs/.docker.pending"
  if ! mkdir "$docker_lock" 2>/dev/null; then
    if [ -n "$(find "$docker_lock" -maxdepth 0 -mmin +30 2>/dev/null)" ]; then
      rmdir "$docker_lock" 2>/dev/null; mkdir "$docker_lock" 2>/dev/null || { : > "$pending"; return 0; }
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
      if north_tree_dirty; then
        north_docker_defer_log
        break
      fi
      full=$(git rev-parse HEAD)
      sha=$(git rev-parse --short HEAD)
      north_log "docker: atualizando para $sha"
      if docker compose up -d --build --remove-orphans >> "$root/logs/north-docker.log" 2>&1; then
        echo "$full" > "$root/logs/.docker-built"
        rm -f "$root/logs/.docker-failed"
        north_log "docker: atualizado para $sha"
      else
        echo "$full" > "$root/logs/.docker-failed"
        north_log "docker: FALHOU ao atualizar para $sha (veja logs/north-docker.log)"
      fi
      [ -f "$pending" ] || break
    done
    rmdir "$docker_lock" 2>/dev/null
  ) </dev/null >/dev/null 2>&1 &
}

# 0 = a pasta tem alteração sem commit (inclusive arquivo novo fora do .gitignore).
north_tree_dirty() { [ -n "$(git status --porcelain 2>/dev/null)" ]; }

# Registra o adiamento uma vez por commit (sem encher o log a cada minuto).
north_docker_defer_log() {
  root=$(north_root)
  head=$(git rev-parse HEAD)
  [ "$(cat "$root/logs/.docker-deferred" 2>/dev/null)" = "$head" ] && return 0
  echo "$head" > "$root/logs/.docker-deferred"
  north_log "docker: adiado ($(git rev-parse --short HEAD)): há alterações sem commit na pasta; atualiza quando a pasta estiver limpa"
}

# Reconstrói se o Docker ainda não está no commit atual (ex.: foi adiado) e a pasta está limpa.
# Não insiste num commit cuja reconstrução já falhou (espera um commit novo).
north_docker_catch_up() {
  root=$(north_root)
  head=$(git rev-parse HEAD)
  [ "$(cat "$root/logs/.docker-built" 2>/dev/null)" = "$head" ] && return 0
  [ "$(cat "$root/logs/.docker-failed" 2>/dev/null)" = "$head" ] && return 0
  north_tree_dirty && return 0
  north_docker_update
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

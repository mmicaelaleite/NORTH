#!/bin/sh
# VIGIA DE SINCRONIZAÇÃO DA NORTH (Windows e Mac)
# Roda a cada minuto (Agendador de Tarefas no Windows, launchd no Mac):
# - o GitHub tem commits novos e esta máquina está limpa → baixa e atualiza o Docker;
# - esta máquina tem commits que não foram enviados (ex.: sem internet, ou feitos pelo agente) → envia e atualiza o Docker;
# - há alterações sem commit, ou as duas máquinas fizeram commits diferentes → não mexe em nada e registra no log.
# Regra de uso: uma máquina de cada vez. Antes de trocar de máquina, faça commit.

cd "$(dirname "$0")/../.." || exit 0
. ./.githooks/north-common.sh
north_can_act || exit 0
north_has_origin || exit 0

root=$(north_root)
sync_lock="$root/logs/.north-sync.lock"
mkdir -p "$root/logs"
# evita duas execuções ao mesmo tempo. Uma execução normal leva segundos (a reconstrução do
# Docker roda à parte, com trava própria), então trava com mais de 5 min é abandonada.
# Nome próprio (sync_lock): as funções de north-common.sh usam variáveis globais (o "lock" antigo era sobrescrito).
if ! mkdir "$sync_lock" 2>/dev/null; then
  if [ -n "$(find "$sync_lock" -maxdepth 0 -mmin +5 2>/dev/null)" ]; then rmdir "$sync_lock" 2>/dev/null; mkdir "$sync_lock" 2>/dev/null || exit 0
  else exit 0; fi
fi
trap 'rmdir "$sync_lock" 2>/dev/null' EXIT

[ "$(git rev-parse --abbrev-ref HEAD)" = "main" ] || exit 0
GIT_TERMINAL_PROMPT=0 git fetch -q origin main 2>/dev/null || exit 0

local_sha=$(git rev-parse HEAD)
remote_sha=$(git rev-parse origin/main 2>/dev/null) || exit 0
if [ "$local_sha" = "$remote_sha" ]; then
  # nada a enviar nem a baixar; se uma reconstrução foi adiada, faz agora
  north_docker_catch_up
  exit 0
fi
base=$(git merge-base HEAD origin/main 2>/dev/null)

if [ "$base" = "$local_sha" ]; then
  # o GitHub está à frente: baixar
  if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
    north_log "sync: há commit novo no GitHub, mas esta máquina tem alterações sem commit; NADA foi baixado. Faça commit (ou descarte) e o vigia continua."
    exit 0
  fi
  if git merge -q --ff-only origin/main >> "$root/logs/north-sync.log" 2>&1; then
    north_log "sync: baixado $(git rev-parse --short HEAD)"
    # o gancho post-merge já atualiza o Docker; só chama aqui se os ganchos não estiverem ativos
    [ "$(git config core.hooksPath)" = ".githooks" ] || north_docker_update
  else
    north_log "sync: FALHOU ao baixar (veja acima); nada foi alterado"
  fi
elif [ "$base" = "$remote_sha" ]; then
  # esta máquina está à frente: enviar
  north_push
  north_docker_update
else
  north_log "sync: as duas máquinas têm commits diferentes (uso simultâneo). Nada foi feito. Resolva com: git pull --rebase && git push"
fi
exit 0

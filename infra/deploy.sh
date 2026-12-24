#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

COMPOSE_FILE="$ROOT_DIR/infra/docker-compose.prod.yml"
ENV_FILE="$ROOT_DIR/.env"
BACKUP_DIR="$ROOT_DIR/backups"
BACKUP_PREFIX="aytencargo-store"
BACKUP_KEEP="${BACKUP_KEEP:-10}"
PROJECT_NAME="aytencargo-store"
NETWORK_NAME="edge-store"
CADDY_CONTAINER="infra-proxy-caddy"

DO_PULL=true
DO_BACKUP=true
BACKUP_ONLY=false
RESTORE_FILE=""

say() { printf '==> %s\n' "$*"; }
ok() { printf 'OK  %s\n' "$*"; }
warn() { printf 'AVISO: %s\n' "$*" >&2; }
die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: ./infra/deploy.sh [opciones]

Opciones:
  --no-pull           No ejecutar git pull --ff-only
  --no-backup         No crear backup antes de desplegar
  --backup-only       Solo crear el backup de PostgreSQL y salir
  --restore <archivo> Restaurar un backup .dump (pide confirmación)
  -h, --help          Mostrar esta ayuda

Variables opcionales:
  BACKUP_KEEP=10      Número de backups a conservar en backups/

El script:
  1. Valida .env, Docker y la red edge-store.
  2. Actualiza el código con git pull --ff-only (si el repo está limpio).
  3. Hace backup de PostgreSQL antes de tocar los contenedores.
  4. Construye las imágenes de api y web.
  5. Actualiza los contenedores con up --remove-orphans y espera healthchecks.
  6. Limpia contenedores detenidos/imágenes huérfanas solo del proyecto.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --) ;;
    --no-pull) DO_PULL=false ;;
    --no-backup) DO_BACKUP=false ;;
    --backup-only) BACKUP_ONLY=true ;;
    --restore)
      [[ $# -ge 2 ]] || die "--restore necesita la ruta de un archivo .dump"
      RESTORE_FILE="$2"
      shift
      ;;
    -h|--help) usage; exit 0 ;;
    *) die "Opción desconocida: $1 (usa --help)" ;;
  esac
  shift
done

if ! [[ "$BACKUP_KEEP" =~ ^[1-9][0-9]*$ ]]; then
  die "BACKUP_KEEP debe ser un número entero positivo"
fi

compose() {
  docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" "$@"
}

env_value() {
  local key="$1"
  local line value
  line="$(grep -E "^[[:space:]]*${key}=" "$ENV_FILE" | tail -n 1 || true)"
  value="${line#*=}"
  value="${value%$'\r'}"
  value="${value#\"}"
  value="${value%\"}"
  value="${value#\'}"
  value="${value%\'}"
  printf '%s' "$value"
}

require_env() {
  local key="$1"
  if [[ -z "$(env_value "$key")" ]]; then
    die "Falta $key en $ENV_FILE"
  fi
}

preflight() {
  command -v docker >/dev/null 2>&1 || die "Docker no está instalado"
  docker compose version >/dev/null 2>&1 || die "Docker Compose v2 no está disponible"
  [[ -f "$ENV_FILE" ]] || die "Falta $ENV_FILE"
  [[ -f "$COMPOSE_FILE" ]] || die "Falta $COMPOSE_FILE"

  require_env DB_PASSWORD
  require_env OIDC_CLIENT_SECRET
  require_env CATALOG_INTERNAL_TOKEN

  local oidc_secret
  oidc_secret="$(env_value OIDC_CLIENT_SECRET)"
  if [[ "$oidc_secret" == "cambia-este-secreto-store" || "$oidc_secret" == "dev-store-secret-change-me" ]]; then
    warn "OIDC_CLIENT_SECRET sigue usando un valor de ejemplo/desarrollo"
  fi

  local catalog_token
  catalog_token="$(env_value CATALOG_INTERNAL_TOKEN)"
  if [[ -z "$catalog_token" || "$catalog_token" == *cambia* || "$catalog_token" == dev-* ]]; then
    warn "CATALOG_INTERNAL_TOKEN sigue usando un valor de ejemplo/desarrollo"
  fi
}

ensure_network() {
  if ! docker network inspect "$NETWORK_NAME" >/dev/null 2>&1; then
    say "Creando red Docker $NETWORK_NAME"
    docker network create "$NETWORK_NAME" >/dev/null
  fi

  if docker ps --format '{{.Names}}' | grep -qx "$CADDY_CONTAINER"; then
    if ! docker network inspect "$NETWORK_NAME" --format '{{range .Containers}}{{.Name}} {{end}}' \
      | tr ' ' '\n' | grep -qx "$CADDY_CONTAINER"; then
      say "Conectando $CADDY_CONTAINER a $NETWORK_NAME"
      docker network connect "$NETWORK_NAME" "$CADDY_CONTAINER" \
        || warn "No se pudo conectar $CADDY_CONTAINER a $NETWORK_NAME; conéctalo manualmente"
    fi
  else
    warn "No se encontró $CADDY_CONTAINER; recuerda conectar infra-proxy a $NETWORK_NAME"
  fi
}

pull_code() {
  [[ "$DO_PULL" == true ]] || return 0

  if [[ ! -d "$ROOT_DIR/.git" ]]; then
    warn "No hay repo git en $ROOT_DIR; se omite git pull"
    return 0
  fi
  if [[ -n "$(git status --porcelain)" ]]; then
    die "El working tree tiene cambios sin commitear. Usa --no-pull o limpia el repo"
  fi

  local branch
  branch="$(git rev-parse --abbrev-ref HEAD)"
  say "Actualizando código (rama $branch)"
  git pull --ff-only
}

db_container_id() {
  compose ps -q db 2>/dev/null | head -n 1 || true
}

wait_for_db() {
  local container_id status
  container_id="$(db_container_id)"
  [[ -n "$container_id" ]] || die "No se encontró el contenedor de base de datos"

  for _ in $(seq 1 60); do
    status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$container_id" 2>/dev/null || true)"
    case "$status" in
      healthy|running) return 0 ;;
      unhealthy|exited|dead) die "La base de datos está en estado $status" ;;
    esac
    sleep 2
  done
  die "La base de datos no quedó lista a tiempo"
}

start_db_only() {
  local container_id
  container_id="$(db_container_id)"
  if [[ -z "$container_id" ]] || [[ "$(docker inspect --format '{{.State.Running}}' "$container_id" 2>/dev/null || true)" != "true" ]]; then
    say "Levantando base de datos"
    compose up -d db >/dev/null
  fi
  wait_for_db
}

backup_database() {
  local timestamp file tmp_file table_count container_id
  mkdir -p "$BACKUP_DIR"
  chmod 700 "$BACKUP_DIR" 2>/dev/null || true

  start_db_only

  container_id="$(db_container_id)"
  table_count="$(docker exec "$container_id" sh -c \
    'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "select count(*) from pg_tables where schemaname = '\''public'\''"' \
    | tr -d '[:space:]' || true)"

  if [[ "$table_count" == "0" ]]; then
    warn "La base no tiene tablas todavía; se omite el backup (primer despliegue)"
    BACKUP_FILE=""
    return 0
  fi

  timestamp="$(date +%Y%m%d-%H%M%S)"
  file="$BACKUP_DIR/${BACKUP_PREFIX}-${timestamp}.dump"
  tmp_file="${file}.tmp"

  say "Creando backup de PostgreSQL en $file"
  if ! docker exec "$container_id" sh -c \
    'pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$tmp_file"; then
    rm -f "$tmp_file"
    die "pg_dump falló; no se modificó el despliegue"
  fi
  if [[ ! -s "$tmp_file" ]]; then
    rm -f "$tmp_file"
    die "El backup quedó vacío; no se modificó el despliegue"
  fi
  chmod 600 "$tmp_file"
  mv "$tmp_file" "$file"
  BACKUP_FILE="$file"
  ok "Backup creado: $file"
  prune_backups
}

prune_backups() {
  local old
  while IFS= read -r old; do
    [[ -n "$old" ]] || continue
    say "Eliminando backup antiguo: $(basename "$old")"
    rm -f -- "$old"
  done < <(
    find "$BACKUP_DIR" -maxdepth 1 -type f -name "${BACKUP_PREFIX}-*.dump" -printf '%T@ %p\n' \
      | sort -rn \
      | cut -d' ' -f2- \
      | tail -n +$((BACKUP_KEEP + 1))
  )
}

restore_database() {
  [[ -f "$RESTORE_FILE" ]] || die "No existe el archivo de backup: $RESTORE_FILE"
  [[ -s "$RESTORE_FILE" ]] || die "El archivo de backup está vacío: $RESTORE_FILE"

  printf 'Esto reemplazará la base de datos de producción con %s\n' "$RESTORE_FILE"
  printf 'Escribe RESTAURAR para continuar: '
  read -r confirmation
  [[ "$confirmation" == "RESTAURAR" ]] || die "Restauración cancelada"

  start_db_only
  say "Deteniendo api y web"
  compose stop api web >/dev/null 2>&1 || true

  local container_id
  container_id="$(db_container_id)"
  [[ -n "$container_id" ]] || die "No se encontró el contenedor de base de datos"

  say "Restaurando backup"
  docker exec -i "$container_id" sh -c \
    'pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$RESTORE_FILE"

  say "Levantando servicios"
  compose up -d --remove-orphans --wait --wait-timeout 180
  ok "Backup restaurado"
}

build_images() {
  say "Construyendo imágenes de api y web"
  compose build --pull api web
}

deploy_services() {
  say "Actualizando contenedores (se conserva el volumen de PostgreSQL)"
  compose up -d --remove-orphans --wait --wait-timeout 180
}

cleanup_project() {
  say "Limpiando contenedores detenidos e imágenes huérfanas del proyecto $PROJECT_NAME"
  local stopped
  stopped="$(docker ps -aq \
    --filter "label=com.docker.compose.project=$PROJECT_NAME" \
    --filter status=exited \
    --filter status=created || true)"
  if [[ -n "$stopped" ]]; then
    printf '%s\n' "$stopped" | xargs -r docker rm
  fi

  # Solo imágenes sin usar etiquetadas con este proyecto; nunca toca otras apps.
  docker image prune -af --filter "label=com.docker.compose.project=$PROJECT_NAME" >/dev/null 2>&1 || true
}

print_summary() {
  local backup="${BACKUP_FILE:-}"
  say "Estado de contenedores"
  compose ps

  echo
  if [[ -n "$backup" ]]; then
    ok "Backup disponible: $backup"
    printf 'Restaurar con: ./infra/deploy.sh --restore %q\n' "$backup"
  else
    echo "No se generó backup en este despliegue."
  fi
}

on_error() {
  local exit_code=$?
  printf '\nERROR: el despliegue falló (línea %s, código %s)\n' "${BASH_LINENO[0]:-?}" "$exit_code" >&2
  if docker compose version >/dev/null 2>&1 && [[ -f "$ENV_FILE" && -f "$COMPOSE_FILE" ]]; then
    warn "Últimos logs de api:"
    compose logs --tail=60 api 2>/dev/null || true
  fi
  exit "$exit_code"
}

main() {
  preflight

  if [[ -n "$RESTORE_FILE" ]]; then
    ensure_network
    restore_database
    return 0
  fi

  if [[ "$BACKUP_ONLY" == true ]]; then
    backup_database
    if [[ -n "${BACKUP_FILE:-}" ]]; then
      ok "Backup disponible: $BACKUP_FILE"
    fi
    return 0
  fi

  pull_code
  ensure_network

  BACKUP_FILE=""
  if [[ "$DO_BACKUP" == true ]]; then
    backup_database
  else
    warn "Backup omitido por --no-backup"
  fi

  build_images
  deploy_services
  cleanup_project
  print_summary
}

trap on_error ERR
main "$@"

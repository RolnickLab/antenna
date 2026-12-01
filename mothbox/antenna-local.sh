#!/usr/bin/env bash
# Run Antenna on this computer with one command.
#
#   mothbox/antenna-local.sh up              build if needed, start everything, wait until ready
#   mothbox/antenna-local.sh photos <dir>    serve a folder of Mothbox datasets to Antenna (read-only)
#   mothbox/antenna-local.sh import <package> <project-id>
#                                            load a Classify package's detections and IDs into a project
#   mothbox/antenna-local.sh status          show the services
#   mothbox/antenna-local.sh logs [service]  follow logs (default: django and celeryworker)
#   mothbox/antenna-local.sh open            open the web interface
#   mothbox/antenna-local.sh down            stop everything (data is kept)
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE=(docker compose -f docker-compose.yml -f mothbox/compose.mothbox.yml)
UI_URL="http://localhost:4000"
API_URL="http://localhost:8000/api/v2/"

ensure_docker() {
  if docker info >/dev/null 2>&1; then return; fi
  if [[ "$(uname)" == "Darwin" ]]; then
    echo "Starting Docker Desktop..."
    open -a Docker
  else
    echo "Docker is not running. Start it, then run this again." >&2
    exit 1
  fi
  for _ in $(seq 1 60); do
    docker info >/dev/null 2>&1 && return
    sleep 3
  done
  echo "Docker did not start within 3 minutes." >&2
  exit 1
}

check_hosts() {
  local missing=()
  for h in minio django local-files; do
    grep -qE "^[[:space:]]*127\.0\.0\.1[[:space:]].*\b${h}\b" /etc/hosts || missing+=("$h")
  done
  if ((${#missing[@]})); then
    echo
    echo "Images will not show in the browser until these names point to this computer."
    echo "Run this once (asks for your password):"
    echo
    echo "  echo '127.0.0.1 ${missing[*]}' | sudo tee -a /etc/hosts"
    echo
  fi
}

wait_for_api() {
  echo -n "Waiting for Antenna to finish starting"
  for _ in $(seq 1 90); do
    if [[ "$(curl -s -o /dev/null -w '%{http_code}' "$API_URL")" == "200" ]]; then
      echo " ready."
      return
    fi
    echo -n "."
    sleep 4
  done
  echo
  echo "Antenna did not answer within 6 minutes. Check: mothbox/antenna-local.sh logs" >&2
  exit 1
}

photos_dir_from_env() {
  [[ -f .env ]] && sed -n 's/^MOTHBOX_PHOTOS_DIR=//p' .env | tail -1
}

cmd="${1:-up}"
case "$cmd" in
  up)
    ensure_docker
    "${COMPOSE[@]}" up -d --build
    if [[ -n "$(photos_dir_from_env)" ]]; then
      "${COMPOSE[@]}" --profile photos up -d local-files
    fi
    wait_for_api
    check_hosts
    echo "Web interface: $UI_URL"
    echo "Sign in as:    antenna@insectai.org / localadmin"
    echo "API browser:   $API_URL   Admin: http://localhost:8000/admin/"
    ;;
  photos)
    dir="${2:-}"
    if [[ -z "$dir" || ! -d "$dir" ]]; then
      echo "Usage: mothbox/antenna-local.sh photos <folder that contains your Mothbox dataset folders>" >&2
      exit 1
    fi
    dir="$(cd "$dir" && pwd)"
    touch .env
    grep -v '^MOTHBOX_PHOTOS_DIR=' .env > .env.tmp || true
    echo "MOTHBOX_PHOTOS_DIR=$dir" >> .env.tmp
    mv .env.tmp .env
    ensure_docker
    "${COMPOSE[@]}" --profile photos up -d --force-recreate local-files
    echo "Serving $dir read-only at http://local-files:9111"
    echo
    echo "In Antenna, add a storage source for each dataset folder below:"
    echo "  Endpoint URL:    http://local-files:9111"
    echo "  Access / secret: any text (for example: local / local)"
    for sub in "$dir"/*/; do
      [[ -d "$sub" ]] || continue
      name="$(basename "$sub")"
      if [[ "$name" =~ ^[A-Za-z0-9._-]+$ ]]; then
        echo "  Bucket: $name    Public base URL: http://local-files:9111/$name/"
      else
        echo "  (skip) \"$name\": rename it to letters, digits, '.', '_' or '-' to use it as a bucket"
      fi
    done
    echo
    echo "Then point each deployment at a device folder inside the bucket, and use \"Sync captures\"."
    echo "Set the project's session gap above 121 minutes so a default Mothbox night stays one session."
    check_hosts
    ;;
  import)
    pkg="${2:?usage: mothbox/antenna-local.sh import <unzipped-classify-package> <antenna-project-id>}"
    project="${3:?usage: mothbox/antenna-local.sh import <unzipped-classify-package> <antenna-project-id>}"
    tmp="$(mktemp -d)/antenna-import.json"
    python3 mothbox/package_to_antenna.py "$pkg" "$tmp"
    "${COMPOSE[@]}" cp "$tmp" django:/tmp/antenna-import.json
    "${COMPOSE[@]}" exec -T -e IMPORT_FILE=/tmp/antenna-import.json -e PROJECT_ID="$project" \
      django python manage.py shell < mothbox/import_into_antenna.py
    ;;
  status) "${COMPOSE[@]}" --profile photos ps ;;
  logs)
    shift
    if (($#)); then "${COMPOSE[@]}" logs -f "$@"; else "${COMPOSE[@]}" logs -f django celeryworker; fi
    ;;
  open) open "$UI_URL" 2>/dev/null || xdg-open "$UI_URL" ;;
  down) "${COMPOSE[@]}" --profile photos down ;;
  *)
    sed -n '2,10p' "$0"
    exit 1
    ;;
esac

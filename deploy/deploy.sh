#!/usr/bin/env bash
# Deploy Tech Scan to its production clone on as1 and restart its user service.
#
#   deploy/deploy.sh [--skip-tests] [--here] [REF]     REF: tag, commit or branch; default origin/main
#
# Run from sovrin, the script sends itself to $TECHSCAN_DEPLOY_HOST (default as1) through sovrin's host-ssh.sh
# ($HOST_SSH, default ~/workspace/sovrin/hosts/sovrin/tools/host-ssh.sh) and runs there, so push REF first.
# Run on as1 itself, or with --here, it deploys on the current host.
# The clone lives at ~/apps/tech-scan, checked out detached at REF. State lives in ~/apps/techscan-data and
# config in ~/apps/techscan.env. The service is stopped while the database is backed up and migrated. If that
# fails or the service does not come up, the previous commit and the backup are restored.

set -euo pipefail

NAME=tech-scan
DEPLOY_HOST="${TECHSCAN_DEPLOY_HOST:-as1}"
HOST_SSH="${HOST_SSH:-$HOME/workspace/sovrin/hosts/sovrin/tools/host-ssh.sh}"

skip_tests=0
here=0
url=""
ref=""
forward=()

while (($#)); do
  case "$1" in
    --skip-tests)
      skip_tests=1
      forward+=(--skip-tests)
      shift
      ;;
    --here)
      here=1
      shift
      ;;
    --url)
      url="$2"
      shift 2
      ;;
    -h|--help)
      sed -n '2,11p' "$0"
      exit 0
      ;;
    -*)
      printf 'unknown option: %s\n' "$1" >&2
      exit 2
      ;;
    *)
      ref="$1"
      forward+=("$1")
      shift
      ;;
  esac
done
ref="${ref:-origin/main}"

log() { printf '[deploy %s] %s\n' "$NAME" "$*"; }
die() { printf '[deploy %s] error: %s\n' "$NAME" "$*" >&2; exit 1; }

if ((!here)) && [[ "$(hostname -s)" != "$DEPLOY_HOST" ]]; then
  [[ -x "$HOST_SSH" ]] || die "$HOST_SSH not found; set HOST_SSH, or run on $DEPLOY_HOST with --here"
  if [[ -z "$url" ]]; then
    url=$(git -C "$(dirname "$0")/.." remote get-url origin)
  fi
  log "deploying on $DEPLOY_HOST through host-ssh.sh"
  exec "$HOST_SSH" "$DEPLOY_HOST" -- "bash -s -- $(printf '%q ' --here --url "$url" "${forward[@]}")" <"$0"
fi

APPS_DIR="${APPS_DIR:-$HOME/apps}"
APP_DIR="$APPS_DIR/tech-scan"
DATA_DIR="$APPS_DIR/techscan-data"
ENV_FILE="$APPS_DIR/techscan.env"
STATE_DIR="$APPS_DIR/deployed"
UNIT=tech-scan.service
UNIT_DIR="$HOME/.config/systemd/user"
HEALTH_URL="${TECHSCAN_HEALTH_URL:-http://127.0.0.1:8780/}"
KEEP_BACKUPS=10
DB="$DATA_DIR/techscan.db"
export PATH="$HOME/.local/share/mise/shims:$HOME/.local/bin:$PATH"
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"

[[ -f "$ENV_FILE" ]] || die "missing $ENV_FILE on $(hostname -s) (copy deploy/techscan.example.env there, chmod 600, fill it in)"

if [[ ! -d "$APP_DIR/.git" ]]; then
  git clone --quiet "$url" "$APP_DIR"
fi
cd "$APP_DIR"
mkdir -p "$DATA_DIR/backups" "$STATE_DIR"
git fetch --quiet --tags --prune origin
sha=$(git rev-parse --verify --quiet "$ref^{commit}") || die "unknown ref: $ref"
prev=$(git rev-parse HEAD)

build() {
  git checkout --quiet --detach "$1"
  (cd backend && npm ci --no-audit --no-fund --loglevel=error)
  (cd frontend && npm ci --no-audit --no-fund --loglevel=error && npm run --silent build)
}

build "$sha"
if ((!skip_tests)); then
  if ! (cd backend && npm test) || ! (cd frontend && npm test); then
    log "tests failed; rolling back to ${prev:0:7}"
    build "$prev"
    die "deploy of $ref failed; the service was not touched"
  fi
fi

if ! cmp -s deploy/tech-scan.service "$UNIT_DIR/$UNIT"; then
  mkdir -p "$UNIT_DIR"
  cp deploy/tech-scan.service "$UNIT_DIR/$UNIT"
  systemctl --user daemon-reload
fi
systemctl --user enable --quiet "$UNIT"

backup=""
restore() {
  systemctl --user stop "$UNIT" || true
  build "$prev"
  cp deploy/tech-scan.service "$UNIT_DIR/$UNIT"
  systemctl --user daemon-reload
  if [[ -n "$backup" ]]; then
    rm -f "$DB-wal" "$DB-shm"
    cp "$backup" "$DB"
  fi
  systemctl --user start "$UNIT"
}

# Migrations can drop columns the running version reads, so nothing may use the database until the restart.
systemctl --user stop "$UNIT"

if [[ -f "$DB" ]]; then
  backup="$DATA_DIR/backups/techscan-$(date +%Y%m%d-%H%M%S)-${prev:0:7}.db"
  if ! node -e 'const {DatabaseSync}=require("node:sqlite");const [src,dst]=process.argv.slice(1);const d=new DatabaseSync(src);d.prepare("VACUUM INTO ?").run(dst);d.close()' "$DB" "$backup"; then
    backup=""
    restore
    die "database backup failed; restarted ${prev:0:7}"
  fi
  log "database backup: $backup"
  find "$DATA_DIR/backups" -name 'techscan-*.db' | sort -r | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
fi

# Create or migrate the tables, load the publishers and technologies, and switch off those no longer listed.
if ! (cd backend && TECHSCAN_DATA_DIR="$DATA_DIR" node src/cli.ts seed); then
  log "migrating or loading the seed failed; rolling back to ${prev:0:7}"
  restore
  die "deploy of $ref failed; restored ${prev:0:7} and the database backup"
fi

systemctl --user start "$UNIT"

healthy() {
  local i
  for ((i = 0; i < 30; i++)); do
    sleep 1
    if systemctl --user is-active --quiet "$UNIT" && curl -fsS -o /dev/null --max-time 3 "$HEALTH_URL"; then
      return 0
    fi
  done
  return 1
}

if ! healthy; then
  journalctl --user -u "$UNIT" -n 30 --no-pager >&2
  if [[ "$prev" == "$sha" ]]; then
    die "$UNIT is not healthy at $HEALTH_URL"
  fi
  log "$UNIT is not healthy; rolling back to ${prev:0:7}"
  restore
  die "deploy of $ref failed; restored ${prev:0:7} and the database backup"
fi

printf '%s %s %s\n' "$sha" "$ref" "$(date -Is)" >"$STATE_DIR/$NAME"
printf '%s %s %s %s\n' "$(date -Is)" "$NAME" "$sha" "$ref" >>"$STATE_DIR/history.log"
log "deployed ${sha:0:7}; $UNIT is up"

#!/usr/bin/env bash
set -euo pipefail

REMOTE="dreamhost"
REMOTE_DIR="/home/dh_bb83pi/shadowoftheharvest.church/ChristmasProgram"
PUBLIC_URL="https://shadowoftheharvest.church/ChristmasProgram"
LOCAL_DIR="./dist"

SKIP_BUILD=false
DRY_RUN=false

for arg in "$@"; do
  case "$arg" in
    --skip-build)
      SKIP_BUILD=true
      ;;
    --dry-run)
      DRY_RUN=true
      ;;
    -h|--help)
      echo "Usage: ./deploy.sh [--skip-build] [--dry-run]"
      echo "  --skip-build  Deploy existing ./dist without running 'npm run build'"
      echo "  --dry-run     Preview changes without modifying remote files (requires rsync)"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg"
      echo "Usage: ./deploy.sh [--skip-build] [--dry-run]"
      exit 1
      ;;
  esac
done

echo "Starting deployment to $REMOTE..."
echo "Local directory:  $LOCAL_DIR"
echo "Remote directory: $REMOTE_DIR"

if [ "$SKIP_BUILD" = false ]; then
  echo "Building project (npm run build)..."
  npm run build
fi

# Verify build output matches the current multi-play structure
REQUIRED_PATHS=(
  "index.html"
  "shared/control.html"
  "ONightDivine/index.html"
  "2025XMasTour/room1.html"
  "caldav-proxy.php"
)

if [ ! -d "$LOCAL_DIR" ]; then
  echo "Error: $LOCAL_DIR does not exist. Run 'npm run build' first."
  exit 1
fi

for rel_path in "${REQUIRED_PATHS[@]}"; do
  if [ ! -f "${LOCAL_DIR}/${rel_path}" ]; then
    echo "Error: Expected build output '${LOCAL_DIR}/${rel_path}' is missing."
    echo "Run 'npm run build' to regenerate dist/ for the current project structure."
    exit 1
  fi
done

if command -v rsync >/dev/null 2>&1; then
  RSYNC_ARGS=(-avz --delete --progress)
  if [ "$DRY_RUN" = true ]; then
    RSYNC_ARGS+=(--dry-run)
    echo "Running dry-run sync with rsync..."
  else
    echo "Ensuring remote directory exists..."
    ssh "$REMOTE" "mkdir -p '$REMOTE_DIR'"
    echo "Syncing files with rsync (incremental + removing stale files)..."
  fi

  rsync "${RSYNC_ARGS[@]}" "${LOCAL_DIR}/" "${REMOTE}:${REMOTE_DIR}/"
else
  if [ "$DRY_RUN" = true ]; then
    echo "Error: --dry-run requires rsync, which is not installed in this environment."
    exit 1
  fi

  echo "rsync not found; falling back to ssh + scp..."
  ssh "$REMOTE" "mkdir -p '$REMOTE_DIR' && rm -f '$REMOTE_DIR/control.html' '$REMOTE_DIR/room1.html' '$REMOTE_DIR/room2.html' '$REMOTE_DIR/room3.html' '$REMOTE_DIR/room4.html' '$REMOTE_DIR/room5.html' '$REMOTE_DIR/spotify.html' '$REMOTE_DIR/timing.html' && rm -rf '$REMOTE_DIR/assets'"
  scp -r "${LOCAL_DIR}/"* "${REMOTE}:${REMOTE_DIR}/"
fi

echo ""
echo "Deployment complete!"
echo "  Control Panel:        ${PUBLIC_URL}/shared/control.html"
echo "  O Night Divine:       ${PUBLIC_URL}/ONightDivine/"
echo "  2025 Christmas Tour:  ${PUBLIC_URL}/2025XMasTour/room1.html"
echo "  CalDAV Proxy:         ${PUBLIC_URL}/caldav-proxy.php"

#!/usr/bin/env bash
set -euo pipefail

if [[ "${1:-}" == "" ]]; then
  echo "Usage: $0 YOUR_BRAVE_EXTENSION_ID [POLICIES_JSON_ABS_PATH]"
  exit 1
fi

EXT_ID="$1"
POLICIES_PATH="${2:-}"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HOST_NAME="com.app_policy_bridge"

BRAVE_NMH_DIR="$HOME/Library/Application Support/BraveSoftware/Brave-Browser/NativeMessagingHosts"
MANIFEST_PATH="$BRAVE_NMH_DIR/$HOST_NAME.json"

DIST_HOST="$ROOT_DIR/dist/host.js"
BIN_HOST="$ROOT_DIR/bin/host"

mkdir -p "$BRAVE_NMH_DIR"

if [[ ! -f "$DIST_HOST" ]]; then
  echo "Missing $DIST_HOST"
  echo "Build first:"
  echo "  cd \"$ROOT_DIR\" && npm install && npm run build"
  exit 1
fi

chmod +x "$BIN_HOST" || true

if [[ "$POLICIES_PATH" != "" ]]; then
  if [[ ! -f "$POLICIES_PATH" ]]; then
    echo "POLICIES_JSON_ABS_PATH not found: $POLICIES_PATH"
    exit 1
  fi
fi

cat > "$MANIFEST_PATH" <<EOF
{
  "name": "$HOST_NAME",
  "description": "App Policy Bridge native host",
  "path": "$BIN_HOST",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$EXT_ID/"]
}
EOF

echo "Installed native host manifest:"
echo "  $MANIFEST_PATH"
echo ""
echo "Next:"
echo "- Fully quit and relaunch Brave"
echo "- Ensure the extension uses native host name: $HOST_NAME"
if [[ "$POLICIES_PATH" != "" ]]; then
  echo ""
  echo "Note: to use a custom policies path, configure the extension to pass it as `policiesPath`."
fi



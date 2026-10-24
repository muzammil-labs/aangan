#!/usr/bin/env bash
# Starts the Chrome DevTools MCP server (browser control for Claude Code sessions). Referenced by /.mcp.json.
# In the cloud sandbox Chrome runs as root, which it refuses without --no-sandbox, and the default launch also waits for a
# display; the plugin's stock config (npx chrome-devtools-mcp with no flags) therefore timed out at start-up. Here we use the
# Chromium that Playwright pre-installs there (/opt/pw-browsers), headless and sandbox-off. On a developer's own computer
# there is no such folder, so the server starts with its normal defaults (a real Chrome, visible).
# Pinned to the version the ECC plugin pins; bump it deliberately.
set -euo pipefail
VERSION="1.10.1"
chrome="$(ls -d /opt/pw-browsers/chromium-*/chrome-linux/chrome 2>/dev/null | sort | tail -1 || true)"
if [ -n "$chrome" ] && [ "$(id -u)" = "0" ]; then
  exec npx -y "chrome-devtools-mcp@${VERSION}" --headless --isolated --executablePath "$chrome" \
    --chromeArg=--no-sandbox --chromeArg=--disable-gpu --chromeArg=--disable-dev-shm-usage --usageStatistics=false "$@"
fi
exec npx -y "chrome-devtools-mcp@${VERSION}" "$@"

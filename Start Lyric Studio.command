#!/bin/bash
# Double-click companion for "Launch Lyric Studio.html"
# Starts the local server (if needed) and opens the app in your browser.

cd "$(dirname "$0")" || exit 1
PORT="${PORT:-3847}"
URL="http://localhost:${PORT}/"

echo "Lyric Studio"
echo "------------"

# Already running? Just open the browser.
if curl -s -o /dev/null --connect-timeout 1 "http://127.0.0.1:${PORT}/"; then
  echo "Server already on port ${PORT}"
  open "$URL"
  # Keep a tiny window so double-launch from HTML still works
  sleep 2
  exit 0
fi

if [ ! -d node_modules ]; then
  echo "Installing dependencies (first run)…"
  npm install || {
    echo "npm install failed. Is Node.js installed? https://nodejs.org"
    read -r -p "Press Enter to close…"
    exit 1
  }
fi

# Free a stale process on the port if needed
if lsof -ti ":${PORT}" >/dev/null 2>&1; then
  echo "Clearing port ${PORT}…"
  lsof -ti ":${PORT}" | xargs kill -9 2>/dev/null || true
  sleep 0.4
fi

echo "Starting at ${URL}"
echo "(Close this window or press Ctrl+C to stop the server)"
echo ""

# Open browser once the server is accepting connections
(
  for i in $(seq 1 40); do
    if curl -s -o /dev/null --connect-timeout 0.5 "http://127.0.0.1:${PORT}/"; then
      open "$URL"
      exit 0
    fi
    sleep 0.35
  done
) &

exec node server.js

#!/bin/bash
# Starts the whole project for development on a Mac: backend, api tester and web app, each in its
# own Terminal window so the logs stay readable and closing one does not stop the others.
# The Mac twin of dev-start-windows.ps1.
#
#   ./dev-start-mac.command              start all three
#   ./dev-start-mac.command --no-browser start all three without opening the web app in the browser
#
# Double-clicking it in Finder works too: a .command file opens in Terminal.
#
# Backend     http://localhost:3456   (Spring Boot, ./mvnw spring-boot:run)
# API tester  http://localhost:1400   (Vite)
# Web app     http://localhost:1500   (Vite)
#
# It never stops anything. A part whose port is already in use is NOT started again, so a backend
# you already have running keeps running.

ROOT="$(cd "$(dirname "$0")" && pwd)"

NO_BROWSER=false
for arg in "$@"; do
    case "$arg" in
        --no-browser) NO_BROWSER=true ;;
        *) echo "Unknown option: $arg (the only one is --no-browser)"; exit 1 ;;
    esac
done

port_busy() {
    lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1
}

# Opens a new Terminal window, names it, goes to the folder and runs the command. The window stays
# open after the command ends, so an error can still be read.
start_in_window() {
    local title="$1" folder="$2" command="$3"
    local script="printf '\\\\033]0;${title}\\\\007'; cd '${folder}' && ${command}"
    osascript - "$script" <<'APPLESCRIPT' >/dev/null
on run argv
    tell application "Terminal"
        activate
        do script (item 1 of argv)
    end tell
end run
APPLESCRIPT
}

install_npm_if_missing() {
    if [ ! -d "$1/node_modules" ]; then
        echo "Installing packages in $1 (first run only)..."
        (cd "$1" && npm install --no-audit --no-fund)
    fi
}

# start NAME PORT FOLDER COMMAND: skipped when the port is in use, which usually means a copy is
# already running from an earlier window.
start() {
    local name="$1" port="$2" folder="$3" command="$4"
    if port_busy "$port"; then
        echo "  $name: port $port is already in use, so it was NOT started again. Is it running already?"
    else
        start_in_window "Orbit Sphere - $name ($port)" "$folder" "$command"
        echo "  $name: started  http://localhost:$port"
    fi
}

install_npm_if_missing "$ROOT/new-api-tester"
install_npm_if_missing "$ROOT/web"

if [ ! -f "$ROOT/web/.env" ]; then
    echo "WARNING: web/.env is missing: copy web/.env.example to web/.env and fill in VITE_PLATFORM_ACCESS_KEY."
fi
if ! grep -q '^app.platform.access-key' "$ROOT/backend/src/main/resources/application.properties" 2>/dev/null; then
    echo "WARNING: app.platform.access-key is not in backend/src/main/resources/application.properties."
    echo "         The backend will not start without it."
fi

echo ""
start 'Backend'    3456 "$ROOT/backend"        './mvnw spring-boot:run'
start 'API tester' 1400 "$ROOT/new-api-tester" 'npm run dev'
start 'Web'        1500 "$ROOT/web"            'npm run dev'
echo ""
echo "Close a window, or press Ctrl+C in it, to stop that one."

if [ "$NO_BROWSER" = false ]; then
    # The backend takes a few seconds; the web app is up almost at once and works without it
    # until a screen calls the API.
    sleep 4
    open 'http://localhost:1500'
fi

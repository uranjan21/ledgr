#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  run.sh — Start ledgr (database + backend + frontend) from a
#           clean slate. Detects DB type from backend/.env:
#             - sqlite (local dev): file-based, no server needed
#             - postgres (prod-like): spins up via `docker compose up db`
#  Usage: ./run.sh
# ─────────────────────────────────────────────────────────────

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
BACKEND_VENV="$BACKEND_DIR/.venv"

# ── Colours ──────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { echo -e "${CYAN}${BOLD}[ledgr]${RESET} $*"; }
ok()   { echo -e "${GREEN}✔${RESET}  $*"; }
warn() { echo -e "${YELLOW}⚠${RESET}  $*"; }
err()  { echo -e "${RED}✘  $*${RESET}"; }

# ── 1. Kill anything on ports 8000 and 5173 ──────────────────
kill_port() {
  local port=$1
  local pids
  pids=$(lsof -ti tcp:"$port" 2>/dev/null || true)
  if [ -n "$pids" ]; then
    warn "Port $port in use — killing PID(s) $pids..."
    echo "$pids" | xargs kill -9 2>/dev/null || true
    sleep 0.6
    ok "Port $port freed"
  else
    ok "Port $port is free"
  fi
}

log "Freeing ports..."
kill_port 8000
kill_port 5173

# ── 2. Verify backend venv & deps ────────────────────────────
log "Checking backend virtual environment..."
if [ ! -f "$BACKEND_VENV/bin/python" ]; then
  warn "No .venv found — creating one..."
  python3 -m venv "$BACKEND_VENV"
  ok "venv created"
fi

BACKEND_PYTHON="$BACKEND_VENV/bin/python"
BACKEND_PIP="$BACKEND_VENV/bin/pip"
BACKEND_UVICORN="$BACKEND_VENV/bin/uvicorn"

if ! "$BACKEND_PYTHON" -c "import sqlmodel" 2>/dev/null; then
  warn "Dependencies missing — installing from requirements.txt..."
  "$BACKEND_PIP" install -q -r "$BACKEND_DIR/requirements.txt"
  ok "Backend dependencies installed"
else
  ok "Backend dependencies present"
fi

# ── 3. Verify frontend node_modules ──────────────────────────
log "Checking frontend dependencies..."
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  warn "node_modules missing — running npm install..."
  (cd "$FRONTEND_DIR" && npm install --silent)
  ok "Frontend dependencies installed"
else
  ok "Frontend dependencies present"
fi

# ── 3.5 Start the database ───────────────────────────────────
log "Checking database..."
ENV_FILE="$BACKEND_DIR/.env"
DB_URL=""
[ -f "$ENV_FILE" ] && DB_URL=$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d'=' -f2-)

DB_KIND="sqlite"
case "$DB_URL" in
  postgres*|*postgresql*) DB_KIND="postgres" ;;
  sqlite*|"")             DB_KIND="sqlite" ;;
esac

if [ "$DB_KIND" = "postgres" ]; then
  if ! command -v docker >/dev/null 2>&1; then
    err "DATABASE_URL points to Postgres but Docker isn't installed/available."
    echo -e "${YELLOW}  Install Docker Desktop, or switch DATABASE_URL back to sqlite for local dev.${RESET}"
    exit 1
  fi
  log "Starting Postgres container (docker compose)..."
  (cd "$ROOT_DIR" && docker compose up -d db) >/tmp/ledgr_db.log 2>&1

  DB_READY=0
  for i in $(seq 1 30); do
    sleep 1
    HEALTH=$(docker inspect --format='{{.State.Health.Status}}' "$(cd "$ROOT_DIR" && docker compose ps -q db)" 2>/dev/null || echo "")
    if [ "$HEALTH" = "healthy" ]; then
      DB_READY=1
      break
    fi
  done

  if [ $DB_READY -eq 1 ]; then
    ok "Postgres is UP (container healthy)"
  else
    err "Postgres failed to become healthy. Log:"
    tail -20 /tmp/ledgr_db.log
    exit 1
  fi
else
  # SQLite is file-based — no server process to start, just make sure the
  # path is writable so the backend can create the .db file on boot.
  DB_PATH=$(echo "$DB_URL" | sed -E 's#sqlite\+aiosqlite:///##')
  [ -z "$DB_PATH" ] && DB_PATH="./cadesk.db"
  DB_DIR=$(dirname "$BACKEND_DIR/$DB_PATH")
  mkdir -p "$DB_DIR" 2>/dev/null || true
  ok "Database is SQLite (file-based — no server needed) → $DB_PATH"
fi

# ── 4. Start backend ─────────────────────────────────────────
log "Starting backend..."
BACKEND_LOG="/tmp/ledgr_backend.log"
> "$BACKEND_LOG"  # clear previous log

(
  cd "$BACKEND_DIR"
  "$BACKEND_UVICORN" app.main:app --reload --port 8000 2>&1 | tee -a "$BACKEND_LOG" &
  echo $! > /tmp/ledgr_backend.pid
)

# Wait for backend to be ready — real HTTP ping (up to 20s)
BACKEND_READY=0
for i in $(seq 1 40); do
  sleep 0.5
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:8000/docs 2>/dev/null || echo "000")
  if [ "$STATUS" = "200" ]; then
    BACKEND_READY=1
    break
  fi
  # If we see a crash in the log before server is up, bail early
  if [ $i -gt 8 ] && grep -q "ImportError\|ModuleNotFoundError\|SyntaxError" "$BACKEND_LOG" 2>/dev/null; then
    break
  fi
done

if [ $BACKEND_READY -eq 1 ]; then
  echo -e "\n${GREEN}${BOLD}  ✔ Backend is UP!${RESET}  →  http://localhost:8000"
else
  echo -e "\n${RED}${BOLD}  ✘ Backend FAILED to start. Error log:${RESET}"
  tail -25 "$BACKEND_LOG"
  echo -e "\n${YELLOW}  Fix the error above and re-run ./run.sh${RESET}"
  kill_port 8000
  exit 1
fi

# ── 5. Start WhatsApp webhook tunnel ─────────────────────────
log "Starting webhook tunnel (localtunnel → port 8000)..."
TUNNEL_LOG="/tmp/ledgr_tunnel.log"
> "$TUNNEL_LOG"
TUNNEL_URL=""

if command -v lt >/dev/null 2>&1; then
  lt --port 8000 --subdomain ledgr-dev > "$TUNNEL_LOG" 2>&1 &
  echo $! > /tmp/ledgr_tunnel.pid
elif command -v npx >/dev/null 2>&1; then
  npx --yes localtunnel --port 8000 --subdomain ledgr-dev > "$TUNNEL_LOG" 2>&1 &
  echo $! > /tmp/ledgr_tunnel.pid
else
  warn "No tunnel tool found (lt / npx). WhatsApp webhooks won't work from localhost."
  warn "Install with: npm install -g localtunnel"
fi

if [ -f /tmp/ledgr_tunnel.pid ]; then
  # Wait up to 12s for the URL to appear in tunnel output
  for i in $(seq 1 24); do
    sleep 0.5
    TUNNEL_URL=$(grep -oE 'https://[a-z0-9.-]+\.lhr\.life' "$TUNNEL_LOG" 2>/dev/null | head -1)
    [ -n "$TUNNEL_URL" ] && break
  done
  if [ -n "$TUNNEL_URL" ]; then
    ok "Tunnel is UP → $TUNNEL_URL"
  else
    warn "Tunnel started but URL not detected yet — check $TUNNEL_LOG"
  fi
fi

# ── 6. Start frontend ────────────────────────────────────────
log "Starting frontend..."
FRONTEND_LOG="/tmp/ledgr_frontend.log"
> "$FRONTEND_LOG"

(
  cd "$FRONTEND_DIR"
  npm run dev 2>&1 | tee -a "$FRONTEND_LOG" &
  echo $! > /tmp/ledgr_frontend.pid
)

# Wait for Vite to be ready (up to 15s)
FRONTEND_READY=0
for i in $(seq 1 30); do
  sleep 0.5
  if grep -q "Local:" "$FRONTEND_LOG" 2>/dev/null; then
    FRONTEND_READY=1
    break
  fi
done

if [ $FRONTEND_READY -eq 1 ]; then
  echo -e "${GREEN}${BOLD}  ✔ Frontend is UP!${RESET}  →  http://localhost:5173"
else
  echo -e "${RED}${BOLD}  ✘ Frontend FAILED to start. Last log:${RESET}"
  tail -10 "$FRONTEND_LOG"
fi

# ── 7. Final summary ─────────────────────────────────────────
echo ""
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "  ${GREEN}${BOLD}🚀 ledgr is running!${RESET}"
if [ "$DB_KIND" = "postgres" ]; then
  echo -e "  Database → ${CYAN}Postgres (docker container, healthy)${RESET}"
else
  echo -e "  Database → ${CYAN}SQLite ($DB_PATH)${RESET}"
fi
echo -e "  Backend  → ${CYAN}http://localhost:8000${RESET}"
echo -e "  Frontend → ${CYAN}http://localhost:5173${RESET}"
echo -e "  API Docs → ${CYAN}http://localhost:8000/docs${RESET}"
if [ -n "$TUNNEL_URL" ]; then
  echo -e "  Webhook  → ${CYAN}${TUNNEL_URL}/api/whatsapp/webhook${RESET}  ← paste this in Meta dashboard"
else
  echo -e "  Webhook  → ${YELLOW}tunnel not running — WhatsApp inbound disabled${RESET}"
fi
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "  Press ${BOLD}Ctrl+C${RESET} to stop all servers"
echo ""

# ── 8. Handle Ctrl+C ─────────────────────────────────────────
cleanup() {
  echo ""
  log "Shutting down..."
  kill_port 8000
  kill_port 5173
  if [ -f /tmp/ledgr_tunnel.pid ]; then
    kill "$(cat /tmp/ledgr_tunnel.pid)" 2>/dev/null || true
    ok "Tunnel stopped"
  fi
  if [ "$DB_KIND" = "postgres" ]; then
    log "Stopping Postgres container..."
    (cd "$ROOT_DIR" && docker compose stop db) >/dev/null 2>&1 || true
    ok "Postgres stopped"
  fi
  rm -f /tmp/ledgr_backend.pid /tmp/ledgr_frontend.pid /tmp/ledgr_tunnel.pid \
         /tmp/ledgr_backend.log /tmp/ledgr_frontend.log /tmp/ledgr_db.log /tmp/ledgr_tunnel.log
  ok "All stopped. Goodbye!"
  exit 0
}

trap cleanup INT TERM

# Stream both logs live so you see output in terminal
tail -f "$BACKEND_LOG" "$FRONTEND_LOG" &
TAIL_PID=$!

wait
kill $TAIL_PID 2>/dev/null || true

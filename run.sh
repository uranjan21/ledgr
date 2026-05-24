#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────
#  run.sh — Start ca-desk (backend + frontend) from a clean slate
#  Usage: ./run.sh
# ─────────────────────────────────────────────────────────────

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
BACKEND_VENV="$BACKEND_DIR/.venv"

# ── Colours ──────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

log()  { echo -e "${CYAN}${BOLD}[ca-desk]${RESET} $*"; }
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

# ── 4. Start backend ─────────────────────────────────────────
log "Starting backend..."
BACKEND_LOG="/tmp/cadesk_backend.log"
> "$BACKEND_LOG"  # clear previous log

(
  cd "$BACKEND_DIR"
  "$BACKEND_UVICORN" app.main:app --reload --port 8000 2>&1 | tee -a "$BACKEND_LOG" &
  echo $! > /tmp/cadesk_backend.pid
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

# ── 5. Start frontend ─────────────────────────────────────────
log "Starting frontend..."
FRONTEND_LOG="/tmp/cadesk_frontend.log"
> "$FRONTEND_LOG"

(
  cd "$FRONTEND_DIR"
  npm run dev 2>&1 | tee -a "$FRONTEND_LOG" &
  echo $! > /tmp/cadesk_frontend.pid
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

# ── 6. Final summary ─────────────────────────────────────────
echo ""
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "  ${GREEN}${BOLD}🚀 ca-desk is running!${RESET}"
echo -e "  Backend  → ${CYAN}http://localhost:8000${RESET}"
echo -e "  Frontend → ${CYAN}http://localhost:5173${RESET}"
echo -e "  API Docs → ${CYAN}http://localhost:8000/docs${RESET}"
echo -e "${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "  Press ${BOLD}Ctrl+C${RESET} to stop both servers"
echo ""

# ── 7. Handle Ctrl+C ─────────────────────────────────────────
cleanup() {
  echo ""
  log "Shutting down..."
  kill_port 8000
  kill_port 5173
  rm -f /tmp/cadesk_backend.pid /tmp/cadesk_frontend.pid \
         /tmp/cadesk_backend.log /tmp/cadesk_frontend.log
  ok "All stopped. Goodbye!"
  exit 0
}

trap cleanup INT TERM

# Stream both logs live so you see output in terminal
tail -f "$BACKEND_LOG" "$FRONTEND_LOG" &
TAIL_PID=$!

wait
kill $TAIL_PID 2>/dev/null || true

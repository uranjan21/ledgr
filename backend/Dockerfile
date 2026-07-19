# ── Builder stage ────────────────────────────────────────────────────────────
FROM python:3.11-slim AS builder

WORKDIR /app

# System deps for Pillow, pdfplumber, weasyprint
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc libpango-1.0-0 libpangocairo-1.0-0 libcairo2 libgdk-pixbuf2.0-0 \
    libffi-dev libxml2-dev libxslt1-dev zlib1g-dev \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip && pip install --no-cache-dir -r requirements.txt

# ── Runtime stage ─────────────────────────────────────────────────────────────
FROM python:3.11-slim AS runtime

WORKDIR /app

# Copy only runtime system libs needed
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpango-1.0-0 libpangocairo-1.0-0 libcairo2 libgdk-pixbuf2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.11/site-packages /usr/local/lib/python3.11/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Copy app code
COPY . .

# Create storage directory
RUN mkdir -p storage

# Non-root user for security
RUN useradd -m -u 1000 ledgr && chown -R ledgr:ledgr /app
USER ledgr

EXPOSE 8000

# The in-process APScheduler must run in EXACTLY ONE process. This image runs
# 2 uvicorn workers, so the scheduler is disabled here by default — run a single
# dedicated scheduler process/service with RUN_SCHEDULER=true instead. Leaving it
# on would double-fire daily_whatsapp_reminders (clients nudged twice) and race
# nightly_refresh/daily_govt_sync against the same rows.
ENV RUN_SCHEDULER=false

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2"]

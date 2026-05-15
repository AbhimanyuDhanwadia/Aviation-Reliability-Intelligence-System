# ── Aviation Reliability Intelligence Platform ──
# Slim Python 3.13 + psql client for schema init
# ─────────────────────────────────────────────────

FROM python:3.12-slim AS base

# Install PostgreSQL client (for schema init)
RUN apt-get update && \
    apt-get install -y --no-install-recommends postgresql-client && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ── Install Python dependencies ──────────────────
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# ── Copy application code ────────────────────────
COPY backend/core/      ./core/
COPY backend/services/  ./services/
COPY backend/telemetry/ ./telemetry/
COPY backend/main.py    .
COPY backend/__init__.py .
COPY schema.sql    .
COPY migrate_v2.py .
COPY train_model.py .
COPY flight_delay_model.pkl .
COPY model_features.pkl     .

# ── Runtime ──────────────────────────────────────
ENV PYTHONUNBUFFERED=1

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]

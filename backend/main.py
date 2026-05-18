"""
main.py  —  FastAPI REST API for the Aviation Reliability Intelligence Platform.

Implements a cache-through pattern:
  GET /flight/{flight_number}
    1. Check silver.flight_cache  (5-min TTL)
    2. If fresh  → return cached data
    3. If stale / missing → fetch from mock API → write Bronze → UPSERT Silver → return

Usage:
    cd backend && uvicorn main:app --reload --port 8000
"""

import json
import pandas as pd
import re
from datetime import datetime, timedelta, timezone
import asyncio

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

import joblib

from core.database import get_engine, check_connection
from services.commercial_api import get_flight_schedule, get_live_telemetry as fetch_fr24_telemetry
from contextlib import asynccontextmanager
from services.scheduler import start_scheduler, shutdown_scheduler, INDIA_BOUNDS, manager

# ── ML model (loaded once at startup) ─────────────────────
import logging
from pathlib import Path as _Path
logger = logging.getLogger("app")

_ROOT = _Path(__file__).resolve().parent.parent   # project root

try:
    _model = joblib.load(_ROOT / "flight_delay_model.pkl")
    _model_features = joblib.load(_ROOT / "model_features.pkl")
except FileNotFoundError:
    logger.warning("ML models not found. Please run 'python train_model.py'!")
    _model = None
    _model_features = []

@asynccontextmanager
async def lifespan(app: FastAPI):
    start_scheduler()
    yield
    await shutdown_scheduler()

# ── App setup ─────────────────────────────────────────────

app = FastAPI(
    title="Aviation Reliability Intelligence Platform",
    description="On-demand flight status with cache-through architecture",
    version="2.0.0",
    lifespan=lifespan,
)

# ── Callsign / Flight-number normalization ────────────────
#
# Supports every format a user might enter:
#   IATA  :  6E-2187  6E 2187  6E2187
#   ICAO  :  IGO2187  IGO-2187
#   Typos :  IG5-041 (IndiGo ≈ "IG"), AI5-204 (Air India ≈ "AI")
#
# Each airline entry:
#   iata   – 2-letter IATA code   (user-facing)
#   icao   – 3-letter ICAO code   (ADS-B callsign prefix)
#   fuzzy  – alternate prefixes users sometimes type

_AIRLINES = [
    {"iata": "6E", "icao": "IGO", "fuzzy": ["IG", "IN", "IGO", "INDIGO"]},          # IndiGo
    {"iata": "AI", "icao": "AIC", "fuzzy": ["AIC", "AIRINDIA", "AIN"]},              # Air India
    {"iata": "SG", "icao": "SEJ", "fuzzy": ["SEJ", "SPICEJET", "SPJ"]},              # SpiceJet
    {"iata": "UK", "icao": "VTI", "fuzzy": ["VTI", "VISTARA", "VST"]},              # Vistara
    {"iata": "G8", "icao": "GOW", "fuzzy": ["GOW", "GOFIRST", "GOF"]},              # Go First
    {"iata": "QP", "icao": "AKJ", "fuzzy": ["AKJ", "AKASA", "AKS"]},               # Akasa Air
    {"iata": "I5", "icao": "IAD", "fuzzy": ["IAD", "AIRASIAI", "AIRASIA"]},         # AIX Connect
    {"iata": "IX", "icao": "AXB", "fuzzy": ["AXB", "AIRINDIAEXPRESS", "AIX"]},     # Air India Express
    {"iata": "DP", "icao": "PBD", "fuzzy": ["PBD", "POBEDA", "DP"]},              # Pobeda
]

# Build lookup maps
_IATA_TO_ENTRY = {a["iata"]: a for a in _AIRLINES}
_ICAO_TO_ENTRY = {a["icao"]: a for a in _AIRLINES}
_FUZZY_TO_ENTRY: dict = {}
for _a in _AIRLINES:
    for _f in _a["fuzzy"]:
        _FUZZY_TO_ENTRY[_f] = _a


def sanitize_flight_input(raw: str) -> str:
    """
    Strip ALL non-alphanumeric characters and uppercase the result.
    This is the perfect filter that runs before any search cascade stage.

    Examples:
        " AI-2119 " → "AI2119"
        "6E_2187"   → "6E2187"
        " 6E 2187 " → "6E2187"
        "ai-204"    → "AI204"
    """
    return re.sub(r'[^A-Z0-9]', '', raw.upper())


def normalize_flight_number(raw: str) -> tuple[str, str | None]:
    """
    Parse any user-entered flight identifier into a canonical ICAO callsign
    and the matched IATA code (or None if unrecognised).

    Expects a pre-sanitized input (alphanumeric only, uppercase).
    Use sanitize_flight_input() before calling this.

    Examples:
        "6E2187"  → ("IGO2187",  "6E")
        "IG5041"  → ("IGO041",   "6E")   ← fuzzy "IG" matches IndiGo
        "AI204"   → ("AIC204",   "AI")
        "IGO2187" → ("IGO2187",  "6E")   ← already ICAO
        "UK971"   → ("VTI971",   "UK")
    """
    s = raw.upper().strip()

    # 1. Strip separators to get a raw token (kept for safety, input should already be clean)
    token = re.sub(r"[-\s]+", "", s)          # e.g. "6E2187", "IG5041"

    # 2. Try exact IATA prefix (2 chars)
    for iata, entry in _IATA_TO_ENTRY.items():
        if token.startswith(iata):
            num = token[len(iata):]
            if num.isdigit():
                return entry["icao"] + num, iata

    # 3. Try exact ICAO prefix (3 chars)
    for icao, entry in _ICAO_TO_ENTRY.items():
        if token.startswith(icao):
            num = token[len(icao):]
            if num.isdigit():
                return icao + num, entry["iata"]

    # 4. Fuzzy: split the ORIGINAL string on a separator first, then match prefix
    #    "IG5-041" → parts = ["IG5", "041"] → prefix "IG" matches, num = "041"
    # Try splitting on the original raw separator
    parts = re.split(r'[-\s]+', s.strip(), maxsplit=1)
    if len(parts) == 2:
        prefix_part, num_part = parts[0], parts[1]
        if num_part.isdigit():
            for prefix_len in (len(prefix_part), 3, 2):
                prefix = prefix_part[:prefix_len]
                if prefix in _FUZZY_TO_ENTRY:
                    entry = _FUZZY_TO_ENTRY[prefix]
                    return entry["icao"] + num_part, entry["iata"]

    # 5. No separator — fuzzy match on unsplit token, skip non-digit junk after prefix
    for prefix_len in (3, 2):
        prefix = token[:prefix_len]
        if prefix in _FUZZY_TO_ENTRY:
            entry = _FUZZY_TO_ENTRY[prefix]
            rest = token[prefix_len:]
            m = re.search(r'\d+$', rest)   # digits at END (e.g. "IGO041" → "041")
            if m:
                num = m.group(0)
                return entry["icao"] + num, entry["iata"]

    # 5. Nothing matched — return original uppercase, no IATA
    return token, None


def get_icao_callsigns(flight_number: str) -> list[str]:
    """
    Return all plausible callsign variants for *flight_number* to query the DB.
    Always includes the ICAO form; also includes the raw input as a fallback.
    """
    icao_form, iata = normalize_flight_number(flight_number)
    variants = []

    # ICAO callsign (e.g. IGO2187)
    variants.append(icao_form)

    # Also add the IATA form in case that's what's stored (e.g. 6E2187)
    if iata:
        entry = _IATA_TO_ENTRY.get(iata)
        if entry:
            num = icao_form[len(entry["icao"]):]
            variants.append(iata + num)         # e.g. "6E2187"
            variants.append(iata + "-" + num)   # e.g. "6E-2187"

    # Always include the raw stripped token as last fallback
    raw = flight_number.upper().replace("-", "").replace(" ", "")
    if raw not in variants:
        variants.append(raw)

    return variants


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",  "http://127.0.0.1:3000",
        "http://localhost:5173",  "http://127.0.0.1:5173",
    ],
    allow_methods=["*"],
    allow_headers=["*"],
)

CACHE_TTL_MINUTES = 5

engine = get_engine()


# ── SQL ───────────────────────────────────────────────────

CHECK_CACHE_SQL = text("""
    SELECT
        flight_number,
        airline_code,
        aircraft_type,
        departure_airport,
        arrival_airport,
        scheduled_departure,
        estimated_delay_minutes,
        status,
        updated_at
    FROM silver.flight_cache
    WHERE flight_number = :flight_number
      AND updated_at > NOW() - INTERVAL ':ttl minutes'
""")

# We build the TTL check dynamically because parameter binding
# doesn't work inside INTERVAL literals in all drivers.
def _cache_query(ttl_minutes: int) -> text:
    return text(f"""
        SELECT
            flight_number,
            airline_code,
            aircraft_type,
            departure_airport,
            arrival_airport,
            scheduled_departure,
            estimated_delay_minutes,
            status,
            updated_at
        FROM silver.flight_cache
        WHERE flight_number = :flight_number
          AND updated_at > NOW() - INTERVAL '{ttl_minutes} minutes'
    """)


INSERT_BRONZE_SQL = text("""
    INSERT INTO bronze.api_responses (flight_number, raw_payload, fetched_at)
    VALUES (:flight_number, :raw_payload, NOW())
    RETURNING response_id
""")

UPSERT_SILVER_SQL = text("""
    INSERT INTO silver.flight_cache (
        flight_number, airline_code, aircraft_type,
        departure_airport, arrival_airport,
        scheduled_departure, estimated_delay_minutes,
        status, source_response_id, updated_at
    )
    VALUES (
        :flight_number, :airline_code, :aircraft_type,
        :departure_airport, :arrival_airport,
        :scheduled_departure, :estimated_delay_minutes,
        :status, :source_response_id, NOW()
    )
    ON CONFLICT (flight_number)
    DO UPDATE SET
        airline_code            = EXCLUDED.airline_code,
        aircraft_type           = EXCLUDED.aircraft_type,
        departure_airport       = EXCLUDED.departure_airport,
        arrival_airport         = EXCLUDED.arrival_airport,
        scheduled_departure     = EXCLUDED.scheduled_departure,
        estimated_delay_minutes = EXCLUDED.estimated_delay_minutes,
        status                  = EXCLUDED.status,
        source_response_id      = EXCLUDED.source_response_id,
        updated_at              = NOW()
    RETURNING
        flight_number, airline_code, aircraft_type,
        departure_airport, arrival_airport,
        scheduled_departure, estimated_delay_minutes,
        status, updated_at
""")

HISTORY_SQL = text("""
    SELECT response_id, raw_payload, fetched_at
    FROM (
        SELECT response_id, f AS raw_payload, fetched_at
        FROM bronze.api_responses,
        LATERAL jsonb_array_elements(raw_payload) AS f
        WHERE flight_number = 'BATCH' AND f->>'flight_number' = ANY(:callsigns)
        UNION ALL
        SELECT response_id, raw_payload, fetched_at
        FROM bronze.api_responses
        WHERE flight_number = ANY(:callsigns)
    ) sub
    ORDER BY fetched_at ASC
""")

AIRLINE_ANALYTICS_SQL = text("""
    SELECT
        metric_date,
        airline_code,
        total_flights,
        avg_delay_min,
        max_delay_min,
        cancellation_count,
        on_time_pct
    FROM gold.airline_daily_metrics
    WHERE airline_code = :airline_code
    ORDER BY metric_date DESC
    LIMIT 30
""")

AIRPORT_ANALYTICS_SQL = text("""
    SELECT
        metric_date,
        airport_iata,
        departures,
        arrivals,
        avg_delay_min
    FROM gold.airport_daily_metrics
    WHERE airport_iata = :airport_iata
    ORDER BY metric_date DESC
    LIMIT 30
""")

OVERVIEW_ANALYTICS_SQL = text("""
    SELECT 
        (SELECT COUNT(*) FROM silver.flight_cache) AS total_flights_tracked,
        (SELECT COUNT(DISTINCT icao24) FROM telemetry.live_positions WHERE observed_at > NOW() - INTERVAL '30 minutes') AS active_aircraft
""")


# ── Helpers ───────────────────────────────────────────────

def _row_to_dict(row, keys) -> dict:
    """Convert a SQLAlchemy Row to a serializable dict."""
    d = dict(zip(keys, row))
    # Convert datetime objects to ISO strings
    for k, v in d.items():
        if isinstance(v, datetime):
            d[k] = v.isoformat()
    return d


def _normalise_payload(payload: dict) -> dict:
    """Extract flat Silver columns from a raw API response."""
    flight = payload["flight"]
    sched  = payload["schedule"]
    prefix = flight["flight_number"].split("-")[0] if "-" in flight["flight_number"] else flight["flight_number"][:2]

    return {
        "flight_number":            flight["flight_number"],
        "airline_code":             flight["airline"]["iata_code"],
        "aircraft_type":            flight.get("aircraft_type"),
        "departure_airport":        flight["route"]["origin"]["iata"],
        "arrival_airport":          flight["route"]["destination"]["iata"],
        "scheduled_departure":      sched["departure"].get("scheduled_utc"),
        "estimated_delay_minutes":  payload["delay"]["estimated_delay_minutes"],
        "status":                   payload.get("status", "scheduled"),
    }


# ── Routes ────────────────────────────────────────────────

@app.get("/")
def root():
    return {
        "service": "Aviation Reliability Intelligence Platform",
        "version": "2.0.0",
        "endpoints": [
            "GET /flight/{flight_number}",
            "GET /flight/{flight_number}/history",
            "GET /flight/{flight_number}/summary",
            "GET /flight/{flight_number}/predict",
            "GET /telemetry/live",
            "GET /telemetry/aircraft/{icao24}",
            "GET /pipeline/bronze",
            "GET /pipeline/silver",
            "GET /analytics/airline/{code}",
            "GET /analytics/airport/{iata}",
            "GET /analytics/overview",
            "GET /health",
        ],
    }


@app.get("/health")
def health():
    db_ok = check_connection()
    return JSONResponse(
        status_code=200 if db_ok else 503,
        content={
            "database": "connected" if db_ok else "unreachable",
            "telemetry_sources": manager.source_names,
        },
    )

@app.get("/pipeline/bronze")
def get_pipeline_bronze(limit: int = 10):
    limit = max(1, min(limit, 100))  # clamp 1–100
    with engine.connect() as conn:
        result = conn.execute(
            text("SELECT response_id, flight_number, fetched_at, raw_payload FROM bronze.api_responses ORDER BY fetched_at DESC LIMIT :limit"),
            {"limit": limit}
        )
        rows = result.fetchall()
    return [{
        "response_id": getattr(row, "response_id", None),
        "flight_number": getattr(row, "flight_number", None),
        "fetched_at": row.fetched_at.isoformat() if getattr(row, "fetched_at", None) else None,
        "raw_payload": row.raw_payload if getattr(row, "raw_payload", None) else None
    } for row in rows]

@app.get("/pipeline/silver")
def get_pipeline_silver(limit: int = 10):
    limit = max(1, min(limit, 100))  # clamp 1–100
    with engine.connect() as conn:
        result = conn.execute(
            text("SELECT flight_number, airline_code, departure_airport, arrival_airport, status, estimated_delay_minutes, updated_at FROM silver.flight_cache ORDER BY updated_at DESC LIMIT :limit"),
            {"limit": limit}
        )
        rows = result.fetchall()
    return [{
        "flight_number": getattr(row, "flight_number", None),
        "airline_code": getattr(row, "airline_code", None),
        "departure_airport": getattr(row, "departure_airport", None),
        "arrival_airport": getattr(row, "arrival_airport", None),
        "status": getattr(row, "status", None),
        "estimated_delay_minutes": getattr(row, "estimated_delay_minutes", None),
        "updated_at": row.updated_at.isoformat() if getattr(row, "updated_at", None) else None
    } for row in rows]

@app.get("/pipeline/status")
def get_pipeline_status():
    with engine.connect() as conn:
        # 1. Row counts for layers
        bronze_count = conn.execute(text("SELECT COUNT(*) FROM bronze.api_responses")).scalar() or 0
        silver_count = conn.execute(text("SELECT COUNT(*) FROM silver.flight_cache")).scalar() or 0
        
        # 2. Last harvest timestamp
        last_harvest = conn.execute(text("SELECT MAX(fetched_at) FROM bronze.api_responses")).scalar()
        
        # 3. Total individual flight records stored in Bronze.
        # raw_payload stores one JSON object per callsign row (not an array),
        # so we count rows directly instead of using jsonb_array_length.
        total_scraped = conn.execute(text("""
            SELECT COUNT(*)
            FROM bronze.api_responses
            WHERE flight_number != 'BATCH'
        """)).scalar() or 0
        
    return {
        "total_flights_scraped": int(total_scraped),
        "bronze_row_count": int(bronze_count),
        "silver_row_count": int(silver_count),
        "last_harvest_at": last_harvest.isoformat() if last_harvest else None
    }

@app.get("/flight/{flight_number}")
async def get_flight(flight_number: str):
    """
    Phase 2 Data Bridge (Restored Factual Architecture):
    1. Check silver.flight_cache for factual recorded data.
    2. Enrich with live telemetry if available.
    3. Fallback to factual simulation (index-based) if missing.
    """
    # ── Sanitize: strip spaces, hyphens, underscores, ALL non-alphanumeric chars ──
    # This runs BEFORE the 3-stage Search Cascade so all downstream logic
    # receives a clean "AI2119" form rather than "AI-2119" or " AI 2119 ".
    clean_query = sanitize_flight_input(flight_number)
    if not clean_query:
        raise HTTPException(status_code=422, detail="Flight number must contain at least one alphanumeric character.")
    flight_number = clean_query
    logger.info("Flight lookup: raw=%r → sanitized=%r", flight_number, clean_query)
    
    # ── 1. Check Bronze/Silver Cache First (The 'Recorded' Data) ──
    cached_data = None
    with engine.connect() as conn:
        # Check if we have a fresh record in Silver
        result = conn.execute(
            text("""
                SELECT flight_number, airline_code, aircraft_type,
                       departure_airport, arrival_airport, scheduled_departure,
                       estimated_delay_minutes, status, updated_at
                FROM silver.flight_cache
                WHERE flight_number = :flight_number
                   OR flight_number = ANY(:callsigns)
                ORDER BY updated_at DESC LIMIT 1
            """),
            {"flight_number": flight_number, "callsigns": get_icao_callsigns(flight_number)}
        )
        row = result.fetchone()
        if row:
            cached_data = {
                "flight_number": row.flight_number,
                "airline_code": row.airline_code,
                "aircraft_type": row.aircraft_type,
                "departure": row.departure_airport,
                "arrival": row.arrival_airport,
                "scheduled_departure": row.scheduled_departure.isoformat() if row.scheduled_departure else None,
                "estimated_delay_minutes": row.estimated_delay_minutes,
                "status": row.status,
                "updated_at": row.updated_at.isoformat()
            }

    # ── 2. Fetch live physics data (Ground Truth) ─────
    # Strategy A: Global direct search via FR24 (circuit-broken)
    telemetry_data = await fetch_fr24_telemetry(flight_number)
    
    telemetry = None
    if telemetry_data:
        class DummyTelemetry: pass
        telemetry = DummyTelemetry()
        telemetry.latitude = telemetry_data["latitude"]
        telemetry.longitude = telemetry_data["longitude"]
        telemetry.baro_altitude = telemetry_data["altitude"]
        telemetry.velocity = telemetry_data["velocity"]
        telemetry.track = telemetry_data["track"]
        telemetry.source = telemetry_data["source"]
        telemetry.details = telemetry_data["details"]
    
    # Strategy B: Fallback to local live DB cache
    if not telemetry:
        target_callsigns = get_icao_callsigns(flight_number)
        with engine.connect() as conn:
            result = conn.execute(
                text("""
                    SELECT latitude, longitude, baro_altitude, velocity, track, source
                    FROM telemetry.live_positions
                    WHERE TRIM(UPPER(callsign)) = ANY(:callsigns)
                      AND ingested_at > NOW() - INTERVAL '30 minutes'
                    ORDER BY ingested_at DESC LIMIT 1
                """),
                {"callsigns": target_callsigns}
            )
            row = result.fetchone()
        
    if row:
        class DummyTelemetry:
            pass
        telemetry = DummyTelemetry()
        telemetry.latitude = row.latitude
        telemetry.longitude = row.longitude
        telemetry.baro_altitude = row.baro_altitude
        telemetry.velocity = row.velocity
        telemetry.track = row.track
        telemetry.source = row.source
            
    # ── 3. Determine Final State ───────────────────
    fidelity = "LIVE" if telemetry else ("FACTUAL" if cached_data else "USUAL_ROUTE")
    
    # Physics
    lat = telemetry.latitude if telemetry else None
    lon = telemetry.longitude if telemetry else None
    alt = telemetry.baro_altitude if telemetry else None
    vel = telemetry.velocity if telemetry else None
    track = telemetry.track if telemetry else None
    
    # ── Allowed status values (mirrors schema CHECK constraint) ─────────
    _VALID_STATUS = {"scheduled", "completed", "cancelled", "diverted", "in_progress"}

    def _safe_status(s: str) -> str:
        """Map any FR24/fallback status string to a schema-valid value."""
        s = (s or "scheduled").lower().strip()
        if s in _VALID_STATUS:
            return s
        if "progress" in s or "air" in s:
            return "in_progress"
        if "land" in s or "arrived" in s or "complete" in s:
            return "completed"
        if "cancel" in s:
            return "cancelled"
        if "divert" in s:
            return "diverted"
        return "scheduled"

    # Commercial/Factual Schedule
    dep_terminal = "N/A"
    arr_terminal = "N/A"
    dep = "Unknown"
    arr = "Unknown"
    sched_dep = None
    sched_arr = None
    aircraft = "Unknown"
    status = "scheduled"
    airline_code = flight_number[:2]

    if telemetry and hasattr(telemetry, 'details') and telemetry.details:
        # We got deep enrichment!
        from services.commercial_api import _extract_schedule
        sch = _extract_schedule(telemetry.details)
        if sch:
            dep = sch.get('departure_airport', "Unknown")
            arr = sch.get('arrival_airport', "Unknown")
            dep_terminal = sch.get('departure_terminal', "N/A")
            arr_terminal = sch.get('arrival_terminal', "N/A")
            sched_dep = sch.get('scheduled_departure')
            sched_arr = sch.get('scheduled_arrival')
            aircraft = sch.get('aircraft_type', "Unknown")
            status = _safe_status(sch.get('status', 'in_progress'))
        else:
            status = "in_progress"
            
    elif cached_data:
        # Use recorded data from cache
        dep = cached_data['departure']
        arr = cached_data['arrival']
        sched_dep = cached_data['scheduled_departure']
        aircraft = cached_data['aircraft_type']
        status = "in_progress" if telemetry else _safe_status(cached_data['status'])
        delay = cached_data['estimated_delay_minutes'] or 0
        airline_code = cached_data['airline_code']
    else:
        # Fetch from real commercial API (FR24)
        schedule = await get_flight_schedule(flight_number)
        if schedule:
            dep          = schedule['departure_airport']
            dep_terminal = schedule.get('departure_terminal', 'N/A') or 'N/A'
            arr          = schedule['arrival_airport']
            arr_terminal = schedule.get('arrival_terminal', 'N/A') or 'N/A'
            sched_dep    = schedule.get('scheduled_departure')  # may be None
            sched_arr    = schedule.get('scheduled_arrival')
            aircraft     = schedule.get('aircraft_type', 'Unknown')
            status       = _safe_status(schedule.get('status', 'scheduled'))
            airline_code = flight_number[:2]
        else:
            # Complete fallback — never hang the frontend
            dep = arr = "Unknown"
            sched_dep    = None
            aircraft     = "Unknown"
            status       = "scheduled"
            airline_code = flight_number[:2]

    # Compute delay only when we have a factual scheduled time
    now = datetime.now(timezone.utc)
    delay = 0
    if sched_dep:
        # Guard against malformed timestamps (e.g., unix ms vs seconds) and ensure plausible dates
        try:
            # If the scheduled departure is a numeric timestamp, ensure it's > 1_000_000_000 (approx year 2001)
            if isinstance(sched_dep, (int, float)):
                if sched_dep < 1_000_000_000:
                    raise ValueError("Timestamp too small")
                # Assume UNIX seconds
                sched_dt = datetime.fromtimestamp(sched_dep, tz=timezone.utc)
            else:
                sched_dt = datetime.fromisoformat(str(sched_dep))
                if sched_dt.tzinfo is None:
                    sched_dt = sched_dt.replace(tzinfo=timezone.utc)
            # Compute raw delay in minutes
            raw_delay = int((now - sched_dt).total_seconds() / 60)
            # Clamp delay to realistic bounds (0‑1440 minutes)
            delay = max(0, min(raw_delay, 1440))
        except Exception:
            delay = 0
    elif cached_data:
        delay = cached_data.get('estimated_delay_minutes') or 0

    data = {
        "flight_number":            flight_number,
        "airline_code":             airline_code,
        "departure":                dep,
        "origin_iata":              dep,
        "departure_terminal":       dep_terminal,
        "arrival":                  arr,
        "destination_iata":         arr,
        "arrival_terminal":         arr_terminal,
        "route":                    f"{dep} → {arr}",
        "scheduled_departure":      sched_dep,
        "scheduled_arrival":        sched_arr,
        "aircraft_type":            aircraft,
        "aircraft_model":           aircraft,
        "latitude":                 lat,
        "longitude":                lon,
        "altitude":                 alt,
        "velocity":                 vel,
        "ground_speed":             vel,
        "track":                    track,
        "status":                   status,
        "estimated_delay_minutes":  delay,
        "fidelity":                 fidelity,
        "updated_at":               now.isoformat(),
    }

    return {
        "source": "dual_fetch",
        "cache_age_seconds": 0,
        "data": data,
        "telemetry": None
    }


# ── History & Summary endpoints ───────────────────────────

@app.get("/flight/{flight_number}/history")
def get_flight_history(flight_number: str):
    """
    Return the full telemetry history for a flight from Bronze.

    Each record's raw JSONB payload is parsed into a flat object with:
    timestamp, status, delay, and cancelled.
    """
    target_callsigns = get_icao_callsigns(flight_number)
    callsign_list = target_callsigns + [flight_number]

    with engine.connect() as conn:
        result = conn.execute(HISTORY_SQL, {"callsigns": callsign_list})
        rows = result.fetchall()

    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"No telemetry found for flight {flight_number}",
        )

    history = []
    for row in rows:
        payload = row.raw_payload if isinstance(row.raw_payload, dict) else json.loads(row.raw_payload)
        status = payload.get("status", "unknown")
        delay = 0
        if "estimated_delay_minutes" in payload:
            delay = payload["estimated_delay_minutes"]
        elif "delay" in payload and isinstance(payload["delay"], dict):
            delay = payload["delay"].get("estimated_delay_minutes", 0)
        history.append({
            "timestamp": row.fetched_at.isoformat(),
            "status": status,
            "delay": delay,
            "cancelled": status == "cancelled",
        })

    return {
        "flight_number": flight_number,
        "total_records": len(history),
        "history": history,
    }


@app.get("/flight/{flight_number}/summary")
def get_flight_summary(flight_number: str):
    """
    Aggregate telemetry summary for a flight.

    Returns max delay, cancellation flag, and total snapshot count.
    """
    target_callsigns = get_icao_callsigns(flight_number)
    callsign_list = target_callsigns + [flight_number]

    with engine.connect() as conn:
        result = conn.execute(HISTORY_SQL, {"callsigns": callsign_list})
        rows = result.fetchall()

    if not rows:
        raise HTTPException(
            status_code=404,
            detail=f"No telemetry found for flight {flight_number}",
        )

    max_delay = 0
    was_cancelled = False

    for row in rows:
        payload = row.raw_payload if isinstance(row.raw_payload, dict) else json.loads(row.raw_payload)
        status = payload.get("status", "unknown")
        delay = 0
        if "estimated_delay_minutes" in payload:
            delay = payload["estimated_delay_minutes"]
        elif "delay" in payload and isinstance(payload["delay"], dict):
            delay = payload["delay"].get("estimated_delay_minutes", 0)
        if delay > max_delay:
            max_delay = delay
        if status == "cancelled":
            was_cancelled = True

    return {
        "flight_number": flight_number,
        "max_delay_minutes": max_delay,
        "was_cancelled": was_cancelled,
        "total_telemetry_snapshots": len(rows),
    }


# ── Prediction endpoint ───────────────────────────────────

LOOKUP_SILVER_SQL = text("""
    SELECT flight_number, airline_code, scheduled_departure, departure_airport, arrival_airport
    FROM silver.flight_cache
    WHERE flight_number = :flight_number
""")


@app.get("/flight/{flight_number}/predict")
def predict_flight_delay(flight_number: str):
    """
    Predict the delay for a flight using the trained Random Forest model.

    Returns predicted_delay_minutes, status, and contributing_factors.
    """
    flight_number = flight_number.upper().strip()

    # ── 1. Fetch flight data from Silver ─────────────────
    with engine.connect() as conn:
        result = conn.execute(LOOKUP_SILVER_SQL, {"flight_number": flight_number})
        row = result.fetchone()

    if not row:
        raise HTTPException(
            status_code=404,
            detail=f"Flight {flight_number} not found in cache. Search for it first.",
        )

    airline_code = row.airline_code
    scheduled_departure = row.scheduled_departure
    departure_airport = row.departure_airport
    arrival_airport = row.arrival_airport
    flight_num = row.flight_number or flight_number

    # ── 2. Feature engineering ───────────────────────────
    if scheduled_departure:
        dep_dt = pd.Timestamp(scheduled_departure)
        hour = dep_dt.hour
        day_of_week = dep_dt.dayofweek
    else:
        hour = 12
        day_of_week = 2

    match = re.match(r'^([A-Za-z]+)', flight_num)
    airline = match.group(1) if match else "UNKNOWN"

    # Build single-row DataFrame
    row_data = {"hour": hour, "day_of_week": day_of_week}
    
    if departure_airport:
        row_data[f"departure_airport_{departure_airport}"] = 1
    if arrival_airport:
        row_data[f"arrival_airport_{arrival_airport}"] = 1
    if airline:
        row_data[f"airline_{airline}"] = 1

    input_df = pd.DataFrame([row_data])

    # ── 3. Align columns to match training features ──────
    input_df = input_df.reindex(columns=_model_features, fill_value=0)

    # ── 4. Predict ───────────────────────────────────────
    predicted_delay = float(_model.predict(input_df)[0])
    predicted_delay_rounded = round(predicted_delay)

    # ── 5. Status label ──────────────────────────────────
    if predicted_delay_rounded > 15:
        status_label = "Expected Delayed"
    else:
        status_label = "On Time"

    # ── 6. Contributing factors ──────────────────────────
    contributing_factors = []

    if hour >= 18:
        contributing_factors.append(
            f"Late departure ({hour}:00) — evening airport congestion increases delays."
        )
    elif hour >= 14:
        contributing_factors.append(
            f"Afternoon departure ({hour}:00) — cascading delays from earlier flights."
        )
    elif hour < 7:
        contributing_factors.append(
            f"Early morning departure ({hour}:00) — typically lower delay risk."
        )

    if day_of_week == 4:
        contributing_factors.append(
            "Friday departure — weekend rush increases congestion."
        )
    elif day_of_week >= 5:
        day_name = "Saturday" if day_of_week == 5 else "Sunday"
        contributing_factors.append(
            f"{day_name} departure — weekend traffic patterns affect delays."
        )

    contributing_factors.append(
        f"Airline: {airline_code} — historical performance factored into prediction."
    )

    return {
        "flight_number": flight_number,
        "predicted_delay_minutes": predicted_delay_rounded,
        "status": status_label,
        "contributing_factors": contributing_factors,
        "model_info": {
            "type": "RandomForestRegressor",
            "features_used": len(_model_features),
        },
    }

# ── Telemetry Endpoints ───────────────────────────────────


# ── Telemetry live-endpoint cache ─────────────────────────────────────────────
# Key: tuple of rounded bounds; Value: (timestamp, payload_dict)
# All frontend tabs share one upstream fetch per region per TTL window.
_telemetry_cache: dict = {}
_TELEMETRY_CACHE_TTL = 20  # seconds — frontend polls every 10s, so at most 2× upstream calls/min


@app.get("/telemetry/live")
async def get_live_telemetry(
    lat_min: float = 8.0,
    lat_max: float = 35.0,
    lon_min: float = 68.0,
    lon_max: float = 97.0,
    country: str | None = None
):
    """
    Fetch live aircraft positions within a bounding box.
    Default bounds cover India.

    Results are cached for 20 s — all concurrent frontend tabs share one
    upstream API call, preventing OpenSky 429 storms.
    """
    from telemetry.base import BoundingBox

    # Round to 1 decimal place so minor float jitter doesn't bust the cache
    cache_key = (round(lat_min, 1), round(lat_max, 1), round(lon_min, 1), round(lon_max, 1), country)
    now = asyncio.get_event_loop().time()

    cached = _telemetry_cache.get(cache_key)
    if cached and (now - cached[0]) < _TELEMETRY_CACHE_TTL:
        return cached[1]

    bounds = BoundingBox(lat_min=lat_min, lat_max=lat_max, lon_min=lon_min, lon_max=lon_max)
    try:
        states = await manager.get_live(bounds, target_country=country)
        payload = {
            "count": len(states),
            "aircraft": [s.to_dict() for s in states],
            "cached": False,
        }
        _telemetry_cache[cache_key] = (now, payload)
        return payload
    except Exception as exc:
        # On error return stale cache if available, else 500
        if cached:
            stale = dict(cached[1])
            stale["cached"] = True
            return stale
        raise HTTPException(status_code=500, detail=f"Error fetching live telemetry: {exc}")


@app.get("/telemetry/aircraft/{icao24}")
async def get_aircraft_telemetry(icao24: str):
    """
    Fetch the latest live position for a specific aircraft by its ICAO24 hex code.
    """
    icao24 = icao24.lower().strip()
    try:
        state = await manager.get_aircraft(icao24)
        if not state:
            raise HTTPException(status_code=404, detail=f"Aircraft {icao24} not found via current telemetry sources.")
        return state.to_dict()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error fetching aircraft {icao24}: {exc}")


RECENT_POSITIONS_SQL = text("""
    SELECT
        position_id,
        icao24,
        callsign,
        latitude,
        longitude,
        baro_altitude,
        velocity,
        track,
        on_ground,
        source,
        observed_at,
        ingested_at
    FROM telemetry.live_positions
    ORDER BY ingested_at DESC
    LIMIT :limit
""")

TELEMETRY_STATS_SQL = text("""
    SELECT
        COUNT(*)                                                        AS total_rows,
        COUNT(DISTINCT icao24)                                          AS unique_aircraft,
        COUNT(*) FILTER (WHERE ingested_at > NOW() - INTERVAL '30 minutes') AS last_30min,
        COUNT(*) FILTER (WHERE ingested_at > NOW() - INTERVAL '1 hour')     AS last_1hr,
        MIN(ingested_at)                                                AS oldest_record,
        MAX(ingested_at)                                                AS newest_record
    FROM telemetry.live_positions
""")


@app.get("/telemetry/recent")
def get_recent_telemetry(limit: int = 50):
    """
    Return the most recently stored positions from telemetry.live_positions DB table.
    This proves data is being captured and persisted from OpenSky / ADSB.lol.
    """
    limit = min(limit, 200)  # cap at 200
    with engine.connect() as conn:
        result = conn.execute(RECENT_POSITIONS_SQL, {"limit": limit})
        rows = result.fetchall()

    positions = []
    for row in rows:
        positions.append({
            "position_id": row.position_id,
            "icao24": row.icao24,
            "callsign": row.callsign or "",
            "latitude": row.latitude,
            "longitude": row.longitude,
            "baro_altitude": row.baro_altitude,
            "velocity": row.velocity,
            "track": row.track,
            "on_ground": row.on_ground,
            "source": row.source,
            "observed_at": row.observed_at.isoformat() if row.observed_at else None,
            "ingested_at": row.ingested_at.isoformat() if row.ingested_at else None,
        })

    return {
        "count": len(positions),
        "positions": positions,
    }


@app.get("/telemetry/stats")
def get_telemetry_stats():
    """
    Return aggregate statistics about data stored in telemetry.live_positions.
    """
    with engine.connect() as conn:
        row = conn.execute(TELEMETRY_STATS_SQL).fetchone()

    return {
        "total_rows": row.total_rows or 0,
        "unique_aircraft": row.unique_aircraft or 0,
        "last_30min": row.last_30min or 0,
        "last_1hr": row.last_1hr or 0,
        "oldest_record": row.oldest_record.isoformat() if row.oldest_record else None,
        "newest_record": row.newest_record.isoformat() if row.newest_record else None,
        "sources_active": manager.source_names,
    }


# ── Analytics / Gold Tier Endpoints ───────────────────────

@app.get("/analytics/airline/{airline_code}")
def get_airline_analytics(airline_code: str):
    """Return historical daily metrics for an airline from the Gold layer."""
    airline_code = airline_code.upper().strip()
    with engine.connect() as conn:
        result = conn.execute(AIRLINE_ANALYTICS_SQL, {"airline_code": airline_code})
        rows = result.fetchall()

    if not rows:
        raise HTTPException(
            status_code=404, detail=f"No analytics available for airline {airline_code}"
        )

    metrics = []
    for row in rows:
        metrics.append({
            "date": row.metric_date.isoformat(),
            "total_flights": row.total_flights,
            "avg_delay_min": row.avg_delay_min,
            "max_delay_min": row.max_delay_min,
            "cancellation_count": row.cancellation_count,
            "on_time_pct": row.on_time_pct
        })

    return {
        "airline_code": airline_code,
        "metrics": metrics
    }


@app.get("/analytics/airport/{airport_iata}")
def get_airport_analytics(airport_iata: str):
    """Return historical daily metrics for an airport from the Gold layer."""
    airport_iata = airport_iata.upper().strip()
    with engine.connect() as conn:
        result = conn.execute(AIRPORT_ANALYTICS_SQL, {"airport_iata": airport_iata})
        rows = result.fetchall()

    if not rows:
        raise HTTPException(
            status_code=404, detail=f"No analytics available for airport {airport_iata}"
        )

    metrics = []
    for row in rows:
        metrics.append({
            "date": row.metric_date.isoformat(),
            "departures": row.departures,
            "arrivals": row.arrivals,
            "avg_delay_min": row.avg_delay_min
        })

    return {
        "airport_iata": airport_iata,
        "metrics": metrics
    }


@app.get("/analytics/overview")
def get_analytics_overview():
    """Returns high-level system analytics."""
    with engine.connect() as conn:
        result = conn.execute(OVERVIEW_ANALYTICS_SQL)
        row = result.fetchone()
        
    return {
        "total_flights_tracked": row.total_flights_tracked or 0,
        "active_aircraft": row.active_aircraft or 0,
        "sources_active": manager.source_names
    }


@app.get("/telemetry/find/{callsign}")
async def find_telemetry(callsign: str):
    """
    Direct 'Basic Fetch' – Returns live telemetry ONLY. 
    No simulation fallback. No database cache check.
    """
    target_callsigns = get_icao_callsigns(callsign)
    active_flights = await manager.get_live(INDIA_BOUNDS)
    
    for ac in active_flights:
        ac_call = ac.callsign.upper().replace(" ", "") if ac.callsign else ""
        if ac_call in target_callsigns:
            return ac.to_dict()
            
    raise HTTPException(status_code=404, detail=f"No live telemetry found for {callsign}")






# ── Entry point ───────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)

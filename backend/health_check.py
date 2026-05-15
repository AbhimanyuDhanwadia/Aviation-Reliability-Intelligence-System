"""
health_check.py — ARIP System Diagnostic
=========================================
Run from inside the backend/ directory:
    python health_check.py

Checks:
  1. Database  — Bronze & Silver row counts, latest harvester sync time
  2. ML Model  — Load .pkl files, verify features, print last-modified date
  3. Analytics — Avg delay by airline from silver.flight_cache
  4. FR24 API  — Async call to get_flight_schedule() for a known callsign
"""

import asyncio
import datetime
import os
import sys
from pathlib import Path

# ── Path setup (run from backend/ so imports resolve) ──────────────────────
ROOT    = Path(__file__).resolve().parent.parent   # project root
BACKEND = Path(__file__).resolve().parent          # backend/

# Allow `from core.xxx import` and `from services.xxx import`
sys.path.insert(0, str(BACKEND))

# ── Terminal colours ────────────────────────────────────────────────────────
GRN  = "\033[92m"
RED  = "\033[91m"
YLW  = "\033[93m"
BLU  = "\033[94m"
DIM  = "\033[2m"
BOLD = "\033[1m"
RST  = "\033[0m"

SEP  = f"{DIM}{'─' * 62}{RST}"

def ok(msg):   print(f"  {GRN}✔{RST}  {msg}")
def fail(msg): print(f"  {RED}✘{RST}  {msg}")
def warn(msg): print(f"  {YLW}⚠{RST}  {msg}")
def info(msg): print(f"  {BLU}ℹ{RST}  {msg}")

def header(title):
    print(f"\n{BOLD}{BLU}▶  {title}{RST}")
    print(SEP)


# ═══════════════════════════════════════════════════════════════════════════
# 1. DATABASE CHECK
# ═══════════════════════════════════════════════════════════════════════════
def check_database():
    header("DATABASE INTEGRITY")
    results = {}

    try:
        from core.database import get_engine
        from sqlalchemy import text

        with get_engine().connect() as conn:
            # Bronze row count
            bronze_count = conn.execute(
                text("SELECT COUNT(*) FROM bronze.api_responses")
            ).scalar() or 0
            results["bronze_rows"] = bronze_count
            ok(f"Bronze layer  → {bronze_count:,} rows")

            # Silver row count
            silver_count = conn.execute(
                text("SELECT COUNT(*) FROM silver.flight_cache")
            ).scalar() or 0
            results["silver_rows"] = silver_count
            ok(f"Silver layer  → {silver_count:,} rows")

            # Latest harvester sync
            latest_ts = conn.execute(
                text("SELECT MAX(fetched_at) FROM bronze.api_responses")
            ).scalar()

            if latest_ts:
                results["last_sync"] = latest_ts
                age = datetime.datetime.now(datetime.timezone.utc) - latest_ts.replace(tzinfo=datetime.timezone.utc)
                age_min = age.total_seconds() / 60
                ts_str = latest_ts.strftime("%Y-%m-%d %H:%M:%S UTC")
                if age_min <= 5:
                    ok(f"Last harvest  → {ts_str}  {GRN}({age_min:.1f} min ago — FRESH){RST}")
                elif age_min <= 30:
                    warn(f"Last harvest  → {ts_str}  ({age_min:.1f} min ago — STALE)")
                else:
                    fail(f"Last harvest  → {ts_str}  ({age_min:.1f} min ago — VERY STALE)")
            else:
                warn("No harvest timestamp found — Bronze table may be empty.")
                results["last_sync"] = None

            # Recent ingestion rate (last 5 min)
            recent_5m = conn.execute(
                text("""
                    SELECT COUNT(*) FROM bronze.api_responses
                    WHERE fetched_at >= NOW() - INTERVAL '5 minutes'
                """)
            ).scalar() or 0
            info(f"Rows in last 5 min → {recent_5m}")

            # Silver analytics sanity
            silver_recent = conn.execute(
                text("""
                    SELECT COUNT(*) FROM silver.flight_cache
                    WHERE updated_at >= NOW() - INTERVAL '30 minutes'
                """)
            ).scalar() or 0
            info(f"Silver rows updated in last 30 min → {silver_recent}")

    except Exception as e:
        fail(f"Database connection failed: {e}")
        results["error"] = str(e)

    return results


# ═══════════════════════════════════════════════════════════════════════════
# 2. ML MODEL CHECK
# ═══════════════════════════════════════════════════════════════════════════
def check_model():
    header("ML MODEL STATUS")
    results = {}

    model_path    = ROOT / "flight_delay_model.pkl"
    features_path = ROOT / "model_features.pkl"

    # Model file
    if not model_path.exists():
        fail(f"flight_delay_model.pkl not found at {model_path}")
        results["model_ok"] = False
        return results

    mtime = datetime.datetime.fromtimestamp(model_path.stat().st_mtime)
    results["model_mtime"] = mtime
    ok(f"Model file      → found  ({model_path.stat().st_size / 1024:.1f} KB)")
    info(f"Last modified   → {mtime.strftime('%Y-%m-%d %H:%M:%S')}")

    # Load model
    try:
        import joblib
        model = joblib.load(str(model_path))
        results["model_ok"] = True
        ok(f"Model loaded    → {type(model).__name__}")

        if hasattr(model, "n_features_in_"):
            info(f"n_features_in_  → {model.n_features_in_}")
            results["n_features"] = model.n_features_in_

        if hasattr(model, "n_estimators"):
            info(f"n_estimators    → {model.n_estimators}")

        if hasattr(model, "feature_importances_"):
            import numpy as np
            fi = model.feature_importances_
            info(f"Feature importances (raw) → {np.round(fi, 4).tolist()}")

    except Exception as e:
        fail(f"Failed to load model: {e}")
        results["model_ok"] = False

    # Features file
    if features_path.exists():
        try:
            import joblib
            features = joblib.load(str(features_path))
            results["features"] = features
            ok(f"model_features.pkl → {features}")
        except Exception as e:
            warn(f"Could not load model_features.pkl: {e}")
    else:
        warn("model_features.pkl not found — feature names unknown")

    return results


# ═══════════════════════════════════════════════════════════════════════════
# 3. ANALYTICS CHECK
# ═══════════════════════════════════════════════════════════════════════════
def check_analytics():
    header("ANALYTICS LAYER (Silver Aggregation)")
    results = {}

    try:
        from core.database import get_engine
        from sqlalchemy import text

        with get_engine().connect() as conn:
            rows = conn.execute(text("""
                SELECT
                    airline_code,
                    COUNT(*)                              AS flights,
                    ROUND(AVG(estimated_delay_minutes)::numeric, 1) AS avg_delay_min,
                    SUM(CASE WHEN status = 'on_time' THEN 1 ELSE 0 END) AS on_time_count
                FROM silver.flight_cache
                WHERE airline_code IS NOT NULL
                GROUP BY airline_code
                ORDER BY flights DESC
                LIMIT 10
            """)).fetchall()

            if rows:
                ok("Aggregation query succeeded:")
                print(f"\n  {'Airline':<10} {'Flights':>8} {'Avg Delay':>10} {'On-Time':>8}")
                print(f"  {'-'*10:<10} {'-'*8:>8} {'-'*10:>10} {'-'*8:>8}")
                for r in rows:
                    delay_str = f"{r.avg_delay_min} min" if r.avg_delay_min is not None else "  N/A"
                    print(f"  {(r.airline_code or '?'):<10} {r.flights:>8} {delay_str:>10} {r.on_time_count:>8}")
                print()
                results["analytics_ok"] = True
            else:
                warn("Silver table is empty — no aggregation data available.")
                results["analytics_ok"] = False

    except Exception as e:
        fail(f"Analytics query failed: {e}")
        results["analytics_ok"] = False

    return results


# ═══════════════════════════════════════════════════════════════════════════
# 4. FR24 API CHECK (async)
# ═══════════════════════════════════════════════════════════════════════════
async def _test_fr24():
    from services.commercial_api import get_flight_schedule, _FR24_AVAILABLE
    if not _FR24_AVAILABLE:
        return None, "FlightRadar24 library not installed or failed to load"

    # Try a known active Indian callsign
    for callsign in ["AIC101", "IGO2187", "SEJ151"]:
        try:
            result = await asyncio.wait_for(get_flight_schedule(callsign), timeout=20)
            if result:
                return result, callsign
        except asyncio.TimeoutError:
            continue
        except Exception as e:
            return None, str(e)

    return None, "No result for any test callsign (FR24 may be rate-limiting)"


def check_api():
    header("FR24 COMMERCIAL API")
    results = {}

    try:
        result, meta = asyncio.run(_test_fr24())
        if result:
            ok(f"API call succeeded for callsign: {meta}")
            info(f"  {result.get('departure_airport','?')} → {result.get('arrival_airport','?')}")
            info(f"  Sched departure : {result.get('scheduled_departure','N/A')}")
            info(f"  Sched arrival   : {result.get('scheduled_arrival','N/A')}")
            info(f"  Aircraft type   : {result.get('aircraft_type','N/A')}")
            info(f"  Status          : {result.get('status','N/A')}")
            results["api_ok"] = True
        else:
            warn(f"API returned no data — {meta}")
            info("This is normal if FR24 is rate-limiting; the circuit breaker will retry.")
            results["api_ok"] = False
    except Exception as e:
        fail(f"FR24 API check threw an exception: {e}")
        results["api_ok"] = False

    return results


# ═══════════════════════════════════════════════════════════════════════════
# SUMMARY REPORT
# ═══════════════════════════════════════════════════════════════════════════
def print_summary(db, model, analytics, api):
    width = 62
    print(f"\n{BOLD}{'═' * width}{RST}")
    print(f"{BOLD}{'  ARIP SYSTEM HEALTH REPORT':^{width}}{RST}")
    print(f"{BOLD}{'═' * width}{RST}")

    def row(label, value, ok_flag=None):
        if ok_flag is True:
            flag = f"{GRN}PASS{RST}"
        elif ok_flag is False:
            flag = f"{RED}FAIL{RST}"
        else:
            flag = f"{YLW}INFO{RST}"
        print(f"  {label:<30} {str(value):<20} [{flag}]")

    last_sync = db.get("last_sync")
    sync_str  = last_sync.strftime("%Y-%m-%d %H:%M UTC") if last_sync else "UNKNOWN"

    br = db.get('bronze_rows'); row("Total Bronze Rows",    f"{br:,}" if isinstance(br, int) else "?", bool(br))
    sr = db.get('silver_rows'); row("Total Silver Records", f"{sr:,}" if isinstance(sr, int) else "?", bool(sr))
    row("Latest Harvester Sync",  sync_str,                           last_sync is not None)
    row("FR24 API Test",          "SUCCESS" if api.get("api_ok") else "DEGRADED (CB)", api.get("api_ok"))
    row("ML Model Loaded",        "YES" if model.get("model_ok") else "NO",            model.get("model_ok"))
    row("Model n_features_in_",   model.get("n_features", "?"),       model.get("n_features") is not None)
    mtime = model.get("model_mtime")
    row("Model Last Modified",    mtime.strftime("%Y-%m-%d") if mtime else "?",       mtime is not None)
    row("Analytics Query",        "PASS" if analytics.get("analytics_ok") else "EMPTY", analytics.get("analytics_ok"))

    print(f"{BOLD}{'═' * width}{RST}")
    print(f"  Diagnostic run at: {datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S local')}")
    print(f"{BOLD}{'═' * width}{RST}\n")


# ═══════════════════════════════════════════════════════════════════════════
# ENTRY POINT
# ═══════════════════════════════════════════════════════════════════════════
if __name__ == "__main__":
    print(f"\n{BOLD}{BLU}ARIP — System Diagnostic  {DIM}(health_check.py){RST}")
    print(f"{DIM}Running from: {BACKEND}{RST}")

    db        = check_database()
    model     = check_model()
    analytics = check_analytics()
    api       = check_api()

    print_summary(db, model, analytics, api)

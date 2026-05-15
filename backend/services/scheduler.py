"""
scheduler.py  —  APScheduler background jobs for telemetry ingestion
                 and Gold layer aggregation.
"""

import logging
import re
from datetime import datetime, timezone

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from sqlalchemy import text

from core.database import get_engine, save_enriched_telemetry
from telemetry import TelemetryManager, BoundingBox
# commercial_api (FR24) is intentionally NOT imported here.
# FR24 enrichment is on-demand only via the /flight/{callsign} endpoint.

logger = logging.getLogger(__name__)

# ── Global state ─────────────────────────────────────────────
scheduler = AsyncIOScheduler()
manager = TelemetryManager(use_live=True)

# ── Bounding box for India (approximate) ─────────────────────
INDIA_BOUNDS = BoundingBox(lat_min=6.0, lat_max=36.0, lon_min=68.0, lon_max=98.0)


# ── SQL Queries ──────────────────────────────────────────────

INSERT_TELEMETRY_SQL = text("""
    INSERT INTO telemetry.live_positions (
        icao24, callsign, latitude, longitude, baro_altitude,
        velocity, track, on_ground, source, observed_at
    ) VALUES (
        :icao24, :callsign, :latitude, :longitude, :baro_altitude,
        :velocity, :track, :on_ground, :source, :observed_at
    )
""")

PRUNE_TELEMETRY_SQL = text("""
    DELETE FROM telemetry.live_positions
    WHERE observed_at < NOW() - INTERVAL '24 hours'
""")

# Gold re-aggregation runs the same UPSERT logic as the migration script
AGGREGATE_AIRLINES_SQL = text("""
    INSERT INTO gold.airline_daily_metrics
        (metric_date, airline_code, total_flights, avg_delay_min,
         max_delay_min, cancellation_count, on_time_pct)
    SELECT
        DATE(s.updated_at)                          AS metric_date,
        s.airline_code,
        COUNT(*)                                    AS total_flights,
        ROUND(AVG(s.estimated_delay_minutes)::numeric, 1)  AS avg_delay_min,
        MAX(s.estimated_delay_minutes)              AS max_delay_min,
        COUNT(*) FILTER (WHERE s.status = 'cancelled')     AS cancellation_count,
        ROUND(
            100.0 * COUNT(*) FILTER (WHERE s.estimated_delay_minutes <= 15)
            / NULLIF(COUNT(*), 0), 1
        )                                           AS on_time_pct
    FROM silver.flight_cache s
    WHERE s.updated_at >= CURRENT_DATE - INTERVAL '2 days'
      AND s.updated_at IS NOT NULL
    GROUP BY DATE(s.updated_at), s.airline_code
    ON CONFLICT (metric_date, airline_code) DO UPDATE SET
        total_flights       = EXCLUDED.total_flights,
        avg_delay_min       = EXCLUDED.avg_delay_min,
        max_delay_min       = EXCLUDED.max_delay_min,
        cancellation_count  = EXCLUDED.cancellation_count,
        on_time_pct         = EXCLUDED.on_time_pct
""")

AGGREGATE_AIRPORTS_SQL = text("""
    INSERT INTO gold.airport_daily_metrics
        (metric_date, airport_iata, departures, arrivals, avg_delay_min)
    SELECT
        metric_date,
        airport_iata,
        SUM(dep_count)  AS departures,
        SUM(arr_count)  AS arrivals,
        ROUND(AVG(avg_delay)::numeric, 1) AS avg_delay_min
    FROM (
        SELECT
            DATE(updated_at)           AS metric_date,
            departure_airport          AS airport_iata,
            COUNT(*)                   AS dep_count,
            0                          AS arr_count,
            AVG(estimated_delay_minutes) AS avg_delay
        FROM silver.flight_cache
        WHERE updated_at >= CURRENT_DATE - INTERVAL '2 days'
          AND updated_at IS NOT NULL
        GROUP BY DATE(updated_at), departure_airport

        UNION ALL

        SELECT
            DATE(updated_at)           AS metric_date,
            arrival_airport            AS airport_iata,
            0                          AS dep_count,
            COUNT(*)                   AS arr_count,
            AVG(estimated_delay_minutes) AS avg_delay
        FROM silver.flight_cache
        WHERE updated_at >= CURRENT_DATE - INTERVAL '2 days'
          AND updated_at IS NOT NULL
        GROUP BY DATE(updated_at), arrival_airport
    ) sub
    GROUP BY metric_date, airport_iata
    ON CONFLICT (metric_date, airport_iata) DO UPDATE SET
        departures    = EXCLUDED.departures,
        arrivals      = EXCLUDED.arrivals,
        avg_delay_min = EXCLUDED.avg_delay_min
""")


# ── Jobs ─────────────────────────────────────────────────────

async def job_poll_telemetry() -> None:
    """Fetch live positions and insert into telemetry.live_positions."""
    logger.info("Polling live telemetry...")
    try:
        states = await manager.get_live(INDIA_BOUNDS)
        if not states:
            logger.warning("No telemetry data received.")
            return

        engine = get_engine()
        inserted = 0
        skipped_invalid_icao = 0
        with engine.begin() as conn:
            # Batch insert
            for state in states:
                # Keep DB writes resilient: telemetry.icao24 expects exactly 6 hex chars.
                icao24 = (state.icao24 or "").strip().lower()
                if not re.fullmatch(r"[0-9a-f]{6}", icao24):
                    skipped_invalid_icao += 1
                    continue

                conn.execute(INSERT_TELEMETRY_SQL, {
                    "icao24": icao24,
                    "callsign": state.callsign,
                    "latitude": state.latitude,
                    "longitude": state.longitude,
                    "baro_altitude": state.baro_altitude,
                    "velocity": state.velocity,
                    "track": state.track,
                    "on_ground": state.on_ground,
                    "source": state.source,
                    "observed_at": state.timestamp,
                })
                inserted += 1
        logger.info(
            "Ingested %d live positions (skipped %d invalid ICAO24).",
            inserted,
            skipped_invalid_icao,
        )
    except Exception as exc:
        logger.error("Telemetry polling failed: %s", exc, exc_info=True)


def job_aggregate_gold() -> None:
    """Re-compute Gold tier tables for the last 2 days."""
    logger.info("Running Gold layer aggregation...")
    try:
        engine = get_engine()
        with engine.begin() as conn:
            conn.execute(AGGREGATE_AIRLINES_SQL)
            conn.execute(AGGREGATE_AIRPORTS_SQL)
        logger.info("Gold layer aggregation complete.")
    except Exception as exc:
        logger.error("Gold aggregation failed: %s", exc, exc_info=True)


def job_prune_telemetry() -> None:
    """Delete telemetry snapshots older than 24 hours."""
    logger.info("Pruning old telemetry data...")
    try:
        engine = get_engine()
        with engine.begin() as conn:
            result = conn.execute(PRUNE_TELEMETRY_SQL)
            logger.info("Pruned %d old live position rows.", result.rowcount)
    except Exception as exc:
        logger.error("Telemetry pruning failed: %s", exc, exc_info=True)




async def job_ml_harvester() -> None:
    """
    Continuous physics-only harvester for the ML dataset.

    Fetches live ADS-B/OpenSky positions and upserts them into
    Bronze + Silver WITHOUT calling FlightRadar24.

    Schedule enrichment (departure/arrival/aircraft) is deliberately
    omitted here — it is fetched on-demand via the /flight/{callsign}
    endpoint so that FR24 is never called in a tight automated loop.
    """
    logger.info("ML Harvester cycle starting (physics-only)...")
    try:
        states = await manager.get_live(INDIA_BOUNDS)
        if not states:
            logger.warning("Harvester: No live telemetry received.")
            return

        enriched_flights = []

        for state in states:
            callsign = (state.callsign or "").strip().upper()
            if not callsign:
                continue

            # Only track known domestic Indian airlines
            # Check 3-char first, then 2-char to avoid "UK9" style mismatches
            prefix3 = callsign[:3]
            prefix2 = callsign[:2]
            
            prefix = None
            if prefix3 in ["AIC", "IGO", "SEJ", "VTI", "GOW", "AXB", "AKJ", "IAD"]:
                prefix = prefix3
            elif prefix2 in ["AI", "6E", "SG", "UK", "G8", "IX", "QP", "I5"]:
                prefix = prefix2
            
            if not prefix:
                continue

            # Physics-only record — no FR24 call.
            # departure/arrival will be filled when the user looks up the flight
            # (or when an existing Silver row already has schedule data).
            raw_status = "in_progress" if not state.on_ground else "completed"

            flight_obj = {
                "flight_number":           callsign,
                "airline_code":            prefix,
                "departure_airport":       "N/A",
                "arrival_airport":         "N/A",
                "scheduled_departure":     None,
                "aircraft_type":           "Unknown",
                "latitude":                state.latitude,
                "longitude":               state.longitude,
                "altitude":                int(state.baro_altitude) if state.baro_altitude else None,
                "velocity":                int(state.velocity)      if state.velocity      else None,
                "track":                   int(state.track)         if state.track         else None,
                "status":                  raw_status,
                "estimated_delay_minutes": 0,
            }
            enriched_flights.append(flight_obj)

        if enriched_flights:
            save_enriched_telemetry(enriched_flights)
            logger.info("Harvester: Saved %d physics records.", len(enriched_flights))

    except Exception as exc:
        logger.error("ML Harvester fatal error: %s", exc, exc_info=True)


# ── Lifecycle ────────────────────────────────────────────────

def start_scheduler() -> None:
    """Register jobs and start the scheduler."""
    scheduler.add_job(job_poll_telemetry, "interval", minutes=5, id="poll_telemetry")
    scheduler.add_job(job_aggregate_gold, "interval", minutes=60, id="agg_gold")
    scheduler.add_job(job_prune_telemetry, "interval", hours=24, id="prune_telemetry")
    scheduler.add_job(job_ml_harvester, "interval", minutes=1, id="ml_harvester")
    
    # Run Gold aggregation once on startup
    scheduler.add_job(job_aggregate_gold, "date", run_date=datetime.now(timezone.utc), id="init_agg_gold")

    scheduler.start()
    logger.info("APScheduler started with ML Harvester loop.")


async def shutdown_scheduler() -> None:
    """Shutdown the scheduler and close the telemetry manager."""
    scheduler.shutdown(wait=False)
    await manager.close()
    logger.info("APScheduler shut down.")

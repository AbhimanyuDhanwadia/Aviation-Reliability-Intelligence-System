"""
migrate_v2.py  —  Idempotent migration script for v2.0 schema changes.

Creates the telemetry and gold schemas/tables, then populates
gold.airline_daily_metrics and gold.airport_daily_metrics from
existing Bronze data.

Usage:
    python migrate_v2.py
"""

from datetime import datetime, timezone

from sqlalchemy import text
from database import get_engine


# ── DDL statements ──────────────────────────────────────────

TELEMETRY_DDL = """
CREATE SCHEMA IF NOT EXISTS telemetry;

CREATE TABLE IF NOT EXISTS telemetry.live_positions (
    position_id     BIGSERIAL           PRIMARY KEY,
    icao24          VARCHAR(6)          NOT NULL,
    callsign        VARCHAR(10),
    latitude        DOUBLE PRECISION    NOT NULL,
    longitude       DOUBLE PRECISION    NOT NULL,
    baro_altitude   DOUBLE PRECISION,
    velocity        DOUBLE PRECISION,
    track           DOUBLE PRECISION,
    on_ground       BOOLEAN             DEFAULT FALSE,
    source          VARCHAR(20)         NOT NULL,
    observed_at     TIMESTAMPTZ         NOT NULL,
    ingested_at     TIMESTAMPTZ         NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_icao24
    ON telemetry.live_positions (icao24);
CREATE INDEX IF NOT EXISTS idx_telemetry_observed
    ON telemetry.live_positions (observed_at);
"""

GOLD_DDL = """
CREATE SCHEMA IF NOT EXISTS gold;

CREATE TABLE IF NOT EXISTS gold.airline_daily_metrics (
    metric_date         DATE                NOT NULL,
    airline_code        VARCHAR(4)          NOT NULL,
    total_flights       INTEGER             NOT NULL DEFAULT 0,
    avg_delay_min       DOUBLE PRECISION,
    max_delay_min       INTEGER,
    cancellation_count  INTEGER             NOT NULL DEFAULT 0,
    on_time_pct         DOUBLE PRECISION,
    PRIMARY KEY (metric_date, airline_code)
);

CREATE TABLE IF NOT EXISTS gold.airport_daily_metrics (
    metric_date         DATE                NOT NULL,
    airport_iata        CHAR(3)             NOT NULL,
    departures          INTEGER             NOT NULL DEFAULT 0,
    arrivals            INTEGER             NOT NULL DEFAULT 0,
    avg_delay_min       DOUBLE PRECISION,
    PRIMARY KEY (metric_date, airport_iata)
);
"""

# ── Backfill Silver schema (older DB compatibility) ───────────
SILVER_COMPAT_DDL = """
ALTER TABLE IF EXISTS silver.flight_cache
    ADD COLUMN IF NOT EXISTS altitude INTEGER,
    ADD COLUMN IF NOT EXISTS velocity INTEGER,
    ADD COLUMN IF NOT EXISTS track INTEGER;
"""

# ── Seed Gold from Bronze/Silver ─────────────────────────────

SEED_AIRLINE_METRICS = text("""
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
    WHERE s.updated_at IS NOT NULL
    GROUP BY DATE(s.updated_at), s.airline_code
    ON CONFLICT (metric_date, airline_code) DO UPDATE SET
        total_flights       = EXCLUDED.total_flights,
        avg_delay_min       = EXCLUDED.avg_delay_min,
        max_delay_min       = EXCLUDED.max_delay_min,
        cancellation_count  = EXCLUDED.cancellation_count,
        on_time_pct         = EXCLUDED.on_time_pct
""")

SEED_AIRPORT_METRICS = text("""
    INSERT INTO gold.airport_daily_metrics
        (metric_date, airport_iata, departures, arrivals, avg_delay_min)
    SELECT
        metric_date,
        airport_iata,
        SUM(dep_count)  AS departures,
        SUM(arr_count)  AS arrivals,
        ROUND(AVG(avg_delay)::numeric, 1) AS avg_delay_min
    FROM (
        -- Departures
        SELECT
            DATE(updated_at)           AS metric_date,
            departure_airport          AS airport_iata,
            COUNT(*)                   AS dep_count,
            0                          AS arr_count,
            AVG(estimated_delay_minutes) AS avg_delay
        FROM silver.flight_cache
        WHERE updated_at IS NOT NULL
        GROUP BY DATE(updated_at), departure_airport

        UNION ALL

        -- Arrivals
        SELECT
            DATE(updated_at)           AS metric_date,
            arrival_airport            AS airport_iata,
            0                          AS dep_count,
            COUNT(*)                   AS arr_count,
            AVG(estimated_delay_minutes) AS avg_delay
        FROM silver.flight_cache
        WHERE updated_at IS NOT NULL
        GROUP BY DATE(updated_at), arrival_airport
    ) sub
    GROUP BY metric_date, airport_iata
    ON CONFLICT (metric_date, airport_iata) DO UPDATE SET
        departures    = EXCLUDED.departures,
        arrivals      = EXCLUDED.arrivals,
        avg_delay_min = EXCLUDED.avg_delay_min
""")


def main():
    print("=" * 60)
    print("  migrate_v2.py — v2.0 Schema Migration")
    print("=" * 60)

    engine = get_engine()

    # ── 1. Create telemetry schema + tables ──────────────────
    print("\n📦  Creating telemetry schema …")
    with engine.begin() as conn:
        conn.execute(text(TELEMETRY_DDL))
    print("    ✅  telemetry.live_positions ready.")

    # ── 2. Create gold schema + tables ───────────────────────
    print("\n📦  Creating gold schema …")
    with engine.begin() as conn:
        conn.execute(text(GOLD_DDL))
    print("    ✅  gold.airline_daily_metrics ready.")
    print("    ✅  gold.airport_daily_metrics ready.")

    # ── 2b. Ensure Silver has v2 physics columns ──────────────
    print("\n🧩  Backfilling silver.flight_cache schema …")
    with engine.begin() as conn:
        conn.execute(text(SILVER_COMPAT_DDL))
    print("    ✅  silver.flight_cache physics columns ensured.")

    # ── 3. Seed Gold from Silver ─────────────────────────────
    print("\n🥇  Seeding gold.airline_daily_metrics from Silver …")
    with engine.begin() as conn:
        conn.execute(SEED_AIRLINE_METRICS)
    print("    ✅  Airline metrics seeded.")

    print("\n🥇  Seeding gold.airport_daily_metrics from Silver …")
    with engine.begin() as conn:
        conn.execute(SEED_AIRPORT_METRICS)
    print("    ✅  Airport metrics seeded.")

    # ── 4. Verify ────────────────────────────────────────────
    print("\n📊  Verification:")
    with engine.connect() as conn:
        airline_ct = conn.execute(
            text("SELECT COUNT(*) FROM gold.airline_daily_metrics")
        ).scalar()
        airport_ct = conn.execute(
            text("SELECT COUNT(*) FROM gold.airport_daily_metrics")
        ).scalar()
        telem_exists = conn.execute(text(
            "SELECT EXISTS (SELECT FROM information_schema.tables "
            "WHERE table_schema = 'telemetry' AND table_name = 'live_positions')"
        )).scalar()

    print(f"    gold.airline_daily_metrics : {airline_ct:,} rows")
    print(f"    gold.airport_daily_metrics : {airport_ct:,} rows")
    print(f"    telemetry.live_positions   : {'exists' if telem_exists else 'MISSING'}")

    print("\n" + "=" * 60)
    print("  ✅  Migration complete!")
    print("=" * 60)


if __name__ == "__main__":
    main()

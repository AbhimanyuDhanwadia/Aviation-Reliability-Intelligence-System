-- ============================================================
-- Aviation Reliability Intelligence Platform
-- PostgreSQL Schema  —  On-Demand REST API (FastAPI Pivot)
-- ============================================================
-- Replaces the batch ETL medallion schema with a streamlined
-- Bronze (raw API log) + Silver (flight cache) architecture.
--
-- Run with:  psql "$DATABASE_URL" -f schema.sql

BEGIN;

-- ────────────────────────────────────────────────────────────
-- 0. CLEANUP  —  Drop old batch-ETL objects
-- ────────────────────────────────────────────────────────────
DROP TABLE IF EXISTS gold.daily_airline_metrics CASCADE;
DROP TABLE IF EXISTS etl.audit_log              CASCADE;
DROP TABLE IF EXISTS etl.control                CASCADE;
DROP TABLE IF EXISTS silver.flight_operations   CASCADE;
DROP TABLE IF EXISTS bronze.raw_flight_events   CASCADE;

DROP SCHEMA IF EXISTS gold CASCADE;
DROP SCHEMA IF EXISTS etl  CASCADE;

-- ── Ensure required schemas exist ─────────────────────────
CREATE SCHEMA IF NOT EXISTS bronze;
CREATE SCHEMA IF NOT EXISTS silver;

-- ────────────────────────────────────────────────────────────
-- 1. BRONZE LAYER  —  Raw API Response Log
-- ────────────────────────────────────────────────────────────
-- Append-only: every external API call is stored as-is.

CREATE TABLE IF NOT EXISTS bronze.api_responses (
    response_id     BIGSERIAL       PRIMARY KEY,
    flight_number   VARCHAR(10)     NOT NULL,
    raw_payload     JSONB           NOT NULL,
    fetched_at      TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

-- Index for lookups by flight number
CREATE INDEX IF NOT EXISTS idx_bronze_flight_number
    ON bronze.api_responses (flight_number);

-- Index for time-range scans / cleanup
CREATE INDEX IF NOT EXISTS idx_bronze_fetched_at
    ON bronze.api_responses (fetched_at);

-- ────────────────────────────────────────────────────────────
-- 2. SILVER LAYER  —  Flight Cache (Cache-Through)
-- ────────────────────────────────────────────────────────────
-- Single PK on flight_number enables idempotent UPSERT:
--
--   INSERT INTO silver.flight_cache (...)
--   VALUES (...)
--   ON CONFLICT (flight_number)
--   DO UPDATE SET ...;
--
-- TTL check:
--   WHERE flight_number = :fn
--     AND updated_at > NOW() - INTERVAL '5 minutes'

CREATE TABLE IF NOT EXISTS silver.flight_cache (
    flight_number               VARCHAR(10)     PRIMARY KEY,

    -- ── Flight details ──
    airline_code                VARCHAR(4)      NOT NULL,
    aircraft_type               VARCHAR(10),
    departure_airport           CHAR(3)         NOT NULL,
    arrival_airport             CHAR(3)         NOT NULL,

    -- ── Schedule & delay ──
    scheduled_departure         TIMESTAMPTZ,
    estimated_delay_minutes     INTEGER,
    status                      VARCHAR(20)     NOT NULL
                                CHECK (status IN (
                                    'scheduled','completed','cancelled',
                                    'diverted','in_progress'
                                )),

    -- ── Metadata ──
    source_response_id          BIGINT          REFERENCES bronze.api_responses(response_id),
    updated_at                  TIMESTAMPTZ     NOT NULL DEFAULT NOW(),

    -- ── Live Physics (OpenSky Ingest) ──
    latitude                    DOUBLE PRECISION,
    longitude                   DOUBLE PRECISION,
    altitude                    INTEGER,
    velocity                    INTEGER,
    track                       INTEGER
);

-- TTL index: fast lookup of fresh cache entries
CREATE INDEX IF NOT EXISTS idx_silver_flight_updated
    ON silver.flight_cache (flight_number, updated_at);

-- ────────────────────────────────────────────────────────────
-- 3. TELEMETRY LAYER  —  Live ADS-B Position Snapshots
-- ────────────────────────────────────────────────────────────
-- Append-only: periodically ingested from OpenSky / ADSB.lol.
-- Pruned daily (positions older than 24 h are deleted).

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


-- ────────────────────────────────────────────────────────────
-- 4. GOLD LAYER  —  Pre-Aggregated Analytics
-- ────────────────────────────────────────────────────────────

CREATE SCHEMA IF NOT EXISTS gold;

-- Daily airline performance metrics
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

-- Daily airport performance metrics
CREATE TABLE IF NOT EXISTS gold.airport_daily_metrics (
    metric_date         DATE                NOT NULL,
    airport_iata        CHAR(3)             NOT NULL,
    departures          INTEGER             NOT NULL DEFAULT 0,
    arrivals            INTEGER             NOT NULL DEFAULT 0,
    avg_delay_min       DOUBLE PRECISION,
    PRIMARY KEY (metric_date, airport_iata)
);

COMMIT;

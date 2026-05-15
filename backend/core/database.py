"""
database.py  —  SQLAlchemy connection factory for the Aviation Reliability
Intelligence Platform.

Usage:
    from database import get_engine, get_session

    engine  = get_engine()
    session = get_session()
"""

import os
import sys
import json
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, Session
from dotenv import load_dotenv

# ── Load .env from the project root (two levels up from backend/core/) ─────
_PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
load_dotenv(_PROJECT_ROOT / ".env")

from typing import Optional

DATABASE_URL: Optional[str] = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    print("FATAL: DATABASE_URL is not set. Check your .env file.")
    sys.exit(1)


# ── Engine (singleton-style) ───────────────────────────────
_engine = create_engine(
    DATABASE_URL,
    pool_size=5,
    max_overflow=10,
    pool_pre_ping=True,       # reconnect stale connections automatically
    echo=False,               # set True for SQL debug logging
)

# ── Session factory ────────────────────────────────────────
_SessionLocal = sessionmaker(bind=_engine, autocommit=False, autoflush=False)


def get_engine():
    """Return the shared SQLAlchemy Engine."""
    return _engine


def get_session() -> Session:
    """Return a new SQLAlchemy Session (caller must close)."""
    return _SessionLocal()


def check_connection() -> bool:
    """Quick smoke test — returns True if the DB is reachable."""
    try:
        with _engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        print(f"Connection check failed: {exc}")
        return False


def save_enriched_telemetry(flights_data: list) -> None:
    """
    Saves heavily enriched telemetry to both the Bronze and Silver layers.

    Bronze layer:  Inserts the entire batch payload as a single JSONB row.
    Silver layer:  Upserts each individual flight record (keyed on flight_number).

    Schema alignment:
        bronze.api_responses  → (flight_number, raw_payload, fetched_at)
        silver.flight_cache   → (flight_number, airline_code, aircraft_type,
                                  departure_airport, arrival_airport,
                                  scheduled_departure, status,
                                  estimated_delay_minutes,
                                  latitude, longitude, altitude, velocity, track)
    """
    if not flights_data:
        return

    # Bronze: one aggregate row per harvest cycle
    # flight_number column stores the harvest marker; payload holds the full array.
    bronze_sql = text("""
        INSERT INTO bronze.api_responses (flight_number, raw_payload, fetched_at)
        VALUES ('BATCH', :payload, NOW())
    """)

    silver_sql = text("""
        INSERT INTO silver.flight_cache (
            flight_number, airline_code, aircraft_type,
            departure_airport, arrival_airport,
            scheduled_departure, status, estimated_delay_minutes,
            latitude, longitude, altitude, velocity, track
        ) VALUES (
            :flight_number, :airline_code, :aircraft_type,
            :departure_airport, :arrival_airport,
            :scheduled_departure, :status, :estimated_delay_minutes,
            :latitude, :longitude, :altitude, :velocity, :track
        )
        ON CONFLICT (flight_number) DO UPDATE SET
            airline_code            = EXCLUDED.airline_code,
            aircraft_type           = EXCLUDED.aircraft_type,
            departure_airport       = EXCLUDED.departure_airport,
            arrival_airport         = EXCLUDED.arrival_airport,
            scheduled_departure     = EXCLUDED.scheduled_departure,
            status                  = EXCLUDED.status,
            estimated_delay_minutes = EXCLUDED.estimated_delay_minutes,
            latitude                = EXCLUDED.latitude,
            longitude               = EXCLUDED.longitude,
            altitude                = EXCLUDED.altitude,
            velocity                = EXCLUDED.velocity,
            track                   = EXCLUDED.track,
            updated_at              = NOW()
    """)

    # Silver requires departure_airport / arrival_airport to be NOT NULL.
    # If FR24 returned nothing, substitute 'N/A' (CHAR(3) → pad to fit).
    sanitised = []
    for f in flights_data:
        row = dict(f)
        row["departure_airport"] = (row.get("departure_airport") or "N/A")[:3]
        row["arrival_airport"]   = (row.get("arrival_airport")   or "N/A")[:3]
        sanitised.append(row)

    try:
        with _engine.begin() as conn:
            # Bronze insert (one row per batch)
            conn.execute(bronze_sql, {"payload": json.dumps(flights_data)})

            # Silver batch upsert (one row per flight)
            for row in sanitised:
                conn.execute(silver_sql, row)

    except Exception as e:
        print(f"Failed to save enriched telemetry: {e}")
        # Re-raise so the scheduler logs it but doesn't crash the loop
        raise


# ── CLI quick-test ─────────────────────────────────────────
if __name__ == "__main__":
    if check_connection():
        print("✅  Database connection successful.")
    else:
        print("❌  Database connection FAILED.")
        sys.exit(1)

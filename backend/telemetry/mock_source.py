"""
telemetry/mock_source.py  —  Offline / test mock telemetry source.

Generates random aircraft positions within a given bounding box.
Useful for development, CI tests, and when live sources are unavailable.
"""

from __future__ import annotations

import random
import string
from datetime import datetime, timezone
from typing import Optional

from telemetry.base import AircraftState, BoundingBox, TelemetrySource


# ── Some realistic-looking sample data ──────────────────────

_SAMPLE_CALLSIGNS = [
    f"{prefix}{num}" 
    for prefix in ["6E", "AI", "SG", "UK", "G8"] 
    for num in range(100, 200)
]
# Total 500 potential unique callsigns now.

_SAMPLE_AIRCRAFT_TYPES = ["A320", "A321", "B738", "B77W", "A20N", "B788", "A359"]


class MockSource(TelemetrySource):
    """
    Generates synthetic aircraft positions for testing.

    Parameters
    ----------
    aircraft_count : int
        Number of mock aircraft to generate per `fetch_live` call.
    """

    def __init__(self, aircraft_count: int = 30) -> None:
        self._aircraft_count = aircraft_count
        # Persistent mock fleet so the same ICAOs appear across calls
        self._fleet: list[dict] = []
        self._initialised = False

    @property
    def name(self) -> str:
        return "Mock (offline)"

    # ── Helpers ──────────────────────────────────────────────

    def _random_icao24(self) -> str:
        return "".join(random.choices(string.hexdigits[:16], k=6)).lower()

    def _ensure_fleet(self, bounds: BoundingBox) -> None:
        """Lazily create a persistent fleet on first call."""
        if self._initialised:
            return
        for i in range(self._aircraft_count):
            self._fleet.append({
                "icao24": self._random_icao24(),
                "callsign": random.choice(_SAMPLE_CALLSIGNS),
                "lat": random.uniform(bounds.lat_min, bounds.lat_max),
                "lon": random.uniform(bounds.lon_min, bounds.lon_max),
                "altitude": random.uniform(3000, 12000),
                "velocity": random.uniform(100, 260),
                "track": random.uniform(0, 360),
            })
        self._initialised = True

    def _drift(self, val: float, lo: float, hi: float, max_delta: float) -> float:
        """Small random drift each call to simulate movement."""
        val += random.uniform(-max_delta, max_delta)
        return max(lo, min(hi, val))

    # ── Public API ───────────────────────────────────────────

    async def fetch_live(self, bounds: BoundingBox) -> list[AircraftState]:
        self._ensure_fleet(bounds)
        now = datetime.now(timezone.utc)

        results: list[AircraftState] = []
        for ac in self._fleet:
            # Drift position slightly
            ac["lat"] = self._drift(ac["lat"], bounds.lat_min, bounds.lat_max, 0.05)
            ac["lon"] = self._drift(ac["lon"], bounds.lon_min, bounds.lon_max, 0.05)
            ac["altitude"] = self._drift(ac["altitude"], 1000, 13000, 200)
            ac["velocity"] = self._drift(ac["velocity"], 80, 280, 10)
            ac["track"] = (ac["track"] + random.uniform(-5, 5)) % 360

            results.append(AircraftState(
                icao24=ac["icao24"],
                callsign=ac["callsign"],
                latitude=ac["lat"],
                longitude=ac["lon"],
                baro_altitude=ac["altitude"],
                velocity=ac["velocity"],
                track=ac["track"],
                on_ground=False,
                timestamp=now,
                source="mock",
            ))

        return results

    async def fetch_aircraft(self, icao24: str) -> Optional[AircraftState]:
        # Generate a one-off aircraft if the fleet doesn't contain it
        for ac in self._fleet:
            if ac["icao24"] == icao24:
                return AircraftState(
                    icao24=ac["icao24"],
                    callsign=ac["callsign"],
                    latitude=ac["lat"],
                    longitude=ac["lon"],
                    baro_altitude=ac["altitude"],
                    velocity=ac["velocity"],
                    track=ac["track"],
                    on_ground=False,
                    timestamp=datetime.now(timezone.utc),
                    source="mock",
                )

        # Not in fleet — return a random one
        return AircraftState(
            icao24=icao24,
            callsign=random.choice(_SAMPLE_CALLSIGNS),
            latitude=random.uniform(8, 35),   # India lat range
            longitude=random.uniform(68, 97),  # India lon range
            baro_altitude=random.uniform(3000, 12000),
            velocity=random.uniform(100, 260),
            track=random.uniform(0, 360),
            on_ground=False,
            timestamp=datetime.now(timezone.utc),
            source="mock",
        )

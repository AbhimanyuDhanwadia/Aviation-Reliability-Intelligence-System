"""
telemetry/base.py  —  Abstract base class and data models for telemetry sources.
"""

from __future__ import annotations

import abc
from dataclasses import dataclass, field, asdict
from datetime import datetime, timezone
from typing import Optional


# ── Data Models ──────────────────────────────────────────────

@dataclass
class BoundingBox:
    """Geographic bounding box for area queries."""
    lat_min: float
    lat_max: float
    lon_min: float
    lon_max: float

    def __post_init__(self):
        if self.lat_min > self.lat_max:
            raise ValueError("lat_min must be <= lat_max")
        if self.lon_min > self.lon_max:
            raise ValueError("lon_min must be <= lon_max")


@dataclass
class AircraftState:
    """Unified aircraft position / state record."""
    icao24: str
    callsign: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    baro_altitude: Optional[float] = None       # metres
    velocity: Optional[float] = None             # m/s
    track: Optional[float] = None                # degrees (0 = north)
    on_ground: bool = False
    timestamp: datetime = field(default_factory=lambda: datetime.now(timezone.utc))
    source: str = "unknown"

    def to_dict(self) -> dict:
        """Serialise to a JSON-friendly dict (datetimes → ISO strings)."""
        d = asdict(self)
        d["timestamp"] = self.timestamp.isoformat()
        return d


# ── Abstract Base Source ─────────────────────────────────────

class TelemetrySource(abc.ABC):
    """
    Interface that every telemetry data source must implement.

    Subclasses provide concrete HTTP logic for OpenSky, ADSB.lol, etc.
    """

    @property
    @abc.abstractmethod
    def name(self) -> str:
        """Human-readable source name (e.g. 'OpenSky Network')."""

    @abc.abstractmethod
    async def fetch_live(self, bounds: BoundingBox) -> list[AircraftState]:
        """
        Return aircraft positions within *bounds*.

        Implementations must handle rate-limiting internally and raise
        `TelemetrySourceError` on unrecoverable failures.
        """

    @abc.abstractmethod
    async def fetch_aircraft(self, icao24: str) -> Optional[AircraftState]:
        """Return the latest state for a single aircraft, or None."""

    async def close(self) -> None:
        """Release any held resources (HTTP clients, etc.)."""


# ── Custom Exceptions ───────────────────────────────────────

class TelemetrySourceError(Exception):
    """Raised when a telemetry source encounters an unrecoverable error."""

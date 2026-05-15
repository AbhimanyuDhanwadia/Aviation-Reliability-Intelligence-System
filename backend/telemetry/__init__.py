"""
telemetry  —  Live flight telemetry data-source package.

Provides a unified interface to multiple ADS-B data providers:
  • OpenSky Network (authenticated / unauthenticated)
  • ADSB.lol (free, no key)
  • Mock source (offline / test fallback)

Usage:
    from telemetry import TelemetryManager
    manager = TelemetryManager()
    positions = await manager.get_live(BoundingBox(20, 30, 70, 90))
"""

from telemetry.manager import TelemetryManager
from telemetry.base import TelemetrySource, AircraftState, BoundingBox

__all__ = ["TelemetryManager", "TelemetrySource", "AircraftState", "BoundingBox"]

"""
telemetry/manager.py  —  Orchestrator for telemetry.

Exclusively uses FlightRadar24API as the sole source of truth for live GPS tracking.
"""

from __future__ import annotations

import logging
import asyncio
from typing import Optional

from telemetry.base import (
    AircraftState,
    BoundingBox,
)

from services.commercial_api import _fr_api, _patch_fr24_headers

logger = logging.getLogger(__name__)


class TelemetryManager:
    """
    Orchestrates telemetry data using FlightRadar24.
    """

    def __init__(self, use_live: bool = True) -> None:
        self._use_live = use_live
        self._last_positions: dict[str, AircraftState] = {}

    @property
    def source_names(self) -> list[str]:
        return ["FlightRadar24"]

    async def get_live(self, bounds: BoundingBox, target_country: Optional[str] = None) -> list[AircraftState]:
        """
        Fetch live aircraft within *bounds* using FR24.
        """
        if not self._use_live or not _fr_api:
            return []

        if not bounds or bounds.lat_max is None or bounds.lat_min is None or bounds.lon_min is None or bounds.lon_max is None:
            # Default to India (north_lat,south_lat,west_lon,east_lon)
            formatted_bounds = "36.0,6.0,68.0,98.0"
        else:
            # --- PROTECT AGAINST TIMEOUTS ---
            # If the area is too large, FR24's live feed endpoint will hang or timeout.
            # We clamp the span to ~40 degrees to keep the request responsive.
            lat_span = bounds.lat_max - bounds.lat_min
            lon_span = bounds.lon_max - bounds.lon_min
            
            clamped_lat_max = bounds.lat_max
            clamped_lon_max = bounds.lon_max
            
            if lat_span > 100:
                clamped_lat_max = bounds.lat_min + 100
                logger.warning("Clamping large latitude span (%d > 100) for FR24.", lat_span)
            
            if lon_span > 180:
                clamped_lon_max = bounds.lon_min + 180
                logger.warning("Clamping large longitude span (%d > 180) for FR24.", lon_span)

            # FR24 expects bounds as: "north_lat,south_lat,west_lon,east_lon"
            formatted_bounds = f"{clamped_lat_max},{bounds.lat_min},{bounds.lon_min},{clamped_lon_max}"

        _patch_fr24_headers()

        logger.info("FR24 fetching live bounds: %s", formatted_bounds)
        loop = asyncio.get_event_loop()
        try:
            # Use a slightly more aggressive timeout for the executor task itself
            flights = await asyncio.wait_for(
                loop.run_in_executor(None, lambda: _fr_api.get_flights(bounds=formatted_bounds)),
                timeout=15.0
            )
            logger.info("FR24 returned %d flights before regional filter.", len(flights))
        except asyncio.TimeoutError:
            logger.error("FR24 get_live timed out after 15s for bounds: %s", formatted_bounds)
            return []
        except Exception as exc:
            logger.error("FR24 get_live failed: %s", exc)
            return []

        def is_regional_flight(f, target_country: str) -> bool:
            if not target_country:
                return True
            tc = target_country.lower()
            
            orig = getattr(f, 'origin_airport_iata', '') or ''
            dest = getattr(f, 'destination_airport_iata', '') or ''
            callsign = getattr(f, 'callsign', '') or ''
            
            if tc == "india":
                if orig.startswith('V') or dest.startswith('V'):
                    return True
                # Include IX (IATA for AXB) and DP (Pobeda) as requested/needed
                if any(callsign.startswith(p) for p in ["IGO", "AIC", "SEJ", "VTI", "AXB", "IX", "IAD", "GOW", "AKJ", "DP", "PBD", "VT-"]):
                    return True
                return False
                
            return True

        results = []
        for f in flights:
            if not is_regional_flight(f, target_country):
                continue

            # Filter nulls and (0,0)
            if f.latitude is None or f.longitude is None:
                continue
            if f.latitude == 0 and f.longitude == 0:
                continue

            # --- PREVENT GRID CLUSTERING ---
            # When requesting massive bounding boxes, FR24 often returns grid "clusters" 
            # instead of real flights. These pseudo-flights form a uniform blocky dot-matrix.
            # They typically have 'N/A' for callsign, registration, and icao_24bit.
            callsign_valid = f.callsign and f.callsign != "N/A"
            reg_valid = f.registration and f.registration != "N/A"
            icao_valid = f.icao_24bit and f.icao_24bit != "N/A"
            
            if not callsign_valid and not reg_valid and not icao_valid:
                continue

            # Convert altitude from feet to meters
            alt_m = f.altitude * 0.3048 if f.altitude is not None else None
            # Convert ground speed from knots to m/s
            vel_ms = f.ground_speed * 0.514444 if f.ground_speed is not None else None

            state = AircraftState(
                icao24=f.id or f.registration or f.callsign or "UNKNOWN",
                callsign=f.callsign,
                latitude=f.latitude,
                longitude=f.longitude,
                baro_altitude=alt_m,
                velocity=vel_ms,
                track=f.heading,
                on_ground=getattr(f, 'on_ground', False),
                source="FR24"
            )
            results.append(state)

        logger.info("FR24 flights after regional filter: %d.", len(results))
        deduped = self._deduplicate(results)
        
        # Update local cache for individual lookups
        for s in deduped:
            self._last_positions[s.icao24.lower()] = s
            
        return deduped

    async def get_aircraft(self, icao24: str) -> Optional[AircraftState]:
        """
        Fetch latest state for one aircraft from the local cache.
        """
        return self._last_positions.get(icao24.lower())

    @staticmethod
    def _deduplicate(states: list[AircraftState]) -> list[AircraftState]:
        """Remove duplicate entries."""
        seen: dict[str, AircraftState] = {}
        for s in states:
            key = s.icao24.lower()
            if key not in seen or s.timestamp > seen[key].timestamp:
                seen[key] = s
        return list(seen.values())

    async def close(self) -> None:
        pass

# Global manager instance is usually created where needed.

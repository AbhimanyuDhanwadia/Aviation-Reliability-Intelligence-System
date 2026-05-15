"""
telemetry/adsb_lol.py  —  adsb.fi data source (drop-in replacement for ADSB.lol).

adsb.fi exposes an identical API to ADSB.lol but is more reliably accessible.
No API key required.  We self-throttle to 1 request per 5 seconds.

API docs: https://api.adsb.fi/#tag/General
"""

from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
from typing import Optional

import httpx

from telemetry.base import (
    AircraftState,
    BoundingBox,
    TelemetrySource,
    TelemetrySourceError,
)


# adsb.fi — same lat/lon/dist path as ADSB.lol
_BASE_URL = "https://opendata.adsb.fi/api/v2"


class ADSBLolSource(TelemetrySource):
    """
    Fetches live aircraft positions from adsb.fi crowd-sourced network.
    Kept as 'ADSBLolSource' for interface compatibility with the manager.
    """

    def __init__(self) -> None:
        self._client = httpx.AsyncClient(
            base_url=_BASE_URL,
            timeout=httpx.Timeout(connect=8.0, read=20.0, write=5.0, pool=5.0),
            headers={
                "Accept": "application/json",
                "User-Agent": "AviationReliabilityPlatform/1.0",
            },
        )
        self._min_interval = 5.0
        self._last_request: float = 0.0

    @property
    def name(self) -> str:
        return "adsb.fi"

    # ── Rate limiter ─────────────────────────────────────────

    async def _wait_for_rate_limit(self) -> None:
        elapsed = time.monotonic() - self._last_request
        if elapsed < self._min_interval:
            await asyncio.sleep(self._min_interval - elapsed)
        self._last_request = time.monotonic()

    # ── Parsing ──────────────────────────────────────────────

    @staticmethod
    def _parse_aircraft(ac: dict) -> Optional[AircraftState]:
        """Parse a single aircraft record from adsb.fi response."""
        icao24 = ac.get("hex") or ac.get("icao")
        if not icao24:
            return None

        lat = ac.get("lat")
        lon = ac.get("lon")
        if lat is None or lon is None:
            return None

        return AircraftState(
            icao24=icao24.strip().lower(),
            callsign=(ac.get("flight") or "").strip() or None,
            latitude=lat,
            longitude=lon,
            baro_altitude=_feet_to_metres(ac.get("alt_baro")),
            velocity=_knots_to_ms(ac.get("gs")),
            track=ac.get("track"),
            on_ground=ac.get("alt_baro") == "ground",
            timestamp=datetime.now(timezone.utc),
            source="adsb_fi",
        )

    # ── Public API ───────────────────────────────────────────

    async def fetch_live(self, bounds: BoundingBox) -> list[AircraftState]:
        """
        adsb.fi uses a centre-point + radius query (same as ADSB.lol).
        We approximate the bounding box centre and derive a radius in nautical miles.
        """
        await self._wait_for_rate_limit()

        lat_centre = (bounds.lat_min + bounds.lat_max) / 2
        lon_centre = (bounds.lon_min + bounds.lon_max) / 2

        # 1° lat ≈ 60 nm; cap at 1500 nm so we cover all of India's airspace
        lat_span_nm = (bounds.lat_max - bounds.lat_min) * 60 / 2
        lon_span_nm = (bounds.lon_max - bounds.lon_min) * 60 / 2
        radius_nm   = max(lat_span_nm, lon_span_nm, 25)
        radius_nm   = min(radius_nm, 1500)

        try:
            resp = await self._client.get(
                f"/lat/{lat_centre:.4f}/lon/{lon_centre:.4f}/dist/{radius_nm:.0f}",
            )
            resp.raise_for_status()
        except (httpx.TimeoutException, asyncio.TimeoutError):
            return []
        except httpx.HTTPStatusError as exc:
            raise TelemetrySourceError(
                f"adsb.fi HTTP {exc.response.status_code}: {exc.response.text[:200]}"
            ) from exc
        except httpx.RequestError as exc:
            raise TelemetrySourceError(f"adsb.fi request failed: {exc}") from exc

        data = resp.json()
        aircraft_list = data.get("ac") or []

        results: list[AircraftState] = []
        for ac in aircraft_list:
            parsed = self._parse_aircraft(ac)
            if parsed:
                # Filter to the actual bounding box (radius query may overshoot)
                if (bounds.lat_min <= parsed.latitude <= bounds.lat_max
                        and bounds.lon_min <= parsed.longitude <= bounds.lon_max):
                    results.append(parsed)

        return results

    async def fetch_aircraft(self, icao24: str) -> Optional[AircraftState]:
        await self._wait_for_rate_limit()

        try:
            resp = await self._client.get(f"/icao/{icao24.lower()}")
            resp.raise_for_status()
        except (httpx.TimeoutException, asyncio.TimeoutError):
            return None
        except httpx.HTTPStatusError:
            return None
        except httpx.RequestError:
            return None

        data = resp.json()
        ac_list = data.get("ac") or []
        if not ac_list:
            return None

        return self._parse_aircraft(ac_list[0])

    async def close(self) -> None:
        await self._client.aclose()


# ── Unit conversion helpers ──────────────────────────────────

def _feet_to_metres(val) -> Optional[float]:
    """Convert feet to metres, handling non-numeric values."""
    if val is None or val == "ground":
        return None
    try:
        return float(val) * 0.3048
    except (ValueError, TypeError):
        return None


def _knots_to_ms(val) -> Optional[float]:
    """Convert knots to m/s."""
    if val is None:
        return None
    try:
        return float(val) * 0.514444
    except (ValueError, TypeError):
        return None

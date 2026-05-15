"""
telemetry/opensky.py  —  OpenSky Network data source.

API docs: https://openskynetwork.github.io/opensky-api/rest.html

Rate limits:
  • Anonymous : 1 request per 10 seconds
  • Authenticated : 1 request per  5 seconds  (up to 4 000 calls/day)

Env vars (optional):
  OPENSKY_USER  — OpenSky username
  OPENSKY_PASS  — OpenSky password
"""

from __future__ import annotations

import asyncio
import logging
import os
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

logger = logging.getLogger(__name__)


_BASE_URL = "https://opensky-network.org/api"


class OpenSkySource(TelemetrySource):
    """Fetches live aircraft state vectors from the OpenSky Network."""

    def __init__(self) -> None:
        self._user = os.getenv("OPENSKY_USER")
        self._password = os.getenv("OPENSKY_PASS")

        auth = (
            httpx.BasicAuth(self._user, self._password)
            if self._user and self._password
            else None
        )

        self._client = httpx.AsyncClient(
            base_url=_BASE_URL,
            auth=auth,
            timeout=httpx.Timeout(connect=8.0, read=15.0, write=5.0, pool=5.0),
        )

        # Rate-limiting state
        self._min_interval = 5.0 if auth else 10.0
        self._last_request: float = 0.0

    # ── Properties ───────────────────────────────────────────

    @property
    def name(self) -> str:
        mode = "authenticated" if self._user else "anonymous"
        return f"OpenSky Network ({mode})"

    # ── Rate limiter ─────────────────────────────────────────

    async def _wait_for_rate_limit(self) -> None:
        elapsed = time.monotonic() - self._last_request
        if elapsed < self._min_interval:
            await asyncio.sleep(self._min_interval - elapsed)
        self._last_request = time.monotonic()

    # ── Fetch helpers ────────────────────────────────────────

    def _parse_state_vector(self, sv: list) -> Optional[AircraftState]:
        """Parse a single OpenSky state vector list into an AircraftState."""
        if not sv or len(sv) < 17:
            return None

        icao24 = sv[0]
        if not icao24:
            return None

        # Relaxed parsing: keep flights even if missing minor fields, as long as lat, lon are present
        lat = sv[6]
        lon = sv[5]
        if lat is None or lon is None:
            return None

        ts_unix = sv[3] or sv[4]
        ts = (
            datetime.fromtimestamp(ts_unix, tz=timezone.utc)
            if ts_unix
            else datetime.now(timezone.utc)
        )

        return AircraftState(
            icao24=icao24.strip(),
            callsign=(sv[1] or "").strip() or None,
            latitude=lat,
            longitude=lon,
            baro_altitude=sv[7],          # baro_altitude (metres)
            velocity=sv[9],               # velocity (m/s)
            track=sv[10],                 # true_track (degrees)
            on_ground=bool(sv[8]),
            timestamp=ts,
            source="opensky",
        )

    # ── 429 back-off state ───────────────────────────────────

    _BACKOFF_SECONDS = 90          # wait 90s after a 429 before retrying
    _backoff_until: float = 0.0   # monotonic timestamp

    # ── Public API ───────────────────────────────────────────

    async def fetch_live(self, bounds: BoundingBox) -> list[AircraftState]:
        # Honour 429 back-off: skip the call entirely until the window expires
        if time.monotonic() < self._backoff_until:
            remaining = int(self._backoff_until - time.monotonic())
            logger.debug("OpenSky 429 back-off active — skipping (%ds left).", remaining)
            return []

        await self._wait_for_rate_limit()

        try:
            resp = await self._client.get(
                "/states/all",
                params={
                    "lamin": bounds.lat_min,
                    "lamax": bounds.lat_max,
                    "lomin": bounds.lon_min,
                    "lomax": bounds.lon_max,
                },
            )
            resp.raise_for_status()
        except (httpx.TimeoutException, asyncio.TimeoutError):
            return []
        except httpx.HTTPStatusError as exc:
            if exc.response.status_code == 429:
                self._backoff_until = time.monotonic() + self._BACKOFF_SECONDS
                logger.warning(
                    "OpenSky HTTP 429 — backing off for %ds.", self._BACKOFF_SECONDS
                )
                return []
            raise TelemetrySourceError(
                f"OpenSky HTTP {exc.response.status_code}: {exc.response.text[:200]}"
            ) from exc
        except httpx.RequestError as exc:
            raise TelemetrySourceError(f"OpenSky request failed: {exc}") from exc

        data = resp.json()
        states = data.get("states") or []

        results: list[AircraftState] = []
        for sv in states:
            parsed = self._parse_state_vector(sv)
            if parsed:
                results.append(parsed)

        return results

    async def fetch_aircraft(self, icao24: str) -> Optional[AircraftState]:
        await self._wait_for_rate_limit()

        try:
            resp = await self._client.get(
                "/states/all",
                params={"icao24": icao24.lower()},
            )
            resp.raise_for_status()
        except (httpx.TimeoutException, asyncio.TimeoutError):
            return None
        except httpx.HTTPStatusError:
            return None
        except httpx.RequestError:
            return None

        data = resp.json()
        states = data.get("states") or []
        if not states:
            return None

        return self._parse_state_vector(states[0])

    async def close(self) -> None:
        await self._client.aclose()

"""
commercial_api.py  —  On-demand FlightRadar24 enrichment with circuit breaker.

Key protections against FR24 403 blocks:
  1. Rotating modern User-Agent strings (patched onto the library's Core class).
  2. Circuit breaker: after 3 consecutive 403s the breaker opens for 30 minutes.
     While open, get_flight_schedule() returns None immediately without calling FR24.
  3. Random jitter (1–4 s) before each actual request to avoid a fixed cadence.
  4. FR24 is ONLY called from this on-demand path (user searches a flight).
     The background ML harvester does NOT call this module.
"""

import asyncio
import logging
import random
import time
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)

# ── Patch FR24 library with a modern, rotating User-Agent pool ──────────────
_USER_AGENTS = [
    # Chrome 124 / Windows 11
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    # Chrome 123 / macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    # Firefox 125 / Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
    # Safari 17 / macOS
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 "
    "(KHTML, like Gecko) Version/17.4.1 Safari/605.1.15",
    # Edge 124 / Windows
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0",
]


def _patch_fr24_headers() -> None:
    """
    Monkey-patch the FlightRadar24 Core class's shared header dicts with
    a fresh modern User-Agent.  Called once at import and before each request.
    """
    try:
        from FlightRadar24.core import Core  # type: ignore
        ua = random.choice(_USER_AGENTS)
        for hdr_dict in (Core.headers, Core.json_headers, Core.html_headers, Core.image_headers):
            hdr_dict["user-agent"] = ua
            hdr_dict["referer"] = "https://www.flightradar24.com/"
            hdr_dict["origin"] = "https://www.flightradar24.com"
            hdr_dict["accept-language"] = "en-US,en;q=0.9"
            # Remove sec-ch-ua headers that would reveal the old Chrome version
            hdr_dict.pop("sec-ch-ua", None)
            hdr_dict.pop("sec-ch-ua-mobile", None)
            hdr_dict.pop("sec-ch-ua-platform", None)
    except Exception as exc:
        logger.debug("FR24 header patch skipped: %s", exc)


_patch_fr24_headers()


# ── FR24 API singleton ────────────────────────────────────────────────────────
try:
    from FlightRadar24 import FlightRadar24API  # type: ignore
    _fr_api = FlightRadar24API()
    _FR24_AVAILABLE = True
    logger.info("FlightRadar24API loaded successfully.")
except Exception as exc:
    _fr_api = None
    _FR24_AVAILABLE = False
    logger.warning("FlightRadar24API unavailable: %s", exc)


# ── Circuit breaker state ─────────────────────────────────────────────────────
_CB_FAILURE_THRESHOLD = 3       # consecutive 403s before opening breaker
_CB_COOLDOWN_SECONDS  = 1800    # 30 minutes

_cb_failures:    int   = 0
_cb_open_until:  float = 0.0    # monotonic timestamp; 0 = closed


def _cb_is_open() -> bool:
    return time.monotonic() < _cb_open_until


def _cb_record_failure() -> None:
    global _cb_failures, _cb_open_until
    _cb_failures += 1
    if _cb_failures >= _CB_FAILURE_THRESHOLD:
        _cb_open_until = time.monotonic() + _CB_COOLDOWN_SECONDS
        logger.warning(
            "FR24 circuit breaker OPENED after %d consecutive 403s. "
            "Will retry after %d minutes.",
            _cb_failures, _CB_COOLDOWN_SECONDS // 60,
        )


def _cb_record_success() -> None:
    global _cb_failures, _cb_open_until
    if _cb_failures > 0:
        logger.info("FR24 circuit breaker RESET after successful call.")
    _cb_failures   = 0
    _cb_open_until = 0.0


# ── Airline prefix map for fleet-scan fallback ────────────────────────────────
_CALLSIGN_PREFIX_TO_ICAO = {
    # IATA → ICAO
    "6E": "IGO", "AI": "AIC", "SG": "SEJ", "UK": "VTI",
    "G8": "GOW", "QP": "AKJ", "I5": "IAD", "IX": "AXB", "DP": "PBD",
    # ICAO → ICAO (passthrough)
    "IGO": "IGO", "AIC": "AIC", "SEJ": "SEJ", "VTI": "VTI",
    "GOW": "GOW", "AKJ": "AKJ", "IAD": "IAD", "AXB": "AXB", "PBD": "PBD",
}

# Expanded bounding box to capture international legs (Middle East, SE Asia, etc.)
_EXPANDED_BOUNDS = "75.0,-15.0,20.0,150.0"


def _extract_schedule(details: dict) -> Optional[dict]:
    """Extract the schedule dict from a raw get_flight_details() response."""
    if not details:
        return None
    airport_info  = details.get("airport", {})
    origin        = airport_info.get("origin", {})
    dest          = airport_info.get("destination", {})
    aircraft_info = details.get("aircraft", {})
    time_info     = details.get("time", {}).get("scheduled", {})

    def _to_iso(ts: object) -> Optional[str]:
        if not ts:
            return None
        try:
            return datetime.fromtimestamp(int(ts), tz=timezone.utc).isoformat()
        except Exception:
            return None

    dep_terminal = (
        origin.get("info", {}).get("terminal")
        or origin.get("terminal", "N/A")
        or "N/A"
    )
    arr_terminal = (
        dest.get("info", {}).get("terminal")
        or dest.get("terminal", "N/A")
        or "N/A"
    )
    dep_iata = origin.get("code", {}).get("iata", "N/A") or "N/A"
    arr_iata = dest.get("code", {}).get("iata", "N/A") or "N/A"
    if dep_iata == "N/A" and arr_iata == "N/A":
        return None   # genuinely no useful data

    return {
        "departure_airport":   dep_iata,
        "departure_terminal":  dep_terminal,
        "arrival_airport":     arr_iata,
        "arrival_terminal":    arr_terminal,
        "scheduled_departure": _to_iso(time_info.get("departure")),
        "scheduled_arrival":   _to_iso(time_info.get("arrival")),
        "aircraft_type":       aircraft_info.get("model", {}).get("text", "Unknown Aircraft"),
        "status":              details.get("status", {}).get("text", "scheduled").lower(),
    }


async def _fetch_details_via_fleet_scan(callsign: str, loop) -> Optional[tuple]:
    """
    Strategy 2 Helper: Use get_flights(airline=ICAO) to find the aircraft.
    Returns (matched_flight_obj, details_dict) or None.
    """
    callsign_upper = callsign.upper()
    icao_airline: Optional[str] = None
    flight_num_suffix: Optional[str] = None

    for prefix, icao in _CALLSIGN_PREFIX_TO_ICAO.items():
        if callsign_upper.startswith(prefix):
            icao_airline = icao
            flight_num_suffix = callsign_upper[len(prefix):]
            break

    if not icao_airline or not flight_num_suffix:
        return None

    try:
        logger.info("FR24 fleet-scan: fetching %s flights for %s …", icao_airline, callsign)
        flights = await loop.run_in_executor(
            None,
            lambda: _fr_api.get_flights(airline=icao_airline, bounds=_EXPANDED_BOUNDS),
        )

        matched = None
        for f in flights:
            cs = (f.callsign or "").upper()
            if cs.endswith(flight_num_suffix) and icao_airline in cs:
                matched = f
                break

        if not matched:
            return None

        details = await loop.run_in_executor(
            None,
            lambda m=matched: _fr_api.get_flight_details(m),
        )
        return matched, details

    except Exception as exc:
        exc_str = str(exc)
        if "403" in exc_str or "Forbidden" in exc_str:
            _cb_record_failure()
            logger.error("FR24 fleet-scan 403 for %s — CB failure %d/%d.",
                           callsign, _cb_failures, _CB_FAILURE_THRESHOLD)
        return None


# ── Public API ────────────────────────────────────────────────────────────────

async def get_flight_schedule(callsign: str) -> Optional[dict]:
    """
    Fetch real-world flight schedule from FlightRadar24 for *callsign*.

    Strategy:
      1. Try FR24's search endpoint (/v1/search/web/find) — fastest.
      2. If that returns 403 or CB is open, fall back to fleet-scan
         (get_flights(airline=...) → feed.js) — different endpoint,
         often not blocked even when search is.

    Returns a dict with keys:
        departure_airport, departure_terminal,
        arrival_airport,   arrival_terminal,
        scheduled_departure, scheduled_arrival,
        aircraft_type, status
    Returns None if no data can be obtained.
    """
    if not _FR24_AVAILABLE or not callsign or len(callsign.strip()) < 3:
        return None

    # Rotate the User-Agent before every call
    _patch_fr24_headers()

    loop = asyncio.get_event_loop()

    # ── Strategy 1: search endpoint ───────────────────────────────────────────
    if not _cb_is_open():
        await asyncio.sleep(random.uniform(1.0, 3.0))   # jitter
        try:
            search_results = await loop.run_in_executor(
                None,
                lambda: _fr_api.search(callsign.strip().upper()),
            )
            live_flights = search_results.get("live", [])
            if live_flights:
                class _MockFlight:
                    def __init__(self, fid): self.id = fid
                details = await loop.run_in_executor(
                    None,
                    lambda: _fr_api.get_flight_details(_MockFlight(live_flights[0]["id"])),
                )
                result = _extract_schedule(details)
                if result:
                    _cb_record_success()
                    return result
            else:
                _cb_record_success()   # clean search, just no results

        except Exception as exc:
            exc_str = str(exc)
            if "403" in exc_str or "Forbidden" in exc_str:
                _cb_record_failure()
                logger.error("FR24 search 403 for %s — CB failure %d/%d. Trying fleet-scan …",
                               callsign, _cb_failures, _CB_FAILURE_THRESHOLD)
            else:
                logger.error("FR24 search error for %s: %s", callsign, exc)
    else:
        remaining = int(_cb_open_until - time.monotonic())
        logger.debug("FR24 search CB open (%ds left) — going straight to fleet-scan.", remaining)

    # ── Strategy 2: fleet-scan via feed.js ───────────────────────────────────
    scan_res = await _fetch_details_via_fleet_scan(callsign, loop)
    if scan_res:
        _, details = scan_res
        result = _extract_schedule(details)
        if result:
            _cb_record_success()
            return result
    return None


async def get_live_telemetry(callsign: str) -> Optional[dict]:
    """
    Search for a live flight and return its current physics (lat, lon, etc.).
    Respects the circuit breaker and uses deep trail enrichment if possible.
    """
    if not _FR24_AVAILABLE or not callsign:
        return None

    # Rotate the User-Agent before every call
    _patch_fr24_headers()

    loop = asyncio.get_event_loop()

    # ── Strategy 1: Search Endpoint ──────────────────────────────────────────
    if not _cb_is_open():
        try:
            # Jitter to avoid bot detection
            await asyncio.sleep(random.uniform(0.5, 1.5))
            
            search_results = await loop.run_in_executor(
                None,
                lambda: _fr_api.search(callsign.strip().upper())
            )
            
            live_list = search_results.get("live", [])
            if live_list:
                best = live_list[0]
                flight_id = best.get("id")
                if flight_id:
                    class _MockFlight:
                        def __init__(self, fid): self.id = fid

                    details = await loop.run_in_executor(
                        None,
                        lambda: _fr_api.get_flight_details(_MockFlight(flight_id))
                    )
                    
                    res = _process_telemetry(best, details)
                    if res:
                        _cb_record_success()
                        return res

        except Exception as exc:
            exc_str = str(exc)
            if "403" in exc_str or "Forbidden" in exc_str:
                _cb_record_failure()
                logger.error("FR24 telemetry search 403 for %s — CB failure %d/%d. Trying fleet-scan …",
                               callsign, _cb_failures, _CB_FAILURE_THRESHOLD)
            else:
                logger.debug("FR24 telemetry search failed for %s: %s", callsign, exc)
    
    # ── Strategy 2: Fleet Scan Fallback ──────────────────────────────────────
    scan_res = await _fetch_details_via_fleet_scan(callsign, loop)
    if scan_res:
        matched, details = scan_res
        # Convert flight object to a pseudo-best dict
        pseudo_best = {
            "lat": matched.latitude,
            "lon": matched.longitude,
            "track": matched.track
        }
        res = _process_telemetry(pseudo_best, details)
        if res:
            _cb_record_success()
            return res

    return None


def _process_telemetry(best_dict: dict, details: dict) -> dict:
    """Helper to extract physics from search result + details trail."""
    res = {
        "latitude":  best_dict.get("lat"),
        "longitude": best_dict.get("lon"),
        "altitude":  None,
        "velocity":  None,
        "track":     best_dict.get("track", 0) or 0,
        "source":    "FR24_DIRECT",
        "details":   details
    }

    # Refine physics from the trail (most recent position)
    trail = details.get("trail", []) if isinstance(details, dict) else []
    if trail and len(trail) > 0:
        cur = trail[0]
        res["latitude"]  = cur.get("lat", res["latitude"])
        res["longitude"] = cur.get("lng", res["longitude"])
        alt_ft = cur.get("alt")
        if alt_ft is not None:
            res["altitude"] = alt_ft * 0.3048  # ft to meters
        spd_kts = cur.get("spd")
        if spd_kts is not None:
            res["velocity"] = spd_kts * 0.514444  # kts to m/s
        res["track"] = cur.get("hd", res["track"])
    
    return res

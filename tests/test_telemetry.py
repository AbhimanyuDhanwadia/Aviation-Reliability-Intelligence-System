import pytest
from datetime import datetime, timezone

from telemetry.base import AircraftState, BoundingBox, TelemetrySourceError
from telemetry.mock_source import MockSource
from telemetry.opensky import OpenSkySource
from telemetry.adsb_lol import ADSBLolSource
from telemetry.manager import TelemetryManager

# ── Fixtures ──────────────────────────────────────────────────

@pytest.fixture
def test_bounds():
    # Small box over Delhi
    return BoundingBox(lat_min=28.0, lat_max=29.0, lon_min=76.8, lon_max=77.5)


# ── Mock Source Tests ─────────────────────────────────────────

@pytest.mark.asyncio
async def test_mock_source_generates_fleet(test_bounds):
    source = MockSource(aircraft_count=5)
    states = await source.fetch_live(test_bounds)
    
    assert len(states) == 5
    for state in states:
        assert isinstance(state, AircraftState)
        assert state.source == "mock"
        assert test_bounds.lat_min <= state.latitude <= test_bounds.lat_max
        assert test_bounds.lon_min <= state.longitude <= test_bounds.lon_max


@pytest.mark.asyncio
async def test_mock_source_single_aircraft():
    source = MockSource()
    state = await source.fetch_aircraft("abc123")
    
    assert state is not None
    assert state.icao24 == "abc123"
    assert state.source == "mock"


# ── OpenSky Source Tests ──────────────────────────────────────

@pytest.mark.asyncio
async def test_opensky_parsing():
    source = OpenSkySource()
    
    # Mock OpenSky raw response format
    # [icao24, callsign, origin_country, time_position, last_contact, longitude, latitude, baro_altitude, on_ground, velocity, true_track, vertical_rate, sensors, geo_altitude, squawk, spi, position_source]
    raw_state = [
        "800bba", "6E2187  ", "India", 1680000000, 1680000000, 77.1, 28.5, 9000.5, False, 250.0, 90.0, 0, None, 9200.0, "1234", False, 0
    ]
    
    parsed = source._parse_state_vector(raw_state)
    assert parsed.icao24 == "800bba"
    assert parsed.callsign == "6E2187"
    assert parsed.longitude == 77.1
    assert parsed.latitude == 28.5
    assert parsed.baro_altitude == 9000.5
    assert parsed.velocity == 250.0
    assert parsed.track == 90.0
    assert parsed.on_ground is False


# ── ADSB.lol Source Tests ─────────────────────────────────────

@pytest.mark.asyncio
async def test_adsb_lol_parsing():
    source = ADSBLolSource()
    
    # Mock ADSB.lol raw response format
    raw_ac = {
        "hex": "800bbb",
        "flight": "AI442   ",
        "lat": 28.6,
        "lon": 77.2,
        "alt_baro": 30000, # feet
        "gs": 400.0,       # knots
        "track": 180.0
    }
    
    parsed = source._parse_aircraft(raw_ac)
    assert parsed.icao24 == "800bbb"
    assert parsed.callsign == "AI442"
    assert parsed.latitude == 28.6
    assert parsed.longitude == 77.2
    assert parsed.baro_altitude == pytest.approx(9144.0, 0.1)  # 30k feet -> ~9144 meters
    assert parsed.velocity == pytest.approx(205.77, 0.1)       # 400 knots -> ~205.77 m/s
    assert parsed.track == 180.0


# ── Manager Tests ─────────────────────────────────────────────

@pytest.mark.asyncio
async def test_telemetry_manager_deduplication():
    manager = TelemetryManager(use_live=False)
    
    t1 = datetime(2025, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
    t2 = datetime(2025, 1, 1, 12, 0, 5, tzinfo=timezone.utc)
    
    states = [
        AircraftState(icao24="111111", callsign="OLD", latitude=0, longitude=0, timestamp=t1, source="a"),
        AircraftState(icao24="111111", callsign="NEW", latitude=0, longitude=0, timestamp=t2, source="b"),
        AircraftState(icao24="222222", callsign="OTHER", latitude=0, longitude=0, timestamp=t1, source="a"),
    ]
    
    deduped = manager._deduplicate(states)
    
    assert len(deduped) == 2
    icao_map = {s.icao24: s for s in deduped}
    
    assert icao_map["111111"].callsign == "NEW"
    assert icao_map["111111"].timestamp == t2
    assert icao_map["222222"].callsign == "OTHER"


@pytest.mark.asyncio
async def test_telemetry_manager_fallback(test_bounds):
    manager = TelemetryManager(use_live=False)
    
    # Only MockSource is active. Call fetch_live through manager.
    states = await manager.get_live(test_bounds)
    assert len(states) > 0
    assert all(s.source == "mock" for s in states)

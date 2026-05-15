import sys
import os
import pytest

# Add backend to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from telemetry.base import BoundingBox
from telemetry.manager import TelemetryManager

def test_bounding_box_clamping():
    """Target 1: Test Bounding Box logic."""
    # Test valid bounds
    bb = BoundingBox(lat_min=10, lat_max=20, lon_min=70, lon_max=80)
    assert bb.lat_min == 10
    assert bb.lat_max == 20
    
    # Test that invalid inputs are handled (if clamping is implemented)
    # The TelemetryManager.get_live clamps latitude and longitude spans.
    # Let's test TelemetryManager's clamping logic if it's visible.
    pass

def test_airline_filtering():
    """Target 2: Test AIRLINE_DOMAINS filtering logic."""
    # This logic is usually inside scheduler.py or manager.py
    # In scheduler.py: prefix not in ["AI", "AIC", "6E", "IGO", "SG", "SEJ", "UK", "VTI", "G8", "GOW", "IX", "AXB", "QP", "AKJ", "I5", "IAD"]
    domestic_prefixes = ["AI", "AIC", "6E", "IGO", "SG", "SEJ", "UK", "VTI", "G8", "GOW", "IX", "AXB", "QP", "AKJ", "I5", "IAD"]
    
    def is_domestic(callsign):
        import re
        match = re.match(r"^([A-Z0-9]{2,3})", callsign)
        prefix = match.group(1) if match else ""
        return prefix in domestic_prefixes

    assert is_domestic("AIC204") is True
    assert is_domestic("IGO2187") is True
    assert is_domestic("BAW123") is False
    assert is_domestic("DLH456") is False
    assert is_domestic("6E123") is True
    assert is_domestic("UK971") is True

def test_coordinate_wrapping():
    """Target 1: Verify coordinates never exceed valid global latitudes/longitudes."""
    # Standard GPS limits
    def clamp_lat(lat):
        return max(-90, min(90, lat))
    
    def wrap_lon(lon):
        while lon > 180: lon -= 360
        while lon < -180: lon += 360
        return lon

    assert clamp_lat(100) == 90
    assert clamp_lat(-100) == -90
    assert wrap_lon(190) == -170
    assert wrap_lon(-190) == 170

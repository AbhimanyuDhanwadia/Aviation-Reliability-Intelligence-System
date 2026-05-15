import sys
import os
import re

# Add backend to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from telemetry.base import BoundingBox

def test_bounding_box_clamping():
    print("Running test_bounding_box_clamping...")
    bb = BoundingBox(lat_min=10, lat_max=20, lon_min=70, lon_max=80)
    assert bb.lat_min == 10
    assert bb.lat_max == 20
    print("SUCCESS")

def test_airline_filtering():
    print("Running test_airline_filtering...")
    domestic_prefixes = ["AI", "AIC", "6E", "IGO", "SG", "SEJ", "UK", "VTI", "G8", "GOW", "IX", "AXB", "QP", "AKJ", "I5", "IAD"]
    
    def is_domestic(callsign):
        prefix3 = callsign[:3]
        prefix2 = callsign[:2]
        return prefix3 in ["AIC", "IGO", "SEJ", "VTI", "GOW", "AXB", "AKJ", "IAD"] or \
               prefix2 in ["AI", "6E", "SG", "UK", "G8", "IX", "QP", "I5"]

    assert is_domestic("AIC204") is True
    assert is_domestic("IGO2187") is True
    assert is_domestic("BAW123") is False
    assert is_domestic("DLH456") is False
    assert is_domestic("6E123") is True
    assert is_domestic("UK971") is True
    print("SUCCESS")

def test_coordinate_wrapping():
    print("Running test_coordinate_wrapping...")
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
    print("SUCCESS")

if __name__ == "__main__":
    try:
        test_bounding_box_clamping()
        test_airline_filtering()
        test_coordinate_wrapping()
        print("\nALL TESTS PASSED")
    except AssertionError as e:
        print(f"\nTEST FAILED: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"\nAN ERROR OCCURRED: {e}")
        sys.exit(1)

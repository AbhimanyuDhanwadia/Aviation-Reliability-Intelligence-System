import sys
import os
import re

# Add backend to sys.path
sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

# Import from main.py
# Note: we import them after adding to sys.path
from main import sanitize_flight_input, normalize_flight_number

def test_sanitize_logic():
    """Verify the regex-based sanitization layer."""
    print("Testing sanitize_flight_input...")
    assert sanitize_flight_input(" AI-2119 ") == "AI2119"
    assert sanitize_flight_input("6E_2187") == "6E2187"
    assert sanitize_flight_input(" 6E 2187 ") == "6E2187"
    assert sanitize_flight_input("aic-8jl") == "AIC8JL"
    assert sanitize_flight_input("!!!ai---204???") == "AI204"
    print("✅ sanitize_flight_input logic passed.")

def test_dirty_inputs():
    """
    Pass intentionally dirty inputs and verify they resolve 
    correctly via the sanitization layer + normalization.
    """
    print("Testing dirty inputs against normalization...")
    dirty_inputs = [
        (" AI-204 ", "AIC204"),
        ("6E_2187", "IGO2187"),
        ("aic-8jl", "AIC8JL"),
        ("UK 971", "VTI971"),
        ("  I5-502  ", "IAD502")
    ]
    
    for inp, expected_icao in dirty_inputs:
        sanitized = sanitize_flight_input(inp)
        icao, iata = normalize_flight_number(sanitized)
        assert icao == expected_icao, f"Expected {expected_icao} for {inp}, got {icao}"
        print(f"  {inp} → {sanitized} → {icao} (OK)")
    
    print("✅ Dirty inputs resolution passed.")

if __name__ == "__main__":
    try:
        test_sanitize_logic()
        test_dirty_inputs()
        print("\n🏆 ALL SANITIZATION TESTS PASSED!")
    except AssertionError as e:
        print(f"\n❌ TEST FAILED: {e}")
        sys.exit(1)
    except Exception as e:
        print(f"\n💥 ERROR DURING TESTING: {e}")
        sys.exit(1)

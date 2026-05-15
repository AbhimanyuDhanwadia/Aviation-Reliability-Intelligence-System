from FlightRadar24 import FlightRadar24API
import json

fr_api = FlightRadar24API()
try:
    print("Testing search for AI204...")
    results = fr_api.search("AI204")
    print(json.dumps(results, indent=2))
except Exception as e:
    print(f"Search failed: {e}")

try:
    print("\nTesting get_flights for AIC...")
    flights = fr_api.get_flights(airline="AIC")
    print(f"Found {len(flights)} AIC flights.")
except Exception as e:
    print(f"get_flights failed: {e}")

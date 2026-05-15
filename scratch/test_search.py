from FlightRadar24 import FlightRadar24API
import json

fr_api = FlightRadar24API()
results = fr_api.search("AKJ838M")
print(json.dumps(results, indent=2))

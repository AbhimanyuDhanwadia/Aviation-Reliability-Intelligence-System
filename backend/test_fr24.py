from FlightRadar24 import FlightRadar24API
fr_api = FlightRadar24API()
zones = fr_api.get_zones()
print(list(zones.keys()))

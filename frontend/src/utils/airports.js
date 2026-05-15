export const AIRPORT_COORDS = {
  // India Core
  "DEL": { lat: 28.5562, lng: 77.1000, name: "Indira Gandhi Int'l" },
  "BOM": { lat: 19.0896, lng: 72.8656, name: "Chhatrapati Shivaji" },
  "BLR": { lat: 13.1986, lng: 77.7066, name: "Kempegowda Int'l" },
  "MAA": { lat: 12.9941, lng: 80.1709, name: "Chennai Int'l" },
  "CCU": { lat: 22.6520, lng: 88.4467, name: "Netaji Subhas Chandra" },
  "HYD": { lat: 17.2403, lng: 78.4294, name: "Rajiv Gandhi Int'l" },
  
  // Europe (From Interaction Screenshot)
  "LHR": { lat: 51.4700, lng: -0.4543, name: "London Heathrow" },
  "CDG": { lat: 49.0097, lng: 2.5479, name: "Paris Charles de Gaulle" },
  "FRA": { lat: 50.0379, lng: 8.5622, name: "Frankfurt" },
  "AMS": { lat: 52.3105, lng: 4.7683, name: "Amsterdam Schiphol" },
  "MAD": { lat: 40.4839, lng: -3.5680, name: "Madrid Barajas" },
  "FCO": { lat: 41.8003, lng: 12.2388, name: "Rome Fiumicino" },
  "DXB": { lat: 25.2532, lng: 55.3657, name: "Dubai Int'l" },
  "JFK": { lat: 40.6413, lng: -73.7781, name: "New York JFK" },
  "SFO": { lat: 37.6213, lng: -122.3790, name: "San Francisco Int'l" }
};

// Simulated mock schedule lookup if backend live telemetry doesn't provide origin/dest
// This guarantees we always have an arc to draw for a given active callsign hash.
export function hashCallsignToRoute(callsign) {
  const codes = Object.keys(AIRPORT_COORDS);
  let hash = 0;
  for (let i = 0; i < (callsign || "UNK").length; i++) {
    hash = (hash << 5) - hash + (callsign || "UNK").charCodeAt(i);
    hash |= 0;
  }
  const fromIdx = Math.abs(hash) % codes.length;
  const toIdx = (Math.abs(hash) + 3) % codes.length;
  const dep = codes[fromIdx];
  const arr = codes[toIdx];
  return { 
    departure: dep, 
    arrival: arr,
    depCoords: AIRPORT_COORDS[dep],
    arrCoords: AIRPORT_COORDS[arr]
  };
}

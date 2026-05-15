import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Crosshair, Map as MapIcon, Pause, Plane, Play, RefreshCw, Search, X } from "lucide-react";
import { AIRPORT_COORDS, hashCallsignToRoute } from "../utils/airports";
import Map2DView from "../features/map/Map2DView";
import { DEFAULT_REGION, REGION_PRESETS } from "../features/map/constants";
import { useMapTelemetry } from "../features/map/useMapTelemetry";

class MapErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export default function LiveMapRebuilt() {
  const navigate = useNavigate();
  const [regionKey, setRegionKey] = useState(DEFAULT_REGION);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [timelinePlaying, setTimelinePlaying] = useState(false);

  const { aircraft, loading, error, lastUpdate, stats, refresh } = useMapTelemetry(regionKey);


  const flights = useMemo(() => {
    if (!searchQuery) return aircraft;
    const q = searchQuery.toLowerCase();
    return aircraft.filter((ac) =>
      (ac.callsign || "").toLowerCase().includes(q) || (ac.icao24 || "").toLowerCase().includes(q)
    );
  }, [aircraft, searchQuery]);

  const arcsData = useMemo(
    () =>
      flights
        .filter((ac) => ac.latitude && ac.longitude)
        .map((ac) => {
          const route = hashCallsignToRoute(ac.callsign);
          return {
            startLat: route.depCoords.lat,
            startLng: route.depCoords.lng,
            endLat: ac.latitude,
            endLng: ac.longitude,
            flight: ac,
          };
        }),
    [flights]
  );

  const pointsData = useMemo(
    () =>
      flights
        .filter((ac) => ac.latitude && ac.longitude)
        .map((ac) => ({ lat: ac.latitude, lng: ac.longitude, size: 0.05, color: "#00ff80", flight: ac })),
    [flights]
  );

  const onSelectFlight = (flight) => {
    setSelectedFlight(flight);
  };

  return (
    <div className="fixed inset-0 bg-[#030508] text-white font-body overflow-hidden z-0">
      <div className="absolute inset-0 z-[1]">
        <MapErrorBoundary 
          fallback={
            <Map2DView
              key={`fallback-${regionKey}`}
              center={REGION_PRESETS[regionKey].leaflet.center}
              zoom={REGION_PRESETS[regionKey].leaflet.zoom}
              pointsData={pointsData}
              arcsData={arcsData}
              onSelectFlight={onSelectFlight}
            />
          }
        >
          <Map2DView
            key={`2d-${regionKey}`}
            center={REGION_PRESETS[regionKey].leaflet.center}
            zoom={REGION_PRESETS[regionKey].leaflet.zoom}
            pointsData={pointsData}
            arcsData={arcsData}
            onSelectFlight={onSelectFlight}
          />
        </MapErrorBoundary>
      </div>

      <header className="absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-6 pt-5 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 w-96 px-4 py-2 rounded-xl border border-white/10 bg-white/5 backdrop-blur-xl">
          <Search className="w-4 h-4 text-white/60" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search callsign or ICAO24"
            className="bg-transparent flex-1 text-sm outline-none"
          />
          <button onClick={refresh}>
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-blue-300" : "text-white/60"}`} />
          </button>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {Object.keys(REGION_PRESETS).map((key) => (
            <button
              key={key}
              onClick={() => setRegionKey(key)}
              className={`px-3 py-1.5 rounded-lg text-xs uppercase tracking-wider border ${
                regionKey === key ? "bg-blue-500/30 border-blue-300/40" : "bg-white/5 border-white/10"
              }`}
            >
              {REGION_PRESETS[key].label}
            </button>
          ))}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 text-xs uppercase opacity-50">
            <MapIcon className="w-3.5 h-3.5" />
            2D
          </div>
        </div>
      </header>

      <div className="absolute top-24 left-6 z-40 w-[340px] bottom-8 rounded-2xl border border-white/10 bg-[#0f1623d9] backdrop-blur-xl overflow-hidden">
        <div className="p-4 border-b border-white/10 text-xs tracking-widest uppercase text-white/70">
          Flights ({Math.min(50, flights.length)}/{flights.length})
          {stats && (
            <div className="mt-2 text-[10px] text-white/60 normal-case tracking-normal">
              Feed status: {Number(stats?.last_30min || 0) > 0 ? "active" : "quiet"} ·
              {" "}recent positions: {stats?.last_30min ?? 0}
            </div>
          )}
          {error && <div className="mt-2 text-[10px] text-red-300 normal-case tracking-normal">{error}</div>}
        </div>
        <div className="overflow-y-auto h-[calc(100%-64px)] p-2 space-y-1">
          {flights.slice(0, 50).map((flight) => (
            <button
              key={flight.callsign || flight.icao24}
              onClick={() => onSelectFlight(flight)}
              className={`w-full text-left p-3 rounded-lg ${
                selectedFlight?.icao24 === flight.icao24 ? "bg-blue-900/40" : "hover:bg-white/10"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Plane className="w-3.5 h-3.5 text-blue-300 -rotate-45" />
                  <span className="text-xs font-semibold">{flight.callsign?.trim() || flight.icao24}</span>
                </div>
                <span className="text-[10px] text-blue-200">{Math.round((flight.velocity || 0) * 1.94384)} KT</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {selectedFlight && (
        <div className="absolute top-[30%] right-8 z-40 w-[300px] p-5 rounded-2xl border border-white/10 bg-[#0f1623d9] backdrop-blur-xl">
          <div className="flex justify-between">
            <h3 className="text-sm font-bold uppercase">{selectedFlight.callsign?.trim() || selectedFlight.icao24}</h3>
            <button onClick={() => setSelectedFlight(null)}>
              <X className="w-4 h-4 text-white/70" />
            </button>
          </div>
          <div className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-white/60">Speed</span><span>{Math.round((selectedFlight.velocity || 0) * 1.94384)} KT</span></div>
            <div className="flex justify-between"><span className="text-white/60">Altitude</span><span>{Math.round((selectedFlight.baro_altitude || 0) * 3.28084)} FT</span></div>
            <div className="flex justify-between"><span className="text-white/60">Track</span><span>{Math.round(selectedFlight.track || 0)}°</span></div>
          </div>
          <button
            onClick={() => navigate(`/flight/${selectedFlight.callsign?.trim()}`)}
            className="mt-4 w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-bold"
          >
            FULL REPORT
          </button>
        </div>
      )}

      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-40 w-full max-w-4xl px-8">
        <div className="rounded-2xl border border-white/10 bg-[#0f1623d9] backdrop-blur-xl px-4 py-3 flex items-center gap-3">
          <button onClick={() => setTimelinePlaying((v) => !v)} className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
            {timelinePlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
          </button>
          <div className="text-[10px] tracking-wider text-white/70">
            LIVE TELEMETRY: {lastUpdate ? new Date(lastUpdate).toUTCString() : "SYNCING DATA..."}
          </div>
        </div>
      </div>
    </div>
  );
}

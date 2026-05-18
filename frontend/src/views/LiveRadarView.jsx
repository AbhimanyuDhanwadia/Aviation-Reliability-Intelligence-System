/**
 * LiveRadarView.jsx — Live Radar exclusively using 2D MapLibre view
 *
 * • Exclusively uses 2D MapLibre view for performance and clarity.
 * • Country search and Region dropdown trigger camera movements.
 * • Strict 2D rendering with no 3D globe overhead.
 */
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { Search, RefreshCw, X, Plane, Clock, ChevronDown, Map } from 'lucide-react';
import { AIRPORT_COORDS, hashCallsignToRoute } from '../utils/airports';
import Map2DView from '../features/map/Map2DView';
import { useMapTelemetry } from '../features/map/useMapTelemetry';
import { COUNTRY_BOUNDS, REGION_BOUNDS, DEFAULT_BOUNDS } from '../utils/geoData';
import { API_BASE_URL } from '../config';

const COUNTRY_NAMES = Object.keys(COUNTRY_BOUNDS);
const REGION_NAMES  = Object.keys(REGION_BOUNDS);
const LS_KEY        = 'radar_recent_searches';
const MAX_RECENT    = 5;

/* ─── Helpers ───────────────────────────────────────────────────────────────── */


/* ─── Inject CSS once ──────────────────────────────────────────────────────── */
if (!document.getElementById('radar-geo-styles')) {
  const s = document.createElement('style');
  s.id = 'radar-geo-styles';
  s.textContent = `
    @keyframes spin { to { transform: rotate(360deg); } }
    @keyframes pulse { 0%,100%{ opacity:1; } 50%{ opacity:0.4; } }
    .rgeo-input:focus { border-color: rgba(147,197,253,0.5) !important; box-shadow: 0 0 0 3px rgba(59,130,246,0.15) !important; }
    .rgeo-dd { position:absolute; top:calc(100% + 6px); left:0; right:0; background:rgba(10,16,28,0.98);
      border:1px solid rgba(147,197,253,0.18); border-radius:14px; z-index:9999;
      overflow:hidden; backdrop-filter:blur(24px); box-shadow:0 16px 48px rgba(0,0,0,0.6); }
    .rgeo-item { width:100%; display:flex; align-items:center; gap:10px; padding:9px 14px;
      border:none; background:transparent; color:#dfe2eb; font-size:13px; font-family:'Space Grotesk',sans-serif;
      cursor:pointer; text-align:left; transition:background 0.15s; }
    .rgeo-item:hover { background:rgba(147,197,253,0.1); }
    .rgeo-item:first-child { border-radius:14px 14px 0 0; }
    .rgeo-item:last-child  { border-radius:0 0 14px 14px; }
    .rgeo-region-dd { position:absolute; top:calc(100% + 6px); right:0; min-width:200px;
      border:1px solid rgba(147,197,253,0.18); border-radius:14px; z-index:9999;
      overflow:hidden; backdrop-filter:blur(24px); box-shadow:0 16px 48px rgba(0,0,0,0.6); }
    .leaflet-popup-pane, .leaflet-tooltip-pane { z-index: 10000 !important; }
  `;
  document.head.appendChild(s);
}

/* ─── CountrySearch ─────────────────────────────────────────────────────────── */
function CountrySearch({ value, onChange, onSelect }) {
  const [open,   setOpen]   = useState(false);
  const [recent, setRecent] = useState(() => {
    try { return JSON.parse(localStorage.getItem(LS_KEY) || '[]'); } catch { return []; }
  });
  const ref = useRef(null);

  const filtered = useMemo(() => {
    if (!value.trim()) return [];
    const q = value.toLowerCase();
    return COUNTRY_NAMES.filter(n => n.toLowerCase().includes(q)).slice(0, 8);
  }, [value]);

  const showDropdown = open && (value.trim() === '' ? recent.length > 0 : filtered.length > 0);

  const addRecent = useCallback((name) => {
    setRecent(prev => {
      const next = [name, ...prev.filter(r => r !== name)].slice(0, MAX_RECENT);
      localStorage.setItem(LS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const handleSelect = useCallback((name) => {
    onChange(name);
    setOpen(false);
    addRecent(name);
    onSelect(COUNTRY_BOUNDS[name]);
  }, [onSelect, addRecent, onChange]);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const items    = value.trim() === '' ? recent : filtered;
  const isRecent = value.trim() === '';

  return (
    <div ref={ref} style={{ position: 'relative', width: 220 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 12,
        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
        backdropFilter: 'blur(20px)', transition: 'border-color 0.2s, box-shadow 0.2s' }}>
        <Search style={{ width: 13, height: 13, color: 'rgba(147,197,253,0.6)', flexShrink: 0 }} />
        <input
          className="rgeo-input"
          value={value}
          onChange={e => { onChange(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder="Search country…"
          style={{ background: 'transparent', border: 'none', outline: 'none', color: '#fff',
            fontSize: 12, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600, width: '100%' }}
        />
        {value && (
          <button onClick={() => { onChange(''); setOpen(true); }}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
            <X style={{ width: 11, height: 11, color: 'rgba(255,255,255,0.3)' }} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="rgeo-dd">
          {isRecent && (
            <div style={{ padding: '8px 14px 4px', fontSize: 9, color: 'rgba(147,197,253,0.4)',
              textTransform: 'uppercase', letterSpacing: '0.12em', fontFamily: 'Space Grotesk, sans-serif' }}>
              Recent
            </div>
          )}
          {items.map(name => (
            <button key={name} className="rgeo-item" onMouseDown={() => handleSelect(name)}>
              {isRecent && <Clock style={{ width: 11, height: 11, color: 'rgba(147,197,253,0.4)', flexShrink: 0 }} />}
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── RegionDropdown ────────────────────────────────────────────────────────── */
function RegionDropdown({ selected, onChange, onSelect }) {
  const [open,     setOpen]     = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = (name) => {
    onChange(name);
    setOpen(false);
    onSelect(REGION_BOUNDS[name]);
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button onClick={() => setOpen(v => !v)} style={{
        display: 'flex', alignItems: 'center', gap: 8, padding: '8px 14px', borderRadius: 12,
        background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.12)',
        color: '#fff', fontSize: 12, fontWeight: 700, fontFamily: 'Space Grotesk, sans-serif',
        cursor: 'pointer', backdropFilter: 'blur(20px)', whiteSpace: 'nowrap',
        transition: 'border-color 0.2s',
      }}>
        <Map style={{ width: 13, height: 13, color: 'rgba(147,197,253,0.6)' }} />
        {selected || 'Region'}
        <ChevronDown style={{ width: 11, height: 11, color: 'rgba(255,255,255,0.4)',
          transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {open && (
        <div className="rgeo-region-dd">
          {REGION_NAMES.map(name => (
            <button key={name} className="rgeo-item" style={{ fontWeight: selected === name ? 700 : 500 }}
              onMouseDown={() => handleSelect(name)}>
              {name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ─── Error boundary ────────────────────────────────────────────────────────── */
class MapErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { hasError: false }; }
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/* ─── Main component ────────────────────────────────────────────────────────── */
export default function LiveRadarView({ onTabChange }) {
  // cameraCommand drives the Map2DView camera (one-shot per timestamp)
  const [cameraCommand,  setCameraCommand]  = useState(null);
  const [visibleBounds,  setVisibleBounds]  = useState(DEFAULT_BOUNDS); // driven by map viewport
  const [searchQuery,    setSearchQuery]    = useState('');
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [countryQuery,   setCountryQuery]   = useState('India');
  const [regionSelection, setRegionSelection] = useState('');
  const [revealed,       setRevealed]       = useState(false);
  const [searchLoading,  setSearchLoading]  = useState(false);

  // Poll uses visibleBounds (live viewport) — not the static dropdown bounds
  const { aircraft, loading, error, lastUpdate, refresh } = useMapTelemetry(visibleBounds, countryQuery);

  /* ── Viewport change from Map2DView (moveend / zoomend, user-only) ──────── */
  const handleViewportChange = useCallback((flat) => {
    setVisibleBounds(flat); // flat is always a new array from Map2DView
  }, []);

  useEffect(() => { const t = setTimeout(() => setRevealed(true), 200); return () => clearTimeout(t); }, []);
  useEffect(() => { fetch('/india_district.geojson').then(r => r.json()).catch(() => {}); }, []);



  /* ── Bounds change: issue camera command + update telemetry country ──────── */
  const handleBoundsChange = useCallback((flat) => {
    // Timestamp makes every selection unique — the camera effect in Map2DView
    // depends only on this scalar, so it fires exactly once and never loops.
    setCameraCommand({ bounds: flat, timestamp: Date.now() });
    
    // Instantly update visible bounds to bypass the programatic camera guard
    // and force useMapTelemetry to query the new region immediately
    setVisibleBounds(flat);

    // Clear the active flight so the callsign lock resets
    setSelectedFlight(null);
  }, []);

  /* ─── Flight filter ─── */
  const flights = useMemo(() => {
    // We combine the local telemetry array with the globally searched flight if it exists
    let combined = [...aircraft];
    if (selectedFlight && selectedFlight.source === "FR24_DIRECT") {
       if (!combined.find(ac => ac.icao24 === selectedFlight.icao24 || ac.callsign === selectedFlight.callsign)) {
          combined.push(selectedFlight);
       }
    }

    // NOTE: The strict mathematical geographic cutoff was removed because it 
    // forced unnatural, rectangular edges on the flights data when viewing countries/regions.
    // We let the data naturally fade at the edges of the API bounding box.
    
    if (!searchQuery) return combined;
    const q = searchQuery.toLowerCase();
    return combined.filter(ac =>
      (ac.callsign || '').toLowerCase().includes(q) ||
      (ac.icao24  || '').toLowerCase().includes(q)
    );
  }, [aircraft, searchQuery, selectedFlight]);

  /* ─── Global Search ─── */
  const handleGlobalSearch = async () => {
    if (!searchQuery.trim()) return;
    setSearchLoading(true);
    try {
      const res = await fetch(`${API_BASE_URL}/flight/${encodeURIComponent(searchQuery.trim())}`);
      const data = await res.json();
      if (data && data.latitude && data.longitude) {
        // Mock a telemetry object so it renders like a live flight
        const searched = {
          ...data,
          icao24: data.icao24 || data.flight_number,
          callsign: data.flight_number,
          baro_altitude: data.altitude ? data.altitude / 3.28084 : 0, // convert ft back to m
          velocity: data.velocity ? data.velocity / 1.94384 : 0, // convert kt back to m/s
          source: "FR24_DIRECT"
        };
        setSelectedFlight(searched);
      }
    } catch (e) {
      console.error("Global search failed", e);
    } finally {
      setSearchLoading(false);
    }
  };



  /* ─── arcsData for 2D Leaflet (route line) ─── */
  const arcsData = useMemo(() => {
    if (!selectedFlight?.latitude || !selectedFlight?.longitude) return [];
    const route = hashCallsignToRoute(selectedFlight.callsign);
    return [{
      startLat: route.depCoords.lat,
      startLng: route.depCoords.lng,
      endLat:   selectedFlight.latitude,
      endLng:   selectedFlight.longitude,
      flight:   selectedFlight,
    }];
  }, [selectedFlight]);

  /* ─── Flight selection ─── */
  const onSelectFlight = useCallback((flight) => {
    setSelectedFlight(flight);
  }, []);

  /* ─── 2D map pointsData (old format) ─── */
  const leafletPointsData = useMemo(() =>
    flights
      .filter(ac => ac.latitude && ac.longitude)
      .map(ac => ({ lat: ac.latitude, lng: ac.longitude, size: 0.05, color: '#00ff80', flight: ac })),
  [flights]);

  const fallback2D = (
    <Map2DView
      cameraCommand={cameraCommand}
      pointsData={leafletPointsData}
      arcsData={arcsData}
      onSelectFlight={onSelectFlight}
      selectedFlight={selectedFlight}
      onViewportChange={handleViewportChange}
    />
  );

  const hudStyle = {
    opacity:   revealed ? 1 : 0,
    transform: revealed ? 'translateY(0)' : 'translateY(-12px)',
    transition: 'opacity 0.5s ease, transform 0.5s ease',
    pointerEvents: 'auto',
  };

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#030508', color: '#fff', overflow: 'hidden', zIndex: 0 }}>
      {/* ── Map layer ── */}
      <div style={{ position: 'absolute', inset: 0, zIndex: 1 }}>
        <MapErrorBoundary fallback={fallback2D}>
          {fallback2D}
        </MapErrorBoundary>
      </div>

      {/* ── Flight list sidebar ── */}
      <div style={{ position: 'absolute', top: 120, left: 24, zIndex: 40, width: 320, bottom: 32,
        borderRadius: 24, border: '1px solid rgba(255,255,255,0.1)',
        background: 'rgba(15,22,35,0.85)', backdropFilter: 'blur(20px)', overflow: 'hidden', ...hudStyle }}>
        <div style={{ padding: '16px', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 12,
            background: 'rgba(0,0,0,0.2)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <Search style={{ width: 14, height: 14, color: 'rgba(255,255,255,0.4)', flexShrink: 0 }} />
            <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} 
              onKeyDown={e => { if (e.key === 'Enter') handleGlobalSearch(); }}
              placeholder="Search global callsign..."
              style={{ background: 'transparent', flex: 1, fontSize: 13, outline: 'none', border: 'none',
                color: '#fff', fontFamily: 'Inter, sans-serif', width: '100%' }} />
            <button onClick={handleGlobalSearch} style={{ background: 'rgba(147,197,253,0.1)', border: '1px solid rgba(147,197,253,0.3)', borderRadius: 6, cursor: 'pointer', padding: '4px 8px', color: '#93c5fd', fontSize: 10, fontWeight: 700 }}>
              {searchLoading ? '...' : 'SEARCH'}
            </button>
            <button onClick={refresh} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex' }}>
              <RefreshCw style={{ width: 13, height: 13, color: loading ? '#93c5fd' : 'rgba(255,255,255,0.3)',
                animation: loading ? 'spin 1s linear infinite' : 'none' }} />
            </button>
          </div>
        </div>

        <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.08)', fontSize: 10,
          textTransform: 'uppercase', letterSpacing: '0.1em', color: 'rgba(255,255,255,0.5)',
          fontFamily: 'Space Grotesk, sans-serif', display: 'flex', justifyContent: 'space-between' }}>
          <span>Flights ({Math.min(50, flights.length)}/{flights.length})</span>
          <span style={{ fontSize: 9, opacity: 0.7 }}>Active: {flights.length}</span>
        </div>

        <div style={{ overflowY: 'auto', height: 'calc(100% - 110px)', padding: '8px' }}>
          {error && <div style={{ padding: 12, fontSize: 11, color: '#fca5a5' }}>{error}</div>}
          {flights.slice(0, 50).map(flight => (
            <button key={flight.callsign || flight.icao24} onClick={() => onSelectFlight(flight)} style={{
              width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 12, border: 'none',
              cursor: 'pointer', marginBottom: 4, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: selectedFlight?.icao24 === flight.icao24 ? 'rgba(59,130,246,0.25)' : 'transparent',
              transition: 'all 0.2s ease',
            }}
            onMouseEnter={e => { if (selectedFlight?.icao24 !== flight.icao24) e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; }}
            onMouseLeave={e => { if (selectedFlight?.icao24 !== flight.icao24) e.currentTarget.style.background = 'transparent'; }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Plane style={{ width: 14, height: 14, color: '#93c5fd', transform: 'rotate(-45deg)' }} />
                <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', fontFamily: 'Space Grotesk, sans-serif' }}>
                  {flight.callsign?.trim() || flight.icao24}
                </span>
              </div>
              <span style={{ fontSize: 10, color: 'rgba(147,197,253,0.7)', fontFamily: 'JetBrains Mono, monospace' }}>
                {Math.round((flight.velocity || 0) * 1.94384)} KT
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* ── Top HUD: Country Search + Region Dropdown ── */}
      <header style={{ position: 'absolute', top: 120, left: 0, right: 0, zIndex: 50,
        display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
        padding: '0 24px', pointerEvents: 'none' }}>
        <div style={{ ...hudStyle, display: 'flex', alignItems: 'center', gap: 8 }}>
          <CountrySearch 
            value={countryQuery} 
            onChange={(val) => { setCountryQuery(val); }} 
            onSelect={(bounds) => { setRegionSelection(''); setSearchQuery(''); handleBoundsChange(bounds); }} 
          />
          <RegionDropdown 
            selected={regionSelection} 
            onChange={(val) => { setRegionSelection(val); }} 
            onSelect={(bounds) => { setCountryQuery(''); setSearchQuery(''); handleBoundsChange(bounds); }} 
          />
        </div>
      </header>

      {/* ── Selected flight detail panel ── */}
      {selectedFlight && (
        <div style={{ position: 'absolute', top: '30%', right: 32, zIndex: 60, width: 290,
          padding: 22, borderRadius: 20, border: '1px solid rgba(255,255,255,0.1)',
          background: 'rgba(15,22,35,0.9)', backdropFilter: 'blur(20px)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
            <div>
              <h3 style={{ fontSize: 14, fontWeight: 800, fontFamily: 'Space Grotesk, sans-serif', textTransform: 'uppercase' }}>
                {selectedFlight.callsign?.trim() || selectedFlight.icao24}
              </h3>
              <div style={{ fontSize: 10, color: '#4ade80', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginTop: 2 }}>
                {selectedFlight.source || 'LIVE'} Telemetry
              </div>
            </div>
            <button onClick={() => setSelectedFlight(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'rgba(255,255,255,0.5)' }}>
              <X style={{ width: 16, height: 16 }} />
            </button>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20,
            padding: '12px 0', borderTop: '1px solid rgba(255,255,255,0.05)', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#dfe2eb', fontFamily: 'Space Grotesk' }}>{selectedFlight.departure_airport || 'N/A'}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase' }}>Origin</div>
            </div>
            <Plane style={{ width: 14, height: 14, color: 'rgba(183,196,255,0.4)', transform: 'rotate(90deg)' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#dfe2eb', fontFamily: 'Space Grotesk' }}>{selectedFlight.arrival_airport || 'N/A'}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.4)', textTransform: 'uppercase' }}>Dest</div>
            </div>
          </div>

          {[
            { label: 'Speed',    value: `${Math.round((selectedFlight.velocity || 0) * 1.94384)} KT` },
            { label: 'Altitude', value: `${Math.round((selectedFlight.baro_altitude || 0) * 3.28084)} FT` },
            { label: 'Track',    value: `${Math.round(selectedFlight.track || 0)}°` },
            { label: 'Aircraft', value: selectedFlight.aircraft_type || 'B738' },
          ].map(({ label, value }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: 12 }}>
              <span style={{ color: 'rgba(255,255,255,0.5)' }}>{label}</span>
              <span style={{ fontFamily: 'JetBrains Mono, monospace', color: '#b7c4ff' }}>{value}</span>
            </div>
          ))}

          <button onClick={() => onTabChange('track', selectedFlight.callsign?.trim())} style={{
            marginTop: 12, width: '100%', padding: '10px', borderRadius: 10, cursor: 'pointer', border: 'none',
            background: 'linear-gradient(135deg, #b7c4ff, #0052ff)', color: '#001452',
            fontSize: 11, fontWeight: 800, fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '0.08em', textTransform: 'uppercase',
          }}>
            Full Intelligence Report
          </button>
        </div>
      )}

      {/* ── Live status bar ── */}
      <div style={{ position: 'absolute', bottom: 32, left: '50%', transform: 'translateX(-50%)',
        zIndex: 40, maxWidth: 640, width: 'calc(100% - 400px)', ...hudStyle, transitionDelay: '0.2s' }}>
        <div style={{ borderRadius: 16, border: '1px solid rgba(255,255,255,0.1)',
          background: 'rgba(15,22,35,0.85)', backdropFilter: 'blur(20px)',
          padding: '12px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 7, height: 7, borderRadius: '50%', background: '#4ade80',
            boxShadow: '0 0 8px #4ade80', animation: 'pulse 2s infinite', flexShrink: 0 }} />
          <span style={{ fontSize: 10, letterSpacing: '0.12em', textTransform: 'uppercase',
            color: 'rgba(255,255,255,0.6)', fontFamily: 'Space Grotesk, sans-serif' }}>
            LIVE · {lastUpdate ? new Date(lastUpdate).toUTCString() : 'SYNCING…'}
          </span>
          <span style={{ marginLeft: 'auto', fontSize: 10, color: 'rgba(76,173,255,0.5)',
            fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700 }}>
            2D MAP
          </span>
        </div>
      </div>
    </div>
  );
}

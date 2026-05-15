import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import Globe from 'react-globe.gl';
import {
  Search, RefreshCw, Plane, History, Maximize2, Crosshair, 
  Map as MapIcon, LayoutDashboard, Bell, Play, Pause, X, CheckCircle2, Clock, AlertTriangle
} from 'lucide-react';

import { AIRPORT_COORDS, hashCallsignToRoute } from '../utils/airports';

const API_BASE = 'http://localhost:8000';

// High-res Dark Earth Map Textures CDNs (standard react-globe.gl assets)
const EARTH_TEXTURE = '//unpkg.com/three-globe/example/img/earth-dark.jpg';
const EARTH_TOPOLOGY = '//unpkg.com/three-globe/example/img/earth-topology.png';

// ── Main UI Component ────────────────────────────────────────────────────────
export default function LiveMap() {
  const navigate = useNavigate();
  const globeRef = useRef();

  // Data States
  const [aircraft, setAircraft] = useState([]);
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState(null);

  // UI States
  const [searchQuery, setSearchQuery] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(true);
  const [timelinePlaying, setTimelinePlaying] = useState(false);

  // 1. Fetch Live Telemetry
  const fetchTelemetry = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const { data } = await axios.get(`${API_BASE}/telemetry/live`, { timeout: 8000 });
      setAircraft(data.aircraft || []);
      setLastUpdate(new Date().toISOString());
    } catch (e) {
      console.error('Failed to fetch telemetry', e);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTelemetry(false);
    const id = setInterval(() => fetchTelemetry(true), 10000); // 10s tick
    return () => clearInterval(id);
  }, [fetchTelemetry]);

  // Center Globe on Europe initially (as per Stitch Image)
  useEffect(() => {
    if (globeRef.current) {
      // Focus Europe: LHR roughly
      globeRef.current.pointOfView({ lat: 48, lng: 5, altitude: 1.2 }, 2000);
      globeRef.current.controls().autoRotate = true;
      globeRef.current.controls().autoRotateSpeed = 0.3;
    }
  }, []);

  // 2. Compute 3D Map Data
  // -> Generate Arcs from Airport Origins to Current Live Lat/Lng
  const arcsData = useMemo(() => {
    return aircraft.filter(ac => ac.latitude && ac.longitude).map(ac => {
      const route = hashCallsignToRoute(ac.callsign);
      return {
        startLat: route.depCoords.lat,
        startLng: route.depCoords.lng,
        endLat: ac.latitude,
        endLng: ac.longitude,
        color: ['rgba(64, 255, 122, 0.1)', 'rgba(64, 255, 122, 1)'], // Green Neon Fade
        flight: ac
      };
    });
  }, [aircraft]);

  // -> Generate Points (Live Aircraft current pos)
  const pointsData = useMemo(() => {
    return aircraft.filter(ac => ac.latitude && ac.longitude).map(ac => ({
      lat: ac.latitude,
      lng: ac.longitude,
      size: 0.05,
      color: '#40ff7a', // Neon green
      flight: ac
    }));
  }, [aircraft]);

  // -> Generate HTML Labels for Hubs (LHR, CDG etc as per design)
  const htmlElementsData = useMemo(() => {
    return Object.entries(AIRPORT_COORDS)
      // Only picking the European ones to match the screenshot density strictly
      .filter(([code]) => ['LHR','CDG','FRA','AMS','MAD','FCO'].includes(code))
      .map(([code, coords]) => ({
        lat: coords.lat,
        lng: coords.lng,
        name: coords.name,
        code
      }));
  }, []);

  // Priority Alerts Mock Data matching the Interaction UI state exactly
  const priorityAlerts = [
    { id: 1, text: "BA245 LHR-JFK: On Time", status: "success" },
    { id: 2, text: "AF123 CDG-DXB: Delayed", status: "warning" },
    { id: 3, text: "LH400 FRA-SFO: Diverted", status: "error" }
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="bg-[#030508] text-white font-body h-screen w-screen overflow-hidden relative select-none">
      
      {/* ── 3D WEBGL GLOBE ── */}
      <div className="absolute inset-0 cursor-move">
        <Globe
          ref={globeRef}
          globeImageUrl={EARTH_TEXTURE}
          bumpImageUrl={EARTH_TOPOLOGY}
          backgroundColor="rgba(0,0,0,0)" // Transparent to show CSS space bg
          
          // Arcs Configuration
          arcsData={arcsData}
          arcColor="color"
          arcDashLength={0.4}
          arcDashGap={2}
          arcDashInitialGap={() => Math.random() * 5}
          arcDashAnimateTime={2000} // flowing particles
          arcStroke={0.5}
          
          // Points (Live Planes) Configuration
          pointsData={pointsData}
          pointColor="color"
          pointAltitude={0.01}
          pointRadius="size"
          pointsMerge={true}
          
          // HTML DOM Labels for Airports
          htmlElementsData={htmlElementsData}
          htmlElement={d => {
            const el = document.createElement('div');
            el.innerHTML = `
              <div style="font-family: 'Inter', sans-serif; display: flex; flex-direction: column; align-items: center; pointer-events: none;">
                <div style="width: 8px; height: 8px; border-radius: 50%; background: #fff; box-shadow: 0 0 15px 4px rgba(64,255,122,0.8);"></div>
                <div style="margin-top: 4px; padding: 2px 6px; background: rgba(0,0,0,0.6); border: 1px solid rgba(255,255,255,0.2); border-radius: 4px; font-size: 10px; font-weight: bold; white-space: nowrap; backdrop-filter: blur(4px);">
                  ${d.code}<br/><span style="font-size: 8px; font-weight: 500; opacity: 0.8;">(${d.name})</span>
                </div>
              </div>
            `;
            return el;
          }}
          htmlAltitude={0.02}
          
          onPointClick={(pt) => {
            setSelectedFlight(pt.flight);
            globeRef.current.controls().autoRotate = false;
            globeRef.current.pointOfView({ lat: pt.lat, lng: pt.lng, altitude: 0.8 }, 1000);
          }}
          onArcClick={(arc) => {
            setSelectedFlight(arc.flight);
          }}
        />
      </div>

      {/* ── AMBIENT GLOW OVERLAYS ── */}
      <div className="absolute inset-0 pointer-events-none" style={{ background: 'radial-gradient(circle at 50% 50%, transparent 40%, #030508 100%)' }} />

      {/* ── TOP HEADER ── */}
      <header className="absolute top-0 left-0 right-0 z-50 flex items-center justify-between px-6 pt-5 pointer-events-none">
        {/* Search Bar */}
        <div className="pointer-events-auto flex items-center gap-3 w-80 px-4 py-2.5 rounded-xl border transition-all shadow-2xl"
             style={{ background:'rgba(25, 33, 50, 0.45)', backdropFilter:'blur(20px)', borderColor:'rgba(255,255,255,0.1)' }}>
          <Search className="w-4 h-4 text-white/50" />
          <input
            className="flex-1 bg-transparent text-sm text-white placeholder:text-white/40 outline-none"
            placeholder="Search for Airport, Flight, or Route..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
          <button className="text-white/50 hover:text-white transition-colors">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-primary' : ''}`} />
          </button>
        </div>

        {/* Center Nav tabs */}
        <div className="pointer-events-auto flex items-center gap-10 absolute left-1/2 -translate-x-1/2 top-4">
          <button onClick={() => navigate('/dashboard')} className="text-sm font-medium text-white/60 hover:text-white transition-colors">Dashboard</button>
          <div className="relative group">
            <button className="text-sm font-bold text-white tracking-wide">Network Map</button>
            <div className="absolute -bottom-2 left-0 right-0 h-0.5 bg-blue-400 rounded-full shadow-[0_0_10px_rgba(96,165,250,0.8)]" />
          </div>
          <button onClick={() => navigate('/analytics')} className="text-sm font-medium text-white/60 hover:text-white transition-colors">Reports</button>
          <button className="text-sm font-medium text-white/60 hover:text-white transition-colors">Settings</button>
        </div>

        <div className="w-80" /> {/* Spacer for centering */}
      </header>

      {/* ── LEFT: PRIORITY ALERTS DRAWER ── */}
      <div className={`absolute top-24 left-6 z-40 w-[320px] transition-all duration-500 ease-out ${alertsOpen ? 'translate-x-0 opacity-100' : '-translate-x-8 opacity-0 pointer-events-none'}`}>
        <div className="p-4 rounded-2xl shadow-2xl border"
             style={{ background: 'linear-gradient(145deg, rgba(20,28,45,0.7) 0%, rgba(10,15,25,0.85) 100%)', backdropFilter: 'blur(30px)', borderColor: 'rgba(96, 165, 250, 0.2)' }}>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-headline font-bold text-sm tracking-wide text-white">Priority Alerts</h3>
            <button onClick={() => setAlertsOpen(false)} className="text-white/50 hover:text-white"><X className="w-4 h-4" /></button>
          </div>
          <div className="space-y-2.5">
            {priorityAlerts.map(alert => (
              <div key={alert.id} className="flex items-center justify-between px-3 py-3 rounded-xl border transition-all hover:bg-white/5 cursor-pointer"
                   style={{ 
                     borderColor: alert.status === 'success' ? 'rgba(74,222,128,0.2)' : alert.status === 'warning' ? 'rgba(250,204,21,0.2)' : 'rgba(248,113,113,0.2)',
                     background: alert.status === 'success' ? 'linear-gradient(90deg, rgba(74,222,128,0.05) 0%, transparent 100%)' :
                                 alert.status === 'warning' ? 'linear-gradient(90deg, rgba(250,204,21,0.05) 0%, transparent 100%)' :
                                 'linear-gradient(90deg, rgba(248,113,113,0.08) 0%, transparent 100%)'
                   }}>
                <span className="text-xs font-semibold tracking-wide text-white/90">{alert.text}</span>
                {alert.status === 'success' && <CheckCircle2 className="w-4 h-4 text-green-400 shrink-0" />}
                {alert.status === 'warning' && <Clock className="w-4 h-4 text-yellow-400 shrink-0" />}
                {alert.status === 'error' && <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />}
              </div>
            ))}
          </div>
          <p className="text-[10px] text-white/40 mt-4 text-center">Live feed from ML Harvester Engine</p>
        </div>
      </div>
      
      {!alertsOpen && (
        <button onClick={() => setAlertsOpen(true)} className="absolute top-24 left-6 z-40 p-3 rounded-xl border border-white/10 bg-black/40 backdrop-blur-md hover:bg-white/10 transition-all shadow-xl">
          <Bell className="w-5 h-5 text-white/70" />
        </button>
      )}

      {/* ── RIGHT: INFO CARD (Only shown when flight selected) ── */}
      {selectedFlight && (
        <div className="absolute top-1/3 right-8 z-40 w-[280px] animate-fade-in">
          <div className="p-5 rounded-2xl shadow-2xl border"
               style={{ background: 'rgba(15,22,35,0.85)', backdropFilter: 'blur(30px)', borderColor: 'rgba(255,255,255,0.1)' }}>
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-headline font-bold text-sm tracking-widest text-white uppercase">{selectedFlight.callsign?.trim() || selectedFlight.icao24}</h3>
                <p className="text-[10px] text-blue-300 font-mono mt-1">ALT: {Math.round((selectedFlight.baro_altitude || 0) * 3.28084)} FT</p>
              </div>
              <button onClick={() => setSelectedFlight(null)} className="text-white/40 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            
            <div className="space-y-2 text-xs">
              <div className="flex justify-between border-b border-white/5 pb-2">
                <span className="text-white/50">Ground Speed</span>
                <span className="font-mono">{Math.round((selectedFlight.velocity || 0) * 1.94384)} KTS</span>
              </div>
              <div className="flex justify-between border-b border-white/5 pb-2 pt-1">
                <span className="text-white/50">Vertical Rate</span>
                <span className="font-mono">{selectedFlight.vertical_rate || 0} m/s</span>
              </div>
              <div className="flex justify-between pb-1 pt-1">
                <span className="text-white/50">True Track</span>
                <span className="font-mono">{Math.round(selectedFlight.track || 0)}°</span>
              </div>
            </div>

            <button
              onClick={() => navigate(`/flight/${selectedFlight.callsign?.trim()}`)}
              className="mt-5 w-full py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs font-bold tracking-wider transition-colors shadow-[0_0_15px_rgba(37,99,235,0.4)]"
            >
              FULL REPORT
            </button>
          </div>
        </div>
      )}

      {/* ── RIGHT: MAP CONTROLS ── */}
      <div className="absolute bottom-32 right-8 z-40 flex flex-col gap-2">
        <div className="flex flex-col rounded-xl overflow-hidden border border-white/10 shadow-2xl" style={{ background:'rgba(15,22,35,0.8)', backdropFilter:'blur(20px)' }}>
          <button className="p-3 hover:bg-white/10 transition-colors text-white/70" onClick={() => globeRef.current && globeRef.current.pointOfView({ altitude: 1 }, 1000)}>+</button>
          <div className="h-px bg-white/10 w-full" />
          <button className="p-3 hover:bg-white/10 transition-colors text-white/70" onClick={() => globeRef.current && globeRef.current.pointOfView({ altitude: 2.5 }, 1000)}>-</button>
        </div>
        <button className="p-3 rounded-xl border border-white/10 shadow-2xl hover:bg-white/10 transition-colors text-white/70 mt-2" 
                style={{ background:'rgba(15,22,35,0.8)', backdropFilter:'blur(20px)' }}
                onClick={() => {
                  if (globeRef.current) {
                    globeRef.current.pointOfView({ lat: 48, lng: 5, altitude: 1.2 }, 2000);
                    globeRef.current.controls().autoRotate = true;
                  }
                }}>
          <Crosshair className="w-5 h-5" />
        </button>
      </div>

      {/* ── BOTTOM: TIMELINE SLIDER ── */}
      <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-40 w-full max-w-4xl px-8">
        <div className="w-full rounded-2xl border flex items-center gap-4 px-4 py-3 shadow-[0_20px_40px_rgba(0,0,0,0.6)]"
             style={{ background: 'linear-gradient(180deg, rgba(20,28,45,0.85) 0%, rgba(10,15,25,0.95) 100%)', backdropFilter: 'blur(40px)', borderColor: 'rgba(255,255,255,0.08)' }}>
          <button 
            onClick={() => setTimelinePlaying(!timelinePlaying)}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors border border-white/10"
          >
            {timelinePlaying ? <Pause className="w-3.5 h-3.5 text-white/90" fill="currentColor" /> : <Play className="w-3.5 h-3.5 text-white/90 ml-0.5" fill="currentColor" />}
          </button>
          
          <div className="flex-1 flex flex-col justify-center relative pt-3 pb-2">
            <input 
              type="range" 
              min="0" max="100" defaultValue="45"
              className="w-full h-1 bg-white/20 rounded-lg appearance-none cursor-pointer outline-none slider-thumb-blue"
            />
            {/* Custom static design element for the timeline label centered on the track */}
            <div className="absolute -top-1 left-1/2 -translate-x-1/2 text-[9px] font-bold tracking-[0.2em] text-white/50 whitespace-nowrap">
              LIVE TELEMETRY: {lastUpdate ? new Date(lastUpdate).toUTCString() : "SYNCING DATA..."}
            </div>
          </div>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .slider-thumb-blue::-webkit-slider-thumb {
          appearance: none; width: 14px; height: 14px; border-radius: 50%;
          background: #60a5fa; box-shadow: 0 0 10px 2px rgba(96,165,250,0.6);
        }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: translateY(0); } }
        .animate-fade-in { animation: fadeIn 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}} />

    </div>
  );
}

/**
 * TrackFlightView.jsx — Core intelligence dashboard with magnetic search bar,
 * GSAP-style counter animations (pure rAF), AI forecast, and delay timeline.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import axios from 'axios';
import {
  Search, Loader2, Plane, AlertTriangle, BrainCircuit, BarChart3,
  Clock, Radio, Activity, RefreshCw, Map as MapIcon, ShieldCheck,
} from 'lucide-react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

// Animate a numeric value from 0 → target using rAF
function useAnimatedCount(target, trigger, duration = 900) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!trigger || target == null || isNaN(Number(target))) return;
    const end = Number(target);
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(ease * end));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [target, trigger, duration]);
  return val;
}

function StatCard({ label, value, unit, icon: Icon, accent = '#b7c4ff', animated, trigger }) {
  const animVal = useAnimatedCount(animated ? value : 0, trigger);
  const display = animated ? animVal : value;
  return (
    <div style={{ background: 'rgba(16,21,32,0.7)', backdropFilter: 'blur(16px)', borderRadius: 16, padding: '18px 20px', border: `1px solid ${accent}18`, transition: 'border-color 0.3s' }}
      onMouseEnter={e => e.currentTarget.style.borderColor = `${accent}35`}
      onMouseLeave={e => e.currentTarget.style.borderColor = `${accent}18`}>
      {Icon && <Icon style={{ width: 18, height: 18, color: accent, marginBottom: 10 }} strokeWidth={1.5} />}
      <div style={{ fontSize: 10, color: 'rgba(141,144,162,0.6)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 4, fontFamily: 'Space Grotesk, sans-serif' }}>{label}</div>
      <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#dfe2eb', fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
        {display ?? '—'}
        {unit && <span style={{ fontSize: '0.7rem', fontWeight: 400, color: 'rgba(141,144,162,0.5)', marginLeft: 4 }}>{unit}</span>}
      </div>
    </div>
  );
}

const VALID_RE = /^(AI|AIC|6E|IGO|SG|SEJ|UK|VTI|G8|GOW|IX|AXB|QP|AKJ|I5|IAD)[-\s]?\d{1,5}$/i;
const QUICK_PICKS = [
  { fn: 'AI-204',  name: 'Air India',  color: '#b7c4ff' },
  { fn: '6E-2187', name: 'IndiGo',    color: '#ffb77d' },
  { fn: 'SG-151',  name: 'SpiceJet',  color: '#ffb4aa' },
  { fn: 'UK-971',  name: 'Vistara',   color: '#b7c4ff' },
];

// ── Flight number normalizer (mirrors backend logic) ──────────────────
const AIRLINE_MAP = [
  { iata: '6E', icao: 'IGO', fuzzy: ['IG', 'IN', 'IGO'] },
  { iata: 'AI', icao: 'AIC', fuzzy: ['AIC', 'AIN'] },
  { iata: 'SG', icao: 'SEJ', fuzzy: ['SEJ', 'SPJ'] },
  { iata: 'UK', icao: 'VTI', fuzzy: ['VTI', 'VST'] },
  { iata: 'G8', icao: 'GOW', fuzzy: ['GOW', 'GOF'] },
  { iata: 'QP', icao: 'AKJ', fuzzy: ['AKJ', 'AKS'] },
  { iata: 'I5', icao: 'IAD', fuzzy: ['IAD'] },
  { iata: 'IX', icao: 'AXB', fuzzy: ['AXB', 'AIX'] },
];

function normalizeFlightInput(raw) {
  // Returns { canonical: 'IGO2187', iata: '6E', hint: '6E-2187' } or null
  const token = raw.toUpperCase().replace(/[-\s]+/g, '');

  // Try IATA (2-char)
  for (const a of AIRLINE_MAP) {
    if (token.startsWith(a.iata)) {
      const num = token.slice(a.iata.length);
      if (/^\d+$/.test(num)) return { canonical: a.icao + num, iata: a.iata, hint: `${a.iata}-${num}` };
    }
  }
  // Try ICAO (3-char)
  for (const a of AIRLINE_MAP) {
    if (token.startsWith(a.icao)) {
      const num = token.slice(a.icao.length);
      if (/^\d+$/.test(num)) return { canonical: a.icao + num, iata: a.iata, hint: `${a.iata}-${num}` };
    }
  }
  // Fuzzy: 3-char prefix then 2-char
  for (const len of [3, 2]) {
    const prefix = token.slice(0, len);
    for (const a of AIRLINE_MAP) {
      if (a.fuzzy.includes(prefix)) {
        const num = token.slice(len);
        if (/^\d+$/.test(num)) return { canonical: a.icao + num, iata: a.iata, hint: `${a.iata}-${num}` };
      }
    }
  }
  return null;
}


export default function TrackFlightView({ initialFlight, onTabChange }) {
  const [flightNumber, setFlightNumber]   = useState(initialFlight || '');
  const [latestData, setLatestData]       = useState(null);
  const [historyData, setHistoryData]     = useState([]);
  const [predictionData, setPredictionData] = useState(null);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState('');
  const [dataLoaded, setDataLoaded]       = useState(false);
  const flightRef = useRef('');

  // Magnetic search bar
  const searchBarRef = useRef(null);
  const onSearchBarMouseMove = useCallback((e) => {
    if (!searchBarRef.current) return;
    const r = searchBarRef.current.getBoundingClientRect();
    const dx = ((e.clientX - r.left) / r.width - 0.5) * 8;
    const dy = ((e.clientY - r.top)  / r.height - 0.5) * 6;
    searchBarRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
    searchBarRef.current.style.transition = 'transform 0.12s ease-out';
  }, []);
  const onSearchBarMouseLeave = useCallback(() => {
    if (!searchBarRef.current) return;
    searchBarRef.current.style.transform = 'translate(0, 0)';
    searchBarRef.current.style.transition = 'transform 0.5s cubic-bezier(0.34,1.56,0.64,1)';
  }, []);

  // ── Live format hint — amber suggestion for fuzzy-matched Indian airlines ──
  // We NEVER block submission; any callsign is valid and passed to the backend.
  const trimmed = flightNumber.trim();
  const parsed  = trimmed.length >= 3 ? normalizeFlightInput(trimmed) : null;
  const rawNorm = trimmed.toUpperCase().replace(/[-\s]+/g, '');
  // Show amber "Did you mean?" only when the input is a recognisable Indian
  // airline in a non-canonical format (e.g. "IG5-041" → "6E-041")
  const formatHint = parsed && parsed.hint.replace('-', '') !== rawNorm ? parsed.hint : null;

  const fetchFlight = useCallback(async (fn, silent = false) => {
    if (!fn) return;
    if (!silent) { setLoading(true); setError(''); setLatestData(null); setHistoryData([]); setPredictionData(null); setDataLoaded(false); }
    try {
      const res = await axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}`);
      setLatestData(res.data);
      // History + prediction are best-effort — 404 is normal for new flights
      const [histRes, predRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}/history`),
        axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}/predict`),
      ]);
      if (histRes.status === 'fulfilled') setHistoryData(histRes.value.data.history || []);
      if (predRes.status === 'fulfilled') setPredictionData(predRes.value.data);
      setDataLoaded(true);
    } catch (err) {
      if (!silent) {
        if (err.response?.status === 404) setError('Flight not found in database yet. It may not have flown in our collection window.');
        else setError(err.response?.data?.detail || 'Backend unreachable — ensure uvicorn is running on :8000');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  // Auto-search if initialFlight passed (from Overview or Radar)
  useEffect(() => {
    if (initialFlight) {
      setFlightNumber(initialFlight);
      flightRef.current = initialFlight;
      fetchFlight(initialFlight);
    }
  }, [initialFlight, fetchFlight]);

  const handleSearch = (e) => {
    e.preventDefault();
    const raw = flightNumber.trim();
    if (!raw) return;
    // 1. Strip ALL non-alphanumeric chars (spaces, hyphens, underscores, etc.)
    const safeQuery = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!safeQuery) return;
    // 2. Normalize to a canonical hint form for display (e.g. "6E-2187")
    const norm = normalizeFlightInput(safeQuery);
    const displayStr = norm ? norm.hint : safeQuery;
    setFlightNumber(displayStr);
    flightRef.current = safeQuery;
    // 3. Feed the CLEAN alphanumeric query to the API
    fetchFlight(safeQuery);
  };

  const d = latestData?.data;

  const toFeet = (m) => m != null ? Math.round(m * 3.28084) : null;
  const toKnots = (ms) => ms != null ? Math.round(ms * 1.94384) : null;
  const fmtTime = (iso) => {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  };
  const fmtFull = (iso) => {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' }).format(new Date(iso));
  };

  return (
    <div style={{ minHeight: '100vh', background: '#040508', padding: '160px 24px 60px', maxWidth: 1100, margin: '0 auto' }}>
      {/* Magnetic Search Bar */}
      <div style={{ textAlign: 'center', marginBottom: 48 }}>
        <p style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(183,196,255,0.4)', marginBottom: 20 }}>
          Real-time flight intelligence
        </p>
        <h1 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(1.8rem, 4vw, 2.6rem)', fontWeight: 800, letterSpacing: '-0.03em', color: '#dfe2eb', marginBottom: 32 }}>
          Track Any <span className="gradient-text">Indian Domestic Flight</span>
        </h1>

        <form onSubmit={handleSearch} style={{ maxWidth: 560, margin: '0 auto', display: 'flex', justifyContent: 'center' }}>
          <div
            ref={searchBarRef}
            onMouseMove={onSearchBarMouseMove}
            onMouseLeave={onSearchBarMouseLeave}
            style={{ display: 'flex', alignItems: 'stretch', gap: 8, width: '100%', background: 'rgba(42,47,58,0.55)', backdropFilter: 'blur(20px)', borderRadius: 16, padding: 6,
              border: '1px solid rgba(183,196,255,0.14)',
              boxShadow: '0 0 60px rgba(0,82,255,0.1), inset 0 1px 0 rgba(255,255,255,0.04)',
            }}>
            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(10,14,22,0.6)', borderRadius: 10, padding: '0 16px', minHeight: 48 }}>
              {loading
                ? <Loader2 style={{ width: 18, height: 18, color: '#b7c4ff', flexShrink: 0, animation: 'spin 1s linear infinite' }} />
                : <Search style={{ width: 18, height: 18, color: '#b7c4ff', flexShrink: 0 }} strokeWidth={1.5} />}
              <input
                value={flightNumber}
                onChange={e => setFlightNumber(e.target.value)}
                placeholder="AI-204, 6E-2187, SG-151, UK-971…"
                disabled={loading}
                style={{ background: 'transparent', border: 'none', outline: 'none', color: '#dfe2eb', fontSize: 14, width: '100%', height: '100%', fontFamily: 'Inter, sans-serif' }}
              />
            </div>
            <button type="submit" disabled={loading} style={{
              padding: '0 32px', borderRadius: 10, fontWeight: 700, fontSize: 13, cursor: 'pointer', border: 'none',
              background: 'linear-gradient(135deg, #b7c4ff 0%, #0052ff 100%)', color: '#001452',
              fontFamily: 'Space Grotesk, sans-serif', flexShrink: 0, opacity: loading ? 0.6 : 1, transition: 'opacity 0.2s',
              height: 48,
              animation: loading ? 'pulse 1.5s infinite' : 'none'
            }}>
              {loading ? 'Searching...' : 'Track'}
            </button>
          </div>
        </form>

        {/* Format hint — shown when user types a fuzzy/ICAO format */}
        {formatHint && !loading && (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 10, padding: '5px 14px', borderRadius: 100, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)', color: '#fbbf24', fontSize: 12, fontFamily: 'Space Grotesk, sans-serif' }}>
            <span style={{ opacity: 0.7 }}>Did you mean</span>
            <strong>{formatHint}</strong>
            <span style={{ opacity: 0.7 }}>?</span>
            <button
              onClick={() => { setFlightNumber(formatHint); fetchFlight(formatHint); }}
              style={{ marginLeft: 4, padding: '2px 10px', borderRadius: 100, border: '1px solid rgba(251,191,36,0.4)', background: 'rgba(251,191,36,0.12)', color: '#fbbf24', fontSize: 11, fontWeight: 700, cursor: 'pointer', fontFamily: 'Space Grotesk, sans-serif' }}
            >
              Yes, track it →
            </button>
          </div>
        )}

        {/* Quick picks */}
        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
          {QUICK_PICKS.map(({ fn, name, color }) => (
            <button key={fn} onClick={() => { setFlightNumber(fn); flightRef.current = fn; fetchFlight(fn); }} style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 100,
              background: `${color}10`, border: `1px solid ${color}22`, cursor: 'pointer', transition: 'transform 0.18s',
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}>
              <span style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 11, fontWeight: 700, color, letterSpacing: '0.02em' }}>{fn}</span>
              <span style={{ fontSize: 10, color: 'rgba(141,144,162,0.7)' }}>{name}</span>
            </button>
          ))}
        </div>

        {error && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 18px', borderRadius: 14, background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#fca5a5', fontSize: 13, marginTop: 20, maxWidth: 560, margin: '20px auto 0', textAlign: 'left' }}>
            <AlertTriangle style={{ width: 18, height: 18, flexShrink: 0 }} />
            {error}
          </div>
        )}
      </div>

      {/* Results */}
      {latestData && d && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
          {/* Left: Status + Telemetry */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Flight status card */}
            <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, padding: 28, border: '1px solid rgba(183,196,255,0.1)', boxShadow: '0 0 60px rgba(0,82,255,0.06)', position: 'relative', overflow: 'hidden' }}>
              <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(circle at center, rgba(0,82,255,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
              <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.18em', textTransform: 'uppercase', color: 'rgba(183,196,255,0.6)', fontFamily: 'Space Grotesk, sans-serif' }}>{d.status}</span>
                      {d.fidelity === 'LIVE' && (
                        <span style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 8px', borderRadius: 6, background: 'rgba(74,222,128,0.15)', color: '#4ade80', fontSize: 8, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', border: '1px solid rgba(74,222,128,0.3)', animation: 'pulse 2s infinite' }}>
                          <Activity style={{ width: 8, height: 8 }} /> Live
                        </span>
                      )}
                    </div>
                    <h2 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '1.9rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#dfe2eb' }}>{d.flight_number}</h2>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button onClick={() => onTabChange('radar')} style={{
                      display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 10, cursor: 'pointer', border: '1px solid rgba(183,196,255,0.2)', background: 'rgba(183,196,255,0.06)', color: '#b7c4ff', fontSize: 11, fontWeight: 700, fontFamily: 'Space Grotesk, sans-serif',
                    }}>
                      <MapIcon style={{ width: 13, height: 13 }} /> Map
                    </button>
                  </div>
                </div>

                {/* Route display */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, padding: '16px 0', borderTop: '1px solid rgba(183,196,255,0.08)', borderBottom: '1px solid rgba(183,196,255,0.08)' }}>
                  <div>
                    <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '2.2rem', fontWeight: 800, letterSpacing: '-0.04em', color: '#dfe2eb' }}>{d.departure || '—'}</div>
                    <div style={{ fontSize: 10, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.12em', marginTop: 4 }}>Origin</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                    <Plane style={{ width: 20, height: 20, color: '#b7c4ff', transform: 'rotate(90deg)' }} strokeWidth={1.5} />
                    <div style={{ width: 60, height: 1, background: 'rgba(183,196,255,0.2)' }} />
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '2.2rem', fontWeight: 800, letterSpacing: '-0.04em', color: '#dfe2eb' }}>{d.arrival || '—'}</div>
                    <div style={{ fontSize: 10, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.12em', marginTop: 4 }}>Destination</div>
                  </div>
                </div>

                {/* Telemetry grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                  {[
                    { label: 'Altitude', value: toFeet(d.altitude)?.toLocaleString() || '—', unit: 'ft' },
                    { label: 'Ground Speed', value: toKnots(d.velocity)?.toLocaleString() || '—', unit: 'kts' },
                    { label: 'Sch Departure', value: fmtTime(d.scheduled_departure) },
                    { label: 'Aircraft', value: d.aircraft_type || '—' },
                  ].map(({ label, value, unit }) => (
                    <div key={label} style={{ background: 'rgba(183,196,255,0.04)', borderRadius: 12, padding: '12px 14px' }}>
                      <div style={{ fontSize: 9, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6, fontFamily: 'Space Grotesk, sans-serif' }}>{label}</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#dfe2eb', fontFamily: 'Space Grotesk, sans-serif', fontVariantNumeric: 'tabular-nums' }}>
                        {value}{unit && <span style={{ fontSize: 10, color: 'rgba(141,144,162,0.5)', marginLeft: 4 }}>{unit}</span>}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid rgba(183,196,255,0.08)', display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'rgba(141,144,162,0.45)' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <Radio style={{ width: 11, height: 11, color: '#b7c4ff' }} />
                    {latestData.source === 'recorded_cache' ? 'Silver Cache' : latestData.source === 'factual_engine' ? 'FR24 Live' : `${latestData.source} Feed`}
                  </span>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock style={{ width: 10, height: 10 }} />
                    {fmtFull(d.updated_at)}
                  </span>
                </div>
              </div>
            </div>

            {/* Health score */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <StatCard label="Est. Delay" value={d.estimated_delay_minutes ?? 0} unit="min" icon={Clock} accent="#ffb77d" animated trigger={dataLoaded} />
              <StatCard label="AI Forecast" value={predictionData?.predicted_delay_minutes ?? '—'} unit="min" icon={BrainCircuit} accent="#b7c4ff" animated trigger={dataLoaded} />
            </div>
          </div>

          {/* Right: AI Forecast + Chart */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {predictionData && (
              <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, padding: 28, border: '1px solid rgba(183,196,255,0.1)', borderLeft: '4px solid #b7c4ff' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
                  <BrainCircuit style={{ width: 22, height: 22, color: '#b7c4ff' }} strokeWidth={1.5} />
                  <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 800, fontSize: '1rem', color: '#dfe2eb' }}>AI Reliability Forecast</h3>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 20 }}>
                  <div>
                    <div style={{ fontSize: 10, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8, fontFamily: 'Space Grotesk, sans-serif' }}>Predicted Delay</div>
                    <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '2.8rem', fontWeight: 800, color: '#b7c4ff', letterSpacing: '-0.04em', fontVariantNumeric: 'tabular-nums' }}>
                      {predictionData.predicted_delay_minutes}
                      <span style={{ fontSize: '1rem', fontWeight: 400, color: 'rgba(183,196,255,0.5)', marginLeft: 6 }}>min</span>
                    </div>
                  </div>
                  <div style={{ padding: '6px 14px', borderRadius: 100, background: predictionData.predicted_delay_minutes > 15 ? 'rgba(251,191,36,0.12)' : 'rgba(74,222,128,0.12)', border: `1px solid ${predictionData.predicted_delay_minutes > 15 ? 'rgba(251,191,36,0.3)' : 'rgba(74,222,128,0.3)'}`, color: predictionData.predicted_delay_minutes > 15 ? '#fbbf24' : '#4ade80', fontSize: 11, fontWeight: 900, fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '0.08em' }}>
                    {predictionData.status}
                  </div>
                </div>
                {predictionData.contributing_factors?.length > 0 && (
                  <>
                    <div style={{ fontSize: 9, color: 'rgba(141,144,162,0.4)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 12, paddingBottom: 10, borderBottom: '1px solid rgba(183,196,255,0.08)', fontFamily: 'Space Grotesk, sans-serif' }}>Contributing Factors</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {predictionData.contributing_factors.map((f, i) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px', background: 'rgba(183,196,255,0.04)', borderRadius: 10, border: '1px solid rgba(183,196,255,0.08)' }}>
                          <div style={{ width: 5, height: 5, borderRadius: '50%', background: '#b7c4ff', flexShrink: 0, marginTop: 6 }} />
                          <span style={{ fontSize: 12, color: 'rgba(195,197,217,0.75)', lineHeight: 1.5 }}>{f}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Delay timeline */}
            {historyData.length >= 2 && (
              <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, padding: 28, border: '1px solid rgba(183,196,255,0.1)', flex: 1, minHeight: 280 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
                  <BarChart3 style={{ width: 18, height: 18, color: '#dfe2eb' }} strokeWidth={1.5} />
                  <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 11, color: '#dfe2eb', textTransform: 'uppercase', letterSpacing: '0.12em' }}>Delay Trend</h3>
                  <span style={{ marginLeft: 'auto', fontSize: 10, color: 'rgba(141,144,162,0.4)', fontFamily: 'JetBrains Mono, monospace' }}>Last 24h</span>
                </div>
                <div style={{ height: 220 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={historyData}>
                      <CartesianGrid stroke="rgba(183,196,255,0.05)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="timestamp" tickFormatter={t => new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(t))}
                        stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dy={8} />
                      <YAxis unit=" m" stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dx={-8} />
                      <Tooltip contentStyle={{ background: '#0c1018', border: '1px solid rgba(183,196,255,0.15)', borderRadius: 12, color: '#dfe2eb', fontSize: 12 }}
                        formatter={(v) => [`${v} min`, 'Delay']} itemStyle={{ color: '#b7c4ff' }} />
                      <Line type="monotone" dataKey="delay" stroke="#b7c4ff" strokeWidth={2}
                        dot={{ r: 3, fill: '#040508', stroke: '#b7c4ff', strokeWidth: 2 }}
                        activeDot={{ r: 5, fill: '#0052ff', stroke: '#fff', strokeWidth: 2 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

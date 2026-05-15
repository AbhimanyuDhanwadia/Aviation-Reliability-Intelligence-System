import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Globe, Map, ShieldCheck, Brain, Server, Activity, Plane,
  Radio, Database, Cpu, TrendingUp, Clock, ChevronRight,
  Zap, BarChart3, Search, ArrowDown, Terminal, Satellite,
  Wifi, Signal, AlertCircle
} from 'lucide-react';

// ─── Custom hook: Intersection Observer for scroll reveals ──────────────
function useScrollReveal(threshold = 0.15) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => { if (entry.isIntersecting) { setVisible(true); observer.disconnect(); } },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);
  return [ref, visible];
}

// ─── Animated counter ───────────────────────────────────────────────────
function AnimatedCounter({ to, suffix = '', duration = 1800 }) {
  const [count, setCount] = useState(0);
  const [ref, visible] = useScrollReveal(0.3);
  useEffect(() => {
    if (!visible) return;
    const isText = isNaN(Number(to));
    if (isText) { setCount(to); return; }
    const start = performance.now();
    const target = Number(to);
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      setCount(Math.round(ease * target));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [visible, to, duration]);
  return (
    <span ref={ref}>
      {typeof count === 'number' ? count.toLocaleString() : count}{suffix}
    </span>
  );
}

// ─── Reveal wrapper ─────────────────────────────────────────────────────
function Reveal({ children, delay = 0, from = 'bottom', className = '' }) {
  const [ref, visible] = useScrollReveal(0.1);
  const transforms = { bottom: 'translateY(32px)', left: 'translateX(-32px)', right: 'translateX(32px)', top: 'translateY(-20px)' };
  return (
    <div ref={ref} className={className} style={{
      opacity: visible ? 1 : 0,
      transform: visible ? 'none' : transforms[from],
      transition: `opacity 0.7s ease ${delay}ms, transform 0.7s ease ${delay}ms`,
    }}>
      {children}
    </div>
  );
}

// ─── Data ───────────────────────────────────────────────────────────────
const AIRLINES = [
  { code: 'AI',  name: 'Air India',  example: 'AI-204',   clr: '#b7c4ff', bg: 'rgba(183,196,255,0.08)' },
  { code: '6E',  name: 'IndiGo',     example: '6E-2187',  clr: '#ffb77d', bg: 'rgba(255,183,125,0.08)' },
  { code: 'SG',  name: 'SpiceJet',   example: 'SG-151',   clr: '#ffb4aa', bg: 'rgba(255,180,170,0.08)' },
  { code: 'UK',  name: 'Vistara',    example: 'UK-971',   clr: '#b7c4ff', bg: 'rgba(183,196,255,0.08)' },
  { code: 'G8',  name: 'Go First',   example: 'G8-318',   clr: '#ffb77d', bg: 'rgba(255,183,125,0.08)' },
];

const STATS = [
  { to: '5',    suffix: '',    label: 'Airlines Covered',  sub: 'AI · 6E · SG · UK · G8', color: '#b7c4ff' },
  { to: '60',   suffix: 's',   label: 'Telemetry Refresh', sub: 'ADS-B polling cycle',     color: '#ffb77d' },
  { to: '3',    suffix: '-Tier', label: 'Data Pipeline',  sub: 'Bronze → Silver → Gold',   color: '#b7c4ff' },
];

const FEATURES = [
  {
    icon: Globe, accent: '#b7c4ff', bg: 'rgba(183,196,255,0.06)',
    title: '3D Globe Radar',
    desc: 'Drag, spin, and explore every active Indian domestic aircraft on a canvas-rendered orthographic globe. Altitude-coded dots, real land polygons — refreshed every 60 seconds.',
    cta: 'Open Radar', to: '/map',
  },
  {
    icon: Brain, accent: '#ffb77d', bg: 'rgba(255,183,125,0.06)',
    title: 'AI Delay Prediction',
    desc: 'Our on-device Random Forest model ingests departure hour, day of week, and airline reputation to produce a plain-language delay forecast — in milliseconds, no cloud calls.',
    cta: 'Try a Search', to: '/dashboard',
  },
  {
    icon: BarChart3, accent: '#b7c4ff', bg: 'rgba(183,196,255,0.06)',
    title: 'Fleet Analytics',
    desc: 'A Gold-tier PostgreSQL layer pre-aggregates delay attribution, on-time percentage, and cancellation rates daily — for every airline and airport pair we track.',
    cta: 'View Analytics', to: '/analytics',
  },
];

const PIPELINE = [
  {
    num: '01', color: '#b7c4ff', icon: Satellite,
    title: 'Signal Capture',
    body: 'The APScheduler polls OpenSky Network and ADSB.lol every 60 seconds, collecting raw ADS-B state vectors for every aircraft within India\'s airspace bounding box (8°N–35°N, 68°E–97°E). Each position is written to the Bronze PostgreSQL schema.',
  },
  {
    num: '02', color: '#ffb77d', icon: Database,
    title: 'Cache & Merge',
    body: 'Every flight lookup checks the Silver cache layer. A clean hit returns in under 1ms; a miss triggers a live physics fetch merged with the commercial schedule API — giving you real position AND timetable data in one response, cached for 5 minutes.',
  },
  {
    num: '03', color: '#b7c4ff', icon: Brain,
    title: 'Predict & Aggregate',
    body: 'A scikit-learn Random Forest predicts delay in minutes and explains why. APScheduler aggregates Silver records into the Gold layer overnight — building per-airline, per-airport reliability metrics available in the Analytics dashboard.',
  },
];

const TECH_STACK = [
  { icon: Server,    label: 'FastAPI 2.0',       desc: 'Cache-through REST · 5-min Silver TTL' },
  { icon: Activity,  label: 'React 19 / Vite',   desc: 'Reactive component architecture' },
  { icon: Database,  label: 'PostgreSQL 15',      desc: 'Bronze · Silver · Gold schemas' },
  { icon: Brain,     label: 'Random Forest',      desc: 'scikit-learn delay regression model' },
  { icon: Satellite, label: 'OpenSky + ADSB.lol', desc: 'Dual-source live telemetry feeds' },
  { icon: Globe,     label: 'Canvas Globe',       desc: 'Custom orthographic earth renderer' },
];

const FAQ = [
  { q: 'Which Indian airlines can I track?', a: 'Air India (AI), IndiGo (6E), SpiceJet (SG), Vistara (UK), and Go First (G8) — all major Indian domestic carriers. Enter the IATA code prefix followed by the flight number, e.g. 6E-2187.' },
  { q: 'How does the AI delay prediction work?', a: 'A Random Forest model trained on thousands of domestic flights uses three features: departure hour (congestion patterns), day of week (traffic volume), and airline (historical reliability). It returns a predicted delay in minutes and lists the top contributing factors in plain English.' },
  { q: 'What does the Globe Radar show?', a: 'A 3D draggable orthographic earth with real land polygons and every live aircraft over India. Dots are altitude-coded: blue for cruise (30,000+ ft), amber for mid-level, red for low/approach. Tap/click any dot to see callsign, speed, heading, and vertical rate.' },
  { q: 'What is the Bronze → Silver → Gold pipeline?', a: 'Bronze stores raw API response payloads as JSONB. Silver is a cleaned, normalised flight cache with a 5-minute TTL. Gold is a pre-aggregated analytics layer with daily per-airline and per-airport metrics — optimised for the analytics dashboard queries.' },
];

const API_BASE = 'http://127.0.0.1:8000';

// ─── Live Telemetry Feed Component ─────────────────────────────────────
function LiveTelemetryFeed() {
  const [positions, setPositions] = useState([]);
  const [stats, setStats] = useState(null);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const terminalRef = useRef(null);
  const prevCountRef = useRef(0);
  const [newRowIds, setNewRowIds] = useState(new Set());

  const fetchData = useCallback(async () => {
    try {
      const [posRes, statsRes] = await Promise.all([
        fetch(`${API_BASE}/telemetry/recent?limit=30`),
        fetch(`${API_BASE}/telemetry/stats`),
      ]);
      if (!posRes.ok || !statsRes.ok) throw new Error('API error');
      const posData = await posRes.json();
      const statsData = await statsRes.json();
      
      // Find new row IDs
      const newIds = new Set(
        posData.positions
          .filter(p => !positions.find(old => old.position_id === p.position_id))
          .map(p => p.position_id)
      );
      if (newIds.size > 0) setNewRowIds(newIds);
      setTimeout(() => setNewRowIds(new Set()), 1200);

      setPositions(posData.positions || []);
      setStats(statsData);
      setIsConnected(true);
      setError(null);
      setLastUpdated(new Date());
    } catch (e) {
      setIsConnected(false);
      setError('Cannot reach backend. Ensure uvicorn is running on :8000');
    }
  }, [positions]);

  useEffect(() => {
    fetchData();
    const id = setInterval(fetchData, 8000);
    return () => clearInterval(id);
  }, []);

  // Auto-scroll to top when new data arrives
  useEffect(() => {
    if (terminalRef.current) terminalRef.current.scrollTop = 0;
  }, [positions.length]);

  const getSourceColor = (source) => {
    if (source === 'opensky') return '#7dd3fc';
    if (source === 'adsb_lol' || source === 'adsblol') return '#86efac';
    return '#fbbf24';
  };

  const fmtAlt = (alt) => alt != null ? `${Math.round(alt)}m` : '—';
  const fmtSpd = (v) => v != null ? `${Math.round(v*3.6)}km/h` : '—';
  const fmtTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleTimeString('en-IN', { hour12: false });
  };

  return (
    <div style={{
      background: 'rgba(4,8,16,0.92)',
      border: '1px solid rgba(183,196,255,0.12)',
      borderRadius: '16px',
      overflow: 'hidden',
      backdropFilter: 'blur(20px)',
      fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
    }}>
      {/* Terminal Header Bar */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 16px', borderBottom: '1px solid rgba(183,196,255,0.08)',
        background: 'rgba(10,16,28,0.95)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', gap: '5px' }}>
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ff5f57' }} />
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#ffbd2e' }} />
            <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#28c940' }} />
          </div>
          <span style={{ fontSize: '10px', color: 'rgba(183,196,255,0.5)', letterSpacing: '0.1em', marginLeft: '6px' }}>
            telemetry.live_positions — PostgreSQL
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          {isConnected ? (
            <>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 6px #4ade80', animation: 'pulse 2s infinite' }} />
              <span style={{ fontSize: '9px', color: '#4ade80', letterSpacing: '0.15em', textTransform: 'uppercase' }}>LIVE</span>
            </>
          ) : (
            <>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#f87171' }} />
              <span style={{ fontSize: '9px', color: '#f87171', letterSpacing: '0.15em' }}>OFFLINE</span>
            </>
          )}
          {lastUpdated && (
            <span style={{ fontSize: '9px', color: 'rgba(141,144,162,0.4)', marginLeft: '4px' }}>
              {lastUpdated.toLocaleTimeString('en-IN', { hour12: false })}
            </span>
          )}
        </div>
      </div>

      {/* Stats Row */}
      {stats && (
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '1px', borderBottom: '1px solid rgba(183,196,255,0.06)',
          background: 'rgba(183,196,255,0.06)',
        }}>
          {[
            { label: 'Total Stored', value: stats.total_rows?.toLocaleString() || '0', color: '#b7c4ff' },
            { label: 'Unique Aircraft', value: stats.unique_aircraft?.toLocaleString() || '0', color: '#7dd3fc' },
            { label: 'Last 30 min', value: stats.last_30min?.toLocaleString() || '0', color: '#86efac' },
            { label: 'Last 1 hr', value: stats.last_1hr?.toLocaleString() || '0', color: '#fbbf24' },
          ].map(({ label, value, color }) => (
            <div key={label} style={{
              padding: '8px 12px', background: 'rgba(6,10,20,0.95)',
              textAlign: 'center',
            }}>
              <div style={{ fontSize: '14px', fontWeight: 700, color, letterSpacing: '-0.02em' }}>{value}</div>
              <div style={{ fontSize: '8px', color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.12em', marginTop: '2px' }}>{label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Column Headers */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '60px 80px 80px 70px 70px 60px 60px',
        gap: '0 8px', padding: '6px 12px',
        borderBottom: '1px solid rgba(183,196,255,0.06)',
        background: 'rgba(10,16,28,0.8)',
      }}>
        {['ICAO24', 'CALLSIGN', 'LAT/LON', 'ALT', 'SPEED', 'SOURCE', 'TIME'].map(h => (
          <div key={h} style={{ fontSize: '8px', color: 'rgba(141,144,162,0.4)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>{h}</div>
        ))}
      </div>

      {/* Scrollable Log */}
      <div ref={terminalRef} style={{
        height: '240px', overflowY: 'auto', padding: '4px 0',
        scrollbarWidth: 'thin', scrollbarColor: 'rgba(67,70,86,0.4) transparent',
      }}>
        {error ? (
          <div style={{ padding: '24px', textAlign: 'center' }}>
            <AlertCircle style={{ width: '24px', color: '#f87171', margin: '0 auto 8px' }} />
            <p style={{ fontSize: '11px', color: 'rgba(248,113,113,0.7)', lineHeight: 1.6 }}>{error}</p>
          </div>
        ) : positions.length === 0 ? (
          <div style={{ padding: '24px', textAlign: 'center' }}>
            <div style={{ fontSize: '10px', color: 'rgba(141,144,162,0.4)', letterSpacing: '0.08em' }}>
              Waiting for first poll cycle (every 30s)…<br />
              <span style={{ color: 'rgba(183,196,255,0.3)', fontSize: '9px' }}>
                scheduler → OpenSky → telemetry.live_positions
              </span>
            </div>
          </div>
        ) : positions.map((p) => {
          const isNew = newRowIds.has(p.position_id);
          const srcColor = getSourceColor(p.source);
          return (
            <div key={p.position_id} style={{
              display: 'grid',
              gridTemplateColumns: '60px 80px 80px 70px 70px 60px 60px',
              gap: '0 8px', padding: '4px 12px', alignItems: 'center',
              background: isNew ? 'rgba(183,196,255,0.05)' : 'transparent',
              borderLeft: isNew ? '2px solid rgba(183,196,255,0.4)' : '2px solid transparent',
              transition: 'all 0.4s ease',
            }}>
              <span style={{ fontSize: '10px', color: '#b7c4ff', fontWeight: 600 }}>{p.icao24}</span>
              <span style={{ fontSize: '10px', color: '#dfe2eb', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {p.callsign || <span style={{ color: 'rgba(141,144,162,0.3)' }}>—</span>}
              </span>
              <span style={{ fontSize: '9px', color: 'rgba(183,196,255,0.6)' }}>
                {p.latitude?.toFixed(2)},{p.longitude?.toFixed(2)}
              </span>
              <span style={{ fontSize: '9px', color: p.on_ground ? '#fbbf24' : '#86efac' }}>
                {p.on_ground ? 'GND' : fmtAlt(p.baro_altitude)}
              </span>
              <span style={{ fontSize: '9px', color: 'rgba(141,144,162,0.6)' }}>{fmtSpd(p.velocity)}</span>
              <span style={{ fontSize: '9px', color: srcColor, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {p.source?.replace('_', '.')}
              </span>
              <span style={{ fontSize: '9px', color: 'rgba(141,144,162,0.4)' }}>{fmtTime(p.ingested_at)}</span>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div style={{
        padding: '6px 12px', borderTop: '1px solid rgba(183,196,255,0.06)',
        background: 'rgba(6,10,20,0.95)',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      }}>
        <span style={{ fontSize: '9px', color: 'rgba(141,144,162,0.35)', letterSpacing: '0.08em' }}>
          SELECT * FROM telemetry.live_positions ORDER BY ingested_at DESC LIMIT 30
        </span>
        <span style={{ fontSize: '9px', color: 'rgba(183,196,255,0.3)', letterSpacing: '0.05em' }}>
          auto-refresh 8s · pruned after 24h
        </span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [heroTab, setHeroTab] = useState('search');
  const heroRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Subtle parallax cursor tracking on hero
  useEffect(() => {
    const onMove = (e) => {
      const w = window.innerWidth, h = window.innerHeight;
      setMousePos({ x: (e.clientX / w - 0.5) * 2, y: (e.clientY / h - 0.5) * 2 });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  const handleTrack = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/dashboard?flight=${encodeURIComponent(q)}` : '/dashboard');
  };

  const quickSearch = (example) => {
    setSearchQuery(example);
    navigate(`/dashboard?flight=${encodeURIComponent(example)}`);
  };

  return (
    <div className="text-on-background font-body selection:bg-primary/30 overflow-x-hidden"
         style={{
           backgroundColor: '#040508',
           // We use a pseudo-element trick or composite background to darken the image directly without affecting children
           backgroundImage: 'linear-gradient(rgba(4, 6, 12, 0.7), rgba(4, 6, 12, 0.85)), url(/bg-scrolly.png)',
           backgroundSize: 'cover',
           backgroundPosition: 'center top',
           backgroundAttachment: 'fixed',
           backgroundRepeat: 'no-repeat'
         }}>

      <div style={{ position:'fixed', inset:0, background:'linear-gradient(to bottom, rgba(4,6,12,0.1) 0%, rgba(4,6,12,0.95) 100%)', pointerEvents:'none', zIndex:0 }} />

      {/* ── NAVBAR ──────────────────────────────────────────────────── */}
      <nav style={{
        position: 'fixed', top: 0, width: '100%', zIndex: 100,
        background: scrolled ? 'rgba(10,13,20,0.97)' : 'rgba(10,13,20,0)',
        backdropFilter: scrolled ? 'blur(28px)' : 'none',
        borderBottom: scrolled ? '1px solid rgba(183,196,255,0.07)' : 'none',
        transition: 'background 0.4s ease, backdrop-filter 0.4s ease, border-color 0.4s ease',
      }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'0 2rem', height:'68px', maxWidth:'1280px', margin:'0 auto' }}>

          {/* Logo */}
          <button onClick={() => navigate('/')} style={{ display:'flex', alignItems:'center', gap:'10px', background:'none', border:'none', cursor:'pointer' }}>
            <div style={{
              width:'34px', height:'34px', borderRadius:'10px', display:'flex', alignItems:'center', justifyContent:'center',
              background:'linear-gradient(135deg, rgba(183,196,255,0.15), rgba(0,82,255,0.25))',
              border:'1px solid rgba(183,196,255,0.2)',
            }}>
              <Plane style={{ width:'16px', height:'16px', color:'#b7c4ff' }} strokeWidth={1.5} />
            </div>
            <span style={{ fontFamily:'Space Grotesk, sans-serif', fontWeight:700, fontSize:'1rem', background:'linear-gradient(90deg,#b7c4ff,#6b8bff)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent', letterSpacing:'-0.02em' }}>
              AeroReliability
            </span>
          </button>

          {/* Desktop links */}
          <div className="hidden md:flex" style={{ gap:'4px' }}>
            {[['Flight Search','/dashboard'], ['Globe Radar','/map'], ['Analytics','/analytics']].map(([l,to]) => (
              <button key={l} onClick={() => navigate(to)} style={{
                padding:'8px 14px', borderRadius:'8px', fontSize:'14px', fontWeight:500, cursor:'pointer', border:'none',
                background:'transparent', color:'rgba(223,226,235,0.6)', transition:'background 0.2s, color 0.2s',
                fontFamily:'Space Grotesk, sans-serif',
              }}
              onMouseEnter={e => { e.target.style.background='rgba(183,196,255,0.08)'; e.target.style.color='#dfe2eb'; }}
              onMouseLeave={e => { e.target.style.background='transparent'; e.target.style.color='rgba(223,226,235,0.6)'; }}>
                {l}
              </button>
            ))}
          </div>

          {/* CTA */}
          <div style={{ display:'flex', alignItems:'center', gap:'10px' }}>
            <button onClick={() => navigate('/dashboard')} className="hidden sm:block" style={{
              padding:'9px 20px', borderRadius:'10px', fontSize:'13px', fontWeight:700, cursor:'pointer', border:'none',
              background:'linear-gradient(135deg, #b7c4ff 0%, #0052ff 100%)', color:'#001452',
              fontFamily:'Space Grotesk, sans-serif', letterSpacing:'0.01em', transition:'opacity 0.2s, transform 0.2s',
            }}
            onMouseEnter={e => e.target.style.opacity='0.88'}
            onMouseLeave={e => e.target.style.opacity='1'}>
              Track a Flight
            </button>
            {/* Mobile hamburger */}
            <button className="md:hidden" onClick={() => setMobileOpen(v => !v)} style={{ background:'none', border:'1px solid rgba(183,196,255,0.15)', borderRadius:'8px', padding:'8px', cursor:'pointer', display:'flex', flexDirection:'column', gap:'4px' }}>
              {[0,1,2].map(i => (
                <div key={i} style={{ width:'18px', height:'1.5px', background:'#dfe2eb', transition:'all 0.25s',
                  transform: mobileOpen ? (i===0?'rotate(45deg) translateY(5.5px)':i===2?'rotate(-45deg) translateY(-5.5px)':'none') : 'none',
                  opacity: mobileOpen && i===1 ? 0 : 1,
                }} />
              ))}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div style={{ background:'rgba(10,14,22,0.99)', borderTop:'1px solid rgba(183,196,255,0.08)', padding:'12px 24px 20px' }}>
            {[['Flight Search','/dashboard'],['Globe Radar','/map'],['Analytics','/analytics']].map(([l,to]) => (
              <button key={l} onClick={() => { navigate(to); setMobileOpen(false); }} style={{ display:'block', width:'100%', textAlign:'left', padding:'10px 0', background:'none', border:'none', color:'rgba(223,226,235,0.7)', fontSize:'15px', fontFamily:'Space Grotesk, sans-serif', cursor:'pointer' }}>{l}</button>
            ))}
            <button onClick={() => navigate('/dashboard')} style={{ marginTop:'12px', width:'100%', padding:'11px', borderRadius:'10px', fontWeight:700, fontSize:'14px', background:'linear-gradient(135deg,#b7c4ff,#0052ff)', color:'#001452', border:'none', cursor:'pointer', fontFamily:'Space Grotesk, sans-serif' }}>
              Track a Flight
            </button>
          </div>
        )}
      </nav>

      {/* ── HERO ──────────────────────────────────────────────────────── */}
      <section ref={heroRef} style={{ position:'relative', minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', overflow:'hidden' }}>

        {/* Layered background */}
        <div style={{ position:'absolute', inset:0, zIndex:0 }}>
          {/* Subtle gradient overlay to ensure text readability over the image */}
          <div style={{ position:'absolute', inset:0, background:'radial-gradient(ellipse at 50% 40%, rgba(4,6,12,0.4) 0%, rgba(4,6,12,0.7) 60%, rgba(2,4,8,0.95) 100%)' }} />
          {/* Dynamic cursor glow */}
          <div style={{
            position:'absolute', inset:0, pointerEvents:'none', transition:'background 0.3s ease',
            background:`radial-gradient(ellipse at ${50 + mousePos.x * 10}% ${45 + mousePos.y * 7}%, rgba(0,82,255,0.22) 0%, transparent 60%)`,
          }} />
          {/* Dot grid */}
          <div style={{ position:'absolute', inset:0, opacity:0.045, backgroundImage:'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize:'40px 40px' }} />
          {/* Horizontal scan line */}
          <div style={{ position:'absolute', inset:0, background:'repeating-linear-gradient(0deg, transparent, transparent 3px, rgba(183,196,255,0.009) 3px, rgba(183,196,255,0.009) 4px)' }} />
          {/* Top + bottom fade */}
          <div style={{ position:'absolute', inset:0, background:'linear-gradient(to bottom, rgba(4,8,16,0.7) 0%, transparent 20%, transparent 75%, rgba(4,8,16,0.95) 100%)' }} />
          {/* Horizon glow */}
          <div style={{ position:'absolute', bottom:0, left:'50%', transform:'translateX(-50%)', width:'70vw', height:'1px', background:'linear-gradient(90deg, transparent, rgba(0,82,255,0.35), transparent)', boxShadow:'0 0 50px 20px rgba(0,82,255,0.12)' }} />
        </div>



        {/* Hero content */}
        <div style={{ position:'relative', zIndex:10, maxWidth:'900px', margin:'0 auto', padding:'0 2rem', textAlign:'center' }}>

          {/* Badge */}
          <div style={{ display:'inline-flex', alignItems:'center', gap:'8px', padding:'6px 14px', borderRadius:'100px', border:'1px solid rgba(183,196,255,0.18)', background:'rgba(183,196,255,0.05)', marginBottom:'36px', opacity:1, animation:'fadeInDown 0.8s ease' }}>
            <div style={{ width:'6px', height:'6px', borderRadius:'50%', background:'#b7c4ff', boxShadow:'0 0 8px #b7c4ff', animation:'pulse 2s infinite' }} />
            <span style={{ fontSize:'11px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, letterSpacing:'0.16em', color:'#b7c4ff', textTransform:'uppercase' }}>
              Indian Domestic Aviation · Live Intelligence
            </span>
          </div>

          {/* H1 */}
          <h1 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(3rem, 8vw, 5.5rem)', fontWeight:800, letterSpacing:'-0.04em', lineHeight:'1.04', marginBottom:'28px', animation:'fadeInUp 0.9s ease 0.1s both' }}>
            <span style={{ color:'#dfe2eb' }}>Know Your Flight's </span>
            <br />
            <span style={{ background:'linear-gradient(125deg, #b7c4ff 0%, #6b8bff 35%, #0052ff 100%)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
              True Status
            </span>
          </h1>

          {/* Subheading */}
          <p style={{ fontSize:'clamp(1rem, 2vw, 1.2rem)', color:'rgba(223,226,235,0.65)', maxWidth:'600px', margin:'0 auto 36px', lineHeight:1.7, fontWeight:300, animation:'fadeInUp 0.9s ease 0.2s both' }}>
            Live ADS-B telemetry · AI delay prediction · Historical reliability analysis<br />
            <span style={{ fontSize:'13px', fontFamily:'Space Grotesk, sans-serif', letterSpacing:'0.05em', color:'rgba(183,196,255,0.45)' }}>
              Air India · IndiGo · SpiceJet · Vistara · Go First
            </span>
          </p>

          {/* Search HUD */}
          <div style={{ maxWidth:'600px', margin:'0 auto 24px', animation:'fadeInUp 0.9s ease 0.3s both' }}>
            <div style={{
              background:'rgba(42,47,58,0.55)', backdropFilter:'blur(20px)',
              borderRadius:'16px', padding:'6px', border:'1px solid rgba(183,196,255,0.12)',
              boxShadow:'0 0 60px rgba(0,82,255,0.1), inset 0 1px 0 rgba(255,255,255,0.04)',
            }}>
              <form onSubmit={handleTrack} style={{ display:'flex', gap:'8px', flexWrap:'wrap' }}>
                <div style={{ flex:'1 1 200px', display:'flex', alignItems:'center', gap:'10px', background:'rgba(10,14,22,0.6)', borderRadius:'10px', padding:'12px 16px', minWidth:0 }}>
                  <Search style={{ width:'18px', height:'18px', color:'#b7c4ff', flexShrink:0 }} strokeWidth={1.5} />
                  <input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="Try AI-204, 6E-2187, SG-151…"
                    autoComplete="off"
                    style={{ background:'transparent', border:'none', outline:'none', color:'#dfe2eb', fontSize:'14px', width:'100%', fontFamily:'Inter, sans-serif' }}
                    className="placeholder-outline"
                  />
                </div>
                <button type="submit" style={{
                  padding:'12px 28px', borderRadius:'10px', fontWeight:700, fontSize:'14px', cursor:'pointer', border:'none',
                  background:'linear-gradient(135deg, #b7c4ff 0%, #0052ff 100%)', color:'#001452',
                  fontFamily:'Space Grotesk, sans-serif', letterSpacing:'0.01em', display:'flex', alignItems:'center', gap:'8px',
                  flexShrink:0, transition:'opacity 0.2s',
                }}
                onMouseEnter={e => e.currentTarget.style.opacity='0.88'}
                onMouseLeave={e => e.currentTarget.style.opacity='1'}>
                  <Plane style={{ width:'16px', height:'16px' }} strokeWidth={2} />
                  Track Flight
                </button>
              </form>
            </div>
          </div>

          {/* ── Hero Tabs ────────────────────────────────────── */}
          <div style={{ animation:'fadeInUp 0.9s ease 0.4s both' }}>
            {/* Tab switcher */}
            <div style={{
              display: 'inline-flex', gap: '4px', padding: '4px',
              background: 'rgba(10,14,22,0.7)', borderRadius: '12px',
              border: '1px solid rgba(183,196,255,0.1)', marginBottom: '20px',
              backdropFilter: 'blur(12px)',
            }}>
              {[
                { key: 'search', label: 'Quick Search', icon: Search },
                { key: 'feed',   label: 'Live Telemetry Feed', icon: Wifi },
              ].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  onClick={() => setHeroTab(key)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '6px',
                    padding: '8px 16px', borderRadius: '8px', border: 'none',
                    cursor: 'pointer', fontSize: '12px', fontWeight: 700,
                    fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '0.04em',
                    transition: 'all 0.2s ease',
                    background: heroTab === key
                      ? 'linear-gradient(135deg, rgba(183,196,255,0.15), rgba(0,82,255,0.2))'
                      : 'transparent',
                    color: heroTab === key ? '#b7c4ff' : 'rgba(141,144,162,0.5)',
                    boxShadow: heroTab === key ? '0 0 20px rgba(0,82,255,0.15)' : 'none',
                    borderWidth: '1px', borderStyle: 'solid',
                    borderColor: heroTab === key ? 'rgba(183,196,255,0.2)' : 'transparent',
                  }}
                  onMouseEnter={e => { if (heroTab !== key) e.currentTarget.style.color = 'rgba(183,196,255,0.7)'; }}
                  onMouseLeave={e => { if (heroTab !== key) e.currentTarget.style.color = 'rgba(141,144,162,0.5)'; }}
                >
                  <Icon style={{ width: '13px', height: '13px' }} strokeWidth={1.5} />
                  {label}
                  {key === 'feed' && (
                    <span style={{
                      fontSize: '8px', padding: '1px 6px', borderRadius: '100px',
                      background: 'rgba(74,222,128,0.12)', color: '#4ade80',
                      border: '1px solid rgba(74,222,128,0.25)', letterSpacing: '0.1em',
                    }}>LIVE</span>
                  )}
                </button>
              ))}
            </div>

            {/* Tab: Quick Search */}
            {heroTab === 'search' && (
              <>
                <div style={{ display:'flex', flexWrap:'wrap', justifyContent:'center', gap:'8px', marginBottom:'16px' }}>
                  {AIRLINES.map(({ example, name, clr, bg }) => (
                    <button key={example} onClick={() => quickSearch(example)} style={{
                      display:'flex', alignItems:'center', gap:'6px', padding:'7px 13px', borderRadius:'100px',
                      background: bg, border:`1px solid ${clr}22`, cursor:'pointer', transition:'transform 0.18s, border-color 0.18s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.transform='scale(1.05)'; e.currentTarget.style.borderColor=`${clr}44`; }}
                    onMouseLeave={e => { e.currentTarget.style.transform='scale(1)'; e.currentTarget.style.borderColor=`${clr}22`; }}>
                      <span style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'12px', fontWeight:700, color: clr, letterSpacing:'0.02em' }}>{example}</span>
                      <span style={{ fontSize:'10px', color:'rgba(141,144,162,0.8)' }}>{name}</span>
                    </button>
                  ))}
                </div>
                <p style={{ fontSize:'10px', color:'rgba(141,144,162,0.4)', letterSpacing:'0.2em', textTransform:'uppercase', fontFamily:'Space Grotesk, sans-serif' }}>
                  No sign-up · Free to use · Open ADS-B data
                </p>
              </>
            )}

            {/* Tab: Live Telemetry Feed */}
            {heroTab === 'feed' && (
              <div style={{ maxWidth: '680px', margin: '0 auto', textAlign: 'left' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', justifyContent: 'center' }}>
                  <Signal style={{ width: '12px', height: '12px', color: '#4ade80' }} />
                  <span style={{ fontSize: '11px', color: 'rgba(141,144,162,0.5)', fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '0.06em' }}>
                    Streaming from <span style={{ color: '#7dd3fc' }}>OpenSky Network</span> → <span style={{ color: '#86efac' }}>PostgreSQL</span> in real-time
                  </span>
                </div>
                <LiveTelemetryFeed />
              </div>
            )}
          </div>

          {/* Scroll cue */}
          <div style={{ marginTop:'40px', display:'flex', flexDirection:'column', alignItems:'center', gap:'8px', animation:'fadeInUp 0.9s ease 0.6s both' }}>
            <span style={{ fontSize:'10px', color:'rgba(141,144,162,0.35)', letterSpacing:'0.2em', textTransform:'uppercase', fontFamily:'Space Grotesk, sans-serif' }}>Scroll to explore</span>
            <ArrowDown style={{ width:'16px', color:'rgba(183,196,255,0.3)', animation:'bounce 2s infinite' }} />
          </div>
        </div>
      </section>

      {/* ── STATS BAND ──────────────────────────────────────────────── */}
      <section style={{ padding:'80px 2rem', background:'rgba(4,6,12,0.85)', backdropFilter:'blur(20px)', borderTop:'1px solid rgba(183,196,255,0.08)', borderBottom:'1px solid rgba(183,196,255,0.08)' }}>
        <div style={{ maxWidth:'900px', margin:'0 auto', display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(200px, 1fr))', gap:'48px', textAlign:'center' }}>
          {STATS.map(({ to, suffix, label, sub, color }, i) => (
            <Reveal key={label} delay={i * 120}>
              <div style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(2.5rem, 5vw, 3.5rem)', fontWeight:800, color, letterSpacing:'-0.04em', lineHeight:1 }}>
                <AnimatedCounter to={to} suffix={suffix} />
              </div>
              <div style={{ fontSize:'13px', fontWeight:700, color:'rgba(223,226,235,0.85)', marginTop:'10px', letterSpacing:'0.06em', textTransform:'uppercase', fontFamily:'Space Grotesk, sans-serif' }}>{label}</div>
              <div style={{ fontSize:'11px', color:'rgba(141,144,162,0.6)', marginTop:'6px', letterSpacing:'0.04em' }}>{sub}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── FEATURES: 3-PANEL ALTERNATING ────────────────────────────── */}
      <section style={{ padding:'120px 2rem', maxWidth:'1200px', margin:'0 auto', position:'relative', zIndex:10 }}>
        <Reveal>
          <div style={{ textAlign:'center', marginBottom:'72px' }}>
            <span style={{ fontSize:'11px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, letterSpacing:'0.2em', color:'rgba(183,196,255,0.5)', textTransform:'uppercase' }}>Core Capabilities</span>
            <h2 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(2rem, 4vw, 3rem)', fontWeight:800, letterSpacing:'-0.04em', color:'#dfe2eb', marginTop:'12px', lineHeight:1.1 }}>
              Everything in One Platform
            </h2>
          </div>
        </Reveal>

        <div style={{ display:'flex', flexDirection:'column', gap:'80px' }}>
          {FEATURES.map(({ icon: Icon, accent, bg, title, desc, cta, to }, i) => (
            <Reveal key={title} delay={0} from={i % 2 === 0 ? 'left' : 'right'}>
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))', gap:'48px', alignItems:'center', direction: i % 2 === 1 ? 'rtl' : 'ltr' }}>
                {/* Icon panel */}
                <div style={{
                  direction:'ltr', borderRadius:'24px', border:`1px solid ${accent}18`, background: bg,
                  display:'flex', alignItems:'center', justifyContent:'center', minHeight:'220px', position:'relative', overflow:'hidden',
                  backdropFilter:'blur(12px)',
                }}>
                  <div style={{ position:'absolute', inset:0, background:`radial-gradient(ellipse at 50% 50%, ${accent}12, transparent 70%)` }} />
                  <Icon style={{ width:'72px', height:'72px', color: accent, position:'relative', zIndex:1 }} strokeWidth={0.8} />
                </div>
                {/* Text */}
                <div style={{ direction:'ltr' }}>
                  <span style={{ fontSize:'11px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, letterSpacing:'0.18em', color: accent, textTransform:'uppercase', opacity:0.7 }}>Feature</span>
                  <h3 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(1.6rem, 3vw, 2.2rem)', fontWeight:800, letterSpacing:'-0.03em', color:'#dfe2eb', marginTop:'10px', marginBottom:'16px', lineHeight:1.15 }}>{title}</h3>
                  <p style={{ color:'rgba(195,197,217,0.75)', lineHeight:1.75, fontSize:'15px', marginBottom:'28px' }}>{desc}</p>
                  <button onClick={() => navigate(to)} style={{
                    display:'inline-flex', alignItems:'center', gap:'6px', padding:'11px 22px', borderRadius:'10px',
                    fontFamily:'Space Grotesk, sans-serif', fontWeight:700, fontSize:'13px', cursor:'pointer',
                    border:`1px solid ${accent}30`, background:`${accent}08`, color: accent,
                    letterSpacing:'0.04em', transition:'background 0.2s, border-color 0.2s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background=`${accent}15`; e.currentTarget.style.borderColor=`${accent}50`; }}
                  onMouseLeave={e => { e.currentTarget.style.background=`${accent}08`; e.currentTarget.style.borderColor=`${accent}30`; }}>
                    {cta} <ChevronRight style={{ width:'14px' }} />
                  </button>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── HOW IT WORKS: CINEMATIC PIPELINE ─────────────────────────── */}
      <section style={{ padding:'120px 2rem', background:'rgba(4,6,12,0.7)', backdropFilter:'blur(24px)', borderTop:'1px solid rgba(183,196,255,0.08)', borderBottom:'1px solid rgba(183,196,255,0.08)', overflow:'hidden', position:'relative' }}>
        {/* Background glow */}
        <div style={{ position:'absolute', left:'50%', top:'50%', transform:'translate(-50%,-50%)', width:'600px', height:'600px', borderRadius:'50%', background:'radial-gradient(circle, rgba(0,82,255,0.07), transparent 70%)', pointerEvents:'none' }} />

        <div style={{ maxWidth:'1100px', margin:'0 auto', position:'relative', zIndex:1 }}>
          <Reveal>
            <div style={{ textAlign:'center', marginBottom:'80px' }}>
              <span style={{ fontSize:'11px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, letterSpacing:'0.2em', color:'rgba(183,196,255,0.5)', textTransform:'uppercase' }}>Architecture</span>
              <h2 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(2rem, 4vw, 3rem)', fontWeight:800, letterSpacing:'-0.04em', color:'#dfe2eb', marginTop:'12px' }}>
                How It Works
              </h2>
              <p style={{ color:'rgba(195,197,217,0.6)', maxWidth:'550px', margin:'16px auto 0', lineHeight:1.7, fontSize:'15px' }}>
                A three-tier data pipeline turns raw ADS-B signals into plain-language flight intelligence.
              </p>
            </div>
          </Reveal>

          <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))', gap:'24px' }}>
            {PIPELINE.map(({ num, color, icon: Icon, title, body }, i) => (
              <Reveal key={num} delay={i * 150}>
                <div style={{
                  padding:'32px', borderRadius:'20px', height:'100%',
                  background:'rgba(16,21,32,0.7)', backdropFilter:'blur(16px)',
                  border:`1px solid ${color}18`,
                  transition:'border-color 0.3s',
                }}
                onMouseEnter={e => e.currentTarget.style.borderColor=`${color}35`}
                onMouseLeave={e => e.currentTarget.style.borderColor=`${color}18`}>
                  <div style={{ display:'flex', alignItems:'center', gap:'12px', marginBottom:'20px' }}>
                    <div style={{ width:'40px', height:'40px', borderRadius:'10px', display:'flex', alignItems:'center', justifyContent:'center', background:`${color}10`, border:`1px solid ${color}20` }}>
                      <Icon style={{ width:'18px', height:'18px', color }} strokeWidth={1.5} />
                    </div>
                    <span style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'11px', fontWeight:900, color, letterSpacing:'0.2em', textTransform:'uppercase' }}>{num}</span>
                  </div>
                  <h3 style={{ fontFamily:'Space Grotesk, sans-serif', fontWeight:800, fontSize:'1.2rem', color:'#dfe2eb', marginBottom:'14px', letterSpacing:'-0.02em' }}>{title}</h3>
                  <p style={{ color:'rgba(141,144,162,0.75)', lineHeight:1.75, fontSize:'13.5px' }}>{body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* ── TECH STACK GRID ──────────────────────────────────────────── */}
      <section style={{ padding:'140px 2rem 120px', maxWidth:'1100px', margin:'0 auto', position:'relative', zIndex:10 }}>
        <Reveal>
          <div style={{ marginBottom:'60px' }}>
            <span style={{ fontSize:'11px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, letterSpacing:'0.2em', color:'rgba(183,196,255,0.5)', textTransform:'uppercase' }}>Under the Hood</span>
            <h2 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(2rem, 4vw, 2.8rem)', fontWeight:800, letterSpacing:'-0.04em', color:'#dfe2eb', marginTop:'12px' }}>
              Built for Accuracy
            </h2>
            <p style={{ color:'rgba(195,197,217,0.6)', maxWidth:'480px', marginTop:'14px', lineHeight:1.7, fontSize:'15px' }}>
              Every component was chosen to ensure low latency, high accuracy, and zero external fees for end users.
            </p>
          </div>
        </Reveal>

        <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill, minmax(240px, 1fr))', gap:'16px' }}>
          {TECH_STACK.map(({ icon: Icon, label, desc }, i) => (
            <Reveal key={label} delay={i * 80}>
              <div style={{
                padding:'24px', borderRadius:'16px', cursor:'default',
                background:'rgba(18,22,32,0.6)', backdropFilter:'blur(12px)',
                border:'1px solid rgba(183,196,255,0.06)', transition:'border-color 0.25s, transform 0.25s',
                display:'flex', alignItems:'flex-start', gap:'16px',
              }}
              onMouseEnter={e => { e.currentTarget.style.borderColor='rgba(183,196,255,0.18)'; e.currentTarget.style.transform='translateY(-2px)'; }}
              onMouseLeave={e => { e.currentTarget.style.borderColor='rgba(183,196,255,0.06)'; e.currentTarget.style.transform='none'; }}>
                <div style={{ width:'38px', height:'38px', borderRadius:'10px', display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(183,196,255,0.06)', border:'1px solid rgba(183,196,255,0.1)', flexShrink:0 }}>
                  <Icon style={{ width:'18px', height:'18px', color:'#b7c4ff' }} strokeWidth={1.5} />
                </div>
                <div>
                  <div style={{ fontFamily:'Space Grotesk, sans-serif', fontWeight:700, fontSize:'14px', color:'#dfe2eb' }}>{label}</div>
                  <div style={{ fontSize:'12px', color:'rgba(141,144,162,0.7)', marginTop:'4px', lineHeight:1.5 }}>{desc}</div>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────── */}
      <section style={{ padding:'100px 2rem', maxWidth:'800px', margin:'0 auto', position:'relative', zIndex:10 }}>
        <Reveal>
          <div style={{ textAlign:'center', marginBottom:'60px' }}>
            <span style={{ fontSize:'11px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, letterSpacing:'0.2em', color:'rgba(183,196,255,0.5)', textTransform:'uppercase' }}>Questions</span>
            <h2 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(1.8rem, 3.5vw, 2.5rem)', fontWeight:800, letterSpacing:'-0.04em', color:'#dfe2eb', marginTop:'12px' }}>
              Frequently Asked
            </h2>
          </div>
        </Reveal>

        <div style={{ display:'flex', flexDirection:'column', gap:'10px' }}>
          {FAQ.map(({ q, a }, i) => (
            <Reveal key={i} delay={i * 80}>
              <div style={{ borderRadius:'14px', background:'rgba(16,20,28,0.7)', backdropFilter:'blur(12px)', border:'1px solid rgba(183,196,255,0.07)', overflow:'hidden', transition:'border-color 0.25s' }}>
                <button
                  onClick={() => setOpenFaq(openFaq === i ? null : i)}
                  style={{ width:'100%', display:'flex', justifyContent:'space-between', alignItems:'center', padding:'20px 24px', background:'none', border:'none', cursor:'pointer', gap:'16px', textAlign:'left' }}>
                  <span style={{ fontFamily:'Space Grotesk, sans-serif', fontWeight:700, fontSize:'15px', color:'#dfe2eb' }}>{q}</span>
                  <ChevronRight style={{ width:'16px', height:'16px', color:'#b7c4ff', flexShrink:0, transform: openFaq === i ? 'rotate(90deg)' : 'none', transition:'transform 0.25s' }} />
                </button>
                {openFaq === i && (
                  <div style={{ padding:'0 24px 20px', color:'rgba(195,197,217,0.7)', fontSize:'14px', lineHeight:1.75, borderTop:'1px solid rgba(183,196,255,0.06)', paddingTop:'16px', marginTop:0 }}>
                    {a}
                  </div>
                )}
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ── FINAL CTA ────────────────────────────────────────────────── */}
      <section style={{ padding:'80px 2rem 140px', maxWidth:'1100px', margin:'0 auto' }}>
        <Reveal>
          <div style={{
            padding:'80px 48px', borderRadius:'28px', textAlign:'center', position:'relative', overflow:'hidden',
            background:'linear-gradient(140deg, #050c1f 0%, #08183d 50%, #060e26 100%)',
            border:'1px solid rgba(183,196,255,0.1)',
          }}>
            <div style={{ position:'absolute', inset:0, background:'radial-gradient(ellipse at 50% 0%, rgba(0,82,255,0.22), transparent 60%)', pointerEvents:'none' }} />
            <div style={{ position:'absolute', bottom:0, left:'50%', transform:'translateX(-50%)', width:'60%', height:'1px', background:'linear-gradient(90deg, transparent, rgba(183,196,255,0.2), transparent)' }} />
            <div style={{ position:'relative', zIndex:1 }}>
              <h2 style={{ fontFamily:'Space Grotesk, sans-serif', fontSize:'clamp(2rem, 4vw, 3rem)', fontWeight:800, letterSpacing:'-0.04em', color:'#dfe2eb', marginBottom:'16px' }}>
                Start Tracking in Seconds
              </h2>
              <p style={{ color:'rgba(195,197,217,0.6)', maxWidth:'480px', margin:'0 auto 36px', lineHeight:1.75, fontSize:'15px' }}>
                Enter any Indian domestic callsign — get live telemetry, schedule data, and an AI delay forecast instantly. No account, no API key, no fees.
              </p>
              <div style={{ display:'flex', flexWrap:'wrap', justifyContent:'center', gap:'12px' }}>
                <button onClick={() => navigate('/dashboard')} style={{
                  padding:'14px 32px', borderRadius:'12px', fontWeight:800, fontSize:'14px', cursor:'pointer', border:'none',
                  background:'linear-gradient(135deg, #b7c4ff 0%, #0052ff 100%)', color:'#001452',
                  fontFamily:'Space Grotesk, sans-serif', display:'flex', alignItems:'center', gap:'8px', letterSpacing:'0.02em',
                  transition:'opacity 0.2s, transform 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.opacity='0.9'; e.currentTarget.style.transform='translateY(-1px)'; }}
                onMouseLeave={e => { e.currentTarget.style.opacity='1'; e.currentTarget.style.transform='none'; }}>
                  <Plane style={{ width:'16px' }} strokeWidth={2} /> Track a Flight
                </button>
                <button onClick={() => navigate('/map')} style={{
                  padding:'14px 28px', borderRadius:'12px', fontWeight:700, fontSize:'14px', cursor:'pointer',
                  background:'transparent', border:'1px solid rgba(183,196,255,0.2)', color:'#b7c4ff',
                  fontFamily:'Space Grotesk, sans-serif', display:'flex', alignItems:'center', gap:'8px',
                  transition:'background 0.2s, border-color 0.2s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background='rgba(183,196,255,0.08)'; e.currentTarget.style.borderColor='rgba(183,196,255,0.35)'; }}
                onMouseLeave={e => { e.currentTarget.style.background='transparent'; e.currentTarget.style.borderColor='rgba(183,196,255,0.2)'; }}>
                  <Globe style={{ width:'16px' }} strokeWidth={1.5} /> Globe Radar
                </button>
                <button onClick={() => navigate('/analytics')} style={{
                  padding:'14px 28px', borderRadius:'12px', fontWeight:700, fontSize:'14px', cursor:'pointer',
                  background:'transparent', border:'1px solid rgba(67,70,86,0.35)', color:'rgba(195,197,217,0.6)',
                  fontFamily:'Space Grotesk, sans-serif', display:'flex', alignItems:'center', gap:'8px',
                  transition:'background 0.2s',
                }}
                onMouseEnter={e => e.currentTarget.style.background='rgba(255,255,255,0.04)'}
                onMouseLeave={e => e.currentTarget.style.background='transparent'}>
                  <BarChart3 style={{ width:'16px' }} strokeWidth={1.5} /> Analytics
                </button>
              </div>
            </div>
          </div>
        </Reveal>
      </section>

      {/* ── FOOTER ────────────────────────────────────────────────────── */}
      <footer style={{ background:'#040810', borderTop:'1px solid rgba(183,196,255,0.06)', padding:'60px 2rem 32px' }}>
        <div style={{ maxWidth:'1100px', margin:'0 auto', display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(180px, 1fr))', gap:'40px', marginBottom:'48px' }}>
          <div style={{ gridColumn: 'span 1' }}>
            <button onClick={() => navigate('/')} style={{ display:'flex', alignItems:'center', gap:'10px', background:'none', border:'none', cursor:'pointer', marginBottom:'14px' }}>
              <div style={{ width:'30px', height:'30px', borderRadius:'8px', display:'flex', alignItems:'center', justifyContent:'center', background:'rgba(183,196,255,0.08)', border:'1px solid rgba(183,196,255,0.15)' }}>
                <Plane style={{ width:'14px', color:'#b7c4ff' }} strokeWidth={1.5} />
              </div>
              <span style={{ fontFamily:'Space Grotesk, sans-serif', fontWeight:700, fontSize:'14px', color:'#dfe2eb' }}>AeroReliability</span>
            </button>
            <p style={{ fontSize:'12px', color:'rgba(141,144,162,0.5)', lineHeight:1.7, maxWidth:'220px' }}>
              Open Indian domestic aviation intelligence. Live ADS-B · AI delay prediction · Bronze → Silver → Gold pipeline.
            </p>
            <div style={{ display:'flex', gap:'6px', flexWrap:'wrap', marginTop:'14px' }}>
              {AIRLINES.map(({ code, clr }) => (
                <span key={code} style={{ fontSize:'10px', fontFamily:'Space Grotesk, sans-serif', fontWeight:700, padding:'3px 8px', borderRadius:'4px', background:'rgba(255,255,255,0.04)', border:'1px solid rgba(255,255,255,0.06)', color: clr, letterSpacing:'0.06em' }}>{code}</span>
              ))}
            </div>
          </div>

          {[
            { title: 'Platform', links: [['Flight Search','/dashboard'],['Globe Radar','/map'],['Fleet Analytics','/analytics']] },
            { title: 'Data Sources', links: [['OpenSky Network','#'],['ADSB.lol','#'],['Commercial API','#']] },
            { title: 'Info', links: [['How It Works','#'],['API Reference','#'],['Privacy','#']] },
          ].map(({ title, links }) => (
            <div key={title}>
              <h4 style={{ fontFamily:'Space Grotesk, sans-serif', fontWeight:700, fontSize:'12px', color:'#dfe2eb', marginBottom:'16px', letterSpacing:'0.1em', textTransform:'uppercase' }}>{title}</h4>
              <ul style={{ listStyle:'none', padding:0, margin:0, display:'flex', flexDirection:'column', gap:'10px' }}>
                {links.map(([l, to]) => (
                  <li key={l}>
                    <button onClick={() => to !== '#' && navigate(to)} style={{ background:'none', border:'none', cursor:'pointer', fontSize:'13px', color:'rgba(141,144,162,0.55)', fontFamily:'Inter, sans-serif', transition:'color 0.2s', padding:0 }}
                    onMouseEnter={e => e.target.style.color='#b7c4ff'}
                    onMouseLeave={e => e.target.style.color='rgba(141,144,162,0.55)'}>
                      {l}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div style={{ borderTop:'1px solid rgba(183,196,255,0.05)', paddingTop:'24px', display:'flex', flexWrap:'wrap', justifyContent:'space-between', alignItems:'center', gap:'12px' }}>
          <p style={{ fontSize:'11px', color:'rgba(141,144,162,0.3)', fontFamily:'Inter, sans-serif' }}>
            © 2024 Aviation Reliability Intelligence · Data from OpenSky Network & ADSB.lol
          </p>
          <p style={{ fontSize:'10px', color:'rgba(141,144,162,0.2)', fontFamily:'Space Grotesk, sans-serif', letterSpacing:'0.12em', textTransform:'uppercase' }}>
            FastAPI 2.0 · PostgreSQL 15 · React 19 · scikit-learn
          </p>
        </div>
      </footer>

      {/* ── Global keyframes ────────────────────────────────────────── */}
      <style>{`
        @keyframes fadeInDown { from { opacity:0; transform:translateY(-16px); } to { opacity:1; transform:none; } }
        @keyframes fadeInUp   { from { opacity:0; transform:translateY(24px);  } to { opacity:1; transform:none; } }
        @keyframes bounce     { 0%,100%{transform:translateY(0)} 50%{transform:translateY(6px)} }
        @keyframes pulse      { 0%,100%{opacity:1;box-shadow:0 0 8px #b7c4ff} 50%{opacity:0.5;box-shadow:0 0 16px #b7c4ff} }
        @keyframes takeoffFlight {
          0%   { bottom: 12%; left: -8%;  opacity: 0; }
          8%   { opacity: 1; }
          85%  { opacity: 1; }
          100% { bottom: 72%; left: 105%; opacity: 0; }
        }
        @keyframes trailFade {
          0%   { opacity: 0; }
          15%  { opacity: 0.6; }
          75%  { opacity: 0.4; }
          100% { opacity: 0; }
        }
        input::placeholder { color: rgba(141,144,162,0.45); }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(67,70,86,0.6); border-radius: 10px; }
      `}</style>
    </div>
  );
}

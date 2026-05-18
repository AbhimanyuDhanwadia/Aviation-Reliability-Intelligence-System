/**
 * OverviewView.jsx — Hero + Bento Grid with ScrollTrigger-style reveals
 * and mouse-tracking radial gradient spotlight on cards.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Globe, Map, Brain, BarChart3, Satellite, Database, ChevronRight, ArrowDown, Plane, Search } from 'lucide-react';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

function useScrollReveal(threshold = 0.12) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => { if (e.isIntersecting) { setVisible(true); io.disconnect(); } },
      { threshold }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, visible];
}

function Reveal({ children, delay = 0, className = '' }) {
  const [ref, visible] = useScrollReveal();
  return (
    <div ref={ref} className={className} style={{
      opacity: visible ? 1 : 0,
      transform: visible ? 'translateY(0)' : 'translateY(48px)',
      transition: `opacity 0.7s ease ${delay}ms, transform 0.7s ease ${delay}ms`,
    }}>
      {children}
    </div>
  );
}

function AnimatedCounter({ to, suffix = '' }) {
  const [val, setVal] = useState(() => (isNaN(Number(to)) ? to : 0));
  const [ref, visible] = useScrollReveal(0.3);
  useEffect(() => {
    if (!visible) return;
    const target = Number(to);
    if (isNaN(target)) return;
    const start = performance.now();
    const dur = 1600;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / dur);
      const ease = 1 - Math.pow(1 - t, 3);
      setVal(Math.round(ease * target));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [visible, to]);
  return <span ref={ref}>{typeof val === 'number' ? val.toLocaleString() : val}{suffix}</span>;
}

function BentoCard({ accent, title, desc, cta, onClick }) {
  const cardRef = useRef(null);
  const spotRef = useRef(null);

  const onMouseMove = useCallback((e) => {
    if (!cardRef.current || !spotRef.current) return;
    const r = cardRef.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    const y = ((e.clientY - r.top) / r.height) * 100;
    cardRef.current.style.setProperty('--mx', `${x}%`);
    cardRef.current.style.setProperty('--my', `${y}%`);
  }, []);

  return (
    <div ref={cardRef} className="bento-card" onMouseMove={onMouseMove} onClick={onClick}
      style={{ padding: '28px', minHeight: 200, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <div className="spotlight" />
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{
          width: 40, height: 40, borderRadius: 12,
          background: `${accent}14`, border: `1px solid ${accent}22`,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
        </div>
        <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: '1rem', color: '#dfe2eb' }}>{title}</h3>
      </div>
      <p style={{ color: 'rgba(141,144,162,0.75)', fontSize: 13, lineHeight: 1.7, margin: '16px 0' }}>{desc}</p>
      <button style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 11,
        letterSpacing: '0.06em', textTransform: 'uppercase',
        color: accent, background: 'transparent', border: 'none', cursor: 'pointer', padding: 0,
      }}>
        {cta} <ChevronRight style={{ width: 12 }} />
      </button>
    </div>
  );
}

const STATS = [
  { to: 5,   suffix: '',    label: 'Airlines',       sub: 'AI · 6E · SG · UK · G8', color: '#b7c4ff' },
  { to: 60,  suffix: 's',   label: 'Data Harvest',   sub: '1-min ML harvester cycle', color: '#ffb77d' },
  { to: 3,   suffix: '-Tier', label: 'Pipeline',     sub: 'Bronze → Silver → Gold',  color: '#b7c4ff' },
];

export default function OverviewView({ onTabChange }) {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const heroRef = useRef(null);
  const headlineRef = useRef(null);

  useEffect(() => {
    const onMove = (e) => {
      setMousePos({ x: (e.clientX / window.innerWidth - 0.5) * 2, y: (e.clientY / window.innerHeight - 0.5) * 2 });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, []);

  // Clip-path text reveal on mount
  useEffect(() => {
    if (!headlineRef.current) return;
    headlineRef.current.style.clipPath = 'inset(0 0 100% 0)';
    headlineRef.current.style.transition = 'none';
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        headlineRef.current.style.clipPath = 'inset(0 0 0% 0)';
        headlineRef.current.style.transition = 'clip-path 1.1s cubic-bezier(0.16, 1, 0.3, 1) 0.3s';
      });
    });
  }, []);

  const BENTO = [
    { icon: Map, accent: '#7dd3fc', title: '3D Live Radar', desc: 'Every active Indian domestic aircraft on a real-time Leaflet map — altitude-coded, refreshed every 60s.', cta: 'Open Radar', tab: 'radar' },
    { icon: Search, accent: '#b7c4ff', title: 'Track Any Flight', desc: 'Search by IATA callsign. Get live ADS-B telemetry merged with FlightRadar24 schedule data.', cta: 'Search Now', tab: 'track' },
    { icon: Brain, accent: '#ffb77d', title: 'AI Delay Forecast', desc: 'Random Forest model predicts delay in milliseconds — no cloud calls, no latency.', cta: 'Try It', tab: 'track' },
    { icon: BarChart3, accent: '#86efac', title: 'Fleet Analytics', desc: 'Gold-tier PostgreSQL layer — pre-aggregated on-time rates, delay attribution by airline & airport.', cta: 'View Metrics', tab: 'analytics' },
  ];

  const handleSearch = (e) => {
    e.preventDefault();
    if (searchQuery.trim()) onTabChange('track', searchQuery.trim());
  };

  return (
    <div style={{ background: '#040508', minHeight: '100vh', overflowX: 'hidden' }}>
      {/* Hero */}
      <section ref={heroRef} style={{ position: 'relative', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {/* Backgrounds */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
          <div style={{ position: 'absolute', inset: 0, backgroundImage: 'url(/bg-scrolly.png), linear-gradient(180deg, #0a0e1c 0%, #040508 100%)', backgroundSize: 'cover', backgroundPosition: 'center top', opacity: 0.35,
            transform: `translateY(${mousePos.y * 12}px)`, transition: 'transform 0.6s ease' }} />
          <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 50% 40%, rgba(4,6,12,0.3) 0%, rgba(4,6,12,0.75) 60%, rgba(2,4,8,0.97) 100%)' }} />
          <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(ellipse at ${50 + mousePos.x * 10}% ${45 + mousePos.y * 7}%, rgba(0,82,255,0.2) 0%, transparent 60%)`, transition: 'background 0.4s ease' }} />
          <div style={{ position: 'absolute', inset: 0, opacity: 0.04, backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
          <div style={{ position: 'absolute', bottom: 0, left: '50%', transform: 'translateX(-50%)', width: '70vw', height: 1, background: 'linear-gradient(90deg, transparent, rgba(0,82,255,0.35), transparent)', boxShadow: '0 0 50px 20px rgba(0,82,255,0.1)' }} />
        </div>



        {/* Hero content */}
        <div style={{ position: 'relative', zIndex: 10, maxWidth: 920, margin: '0 auto', padding: '0 2rem', textAlign: 'center', paddingTop: 160 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '6px 14px', borderRadius: 100,
            border: '1px solid rgba(183,196,255,0.18)', background: 'rgba(183,196,255,0.05)', marginBottom: 36,
            animation: 'fadeInDown 0.8s ease' }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#b7c4ff', boxShadow: '0 0 8px #b7c4ff', animation: 'pulse 2s infinite' }} />
            <span style={{ fontSize: 11, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.16em', color: '#b7c4ff', textTransform: 'uppercase' }}>
              Indian Airspace · Live Intelligence
            </span>
          </div>

          <div ref={headlineRef} style={{ clipPath: 'inset(0 0 0% 0)' }}>
            <h1 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(2.8rem, 7.5vw, 5.2rem)', fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05, marginBottom: 24 }}>
              <span style={{ color: '#dfe2eb' }}>Indian Airspace,</span><br />
              <span className="gradient-text">Decoded in Real-Time.</span>
            </h1>
          </div>

          <p style={{ fontSize: 'clamp(0.95rem, 2vw, 1.15rem)', color: 'rgba(223,226,235,0.6)', maxWidth: 560, margin: '0 auto 36px', lineHeight: 1.75, fontWeight: 300, animation: 'fadeInUp 0.9s ease 0.3s both' }}>
            Live ADS-B telemetry · FlightRadar24 schedule data · AI delay prediction<br />
            <span style={{ fontSize: 12, fontFamily: 'Space Grotesk, sans-serif', letterSpacing: '0.05em', color: 'rgba(183,196,255,0.4)' }}>
              Air India · IndiGo · SpiceJet · Vistara · Go First
            </span>
          </p>

          {/* Search bar */}
          <form onSubmit={handleSearch} style={{ maxWidth: 520, margin: '0 auto 16px', animation: 'fadeInUp 0.9s ease 0.4s both' }}>
            <div style={{ display: 'flex', alignItems: 'stretch', gap: 8, background: 'rgba(42,47,58,0.55)', backdropFilter: 'blur(20px)', borderRadius: 16, padding: 6, border: '1px solid rgba(183,196,255,0.12)', boxShadow: '0 0 60px rgba(0,82,255,0.1)' }}>
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(10,14,22,0.6)', borderRadius: 10, padding: '0 16px', minHeight: 48 }}>
                <Plane style={{ width: 17, height: 17, color: '#b7c4ff', flexShrink: 0 }} strokeWidth={1.5} />
                <input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Try AI-204, 6E-2187, SG-151…"
                  style={{ background: 'transparent', border: 'none', outline: 'none', color: '#dfe2eb', fontSize: 14, width: '100%', height: '100%', fontFamily: 'Inter, sans-serif' }} />
              </div>
              <button type="submit" style={{
                padding: '0 28px', borderRadius: 10, fontWeight: 700, fontSize: 13, cursor: 'pointer', border: 'none',
                background: 'linear-gradient(135deg, #b7c4ff 0%, #0052ff 100%)', color: '#001452',
                fontFamily: 'Space Grotesk, sans-serif', flexShrink: 0, transition: 'opacity 0.2s',
                height: 48
              }}>Track</button>
            </div>
          </form>

          <div style={{ marginTop: 48, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, animation: 'fadeInUp 0.9s ease 0.7s both' }}>
            <span style={{ fontSize: 10, color: 'rgba(141,144,162,0.35)', letterSpacing: '0.2em', textTransform: 'uppercase', fontFamily: 'Space Grotesk, sans-serif' }}>Scroll to explore</span>
            <ArrowDown style={{ width: 16, color: 'rgba(183,196,255,0.3)', animation: 'bounce 2s infinite' }} />
          </div>
        </div>
      </section>

      {/* Stats band */}
      <section style={{ padding: '80px 2rem', background: 'rgba(4,6,12,0.85)', backdropFilter: 'blur(20px)', borderTop: '1px solid rgba(183,196,255,0.08)', borderBottom: '1px solid rgba(183,196,255,0.08)' }}>
        <div style={{ maxWidth: 900, margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 48, textAlign: 'center' }}>
          {STATS.map(({ to, suffix, label, sub, color }, i) => (
            <Reveal key={label} delay={i * 120}>
              <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(2.5rem, 5vw, 3.5rem)', fontWeight: 800, color, letterSpacing: '-0.04em', lineHeight: 1 }}>
                <AnimatedCounter to={to} suffix={suffix} />
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'rgba(223,226,235,0.85)', marginTop: 10, letterSpacing: '0.06em', textTransform: 'uppercase', fontFamily: 'Space Grotesk, sans-serif' }}>{label}</div>
              <div style={{ fontSize: 11, color: 'rgba(141,144,162,0.6)', marginTop: 6 }}>{sub}</div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Bento grid */}
      <section style={{ padding: '120px 2rem', maxWidth: 1200, margin: '0 auto' }}>
        <Reveal>
          <div style={{ textAlign: 'center', marginBottom: 72 }}>
            <span style={{ fontSize: 11, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.2em', color: 'rgba(183,196,255,0.5)', textTransform: 'uppercase' }}>What You Can Do</span>
            <h2 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 800, letterSpacing: '-0.04em', color: '#dfe2eb', marginTop: 12 }}>
              Five Powerful Workspaces
            </h2>
          </div>
        </Reveal>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 20 }}>
          {[
            { icon: Map, accent: '#7dd3fc', title: '3D Live Radar', desc: 'Every active Indian domestic aircraft on a real-time Leaflet map — altitude-coded, refreshed every 60s.', cta: 'Open Radar', tab: 'radar' },
            { icon: Search, accent: '#b7c4ff', title: 'Track Any Flight', desc: 'Search by IATA callsign. Get live ADS-B telemetry merged with FlightRadar24 schedule data.', cta: 'Search Now', tab: 'track' },
            { icon: Brain, accent: '#ffb77d', title: 'AI Delay Forecast', desc: 'Random Forest model predicts delay in milliseconds — no cloud calls, no latency.', cta: 'Try It', tab: 'track' },
            { icon: BarChart3, accent: '#86efac', title: 'Fleet Analytics', desc: 'Gold-tier PostgreSQL layer — pre-aggregated on-time rates, delay attribution by airline & airport.', cta: 'View Metrics', tab: 'analytics' },
            { accent: '#c084fc', title: 'Data Console', desc: 'Real-time monitor for Bronze (Raw) & Silver (Curated) data layers. Inspect harvester logs & training sets.', cta: 'Inspect Streams', tab: 'data' },
          ].map(({ accent, title, desc, cta, tab }, i) => (
            <Reveal key={title} delay={i * 80}>
              <BentoCard accent={accent} title={title} desc={desc} cta={cta} onClick={() => onTabChange(tab)} />
            </Reveal>
          ))}
        </div>
      </section>

      {/* Pipeline */}
      <section style={{ padding: '100px 2rem', background: 'rgba(4,6,12,0.7)', borderTop: '1px solid rgba(183,196,255,0.08)' }}>
        <div style={{ maxWidth: 1100, margin: '0 auto' }}>
          <Reveal>
            <div style={{ textAlign: 'center', marginBottom: 72 }}>
              <span style={{ fontSize: 11, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.2em', color: 'rgba(183,196,255,0.5)', textTransform: 'uppercase' }}>Architecture</span>
              <h2 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(2rem, 4vw, 3rem)', fontWeight: 800, letterSpacing: '-0.04em', color: '#dfe2eb', marginTop: 12 }}>Bronze → Silver → Gold</h2>
              <p style={{ color: 'rgba(195,197,217,0.55)', maxWidth: 500, margin: '16px auto 0', lineHeight: 1.7, fontSize: 15 }}>A three-tier data pipeline turns raw ADS-B signals into plain-language flight intelligence.</p>
            </div>
          </Reveal>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}>
            {[
              { num: '01', color: '#b7c4ff', Icon: Satellite, title: 'Signal Capture', body: 'APScheduler polls OpenSky Network and ADSB.lol every 5 minutes. The ML harvester runs every 60 seconds, writing raw physics telemetry to bronze.api_responses.' },
              { num: '02', color: '#ffb77d', Icon: Database, title: 'Cache & Merge', body: 'The Silver layer merges live ADS-B with FlightRadar24 schedule data. Cache hits return in <1ms. Misses trigger a live FR24 lookup and write back.' },
              { num: '03', color: '#86efac', Icon: BarChart3, title: 'Predict & Aggregate', body: 'A scikit-learn Random Forest predicts delay. APScheduler aggregates Silver records into the Gold layer hourly — per-airline, per-airport metrics.' },
            ].map(({ num, color, Icon: LocalIcon, title, body }, i) => (
              <Reveal key={num} delay={i * 130}>
                <div style={{ padding: 32, borderRadius: 20, background: 'rgba(16,21,32,0.7)', backdropFilter: 'blur(16px)', border: `1px solid ${color}18`, transition: 'border-color 0.3s' }}
                  onMouseEnter={e => e.currentTarget.style.borderColor = `${color}35`}
                  onMouseLeave={e => e.currentTarget.style.borderColor = `${color}18`}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                    <div style={{ width: 40, height: 40, borderRadius: 10, background: `${color}10`, border: `1px solid ${color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <LocalIcon style={{ width: 18, height: 18, color }} strokeWidth={1.5} />
                    </div>
                    <span style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 11, fontWeight: 900, color, letterSpacing: '0.2em', textTransform: 'uppercase' }}>{num}</span>
                  </div>
                  <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 800, fontSize: '1.15rem', color: '#dfe2eb', marginBottom: 12 }}>{title}</h3>
                  <p style={{ color: 'rgba(141,144,162,0.75)', lineHeight: 1.75, fontSize: 13.5 }}>{body}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

/**
 * FleetAnalyticsView.jsx — PostgreSQL Gold-tier pre-aggregated metrics.
 * Airline daily delay/on-time stats + airport throughput charts.
 */
import { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { BarChart3, TrendingUp, Plane, AlertCircle, RefreshCw } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

const AIRLINES = [
  { code: 'AI',  name: 'Air India',  color: '#b7c4ff' },
  { code: '6E',  name: 'IndiGo',     color: '#ffb77d' },
  { code: 'SG',  name: 'SpiceJet',   color: '#ffb4aa' },
  { code: 'UK',  name: 'Vistara',    color: '#86efac' },
  { code: 'G8',  name: 'Go First',   color: '#f9a8d4' },
];

const AIRPORTS = ['DEL','BOM','BLR','HYD','MAA','CCU'];

function useScrollReveal(threshold = 0.1) {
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

function Reveal({ children, delay = 0 }) {
  const [ref, visible] = useScrollReveal();
  return (
    <div ref={ref} style={{ opacity: visible ? 1 : 0, transform: visible ? 'translateY(0)' : 'translateY(40px)', transition: `opacity 0.6s ease ${delay}ms, transform 0.6s ease ${delay}ms` }}>
      {children}
    </div>
  );
}

function MetricCard({ label, value, unit, change, color = '#b7c4ff' }) {
  return (
    <div style={{ background: 'rgba(16,21,32,0.7)', backdropFilter: 'blur(16px)', borderRadius: 18, padding: '20px 22px', border: `1px solid ${color}18` }}>
      <div style={{ fontSize: 9, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.14em', marginBottom: 8, fontFamily: 'Space Grotesk, sans-serif' }}>{label}</div>
      <div style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '1.8rem', fontWeight: 800, color: '#dfe2eb', letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums' }}>
        {value ?? '—'}
        {unit && <span style={{ fontSize: 12, fontWeight: 400, color: 'rgba(141,144,162,0.5)', marginLeft: 5 }}>{unit}</span>}
      </div>
      {change != null && (
        <div style={{ fontSize: 11, color: change >= 0 ? '#4ade80' : '#f87171', marginTop: 6, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 600 }}>
          {change >= 0 ? '▲' : '▼'} {Math.abs(change)} vs prev day
        </div>
      )}
    </div>
  );
}

export default function FleetAnalyticsView() {
  const [selectedAirline, setSelectedAirline] = useState('AI');
  const [selectedAirport, setSelectedAirport] = useState('DEL');
  const [airlineData, setAirlineData]         = useState(null);
  const [airportData, setAirportData]         = useState(null);
  const [loading, setLoading]                 = useState(false);
  const [error, setError]                     = useState('');

  const fetch = async (airline, airport) => {
    setLoading(true); setError('');
    try {
      const [aRes, apRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/analytics/airline/${airline}`),
        axios.get(`${API_BASE}/analytics/airport/${airport}`),
      ]);
      if (aRes.status === 'fulfilled') setAirlineData(aRes.value.data);
      if (apRes.status === 'fulfilled') setAirportData(apRes.value.data);
    } catch {
      setError('Analytics data not yet available. Run the platform for at least one harvest cycle.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetch(selectedAirline, selectedAirport); }, [selectedAirline, selectedAirport]);

  const metrics = airlineData?.metrics || [];
  const latest = metrics[0];
  const airportMetrics = airportData?.metrics || [];

  const TooltipStyle = { background: '#0c1018', border: '1px solid rgba(183,196,255,0.15)', borderRadius: 12, color: '#dfe2eb', fontSize: 11 };

  return (
    <div style={{ minHeight: '100vh', background: '#040508', padding: '160px 24px 80px', maxWidth: 1200, margin: '0 auto' }}>
      {/* Header */}
      <Reveal>
        <div style={{ marginBottom: 48 }}>
          <span style={{ fontSize: 11, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.2em', color: 'rgba(183,196,255,0.45)', textTransform: 'uppercase' }}>Gold Layer</span>
          <h1 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: 'clamp(1.8rem, 4vw, 2.8rem)', fontWeight: 800, letterSpacing: '-0.03em', color: '#dfe2eb', marginTop: 10, marginBottom: 8 }}>
            Fleet <span className="gradient-text">Analytics</span>
          </h1>
          <p style={{ color: 'rgba(195,197,217,0.55)', fontSize: 15, maxWidth: 500, lineHeight: 1.7 }}>
            Pre-aggregated daily metrics from the PostgreSQL Gold schema — updated every hour.
          </p>
        </div>
      </Reveal>

      {/* Airline selector */}
      <Reveal delay={80}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 32 }}>
          {AIRLINES.map(({ code, name, color }) => (
            <button key={code} onClick={() => setSelectedAirline(code)} style={{
              display: 'flex', alignItems: 'center', gap: 8, padding: '9px 18px', borderRadius: 100,
              cursor: 'pointer', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 12,
              transition: 'all 0.2s', border: `1px solid ${code === selectedAirline ? color : `${color}22`}`,
              background: code === selectedAirline ? `${color}18` : 'transparent',
              color: code === selectedAirline ? color : 'rgba(141,144,162,0.6)',
            }}>
              <Plane style={{ width: 12, height: 12 }} strokeWidth={1.5} />
              {code} — {name}
            </button>
          ))}
          {loading && <RefreshCw style={{ width: 18, height: 18, color: '#b7c4ff', animation: 'spin 1s linear infinite', marginLeft: 8, alignSelf: 'center' }} />}
        </div>
      </Reveal>

      {error && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 18px', borderRadius: 14, background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.2)', color: '#fbbf24', fontSize: 13, marginBottom: 24 }}>
          <AlertCircle style={{ width: 18, height: 18, flexShrink: 0 }} />
          {error}
        </div>
      )}

      {/* Latest metrics */}
      {latest && (
        <>
          <Reveal delay={100}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16, marginBottom: 32 }}>
              <MetricCard label="Total Flights" value={latest.total_flights} color="#b7c4ff" />
              <MetricCard label="Avg Delay" value={latest.avg_delay_min} unit="min" color="#ffb77d" />
              <MetricCard label="On-Time %" value={latest.on_time_pct} unit="%" color="#4ade80" />
              <MetricCard label="Cancellations" value={latest.cancellation_count} color="#f87171" />
            </div>
          </Reveal>

          {/* Delay trend chart */}
          <Reveal delay={150}>
            <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, padding: 28, border: '1px solid rgba(183,196,255,0.1)', marginBottom: 32 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
                <TrendingUp style={{ width: 18, height: 18, color: '#b7c4ff' }} strokeWidth={1.5} />
                <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 11, color: '#dfe2eb', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                  {selectedAirline} — Avg Delay Trend (30 days)
                </h3>
              </div>
              <div style={{ height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={[...metrics].reverse()}>
                    <CartesianGrid stroke="rgba(183,196,255,0.05)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={d => d?.slice(5)} stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dy={8} />
                    <YAxis unit=" m" stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dx={-8} />
                    <Tooltip contentStyle={TooltipStyle} formatter={v => [`${v} min`, 'Avg Delay']} itemStyle={{ color: '#b7c4ff' }} />
                    <Line type="monotone" dataKey="avg_delay_min" stroke="#b7c4ff" strokeWidth={2} dot={{ r: 3, fill: '#040508', stroke: '#b7c4ff', strokeWidth: 2 }} activeDot={{ r: 5, fill: '#0052ff', stroke: '#fff', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Reveal>

          {/* On-time bar chart */}
          <Reveal delay={200}>
            <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, padding: 28, border: '1px solid rgba(183,196,255,0.1)', marginBottom: 48 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
                <BarChart3 style={{ width: 18, height: 18, color: '#86efac' }} strokeWidth={1.5} />
                <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 11, color: '#dfe2eb', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                  {selectedAirline} — On-Time % (30 days)
                </h3>
              </div>
              <div style={{ height: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[...metrics].reverse()}>
                    <CartesianGrid stroke="rgba(183,196,255,0.05)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={d => d?.slice(5)} stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dy={8} />
                    <YAxis unit="%" stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dx={-8} domain={[0, 100]} />
                    <Tooltip contentStyle={TooltipStyle} formatter={v => [`${v}%`, 'On-Time']} itemStyle={{ color: '#86efac' }} />
                    <Bar dataKey="on_time_pct" fill="#86efac" fillOpacity={0.75} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </Reveal>
        </>
      )}

      {/* Airport section */}
      <Reveal delay={250}>
        <div style={{ marginBottom: 28 }}>
          <h2 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '1.4rem', fontWeight: 800, color: '#dfe2eb', letterSpacing: '-0.02em', marginBottom: 16 }}>Airport Metrics</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 24 }}>
            {AIRPORTS.map(code => (
              <button key={code} onClick={() => setSelectedAirport(code)} style={{
                padding: '8px 16px', borderRadius: 100, cursor: 'pointer', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 12,
                border: `1px solid ${code === selectedAirport ? 'rgba(183,196,255,0.5)' : 'rgba(183,196,255,0.12)'}`,
                background: code === selectedAirport ? 'rgba(183,196,255,0.12)' : 'transparent',
                color: code === selectedAirport ? '#b7c4ff' : 'rgba(141,144,162,0.55)',
                transition: 'all 0.2s',
              }}>{code}</button>
            ))}
          </div>
        </div>
      </Reveal>

      {airportMetrics.length > 0 && (
        <Reveal delay={300}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 16, marginBottom: 32 }}>
            <MetricCard label="Departures" value={airportMetrics[0]?.departures} color="#b7c4ff" />
            <MetricCard label="Arrivals"   value={airportMetrics[0]?.arrivals}   color="#ffb77d" />
            <MetricCard label="Avg Delay"  value={airportMetrics[0]?.avg_delay_min} unit="min" color="#86efac" />
          </div>
          <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, padding: 28, border: '1px solid rgba(183,196,255,0.1)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 24 }}>
              <TrendingUp style={{ width: 18, height: 18, color: '#ffb77d' }} strokeWidth={1.5} />
              <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 11, color: '#dfe2eb', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
                {selectedAirport} — Throughput (30 days)
              </h3>
            </div>
            <div style={{ height: 220 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[...airportMetrics].reverse()}>
                  <CartesianGrid stroke="rgba(183,196,255,0.05)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={d => d?.slice(5)} stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dy={8} />
                  <YAxis stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 9, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} dx={-8} />
                  <Tooltip contentStyle={TooltipStyle} itemStyle={{ color: '#ffb77d' }} />
                  <Bar dataKey="departures" fill="#b7c4ff" fillOpacity={0.7} radius={[4, 4, 0, 0]} name="Departures" />
                  <Bar dataKey="arrivals"   fill="#ffb77d" fillOpacity={0.7} radius={[4, 4, 0, 0]} name="Arrivals" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Reveal>
      )}
    </div>
  );
}

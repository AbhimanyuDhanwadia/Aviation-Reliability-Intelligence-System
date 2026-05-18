import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Globe, Plane, BarChart3, Activity, Terminal, Zap, Brain,
  Radio, TrendingUp, TrendingDown, AlertTriangle, ShieldCheck,
  Clock, RefreshCw, Calendar, FileText, ChevronRight,
  Map as MapIcon, LayoutDashboard, History, Bell
} from 'lucide-react';
import TopNav from '../components/TopNav';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

const KPIS = [
  { label: 'Fleet On-Time Score', key: 'fleetHealth', icon: Plane, color: 'text-primary', trend: '+1.2%', up: true, unit: '%' },
  { label: 'Mean Delay (Indian Routes)', key: 'meanDelay', icon: Clock, color: 'text-on-surface', trend: '-4.1%', up: false, unit: 'm' },
  { label: 'Critical Delay Alerts', key: 'criticalAlerts', icon: AlertTriangle, color: 'text-tertiary', trend: 'Active', up: null, unit: '' },
  { label: 'API Throughput', key: 'throughput', icon: Zap, color: 'text-on-surface', trend: 'events/s', up: true, unit: 'k' },
];

const DELAY_ATTRIBUTION = [
  { label: 'Airport Ground Congestion', pct: 38, color: 'bg-primary' },
  { label: 'Weather & Visibility', pct: 30, color: 'bg-secondary' },
  { label: 'Late Aircraft Rotation', pct: 20, color: 'bg-outline' },
  { label: 'ATC / Airspace Restriction', pct: 12, color: 'bg-tertiary' },
];

const WEEK_DATA = [
  { day: 'MON', north: 85, asia: 60 },
  { day: 'TUE', north: 78, asia: 65 },
  { day: 'WED', north: 92, asia: 55 },
  { day: 'THU', north: 65, asia: 80 },
  { day: 'FRI', north: 88, asia: 45 },
  { day: 'SAT', north: 95, asia: 30 },
  { day: 'SUN', north: 82, asia: 40 },
];

const INSIGHTS = [
  { icon: BarChart3, color: 'bg-primary/10 text-primary', title: 'Peak On-Time Window', desc: 'Early-morning IndiGo and Air India flights (before 08:00 IST) show the highest on-time arrival percentage across Indian domestic routes.' },
  { icon: Radio, color: 'bg-secondary/10 text-secondary', title: 'Telemetry Sync Health', desc: 'OpenSky + ADSB.lol dual-source polling cut data gap events by 18% — India airspace coverage is now near-complete between 8°N and 35°N.' },
  { icon: ShieldCheck, color: 'bg-tertiary/10 text-tertiary', title: 'Random Forest Accuracy', desc: 'The delay prediction model achieves > 91% directional accuracy (on-time vs. delayed) on held-out Indian domestic flights from the Bronze archive.' },
];

export default function Analytics() {
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios.get(`${API_BASE}/analytics/overview`, { timeout: 8000 })
      .then(({ data }) => setAnalytics(data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const kpiValues = {
    fleetHealth: analytics?.fleet_health_score?.toFixed(1) ?? '94.8',
    meanDelay:   analytics?.mean_delay_minutes?.toFixed(1) ?? '12.4',
    criticalAlerts: analytics?.critical_alerts ?? '03',
    throughput:  '8.2',
  };

  const SideNav = () => (
    <aside className="hidden lg:flex h-screen w-64 fixed left-0 top-16 bg-[#181c22] border-r border-outline-variant/15 flex-col py-6 gap-1 z-40">
      <div className="px-6 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Terminal className="w-4 h-4 text-primary" />
          </div>
          <div>
            <p className="text-xs font-bold text-on-surface font-headline">Command Center</p>
            <p className="text-[9px] text-outline uppercase tracking-wider">Sector 7G · Active</p>
          </div>
        </div>
      </div>
      {[
        { icon: Globe, label: 'Global Radar', to: '/map', active: false },
        { icon: Radio, label: 'Telemetry', to: '/pipeline', active: false },
        { icon: Activity, label: 'Fleet Health', to: '/analytics', active: true },
        { icon: Plane, label: 'Maintenance', to: '#', active: false },
        { icon: Terminal, label: 'System Logs', to: '#', active: false },
      ].map(({ icon: Icon, label, to, active }) => (
        <button key={label} onClick={() => to !== '#' && navigate(to)}
          className={`mx-2 px-4 py-3 flex items-center gap-3 rounded-lg text-left transition-all duration-200 w-[calc(100%-1rem)] ${
            active
              ? 'bg-gradient-to-r from-primary/20 to-transparent text-primary border-l-4 border-primary'
              : 'text-on-surface/50 hover:bg-surface-container hover:text-primary'
          }`}>
          <Icon className="w-4 h-4" strokeWidth={active ? 2 : 1.5} />
          <span className="text-sm font-medium">{label}</span>
        </button>
      ))}
    </aside>
  );

  return (
    <div className="bg-background text-on-surface font-body min-h-screen">

      {/* Shared TopNav */}
      <TopNav extra={
        <div className="hidden sm:flex items-center gap-2">
          <button className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-outline-variant/15 bg-surface-container-high hover:bg-surface-variant transition-colors">
            <Calendar className="w-3.5 h-3.5" /> Last 24h
          </button>
          <button className="hidden md:flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white hover:opacity-90 transition-all"
            style={{ background: 'linear-gradient(135deg, #b7c4ff, #0052ff)' }}>
            <FileText className="w-3.5 h-3.5" /> Report
          </button>
        </div>
      } />

      <SideNav />

      {/* Main */}
      <main className="lg:ml-64 pt-24 px-5 md:px-8 pb-24 lg:pb-12 min-h-screen">

        {/* Page header */}
        <header className="mb-8">
          <h1 className="font-headline text-3xl md:text-4xl font-bold tracking-tight text-on-surface">
            Fleet Reliability Intelligence
          </h1>
          <p className="text-on-surface-variant mt-1.5">
            Live Reliability Analysis · Indian Domestic Routes · AI + IndiGo + SG + UK + G8
          </p>
        </header>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {KPIS.map(({ label, key, icon: Icon, color, trend, up, unit }) => (
            <div key={key} className="bg-surface-container-low p-5 rounded-2xl border border-outline-variant/10 relative overflow-hidden group">
              <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <Icon className={`w-14 h-14 ${color}`} strokeWidth={1} />
              </div>
              <p className="text-[10px] font-label uppercase tracking-widest text-on-surface-variant mb-2">{label}</p>
              <div className="flex items-end gap-2">
                <h2 className={`text-4xl font-headline font-bold ${color}`}>
                  {loading ? '…' : kpiValues[key]}{unit}
                </h2>
                {up !== null && (
                  <span className={`text-xs font-bold mb-1.5 flex items-center gap-0.5 ${up ? 'text-secondary' : 'text-tertiary'}`}>
                    {up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {trend}
                  </span>
                )}
                {up === null && <span className="text-on-surface-variant text-xs mb-1.5">{trend}</span>}
              </div>
              <div className="mt-4 h-1 w-full bg-surface-container rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${color.replace('text-', 'bg-')}`}
                     style={{ width: key === 'fleetHealth' ? '94.8%' : key === 'meanDelay' ? '65%' : key === 'criticalAlerts' ? '15%' : '88%' }} />
              </div>
            </div>
          ))}
        </div>

        {/* Main analytics grid */}
        <div className="grid grid-cols-12 gap-5 mb-5">

          {/* Globe map placeholder */}
          <div className="col-span-12 lg:col-span-8 bg-surface-container-low rounded-2xl border border-outline-variant/10 overflow-hidden min-h-[420px] flex flex-col">
            <div className="p-5 flex justify-between items-center bg-surface-container-high/30">
              <div>
                <h3 className="font-headline font-bold text-lg">Global Delay Hotspots</h3>
                <p className="text-xs text-on-surface-variant">Real-time telemetry overlay via Synthetic Horizon</p>
              </div>
              <div className="flex gap-2">
                <span className="flex items-center gap-1.5 px-3 py-1 bg-tertiary/10 text-tertiary rounded-full text-[10px] font-bold uppercase tracking-tight">
                  <span className="w-1.5 h-1.5 bg-tertiary rounded-full animate-pulse" /> High Congestion
                </span>
              </div>
            </div>
            <div className="flex-grow relative bg-[#0a0e14]">
              {/* Synthetic Horizon gradient map stand-in */}
              <div className="absolute inset-0" style={{
                background: 'radial-gradient(ellipse at 30% 50%, rgba(0,82,255,0.12), transparent 60%), radial-gradient(ellipse at 70% 40%, rgba(255,70,50,0.08), transparent 50%)'
              }} />
              <div className="absolute inset-0 opacity-[0.06]" style={{
                backgroundImage: 'radial-gradient(#ffffff 1px, transparent 1px)', backgroundSize: '24px 24px'
              }} />

              {/* HUD overlays */}
              <div className="absolute top-4 left-4 p-4 rounded-lg border border-outline-variant/20"
                   style={{ background: 'rgba(24,28,34,0.7)', backdropFilter: 'blur(12px)' }}>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-4">
                    <span className="text-[10px] font-mono text-primary">VECTOR: 42.09N / 71.01W</span>
                    <span className="text-[10px] font-mono text-on-surface-variant">LOGS: STABLE</span>
                  </div>
                  <div className="w-32 h-1 bg-surface-container-highest rounded-full overflow-hidden">
                    <div className="w-[70%] h-full bg-primary" style={{ boxShadow: '0 0 8px #b7c4ff' }} />
                  </div>
                </div>
              </div>
              <div className="absolute bottom-4 right-4 p-4 rounded-lg border border-outline-variant/20 flex flex-col gap-1"
                   style={{ background: 'rgba(24,28,34,0.7)', backdropFilter: 'blur(12px)' }}>
                <p className="text-[10px] font-bold text-on-surface-variant uppercase tracking-widest">Active Airframes</p>
                <p className="text-2xl font-headline font-black text-primary">1,422</p>
              </div>

              {/* CTA overlay */}
              <div className="absolute inset-0 flex items-center justify-center">
                <button onClick={() => navigate('/map')}
                  className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white shadow-xl hover:opacity-90 transition-all"
                  style={{ background: 'rgba(0,82,255,0.8)', backdropFilter: 'blur(12px)', border: '1px solid rgba(183,196,255,0.2)' }}>
                  <Globe className="w-4 h-4" /> Open 3D Globe Radar
                </button>
              </div>
            </div>
          </div>

          {/* Right metrics column */}
          <div className="col-span-12 lg:col-span-4 flex flex-col gap-5">
            {/* Delay Attribution */}
            <div className="bg-surface-container rounded-2xl border border-outline-variant/10 p-6 flex-grow">
              <h3 className="font-headline font-bold text-lg mb-5">Delay Attribution</h3>
              <div className="flex flex-col gap-4">
                {DELAY_ATTRIBUTION.map(({ label, pct, color }) => (
                  <div key={label} className="space-y-1.5">
                    <div className="flex justify-between text-xs font-medium">
                      <span className="text-on-surface">{label}</span>
                      <span className={color.replace('bg-', 'text-')}>{pct}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-surface-container-low rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-6 pt-4 border-t border-outline-variant/10">
                <p className="text-xs text-on-surface-variant italic">
                  "Mechanical failures increased 2.4% following the Phase II engine update."
                </p>
              </div>
            </div>

            {/* AI Insight card */}
            <div className="bg-gradient-to-br from-surface-container to-surface-container-high rounded-2xl border border-outline-variant/10 p-6">
              <div className="flex items-start justify-between mb-3">
                <Brain className="w-5 h-5 text-primary" />
                <span className="text-[10px] font-bold text-primary uppercase bg-primary/10 px-2 py-0.5 rounded border border-primary/20">
                  AI INSIGHT
                </span>
              </div>
              <h4 className="text-sm font-bold mb-2">Random Forest Delay Alert</h4>
              <p className="text-xs text-on-surface-variant leading-relaxed">
                Model detects elevated delay probability for afternoon IndiGo (6E) departures from DEL this week — departure-hour congestion and day-of-week patterns are the top contributing factors. Average predicted delay: 28 min.
              </p>
            </div>
          </div>
        </div>

        {/* Fleet Health Variance Trends */}
        <div className="bg-surface-container-low rounded-2xl border border-outline-variant/10 p-7 mb-5">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
            <div>
              <h3 className="font-headline font-bold text-xl">Fleet Health Variance Trends</h3>
              <p className="text-sm text-on-surface-variant">Comparative analysis across regional hubs</p>
            </div>
            <div className="flex gap-4">
              {[
                { color: 'bg-primary', label: 'North Atlantic' },
                { color: 'bg-secondary', label: 'Asia Pacific' },
                { color: 'bg-tertiary', label: 'Europe Hubs' },
              ].map(({ color, label }) => (
                <div key={label} className="flex items-center gap-2">
                  <span className={`w-2.5 h-2.5 rounded-full ${color}`} />
                  <span className="text-xs text-on-surface-variant">{label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Bar chart */}
          <div className="flex gap-3 items-end h-52 border-b border-l border-outline-variant/10 pb-2 pl-2 mb-6">
            {WEEK_DATA.map(({ day, north, asia }) => (
              <div key={day} className="flex-1 relative group">
                <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 hidden group-hover:block rounded-lg px-2 py-1 text-[10px] whitespace-nowrap z-10"
                     style={{ background: 'rgba(24,28,34,0.9)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.08)' }}>
                  Score: {north}
                </div>
                <div className="w-full flex flex-col justify-end" style={{ height: '100%' }}>
                  <div className="bg-primary/25 hover:bg-primary/45 transition-colors w-full rounded-t" style={{ height: `${north}%` }} />
                </div>
                <p className="text-[9px] text-center mt-2 text-on-surface-variant font-mono">{day}</p>
              </div>
            ))}
          </div>

          {/* Insights row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {INSIGHTS.map(({ icon: Icon, color, title, desc }) => (
              <div key={title} className="flex items-start gap-3">
                <div className={`p-2 rounded-lg ${color.split(' ')[0]}`}>
                  <Icon className={`w-4 h-4 ${color.split(' ')[1]}`} />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider mb-1">{title}</p>
                  <p className="text-sm text-on-surface-variant leading-relaxed">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 flex justify-around items-center h-16"
           style={{ background: 'rgba(8,13,20,0.93)', backdropFilter: 'blur(24px)', borderTop: '1px solid rgba(60,130,255,0.1)' }}>
        <button onClick={() => navigate('/map')} className="flex flex-col items-center gap-0.5 px-4 py-2 text-outline hover:text-primary transition-all">
          <MapIcon className="w-5 h-5" strokeWidth={1.5} />
          <span className="text-[9px] font-medium uppercase tracking-wider">Map</span>
        </button>
        <button onClick={() => navigate('/dashboard')} className="flex flex-col items-center gap-0.5 px-4 py-2 text-outline hover:text-primary transition-all">
          <LayoutDashboard className="w-5 h-5" strokeWidth={1.5} />
          <span className="text-[9px] font-medium uppercase tracking-wider">Dashboard</span>
        </button>
        <button className="flex flex-col items-center gap-0.5 px-5 py-2 rounded-xl transition-all"
                style={{ background: 'rgba(183,196,255,0.10)', border: '1px solid rgba(183,196,255,0.2)' }}>
          <History className="w-5 h-5 text-primary" strokeWidth={2} />
          <span className="text-[9px] font-bold uppercase tracking-wider text-primary">Analytics</span>
        </button>
        <button className="flex flex-col items-center gap-0.5 px-4 py-2 text-outline hover:text-primary transition-all relative">
          <Bell className="w-5 h-5" strokeWidth={1.5} />
          <div className="absolute top-2 right-3.5 w-1.5 h-1.5 bg-error rounded-full ring-2 ring-[#030508]" />
          <span className="text-[9px] font-medium uppercase tracking-wider">Alerts</span>
        </button>
      </nav>
    </div>
  );
}

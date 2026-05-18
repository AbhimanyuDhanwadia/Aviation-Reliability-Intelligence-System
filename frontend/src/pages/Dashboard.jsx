import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  Search, Loader2, Plane, AlertTriangle, Clock, Map as MapIcon,
  LayoutDashboard, History, Bell, PlaneTakeoff, ShieldCheck,
  Wrench, BrainCircuit, RefreshCw, BarChart3,
  Globe, Activity, Radio, Terminal
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import TopNav from '../components/TopNav';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

export default function Dashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const [flightNumber, setFlightNumber] = useState('');
  const [latestData, setLatestData] = useState(null);
  const [historyData, setHistoryData] = useState([]);
  const [summaryData, setSummaryData] = useState(null);
  const [predictionData, setPredictionData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isAutoRefresh, setIsAutoRefresh] = useState(false);

  const flightRef = useRef('');

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const flight = params.get('flight');
    if (flight) {
      setFlightNumber(flight);
      flightRef.current = flight;
      fetchFlightData(false);
      window.history.replaceState({}, '', '/');
    }
  }, [location.search]);

  async function fetchFlightData(isSilent = false) {
    const fn = flightRef.current;
    if (!fn) return;

    if (!isSilent) {
      setLoading(true);
      setError('');
      setLatestData(null);
      setHistoryData([]);
      setSummaryData(null);
      setPredictionData(null);
    }

    try {
      const flightRes = await axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}`);
      setLatestData(flightRes.data);

      const [summaryRes, historyRes, predictRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}/summary`),
        axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}/history`),
        axios.get(`${API_BASE}/flight/${encodeURIComponent(fn)}/predict`),
      ]);

      if (summaryRes.status === 'fulfilled') setSummaryData(summaryRes.value.data);
      if (historyRes.status === 'fulfilled') setHistoryData(historyRes.value.data.history || []);
      if (predictRes.status === 'fulfilled') setPredictionData(predictRes.value.data);
      if (!isSilent) setError('');
    } catch (err) {
      if (!isSilent) {
        if (err.response?.status === 404) setError('Flight Not Found');
        else if (err.response?.status === 502) setError('External API error — please try again later');
        else setError(err.response?.data?.detail || `Server error (${err.response?.status || 'Unknown'})`);
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }

  // ── Flight number validation ─────────────────────────────────────────────
  // Only accept known Indian IATA prefixes + 1-5 digit number
  const VALID_FLIGHT_RE = /^(AI|6E|SG|UK|G8)[-\s]?\d{1,5}$/i;

  function validateFlight(fn) {
    if (!fn) return 'Enter a flight number';
    if (!VALID_FLIGHT_RE.test(fn)) {
      return `"${fn.toUpperCase()}" is not a recognised Indian domestic callsign. Try AI-204, 6E-2187, SG-151, UK-971, or G8-318.`;
    }
    return null;
  }

  function searchFlight(e) {
    e.preventDefault();
    const trimmed = flightNumber.trim();
    const validationError = validateFlight(trimmed);
    if (validationError) {
      setError(validationError);
      setLatestData(null);
      setSummaryData(null);
      setPredictionData(null);
      setHistoryData([]);
      return;
    }
    // Normalise: ensure there's a dash separator, e.g. "6E2187" → "6E-2187"
    const normalised = trimmed.replace(/^([A-Z0-9]{2,3})(\d)/i, '$1-$2').toUpperCase();
    setFlightNumber(normalised);
    flightRef.current = normalised;
    fetchFlightData(false);
  }

  useEffect(() => {
    if (!isAutoRefresh || !flightRef.current) return;
    const id = setInterval(() => fetchFlightData(true), 60000);
    return () => clearInterval(id);
  }, [isAutoRefresh, fetchFlightData]);

  const toFeet = (meters) => meters != null ? Math.round(meters * 3.28084) : null;
  const toKnots = (ms) => ms != null ? Math.round(ms * 1.94384) : null;

  function formatTimestamp(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit',
      day: '2-digit', month: 'short'
    }).format(new Date(iso));
  }

  function formatTime(iso) {
    if (!iso) return '';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit'
    }).format(new Date(iso));
  }

  const d = latestData?.data;
  
  // Calculate health score based on max delay and cancellations
  const healthScore = summaryData 
    ? (summaryData.was_cancelled ? 20 : Math.max(0, 100 - (summaryData.max_delay_minutes / 2))).toFixed(0) 
    : '—';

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
        { icon: Radio, label: 'Telemetry', to: '/dashboard', active: true },
        { icon: Activity, label: 'Fleet Health', to: '/analytics', active: false },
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
    <div className="bg-background text-on-surface font-body selection:bg-primary/30 min-h-screen">

      {/* ── Shared TopNav (logo → /, active link highlight) ── */}
      <TopNav extra={
        <div className="flex gap-2 items-center">
          <button
            onClick={() => setIsAutoRefresh(!isAutoRefresh)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest border transition-all ${
              isAutoRefresh
                ? 'bg-primary/20 border-primary text-primary shadow-[0_0_12px_rgba(0,82,255,0.3)]'
                : 'bg-transparent border-outline-variant/50 text-outline hover:text-on-surface hover:border-outline'
            }`}
          >
            <RefreshCw className={`w-3 h-3 ${isAutoRefresh ? 'animate-spin' : ''}`} />
            {isAutoRefresh ? 'Live' : 'Auto'}
          </button>
          <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-[10px] font-bold text-primary">
            SV
          </div>
        </div>
      } />

      {/* ── Main Content ── */}
      <main className="lg:ml-64 pt-24 pb-28 px-4 space-y-6 max-w-4xl mx-auto lg:max-w-none lg:px-8">
        
        {/* ── Search Input & Pills ── */}
        <section className="space-y-3">
          <form className="relative group" onSubmit={searchFlight}>
            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
              {loading ? (
                <Loader2 className="w-5 h-5 text-primary animate-spin" />
              ) : (
                <PlaneTakeoff className="w-5 h-5 text-outline group-focus-within:text-primary transition-colors" />
              )}
            </div>
            <input
              className="w-full bg-surface-container-lowest border-none h-14 pl-12 pr-4 rounded-xl text-on-surface placeholder:text-outline/50 focus:ring-0 transition-all border-b-2 border-transparent focus:border-primary-fixed shadow-inner"
              placeholder="Enter flight number — try AI-204, 6E-2187, SG-151, UK-971…"
              type="text"
              value={flightNumber}
              onChange={(e) => setFlightNumber(e.target.value)}
              disabled={loading}
              autoComplete="off"
            />
          </form>

          {/* Quick-pick Indian domestic flights */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            <span className="text-[10px] text-outline uppercase tracking-widest flex items-center shrink-0">Try:</span>
            {[
              { fn: 'AI-204',   label: 'Air India',  color: 'bg-primary/10 text-primary' },
              { fn: '6E-2187',  label: 'IndiGo',     color: 'bg-secondary/10 text-secondary' },
              { fn: 'SG-151',   label: 'SpiceJet',   color: 'bg-tertiary/10 text-tertiary' },
              { fn: 'UK-971',   label: 'Vistara',    color: 'bg-primary/10 text-primary' },
              { fn: 'G8-318',   label: 'Go First',   color: 'bg-secondary/10 text-secondary' },
            ].map(({ fn, label, color }) => (
              <button
                key={fn}
                onClick={() => { setFlightNumber(fn); flightRef.current = fn; fetchFlightData(false); }}
                className={`flex-none px-3 py-1.5 rounded-full flex items-center gap-1.5 hover:scale-105 transition-all border border-outline-variant/10 hover:border-outline-variant/30 ${color}`}
              >
                <span className="text-[11px] font-bold font-mono">{fn}</span>
                <span className="text-[9px] opacity-70">{label}</span>
              </button>
            ))}
          </div>

          {error && (
            <div className="flex items-center gap-3 px-4 py-3 bg-error-container/20 border border-error/30 rounded-xl text-error text-sm font-medium">
              <AlertTriangle className="w-5 h-5" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {latestData && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* ── Left Column ── */}
            <div className="space-y-6">
              
              {/* Current Flight Status Card */}
              <section className="rounded-2xl p-6 shadow-[0_0_40px_rgba(0,82,255,0.06)] relative overflow-hidden"
                       style={{ background: 'rgba(49, 53, 60, 0.4)', backdropFilter: 'blur(12px)' }}>
                <div className="absolute inset-0 pointer-events-none" 
                     style={{ background: 'radial-gradient(circle at center, rgba(0, 82, 255, 0.05) 0%, transparent 70%)' }} />
                
                <div className="relative z-10 flex flex-col h-full">
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-primary/70">
                          {d?.status || 'Active'}
                        </span>
                        {d?.fidelity === 'LIVE' ? (
                          <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-green-500/20 text-green-400 text-[8px] font-black uppercase tracking-tighter animate-pulse border border-green-500/30">
                            <Activity className="w-2 h-2" /> Live
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-500/70 text-[8px] font-bold uppercase tracking-tighter border border-amber-500/20">
                            Simulated
                          </span>
                        )}
                      </div>
                      <h2 className="text-3xl font-headline font-bold text-on-surface mt-1">
                        {d?.flight_number || latestData.flight_id || '---'}
                      </h2>
                    </div>
                    <div className="flex gap-2">
                      {d?.flight_number && (
                        <button
                          className="bg-primary/10 hover:bg-primary/20 border border-primary/20 px-3 py-1.5 rounded-lg text-xs font-bold text-primary transition-colors"
                          onClick={() => navigate(`/map?flight=${d.flight_number}`)}
                        >
                          Map
                        </button>
                      )}
                      <div className="bg-primary-container/10 border border-primary-container/20 px-3 py-1.5 rounded-lg text-xs font-bold text-primary flex items-center">
                        <span className="opacity-80">Vol</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex justify-between items-center mb-8">
                    <div className="text-left">
                      <div className="text-3xl font-headline font-bold text-on-surface">{d?.departure || '---'}</div>
                      <div className="text-[10px] text-outline uppercase tracking-wider mt-1">Origin</div>
                    </div>
                    <div className="flex-1 px-4 flex flex-col items-center">
                      <div className="w-full h-[1px] bg-outline-variant/40 relative">
                        <Plane className="w-4 h-4 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-primary rotate-90" />
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-3xl font-headline font-bold text-on-surface">{d?.arrival || '---'}</div>
                      <div className="text-[10px] text-outline uppercase tracking-wider mt-1">Dest</div>
                    </div>
                  </div>
                  
                  {/* Telemetry Grid */}
                  <div className="grid grid-cols-2 gap-4 mt-auto">
                    <div className="bg-surface-container-lowest/40 p-3 rounded-xl">
                      <div className="text-[10px] text-outline uppercase mb-1">Altitude</div>
                      <div className="text-lg font-headline font-semibold text-on-surface">
                        {toFeet(d?.baro_altitude)?.toLocaleString() || '---'} <span className="text-xs font-normal text-outline">ft</span>
                      </div>
                    </div>
                    <div className="bg-surface-container-lowest/40 p-3 rounded-xl">
                      <div className="text-[10px] text-outline uppercase mb-1">Ground Speed</div>
                      <div className="text-lg font-headline font-semibold text-on-surface">
                        {toKnots(d?.velocity)?.toLocaleString() || '---'} <span className="text-xs font-normal text-outline">kts</span>
                      </div>
                    </div>
                    <div className="bg-surface-container-lowest/40 p-3 rounded-xl">
                      <div className="text-[10px] text-outline uppercase mb-1">Sch Dep</div>
                      <div className="text-lg font-headline font-semibold text-on-surface">
                        {formatTime(d?.scheduled_departure) || '--:--'}
                      </div>
                    </div>
                    <div className={`bg-surface-container-lowest/40 p-3 rounded-xl border-l-2 ${d?.actual_departure ? 'border-primary' : 'border-transparent'}`}>
                      <div className={`text-[10px] uppercase mb-1 ${d?.actual_departure ? 'text-primary' : 'text-outline'}`}>Act Dep</div>
                      <div className="text-lg font-headline font-semibold text-on-surface">
                        {formatTime(d?.actual_departure) || '--:--'}
                      </div>
                    </div>
                  </div>
                  
                  <div className="mt-4 pt-4 border-t border-outline-variant/10 text-[10px] text-outline flex justify-between">
                    <span className="flex items-center gap-1.5">
                      <Radio className="w-3 h-3 text-primary" />
                      {latestData.source === 'simulation_engine' ? 'Synthetic Schedule Layer' : `Verified ${latestData.source} Feed`}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatTimestamp(d?.updated_at)}
                    </span>
                  </div>
                </div>
              </section>

              {/* Reliability Insight List (Asymmetric Layout) */}
              <section className="grid grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl h-32 flex flex-col justify-between"
                     style={{ background: 'rgba(49, 53, 60, 0.4)', backdropFilter: 'blur(12px)' }}>
                  <ShieldCheck className="w-6 h-6 text-primary" strokeWidth={1.5} />
                  <div>
                    <div className="text-[10px] text-outline uppercase tracking-wider">Health Score</div>
                    <div className="text-2xl font-headline font-bold text-on-surface">{healthScore}%</div>
                  </div>
                </div>
                <div className="bg-surface-container p-4 rounded-2xl h-32 flex flex-col justify-between border border-outline-variant/10">
                  <Wrench className="w-5 h-5 text-tertiary" />
                  <div>
                    <div className="text-[10px] text-outline uppercase tracking-wider">Telemetry Stats</div>
                    <div className="text-sm font-medium leading-tight text-on-surface-variant">
                      {summaryData ? `${summaryData.total_telemetry_snapshots} Records` : 'No data'}
                    </div>
                  </div>
                </div>
              </section>

            </div>

            {/* ── Right Column ── */}
            <div className="space-y-6 flex flex-col">
              
              {/* AI Forecast Card */}
              {predictionData && (
                <section className="bg-surface-container-low rounded-2xl p-6 border-l-4 border-primary shadow-lg relative overflow-hidden">
                  <div className="flex items-center gap-3 mb-4">
                    <BrainCircuit className="text-primary w-6 h-6" strokeWidth={1.5} />
                    <h3 className="font-headline font-bold text-on-surface tracking-tight">AI Reliability Forecast</h3>
                  </div>
                  <div className="flex items-end justify-between mb-6">
                    <div>
                      <div className="text-[10px] text-outline uppercase mb-1 tracking-wider">Predicted Delay</div>
                      <div className="text-4xl font-headline font-bold text-primary">
                        {predictionData.predicted_delay_minutes} <span className="text-lg">mins</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-outline uppercase mb-1 tracking-wider">Probability</div>
                      <div className="inline-flex items-center px-3 py-1 bg-primary-container/20 rounded-full border border-primary/20">
                        <span className="text-xs font-bold text-primary uppercase">{predictionData.status}</span>
                      </div>
                    </div>
                  </div>
                  {predictionData.contributing_factors?.length > 0 && (
                    <div className="space-y-4">
                      <div className="text-[10px] text-outline uppercase tracking-widest border-b border-outline-variant/10 pb-2">
                        Contributing Factors
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {predictionData.contributing_factors.map((factor, idx) => (
                          <div key={idx} className="flex items-center gap-2 px-3 py-1.5 bg-surface-container-highest rounded-lg border border-outline-variant/10">
                            <span className="w-1.5 h-1.5 rounded-full bg-secondary"></span>
                            <span className="text-xs font-medium text-on-surface-variant">{factor}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Delay Timeline Chart */}
              {historyData.length >= 2 && (
                <section className="bg-surface-container-low rounded-2xl p-6 border border-outline-variant/10 flex-1 min-h-[300px] flex flex-col">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-2">
                      <BarChart3 className="text-on-surface w-4 h-4" />
                      <h3 className="font-headline font-bold text-on-surface text-xs uppercase tracking-widest">Delay Trend</h3>
                    </div>
                    <span className="text-[10px] text-outline font-mono uppercase">Last 24h</span>
                  </div>
                  <div className="flex-1 w-full min-h-[220px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={historyData}>
                        <CartesianGrid stroke="#31353c" strokeDasharray="3 3" vertical={false} />
                        <XAxis
                          dataKey="timestamp"
                          tickFormatter={formatTime}
                          stroke="#8d90a2"
                          tick={{ fill: '#8d90a2', fontSize: 10, fontFamily: 'monospace' }}
                          axisLine={false}
                          tickLine={false}
                          dy={10}
                        />
                        <YAxis
                          unit=" m"
                          stroke="#8d90a2"
                          tick={{ fill: '#8d90a2', fontSize: 10, fontFamily: 'monospace' }}
                          axisLine={false}
                          tickLine={false}
                          dx={-10}
                        />
                        <Tooltip
                          contentStyle={{
                            background: '#1c2026',
                            border: '1px solid #434656',
                            borderRadius: '12px',
                            color: '#dfe2eb'
                          }}
                          labelFormatter={formatTimestamp}
                          formatter={(value) => [`${value} min`, 'Delay']}
                          itemStyle={{ color: '#b7c4ff' }}
                        />
                        <Line
                          type="monotone"
                          dataKey="delay"
                          stroke="#b7c4ff"
                          strokeWidth={2}
                          dot={{ r: 3, fill: '#181c22', stroke: '#b7c4ff', strokeWidth: 2 }}
                          activeDot={{ r: 5, fill: '#0052ff', stroke: '#fff', strokeWidth: 2 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              )}
            </div>
          </div>
        )}
      </main>

      {/* ── Bottom Navigation Shell ── */}
      <nav className="fixed bottom-0 w-full z-[1000] flex justify-around items-center px-4 pb-safe h-20 bg-[#181c22]/90 backdrop-blur-2xl shadow-[0_-8px_32px_rgba(0,82,255,0.1)] rounded-t-xl border-t border-outline-variant/10">
        <button onClick={() => navigate('/map')} className="flex flex-col items-center justify-center text-[#434656] px-4 py-1.5 hover:text-[#b7c4ff] transition-all active:scale-90 duration-150">
          <MapIcon className="w-5 h-5 mb-1" strokeWidth={1.5} />
          <span className="font-body text-[10px] font-medium tracking-wide uppercase">Map</span>
        </button>
        <button onClick={() => navigate('/')} className="flex flex-col items-center justify-center text-primary bg-gradient-to-br from-primary/10 to-primary-container/20 border border-primary/20 rounded-xl px-4 py-1.5 active:scale-90 duration-150">
          <LayoutDashboard className="w-5 h-5 mb-1 text-primary focus:outline-none" strokeWidth={2} />
          <span className="font-body text-[10px] font-medium tracking-wide uppercase">Dashboard</span>
        </button>
        <button onClick={() => navigate('/analytics')} className="flex flex-col items-center justify-center text-[#434656] px-4 py-1.5 hover:text-[#b7c4ff] transition-all active:scale-90 duration-150">
          <History className="w-5 h-5 mb-1" strokeWidth={1.5} />
          <span className="font-body text-[10px] font-medium tracking-wide uppercase">History</span>
        </button>
        <button className="flex flex-col items-center justify-center text-[#434656] px-4 py-1.5 hover:text-[#b7c4ff] transition-all active:scale-90 duration-150">
          <div className="relative">
            <Bell className="w-5 h-5 mb-1" strokeWidth={1.5} />
            <span className="absolute top-0 right-0 w-1.5 h-1.5 bg-tertiary rounded-full ring-2 ring-[#181c22]"></span>
          </div>
          <span className="font-body text-[10px] font-medium tracking-wide uppercase">Alerts</span>
        </button>
      </nav>

      <style>{`
        ::-webkit-scrollbar { width:4px; height:4px; }
        ::-webkit-scrollbar-track { background:transparent; }
        ::-webkit-scrollbar-thumb { background:#434656; border-radius:10px; }
      `}</style>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import {
  ArrowLeft, Search, PlaneTakeoff, Plane, Loader2,
  AlertTriangle, History, Map as MapIcon,
  LayoutDashboard, Bell
} from 'lucide-react';
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
} from 'recharts';
import TopNav from '../components/TopNav';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

export default function FlightDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  
  const [data, setData] = useState(null);
  const [history, setHistory] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    
    let isMounted = true;
    const fetchAll = async () => {
      setLoading(true);
      try {
        const flightRes = await axios.get(`${API_BASE}/flight/${encodeURIComponent(id)}`);
        if (!isMounted) return;
        setData(flightRes.data);

        const [summaryRes, historyRes] = await Promise.allSettled([
          axios.get(`${API_BASE}/flight/${encodeURIComponent(id)}/summary`),
          axios.get(`${API_BASE}/flight/${encodeURIComponent(id)}/history`),
        ]);

        if (isMounted) {
          if (summaryRes.status === 'fulfilled') {
            setSummary(summaryRes.value.data);
          }
          if (historyRes.status === 'fulfilled') {
            setHistory(historyRes.value.data.history || []);
          }
        }
      } catch (err) {
        if (isMounted) {
          setError(err.response?.data?.detail || "Failed to load flight details");
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    
    fetchAll();
    return () => { isMounted = false; };
  }, [id]);

  function formatTime(iso) {
    if (!iso) return '';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit'
    }).format(new Date(iso));
  }

  function formatTimestamp(iso) {
    if (!iso) return '—';
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).format(new Date(iso));
  }

  function statusColor(status) {
    if (!status) return '#434656';
    const s = status.toLowerCase();
    if (s === 'cancelled') return '#ffb4aa';
    if (s === 'delayed' || s === 'diverted') return '#ffb77d';
    return '#34d399'; // on time
  }

  const d = data?.data;

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center text-primary gap-4">
        <Loader2 className="w-8 h-8 animate-spin" />
        <span className="font-headline tracking-widest text-[10px] uppercase font-bold text-outline">Acquiring Telemetry...</span>
      </div>
    );
  }

  if (error || !d) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center text-error gap-4 px-6 text-center">
        <AlertTriangle className="w-12 h-12 mb-2" />
        <h2 className="font-headline text-xl font-bold">Signal Lost</h2>
        <p className="text-sm text-outline max-w-sm">{error || "Aircraft telemetry could not be resolved."}</p>
        <button onClick={() => navigate(-1)} className="mt-6 px-6 py-2 border border-outline-variant/30 bg-surface-container-highest rounded-full text-sm font-medium hover:bg-surface-variant transition-colors text-on-surface">
          Return
        </button>
      </div>
    );
  }

  return (
    <div className="bg-background text-on-surface font-body min-h-screen pb-24 selection:bg-primary/30">
      
      {/* Shared TopNav with back button as extra */}
      <TopNav extra={
        <div className="flex items-center gap-2">
          <button onClick={() => navigate(-1)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-outline-variant/15 bg-surface-container-high hover:bg-surface-variant transition-colors text-on-surface">
            <ArrowLeft className="w-3.5 h-3.5" /> Back
          </button>
          <div className="w-7 h-7 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center text-[10px] font-bold text-primary">SV</div>
        </div>
      } />
{d.status === "scheduled" && (
  <div className="mt-4 mx-auto max-w-4xl bg-primary/10 border border-primary/30 rounded-xl p-3 text-center text-primary font-medium backdrop-blur-sm shadow-md">
    Scheduled – Not Yet Departed
  </div>
)}

      <main className="pt-24 px-4 max-w-4xl mx-auto space-y-6">
        
        {/* ── Flight Header Section ── */}
        <section className="space-y-4">
          <div className="flex justify-between items-end">
            <div>
              <span className="text-secondary font-headline text-sm font-medium tracking-widest uppercase">
                {d.status || 'Active Mission'}
              </span>
              <h2 className="text-4xl font-headline font-bold text-primary tracking-tighter mt-1">
                {d.flight_number || id}
              </h2>
            </div>
            <div className="text-right">
              <span className="block text-[10px] text-outline uppercase font-bold tracking-widest leading-tight">Altitude</span>
              <span className="text-on-surface font-mono text-lg">{d.baro_altitude ? Math.round(d.baro_altitude * 3.28084).toLocaleString() : '---'} ft</span>
            </div>
          </div>

          {/* Route Info Glass Card */}
          <div className="p-6 rounded-2xl border border-outline-variant/10 shadow-[0_0_40px_rgba(0,82,255,0.06)] relative overflow-hidden"
               style={{ background: 'rgba(49, 53, 60, 0.4)', backdropFilter: 'blur(12px)' }}>
            <div className="absolute top-0 right-0 p-3 opacity-5 pointer-events-none">
              <PlaneTakeoff className="w-24 h-24" />
            </div>
            
            <div className="flex justify-between items-center relative z-10 w-full">
              <div className="text-center w-24 shrink-0">
                <div className="text-3xl font-headline font-bold">{d.departure || 'N/A'}</div>
                <div className="text-[10px] text-outline uppercase font-bold tracking-wider mt-1">Origin</div>
                <div className="text-sm font-mono mt-2 text-on-surface-variant">{formatTime(d.actual_departure || d.scheduled_departure) || '--:--'} <span className="text-[10px] opacity-60">IST</span></div>
              </div>
              
              <div className="flex-1 px-4 flex flex-col items-center">
                <div className="w-full h-[1px] bg-gradient-to-r from-transparent via-primary/50 to-transparent relative">
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-background p-1.5 rounded-full border border-primary/20 shadow-[0_0_15px_rgba(0,82,255,0.3)]">
                    <Plane className="w-4 h-4 text-primary rotate-90" />
                  </div>
                </div>
                {d.estimated_delay_minutes > 0 ? (
                  <div className="mt-5 px-3 py-1 bg-secondary-container/10 border border-secondary-container/30 rounded-full">
                    <span className="text-[10px] text-secondary font-bold uppercase tracking-widest">
                      Delayed +{d.estimated_delay_minutes}m
                    </span>
                  </div>
                ) : (
                  <div className="mt-5 px-3 py-1 bg-[#34d399]/10 border border-[#34d399]/30 rounded-full">
                    <span className="text-[10px] text-[#34d399] font-bold uppercase tracking-widest">
                      On Time
                    </span>
                  </div>
                )}
              </div>
              
              <div className="text-center w-24 shrink-0">
                <div className="text-3xl font-headline font-bold">{d.arrival || 'N/A'}</div>
                <div className="text-[10px] text-outline uppercase font-bold tracking-wider mt-1">Dest</div>
                <div className="text-sm font-mono mt-2 text-on-surface-variant">{formatTime(d.actual_arrival || d.scheduled_arrival) || '--:--'} <span className="text-[10px] opacity-60">IST</span></div>
              </div>
            </div>
          </div>
        </section>

        {/* ── Metrics Summary Cards ── */}
        {summary && (
          <section className="grid grid-cols-2 gap-4">
            <div className="bg-surface-container-low p-5 rounded-xl shadow-sm flex flex-col justify-between">
              <span className="text-[10px] text-outline uppercase font-bold tracking-wider mb-2">Max Delay</span>
              <div className="flex items-baseline gap-2 mb-3">
                <span className="text-3xl font-headline font-bold text-tertiary">{summary.max_delay_minutes}</span>
                <span className="text-[10px] text-outline">MINS</span>
              </div>
              <div className="w-full h-1 bg-surface-container rounded-full overflow-hidden">
                <div className="h-full bg-tertiary-container transition-all" style={{ width: `${Math.min(100, (summary.max_delay_minutes / 120) * 100)}%` }}></div>
              </div>
            </div>
            
            <div className="bg-surface-container-low p-5 rounded-xl shadow-sm flex flex-col justify-between">
              <span className="text-[10px] text-outline uppercase font-bold tracking-wider mb-2">Total Snapshots</span>
              <div className="flex items-baseline gap-2 mb-3">
                <span className="text-3xl font-headline font-bold text-primary">{summary.total_telemetry_snapshots}</span>
                <span className="text-[10px] text-outline">PTS</span>
              </div>
              <div className="w-full h-1 bg-surface-container rounded-full overflow-hidden">
                <div className="h-full bg-primary-container transition-all" style={{ width: '85%' }}></div>
              </div>
            </div>
          </section>
        )}

        <div className="grid md:grid-cols-2 gap-6">
          {/* ── Delay Timeline Chart (Simulated Recharts) ── */}
          {history.length >= 2 && (
            <section className="space-y-3">
              <div className="flex justify-between items-center px-1">
                <h3 className="font-headline font-bold text-on-surface uppercase tracking-widest text-xs flex items-center gap-2">
                  <History className="w-4 h-4 text-primary" /> Delay Reliability Trend
                </h3>
                <span className="text-[10px] text-outline font-mono tracking-widest">LAST 24H</span>
              </div>
              <div className="bg-surface-container-low p-6 rounded-xl border border-outline-variant/5 h-56 relative overflow-hidden">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history}>
                    <CartesianGrid stroke="#ffffff10" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="timestamp" tickFormatter={formatTime} stroke="#434656" tick={{ fill: '#8d90a2', fontSize: 10, fontFamily: 'monospace' }} dy={10} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#1c2026', border: '1px solid #434656', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)', fontFamily: 'monospace' }}
                      labelFormatter={formatTimestamp}
                      itemStyle={{ color: '#b7c4ff', fontWeight: 'bold' }}
                      formatter={(val) => [`${val} min`, 'Delay']}
                    />
                    <Line type="monotone" dataKey="delay" stroke="#0052ff" strokeWidth={3} dot={false} activeDot={{ r: 6, fill: '#00d4ff', stroke: '#fff', strokeWidth: 2 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </section>
          )}

          {/* ── Telemetry Snapshot Table ── */}
          {history.length > 0 && (
            <section className="space-y-3">
              <h3 className="font-headline font-bold text-on-surface uppercase tracking-widest text-xs px-1 flex items-center gap-2">
                Telemetry Log <span className="text-[10px] opacity-70">(IST)</span>
              </h3>
              <div className="bg-surface-container rounded-xl overflow-hidden shadow-inner">
                <div className="overflow-x-auto custom-scrollbar max-h-56 overflow-y-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-surface-container-low/95 backdrop-blur z-10 shadow-sm">
                      <tr>
                        <th className="px-5 py-3 text-[10px] font-bold text-outline uppercase tracking-wider">Timestamp</th>
                        <th className="px-5 py-3 text-[10px] font-bold text-outline uppercase tracking-wider">Status</th>
                        <th className="px-5 py-3 text-[10px] font-bold text-outline uppercase tracking-wider text-right">Delay</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant/10">
                      {history.map((row, idx) => (
                        <tr key={idx} className="hover:bg-primary/5 transition-colors">
                          <td className="px-5 py-3.5 text-xs text-on-surface-variant font-mono">
                            {formatTime(row.timestamp)}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full shadow-[0_0_8px_currentColor]" style={{ backgroundColor: statusColor(row.status), color: statusColor(row.status) }}></span>
                              <span className="text-xs font-medium text-on-surface">{row.status}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-xs font-mono text-right">
                            <span style={{ color: row.delay > 15 ? '#ffb77d' : (row.delay > 0 ? '#b7c4ff' : '#8d90a2') }}>
                              {row.delay > 0 ? `+${row.delay}m` : '--'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}
        </div>
      </main>

      {/* ── Bottom Navigation Shell ── */}
      <nav className="fixed bottom-0 w-full z-[1000] flex justify-around items-center px-4 pb-safe h-20 bg-[#181c22]/90 backdrop-blur-2xl shadow-[0_-8px_32px_rgba(0,82,255,0.1)] rounded-t-xl border-t border-outline-variant/10">
        <button onClick={() => navigate('/map')} className="flex flex-col items-center justify-center text-[#434656] px-4 py-1.5 hover:text-[#b7c4ff] transition-all active:scale-90 duration-150">
          <MapIcon className="w-5 h-5 mb-1" strokeWidth={1.5} />
          <span className="font-body text-[10px] font-medium tracking-wide uppercase">Map</span>
        </button>
        {/* On Dashboard logic, this acts as "return to dashboard" so it remains active */}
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
        .custom-scrollbar::-webkit-scrollbar { width:4px; height:4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background:transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background:#434656; border-radius:10px; }
      `}</style>
    </div>
  );
}

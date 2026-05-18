import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { Database, Layers, Activity, RefreshCw, ChevronRight, Server, ArrowLeft } from 'lucide-react';
import { API_BASE_URL } from '../config';

const API_BASE = API_BASE_URL;

export default function LivePipeline() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('bronze');
  const [bronzeRows, setBronzeRows]   = useState([]);
  const [silverRows, setSilverRows]   = useState([]);
  const [harvesterStatus, setHarvesterStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [expandedRow, setExpandedRow] = useState(null);

  const fetchPipeline = useCallback(async () => {
    setLoading(true);
    try {
      const [bronzeRes, silverRes, statusRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/pipeline/bronze?limit=50`),
        axios.get(`${API_BASE}/pipeline/silver?limit=50`),
        axios.get(`${API_BASE}/pipeline/status`),
      ]);
      if (bronzeRes.status === 'fulfilled') setBronzeRows(bronzeRes.value.data);
      if (silverRes.status === 'fulfilled') setSilverRows(silverRes.value.data);
      if (statusRes.status === 'fulfilled') setHarvesterStatus(statusRes.value.data);
      setLastRefresh(new Date().toLocaleTimeString());
    } catch (e) {
      console.error('Pipeline fetch failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPipeline();
    const id = setInterval(fetchPipeline, 15000); // refresh every 15s
    return () => clearInterval(id);
  }, [fetchPipeline]);

  const tabs = [
    { key: 'bronze', label: 'Bronze Layer', icon: Database, color: '#cd7f32', desc: 'Raw ingest — api_responses' },
    { key: 'silver', label: 'Silver Layer', icon: Layers,   color: '#a8b8c8', desc: 'Cleaned & enriched — flight_cache' },
  ];

  const rows = activeTab === 'bronze' ? bronzeRows : silverRows;

  return (
    <div className="min-h-screen bg-[#03060e] text-white font-body" style={{ fontFamily: "'Inter', sans-serif" }}>
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/5"
              style={{ background: 'rgba(8,12,24,0.95)', backdropFilter: 'blur(20px)' }}>
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => navigate('/map')}
                    className="p-2 rounded-lg hover:bg-white/10 transition-colors text-white/60 hover:text-white">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg flex items-center justify-center"
                   style={{ background: 'linear-gradient(135deg, #1e40af, #6366f1)' }}>
                <Activity className="w-4 h-4 text-white" />
              </div>
              <div>
                <h1 className="text-sm font-bold text-white tracking-wide">ML Data Pipeline</h1>
                <p className="text-[10px] text-white/40">Live Harvester Feed &mdash; Continuous scrape every 60s</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Harvester Stats */}
            {harvesterStatus && (
              <div className="flex items-center gap-6 px-4 py-2 rounded-xl border border-white/5"
                   style={{ background: 'rgba(255,255,255,0.03)' }}>
                <Stat label="Flights Scraped" value={harvesterStatus.total_flights_scraped ?? '—'} color="#60a5fa" />
                <Stat label="Bronze Rows"     value={harvesterStatus.bronze_row_count ?? '—'}      color="#cd7f32" />
                <Stat label="Silver Rows"     value={harvesterStatus.silver_row_count ?? '—'}      color="#a8b8c8" />
                <Stat label="Last Harvest"    value={harvesterStatus.last_harvest_at 
                  ? new Date(harvesterStatus.last_harvest_at).toLocaleTimeString() : '—'} color="#4ade80" />
              </div>
            )}

            <button onClick={fetchPipeline}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl border border-white/10 hover:bg-white/10 transition-colors text-sm text-white/70">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-400' : ''}`} />
              {lastRefresh && <span className="text-[10px] font-mono">{lastRefresh}</span>}
            </button>
          </div>
        </div>

        {/* Tab bar */}
        <div className="max-w-7xl mx-auto px-6 flex gap-1 pb-0">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setActiveTab(t.key)}
                    className="flex items-center gap-2 px-5 py-2.5 text-xs font-semibold transition-all border-b-2"
                    style={{
                      color: activeTab === t.key ? t.color : 'rgba(255,255,255,0.45)',
                      borderBottomColor: activeTab === t.key ? t.color : 'transparent',
                      background: activeTab === t.key ? 'rgba(255,255,255,0.03)' : 'transparent',
                    }}>
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </header>

      {/* Content */}
      <main className="pt-32 pb-8 max-w-7xl mx-auto px-6">
        {/* Layer description */}
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-white/40">
              {tabs.find(t => t.key === activeTab)?.desc} — showing latest {rows.length} rows
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
            <span className="text-[10px] text-green-400 font-mono">LIVE STREAMING</span>
          </div>
        </div>

        {loading && rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 gap-3">
            <RefreshCw className="w-8 h-8 text-blue-400 animate-spin" />
            <p className="text-white/40 text-sm">Fetching pipeline data...</p>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState tab={activeTab} />
        ) : (
          <div className="space-y-2">
            {rows.map((row, i) => (
              <DataRow key={i} row={row} tab={activeTab}
                       expanded={expandedRow === i}
                       onToggle={() => setExpandedRow(expandedRow === i ? null : i)} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

function Stat({ label, value, color }) {
  return (
    <div className="text-center">
      <div className="text-sm font-bold font-mono" style={{ color }}>{value}</div>
      <div className="text-[9px] text-white/40 uppercase tracking-wider">{label}</div>
    </div>
  );
}

function EmptyState({ tab }) {
  return (
    <div className="flex flex-col items-center justify-center h-64 gap-4 rounded-2xl border border-white/5"
         style={{ background: 'rgba(255,255,255,0.01)' }}>
      <Server className="w-10 h-10 text-white/20" />
      <div className="text-center">
        <p className="text-white/50 text-sm font-medium">No {tab} data yet</p>
        <p className="text-white/30 text-xs mt-1">The harvester will populate {tab === 'bronze' ? 'bronze.api_responses' : 'silver.flight_cache'} on its next run</p>
      </div>
    </div>
  );
}

function DataRow({ row, tab, expanded, onToggle }) {
  const isNested = row.raw_payload !== undefined;

  const renderPayloadRows = () => {
    try {
      const payload = typeof row.raw_payload === 'string' ? JSON.parse(row.raw_payload) : row.raw_payload;
      const flights = Array.isArray(payload) ? payload : [payload];
      return flights.slice(0, 5).map((f, j) => (
        <div key={j} className="bg-black/20 rounded-lg p-3 font-mono text-[10px] text-white/60 leading-5 overflow-x-auto">
          <pre>{JSON.stringify(f, null, 2)}</pre>
        </div>
      ));
    } catch {
      return <pre className="text-[10px] text-white/40 font-mono">{String(row.raw_payload)}</pre>;
    }
  };

  return (
    <div className="rounded-xl border border-white/5 transition-all overflow-hidden"
         style={{ background: expanded ? 'rgba(30,40,70,0.4)' : 'rgba(15,22,35,0.6)' }}>
      <button onClick={onToggle}
              className="w-full flex items-center gap-4 px-4 py-3 text-left hover:bg-white/5 transition-colors">
        <ChevronRight className={`w-4 h-4 text-white/30 shrink-0 transition-transform ${expanded ? 'rotate-90' : ''}`} />

        {tab === 'bronze' ? (
          <>
            <span className="font-mono text-xs text-blue-300 w-24 shrink-0">{row.flight_number || '—'}</span>
            <span className="text-[10px] text-white/40 w-48 shrink-0">{row.fetched_at ? new Date(row.fetched_at).toLocaleString() : '—'}</span>
            <span className="text-[10px] text-white/30 truncate">
              {row.raw_payload 
                ? `${Array.isArray(row.raw_payload) ? row.raw_payload.length : 1} flight record(s) — click to expand`
                : 'No payload'}
            </span>
            <span className="ml-auto text-[10px] font-mono text-orange-400 shrink-0">#{row.response_id}</span>
          </>
        ) : (
          <>
            <span className="font-mono text-xs text-blue-300 w-24 shrink-0">{row.flight_number || '—'}</span>
            <span className="text-[10px] text-white/40 w-32 shrink-0">{row.departure_airport} → {row.arrival_airport}</span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
              row.status === 'on_time' ? 'bg-green-500/15 text-green-400' :
              row.status === 'delayed' ? 'bg-yellow-500/15 text-yellow-400' :
              'bg-red-500/15 text-red-400'}`}>
              {row.status || 'unknown'}
            </span>
            <span className="text-[10px] text-white/30 ml-2">{row.estimated_delay_minutes != null ? `+${row.estimated_delay_minutes} min delay` : ''}</span>
            <span className="ml-auto text-[10px] text-white/40 shrink-0">{row.updated_at ? new Date(row.updated_at).toLocaleString() : '—'}</span>
          </>
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-4 space-y-2 border-t border-white/5 pt-3">
          {tab === 'bronze' && isNested ? (
            renderPayloadRows()
          ) : (
            <pre className="bg-black/20 rounded-lg p-3 text-[10px] text-white/60 font-mono overflow-x-auto leading-5">
              {JSON.stringify(row, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}

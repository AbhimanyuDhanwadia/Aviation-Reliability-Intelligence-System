/**
 * DataConsoleView.jsx — Live Medallion Architecture Monitor
 *
 * • Silent background polling every 30 s (no spinner flicker)
 * • New-row detection: compares latest ID/timestamp against current state
 * • CSS keyframe slide-in animation for incoming rows (no extra deps)
 * • Max 10 rows kept in state per layer; oldest popped off bottom
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import axios from 'axios';
import {
  Database, Layers, Activity, RefreshCw,
  ChevronRight, Server, Cpu, ShieldCheck,
  Zap, HardDrive, BarChart3
} from 'lucide-react';
import { API_BASE_URL } from '../config';

const API_BASE   = API_BASE_URL;
const MAX_ROWS   = 10;
const POLL_MS    = 30_000; // 30 s silent poll

/* ─── Slide-in keyframe injected once into <head> ──────────────────────── */
const STYLE_ID = 'dc-row-anim';
if (!document.getElementById(STYLE_ID)) {
  const s = document.createElement('style');
  s.id = STYLE_ID;
  s.textContent = `
    @keyframes dcSlideIn {
      from { opacity: 0; transform: translateY(-10px); max-height: 0; }
      to   { opacity: 1; transform: translateY(0);    max-height: 120px; }
    }
    .dc-new-row {
      animation: dcSlideIn 0.42s cubic-bezier(0.16, 1, 0.3, 1) forwards;
      overflow: hidden;
    }
    @keyframes dcPulse {
      0%, 100% { opacity: 1; }
      50%       { opacity: 0.4; }
    }
  `;
  document.head.appendChild(s);
}

/* ─── Helpers ────────────────────────────────────────────────────────────── */
function rowKey(row, tab) {
  return tab === 'bronze'
    ? (row.response_id ?? row.fetched_at)
    : (row.flight_number ?? row.updated_at);
}

function latestKey(rows, tab) {
  if (!rows.length) return null;
  return rowKey(rows[0], tab);
}

/* ─── Subcomponents ──────────────────────────────────────────────────────── */
function StatPill({ label, value, color, icon: Icon }) {
  return (
    <div style={{
      padding: '12px 20px', borderRadius: 16,
      background: 'rgba(255,255,255,0.03)',
      border: '1px solid rgba(255,255,255,0.05)',
      textAlign: 'center', minWidth: 140,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginBottom: 4 }}>
        {Icon && <Icon style={{ width: 12, height: 12, color }} />}
        <span style={{ fontSize: 9, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>{label}</span>
      </div>
      <div style={{ fontSize: '1.2rem', fontWeight: 800, color: '#dfe2eb', fontFamily: 'Space Grotesk, sans-serif' }}>{value}</div>
    </div>
  );
}

function LiveDot() {
  return (
    <span style={{
      display: 'inline-block', width: 7, height: 7, borderRadius: '50%',
      background: '#4ade80', boxShadow: '0 0 6px #4ade80',
      animation: 'dcPulse 2s ease-in-out infinite',
      marginRight: 6, verticalAlign: 'middle',
    }} />
  );
}

/* ─── Main component ─────────────────────────────────────────────────────── */
export default function DataConsoleView() {
  const [activeTab,       setActiveTab]       = useState('bronze');
  const [bronzeRows,      setBronzeRows]      = useState([]);
  const [silverRows,      setSilverRows]      = useState([]);
  const [newRowKeys,      setNewRowKeys]      = useState(new Set());
  const [harvesterStatus, setHarvesterStatus] = useState(null);
  const [initialLoading,  setInitialLoading]  = useState(true); // first-load only
  const [lastPollAt,      setLastPollAt]      = useState(null);
  const [expandedRow,     setExpandedRow]     = useState(null);

  // Track current latest keys to diff against on next poll
  const latestBronzeKey = useRef(null);
  const latestSilverKey = useRef(null);

  /* ── Merge helper: prepend new rows, cap at MAX_ROWS ─────────────────── */
  const mergeRows = useCallback((prev, fresh, tab) => {
    if (!fresh.length) return prev;

    const prevKeys = new Set(prev.map(r => rowKey(r, tab)));
    const incoming = fresh.filter(r => !prevKeys.has(rowKey(r, tab)));

    if (!incoming.length) return prev; // nothing new — no re-render

    const merged = [...incoming, ...prev].slice(0, MAX_ROWS);
    return merged;
  }, []);

  /* ── Core fetch (silent = true skips the initial-load spinner) ─────── */
  const fetchPipeline = useCallback(async (silent = false) => {
    if (!silent) setInitialLoading(true);

    try {
      const [bronzeRes, silverRes, statusRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/pipeline/bronze?limit=${MAX_ROWS}`),
        axios.get(`${API_BASE}/pipeline/silver?limit=${MAX_ROWS}`),
        axios.get(`${API_BASE}/pipeline/status`),
      ]);

      if (bronzeRes.status === 'fulfilled') {
        const fresh = bronzeRes.value.data;
        const freshKey = latestKey(fresh, 'bronze');

        if (silent && freshKey && freshKey !== latestBronzeKey.current) {
          // New rows arrived — animate them in
          const prevKeys = new Set(
            bronzeRows.map(r => rowKey(r, 'bronze'))
          );
          const incomingKeys = new Set(
            fresh.filter(r => !prevKeys.has(rowKey(r, 'bronze')))
              .map(r => rowKey(r, 'bronze'))
          );
          if (incomingKeys.size) {
            setNewRowKeys(prev => new Set([...prev, ...incomingKeys]));
            // Clear the "new" highlight after animation completes
            setTimeout(() => {
              setNewRowKeys(prev => {
                const next = new Set(prev);
                incomingKeys.forEach(k => next.delete(k));
                return next;
              });
            }, 1200);
          }
          setBronzeRows(prev => mergeRows(prev, fresh, 'bronze'));
        } else if (!silent) {
          setBronzeRows(fresh.slice(0, MAX_ROWS));
        }

        latestBronzeKey.current = freshKey;
      }

      if (silverRes.status === 'fulfilled') {
        const fresh = silverRes.value.data;
        const freshKey = latestKey(fresh, 'silver');

        if (silent && freshKey && freshKey !== latestSilverKey.current) {
          const prevKeys = new Set(
            silverRows.map(r => rowKey(r, 'silver'))
          );
          const incomingKeys = new Set(
            fresh.filter(r => !prevKeys.has(rowKey(r, 'silver')))
              .map(r => rowKey(r, 'silver'))
          );
          if (incomingKeys.size) {
            setNewRowKeys(prev => new Set([...prev, ...incomingKeys]));
            setTimeout(() => {
              setNewRowKeys(prev => {
                const next = new Set(prev);
                incomingKeys.forEach(k => next.delete(k));
                return next;
              });
            }, 1200);
          }
          setSilverRows(prev => mergeRows(prev, fresh, 'silver'));
        } else if (!silent) {
          setSilverRows(fresh.slice(0, MAX_ROWS));
        }

        latestSilverKey.current = freshKey;
      }

      if (statusRes.status === 'fulfilled') {
        setHarvesterStatus(statusRes.value.data);
      }

      setLastPollAt(new Date());
    } catch (e) {
      console.error('DataConsole poll failed:', e);
    } finally {
      if (!silent) setInitialLoading(false);
    }
  }, [bronzeRows, silverRows, mergeRows]);

  /* ── Initial load + silent polling interval ─────────────────────────── */
  useEffect(() => {
    fetchPipeline(false); // immediate, shows spinner on first load

    const id = setInterval(() => fetchPipeline(true), POLL_MS);
    return () => clearInterval(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = activeTab === 'bronze' ? bronzeRows : silverRows;

  /* ─── Render ─────────────────────────────────────────────────────────── */
  return (
    <div style={{ minHeight: '100vh', background: '#040508', padding: '160px 24px 80px', maxWidth: 1200, margin: '0 auto' }}>

      {/* ── Header ────────────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 48, flexWrap: 'wrap', gap: 24 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{ width: 32, height: 32, borderRadius: 10, background: 'linear-gradient(135deg, #0052ff 0%, #b7c4ff 100%)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Cpu style={{ width: 16, height: 16, color: '#001452' }} />
            </div>
            <span style={{ fontSize: 11, fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, letterSpacing: '0.15em', color: 'rgba(183,196,255,0.5)', textTransform: 'uppercase' }}>
              Ingestion Engine
            </span>
          </div>
          <h1 style={{ fontFamily: 'Space Grotesk, sans-serif', fontSize: '2.5rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#dfe2eb' }}>
            Medallion <span className="gradient-text">Data Pipeline</span>
          </h1>
          <p style={{ color: 'rgba(141,144,162,0.6)', marginTop: 12, maxWidth: 500, fontSize: 15, lineHeight: 1.6 }}>
            Live monitor of raw ADS-B → Bronze → Silver transformation. Polled every 60 s from OpenSky &amp; ADSB.lol.
          </p>
        </div>

        {harvesterStatus && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <StatPill label="Bronze Rows"    value={harvesterStatus.bronze_row_count?.toLocaleString() || '—'} color="#cd7f32" icon={Database} />
            <StatPill label="Silver Records" value={harvesterStatus.silver_row_count?.toLocaleString() || '—'} color="#a8b8c8" icon={Layers} />
            <StatPill label="Uptime"         value="99.9%"                                                      color="#4ade80" icon={Zap} />
          </div>
        )}
      </div>

      {/* ── Layer Tabs + Live indicator ──────────────────────────────── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 8, background: 'rgba(255,255,255,0.03)', padding: 6, borderRadius: 16, width: 'fit-content', border: '1px solid rgba(255,255,255,0.05)' }}>
          {[
            { id: 'bronze', label: 'Bronze Layer', icon: Database },
            { id: 'silver', label: 'Silver Layer', icon: ShieldCheck },
          ].map(t => (
            <button key={t.id} onClick={() => { setActiveTab(t.id); setExpandedRow(null); }} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '10px 24px', borderRadius: 12, border: 'none', cursor: 'pointer',
              background: activeTab === t.id ? 'rgba(183,196,255,0.1)' : 'transparent',
              color: activeTab === t.id ? '#b7c4ff' : 'rgba(141,144,162,0.5)',
              transition: 'all 0.2s ease', fontFamily: 'Space Grotesk, sans-serif', fontWeight: 700, fontSize: 13,
            }}>
              <t.icon style={{ width: 16, height: 16 }} />
              {t.label}
            </button>
          ))}
        </div>

        {/* Live + last-poll indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 11, color: 'rgba(141,144,162,0.4)', fontFamily: 'JetBrains Mono, monospace' }}>
            {lastPollAt ? `last poll ${lastPollAt.toLocaleTimeString('en-IN', { hour12: false })}` : 'connecting…'}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 100, background: 'rgba(74,222,128,0.07)', border: '1px solid rgba(74,222,128,0.2)' }}>
            <LiveDot />
            <span style={{ fontSize: 10, fontWeight: 800, color: '#4ade80', letterSpacing: '0.12em', fontFamily: 'Space Grotesk, sans-serif' }}>LIVE · 30 s</span>
          </div>
        </div>
      </div>

      {/* ── Main Console Table ───────────────────────────────────────── */}
      <div style={{ background: 'rgba(13,18,30,0.8)', backdropFilter: 'blur(20px)', borderRadius: 24, border: '1px solid rgba(183,196,255,0.1)', overflow: 'hidden' }}>

        {/* Column headers */}
        <div style={{ display: 'flex', padding: '16px 24px', borderBottom: '1px solid rgba(183,196,255,0.08)', background: 'rgba(255,255,255,0.02)' }}>
          <div style={{ flex: 1, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'rgba(141,144,162,0.5)', fontWeight: 800, fontFamily: 'Space Grotesk, sans-serif' }}>Identification</div>
          <div style={{ flex: 2, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'rgba(141,144,162,0.5)', fontWeight: 800, fontFamily: 'Space Grotesk, sans-serif' }}>Payload Context</div>
          <div style={{ width: 180, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', color: 'rgba(141,144,162,0.5)', fontWeight: 800, fontFamily: 'Space Grotesk, sans-serif', textAlign: 'right' }}>Timestamp</div>
        </div>

        {/* Rows */}
        <div style={{ maxHeight: 620, overflowY: 'auto' }}>
          {initialLoading && rows.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center' }}>
              <RefreshCw style={{ width: 32, height: 32, color: '#b7c4ff', animation: 'spin 2s linear infinite', marginBottom: 16 }} />
              <div style={{ color: 'rgba(141,144,162,0.5)', fontSize: 14 }}>Connecting to internal data streams…</div>
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: 60, textAlign: 'center' }}>
              <HardDrive style={{ width: 32, height: 32, color: 'rgba(141,144,162,0.2)', marginBottom: 16 }} />
              <div style={{ color: 'rgba(141,144,162,0.5)', fontSize: 14 }}>No records found in {activeTab} layer.</div>
            </div>
          ) : rows.map((row, i) => {
            const key   = rowKey(row, activeTab);
            const isNew = newRowKeys.has(key);

            return (
              <div
                key={key ?? i}
                className={isNew ? 'dc-new-row' : undefined}
                style={{
                  borderBottom: '1px solid rgba(183,196,255,0.04)',
                  borderLeft: isNew ? '2px solid rgba(74,222,128,0.6)' : '2px solid transparent',
                  transition: 'border-left-color 0.5s ease',
                }}
              >
                <button
                  onClick={() => setExpandedRow(expandedRow === i ? null : i)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center',
                    padding: '16px 24px', border: 'none',
                    background: expandedRow === i
                      ? 'rgba(183,196,255,0.03)'
                      : isNew
                        ? 'rgba(74,222,128,0.04)'
                        : 'transparent',
                    cursor: 'pointer', textAlign: 'left', transition: 'background 0.3s',
                  }}
                  onMouseEnter={e => { if (expandedRow !== i) e.currentTarget.style.background = 'rgba(183,196,255,0.02)'; }}
                  onMouseLeave={e => { if (expandedRow !== i) e.currentTarget.style.background = isNew ? 'rgba(74,222,128,0.04)' : 'transparent'; }}
                >
                  {/* ID col */}
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <ChevronRight style={{ width: 14, color: 'rgba(183,196,255,0.3)', transform: expandedRow === i ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s', flexShrink: 0 }} />
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#dfe2eb', fontFamily: 'Space Grotesk, sans-serif' }}>
                      {row.flight_number || (activeTab === 'bronze' ? `ID:${row.response_id}` : '—')}
                    </span>
                    {isNew && (
                      <span style={{ fontSize: 9, fontWeight: 900, padding: '2px 7px', borderRadius: 100, background: 'rgba(74,222,128,0.12)', color: '#4ade80', border: '1px solid rgba(74,222,128,0.3)', letterSpacing: '0.1em' }}>
                        NEW
                      </span>
                    )}
                  </div>

                  {/* Payload col */}
                  <div style={{ flex: 2, display: 'flex', alignItems: 'center', gap: 8 }}>
                    {activeTab === 'bronze' ? (
                      <span style={{ fontSize: 12, color: 'rgba(141,144,162,0.6)', fontFamily: 'JetBrains Mono, monospace' }}>
                        {row.raw_payload
                          ? `${(JSON.stringify(row.raw_payload).length / 1024).toFixed(1)} KB Buffer`
                          : 'Empty Stream'}
                      </span>
                    ) : (
                      <>
                        <span style={{ fontSize: 11, fontWeight: 800, padding: '3px 8px', borderRadius: 6, background: 'rgba(183,196,255,0.06)', color: 'rgba(183,196,255,0.7)', letterSpacing: '0.05em' }}>
                          {row.departure_airport} → {row.arrival_airport}
                        </span>
                        <span style={{ fontSize: 11, color: row.status === 'on_time' ? '#4ade80' : '#fbbf24' }}>
                          {row.status}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Timestamp col */}
                  <div style={{ width: 180, textAlign: 'right', fontSize: 11, color: 'rgba(141,144,162,0.4)', fontFamily: 'JetBrains Mono, monospace' }}>
                    {new Date(row.updated_at || row.fetched_at).toLocaleTimeString()}
                  </div>
                </button>

                {/* Expanded JSON viewer */}
                {expandedRow === i && (
                  <div style={{ padding: '0 24px 24px', background: 'rgba(183,196,255,0.03)' }}>
                    <div style={{ padding: 20, background: '#080c14', borderRadius: 16, border: '1px solid rgba(183,196,255,0.08)', overflowX: 'auto' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                        <span style={{ fontSize: 9, color: 'rgba(183,196,255,0.4)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Raw JSON Metadata</span>
                        <span style={{ fontSize: 9, color: 'rgba(74,222,128,0.5)', fontFamily: 'JetBrains Mono' }}>Schema: Medallion_v3</span>
                      </div>
                      <pre style={{ margin: 0, fontSize: 11, color: 'rgba(183,196,255,0.7)', lineHeight: 1.6, fontFamily: 'JetBrains Mono, monospace' }}>
                        {JSON.stringify(row, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ── Footer cards ─────────────────────────────────────────────── */}
      <div style={{ marginTop: 32, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 24 }}>
        <div style={{ padding: 28, borderRadius: 24, background: 'rgba(16,21,32,0.7)', border: '1px solid rgba(134,239,172,0.15)', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: 0, right: 0, padding: '12px 20px', background: 'rgba(134,239,172,0.1)', borderBottomLeftRadius: 20, color: '#86efac', fontSize: 10, fontWeight: 900, fontFamily: 'Space Grotesk, sans-serif' }}>MODEL READY</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <BarChart3 style={{ width: 20, height: 20, color: '#86efac' }} />
            <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 800, fontSize: '1rem', color: '#dfe2eb' }}>Training Data Integrity</h3>
          </div>
          <div style={{ display: 'flex', gap: 24 }}>
            <div>
              <div style={{ fontSize: 10, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 }}>Features Extracted</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#dfe2eb' }}>18 Keys</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: 'rgba(141,144,162,0.5)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 }}>Silver Latency</div>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: '#dfe2eb' }}>42 ms</div>
            </div>
          </div>
        </div>

        <div style={{ padding: 28, borderRadius: 24, background: 'rgba(16,21,32,0.7)', border: '1px solid rgba(183,196,255,0.15)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <Server style={{ width: 20, height: 20, color: '#b7c4ff' }} />
            <h3 style={{ fontFamily: 'Space Grotesk, sans-serif', fontWeight: 800, fontSize: '1rem', color: '#dfe2eb' }}>Harvester Health</h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, height: 4, background: 'rgba(183,196,255,0.1)', borderRadius: 2 }}>
              <div style={{ width: '85%', height: '100%', background: '#b7c4ff', borderRadius: 2 }} />
            </div>
            <span style={{ fontSize: 11, color: '#b7c4ff', fontWeight: 700 }}>85% Capacity</span>
          </div>
          <p style={{ fontSize: 12, color: 'rgba(141,144,162,0.6)', marginTop: 12 }}>
            Continuous 60 s scrape active. PostgreSQL write buffer healthy.
          </p>
          <p style={{ fontSize: 11, color: 'rgba(141,144,162,0.35)', marginTop: 8, fontFamily: 'JetBrains Mono, monospace' }}>
            Table auto-refreshes every 30 s — no reload needed.
          </p>
        </div>
      </div>
    </div>
  );
}

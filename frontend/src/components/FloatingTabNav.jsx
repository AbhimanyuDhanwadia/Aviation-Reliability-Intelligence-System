/**
 * FloatingTabNav.jsx
 * Premium sticky floating navigation pill with magnetic cursor effect.
 * Tabs: Overview | Live Radar | Track Flight | Fleet Analytics
 */
import { useRef, useCallback } from 'react';
import { Globe, Map, Search, BarChart3, Database } from 'lucide-react';

const TABS = [
  { id: 'overview',  label: 'Overview',        Icon: Globe    },
  { id: 'radar',     label: 'Live Radar',       Icon: Map      },
  { id: 'track',     label: 'Track Flight',     Icon: Search   },
  { id: 'analytics', label: 'Fleet Analytics',  Icon: BarChart3 },
  { id: 'data',      label: 'Data Console',     Icon: Database  },
];

export default function FloatingTabNav({ activeTab, onTabChange }) {
  const tabRefs = useRef({});

  // Magnetic pull toward cursor
  const handleMouseMove = useCallback((tabId, e) => {
    const el = tabRefs.current[tabId];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width  / 2;
    const cy = rect.top  + rect.height / 2;
    const dx = (e.clientX - cx) * 0.28;
    const dy = (e.clientY - cy) * 0.28;
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    el.style.transition = 'transform 0.15s ease-out';
  }, []);

  const handleMouseLeave = useCallback((tabId) => {
    const el = tabRefs.current[tabId];
    if (!el) return;
    el.style.transform = 'translate(0, 0)';
    el.style.transition = 'transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)';
  }, []);

  return (
    <nav className="floating-nav" role="tablist" aria-label="Main navigation">
      {TABS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        return (
          <button
            key={id}
            role="tab"
            aria-selected={isActive}
            ref={el => { tabRefs.current[id] = el; }}
            onMouseMove={e => handleMouseMove(id, e)}
            onMouseLeave={() => handleMouseLeave(id)}
            onClick={() => onTabChange(id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 16px',
              borderRadius: 100,
              border: 'none',
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 700,
              fontFamily: "'Space Grotesk', sans-serif",
              letterSpacing: '0.03em',
              transition: 'background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease',
              background: isActive
                ? 'linear-gradient(135deg, rgba(183,196,255,0.18), rgba(0,82,255,0.26))'
                : 'transparent',
              color: isActive ? '#b7c4ff' : 'rgba(141,144,162,0.55)',
              boxShadow: isActive
                ? '0 0 20px rgba(0,82,255,0.18), inset 0 1px 0 rgba(255,255,255,0.06)'
                : 'none',
              outline: 'none',
            }}
            onMouseEnter={e => {
              if (!isActive) {
                e.currentTarget.style.color = 'rgba(183,196,255,0.8)';
                e.currentTarget.style.background = 'rgba(183,196,255,0.06)';
              }
            }}
          >
            <Icon
              style={{
                width: 13, height: 13,
                strokeWidth: isActive ? 2 : 1.5,
                flexShrink: 0,
              }}
            />
            <span className="hidden sm:inline">{label}</span>
            {id === 'radar' && (
              <span style={{
                fontSize: 7, padding: '1px 5px', borderRadius: 100,
                background: 'rgba(74,222,128,0.14)',
                color: '#4ade80',
                border: '1px solid rgba(74,222,128,0.25)',
                letterSpacing: '0.1em',
                fontWeight: 900,
              }}>
                LIVE
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}

/**
 * App.jsx — Main tab shell with:
 *   • Preloader (altimeter 0→100 + clip-path wipe)
 *   • Lenis-style smooth scroll (pure rAF implementation, no npm)
 *   • GSAP-style tab transitions (opacity + scale, pure rAF)
 *   • FloatingTabNav with magnetic cursor effect
 *   • GrainOverlay (fixed SVG noise at 4% opacity)
 *   • React Router legacy routes preserved for deep links
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';

import GrainOverlay     from './components/GrainOverlay';
import Preloader        from './components/Preloader';
import FloatingTabNav   from './components/FloatingTabNav';

import OverviewView      from './views/OverviewView';
import LiveRadarView     from './views/LiveRadarView';
import TrackFlightView   from './views/TrackFlightView';
import FleetAnalyticsView from './views/FleetAnalyticsView';
import DataConsoleView     from './views/DataConsoleView';

// Legacy pages kept for deep-link compat
import LandingPage   from './pages/LandingPage';
import Dashboard     from './pages/Dashboard';
import LiveMapRebuilt from './pages/LiveMapRebuilt';
import Analytics     from './pages/Analytics';
import FlightDetails from './pages/FlightDetails';
import LivePipeline  from './pages/LivePipeline';

// ─── Lenis-style smooth scroll (pure RAF) ───────────────────────────────────
function useSmoothScroll(enabled = true) {
  const state = useRef({ current: 0, target: 0, ease: 0.1, raf: null, active: false });

  const start = useCallback(() => {
    const s = state.current;
    if (!enabled || s.active) return;
    s.active = true;

    const tick = () => {
      s.current += (s.target - s.current) * s.ease;
      if (Math.abs(s.target - s.current) > 0.1) {
        window.scrollTo(0, s.current);
      }
      s.raf = requestAnimationFrame(tick);
    };

    const onWheel = (e) => {
      e.preventDefault();
      s.target += e.deltaY;
      s.target = Math.max(0, Math.min(s.target, document.body.scrollHeight - window.innerHeight));
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    s.raf = requestAnimationFrame(tick);
    s._cleanup = () => {
      window.removeEventListener('wheel', onWheel);
      cancelAnimationFrame(s.raf);
      s.active = false;
    };
  }, [enabled]);

  const stop = useCallback(() => {
    state.current._cleanup?.();
  }, []);

  return { start, stop };
}

// ─── GSAP-style transition (pure rAF CSS animation) ─────────────────────────
function useViewTransition() {
  const containerRef = useRef(null);

  const transition = useCallback((onSwap) => {
    const el = containerRef.current;
    if (!el) { onSwap(); return; }

    // Phase 1: fade + scale out
    el.style.transition = 'opacity 0.22s ease, transform 0.22s ease';
    el.style.opacity = '0';
    el.style.transform = 'scale(0.98) translateY(6px)';

    setTimeout(() => {
      onSwap();
      // Phase 2: reset to above position, then animate in
      el.style.transition = 'none';
      el.style.opacity = '0';
      el.style.transform = 'scale(1.02) translateY(-6px)';
      // Force reflow
      void el.offsetHeight;
      el.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
      el.style.opacity = '1';
      el.style.transform = 'scale(1) translateY(0)';
    }, 230);
  }, []);

  return { containerRef, transition };
}

// ─── Tab Shell ───────────────────────────────────────────────────────────────
function TabShell() {
  const [preloaderDone, setPreloaderDone] = useState(false);
  const [activeTab, setActiveTab]         = useState('overview');
  const [initialFlight, setInitialFlight] = useState('');
  const [radarActive, setRadarActive]     = useState(false);
  const { containerRef, transition }      = useViewTransition();
  const { start: startScroll, stop: stopScroll } = useSmoothScroll(false); // off by default for compat

  const handleTabChange = useCallback((tab, flightQuery = '') => {
    if (tab === activeTab && !flightQuery) return;
    transition(() => {
      setActiveTab(tab);
      if (tab === 'track' && flightQuery) setInitialFlight(flightQuery);
      setRadarActive(tab === 'radar');
      // Scroll to top on tab change (except radar which is fullscreen)
      if (tab !== 'radar') window.scrollTo({ top: 0 });
    });
  }, [activeTab, transition]);

  // URL param support: ?tab=track&flight=AI-204
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const t = p.get('tab');
    const f = p.get('flight');
    if (t) setActiveTab(t);
    if (f) { setInitialFlight(f); setActiveTab('track'); }
  }, []);

  const renderView = () => {
    switch (activeTab) {
      case 'overview':  return <OverviewView onTabChange={handleTabChange} />;
      case 'radar':     return <LiveRadarView onTabChange={handleTabChange} />;
      case 'track':     return <TrackFlightView initialFlight={initialFlight} onTabChange={handleTabChange} />;
      case 'analytics': return <FleetAnalyticsView />;
      case 'data':      return <DataConsoleView onTabChange={handleTabChange} />;
      default:          return <OverviewView onTabChange={handleTabChange} />;
    }
  };

  return (
    <>
      {/* Film grain overlay */}
      <GrainOverlay />

      {/* Preloader — shown once per session */}
      {!preloaderDone && <Preloader onComplete={() => setPreloaderDone(true)} />}

      {/* Floating tab navigation — always visible */}
      <FloatingTabNav activeTab={activeTab} onTabChange={handleTabChange} />

      {/* Radar: show minimal back button overlay in addition to tab nav */}
      {radarActive && (
        <button
          onClick={() => handleTabChange('overview')}
          style={{
            position: 'fixed', top: '4rem', left: '1rem', zIndex: 1001,
            padding: '8px 16px', borderRadius: 100, border: '1px solid rgba(255,255,255,0.15)',
            background: 'rgba(10,14,28,0.75)', backdropFilter: 'blur(20px)',
            color: 'rgba(255,255,255,0.7)', fontSize: 12, fontWeight: 700,
            fontFamily: 'Space Grotesk, sans-serif', cursor: 'pointer', letterSpacing: '0.06em',
          }}
        >
          ← Exit Radar
        </button>
      )}

      {/* View container */}
      <div
        ref={containerRef}
        style={{
          opacity: preloaderDone ? 1 : 0,
          transition: preloaderDone ? 'opacity 0.4s ease' : 'none',
          // Radar is fullscreen, others are scrollable
          position: radarActive ? 'fixed' : 'relative',
          inset: radarActive ? 0 : 'auto',
          overflow: radarActive ? 'hidden' : 'visible',
        }}
      >
        {renderView()}
      </div>

    </>
  );
}

// ─── Root App ────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <Router>
      <Routes>
        {/* Legacy deep-link routes (preserved) */}
        <Route path="/dashboard"  element={<Dashboard />} />
        <Route path="/map"        element={<LiveMapRebuilt />} />
        <Route path="/analytics"  element={<Analytics />} />
        <Route path="/pipeline"   element={<LivePipeline />} />
        <Route path="/flight/:id" element={<FlightDetails />} />

        {/* New tab shell — catches root and everything else */}
        <Route path="/*" element={<TabShell />} />
      </Routes>
    </Router>
  );
}

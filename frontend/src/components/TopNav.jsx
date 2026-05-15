/**
 * Shared TopNav component used across all inner pages (Dashboard, Analytics, LiveMap, FlightDetails).
 * Always shows logo linking back to landing page, and the main nav links.
 */
import { useNavigate, useLocation } from 'react-router-dom';
import { Plane, Globe } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Flight Search', to: '/dashboard' },
  { label: 'Globe Radar', to: '/map' },
  { label: 'Analytics', to: '/analytics' },
];

export default function TopNav({ extra }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();

  return (
    <header className="fixed top-0 w-full z-50 flex justify-between items-center px-5 md:px-8 h-16 border-b border-outline-variant/10"
            style={{ background: 'rgba(16,20,26,0.93)', backdropFilter: 'blur(20px)', boxShadow: '0 0 40px rgba(0,82,255,0.06)' }}>

      {/* Logo — always links to landing page */}
      <button onClick={() => navigate('/')}
              className="flex items-center gap-2.5 group shrink-0">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center border border-primary/20"
             style={{ background: 'linear-gradient(135deg, rgba(183,196,255,0.15), rgba(0,82,255,0.15))' }}>
          <Plane className="w-4 h-4 text-primary group-hover:scale-110 transition-transform" strokeWidth={1.5} />
        </div>
        <span className="font-headline font-bold text-sm md:text-base tracking-tight bg-gradient-to-br from-primary to-primary-container bg-clip-text text-transparent">
          AeroReliability
        </span>
      </button>

      {/* Centre nav */}
      <nav className="hidden md:flex items-center gap-1">
        {NAV_LINKS.map(({ label, to }) => {
          const active = pathname === to;
          return (
            <button key={to} onClick={() => navigate(to)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                active
                  ? 'bg-primary/10 text-primary border border-primary/20'
                  : 'text-on-surface/60 hover:text-on-surface hover:bg-surface-container'
              }`}>
              {label}
            </button>
          );
        })}
      </nav>

      {/* Right slot (optional extra controls passed by each page) */}
      <div className="flex items-center gap-2">
        {extra}
      </div>
    </header>
  );
}

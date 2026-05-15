/**
 * Preloader.jsx
 * Black screen with an altimeter counting 0→100%, then a GSAP clip-path wipe reveal.
 * Uses inline GSAP loaded from the CDN script tag in index.html.
 */
import { useEffect, useRef, useState } from 'react';

export default function Preloader({ onComplete }) {
  const containerRef = useRef(null);
  const barRef = useRef(null);
  const [count, setCount] = useState(0);

  useEffect(() => {
    let frame;
    const duration = 1800;           // ms
    const start = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; // ease-in-out
      const val = Math.round(ease * 100);
      setCount(val);

      if (barRef.current) {
        barRef.current.style.width = `${val}%`;
      }

      if (t < 1) {
        frame = requestAnimationFrame(tick);
      } else {
        // Wipe reveal using CSS transition
        setTimeout(() => {
          if (containerRef.current) {
            containerRef.current.style.clipPath = 'inset(0 0 100% 0)';
            containerRef.current.style.transition = 'clip-path 0.65s cubic-bezier(0.76, 0, 0.24, 1)';
          }
          setTimeout(() => onComplete?.(), 700);
        }, 200);
      }
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: '#000000',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        clipPath: 'inset(0 0 0% 0)',
        transition: 'none',
      }}
    >
      {/* Logo mark */}
      <div style={{
        width: 52, height: 52, borderRadius: 16, marginBottom: 40,
        background: 'linear-gradient(135deg, rgba(183,196,255,0.12), rgba(0,82,255,0.22))',
        border: '1px solid rgba(183,196,255,0.2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"
            fill="#b7c4ff" opacity="0.9" />
        </svg>
      </div>

      {/* Altimeter counter */}
      <div style={{
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: 'clamp(3rem, 10vw, 5rem)',
        fontWeight: 800,
        letterSpacing: '-0.05em',
        color: '#ffffff',
        lineHeight: 1,
        marginBottom: 32,
        fontVariantNumeric: 'tabular-nums',
      }}>
        {count.toString().padStart(3, '0')}
        <span style={{ fontSize: '0.35em', color: 'rgba(183,196,255,0.5)', marginLeft: 4 }}>%</span>
      </div>

      {/* Progress bar */}
      <div style={{
        width: 200, height: 1,
        background: 'rgba(183,196,255,0.12)',
        borderRadius: 1, overflow: 'hidden',
      }}>
        <div
          ref={barRef}
          style={{
            height: '100%', width: '0%',
            background: 'linear-gradient(90deg, #b7c4ff, #0052ff)',
            transition: 'width 0.05s linear',
          }}
        />
      </div>

      {/* Label */}
      <p style={{
        marginTop: 20,
        fontFamily: "'Space Grotesk', sans-serif",
        fontSize: 10,
        letterSpacing: '0.25em',
        textTransform: 'uppercase',
        color: 'rgba(183,196,255,0.35)',
      }}>
        Initialising AeroTrack
      </p>
    </div>
  );
}

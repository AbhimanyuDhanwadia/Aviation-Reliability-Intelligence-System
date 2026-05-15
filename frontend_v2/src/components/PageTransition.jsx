/**
 * PageTransition — wraps a route's content and applies a smooth fade+slide-up
 * animation whenever the page mounts. Works with React Router's route rendering.
 */
import { useEffect, useRef } from 'react';

export default function PageTransition({ children }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Force a reflow before starting so the animation triggers from the beginning
    el.style.opacity = '0';
    el.style.transform = 'translateY(14px)';
    const id = requestAnimationFrame(() => {
      el.style.transition = 'opacity 0.38s ease, transform 0.38s ease';
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div ref={ref} style={{ willChange: 'opacity, transform' }}>
      {children}
    </div>
  );
}

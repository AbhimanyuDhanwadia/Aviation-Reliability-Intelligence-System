/**
 * gsap.js — GSAP stub / graceful fallback.
 *
 * GSAP is loaded via the CDN script tag in index.html.
 * This module safely exposes the window.gsap instance and a
 * scroll-trigger no-op if GSAP hasn't loaded yet.
 *
 * Usage:
 *   import { gsap, animateCounter } from '../utils/gsap';
 */

export const gsap = (typeof window !== 'undefined' && window.gsap) ? window.gsap : null;

/**
 * Animate a numeric value from 0 → target using pure requestAnimationFrame.
 * Falls back cleanly whether or not GSAP is available.
 *
 * @param {Function} setter   - React setState setter
 * @param {number}   target   - Final numeric value
 * @param {number}   duration - Animation duration in ms (default 900)
 */
export function animateCounter(setter, target, duration = 900) {
  if (target == null || isNaN(Number(target))) return;
  const end = Number(target);
  const startTime = performance.now();
  const tick = (now) => {
    const t = Math.min(1, (now - startTime) / duration);
    const ease = 1 - Math.pow(1 - t, 3); // cubic ease-out
    setter(Math.round(ease * end));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/**
 * Register a scroll-reveal on an element.
 * Uses IntersectionObserver (no GSAP dependency).
 *
 * @param {HTMLElement}  el        - Target DOM element
 * @param {Function}     onReveal  - Callback when element enters viewport
 * @param {number}       threshold - Intersection threshold (default 0.12)
 * @returns {Function} Cleanup function (call to disconnect observer)
 */
export function registerScrollReveal(el, onReveal, threshold = 0.12) {
  if (!el) return () => {};
  const io = new IntersectionObserver(
    ([entry]) => {
      if (entry.isIntersecting) {
        onReveal(el);
        io.disconnect();
      }
    },
    { threshold }
  );
  io.observe(el);
  return () => io.disconnect();
}

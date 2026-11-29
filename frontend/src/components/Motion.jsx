import { useEffect, useRef, useState } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useInView(options = { threshold: 0.3 }) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    if (!("IntersectionObserver" in window)) { setInView(true); return undefined; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setInView(true); io.disconnect(); } }, options);
    io.observe(el);
    return () => io.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return [ref, inView];
}

/** Counts up to `value` once visible. Renders the final value immediately for reduced motion. */
export function Counter({ value, prefix = "", suffix = "", duration = 1400, decimals = 0 }) {
  const [ref, inView] = useInView();
  // Show the real value by default (no-JS, crawlers, screenshots); animate only once visible.
  const [n, setN] = useState(value);
  useEffect(() => {
    if (!inView || reduced()) { setN(value); return undefined; }
    let raf;
    const start = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - start) / duration);
      setN(value * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value, duration]);
  return <span ref={ref} className="tabular-nums">{prefix}{n.toFixed(decimals)}{suffix}</span>;
}

/** Gentle vertical parallax (translate only — no layout thrash). */
export function Parallax({ speed = 0.15, className, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const offset = (r.top + r.height / 2 - window.innerHeight / 2) * -speed;
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, [speed]);
  return <div ref={ref} className={className} style={{ willChange: "transform" }}>{children}</div>;
}

/**
 * Smoothly tweens a displayed amount when it changes (e.g. a booking total).
 * The real value is always what screen readers get and what renders first;
 * only the visual digits ease between values.
 */
export function AnimatedPrice({ value, format, duration = 520, className }) {
  const target = Number(value) || 0;
  const [shown, setShown] = useState(target);
  const [pulse, setPulse] = useState(0);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (start === target) return undefined;
    setPulse((p) => p + 1);
    if (reduced()) { from.current = target; setShown(target); return undefined; }
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const v = start + (target - start) * (1 - Math.pow(1 - p, 3));
      from.current = v;
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
      else { from.current = target; setShown(target); }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return (
    <span className={className}>
      <span className="sr-only">{format(target)}</span>
      <span key={pulse} aria-hidden className="inline-block tabular-nums motion-safe:animate-[price-pop_0.6s_var(--ease-out-soft)]">{format(Math.round(shown * 100) / 100)}</span>
    </span>
  );
}

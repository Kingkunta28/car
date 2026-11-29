/**
 * MAMBO motion engine — one smooth-scroll system, one animation ticker.
 *
 * Lenis smooths wheel scrolling on pointer devices (touch keeps native
 * momentum) and GSAP's ticker drives it, so ScrollTrigger and Lenis never
 * compete. Everything is skipped when the visitor prefers reduced motion.
 */
import { useEffect, useLayoutEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

const NO_MOTION = "(prefers-reduced-motion: reduce)";
export const prefersReducedMotion = () => typeof window !== "undefined" && window.matchMedia(NO_MOTION).matches;
const finePointer = () => window.matchMedia("(hover: hover) and (pointer: fine)").matches;

let lenis = null;
export const getLenis = () => lenis;

/** Height of the fixed header plus breathing room, so targets are never covered. */
export const headerOffset = () => {
  const h = document.querySelector("[data-site-header]")?.getBoundingClientRect().height || 76;
  return Math.round(h + 16);
};

/** Scroll to an element, a "#hash" or a number — honours the header and reduced motion. */
export function scrollToTarget(target, { immediate = false } = {}) {
  const el = typeof target === "string" ? document.getElementById(target.replace(/^#/, "")) : target;
  if (typeof target === "number") {
    lenis?.resize();
    if (lenis) lenis.scrollTo(target, { immediate: true, force: true });
    else window.scrollTo(0, target);
    return true;
  }
  if (!el) return false;
  // Page height may have changed since Lenis last measured (route change,
  // lazy images) — refresh its scroll limit so the target is reachable.
  lenis?.resize();
  if (lenis && !immediate) {
    lenis.scrollTo(el, { offset: -headerOffset(), duration: 1.1, force: true });
  } else {
    const top = el.getBoundingClientRect().top + window.scrollY - headerOffset();
    window.scrollTo({ top, behavior: immediate || prefersReducedMotion() ? "auto" : "smooth" });
  }
  return true;
}

/** Mount once in the public layout. Returns a cleanup function. */
export function initSmoothScroll() {
  if (prefersReducedMotion() || lenis) return () => {};
  const root = document.documentElement;
  lenis = new Lenis({
    lerp: 0.11,            // responsive: settles quickly, no "floaty" lag
    wheelMultiplier: 1,
    smoothWheel: true,
    syncTouch: false,      // native touch scrolling on phones and tablets
    anchors: { offset: -headerOffset() },
    // Scrollable panels (menus, drawers, dialogs) scroll natively.
    prevent: (node) => !!node.closest?.("[data-lenis-prevent], [role='dialog'], [aria-modal='true']"),
  });
  lenis.on("scroll", ScrollTrigger.update);
  const raf = (time) => lenis?.raf(time * 1000);
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);

  // Any component that locks the page (menus, lightbox, filter drawer) does so
  // through body overflow. Mirror that onto Lenis so the lock is respected.
  const lockObserver = new MutationObserver(() => {
    const locked = document.body.style.overflow === "hidden";
    if (locked) lenis?.stop(); else lenis?.start();
  });
  lockObserver.observe(document.body, { attributes: true, attributeFilter: ["style"] });

  // Lazy images and fonts change page height; keep trigger positions honest.
  let resizeTimer = 0;
  const ro = new ResizeObserver(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => ScrollTrigger.refresh(), 160);
  });
  const main = document.getElementById("main");
  if (main) ro.observe(main);

  const motionQuery = window.matchMedia(NO_MOTION);
  const onMotionChange = () => { if (motionQuery.matches) destroy(); };
  motionQuery.addEventListener("change", onMotionChange);

  function destroy() {
    gsap.ticker.remove(raf);
    lockObserver.disconnect();
    ro.disconnect();
    window.clearTimeout(resizeTimer);
    motionQuery.removeEventListener("change", onMotionChange);
    lenis?.destroy();
    lenis = null;
    root.classList.remove("lenis", "lenis-smooth");
  }
  return destroy;
}

/**
 * Pointer details: magnetic buttons ([data-magnetic]) and glass highlights that
 * follow the pointer ([data-sheen]). One delegated, rAF-throttled listener.
 */
export function initPointerFx() {
  if (prefersReducedMotion() || !finePointer()) return () => {};
  let frame = 0;
  let last = null;
  let magnet = null;

  const release = (el) => {
    if (!el) return;
    el.style.transform = "";
  };
  const apply = () => {
    frame = 0;
    if (!last) return;
    const { x, y, target } = last;
    const sheen = target.closest?.("[data-sheen]");
    if (sheen) {
      const r = sheen.getBoundingClientRect();
      sheen.style.setProperty("--mx", `${(((x - r.left) / r.width) * 100).toFixed(1)}%`);
      sheen.style.setProperty("--my", `${(((y - r.top) / r.height) * 100).toFixed(1)}%`);
    }
    const m = target.closest?.("[data-magnetic]");
    if (m !== magnet) { release(magnet); magnet = m; }
    if (m && !m.matches(":disabled")) {
      const r = m.getBoundingClientRect();
      const dx = (x - (r.left + r.width / 2)) / (r.width / 2);
      const dy = (y - (r.top + r.height / 2)) / (r.height / 2);
      m.style.transform = `translate3d(${(dx * 5).toFixed(2)}px, ${(dy * 4).toFixed(2)}px, 0)`;
    }
  };
  const onMove = (e) => {
    last = { x: e.clientX, y: e.clientY, target: e.target };
    if (!frame) frame = requestAnimationFrame(apply);
  };
  const onLeave = () => { release(magnet); magnet = null; };
  document.addEventListener("pointermove", onMove, { passive: true });
  document.addEventListener("pointerleave", onLeave);
  window.addEventListener("blur", onLeave);
  return () => {
    cancelAnimationFrame(frame);
    onLeave();
    document.removeEventListener("pointermove", onMove);
    document.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("blur", onLeave);
  };
}

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * Scroll-driven effects for a page, declared in markup:
 *  - [data-parallax="0.12"]   decorative/background layer drifts (yPercent) — never text
 *  - [data-reveal-img]        image frame opens from a soft inset; inner img settles from 1.06
 *  - [data-scrub-line]        scaleX/scaleY 0→1 progress line tied to its section
 *  - [data-tint]              section background warms as it crosses the viewport
 * Content is always present and readable: effects only touch transform and
 * clip-path on frames, and clip-path never starts closed.
 */
export function useScrollFx(rootRef, deps = []) {
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.utils.toArray("[data-parallax]", root).forEach((layer) => {
          const amount = Number(layer.dataset.parallax || 0.1) * 100;
          gsap.fromTo(layer, { yPercent: -amount / 2 }, {
            yPercent: amount / 2, ease: "none",
            scrollTrigger: { trigger: layer.closest("[data-parallax-root]") || layer.parentElement, start: "top bottom", end: "bottom top", scrub: 0.6 },
          });
        });

        gsap.utils.toArray("[data-reveal-img]", root).forEach((frame) => {
          const img = frame.querySelector("img");
          const tl = gsap.timeline({ scrollTrigger: { trigger: frame, start: "top 88%", once: true } });
          tl.fromTo(frame, { clipPath: "inset(7% 7% 7% 7% round 18px)" },
            { clipPath: "inset(0% 0% 0% 0% round 0px)", duration: 1.15, ease: "expo.out", clearProps: "clipPath" });
          if (img) tl.fromTo(img, { scale: 1.06 }, { scale: 1, duration: 1.4, ease: "expo.out", clearProps: "transform" }, 0);
        });

        gsap.utils.toArray("[data-scrub-line]", root).forEach((line) => {
          const vertical = line.dataset.scrubLine === "y";
          gsap.fromTo(line, vertical ? { scaleY: 0 } : { scaleX: 0 }, {
            ...(vertical ? { scaleY: 1 } : { scaleX: 1 }), ease: "none",
            scrollTrigger: { trigger: line.parentElement, start: "top 70%", end: "bottom 60%", scrub: 0.4 },
          });
        });

        gsap.utils.toArray("[data-tint]", root).forEach((section) => {
          const [from, to] = section.dataset.tint.split("|");
          gsap.fromTo(section, { backgroundColor: from }, {
            backgroundColor: to, ease: "none",
            scrollTrigger: { trigger: section, start: "top 85%", end: "top 25%", scrub: true },
          });
        });
      });
    }, root);
    const refresh = requestAnimationFrame(() => ScrollTrigger.refresh());
    return () => { cancelAnimationFrame(refresh); ctx.revert(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Scroll progress 0→1 of the whole document, written to a CSS variable on <html>. */
export function initScrollProgress() {
  const root = document.documentElement;
  let frame = 0;
  let lastP = -1;
  let lastNav = -1;
  const update = () => {
    frame = 0;
    const max = root.scrollHeight - window.innerHeight;
    const y = window.scrollY;
    const p = max > 0 ? Math.min(1, y / max) : 0;
    const nav = Math.min(1, Math.max(0, y / 180));
    if (Math.abs(p - lastP) > 0.001) { root.style.setProperty("--scroll-p", p.toFixed(4)); lastP = p; }
    if (Math.abs(nav - lastNav) > 0.005) { root.style.setProperty("--nav-p", nav.toFixed(3)); lastNav = nav; }
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
  update();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
  };
}

export { gsap, ScrollTrigger };

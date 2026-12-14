import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cx } from "../lib/format";
import heroVideo from "../videos/zanzibar-beach-hero.mp4";

const prefersDataSaving = () => {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return Boolean(connection?.saveData || /^(slow-2g|2g)$/.test(connection?.effectiveType || ""));
};

/**
 * Full-screen cinematic hero.
 *
 * The video starts by itself — muted, inline and looping — as soon as the
 * browser allows. There are deliberately no playback controls. The poster (the
 * clip's own first frame, so the hand-off is seamless) stays in place while the
 * video loads or if the browser blocks autoplay. When the visitor's device asks
 * for reduced motion or data saving, the still image from Site Settings is
 * shown instead (falling back to the poster).
 *
 * The page is prerendered at build time, when the visitor's preferences are
 * unknown: that HTML shows the poster with autoplay off, and the decision is
 * made as soon as the page is interactive. A reduced-motion visitor therefore
 * never sees the clip start, not even before JavaScript runs.
 */
export default function CinematicHero({ poster, still, heading, title, accent, description, location }) {
  const { t } = useTranslation();
  const videoRef = useRef(null);
  // null = not yet known (prerendered HTML and the first render that adopts it).
  const [allowed, setAllowed] = useState(null);
  const [playing, setPlaying] = useState(false);

  // Follow live changes to the visitor's motion and data preferences.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const update = () => setAllowed(!media.matches && !prefersDataSaving());
    update();
    media.addEventListener("change", update);
    connection?.addEventListener?.("change", update);
    return () => {
      media.removeEventListener("change", update);
      connection?.removeEventListener?.("change", update);
    };
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    // React sets `muted` only as a property; some browsers read the attribute
    // when deciding whether autoplay is allowed.
    video.muted = true;
    video.defaultMuted = true;
    video.setAttribute("muted", "");
    video.disablePictureInPicture = true;
    if (!allowed) {
      video.pause();
      return undefined;
    }
    let active = true;
    const start = () => {
      if (!active || !video.paused) return;
      // A rejected play() (autoplay blocked, or interrupted) simply leaves the poster showing.
      video.play()?.catch(() => {});
    };
    start();
    video.addEventListener("canplay", start);
    return () => {
      active = false;
      video.removeEventListener("canplay", start);
    };
  }, [allowed]);

  return (
    <section className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-navy-950 text-white" aria-labelledby="hero-title">
      {/* Poster layer: hidden behind a full-bleed video; softened into ambient light where the 16:9 frame is letterboxed. */}
      <img src={allowed === false ? still || poster : poster} alt="" fetchPriority="high" decoding="async" className="hero-backdrop absolute inset-0 -z-20 h-full w-full object-cover object-center" />
      <video
        ref={videoRef}
        autoPlay={allowed === true}
        muted
        loop
        playsInline
        preload={allowed ? "auto" : "none"}
        poster={poster}
        aria-hidden="true"
        tabIndex={-1}
        onPlaying={() => setPlaying(true)}
        onError={() => setPlaying(false)}
        className={cx("hero-video-frame absolute inset-0 -z-10 h-full w-full transition-opacity duration-1000 ease-[var(--ease-out-soft)]",
          playing ? "opacity-100" : "opacity-0")}
      >
        <source src={heroVideo} type="video/mp4" />
      </video>
      <div className="pointer-events-none absolute inset-0 -z-0 bg-[rgba(3,6,6,0.22)]" aria-hidden />
      <div className="pointer-events-none absolute inset-0 -z-0 bg-[linear-gradient(90deg,rgba(3,6,6,0.72)_0%,rgba(4,31,112,0.46)_48%,rgba(4,31,112,0.06)_100%)]" aria-hidden />
      <div className="pointer-events-none absolute inset-0 -z-0 bg-[linear-gradient(0deg,rgba(3,6,6,0.62)_0%,transparent_43%,rgba(3,6,6,0.3)_100%)]" aria-hidden />
      <div className="container-x relative z-10 flex w-full flex-1 items-center justify-center pb-8 pt-28 text-center sm:pb-10">
        <div className="max-w-4xl py-6 sm:py-10">
          {/* The page's one H1 names the service; the large tagline below is presentational. */}
          <h1 id="hero-title" className="inline-flex animate-[fade-up_0.9s_var(--ease-out-soft)_0.1s_both] items-center justify-center gap-3 font-sans text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-white/85">
            <span className="hidden h-px w-8 shrink-0 bg-orange-400 sm:block" aria-hidden /> {heading}
          </h1>
          <p className="mx-auto mt-7 max-w-5xl animate-[fade-up_1s_var(--ease-out-soft)_0.2s_both] font-display text-[clamp(3.2rem,8.4vw,7.5rem)] font-semibold leading-[0.89] tracking-[-0.065em] text-white">
            {title}<span className="serif-accent mt-2 block font-normal tracking-[-0.035em] text-gold-300">{accent}</span>
          </p>
          <p className="mx-auto mt-7 max-w-2xl animate-[fade-up_0.9s_var(--ease-out-soft)_0.35s_both] text-base leading-relaxed text-white/85 sm:text-lg lg:text-xl">{description}</p>
          <div className="mt-9 flex animate-[fade-up_0.9s_var(--ease-out-soft)_0.48s_both] flex-col justify-center gap-3 sm:flex-row">
            <Link to="/book" data-magnetic className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-orange-400 px-7 text-sm font-bold text-navy-950 shadow-[0_12px_35px_-14px_rgba(253,102,3,0.8)] transition duration-300 hover:-translate-y-0.5 hover:bg-orange-300 hover:shadow-[0_18px_45px_-14px_rgba(252,203,3,0.5)] focus-visible:outline-white">
              {t("home.book")} <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
            </Link>
            <Link to="/fleet" data-sheen className="glass-rim inline-flex min-h-14 items-center justify-center rounded-full border border-white/45 bg-white/[0.08] px-7 text-sm font-semibold text-white backdrop-blur-md transition duration-300 hover:border-white/80 hover:bg-white/15 focus-visible:outline-white">
              {t("home.explore")}
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[0.68rem] font-medium uppercase tracking-[0.18em] text-white/80">
            <span>{t("home.islandRoads")}</span><span className="hidden h-1 w-1 rounded-full bg-orange-400 sm:block" aria-hidden /><span>{t("home.convenientPickup")}</span>
          </div>
        </div>
      </div>

      {/* Bottom padding clears the floating booking panel that overlaps the hero. */}
      <div className="container-x relative z-10 flex w-full items-center justify-between gap-5 pb-24 sm:pb-28">
        <span className="hidden text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-white/60 sm:inline">{location || "Zanzibar, Tanzania"}</span>
        <a href="#quick-search" className="ml-auto hidden items-center gap-2 text-xs font-medium text-white/70 transition hover:text-white sm:flex">
          {t("home.findCar")} <ArrowDown className="size-4" aria-hidden />
        </a>
      </div>
    </section>
  );
}

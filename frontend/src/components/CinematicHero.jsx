import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cx } from "../lib/format";

// Vite fingerprints the clips at build time. Discovering them from src/videos
// keeps the playlist aligned with the actual assets without fetching every clip.
const CLIPS = Object.entries(import.meta.glob("../videos/*.mp4", {
  eager: true,
  query: "?url",
  import: "default",
}))
  .sort(([left], [right]) => left.localeCompare(right, undefined, { numeric: true }))
  .map(([, url]) => url);

const CROSSFADE_MS = 1400;
const PRELOAD_SECONDS = 6;
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const prefersDataSaving = () => {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return Boolean(connection?.saveData || /^(slow-2g|2g)$/.test(connection?.effectiveType || ""));
};

export default function CinematicHero({ fallback, title, accent, description, location }) {
  const { t } = useTranslation();
  const videoRefs = useRef([null, null]);
  const activeSlotRef = useRef(0);
  const incomingIndexRef = useRef(null);
  const incomingReadyRef = useRef(false);
  const transitionStartedRef = useRef(false);
  const manualTransitionRef = useRef(false);
  const activeFailedRef = useRef(false);
  const failedClipsRef = useRef(new Set());
  const transitionTimerRef = useRef(null);
  const [activeSlot, setActiveSlot] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [incomingIndex, setIncomingIndex] = useState(null);
  const [crossfading, setCrossfading] = useState(false);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion() && !prefersDataSaving());
  const [videoVisible, setVideoVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [dataSaver, setDataSaver] = useState(prefersDataSaving);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!reducedMotion && !dataSaver) setPlaying(true);
    else setPlaying(false);
  }, [dataSaver, reducedMotion]);

  useEffect(() => {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!connection?.addEventListener) return undefined;
    const update = () => setDataSaver(prefersDataSaving());
    connection.addEventListener("change", update);
    return () => connection.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    for (let slot = 0; slot < 2; slot += 1) {
      const video = videoRefs.current[slot];
      if (!video) continue;
      if (playing && !reducedMotion && (slot === activeSlot || slot === 1 - activeSlot && crossfading)) {
        video.play().catch(() => setPlaying(false));
      } else if (!playing || reducedMotion) {
        video.pause();
      }
    }
  }, [activeSlot, crossfading, playing, reducedMotion]);

  // Release the outgoing source once a crossfade is complete. This keeps
  // only the current clip in memory while the following clip is prepared.
  useEffect(() => () => {
    window.clearTimeout(transitionTimerRef.current);
    videoRefs.current.forEach((video) => {
      if (!video) return;
      video.pause();
      video.removeAttribute("src");
      video.load();
    });
  }, []);

  const firstAvailableAfter = useCallback((index) => {
    for (let step = 1; step <= CLIPS.length; step += 1) {
      const candidate = (index + step) % CLIPS.length;
      if (!failedClipsRef.current.has(candidate)) return candidate;
    }
    return null;
  }, []);

  const finishCrossfade = useCallback(() => {
    const nextIndex = incomingIndexRef.current;
    if (nextIndex === null) return;
    const nextSlot = 1 - activeSlotRef.current;
    videoRefs.current[activeSlotRef.current]?.pause();
    activeSlotRef.current = nextSlot;
    incomingIndexRef.current = null;
    incomingReadyRef.current = false;
    transitionStartedRef.current = false;
    manualTransitionRef.current = false;
    activeFailedRef.current = false;
    setActiveSlot(nextSlot);
    setActiveIndex(nextIndex);
    setIncomingIndex(null);
    setCrossfading(false);
    setVideoVisible(true);
  }, []);

  const fadeToReadyClip = useCallback(() => {
    if (!incomingReadyRef.current || transitionStartedRef.current) return;
    transitionStartedRef.current = true;
    if (playing && !reducedMotion) {
      videoRefs.current[1 - activeSlotRef.current]?.play().catch(() => setPlaying(false));
    }
    setCrossfading(true);
    transitionTimerRef.current = window.setTimeout(finishCrossfade, reducedMotion ? 0 : CROSSFADE_MS);
  }, [finishCrossfade, playing, reducedMotion]);

  const stageClip = useCallback((index, manual = false) => {
    if (index === activeIndex || incomingIndexRef.current !== null || failedClipsRef.current.has(index)) return;
    incomingIndexRef.current = index;
    incomingReadyRef.current = false;
    transitionStartedRef.current = false;
    manualTransitionRef.current = manual;
    setIncomingIndex(index);
  }, [activeIndex]);

  const stageNext = useCallback((manual = false) => {
    const next = firstAvailableAfter(activeIndex);
    if (next !== null) stageClip(next, manual);
  }, [activeIndex, firstAvailableAfter, stageClip]);

  const handleTimeUpdate = (event) => {
    if (event.currentTarget !== videoRefs.current[activeSlotRef.current]) return;
    const video = event.currentTarget;
    if (!Number.isFinite(video.duration)) return;
    const remaining = video.duration - video.currentTime;
    if (remaining <= PRELOAD_SECONDS && incomingIndexRef.current === null) stageNext();
    if (remaining <= CROSSFADE_MS / 1000 && incomingReadyRef.current) fadeToReadyClip();
  };

  const handleClipReady = (slot, index) => {
    if (slot === activeSlotRef.current && index === activeIndex) setVideoVisible(true);
    if (index !== incomingIndexRef.current || slot === activeSlotRef.current) return;
    incomingReadyRef.current = true;
    if (reducedMotion || !playing || manualTransitionRef.current || activeFailedRef.current) fadeToReadyClip();
    else {
      const activeVideo = videoRefs.current[activeSlotRef.current];
      if (activeVideo?.ended || Number.isFinite(activeVideo?.duration)
        && activeVideo.duration - activeVideo.currentTime <= CROSSFADE_MS / 1000) fadeToReadyClip();
    }
  };

  const handleClipError = (slot, index) => {
    failedClipsRef.current.add(index);
    if (slot === activeSlotRef.current) {
      activeFailedRef.current = true;
      setVideoVisible(false);
    }
    if (index === incomingIndexRef.current) {
      incomingIndexRef.current = null;
      incomingReadyRef.current = false;
      transitionStartedRef.current = false;
      manualTransitionRef.current = false;
      setIncomingIndex(null);
      setCrossfading(false);
      const next = firstAvailableAfter(index);
      if (next !== null) stageClip(next);
    } else if (slot === activeSlotRef.current) {
      stageNext();
    }
  };

  const selectClip = (index) => {
    if (index === activeIndex || failedClipsRef.current.has(index)) return;
    if (incomingIndexRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      videoRefs.current[1 - activeSlotRef.current]?.pause();
      videoRefs.current[1 - activeSlotRef.current]?.removeAttribute("src");
      videoRefs.current[1 - activeSlotRef.current]?.load();
      incomingIndexRef.current = null;
      incomingReadyRef.current = false;
      transitionStartedRef.current = false;
      setIncomingIndex(null);
      setCrossfading(false);
    }
    stageClip(index, true);
  };

  const togglePlayback = () => {
    setPlaying((wasPlaying) => !wasPlaying);
    if (!playing && (reducedMotion || dataSaver)) {
      setReducedMotion(false);
      setDataSaver(false);
    }
  };

  return (
    <section className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-navy-950 text-white" aria-labelledby="hero-title">
      <img src={fallback} alt="" fetchPriority="high" className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
      {[0, 1].map((slot) => {
        const isActive = slot === activeSlot;
        const index = isActive ? activeIndex : incomingIndex;
        if (index === null) return null;
        const visible = isActive ? videoVisible && !crossfading : crossfading;
        return (
          <video
            key={slot}
            ref={(node) => { videoRefs.current[slot] = node; }}
            src={CLIPS[index]}
            muted
            playsInline
            autoPlay={playing && !reducedMotion && (isActive || crossfading)}
            loop
            preload={reducedMotion || dataSaver ? "none" : "auto"}
            poster={fallback}
            aria-hidden="true"
            tabIndex={-1}
            onLoadedData={() => handleClipReady(slot, index)}
            onCanPlay={() => handleClipReady(slot, index)}
            onTimeUpdate={isActive ? handleTimeUpdate : undefined}
            onError={() => handleClipError(slot, index)}
            className={cx("hero-video-frame absolute inset-0 -z-10 h-full w-full transition-opacity ease-[var(--ease-out-soft)]",
              visible ? "opacity-100" : "opacity-0", crossfading ? "duration-[1400ms]" : "duration-700")}
          />
        );
      })}
      <div className="pointer-events-none absolute inset-0 -z-0 bg-[linear-gradient(90deg,rgba(3,10,19,0.82)_0%,rgba(3,10,19,0.58)_42%,rgba(3,10,19,0.12)_100%)]" aria-hidden />
      <div className="pointer-events-none absolute inset-0 -z-0 bg-[linear-gradient(0deg,rgba(3,10,19,0.62)_0%,transparent_43%,rgba(3,10,19,0.3)_100%)]" aria-hidden />
      <div className="container-x relative z-10 flex w-full flex-1 items-center pb-36 pt-28 sm:pb-40 lg:pb-44">
        <div className="max-w-3xl py-12 sm:py-16">
          <p className="inline-flex animate-[fade-up_0.9s_var(--ease-out-soft)_0.1s_both] items-center gap-3 text-[0.68rem] font-semibold uppercase tracking-[0.28em] text-white/85">
            <span className="h-px w-8 bg-orange-400" aria-hidden /> RAFIKI CAR HIRE <span className="text-white/40">·</span> ZANZIBAR
          </p>
          <h1 id="hero-title" className="mt-7 max-w-4xl animate-[fade-up_1s_var(--ease-out-soft)_0.2s_both] font-display text-[clamp(3.2rem,8.4vw,7.5rem)] font-semibold leading-[0.89] tracking-[-0.065em] text-white">
            {title}<span className="serif-accent mt-2 block font-normal tracking-[-0.035em] text-orange-300">{accent}</span>
          </h1>
          <p className="mt-7 max-w-xl animate-[fade-up_0.9s_var(--ease-out-soft)_0.35s_both] text-base leading-relaxed text-white/78 sm:text-lg lg:text-xl">{description}</p>
          <div className="mt-9 flex animate-[fade-up_0.9s_var(--ease-out-soft)_0.48s_both] flex-col gap-3 sm:flex-row">
            <Link to="/fleet" className="group inline-flex min-h-14 items-center justify-center gap-3 rounded-full bg-orange-400 px-7 text-sm font-bold text-navy-950 shadow-[0_12px_35px_-14px_rgba(246,164,82,0.8)] transition duration-300 hover:-translate-y-0.5 hover:bg-orange-300 hover:shadow-[0_18px_45px_-14px_rgba(246,164,82,0.85)] focus-visible:outline-white">
            {t("home.explore")} <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden />
            </Link>
            <Link to="/book" className="inline-flex min-h-14 items-center justify-center rounded-full border border-white/40 bg-white/[0.08] px-7 text-sm font-semibold text-white backdrop-blur-md transition duration-300 hover:border-white/75 hover:bg-white/15 focus-visible:outline-white">
              {t("home.book")}
            </Link>
          </div>
          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 text-[0.68rem] font-medium uppercase tracking-[0.18em] text-white/65">
            <span>{t("home.islandRoads")}</span><span className="hidden h-1 w-1 rounded-full bg-orange-400 sm:block" aria-hidden /><span>{t("home.convenientPickup")}</span>
          </div>
        </div>
      </div>

      <div className="container-x relative z-10 flex w-full items-center justify-between gap-5 pb-8 sm:pb-10">
        <div className="flex min-w-0 items-center gap-4 sm:gap-6">
          <span className="hidden text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-white/60 sm:inline">{location || "Zanzibar, Tanzania"}</span>
          <span className="hidden h-px w-10 bg-white/25 sm:block" aria-hidden />
          <div className="flex items-center gap-2" role="group" aria-label={t("home.videoControls")}>
            {CLIPS.map((_, index) => (
              <button key={index} type="button" aria-label={t("home.showVideo", { number: index + 1 })} aria-pressed={activeIndex === index}
                disabled={failedClipsRef.current.has(index)} onClick={() => selectClip(index)}
                className="group grid h-8 min-w-6 place-items-center disabled:opacity-30">
                <span className={cx("h-[2px] rounded-full transition-all duration-500 group-hover:bg-orange-200",
                  activeIndex === index ? "w-8 bg-orange-400 sm:w-10" : "w-5 bg-white/45")} />
              </button>
            ))}
          </div>
          <span className="hidden font-display text-sm tabular-nums text-white/75 sm:inline">0{activeIndex + 1}<span className="mx-1 text-white/35">/</span>0{CLIPS.length}</span>
        </div>
        <div className="flex shrink-0 items-center gap-4">
          <button type="button" onClick={togglePlayback} aria-label={playing ? t("home.pauseVideo") : t("home.playVideo")}
            className="grid size-11 place-items-center rounded-full border border-white/30 bg-black/10 text-white backdrop-blur transition hover:border-white/70 hover:bg-white/15 focus-visible:outline-white">
            {playing ? <Pause className="size-4" fill="currentColor" aria-hidden /> : <Play className="size-4 translate-x-0.5" fill="currentColor" aria-hidden />}
          </button>
          <a href="#quick-search" aria-label={t("home.findCar")} className="hidden items-center gap-2 text-xs font-medium text-white/65 transition hover:text-white sm:flex">
            {t("home.findCar")} <ArrowDown className="size-3.5" aria-hidden />
          </a>
        </div>
      </div>
    </section>
  );
}

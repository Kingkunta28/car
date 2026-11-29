import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Pause, Play } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cx } from "../lib/format";

const CLIPS = Object.entries(import.meta.glob("../videos/*.mp4", { eager: true, query: "?url", import: "default" }))
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([, url]) => url);
const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const prefersDataSaving = () => {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  return Boolean(connection?.saveData || /^(slow-2g|2g)$/.test(connection?.effectiveType || ""));
};

export default function CinematicHero({ fallback, title, accent, description, location }) {
  const { t } = useTranslation();
  const videoRefs = useRef([null, null]);
  const transitionTimer = useRef(null);
  const activeSlotRef = useRef(0);
  const incomingRef = useRef(null);
  const readyRef = useRef(false);
  const [activeSlot, setActiveSlot] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [incomingIndex, setIncomingIndex] = useState(null);
  const [crossfade, setCrossfade] = useState(false);
  const [playing, setPlaying] = useState(() => !prefersReducedMotion() && !prefersDataSaving());
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const [dataSaver, setDataSaver] = useState(prefersDataSaving);
  const [videoVisible, setVideoVisible] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotion = () => setReducedMotion(media.matches);
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const updateData = () => setDataSaver(prefersDataSaving());
    media.addEventListener("change", updateMotion);
    connection?.addEventListener?.("change", updateData);
    return () => {
      media.removeEventListener("change", updateMotion);
      connection?.removeEventListener?.("change", updateData);
    };
  }, []);

  useEffect(() => {
    setPlaying(!reducedMotion && !dataSaver);
  }, [reducedMotion, dataSaver]);

  useEffect(() => {
    videoRefs.current.forEach((video, slot) => {
      if (!video) return;
      if (playing && !reducedMotion && (slot === activeSlot || crossfade && slot === 1 - activeSlot)) {
        video.play().catch(() => setPlaying(false));
      } else video.pause();
    });
  }, [activeSlot, crossfade, playing, reducedMotion]);

  useEffect(() => () => {
    window.clearTimeout(transitionTimer.current);
    videoRefs.current.forEach((video) => {
      video?.pause();
      video?.removeAttribute("src");
      video?.load();
    });
  }, []);

  const finishTransition = useCallback(() => {
    if (incomingRef.current === null) return;
    const nextSlot = 1 - activeSlotRef.current;
    videoRefs.current[activeSlotRef.current]?.pause();
    activeSlotRef.current = nextSlot;
    setActiveSlot(nextSlot);
    setActiveIndex(incomingRef.current);
    incomingRef.current = null;
    readyRef.current = false;
    setIncomingIndex(null);
    setCrossfade(false);
  }, []);

  const beginTransition = useCallback(() => {
    if (!readyRef.current || incomingRef.current === null) return;
    setCrossfade(true);
    transitionTimer.current = window.setTimeout(finishTransition, reducedMotion ? 0 : 1250);
  }, [finishTransition, reducedMotion]);

  const stage = useCallback((index) => {
    if (index === activeIndex || incomingRef.current !== null || !CLIPS.length) return;
    window.clearTimeout(transitionTimer.current);
    incomingRef.current = (index + CLIPS.length) % CLIPS.length;
    readyRef.current = false;
    setIncomingIndex(incomingRef.current);
  }, [activeIndex]);

  const prepareNext = useCallback(() => stage((activeIndex + 1) % CLIPS.length), [activeIndex, stage]);
  const onTimeUpdate = (event) => {
    const video = event.currentTarget;
    if (!Number.isFinite(video.duration)) return;
    const remaining = video.duration - video.currentTime;
    if (remaining <= 6 && incomingRef.current === null) prepareNext();
    if (remaining <= 1.25 && readyRef.current) beginTransition();
  };
  const onReady = (slot, index) => {
    if (slot === activeSlotRef.current && index === activeIndex) setVideoVisible(true);
    if (index !== incomingRef.current || slot === activeSlotRef.current) return;
    readyRef.current = true;
    const current = videoRefs.current[activeSlotRef.current];
    if (reducedMotion || !playing || !current || current.ended || current.duration - current.currentTime <= 1.25) beginTransition();
  };
  const onError = (index) => {
    if (index === activeIndex) setVideoVisible(false);
    if (index !== incomingRef.current) return;
    incomingRef.current = null;
    readyRef.current = false;
    setIncomingIndex(null);
    setCrossfade(false);
  };
  const selectClip = (index) => {
    if (index === activeIndex) return;
    if (incomingRef.current !== null) {
      window.clearTimeout(transitionTimer.current);
      videoRefs.current[1 - activeSlotRef.current]?.pause();
      videoRefs.current[1 - activeSlotRef.current]?.removeAttribute("src");
      videoRefs.current[1 - activeSlotRef.current]?.load();
      incomingRef.current = null;
      readyRef.current = false;
      setIncomingIndex(null);
      setCrossfade(false);
    }
    stage(index);
  };

  return (
    <section className="atelier-hero" aria-labelledby="hero-title">
      <div className="atelier-hero-copy">
        <p className="eyebrow animate-[fade-up_0.7s_var(--ease-out-soft)_both]">RAFIKI CAR HIRE <span aria-hidden>·</span> ZANZIBAR</p>
        <h1 id="hero-title" className="animate-[fade-up_0.8s_var(--ease-out-soft)_0.08s_both]">{title}<span className="serif-accent">{accent}</span></h1>
        <p className="animate-[fade-up_0.8s_var(--ease-out-soft)_0.16s_both]">{description}</p>
        <div className="mt-8 flex flex-wrap gap-3 animate-[fade-up_0.8s_var(--ease-out-soft)_0.24s_both]">
          <Link to="/fleet" className="group inline-flex min-h-12 items-center gap-4 bg-navy-950 px-6 text-[0.67rem] font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-orange-600 focus-visible:outline-offset-4">
            {t("home.explore")} <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
          <Link to="/book" className="inline-flex min-h-12 items-center border border-navy-900/30 px-6 text-[0.67rem] font-semibold uppercase tracking-[0.14em] text-navy-950 transition-colors hover:border-orange-600 hover:text-orange-700">
            {t("home.book")}
          </Link>
        </div>
        <div className="mt-10 flex flex-wrap gap-x-7 gap-y-2 border-t border-line pt-5 text-[0.6rem] font-semibold uppercase tracking-[0.15em] text-muted">
          <span>{t("home.islandRoads")}</span><span>{t("home.convenientPickup")}</span>
        </div>
      </div>
      <div className="atelier-hero-media" aria-label={`${location || "Zanzibar"} driving scenes`}>
        <img src={fallback} alt="" fetchPriority="high" />
        {[0, 1].map((slot) => {
          const current = slot === activeSlot;
          const index = current ? activeIndex : incomingIndex;
          if (index === null || !CLIPS[index]) return null;
          const visible = current ? videoVisible && !crossfade : crossfade;
          return <video key={slot} ref={(node) => { videoRefs.current[slot] = node; }} src={CLIPS[index]} muted playsInline autoPlay={playing && !reducedMotion && (current || crossfade)} loop={false} preload={reducedMotion || dataSaver ? "none" : current ? "metadata" : "auto"} poster={fallback} aria-hidden="true" tabIndex={-1} onLoadedData={() => onReady(slot, index)} onCanPlay={() => onReady(slot, index)} onTimeUpdate={current ? onTimeUpdate : undefined} onEnded={() => { if (readyRef.current) beginTransition(); else if (incomingRef.current === null) { prepareNext(); } }} onError={() => onError(index)} className={cx("hero-video-frame transition-opacity ease-[var(--ease-out-soft)]", visible ? "opacity-100" : "opacity-0", "duration-[1250ms]")} />;
        })}
        <div className="atelier-media-shade" aria-hidden="true" />
        <div className="atelier-hero-bottom">
          <div>
            <p className="atelier-kicker text-white/75">{location || "Zanzibar, Tanzania"}</p>
            <div className="mt-4 flex items-center gap-2" role="group" aria-label={t("home.videoControls")}>
              {CLIPS.map((_, index) => <button key={index} type="button" aria-label={t("home.showVideo", { number: index + 1 })} aria-pressed={activeIndex === index} onClick={() => selectClip(index)} className="flex min-h-8 min-w-8 items-center justify-center" aria-hidden={false}><span className={cx("h-px transition-all duration-300", index === activeIndex ? "w-8 bg-white" : "w-4 bg-white/55")} /></button>)}
              <span className="ml-2 text-[0.62rem] tracking-[0.14em]">{String(activeIndex + 1).padStart(2, "0")} / {String(CLIPS.length).padStart(2, "0")}</span>
            </div>
          </div>
          <button type="button" onClick={() => setPlaying((value) => !value)} aria-label={playing ? t("home.pauseVideo") : t("home.playVideo")} className="grid size-11 shrink-0 place-items-center border border-white/70 text-white transition-colors hover:bg-white hover:text-navy-950">
            {playing ? <Pause className="size-4" fill="currentColor" aria-hidden /> : <Play className="size-4" fill="currentColor" aria-hidden />}
          </button>
        </div>
      </div>
      <a href="#quick-search" aria-label={t("home.findCar")} className="absolute bottom-5 left-[3vw] hidden items-center gap-3 text-[0.58rem] font-semibold uppercase tracking-[0.2em] text-muted xl:inline-flex">
        <ArrowDown className="size-3" aria-hidden /> Scroll to plan your trip
      </a>
    </section>
  );
}

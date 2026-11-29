import { useRef } from "react";
import { cx } from "../lib/format";
import { useScrollFx } from "../lib/motion";

/**
 * Inner-page header. Each page picks a tone so pages feel related but distinct:
 *  - "sand": light editorial (Fleet, Before You Rent)
 *  - "navy": dark statement (About)
 *  - "plain": minimal (forms, legal)
 */
export default function PageHero({ eyebrow, title, accent, lead, tone = "sand", aside, children }) {
  const dark = tone === "navy";
  const ref = useRef(null);
  useScrollFx(ref, [tone]);
  return (
    <section ref={ref} data-parallax-root className={cx("relative isolate overflow-hidden",
      tone === "sand" && "border-b border-navy-900 bg-sand-50", dark && "grain bg-navy-950 text-white", tone === "plain" && "bg-white")}>
      {dark && <div className="hairline-grid pointer-events-none absolute inset-0" aria-hidden />}
      {dark && <div data-parallax="0.4" className="pointer-events-none absolute -right-24 -top-32 -z-10 size-[30rem] rounded-full bg-orange-500/20 blur-3xl" aria-hidden />}
      {dark && <div data-parallax="0.25" className="pointer-events-none absolute -bottom-40 left-[10%] -z-10 size-[26rem] rounded-full bg-navy-600/30 blur-3xl" aria-hidden />}
      {tone === "sand" && <div data-parallax="0.35" className="pointer-events-none absolute -right-16 top-1/2 -z-10 size-72 -translate-y-1/2 rounded-full bg-orange-400/15 blur-3xl" aria-hidden />}
      {tone === "sand" && <><div className="absolute right-0 top-0 h-full w-[18%] border-l border-navy-900/10 bg-navy-900/5" aria-hidden /><div className="absolute right-[18%] top-0 h-full w-px -rotate-12 bg-navy-900/10" aria-hidden /></>}
      <div className={cx("container-x relative grid gap-10 lg:items-end", aside ? "lg:grid-cols-[1.4fr_1fr]" : "", dark ? "py-16 sm:py-24" : "py-12 sm:py-16")}>
        <div className="stagger max-w-3xl">
          {eyebrow && <p className={cx("mb-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.32em]", dark ? "text-orange-400" : "text-navy-700")}>
            <span className="h-0.5 w-10 rounded-full bg-orange-400" />{eyebrow}
          </p>}
          <h1 className={cx("max-w-[14ch] font-display text-5xl leading-[0.92] tracking-[-0.04em] sm:text-7xl", dark && "text-white")}>
            {title}{accent && <> <span className={cx("serif-accent", dark ? "text-orange-400" : "text-orange-600")}>{accent}</span></>}
          </h1>
          {lead && <p className={cx("mt-5 max-w-2xl text-lg leading-relaxed sm:text-xl", dark ? "text-white/70" : "text-muted")}>{lead}</p>}
          {children}
        </div>
        {aside && <div className={cx("animate-fade-up rounded-[var(--radius-panel)] [animation-delay:0.2s]", dark && "glass-navy glass-rim p-1")} data-sheen>{aside}</div>}
      </div>
    </section>
  );
}

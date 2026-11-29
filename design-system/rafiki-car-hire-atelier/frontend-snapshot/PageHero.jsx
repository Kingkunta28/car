import { cx } from "../lib/format";

/** A print-inspired chapter opener shared by the public editorial pages. */
export default function PageHero({ eyebrow, title, accent, lead, tone = "sand", aside, children }) {
  const dark = tone === "navy";
  return (
    <section className={cx("border-b", dark ? "border-white/20 bg-navy-950 text-white" : "border-line bg-sand-100 text-ink")}>
      <div className="container-x grid gap-8 py-12 sm:py-16 lg:grid-cols-[1.2fr_.8fr] lg:items-end lg:gap-16 lg:py-20">
        <div className="max-w-4xl">
          {eyebrow && <p className={cx("eyebrow", dark && "eyebrow-light")}>{eyebrow}</p>}
          <h1 className={cx("mt-5 font-display text-[clamp(3.7rem,8vw,8rem)] font-normal leading-[.82] tracking-[-.055em]", dark && "text-white")}>
            {title}{accent && <span className={cx("serif-accent mt-2 block", dark ? "text-orange-300" : "text-orange-700")}>{accent}</span>}
          </h1>
          {lead && <p className={cx("mt-7 max-w-xl text-base leading-[1.9] sm:text-lg", dark ? "text-white/75" : "text-muted")}>{lead}</p>}
        </div>
        {(aside || children) && <div className={cx("border-t pt-6 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0", dark ? "border-white/20" : "border-line")}>{aside || children}</div>}
      </div>
    </section>
  );
}

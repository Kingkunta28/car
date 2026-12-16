import { useMemo, useState, useSyncExternalStore } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight, BadgeCheck, Baby, CalendarDays, CarFront, Check, ChevronDown, FileText, Lock, MapPin, MessageCircle,
  Plane, Quote, ShieldCheck, Star, Wallet,
} from "lucide-react";
import { api } from "../../lib/api";
import { useResolvedBookingOptions, useReveal, useSite, useVehicles } from "../../lib/hooks";
import { DESTINATIONS, HOW_IT_WORKS, babySeatText, faqCategories, faqs, priceOf, zoneFee } from "../../lib/content";
import { cx, todayISO, usd, whatsappLink } from "../../lib/format";
import { inSessionOrder } from "../../lib/shuffle";
import { getBusinessInfo } from "../../data/businessInfo";
import { Seo } from "../../lib/seo";
import { faqNode, fleetFacts } from "../../data/seoContent";
import { Button, Skeleton } from "../../components/ui";
import VehicleCard from "../../components/VehicleCard";
import ZanzibarMap from "../../components/ZanzibarMap";
import { Counter } from "../../components/Motion";
import CinematicHero from "../../components/CinematicHero";
import heroBeach from "../../assets/hero-beach.webp";
import heroPoster from "../../assets/hero-poster.webp";
import zanzibarCruiser from "../../images/toyota-land-cruiser-hero-zanzibar.webp";
import { useScrollFx } from "../../lib/motion";

/* ---------------------------------- Hero */

function QuickSearch() {
  const { t } = useTranslation();
  const nav = useNavigate();
  const [f, setF] = useState({ pickup_type: "AIRPORT", pickup_date: todayISO(3), return_date: todayISO(7) });
  const days = Math.max(0, Math.round((new Date(f.return_date) - new Date(f.pickup_date)) / 86_400_000));
  const submit = (e) => { e.preventDefault(); nav(`/book?${new URLSearchParams(f)}`); };
  return (
    <form onSubmit={submit} aria-label={t("home.quickSearch")} data-sheen
      className="glass-frost glass-rim grid gap-3 rounded-[1.5rem] p-4 text-ink sm:p-5 md:grid-cols-[1.3fr_1fr_1fr_auto] md:items-end md:gap-4">
      <label className="block">
        <span className="label flex items-center gap-1.5"><MapPin className="size-4 text-orange-600" aria-hidden /> {t("home.pickup")}</span>
        <select className="input-glass" value={f.pickup_type} onChange={(e) => setF({ ...f, pickup_type: e.target.value })}>
          <option value="AIRPORT">{t("home.airportFree")}</option>
          <option value="TOWN">{t("home.townFree")}</option>
          <option value="OUTSIDE_ZONE">{t("home.outsideZone")}</option>
        </select>
      </label>
      <label className="block">
        <span className="label flex items-center gap-1.5"><CalendarDays className="size-4 text-orange-600" aria-hidden /> {t("home.pickupDate")}</span>
        <input type="date" className="input-glass" min={todayISO()} value={f.pickup_date} required
          onChange={(e) => setF({ ...f, pickup_date: e.target.value, return_date: e.target.value >= f.return_date ? e.target.value : f.return_date })} />
      </label>
      <label className="block">
        <span className="label flex items-center justify-between gap-2"><span className="flex items-center gap-1.5"><CalendarDays className="size-4 text-orange-600" aria-hidden /> {t("home.returnDate")}</span>
          {days > 0 && <span key={days} className="animate-fade-up rounded-full bg-navy-900 px-2 py-0.5 text-[11px] font-semibold text-white" aria-live="polite">{t("booking.durationDays", { count: days })}</span>}</span>
        <input type="date" className="input-glass" min={f.pickup_date} value={f.return_date} required onChange={(e) => setF({ ...f, return_date: e.target.value })} />
      </label>
      <Button type="submit" size="lg" magnetic className="h-12 w-full md:w-auto" arrow>{t("home.findCar")}</Button>
    </form>
  );
}

/* --------------------- Sections */
function Stats({ vehicles, fromPrice }) {
  const { t } = useTranslation();
  const stats = [
    vehicles?.length ? { v: vehicles.length, label: t("home.stats.fleet"), sub: t("home.stats.fleetNote") } : null,
    { v: 0, prefix: "$", label: t("home.stats.handover"), sub: t("home.stats.handoverNote") },
    fromPrice != null ? { v: Number(fromPrice), prefix: "$", label: t("home.stats.price"), sub: t("home.stats.priceNote") } : null,
  ].filter(Boolean);
  return (
    <section className="pt-20 sm:pt-24" aria-label={t("home.statsLabel")}>
      <div className="container-x">
        <dl className={cx("grid gap-px overflow-hidden rounded-[var(--radius-card)] border border-line bg-line", stats.length === 4 ? "sm:grid-cols-2 lg:grid-cols-4" : "sm:grid-cols-3")}>
          {stats.map((s, i) => (
            <div key={s.label} className="bg-white p-6 sm:p-7" data-reveal={i * 70}>
              <dt className="sr-only">{s.label}</dt>
              <dd className="font-display text-4xl font-bold tracking-tight text-navy-900 sm:text-5xl"><Counter value={s.v} prefix={s.prefix} suffix={s.suffix} /></dd>
              <dd className="mt-2 font-medium text-navy-900">{s.label}</dd>
              <dd className="text-sm text-muted">{s.sub}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** What we offer, in words: services, booking and links to the search landing pages. */
const INTRO_CARDS = [
  { key: "cheap", to: "/cheap-car-rental-zanzibar", icon: Wallet },
  { key: "selfDrive", to: "/self-drive-car-rental-zanzibar", icon: CarFront },
  { key: "airport", to: "/airport-car-rental-zanzibar", icon: Plane },
];

function RentalIntro() {
  const { t } = useTranslation();
  const price = usd(fleetFacts.minPrice);
  return (
    <section className="pt-20 sm:pt-24" aria-labelledby="rental-intro">
      <div className="container-x grid gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div data-reveal>
          <p className="eyebrow">{t("home.intro.eyebrow")}</p>
          <h2 id="rental-intro" className="display-lg mt-4">{t("home.intro.title")}</h2>
          <p className="lead mt-5">{t("home.intro.p1", { price })}</p>
          <p className="mt-4 leading-relaxed text-muted">{t("home.intro.p2")}</p>
          <p className="mt-4 leading-relaxed text-muted">{t("home.intro.p3")}</p>
          <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-[15px] font-semibold">
            {[["/fleet", "fleetLink"], ["/book", "bookLink"], ["/transfer", "transferLink"], ["/contact", "contactLink"]].map(([to, key]) => (
              <li key={to}><Link to={to} className="link-u text-navy-700">{t(`home.intro.${key}`)}</Link></li>
            ))}
          </ul>
        </div>
        <ul className="grid gap-4 self-center">
          {INTRO_CARDS.map((card, i) => (
            <li key={card.key} data-reveal={i * 80}>
              <article data-sheen className="card card-hover relative flex items-start gap-4 p-5 sm:p-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-orange-400"><card.icon className="size-5" aria-hidden /></span>
                <div className="min-w-0">
                  <h3 className="font-semibold">{t(`home.intro.${card.key}.title`)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{t(`home.intro.${card.key}.text`, { price })}</p>
                  <Link to={card.to} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 after:absolute after:inset-0">
                    {t(`home.intro.${card.key}.link`)} <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const TABS = [["", "All"], ["SUV", "SUV"], ["4X4", "4x4"], ["COMPACT_SUV", "Compact SUV"], ["ECONOMY", "Economy"], ["MINIVAN", "Minivan"]];

const noSubscribe = () => () => {};

// The homepage shows a taste of the fleet, not all of it: two rows on desktop.
const SHOWCASE_COUNT = 6;

function FleetShowcase({ vehicles, loading }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState("");
  // The prerendered HTML and the hydration pass keep the data's own order (so
  // the markup matches); straight after, the browser switches to this page
  // load's random arrangement, giving every car an equal chance to lead.
  const isBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const ordered = useMemo(() => (isBrowser && vehicles ? inSessionOrder(vehicles) : vehicles || []), [isBrowser, vehicles]);
  const available = useMemo(() => TABS.filter(([k]) => !k || vehicles?.some((v) => v.category === k)), [vehicles]);
  const matching = ordered.filter((v) => !tab || v.category === tab);
  const list = matching.slice(0, SHOWCASE_COUNT);
  return (
    <section className="border-t border-navy-900/10 py-20 sm:py-24">
      <div className="container-x">
        <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end" data-reveal>
          <div>
            <p className="eyebrow">{t("home.fleetEyebrow")}</p>
            <h2 className="display-lg mt-4 max-w-2xl">{t("home.fleetTitle")}</h2>
            <p className="lead mt-4 max-w-xl">{t("home.fleetLead")}</p>
          </div>
          <Button to="/fleet" variant="outline" arrow>{t("home.viewFleet")}</Button>
        </div>
        <div className="relative mt-10 h-px bg-navy-900/10" aria-hidden><span data-scrub-line className="absolute inset-0 origin-left bg-gradient-to-r from-orange-500 via-orange-400 to-transparent" /></div>
        {available.length > 2 && (
          <div className="mt-8 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label={t("fleet.vehicleType")}>
            {available.map(([k, l]) => (
              <button key={l} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={cx("shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition",
                  tab === k ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white text-navy-900 hover:border-navy-600")}>{k ? t(`vehicle.categories.${k}`) : t("home.all")}</button>
            ))}
          </div>
        )}
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {loading ? [0, 1, 2].map((i) => <Skeleton key={i} className="h-[440px]" />)
            : list.map((v, i) => <div key={v.id} data-reveal={(i % 3) * 90}><VehicleCard vehicle={v} /></div>)}
        </div>
        {!loading && matching.length > list.length && (
          <div className="mt-10 flex justify-center">
            <Button to="/fleet" variant="navy" arrow>{t("home.viewFleet")}</Button>
          </div>
        )}
        {!loading && !list.length && (
          <div className="mt-8 grid items-center gap-6 rounded-[var(--radius-panel)] border border-dashed border-sand-200 bg-sand-50 p-8 sm:grid-cols-[auto_1fr_auto] sm:p-10">
            <span className="grid size-14 place-items-center rounded-2xl bg-white text-navy-700 shadow-sm"><CarFront className="size-7" /></span>
            <div>
              <h3 className="text-xl font-semibold">{t("home.fleetUpdating")}</h3>
              <p className="mt-1 text-muted">{t("home.fleetUpdatingText")}</p>
            </div>
            <Button to="/contact" variant="navy" arrow>{t("home.askDirect")}</Button>
          </div>
        )}
      </div>
    </section>
  );
}

function Zones({ options }) {
  const { t } = useTranslation();
  const fee = zoneFee(options);
  const tiers = [
    { icon: Plane, title: t("booking.airport"), price: t("booking.free"), free: true, text: t("home.airportText") },
    { icon: MapPin, title: t("booking.town"), price: t("booking.free"), free: true, text: t("home.townText") },
    { icon: CarFront, title: t("booking.locations.OUTSIDE_ZONE"), price: fee ? usd(fee) : t("home.flatFee"), text: t("home.outsideText") },
  ];
  return (
    <section id="zones" data-tint="#ffffff|#F5F8FD" className="scroll-mt-24 bg-sand-50 py-20 sm:py-24">
      <div className="container-x grid gap-14 lg:grid-cols-[1fr_1fr] lg:items-center">
        <div data-reveal>
          <p className="eyebrow">{t("home.deliveryEyebrow")}</p>
          <h2 className="display-lg mt-4">{t("home.deliveryTitle")}</h2>
          <p className="lead mt-4 max-w-lg">{t("home.deliveryLead")}</p>
          <ul className="mt-10 space-y-3">
            {tiers.map((t) => (
              <li key={t.title} data-sheen className="card card-hover flex items-start gap-4 p-5">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-orange-400"><t.icon className="size-5" /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-semibold">{t.title}</h3>
                    <span className={cx("font-display text-lg font-bold", t.free ? "text-navy-600" : "text-navy-900")}>{t.price}</span>
                  </div>
                  <p className="mt-0.5 text-sm text-muted">{t.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-4 sm:p-6" data-reveal="100">
          <ZanzibarMap fee={fee} />
        </div>
      </div>
    </section>
  );
}

function Bento({ options }) {
  const { t } = useTranslation();
  return (
    <section className="ambient py-20 sm:py-28">
      <div className="container-x">
        <div className="max-w-2xl" data-reveal>
          <p className="eyebrow">{t("home.why")}</p>
          <h2 className="display-lg mt-4">{t("home.whyTitle")}</h2>
        </div>
        <div className="mt-12 grid auto-rows-[minmax(200px,auto)] gap-4 md:grid-cols-6">
          <div data-sheen data-parallax-root className="relative overflow-hidden rounded-[var(--radius-panel)] bg-navy-950 p-7 text-white md:col-span-4 md:row-span-2 sm:p-9" data-reveal>
            <div data-parallax="0.3" className="pointer-events-none absolute -right-20 -top-24 size-80 rounded-full bg-orange-500/20 blur-3xl" aria-hidden />
            <div className="hairline-grid absolute inset-0 opacity-70" aria-hidden />
            <div className="relative grid h-full gap-8 sm:grid-cols-[1fr_auto] sm:items-end">
              <div>
                <FileText className="size-8 text-orange-400" />
              <h3 className="mt-6 text-3xl font-bold text-white">{t("home.paperwork")}</h3>
                <p className="mt-3 max-w-md leading-relaxed text-white/70">{t("home.paperworkText")}</p>
              </div>
              {/* Invoice motif */}
              <div className="animate-float w-full max-w-[230px] rotate-2 rounded-2xl bg-white p-4 text-ink shadow-2xl sm:w-[230px]" aria-hidden>
                <div className="flex items-center justify-between"><span className="font-display text-sm font-extrabold tracking-wider text-navy-900">MAMBO<span className="text-orange-400">.</span></span><span className="text-[10px] font-semibold text-muted">{t("home.sampleInvoiceLabel")}</span></div>
                <div className="mt-3 h-px bg-orange-500" />
                {[[t("home.sampleRental"), "220"], [t("home.samplePickup"), "20"], [t("home.sampleBabySeats"), "40"]].map(([a, b]) => (
                  <div key={a} className="mt-2 flex justify-between text-[11px]"><span className="text-muted">{a}</span><span className="tabular-nums">${b}</span></div>
                ))}
                <div className="mt-3 flex justify-between border-t border-line pt-2 text-xs font-bold"><span>{t("home.totalUSD")}</span><span className="tabular-nums">$280</span></div>
                <p className="mt-1 text-[9px] text-muted">{t("home.exampleOnly")}</p>
              </div>
            </div>
          </div>
          <div data-sheen className="glass-frost glass-rim card-hover rounded-[var(--radius-panel)] p-7 md:col-span-2" data-reveal="80">
            <Lock className="size-7 text-orange-600" />
            <h3 className="mt-5 text-xl font-semibold">{t("home.privateDocs")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("home.privateDocsText")}</p>
          </div>
          <div data-sheen className="glass-frost glass-rim card-hover rounded-[var(--radius-panel)] p-7 md:col-span-2" data-reveal="160">
            <MessageCircle className="size-7 text-orange-600" />
            <h3 className="mt-5 text-xl font-semibold">{t("home.realPeople")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("home.realPeopleText")}</p>
          </div>
          <div data-sheen className="glass-frost glass-rim card-hover rounded-[var(--radius-panel)] p-7 md:col-span-3" data-reveal>
            <ShieldCheck className="size-7 text-orange-600" />
            <h3 className="mt-5 text-xl font-semibold">{t("home.permit")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("home.permitText", { price: priceOf(options, "driving_permit") ? usd(priceOf(options, "driving_permit")) : "" })}</p>
          </div>
          <div data-sheen className="glass-frost glass-rim card-hover rounded-[var(--radius-panel)] p-7 md:col-span-3" data-reveal="80">
            <Baby className="size-7 text-orange-600" />
            <h3 className="mt-5 text-xl font-semibold">{t("home.children")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{t("home.childrenText", { price: babySeatText(options, t) })}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function HowItWorks() {
  const { t } = useTranslation();
  return (
    <section id="how-it-works" data-parallax-root className="relative scroll-mt-20 overflow-hidden bg-navy-950 py-20 text-white sm:py-28">
      <div data-parallax="0.35" className="pointer-events-none absolute -right-40 top-0 size-[36rem] rounded-full bg-orange-500/15 blur-3xl" aria-hidden />
      <div data-parallax="0.18" className="pointer-events-none absolute -left-52 bottom-0 size-[30rem] rounded-full bg-navy-600/25 blur-3xl" aria-hidden />
      <div className="hairline-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div className="container-x relative grid gap-12 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
        <div className="lg:sticky lg:top-32 lg:self-start" data-reveal>
          <p className="eyebrow eyebrow-light">{t("home.how")}</p>
          <h2 className="display-lg mt-4 text-white">{t("home.howTitle")}</h2>
          <Button to="/book" arrow magnetic className="mt-8">{t("home.start")}</Button>
        </div>
        <ol className="relative grid gap-5 pl-10 sm:pl-14">
          <span className="absolute bottom-6 left-[19px] top-6 w-px bg-white/10 sm:left-[23px]" aria-hidden>
            <span data-scrub-line="y" className="absolute inset-0 origin-top bg-gradient-to-b from-gold-300 via-orange-400 to-orange-500" />
          </span>
          {HOW_IT_WORKS.map((s, i) => (
            <li key={s.title} className="glass-navy glass-rim relative rounded-[var(--radius-panel)] p-6 sm:p-7" data-sheen data-reveal={i * 60}>
              <span className="absolute -left-10 top-6 grid size-10 place-items-center rounded-full border border-orange-400/50 bg-navy-900 font-display text-lg font-bold text-orange-400 shadow-[0_0_0_6px_var(--color-navy-950)] sm:-left-14 sm:size-12" aria-hidden>{i + 1}</span>
              <h3 className="text-xl font-semibold text-white sm:text-2xl">{t(`home.steps.${i}.title`)}</h3>
              <p className="mt-2 leading-relaxed text-white/75">{t(`home.steps.${i}.text`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Destinations() {
  const { t } = useTranslation();
  return (
    <section data-parallax-root className="relative isolate overflow-hidden bg-navy-950 py-24 text-white sm:py-32" aria-labelledby="destinations-title">
      {/* Image layer is taller than the section so its drift never exposes an edge. */}
      <div data-parallax="0.14" className="absolute inset-x-0 -inset-y-[10%] -z-20" aria-hidden>
        <img src={zanzibarCruiser} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
      </div>
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(3_6_6/0.82)_0%,rgb(4_31_112/0.55)_45%,rgb(3_6_6/0.88)_100%)]" aria-hidden />
      <div className="container-x">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end" data-reveal>
          <div>
            <p className="eyebrow eyebrow-light">{t("home.driving")}</p>
            <h2 id="destinations-title" className="display-lg mt-4 text-white">{t("home.drivingTitle")}</h2>
          </div>
          <p className="text-lg leading-relaxed text-white/80 sm:text-xl">{t("home.drivingLead")}</p>
        </div>
        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:mt-20 lg:grid-cols-4">
          {DESTINATIONS.map((d, i) => (
            <div key={d.name} className={cx(i % 2 === 1 && "lg:translate-y-10")} data-reveal={i * 80}>
              <article data-sheen className="glass-navy glass-rim group relative h-full overflow-hidden rounded-[var(--radius-panel)] p-6 transition duration-500 ease-[var(--ease-out-soft)] hover:-translate-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-orange-400">{t(`home.destinations.${i}.time`)}</p>
                <h3 className="mt-3 text-2xl font-semibold text-white">{d.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/80">{t(`home.destinations.${i}.text`)}</p>
                <span className="mt-5 block h-px w-10 bg-orange-400 transition-all duration-500 group-hover:w-20" aria-hidden />
              </article>
            </div>
          ))}
        </div>
        <Link to="/before-you-rent" className="mt-14 inline-flex items-center gap-1.5 font-semibold text-white underline decoration-orange-400 decoration-2 underline-offset-[6px] transition hover:text-gold-300 lg:mt-20">{t("home.tips")} <ArrowRight className="arrow size-4" /></Link>
      </div>
    </section>
  );
}

function Testimonials({ items }) {
  const { t } = useTranslation();
  if (!items?.length) return null;
  return (
    <section className="bg-sand-50 py-20 sm:py-24">
      <div className="container-x">
        <div className="max-w-2xl" data-reveal>
          <p className="eyebrow">{t("home.stories")}</p>
          <h2 className="display-lg mt-4">{t("home.storiesTitle")}</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {items.slice(0, 6).map((t, i) => (
            <figure key={t.id} className="card flex flex-col p-7" data-reveal={(i % 3) * 80}>
              <Quote className="size-8 text-orange-500" aria-hidden />
              <blockquote className="mt-4 flex-1 font-serif text-xl leading-snug text-navy-900">“{t.quote}”</blockquote>
              <figcaption className="mt-6 flex items-center justify-between border-t border-line pt-4 text-sm">
                <span className="font-semibold text-navy-900">{t.customer_name}{t.country && <span className="font-normal text-muted"> · {t.country}</span>}</span>
                <span className="flex gap-0.5" aria-label={`${t.rating} out of 5 stars`}>
                  {Array.from({ length: 5 }).map((_, s) => <Star key={s} className={cx("size-3.5", s < t.rating ? "fill-orange-500 text-orange-500" : "text-navy-100")} aria-hidden />)}
                </span>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function FaqItem({ id, item, open, onToggle }) {
  return (
    <article className={cx("rounded-2xl border bg-white transition duration-300",
      open ? "border-navy-200 shadow-[var(--shadow-card)]" : "border-line hover:border-navy-200")}>
      <h4>
        <button type="button" id={`${id}-q`} aria-expanded={open} aria-controls={`${id}-a`} onClick={onToggle}
          className="flex w-full items-center justify-between gap-4 rounded-2xl p-5 text-left font-display text-lg font-semibold text-navy-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-600 sm:p-6 sm:text-xl">
          <span>{item.q}</span>
          <ChevronDown aria-hidden className={cx("size-5 shrink-0 text-navy-600 transition-transform duration-300 motion-reduce:transition-none", open && "rotate-180")} />
        </button>
      </h4>
      {/* Collapsed answers are invisible: hidden from screen readers and the tab order. */}
      <div id={`${id}-a`} role="region" aria-labelledby={`${id}-q`}
        className={cx("grid transition-[grid-template-rows,visibility] duration-300 ease-out motion-reduce:transition-none",
          open ? "visible grid-rows-[1fr]" : "invisible grid-rows-[0fr]")}>
        <div className="overflow-hidden">
          <p className="px-5 pb-5 leading-relaxed text-muted sm:px-6 sm:pb-6">{item.a}</p>
        </div>
      </div>
    </article>
  );
}

function Faq({ categories }) {
  const { t } = useTranslation();
  const [openId, setOpenId] = useState(null); // one answer open at a time; all closed initially
  return (
    <section id="faq" className="scroll-mt-24 py-20 sm:py-24">
      <div className="container-x grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
        <div className="lg:sticky lg:top-32 lg:self-start" data-reveal>
          <p className="eyebrow">{t("home.questions")}</p>
          <h2 className="display-lg mt-4">{t("home.goodToKnow")}</h2>
          <p className="lead mt-4">{t("home.faqLead")} <Link to="/contact" className="link-u">{t("home.askDirect")}</Link>.</p>
        </div>
        <div className="grid gap-10" data-reveal>
          {categories.map((category) => (
            <section key={category.id} aria-labelledby={`faq-${category.id}`}>
              <h3 id={`faq-${category.id}`} className="eyebrow">{category.title}</h3>
              <div className="mt-4 grid gap-3">
                {category.items.map((item, index) => {
                  const id = `faq-${category.id}-${index}`;
                  return <FaqItem key={id} id={id} item={item} open={openId === id}
                    onToggle={() => setOpenId((current) => (current === id ? null : id))} />;
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}


function FinalCta({ wa }) {
  const { t } = useTranslation();
  return (
    <section className="pb-20 sm:pb-24" aria-labelledby="final-cta">
      <div className="container-x">
        <div data-parallax-root data-reveal-img className="relative isolate overflow-hidden rounded-[var(--radius-panel)] bg-navy-950 px-5 py-16 text-white sm:px-12 sm:py-24">
          <div data-parallax="0.12" className="absolute inset-x-0 -inset-y-[12%] -z-20" aria-hidden>
            <img src={heroBeach} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </div>
          <div className="absolute inset-0 -z-10 bg-[linear-gradient(110deg,rgb(3_6_6/0.78),rgb(4_31_112/0.45)_60%,rgb(253_102_3/0.18))]" aria-hidden />
          <div data-sheen className="glass-navy glass-rim relative grid max-w-3xl gap-8 rounded-[var(--radius-panel)] p-6 sm:p-10">
            <div>
              <p className="eyebrow eyebrow-light">{t("home.ready")}</p>
              <h2 id="final-cta" className="display-lg mt-4 text-white">{t("home.readyTitle")}</h2>
              <p className="mt-4 max-w-xl text-white/80">{t("home.readyText")}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button to="/book" size="lg" magnetic arrow>{t("home.book")}</Button>
              {wa && <Button href={wa} target="_blank" rel="noopener noreferrer" size="lg" variant="outlineLight" icon={MessageCircle}>{t("home.whatsapp")}</Button>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const business = getBusinessInfo(site);
  const options = useResolvedBookingOptions();
  const vehicles = useVehicles({});
  const testimonials = useQuery({ queryKey: ["testimonials"], queryFn: () => api.get("/testimonials/"), staleTime: 600_000 });
  const ref = useReveal([vehicles.data, testimonials.data]);
  useScrollFx(ref, [vehicles.data?.length, testimonials.data?.length]);
  const fromPrice = vehicles.data?.length ? Math.min(...vehicles.data.map((v) => Number(v.price_per_day))) : null;
  const faqGroups = faqCategories(options, t);
  const faqList = faqs(options, t);
  const wa = whatsappLink(business.whatsappNumber);

  return (
    <div ref={ref}>
      <Seo path="/" schema={[faqNode(faqList)]} />
      <CinematicHero
        poster={heroPoster}
        still={site?.hero_image_url}
        heading={t("home.h1")}
        title={t("home.title")}
        accent={t("home.accent")}
        description={t("home.lead")}
        location={business.location}
      />
      <div id="quick-search" className="container-x relative z-20 -mt-16 scroll-mt-28 pb-4 sm:-mt-20">
        <QuickSearch />
      </div>
      <Stats vehicles={vehicles.data} fromPrice={fromPrice} />
      <RentalIntro />
      <FleetShowcase vehicles={vehicles.data} loading={vehicles.isLoading} />
      <Destinations />
      <Bento options={options} />
      <Zones options={options} />
      <HowItWorks />
      <Testimonials items={testimonials.data} />
      <Faq categories={faqGroups} />
      <FinalCta wa={wa ? whatsappLink(business.whatsappNumber, "Hello Mambo Car Hire! I would like to book a car.") : null} />
    </div>
  );
}

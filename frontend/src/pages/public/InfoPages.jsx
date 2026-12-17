import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  Baby, BadgeCheck, Camera, Car, CheckCircle2, Clock, Compass, FileText, Fuel, Mail, MapPin,
  MessageCircle, Phone, Plane, ScanSearch, ShieldCheck, Sun, Wallet,
} from "lucide-react";
import { api } from "../../lib/api";
import { useBookingOptions, useResolvedBookingOptions, useReveal, useSite } from "../../lib/hooks";
import { babySeatText, zoneFee } from "../../lib/content";
import { fmtDate, usd, whatsappLink } from "../../lib/format";
import { getBusinessInfo } from "../../data/businessInfo";
import { LEGAL_UPDATED } from "../../data/sitePages";
import { fleetFacts } from "../../data/seoContent";
import { Seo } from "../../lib/seo";
import { Alert, Button, Field } from "../../components/ui";
import PageHero from "../../components/PageHero";
import ZanzibarMap from "../../components/ZanzibarMap";
import { useScrollFx } from "../../lib/motion";
import pradoCutout from "../../assets/hero-prado.webp";

/* ------------------------------------------------------------------ About */
export function About() {
  const { t } = useTranslation();
  const ref = useReveal();
  const { data: site } = useSite();
  const o = useResolvedBookingOptions();
  // The About page has its own copy (about.*): it used to reuse the homepage's
  // text, which made it a near-duplicate of "/" for search engines.
  return (
    <div ref={ref}>
      <Seo path="/about" />
      <PageHero tone="navy" eyebrow={t("about.eyebrow")} title={t("about.title")} accent={t("about.accent")}
        lead={t("about.lead")} />
      <div className="ambient">
      <section className="container-x grid gap-6 py-20 md:grid-cols-2">
        {[
          { icon: Car, title: t("about.offerTitle"), body: t("about.offerText", { count: fleetFacts.count, from: usd(fleetFacts.minPrice), to: usd(fleetFacts.maxPrice) }) },
          { icon: Compass, title: t("about.howTitle"), body: t("about.howText") },
          { icon: MapPin, title: t("about.whereTitle"), body: t("about.whereText", { fee: usd(zoneFee(o) ?? 0) }) },
          { icon: Clock, title: t("about.supportTitle"), body: t("about.supportText") },
        ].map((v, i) => (
          <div key={v.title} data-reveal={i * 80} data-sheen className="glass-frost glass-rim card-hover rounded-[var(--radius-panel)] p-7">
            <span className="grid size-12 place-items-center rounded-2xl bg-orange-100 text-orange-600"><v.icon className="size-6" /></span>
            <h2 className="mt-5 text-2xl font-bold">{v.title}</h2>
            <p className="mt-3 leading-relaxed text-muted">{v.body}</p>
          </div>
        ))}
      </section>
      </div>
      <section className="bg-sand-50">
        <div className="container-x grid gap-10 py-20 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div data-reveal>
            <h2 className="text-3xl font-bold sm:text-4xl">{t("about.ctaTitle")}</h2>
            <p className="mt-4 leading-relaxed text-muted">{t("about.ctaText")}</p>
            <p className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
              <Link to="/before-you-rent" className="link-u text-navy-700">{t("about.ctaGuide")}</Link>
              <Link to="/contact" className="link-u text-navy-700">{t("about.ctaContact")}</Link>
            </p>
          </div>
          <div data-sheen className="glass-navy glass-rim rounded-[var(--radius-panel)] bg-navy-900 p-7 [&_p]:text-white/80" data-reveal>
            <p className="font-display text-2xl font-semibold !text-white">“{site?.tagline || "Drive Zanzibar with Confidence."}”</p>
            <Button to="/fleet" magnetic arrow className="mt-6">{t("home.viewFleet")}</Button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- Contact */
export function Contact() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const business = getBusinessInfo(site);
  const [f, setF] = useState({ name: "", email: "", phone: "", subject: "", message: "", website: "" });
  const [state, setState] = useState({ busy: false, done: false, error: null, fields: {} });
  const wa = whatsappLink(business.whatsappNumber, "Hello Mambo Car Hire!");
  const submit = async (e) => {
    e.preventDefault();
    setState({ busy: true, done: false, error: null, fields: {} });
    try {
      await api.post("/contact/", f);
      setState({ busy: false, done: true, error: null, fields: {} });
    } catch (err) {
      setState({ busy: false, done: false, error: err.message, fields: err.fieldErrors?.() || {} });
    }
  };
  return (
    <>
      <Seo path="/contact" />
      <div className="ambient">
      <section className="container-x grid gap-12 py-14 sm:py-20 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <p className="eyebrow">{t("footer.contact")}</p>
          <h1 className="display-lg mt-4">{t("contact.title")}</h1>
          <p className="mt-4 max-w-md text-lg text-muted">{t("contact.lead")}</p>
          <ul className="mt-8 space-y-4">
            {wa && <li><a href={wa} target="_blank" rel="noopener noreferrer" data-sheen className="glass-frost rounded-[var(--radius-card)] card-hover flex items-center gap-4 p-4"><span className="grid size-11 place-items-center rounded-xl bg-[#1FAF38] text-white"><MessageCircle className="size-5" /></span><span><span className="block font-semibold">{t("contact.whatsapp")}</span><span className="text-sm text-muted">{business.whatsappDisplay}</span></span></a></li>}
            {business.phone && <li><a href={business.phoneHref} data-sheen className="glass-frost rounded-[var(--radius-card)] card-hover flex items-center gap-4 p-4"><span className="grid size-11 place-items-center rounded-xl bg-navy-50 text-navy-700"><Phone className="size-5" /></span><span><span className="block font-semibold">{t("footer.phone")}</span><span className="text-sm text-muted">{business.phone}</span></span></a></li>}
            {business.emails.map((email) => <li key={email}><a href={`mailto:${email}`} data-sheen className="glass-frost rounded-[var(--radius-card)] card-hover flex items-center gap-4 p-4"><span className="grid size-11 place-items-center rounded-xl bg-navy-50 text-navy-700"><Mail className="size-5" /></span><span><span className="block font-semibold">{t("footer.email")}</span><span className="text-sm text-muted">{email}</span></span></a></li>)}
            <li><a href={business.googleMapsUrl} target="_blank" rel="noopener noreferrer" data-sheen className="glass-frost rounded-[var(--radius-card)] card-hover flex items-center gap-4 p-4"><span className="grid size-11 place-items-center rounded-xl bg-navy-50 text-navy-700"><MapPin className="size-5" /></span><span><span className="block font-semibold">{t("contact.find")}</span><span className="text-sm text-muted">{business.address}</span><span className="block text-xs font-semibold text-orange-600">{t("contact.openMap")}</span></span></a></li>
            <li className="glass-frost rounded-[var(--radius-card)] flex items-center gap-4 p-4"><span className="grid size-11 place-items-center rounded-xl bg-navy-50 text-navy-700"><Clock className="size-5" aria-hidden /></span><span><span className="block font-semibold">{t("hours.title")}</span><span className="block text-sm font-semibold text-navy-700">{t("hours.allWeek")}</span><span className="block text-sm text-muted">{t("hours.days")}</span></span></li>
          </ul>
        </div>
        <div data-sheen className="glass-frost glass-rim rounded-[var(--radius-panel)] p-6 sm:p-8">
          {state.done ? (
            <div className="py-10 text-center">
              <CheckCircle2 className="mx-auto size-12 text-navy-600" />
              <h2 className="mt-4 text-2xl font-bold">{t("contact.sent")}</h2>
              <p className="mt-2 text-muted">{t("contact.thanks", { name: f.name.split(" ")[0], email: f.email })}</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <h2 className="text-2xl font-bold">{t("contact.heading")}</h2>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t("contact.name")} required error={state.fields.name}>{(a) => <input {...a} className="input" required autoComplete="name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
                <Field label={t("footer.email")} required error={state.fields.email}>{(a) => <input {...a} type="email" required className="input" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
                <Field label={t("contact.phoneOptional")}>{(a) => <input {...a} type="tel" className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />}</Field>
                <Field label={t("contact.subject")}>{(a) => <input {...a} className="input" value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />}</Field>
              </div>
              <Field label={t("contact.message")} required error={state.fields.message}>{(a) => <textarea {...a} required rows={5} maxLength={4000} className="input" value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} />}</Field>
              <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} aria-hidden />
              {state.error && <Alert tone="error">{state.error}</Alert>}
              <Button type="submit" size="lg" loading={state.busy} className="w-full sm:w-auto">{t("contact.send")}</Button>
            </form>
          )}
        </div>
      </section>
      </div>
      <section className="container-x pb-20" aria-label={t("contact.map")}>
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-line shadow-[var(--shadow-card)]">
          <iframe title={`Map: ${business.address}`} loading="lazy" referrerPolicy="no-referrer-when-downgrade"
            src={business.googleMapsEmbedUrl}
            className="block h-[360px] w-full border-0 sm:h-[440px]" />
        </div>
      </section>
    </>
  );
}

/* --------------------------------------------------------- Before You Rent */
const INSPECT_ICONS = [ScanSearch, Camera, Fuel, Wallet];

/** "Inspect Your Car Before Driving" — four handover checks, always fully visible. */
function InspectYourCar() {
  const { t } = useTranslation();
  return (
    <section id="inspect" data-parallax-root aria-labelledby="inspect-title"
      className="relative isolate scroll-mt-24 overflow-hidden bg-navy-950 py-20 text-white sm:py-24">
      <div className="hairline-grid pointer-events-none absolute inset-0 opacity-60" aria-hidden />
      <div data-parallax="0.3" className="pointer-events-none absolute -left-32 top-10 -z-10 size-[28rem] rounded-full bg-navy-600/30 blur-3xl" aria-hidden />
      <div data-parallax="0.4" className="pointer-events-none absolute -bottom-16 -right-24 -z-10 size-[24rem] rounded-full bg-orange-500/20 blur-3xl" aria-hidden />
      <div className="container-x grid gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center lg:gap-16">
        <div data-reveal>
          <p className="eyebrow eyebrow-light">{t("info.inspect.eyebrow")}</p>
          <h2 id="inspect-title" className="display-lg mt-4 text-white">{t("info.inspect.title")}</h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-white/80">{t("info.inspect.intro")}</p>
          {/* Studio-lit vehicle: a soft electric-blue pool lifts the black car off the navy band. */}
          <div className="relative mx-auto mt-10 max-w-md" aria-hidden>
            <div className="absolute inset-x-[8%] bottom-[6%] top-[22%] rounded-full bg-navy-600/40 blur-3xl" />
            <div className="absolute inset-x-[18%] bottom-[2%] h-6 rounded-[50%] bg-coal/70 blur-xl" />
            <img src={pradoCutout} alt="" loading="lazy" decoding="async" width="1100" height="647"
              className="relative w-full drop-shadow-[0_24px_30px_rgba(3,6,6,0.55)]" />
          </div>
        </div>
        <ol role="list" className="grid gap-4 sm:grid-cols-2">
          {INSPECT_ICONS.map((Icon, i) => (
            <li key={i} data-sheen data-reveal={i * 70} className="glass-navy glass-rim flex flex-col rounded-[var(--radius-panel)] p-6 sm:p-7">
              <div className="flex items-center justify-between gap-4">
                <span className="glass-ember grid size-12 place-items-center rounded-2xl text-orange-400"><Icon className="size-6" aria-hidden /></span>
                <span className="font-display text-4xl font-semibold leading-none text-orange-400" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
              </div>
              <h3 className="mt-6 text-xl font-semibold text-white sm:text-2xl">{t(`info.inspect.steps.${i}.title`)}</h3>
              <p className="mt-2 leading-relaxed text-white/80">{t(`info.inspect.steps.${i}.text`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function BeforeYouRent() {
  const { t } = useTranslation();
  const o = useResolvedBookingOptions();
  const ref = useReveal([o]);
  useScrollFx(ref, [o]);
  const sections = [
    { id: "permit", icon: FileText, title: t("booking.passport"), keys: ["booking.passport", "booking.licence", "vehicle.permit"] },
    { icon: Plane, title: t("home.delivery"), keys: ["vehicle.delivery", "booking.flightOptional"] },
    { icon: Clock, title: t("booking.duration"), keys: ["booking.durationRule", "booking.holdNotice", "booking.instructions"] },
    { icon: Baby, title: t("home.children"), keys: ["vehicle.childSeat"], notes: [t("home.childrenText", { price: babySeatText(o, t) })] },
    { icon: Fuel, title: t("home.driving"), keys: ["home.drivingLead", "vehicle.permit", "vehicle.fuelNotIncluded"] },
    { id: "booking", icon: ShieldCheck, title: t("booking.payment"), keys: ["booking.manualDescription", "booking.documentPrivacy", "booking.paymentInstructions"] },
  ];
  return (
    <div ref={ref}>
      <Seo path="/before-you-rent" />
      <PageHero eyebrow={t("footer.bookingInfo")} title={t("beforeRent.title")} accent={t("beforeRent.accent")}
        lead={t("booking.documentPrivacy")} />
      <div className="ambient">
      <section className="container-x py-14">
        <div className="glass-frost glass-rim rounded-[var(--radius-panel)] grid gap-8 p-5 sm:p-8 lg:grid-cols-[1fr_1fr] lg:items-center">
          <div>
            <p className="eyebrow">{t("home.deliveryEyebrow")}</p>
            <h2 className="display-md mt-3">{t("home.deliveryTitle")}</h2>
            <p className="mt-3 leading-relaxed text-muted">{t("vehicle.delivery")}</p>
          </div>
          <ZanzibarMap fee={zoneFee(o)} />
        </div>
      </section>
      <section className="container-x grid gap-6 pb-14 md:grid-cols-2">
        {sections.map((s, i) => (
          <div key={s.id || s.title} id={s.id} data-sheen className="glass-frost glass-rim card-hover scroll-mt-28 rounded-[var(--radius-panel)] p-6 sm:p-7" data-reveal={(i % 2) * 80}>
            <h2 className="flex items-center gap-3 text-xl font-bold"><span className="grid size-10 place-items-center rounded-xl bg-navy-900 text-orange-400"><s.icon className="size-5" /></span>{s.title}</h2>
            <ul className="mt-5 space-y-3">
              {s.keys.map((key) => <li key={key} className="flex gap-3 leading-relaxed text-muted"><BadgeCheck className="mt-0.5 size-5 shrink-0 text-orange-600" />{t(key, { hours: o?.hold_hours ?? 24 })}</li>)}
              {s.notes?.map((note) => <li key={note} className="flex gap-3 font-medium leading-relaxed text-navy-900"><BadgeCheck className="mt-0.5 size-5 shrink-0 text-orange-600" />{note}</li>)}
            </ul>
          </div>
        ))}
      </section>
      </div>
      <InspectYourCar />
      <section className="container-x pb-20 pt-16">
        <div className="relative isolate flex flex-col items-start justify-between gap-6 overflow-hidden rounded-3xl bg-navy-900 p-8 text-white sm:flex-row sm:items-center">
          <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full bg-orange-500/25 blur-3xl" aria-hidden />
          <div className="flex items-center gap-4"><Sun className="size-10 text-orange-400" /><p className="text-xl font-semibold">{t("home.readyText")}</p></div>
          <Button to="/book" size="lg" magnetic arrow>{t("home.book")}</Button>
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------- Legal */
function Legal({ title, path, description, updated, children }) {
  const { t } = useTranslation();
  return (
    <>
      <Seo path={path} />
      <article className="container-x max-w-3xl py-14 sm:py-20">
        <p className="eyebrow">{t("info.legal.eyebrow")}</p>
        <h1 className="mt-3 text-4xl font-bold">{title}</h1>
        <p className="mt-2 text-sm text-muted">{t("info.legal.updated", { date: updated })}</p>
        <div className="mt-10 space-y-8 leading-relaxed text-[15.5px] text-ink [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc [&_ul]:space-y-1.5 [&_p]:text-muted [&_li]:text-muted">
          {children}
        </div>
      </article>
    </>
  );
}

export function Privacy() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const business = getBusinessInfo(site);
  return (
    <Legal title={t("footer.privacy")} path="/privacy" updated={fmtDate(LEGAL_UPDATED, { month: "long", year: "numeric" })} description={t("footer.privacy")}>
      <section><h2>{t("info.privacy.whoTitle")}</h2><p>{t("info.privacy.whoBody", { company: site?.business_name || "Mambo Car Hire" })}</p></section>
      <section><h2>{t("info.privacy.collectTitle")}</h2><ul>
        <li>{t("info.privacy.contactDetails")}</li>
        <li>{t("info.privacy.bookingDetails")}</li>
        <li>{t("info.privacy.identityDocuments")}</li>
        <li>{t("info.privacy.paymentRecords")}</li>
      </ul></section>
      <section><h2>{t("info.privacy.useTitle")}</h2><p>{t("info.privacy.useBody")}</p></section>
      <section><h2>{t("info.privacy.protectTitle")}</h2><ul>
        <li>{t("info.privacy.encrypted")}</li>
        <li>{t("info.privacy.privateDocuments")}</li>
        <li>{t("info.privacy.noDocumentSharing")}</li>
        <li>{t("info.privacy.privateLink")}</li>
      </ul></section>
      <section><h2>{t("info.privacy.retentionTitle")}</h2><p>{t("info.privacy.retentionBody")}</p></section>
      <section><h2>{t("info.privacy.rightsTitle")}</h2><p>{t("info.privacy.rightsBody", { email: business.email ? ` ${business.email}` : "" })}</p></section>
    </Legal>
  );
}

export function Terms() {
  const { t } = useTranslation();
  const { data: o } = useBookingOptions();
  return (
    <Legal title={t("footer.terms")} path="/terms" updated={fmtDate(LEGAL_UPDATED, { month: "long", year: "numeric" })} description={t("footer.terms")}>
      <section><h2>{t("info.terms.bookingsTitle")}</h2><p>{t("info.terms.bookingsBody", { hours: o?.hold_hours ?? 24 })}</p></section>
      <section><h2>{t("info.terms.pricesTitle")}</h2><p>{t("info.terms.pricesBody")}</p></section>
      <section><h2>{t("info.terms.paymentsTitle")}</h2><p>{t("info.terms.paymentsBody")}</p></section>
      <section><h2>{t("info.terms.periodTitle")}</h2><p>{t("info.terms.periodBody")}</p></section>
      <section><h2>{t("info.terms.locationsTitle")}</h2><p>{t("info.terms.locationsBody", { feeText: o ? ` ${t("info.terms.feeAt", { fee: usd(o.locations.find((l) => l.code === "OUTSIDE_ZONE")?.fee) })}` : "" })}</p></section>
      <section><h2>{t("info.terms.driversTitle")}</h2><p>{t("info.terms.driversBody")}</p></section>
      <section><h2>{t("info.terms.useTitle")}</h2><ul>
        <li>{t("info.terms.driveLawfully")}</li>
        <li>{t("info.terms.prohibitedUse")}</li>
        <li>{t("info.terms.reportIncidents")}</li>
      </ul></section>
      <section><h2>{t("info.terms.cancellationsTitle")}</h2><p>{t("info.terms.cancellationsBody")}</p></section>
      <section><h2>{t("info.terms.contactTitle")}</h2><p>{t("info.terms.contactQuestion")} <Link to="/contact" className="font-semibold text-navy-700 underline">{t("info.terms.contactLink")}</Link>.</p></section>
    </Legal>
  );
}

export function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="container-x py-24 text-center">
      <Seo title={t("info.notFound.title")} noindex />
      <p className="font-display text-7xl font-bold text-orange-500">404</p>
      <h1 className="mt-4 text-3xl font-bold">{t("info.notFound.heading")}</h1>
      <p className="mt-2 text-muted">{t("info.notFound.text")}</p>
      <div className="mt-8 flex justify-center gap-3"><Button to="/">{t("info.notFound.home")}</Button><Button to="/fleet" variant="outline">{t("info.notFound.fleet")}</Button></div>
    </div>
  );
}

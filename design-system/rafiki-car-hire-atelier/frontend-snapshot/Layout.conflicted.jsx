import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { ArrowUpRight, CalendarCheck, Mail, MapPin, Menu, MessageCircle, Phone, X } from "lucide-react";
import { useSite } from "../lib/hooks";
import { cx, whatsappLink } from "../lib/format";
import { getBusinessInfo } from "../data/businessInfo";
import { Button } from "./ui";
import ErrorBoundary from "./ErrorBoundary";
import mamboLogo from "../images/mambo-logo.webp";
import i18n, { LANGUAGES } from "../i18n";
<<<<<<< ours
=======
import { initPointerFx, initScrollProgress, initSmoothScroll, scrollToTarget } from "../lib/motion";
>>>>>>> theirs

const NAV = [
  { to: "/", key: "nav.home", end: true },
  { to: "/fleet", key: "nav.fleet" },
  { to: "/about", key: "nav.about" },
  { to: "/before-you-rent", key: "nav.guide" },
  { to: "/contact", key: "nav.contact" },
];

function LanguageSelect({ overHero = false, disabled = false }) {
  const { t } = useTranslation();
  return (
    <label className="inline-flex items-center gap-1.5">
      <span className="sr-only">{t("language.label")}</span>
      <select aria-label={t("language.label")} value={i18n.resolvedLanguage || "en"} disabled={disabled}
        onChange={(event) => i18n.changeLanguage(event.target.value)}
        className={cx("h-10 max-w-[9.5rem] cursor-pointer rounded-full border px-2.5 text-sm font-medium outline-none transition focus:ring-2 focus:ring-orange-500",
          overHero ? "border-white/20 bg-navy-950/40 text-white" : "border-line bg-white text-navy-900")}>
        {LANGUAGES.map((language) => <option key={language.code} value={language.code} className="bg-white text-navy-900">{language.flag} {language.label}</option>)}
      </select>
    </label>
  );
}

// Pair the Mambo badge with a crisp text wordmark on every branded navigation shell.
export function Logo({ light = false, compact = false }) {
  return (
    <span className="inline-flex items-center gap-2.5">
<<<<<<< ours
      <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-[0_4px_14px_-6px_rgb(0_0_0/0.35)] ring-1 ring-black/5">
=======
      <span className="grid h-[52px] w-[52px] shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-[0_4px_14px_-6px_rgb(0_0_0/0.35)] ring-1 ring-black/5">
>>>>>>> theirs
        <img src={mamboLogo} alt="" width="640" height="640" className="h-full w-full object-contain" />
      </span>
      <span className={cx("font-display text-[1.35rem] font-extrabold leading-none tracking-[0.06em]", light ? "text-white" : "text-navy-900")}>
        MAMBO<span className="text-orange-500">.</span>
        {!compact && <span className={cx("mt-1 block text-[0.58rem] font-semibold tracking-[0.32em]", light ? "text-white/60" : "text-muted")}>CAR HIRE</span>}
      </span>
    </span>
  );
}

function Header() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const business = getBusinessInfo(site);
  const { pathname } = useLocation();
  const [mobile, setMobile] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const mobileToggleRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const overHero = pathname === "/" && !scrolled && !mobile;

  useEffect(() => { setMobile(false); }, [pathname]);
  useEffect(() => {
<<<<<<< ours
    const onScroll = () => setScrolled(window.scrollY > 24);
=======
    const onScroll = () => setScrolled(window.scrollY > 140);
>>>>>>> theirs
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (!mobile) return undefined;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobile(false);
        return;
      }
      if (event.key !== "Tab") return;
      const focusable = [...(mobileMenuRef.current?.querySelectorAll(
        'a[href], button:not(:disabled), select:not(:disabled), [tabindex]:not([tabindex="-1"])',
      ) || [])].filter((element) => element.getClientRects().length);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    const focusFrame = window.requestAnimationFrame(() => {
      mobileMenuRef.current?.querySelector("a[href]")?.focus();
    });
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(focusFrame);
      mobileToggleRef.current?.focus();
    };
  }, [mobile]);

  return (
<<<<<<< ours
    <header className={cx("fixed inset-x-0 top-0 z-50 transition-[background,box-shadow,border-color] duration-500",
      overHero ? "border-b border-transparent bg-transparent" : "border-b border-line/70 bg-white/85 shadow-[0_1px_0_rgb(11_31_58/0.02)] backdrop-blur-xl")}>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">{t("nav.skip")}</a>
      <div className="container-x flex h-[76px] items-center justify-between gap-3 sm:gap-6">
=======
    <header data-site-header className="fixed inset-x-0 top-0 z-50">
      <span data-tone={overHero ? "hero" : "glass"} className="glass-nav pointer-events-none absolute inset-0 -z-10" aria-hidden />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">{t("nav.skip")}</a>
      <div className="nav-row container-x flex items-center justify-between gap-3 sm:gap-6">
>>>>>>> theirs
        <Link to="/" aria-label={t("nav.homeAria")} className="relative z-10 shrink-0"><Logo light={overHero} /></Link>
        <nav className="hidden items-center gap-1 lg:flex" aria-label={t("nav.main")}>
          {NAV.map((m) => (
            <NavLink key={m.to} to={m.to} end={m.end} className={({ isActive }) => cx(
<<<<<<< ours
              "relative rounded-full px-3.5 py-2 text-[15px] font-medium transition",
=======
              "relative rounded-full px-3.5 py-2 text-[15px] font-medium transition duration-300",
              isActive && !overHero && "bg-navy-900/[0.05]",
>>>>>>> theirs
              overHero ? "text-white/80 hover:text-white" : "text-navy-900/75 hover:text-navy-900",
              isActive && (overHero ? "text-white" : "text-navy-900"),
              "after:absolute after:inset-x-3.5 after:-bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-orange-500 after:transition-transform after:duration-300",
              isActive ? "after:scale-x-100" : "after:scale-x-0 hover:after:scale-x-100")}>{t(m.key)}</NavLink>
          ))}
        </nav>
        <div className="relative z-10 flex shrink-0 items-center gap-2">
          <div className="hidden lg:flex"><LanguageSelect overHero={overHero} /></div>
          <Link to="/booking/manage" className={cx("hidden rounded-full px-3.5 py-2 text-sm font-medium transition xl:inline-flex",
            overHero ? "text-white/75 hover:text-white" : "text-muted hover:text-navy-900")}>{t("nav.myBooking")}</Link>
<<<<<<< ours
          <Button to="/book" size="sm" arrow className="hidden sm:inline-flex">{t("nav.book")}</Button>
          <button ref={mobileToggleRef} type="button" onClick={() => setMobile((o) => !o)} aria-expanded={mobile} aria-controls="mobile-nav" aria-haspopup="dialog" aria-label={mobile ? t("nav.close") : t("nav.open")}
            className={cx("grid size-10 shrink-0 place-items-center rounded-full transition lg:hidden", overHero ? "text-white hover:bg-white/10" : "text-navy-900 hover:bg-navy-50")}>
=======
          <Button to="/book" size="sm" arrow magnetic className="hidden sm:inline-flex">{t("nav.book")}</Button>
          <button ref={mobileToggleRef} type="button" onClick={() => setMobile((o) => !o)} aria-expanded={mobile} aria-controls="mobile-nav" aria-haspopup="dialog" aria-label={mobile ? t("nav.close") : t("nav.open")}
            className={cx("grid size-11 shrink-0 place-items-center rounded-full transition lg:hidden", overHero ? "text-white hover:bg-white/10" : "text-navy-900 hover:bg-navy-50")}>
>>>>>>> theirs
            {mobile ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>

<<<<<<< ours
      {mobile && <button type="button" tabIndex={-1} aria-label={t("nav.close")} onClick={() => setMobile(false)}
        className="fixed inset-x-0 bottom-0 top-[76px] z-40 bg-navy-950/25 backdrop-blur-[2px] lg:hidden" />}
      <div ref={mobileMenuRef} id="mobile-nav" role="dialog" aria-modal="true" aria-label={t("nav.mobile")}
        className={cx("fixed inset-x-0 top-[76px] z-[60] max-h-[calc(100dvh-76px)] overflow-y-auto rounded-b-3xl border-t border-line bg-white shadow-[0_20px_50px_-25px_rgb(11_31_58/0.45)] transition duration-300 ease-[var(--ease-out-soft)] lg:hidden",
=======
      <span className="scroll-meter pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-orange-400 via-orange-300 to-orange-400" aria-hidden />
      {mobile && <button type="button" tabIndex={-1} aria-label={t("nav.close")} onClick={() => setMobile(false)}
        style={{ top: "calc(76px - var(--nav-p, 1) * 8px)" }} className="fixed inset-x-0 bottom-0 z-40 bg-navy-950/25 backdrop-blur-[2px] lg:hidden" />}
      <div ref={mobileMenuRef} id="mobile-nav" data-lenis-prevent role="dialog" aria-modal="true" aria-label={t("nav.mobile")}
        style={{ top: "calc(76px - var(--nav-p, 1) * 8px)" }}
        className={cx("fixed inset-x-0 z-[60] max-h-[calc(100dvh-68px)] overflow-y-auto rounded-b-3xl border-t border-line bg-white shadow-[0_20px_50px_-25px_rgb(11_31_58/0.45)] transition duration-300 ease-[var(--ease-out-soft)] lg:hidden",
>>>>>>> theirs
          mobile ? "visible translate-y-0 opacity-100" : "invisible pointer-events-none -translate-y-2 opacity-0")} aria-hidden={!mobile}>
        <nav className="container-x py-3" aria-label={t("nav.mobile")}>
          {[...NAV, { to: "/booking/manage", key: "nav.manageBooking" }].map((n, i) => (
            <NavLink key={n.to} to={n.to} end tabIndex={mobile ? 0 : -1}
              onClick={() => setMobile(false)}
              style={{ transitionDelay: mobile ? `${60 + i * 40}ms` : "0ms" }}
              className={({ isActive }) => cx("flex items-center justify-between border-b border-line py-3 font-display text-xl font-semibold transition duration-300",
                mobile ? "translate-x-0 opacity-100" : "-translate-x-4 opacity-0", isActive ? "text-orange-600" : "text-navy-900")}>
              {t(n.key)}<ArrowUpRight className="size-5 text-muted" aria-hidden />
            </NavLink>
          ))}
          <div className="space-y-2.5 pt-4 pb-2">
            <LanguageSelect disabled={!mobile} />
            <Button to="/book" size="md" className="w-full" icon={CalendarCheck} tabIndex={mobile ? 0 : -1} onClick={() => setMobile(false)}>{t("nav.book")}</Button>
            {whatsappLink(business.whatsappNumber) && (
              <Button href={whatsappLink(business.whatsappNumber, "Hello Mambo Car Hire!")} target="_blank" rel="noopener noreferrer"
                variant="whatsapp" size="md" className="w-full" icon={MessageCircle} tabIndex={mobile ? 0 : -1} onClick={() => setMobile(false)}>
                {t("actions.whatsapp")}
              </Button>
            )}
            {business.phoneHref && <a href={business.phoneHref} tabIndex={mobile ? 0 : -1} aria-label={`${t("footer.phone")}: ${business.phone}`}
              className="flex min-h-10 items-center justify-center gap-2 text-sm font-semibold text-navy-800">
              <Phone className="size-4 text-orange-600" aria-hidden />{business.phone}
            </a>}
          </div>
        </nav>
      </div>
    </header>
  );
}

const FOOTER_LINKS = {
  quick: [
    { to: "/", key: "nav.home" },
    { to: "/about", key: "nav.about" },
    { to: "/fleet", key: "nav.fleet" },
    { to: "/contact", key: "nav.contact" },
    { to: "/before-you-rent", key: "nav.guide" },
  ],
  rental: [
    { to: "/#how-it-works", key: "footer.how" },
    { to: "/before-you-rent#booking", key: "footer.bookingInfo" },
    { to: "/before-you-rent#permit", key: "footer.permit" },
    { to: "/terms", key: "footer.terms" },
    { to: "/#faq", key: "footer.faq" },
  ],
};

function FooterLinks({ title, links }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={title}>
      <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white">{title}</h2>
      <ul className="mt-5 space-y-3 text-[15px]">
        {links.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="group inline-flex items-center gap-0 text-white/65 transition-all duration-300 hover:gap-2 hover:text-orange-400">
              <span className="h-px w-0 bg-orange-400 transition-all duration-300 group-hover:w-3" aria-hidden />
              {t(l.key)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function ContactItem({ icon: Icon, label, children, href, external }) {
  const body = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-white/15 text-orange-400 transition-colors duration-300 group-hover:border-orange-400 group-hover:bg-orange-500 group-hover:text-navy-950">
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-white/45">{label}</span>
        <span className="block break-words text-[15px] text-white/85 transition-colors group-hover:text-white">{children}</span>
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <a href={href} className="group flex items-center gap-3" {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{body}</a>
      ) : <div className="group flex items-center gap-3">{body}</div>}
    </li>
  );
}

function Footer() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const business = getBusinessInfo(site);
  const wa = whatsappLink(business.whatsappNumber, "Hello Mambo Car Hire, I'd like to ask about renting a car.");
  const year = new Date().getFullYear();
  const name = business.businessName;
  return (
    <footer className="relative overflow-hidden bg-navy-950 text-white/70" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">{name} — {t("footer.siteInfo")}</h2>
      <div className="h-1 bg-gradient-to-r from-orange-500 via-orange-400 to-orange-500" aria-hidden />
      <div className="container-x">
<<<<<<< ours
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 py-16 lg:grid-cols-[1.35fr_1fr_1.15fr_1.25fr] lg:gap-10">
=======
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 border-l border-white/10 py-16 pl-0 lg:grid-cols-[1.7fr_0.8fr_0.9fr_1.25fr] lg:gap-10 lg:pl-10">
>>>>>>> theirs
          {/* Brand */}
          <div className="col-span-2 lg:col-span-1">
            <Link to="/" aria-label={`${name} home`} className="inline-block">
              {site?.logo_url ? (
                <span className="block rounded-2xl bg-white p-2.5 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)]">
                  <img src={site.logo_url} alt={`${name} logo`} width="760" height="582" loading="lazy" className="h-20 w-auto" />
                </span>
              ) : (
                <span className="block rounded-2xl bg-white p-2.5 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.6)]">
                  <img src={mamboLogo} alt={`${name} logo`} width="640" height="640" loading="lazy" className="h-28 w-28 object-contain" />
                </span>
              )}
            </Link>
            <p className="mt-6 max-w-xs text-[15px] leading-relaxed">
              {t("footer.discover")}
            </p>
            <p className="mt-4 font-serif text-lg italic text-orange-400">{site?.tagline || t("footer.tagline")}</p>
          </div>

          <FooterLinks title={t("footer.quick")} links={FOOTER_LINKS.quick} />
          <FooterLinks title={t("footer.rental")} links={FOOTER_LINKS.rental} />

          {/* Contact — only details stored in Site Settings are shown */}
          <div className="col-span-2 lg:col-span-1">
            <h2 className="text-xs font-semibold uppercase tracking-[0.2em] text-white">{t("footer.contact")}</h2>
            <ul className="mt-5 space-y-4">
              {business.phone && <ContactItem icon={Phone} label={t("footer.phone")} href={business.phoneHref}>{business.phone}</ContactItem>}
              {wa && <ContactItem icon={MessageCircle} label={t("footer.whatsappSupport")} href={wa} external>{business.whatsappDisplay}</ContactItem>}
              {business.email && <ContactItem icon={Mail} label={t("footer.email")} href={`mailto:${business.email}`}>{business.email}</ContactItem>}
              <ContactItem icon={MapPin} label={t("footer.place")} external
                href={business.googleMapsUrl}>
                {business.address}
              </ContactItem>
            </ul>
          </div>
        </div>

        <div className="flex flex-col gap-4 border-t border-white/10 py-6 text-sm text-white/45 sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} {name}. {t("footer.rights")}</p>
          <nav aria-label={t("info.legal.nav")} className="flex gap-6">
            <Link to="/privacy" className="transition-colors hover:text-orange-400">{t("footer.privacy")}</Link>
            <Link to="/terms" className="transition-colors hover:text-orange-400">{t("footer.terms")}</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}

function MobileBookCta() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [show, setShow] = useState(false);
  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 560);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const hidden = pathname.startsWith("/book") || pathname.startsWith("/fleet/") || pathname.startsWith("/payment") || pathname.startsWith("/admin");
  if (hidden || !show) return null;
  return (
<<<<<<< ours
    <Link to="/book" className="no-print fixed bottom-5 left-5 z-40 inline-flex h-12 animate-fade-up items-center gap-2 rounded-full bg-orange-500 px-5 font-semibold text-navy-950 shadow-lg shadow-black/20 sm:hidden">
=======
    <Link to="/book" className="no-print fixed bottom-5 left-5 z-40 inline-flex h-12 animate-fade-up items-center gap-2 rounded-full bg-orange-400 px-5 font-semibold text-navy-950 shadow-lg shadow-black/20 sm:hidden">
>>>>>>> theirs
      <CalendarCheck className="size-5" /> {t("nav.book")}
    </Link>
  );
}

function WhatsAppFab() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const { pathname } = useLocation();
  const business = getBusinessInfo(site);
  const href = whatsappLink(business.whatsappNumber, "Hello Mambo Car Hire, I have a question about car hire.");
  if (!href || pathname.startsWith("/book") || pathname.startsWith("/fleet/")) return null;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" aria-label={t("footer.chat")}
      className="no-print group fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[#1FAF38] p-3.5 text-white shadow-lg shadow-black/20 transition hover:pr-5">
      <MessageCircle className="size-6" />
<<<<<<< ours
      <span className="max-w-0 overflow-hidden whitespace-nowrap text-sm font-semibold transition-all duration-500 group-hover:max-w-40">{t("footer.chat")}</span>
=======
      <span className="whitespace-nowrap text-sm font-semibold">{t("footer.chat")}</span>
>>>>>>> theirs
    </a>
  );
}

export default function PublicLayout() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
<<<<<<< ours
    if (hash) {
      const el = document.getElementById(hash.slice(1));
      if (el) { setTimeout(() => el.scrollIntoView({ behavior: "smooth" }), 80); return; }
    }
    window.scrollTo(0, 0); // block body: scrollTo() may return a Promise
=======
    const stopScroll = initSmoothScroll();
    const stopPointer = initPointerFx();
    const stopProgress = initScrollProgress();
    return () => { stopScroll(); stopPointer(); stopProgress(); };
  }, []);
  useEffect(() => {
    if (hash) {
      // The target page may still be rendering: retry briefly before giving up.
      let tries = 0;
      let timer = 0;
      const attempt = () => {
        if (scrollToTarget(hash)) return;
        if (++tries < 20) timer = setTimeout(attempt, 80);
        else scrollToTarget(0);
      };
      timer = setTimeout(attempt, 80);
      return () => clearTimeout(timer);
    }
    scrollToTarget(0);
    return undefined;
>>>>>>> theirs
  }, [pathname, hash]);
  return (
    <div className="flex min-h-dvh flex-col">
      <Header />
      <main id="main" className={cx("flex-1", pathname === "/" ? "" : "pt-[76px]")}>
        <ErrorBoundary resetKey={pathname}>
          <div key={pathname} className="page-enter"><Outlet /></div>
        </ErrorBoundary>
      </main>
      <Footer />
      <MobileBookCta />
      <WhatsAppFab />
    </div>
  );
}

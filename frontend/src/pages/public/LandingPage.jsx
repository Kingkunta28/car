import { Fragment } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck, MessageCircle } from "lucide-react";
import { Seo } from "../../lib/seo";
import { useResolvedBookingOptions, useReveal, useSite, useVehicles } from "../../lib/hooks";
import { whatsappLink } from "../../lib/format";
import { getBusinessInfo } from "../../data/businessInfo";
import { LANDING_LABELS as L, faqNode, findLandingPage, splitLinks } from "../../data/seoContent";
import { Button } from "../../components/ui";
import PageHero from "../../components/PageHero";
import VehicleCard from "../../components/VehicleCard";
import { useScrollFx } from "../../lib/motion";

/** Copy with inline [anchor](/path) links rendered as router links. */
function RichText({ text }) {
  return splitLinks(text).map((part, index) => (typeof part === "string"
    ? <Fragment key={index}>{part}</Fragment>
    : <Link key={index} to={part.to} className="link-u text-navy-700">{part.text}</Link>));
}

function Section({ section }) {
  const List = section.ordered ? "ol" : "ul";
  const items = section.ordered || section.list;
  return (
    <section className="glass-frost glass-rim rounded-[var(--radius-panel)] p-6 sm:p-8" data-reveal>
      <h2 className="display-md">{section.heading}</h2>
      {section.paragraphs?.map((text) => <p key={text} className="mt-4 leading-relaxed text-muted"><RichText text={text} /></p>)}
      {items && (
        <List className="mt-5 space-y-3">
          {items.map((text, index) => (
            <li key={text} className="flex gap-3 leading-relaxed text-muted">
              {section.ordered
                ? <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy-900 text-sm font-bold text-orange-400" aria-hidden>{index + 1}</span>
                : <BadgeCheck className="mt-0.5 size-5 shrink-0 text-orange-600" aria-hidden />}
              <span><RichText text={text} /></span>
            </li>
          ))}
        </List>
      )}
    </section>
  );
}

/** Search landing pages (cheap / self-drive / airport car rental); copy lives in data/seoContent.js. */
export default function LandingPage({ path }) {
  const options = useResolvedBookingOptions();
  const page = findLandingPage(path, options);
  const fleet = useVehicles({});
  const { data: site } = useSite();
  const wa = whatsappLink(getBusinessInfo(site).whatsappNumber, L.whatsappMessage);
  const ref = useReveal([path]);
  useScrollFx(ref, [path]);
  // Cards show the visitor's language; the list itself comes from the catalogue.
  const cars = page.vehicles.list.map((vehicle) => fleet.data?.find((item) => item.slug === vehicle.slug) || vehicle);
  const [first, ...rest] = page.sections;

  return (
    <div ref={ref}>
      <Seo path={page.path} schema={[faqNode(page.faqs)]} />
      <nav aria-label={L.breadcrumb} className="container-x pt-5 text-sm text-muted">
        <ol className="flex flex-wrap items-center gap-2">
          <li><Link to="/" className="hover:text-navy-900">{L.home}</Link></li>
          <li aria-hidden>/</li>
          <li aria-current="page" className="font-medium text-navy-900">{page.name}</li>
        </ol>
      </nav>
      <PageHero eyebrow={page.eyebrow} title={page.heading} accent={page.accent} lead={page.lead}>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button to="/book" size="lg" magnetic arrow>{L.book}</Button>
          {wa && <Button href={wa} target="_blank" rel="noopener noreferrer" size="lg" variant="whatsapp" icon={MessageCircle}>{L.whatsapp}</Button>}
        </div>
      </PageHero>
      <div className="ambient">
        <div className="container-x grid gap-6 py-14">
          <Section section={first} />
          <section className="pt-6" aria-labelledby="landing-cars">
            <h2 id="landing-cars" className="display-md" data-reveal>{page.vehicles.heading}</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted" data-reveal>{page.vehicles.intro}</p>
            <div className="mt-8 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
              {cars.map((vehicle, index) => <div key={vehicle.slug} data-reveal={(index % 3) * 80}><VehicleCard vehicle={vehicle} /></div>)}
            </div>
          </section>
          {rest.map((section) => <Section key={section.heading} section={section} />)}
        </div>
      </div>
      <section className="bg-sand-50 py-16 sm:py-20" aria-labelledby="landing-faq">
        <div className="container-x max-w-4xl">
          <h2 id="landing-faq" className="display-lg" data-reveal>{L.faq}</h2>
          <div className="mt-8 grid gap-3">
            {page.faqs.map((item) => (
              <article key={item.q} className="card p-5 sm:p-6" data-reveal>
                <h3 className="font-display text-lg font-semibold text-navy-900 sm:text-xl">{item.q}</h3>
                <p className="mt-2 leading-relaxed text-muted"><RichText text={item.a} /></p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="container-x py-16" aria-labelledby="landing-related">
        <h2 id="landing-related" className="display-md">{L.related}</h2>
        <ul className="mt-5 flex flex-wrap gap-x-8 gap-y-3">
          {page.related.map((link) => <li key={link.to}><Link to={link.to} className="link-u text-navy-700">{link.label}</Link></li>)}
        </ul>
        <div className="relative isolate mt-12 flex flex-col items-start justify-between gap-6 overflow-hidden rounded-3xl bg-navy-900 p-8 text-white sm:flex-row sm:items-center">
          <div className="pointer-events-none absolute -right-16 -top-20 -z-10 size-72 rounded-full bg-orange-500/25 blur-3xl" aria-hidden />
          <div>
            <p className="text-xl font-semibold">{L.ctaTitle}</p>
            <p className="mt-1 text-white/75">{L.ctaText}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button to="/book" size="lg" magnetic arrow>{L.book}</Button>
            {wa && <Button href={wa} target="_blank" rel="noopener noreferrer" size="lg" variant="outlineLight" icon={MessageCircle}>{L.whatsapp}</Button>}
          </div>
        </div>
      </section>
    </div>
  );
}

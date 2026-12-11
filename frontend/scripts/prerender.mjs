// Build-time static HTML for every public page.
//
// The site is a client-rendered React app, so before this step every URL
// returned the same empty index.html with the homepage title and no canonical
// link. This writes one HTML file per public route with:
//   - the page's own <title>, description, canonical, Open Graph and JSON-LD
//     (the same values React's <Seo> renders; see src/data/seoContent.js);
//   - the page's main content (H1, copy, cars, FAQ) and plain <a href> links,
//     taken from the same data and English strings the React pages use.
// React replaces the body content on load (main.jsx), so visitors see the
// normal app; crawlers and link previews get real HTML first.
//
// Output (all inside dist/):
//   index.html                     homepage
//   prerendered/<path>.html         other public pages, served at /<path>
//   app.html                        noindex shell for private routes (admin, booking, payment)
//   404.html                        noindex shell served with HTTP 404 for unknown URLs
import fs from "node:fs";
import path from "node:path";
import { PUBLIC_PAGES, resolveSiteUrl } from "../src/data/sitePages.js";
import { DEFAULT_BOOKING_OPTIONS, DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { businessInfo } from "../src/data/businessInfo.js";
import {
  BRAND, DEFAULT_OG_IMAGE, LANDING_LABELS, faqNode, findLandingPage, fleetFacts, metaForPath, pageGraph,
  splitLinks, vehicleNode,
} from "../src/data/seoContent.js";
import { faqs, faqCategories } from "../src/lib/content.js";
import { usd } from "../src/lib/format.js";

const en = JSON.parse(fs.readFileSync(new URL("../src/locales/en/translation.json", import.meta.url), "utf8"));

/* ------------------------------------------------------------- helpers */

const lookup = (key) => key.split(".").reduce((node, part) => node?.[part], en);
/** Minimal i18next-compatible t() over the English strings (interpolation, plurals, defaultValue). */
export function t(key, vars = {}) {
  let value = vars.count != null ? lookup(`${key}_${vars.count === 1 ? "one" : "other"}`) : undefined;
  if (typeof value !== "string") value = lookup(key);
  if (typeof value !== "string") value = vars.defaultValue ?? key;
  return value.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name) => (vars[name] ?? ""));
}

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
const json = (data) => JSON.stringify(data).replace(/</g, "\\u003c");
const link = (to, text, cls = "") => `<a href="${esc(to)}"${cls ? ` class="${cls}"` : ""}>${esc(text)}</a>`;
const rich = (text) => splitLinks(text).map((part) => (typeof part === "string" ? esc(part) : link(part.to, part.text))).join("");
const list = (items, ordered = false) => `<${ordered ? "ol" : "ul"}>${items.map((item) => `<li>${item}</li>`).join("")}</${ordered ? "ol" : "ul"}>`;
const heroH1 = (title, accent) => [title, accent].filter(Boolean).join(" ");

const options = DEFAULT_BOOKING_OPTIONS;
const byPrice = [...DEFAULT_VEHICLES].sort((a, b) => Number(a.price_per_day) - Number(b.price_per_day));
const category = (vehicle) => t(`vehicle.categories.${vehicle.category}`, { defaultValue: vehicle.category_display });
const description = (vehicle) => t(`catalogue.${vehicle.slug}`, { defaultValue: vehicle.description });

/* ------------------------------------------------------- shared blocks */

const NAV = [["/", "nav.home"], ["/fleet", "nav.fleet"], ["/transfer", "nav.transfer"], ["/about", "nav.about"], ["/before-you-rent", "nav.guide"], ["/contact", "nav.contact"], ["/book", "nav.book"]];
const FOOTER_RENTAL = [
  ["/cheap-car-rental-zanzibar", "footer.cheapRental"], ["/self-drive-car-rental-zanzibar", "footer.selfDrive"],
  ["/airport-car-rental-zanzibar", "footer.airportRental"], ["/terms", "footer.terms"], ["/privacy", "footer.privacy"],
];

const header = () => `<header class="pr-head"><a class="pr-brand" href="/">${BRAND}</a><nav aria-label="${esc(t("nav.main"))}"><ul>${NAV.map(([to, key]) => `<li>${link(to, t(key))}</li>`).join("")}</ul></nav></header>`;

const footer = () => `<footer class="pr-foot">
<nav aria-label="${esc(t("footer.rental"))}"><ul>${FOOTER_RENTAL.map(([to, key]) => `<li>${link(to, t(key))}</li>`).join("")}</ul></nav>
<p>${esc(BRAND)} · ${esc(t("footer.agency"))} · ${esc(businessInfo.location)} · ${esc(t("hours.title"))}: ${esc(t("hours.allWeek"))} · <a href="tel:${businessInfo.phoneInternational.replace(/[^\d+]/g, "")}">${esc(businessInfo.phone)}</a> · <a href="https://wa.me/${businessInfo.whatsapp}">WhatsApp</a> · <a href="mailto:${businessInfo.bookingEmail}">${esc(businessInfo.bookingEmail)}</a></p>
</footer>`;

const breadcrumb = (trail) => `<nav class="pr-crumbs" aria-label="Breadcrumb"><ol>${trail.map(([to, name], index) => `<li>${index === trail.length - 1 ? `<span aria-current="page">${esc(name)}</span>` : link(to, name)}</li>`).join("")}</ol></nav>`;

function vehicleCard(vehicle) {
  return `<li><h3>${link(`/fleet/${vehicle.slug}`, vehicle.name)}</h3>
<p>${esc([vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(" "))} · ${esc(category(vehicle))} · <strong>${esc(usd(vehicle.price_per_day))}</strong> ${esc(t("vehicle.perDay"))}</p>
<p>${esc(t(`vehicle.values.${vehicle.transmission.toLowerCase()}`, { defaultValue: vehicle.transmission_display }))} · ${vehicle.passenger_capacity} ${esc(t("vehicle.passengers"))} · ${esc(t(`vehicle.values.${vehicle.fuel_type.toLowerCase()}`, { defaultValue: vehicle.fuel_type_display }))} · ${vehicle.luggage_capacity} ${esc(t("vehicle.luggage"))}</p>
<p>${link(`/fleet/${vehicle.slug}`, `${t("actions.details")}: ${vehicle.name}`)} · ${link(`/book?vehicle=${vehicle.slug}`, `${t("actions.book")}: ${vehicle.name}`)}</p></li>`;
}
const vehicleList = (vehicles) => `<ul class="pr-cars">${vehicles.map(vehicleCard).join("")}</ul>`;

function faqBlock(groups, headingTag = "h3") {
  return groups.map((group) => `${group.title ? `<h3>${esc(group.title)}</h3>` : ""}${group.items.map((item) => `<${headingTag}>${esc(item.q)}</${headingTag}><p>${rich(item.a)}</p>`).join("")}`).join("");
}

/* -------------------------------------------------------- page bodies */

function homeBody() {
  const price = usd(fleetFacts.minPrice);
  const tiers = [
    [t("booking.airport"), t("booking.free"), t("home.airportText")],
    [t("booking.town"), t("booking.free"), t("home.townText")],
    [t("booking.locations.OUTSIDE_ZONE"), usd(options.locations.find((item) => item.code === "OUTSIDE_ZONE").fee), t("home.outsideText")],
  ];
  return `<section class="pr-hero"><h1>${esc(t("home.h1"))}</h1>
<p class="pr-tagline">${esc(heroH1(t("home.title"), t("home.accent")))}</p>
<p class="pr-lead">${esc(t("home.lead"))}</p>
<p>${link("/book", t("home.book"), "pr-btn")} ${link("/fleet", t("home.explore"))}</p></section>
<section><h2>${esc(t("home.intro.title"))}</h2>
<p>${esc(t("home.intro.p1", { price }))}</p><p>${esc(t("home.intro.p2"))}</p><p>${esc(t("home.intro.p3"))}</p>
${list([["/fleet", "fleetLink"], ["/book", "bookLink"], ["/transfer", "transferLink"], ["/contact", "contactLink"]].map(([to, key]) => link(to, t(`home.intro.${key}`))))}
${[["cheap", "/cheap-car-rental-zanzibar"], ["selfDrive", "/self-drive-car-rental-zanzibar"], ["airport", "/airport-car-rental-zanzibar"]].map(([key, to]) => `<h3>${esc(t(`home.intro.${key}.title`))}</h3><p>${esc(t(`home.intro.${key}.text`, { price }))} ${link(to, t(`home.intro.${key}.link`))}</p>`).join("")}</section>
<section><h2>${esc(t("home.fleetTitle"))}</h2><p>${esc(t("home.fleetLead"))}</p>${vehicleList(byPrice.slice(0, 6))}<p>${link("/fleet", t("home.viewFleet"))}</p></section>
<section><h2>${esc(t("home.drivingTitle"))}</h2><p>${esc(t("home.drivingLead"))}</p>
${["Stone Town", "Nungwi & Kendwa", "Paje & Jambiani", "Jozani Forest"].map((name, index) => `<h3>${esc(name)}</h3><p>${esc(t(`home.destinations.${index}.time`))}. ${esc(t(`home.destinations.${index}.text`))}</p>`).join("")}
<p>${link("/before-you-rent", t("home.tips"))}</p></section>
<section><h2>${esc(t("home.deliveryTitle"))}</h2><p>${esc(t("home.deliveryLead"))}</p>${tiers.map(([title, fee, text]) => `<h3>${esc(title)}: ${esc(fee)}</h3><p>${esc(text)}</p>`).join("")}</section>
<section><h2>${esc(t("home.howTitle"))}</h2><ol>${[0, 1, 2, 3].map((index) => `<li><h3>${esc(t(`home.steps.${index}.title`))}</h3><p>${esc(t(`home.steps.${index}.text`))}</p></li>`).join("")}</ol></section>
<section><h2>${esc(t("home.goodToKnow"))}</h2>${faqBlock(faqCategories(options, t), "h4")}</section>
<section><h2>${esc(t("home.readyTitle"))}</h2><p>${esc(t("home.readyText"))}</p><p>${link("/book", t("home.book"), "pr-btn")}</p></section>`;
}

function fleetBody() {
  return `<section class="pr-hero"><h1>${esc(heroH1(t("fleet.title"), t("fleet.accent")))}</h1><p class="pr-lead">${esc(t("fleet.lead"))}</p></section>
<section>${vehicleList(byPrice)}</section>`;
}

function vehicleBody(vehicle) {
  const related = byPrice.filter((item) => item.slug !== vehicle.slug)
    .sort((a, b) => (a.category === vehicle.category ? 0 : 1) - (b.category === vehicle.category ? 0 : 1)
      || Math.abs(a.price_per_day - vehicle.price_per_day) - Math.abs(b.price_per_day - vehicle.price_per_day)).slice(0, 3);
  const specs = [
    [t("vehicle.transmission"), t(`vehicle.values.${vehicle.transmission.toLowerCase()}`, { defaultValue: vehicle.transmission_display })],
    [t("vehicle.passengers"), `${vehicle.passenger_capacity} ${t("vehicle.seats", { defaultValue: "seats" })}`],
    [t("vehicle.fuel"), t(`vehicle.values.${vehicle.fuel_type.toLowerCase()}`, { defaultValue: vehicle.fuel_type_display })],
    [t("vehicle.luggage"), `${vehicle.luggage_capacity} ${t("vehicle.bags", { defaultValue: "bags" })}`],
    [t("vehicle.doors"), vehicle.doors],
  ];
  const photo = vehicle.images?.[0];
  return `${breadcrumb([["/", "Home"], ["/fleet", "Our fleet"], [`/fleet/${vehicle.slug}`, vehicle.name]])}
<section class="pr-hero"><p>${esc(category(vehicle))}</p><h1>${esc(vehicle.name)}</h1>
<p>${esc([vehicle.brand, vehicle.model].join(" "))}${vehicle.year ? ` · ${vehicle.year}` : ""} · ${esc(category(vehicle))}</p>
<p class="pr-price"><strong>${esc(usd(vehicle.price_per_day))}</strong> ${esc(t("vehicle.perDay"))}</p>
${photo ? `<img src="${esc(photo.url)}" alt="${esc(photo.alt_text)}" width="800" height="500" loading="lazy" decoding="async">` : ""}
<p>${link(`/book?vehicle=${vehicle.slug}`, `${t("actions.book")}: ${vehicle.name}`, "pr-btn")}</p></section>
<section><h2>${esc(t("vehicle.about"))}</h2><p>${esc(description(vehicle))}</p></section>
<section><h2>${esc(t("vehicle.specifications"))}</h2><dl>${specs.map(([key, value]) => `<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join("")}</dl></section>
<section><h2>${esc(t("vehicle.features"))}</h2>${list(vehicle.features.map(esc))}</section>
<section><h2>${esc(t("vehicle.conditions"))}</h2>${list(["permit", "delivery", "childSeat", "fuelNotIncluded", "dayRule"].map((key) => esc(t(`vehicle.${key}`))))}<p>${link("/before-you-rent", t("vehicle.readGuide"))}</p></section>
<section><h2>${esc(t("vehicle.similar"))}</h2>${vehicleList(related)}<p>${link("/fleet", t("vehicle.backFleet"))}</p></section>`;
}

function landingBody(pagePath) {
  const page = findLandingPage(pagePath, options);
  const section = (item) => `<section><h2>${esc(item.heading)}</h2>${(item.paragraphs || []).map((text) => `<p>${rich(text)}</p>`).join("")}${item.ordered ? list(item.ordered.map(rich), true) : item.list ? list(item.list.map(rich)) : ""}</section>`;
  const [first, ...rest] = page.sections;
  return `${breadcrumb([["/", LANDING_LABELS.home], [page.path, page.name]])}
<section class="pr-hero"><p>${esc(page.eyebrow)}</p><h1>${esc(heroH1(page.heading, page.accent))}</h1><p class="pr-lead">${esc(page.lead)}</p>
<p>${link("/book", LANDING_LABELS.book, "pr-btn")} <a href="https://wa.me/${businessInfo.whatsapp}">${esc(LANDING_LABELS.whatsapp)}</a></p></section>
${section(first)}
<section><h2>${esc(page.vehicles.heading)}</h2><p>${esc(page.vehicles.intro)}</p>${vehicleList(page.vehicles.list)}</section>
${rest.map(section).join("\n")}
<section><h2>${esc(LANDING_LABELS.faq)}</h2>${faqBlock([{ items: page.faqs }])}</section>
<section><h2>${esc(LANDING_LABELS.related)}</h2>${list(page.related.map((item) => link(item.to, item.label)))}
<p><strong>${esc(LANDING_LABELS.ctaTitle)}</strong> ${esc(LANDING_LABELS.ctaText)} ${link("/book", LANDING_LABELS.book, "pr-btn")}</p></section>`;
}

const hero = (title, lead) => `<section class="pr-hero"><h1>${esc(title)}</h1>${lead ? `<p class="pr-lead">${esc(lead)}</p>` : ""}</section>`;

function infoBody(pagePath) {
  switch (pagePath) {
    case "/book":
      return `${hero(t("booking.title"), t("booking.flow.subtitle"))}<section>${list(Object.values(en.booking.flow.steps).map(esc), true)}<p>${link("/fleet", t("home.viewFleet"))}</p></section>`;
    case "/transfer":
      return `${hero(t("transfer.title"), t("transfer.lead"))}<section><h2>${esc(t("transfer.formTitle"))}</h2><p>${esc(t("transfer.formLead"))}</p><p>${esc(t("transfer.priceNote"))}</p></section>`;
    case "/about":
      return `${hero(heroH1(t("home.title"), t("home.accent")), t("home.lead"))}
<section>${[["home.paperwork", "home.paperworkText"], ["home.fleetTitle", "home.fleetLead"], ["home.realPeople", "home.realPeopleText"]].map(([title, body]) => `<h2>${esc(t(title))}</h2><p>${esc(t(body))}</p>`).join("")}</section>
<section><h2>${esc(t("home.storiesTitle"))}</h2><p>${esc(t("home.drivingLead"))}</p><p>${link("/fleet", t("home.viewFleet"))}</p></section>`;
    case "/contact":
      return `${hero(t("contact.title"), t("contact.lead"))}<section><ul>
<li>${esc(t("footer.phone"))}: <a href="tel:${businessInfo.phoneInternational.replace(/[^\d+]/g, "")}">${esc(businessInfo.phone)}</a></li>
<li>WhatsApp: <a href="https://wa.me/${businessInfo.whatsapp}">${esc(businessInfo.phone)}</a></li>
<li>${esc(t("footer.email"))}: <a href="mailto:${businessInfo.supportEmail}">${esc(businessInfo.supportEmail)}</a>, <a href="mailto:${businessInfo.bookingEmail}">${esc(businessInfo.bookingEmail)}</a></li>
<li>${esc(t("footer.place"))}: ${esc(businessInfo.location)}</li>
<li>${esc(t("hours.title"))}: ${esc(t("hours.allWeek"))} (${esc(t("hours.days"))})</li></ul></section>`;
    case "/before-you-rent":
      return `${hero(heroH1(t("vehicle.conditions"), t("home.ready")), t("booking.documentPrivacy"))}
<section><h2>${esc(t("home.deliveryTitle"))}</h2><p>${esc(t("vehicle.delivery"))}</p></section>
<section id="permit"><h2>${esc(t("booking.passport"))}</h2>${list(["booking.passport", "booking.licence", "vehicle.permit"].map((key) => esc(t(key))))}</section>
<section><h2>${esc(t("booking.duration"))}</h2>${list(["booking.durationRule", "vehicle.dayRule", "vehicle.fuelNotIncluded"].map((key) => esc(t(key, { hours: options.hold_hours }))))}</section>
<section><h2>${esc(t("info.inspect.title"))}</h2><p>${esc(t("info.inspect.intro"))}</p>${list([0, 1, 2, 3].map((index) => `<strong>${esc(t(`info.inspect.steps.${index}.title`))}</strong>: ${esc(t(`info.inspect.steps.${index}.text`))}`))}</section>`;
    case "/privacy":
      return `${hero(t("footer.privacy"))}${["who", "use", "retention", "rights"].map((key) => `<section><h2>${esc(t(`info.privacy.${key}Title`))}</h2><p>${esc(t(`info.privacy.${key}Body`, { company: BRAND, email: ` ${businessInfo.supportEmail}` }))}</p></section>`).join("")}`;
    case "/terms":
      return `${hero(t("footer.terms"))}${["bookings", "prices", "payments", "period", "drivers", "cancellations"].map((key) => `<section><h2>${esc(t(`info.terms.${key}Title`))}</h2><p>${esc(t(`info.terms.${key}Body`, { hours: options.hold_hours }))}</p></section>`).join("")}
<section><h2>${esc(t("info.terms.locationsTitle"))}</h2><p>${esc(t("info.terms.locationsBody", { feeText: ` ${t("info.terms.feeAt", { fee: usd(options.locations.find((item) => item.code === "OUTSIDE_ZONE").fee) })}` }))}</p></section>`;
    default:
      throw new Error(`No prerender body for ${pagePath}`);
  }
}

/* ------------------------------------------------------------ document */

const STYLE = `<style>
#root>.pr{font-family:Montserrat,system-ui,-apple-system,"Segoe UI",sans-serif;color:#071743;background:#fff;line-height:1.6;max-width:72rem;margin:0 auto;padding:1rem 1rem 3rem;overflow-wrap:anywhere}
.pr a{color:#0237A4}.pr ul,.pr ol{padding-left:1.25rem}.pr-head{display:flex;flex-wrap:wrap;gap:.75rem 2rem;align-items:center;padding:.5rem 0 1.5rem}
.pr-brand{font-weight:800;letter-spacing:.06em;text-decoration:none;color:#041F70!important}.pr-head ul,.pr-foot ul,.pr-crumbs ol{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.25rem 1.25rem;margin:0}
.pr-crumbs{font-size:.875rem}.pr-crumbs li+li::before{content:"/";margin-right:.75rem;color:#64748b}
.pr-hero{padding:1.5rem 0 2rem;border-bottom:1px solid #e2e8f0;margin-bottom:1.5rem}.pr-hero h1{font-size:clamp(2rem,6vw,3.5rem);line-height:1.05;margin:.25rem 0 1rem;color:#041F70}
.pr-home .pr-hero h1{font-size:.8rem;text-transform:uppercase;letter-spacing:.28em}.pr-tagline{font-size:clamp(2.2rem,7vw,4.5rem);font-weight:600;line-height:.95;margin:.5rem 0}
.pr-lead{font-size:1.15rem;color:#334155}.pr-btn{display:inline-block;background:#FD8003;color:#071743!important;font-weight:700;border-radius:999px;padding:.7rem 1.4rem;text-decoration:none}
.pr h2{font-size:1.6rem;line-height:1.2;margin:2rem 0 .75rem}.pr h3{font-size:1.15rem;margin:1.25rem 0 .25rem}.pr-cars{list-style:none;padding:0;display:grid;gap:1rem;grid-template-columns:repeat(auto-fill,minmax(16rem,1fr))}
.pr-cars li{border:1px solid #e2e8f0;border-radius:1rem;padding:1rem}.pr-cars h3{margin-top:0}.pr img{max-width:100%;height:auto;border-radius:1rem}
.pr-foot{margin-top:3rem;padding-top:1.5rem;border-top:1px solid #e2e8f0;font-size:.9rem}
</style>`;

function headTags({ siteUrl, pagePath, meta, image, schema, preload }) {
  const url = `${siteUrl}${pagePath}`;
  const ogImage = /^https?:/.test(image || "") ? image : `${siteUrl}${image || DEFAULT_OG_IMAGE}`;
  const graph = pageGraph({ siteUrl, path: pagePath, title: meta.title, description: meta.description, name: meta.name, image, extra: schema });
  return [
    `<title data-prerender>${esc(meta.title)}</title>`,
    `<meta data-prerender name="description" content="${esc(meta.description)}" />`,
    `<link data-prerender rel="canonical" href="${esc(url)}" />`,
    `<meta data-prerender name="robots" content="index, follow, max-image-preview:large" />`,
    `<meta data-prerender property="og:type" content="website" />`,
    `<meta data-prerender property="og:site_name" content="${BRAND}" />`,
    `<meta data-prerender property="og:locale" content="en_US" />`,
    `<meta data-prerender property="og:title" content="${esc(meta.title)}" />`,
    `<meta data-prerender property="og:description" content="${esc(meta.description)}" />`,
    `<meta data-prerender property="og:url" content="${esc(url)}" />`,
    `<meta data-prerender property="og:image" content="${esc(ogImage)}" />`,
    `<meta data-prerender name="twitter:card" content="summary_large_image" />`,
    `<meta data-prerender name="twitter:title" content="${esc(meta.title)}" />`,
    `<meta data-prerender name="twitter:description" content="${esc(meta.description)}" />`,
    `<meta data-prerender name="twitter:image" content="${esc(ogImage)}" />`,
    ...(preload ? [`<link data-prerender rel="preload" as="image" href="${esc(preload)}" fetchpriority="high" />`] : []),
    `<script data-prerender type="application/ld+json">${json(graph)}</script>`,
    STYLE,
  ].join("\n    ");
}

const SEO_BLOCK = /<!--\s*seo:start[\s\S]*?seo:end\s*-->/;
const BODY_SLOT = "<!-- prerender:body -->";

function fill(template, head, body) {
  if (!SEO_BLOCK.test(template) || !template.includes(BODY_SLOT)) {
    throw new Error("index.html is missing the <!-- seo:start --> ... <!-- seo:end --> block or the <!-- prerender:body --> slot");
  }
  return template.replace(SEO_BLOCK, () => head).replace(BODY_SLOT, () => body);
}

const shellHead = (title) => [
  `<title data-prerender>${esc(title)}</title>`,
  `<meta data-prerender name="robots" content="noindex, nofollow" />`,
].join("\n    ");

/** Every file to write, as { file, html } with paths relative to dist/. */
export function prerenderPages({ template, siteUrl, heroPoster }) {
  const base = resolveSiteUrl(siteUrl);
  const pages = [];
  const page = (pagePath, file, body, { image, schema = [], preload, variant = "" } = {}) => {
    const meta = metaForPath(pagePath);
    if (!meta) throw new Error(`No SEO metadata for ${pagePath}`);
    const head = headTags({ siteUrl: base, pagePath, meta, image, schema, preload });
    pages.push({ path: pagePath, file, html: fill(template, head, `<div class="pr${variant ? ` pr-${variant}` : ""}">${header()}<main>${body}</main>${footer()}</div>`) });
  };

  for (const { path: pagePath } of PUBLIC_PAGES) {
    if (pagePath === "/") {
      page("/", "index.html", homeBody(), { schema: [faqNode(faqs(options, t))], preload: heroPoster, variant: "home" });
    } else if (findLandingPage(pagePath)) {
      page(pagePath, `prerendered${pagePath}.html`, landingBody(pagePath), { schema: [faqNode(findLandingPage(pagePath, options).faqs)] });
    } else if (pagePath === "/fleet") {
      page(pagePath, "prerendered/fleet.html", fleetBody());
    } else {
      page(pagePath, `prerendered${pagePath}.html`, infoBody(pagePath));
    }
  }
  for (const vehicle of DEFAULT_VEHICLES) {
    page(`/fleet/${vehicle.slug}`, `prerendered/fleet/${vehicle.slug}.html`, vehicleBody(vehicle),
      { image: vehicle.images?.[0]?.url, schema: [vehicleNode(base, vehicle)] });
  }
  pages.push({ path: null, file: "app.html", html: fill(template, shellHead(BRAND), "") });
  pages.push({ path: null, file: "404.html", html: fill(template, shellHead(`${t("info.notFound.title")} | ${BRAND}`), "") });
  return pages;
}

/** Writes the pages into a built dist/ directory (called by the Vite plugin after the bundle is written). */
export function writePrerenderedPages(outDir, { siteUrl, heroPoster }) {
  const template = fs.readFileSync(path.join(outDir, "index.html"), "utf8");
  const pages = prerenderPages({ template, siteUrl, heroPoster });
  for (const { file, html } of pages) {
    const target = path.join(outDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, html, "utf8");
  }
  return pages;
}

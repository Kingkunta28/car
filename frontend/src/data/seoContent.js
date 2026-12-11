// Search metadata, landing-page copy and structured data for the public site.
//
// Plain JavaScript with no JSX and no browser APIs, so the React <Seo>
// component (src/lib/seo.jsx) and the build-time prerenderer
// (scripts/prerender.mjs) share it: the HTML Google downloads and the page
// React renders always carry the same title, description, canonical URL and
// JSON-LD.
//
// Every claim below comes from the vehicle catalogue, the booking options, or
// the FAQ and rental terms already published on the site. Prices are derived
// from the catalogue and options, never typed in. scripts/check-seo-files.mjs
// re-checks the factual claims against the data.
import { DEFAULT_BOOKING_OPTIONS, DEFAULT_VEHICLES } from "./vehicles.js";
import { businessInfo } from "./businessInfo.js";
import { PRODUCTION_SITE_URL, resolveSiteUrl } from "./sitePages.js";
import { usd } from "../lib/format.js";

export const BRAND = "Mambo Car Hire";
export const DEFAULT_OG_IMAGE = "/mambo-og-image.jpg";
export const LOGO_IMAGE = "/mambo-favicon.png";

/* ------------------------------------------------------------ Price facts */

/** "Compact SUV" -> "compact SUV", "Economy" -> "economy", "4x4" unchanged. */
const lowerCategory = (label) => label.split(" ").map((word) => (word === word.toUpperCase() ? word : word.toLowerCase())).join(" ");
const byPrice = (a, b) => Number(a.price_per_day) - Number(b.price_per_day);
const sortedFleet = [...DEFAULT_VEHICLES].sort(byPrice);
const extra = (options, code) => options?.extras?.find((item) => item.code === code);
const outsideZoneFee = (options) => options?.locations?.find((item) => item.code === "OUTSIDE_ZONE")?.fee;

export const fleetFacts = {
  count: DEFAULT_VEHICLES.length,
  cheapest: sortedFleet[0],
  minPrice: Number(sortedFleet[0].price_per_day),
  maxPrice: Number(sortedFleet[sortedFleet.length - 1].price_per_day),
  allAutomatic: DEFAULT_VEHICLES.every((vehicle) => vehicle.transmission === "AUTOMATIC"),
  allAirConditioned: DEFAULT_VEHICLES.every((vehicle) => vehicle.features.includes("Air conditioning")),
};

/** Prices quoted in copy, from the live booking options when given, else the bundled defaults. */
export function priceFacts(options = DEFAULT_BOOKING_OPTIONS) {
  const fallback = DEFAULT_BOOKING_OPTIONS;
  const permit = extra(options, "driving_permit") || extra(fallback, "driving_permit");
  const seat = extra(options, "baby_seat") || extra(fallback, "baby_seat");
  return {
    from: usd(fleetFacts.minPrice),
    zoneFee: usd(outsideZoneFee(options) ?? outsideZoneFee(fallback)),
    permit: usd(permit.price),
    seat: usd(seat.price),
    seatPerDay: seat.pricing_type === "PER_UNIT_PER_DAY",
  };
}

/* ------------------------------------------------------- Page metadata */

const FROM = usd(fleetFacts.minPrice);

/**
 * Title and description for each indexable page, by canonical path.
 * Titles name the brand once; descriptions stay within about 160 characters.
 */
export const PAGE_META = {
  "/": {
    // "Car rental agency" is the primary Google Business Profile category.
    title: `Car Rental Agency in Zanzibar | ${BRAND}`,
    description: `${BRAND} is a trusted car rental agency in Zanzibar offering self-drive economy cars, SUVs, and 4x4s with free airport delivery. Book online today.`,
    name: "Home",
  },
  "/fleet": {
    title: `Cars for Rent in Zanzibar: SUVs, 4x4s & Economy | ${BRAND}`,
    description: `Compare ${fleetFacts.count} rental cars in Zanzibar, from the ${FROM}/day ${fleetFacts.cheapest.name} to the Land Cruiser Prado. Automatic, daily USD prices and free airport delivery.`,
    name: "Our fleet",
  },
  "/book": {
    title: `Book a Rental Car in Zanzibar Online | ${BRAND}`,
    description: "Book your Zanzibar rental car in four steps: car and dates, pickup and return points, extras and your details. See the full price before you submit.",
    name: "Book a car",
  },
  "/transfer": {
    title: `Private Transfers in Zanzibar | ${BRAND}`,
    description: "Request a private transfer in Zanzibar. Tell us your pickup point, destination, date and number of passengers, and we confirm the price with you on WhatsApp.",
    name: "Private transfers",
  },
  "/before-you-rent": {
    title: `Before You Rent a Car in Zanzibar: Permit & Rules | ${BRAND}`,
    description: "What to know before renting a car in Zanzibar: the visitor driving permit, documents, delivery zones, fuel, how rental days are counted and checking the car.",
    name: "Before you rent",
  },
  "/about": {
    title: `About Us: Local Car Rental in Zanzibar | ${BRAND}`,
    description: `${BRAND} is a car rental company at Abeid Amani Karume International Airport, Zanzibar, offering self-drive cars, free airport handover and WhatsApp support.`,
    name: "About us",
  },
  "/contact": {
    title: `Contact ${BRAND} Zanzibar: WhatsApp, Phone & Email`,
    description: `Contact ${BRAND} in Zanzibar on WhatsApp or by phone on ${businessInfo.phoneInternational}, or email ${businessInfo.bookingEmail}. Our local team replies day and night.`,
    name: "Contact",
  },
  "/privacy": {
    title: `Privacy Policy | ${BRAND}`,
    description: `How ${BRAND} collects, uses and protects your personal information when you enquire about or book a rental car in Zanzibar.`,
    name: "Privacy policy",
  },
  "/terms": {
    title: `Rental Terms & Conditions | ${BRAND}`,
    description: `${BRAND} rental terms: bookings, USD prices and payment, rental days, pickup and return locations, drivers and permits, vehicle use and cancellations.`,
    name: "Terms & conditions",
  },
};

/** Vehicle detail pages (/fleet/:slug). */
export function vehicleMeta(vehicle) {
  const price = usd(vehicle.price_per_day);
  const model = [vehicle.year, vehicle.brand, vehicle.model].filter(Boolean).join(" ");
  return {
    title: `${vehicle.name} Hire in Zanzibar: ${price}/day | ${BRAND}`,
    description: `Hire the ${model} in Zanzibar for ${price} a day: ${lowerCategory(vehicle.category_display)}, ${vehicle.transmission_display.toLowerCase()}, ${vehicle.passenger_capacity} seats, ${vehicle.doors} doors. Free delivery at Zanzibar Airport and Stone Town.`,
    name: vehicle.name,
  };
}

/* ---------------------------------------------------------- Landing pages */

// Copy may contain inline links written as [anchor text](/path); the React
// page and the prerenderer both turn them into normal <a href> links.

export { LANDING_UPDATED } from "./sitePages.js";

const vehiclesWhere = (test) => sortedFleet.filter(test);
const cheapestPerCategory = () => {
  const seen = new Set();
  return sortedFleet.filter((vehicle) => !seen.has(vehicle.category) && seen.add(vehicle.category));
};

const DRIVE_TIMES = [
  { place: "Nungwi & Kendwa", time: "about 1 hr 15 min", note: "calm turquoise water and long beaches on the northern tip" },
  { place: "Paje & Jambiani", time: "about 1 hr", note: "kite-surfing lagoons and laid-back villages on the south-east coast" },
  { place: "Jozani Forest", time: "about 45 min", note: "home of the rare red colobus monkey and mangrove boardwalks" },
];

/**
 * The three search landing pages. Each answers a different question
 * (price, driving yourself, arriving by air) with its own copy, car
 * selection and FAQ, so none is a reworded copy of another.
 */
export function landingPages(options = DEFAULT_BOOKING_OPTIONS) {
  const p = priceFacts(options);
  const seatRule = p.seatPerDay ? "per seat, per day" : "per seat";
  const cheap = vehiclesWhere((vehicle) => Number(vehicle.price_per_day) <= 30);
  const cheapest = sortedFleet[0];
  const nextCheapest = cheapestPerCategory().slice(1, 3);

  return [
    {
      path: "/cheap-car-rental-zanzibar",
      title: `Cheap Car Rental in Zanzibar from ${p.from}/day | ${BRAND}`,
      description: `Affordable car hire in Zanzibar with clear USD prices: economy cars and compact SUVs from ${p.from} a day, free airport and Stone Town handover, and no online prepayment.`,
      name: "Cheap car rental in Zanzibar",
      eyebrow: "Affordable car hire Zanzibar",
      heading: "Cheap car rental in Zanzibar",
      accent: `from ${p.from} a day.`,
      lead: "Our lowest daily rates, the full price before you book and free handover at Zanzibar Airport and in Stone Town. There is no online prepayment: you pay locally when you collect the car.",
      vehicles: {
        heading: "Our most affordable rental cars",
        intro: `The lowest-priced cars in our fleet, all automatic with air conditioning. Prices are per day in US dollars.`,
        list: cheap,
      },
      sections: [
        {
          heading: "What the daily price includes",
          paragraphs: [
            "Each car has one daily rate in US dollars. Your rental price is that rate multiplied by the number of rental days, and each started 24-hour period counts as one day: pickup at 10:00 on Monday and return at 10:00 on Thursday is 3 days.",
            `Collection and return at Zanzibar Airport and in Zanzibar Town (Stone Town area) are free. For a hotel outside the free zone, each leg that is outside the zone costs ${p.zoneFee}, so you only pay for the leg you need.`,
            `Fuel is not included. Extras are optional and priced individually: baby seats cost ${p.seat} ${seatRule}, and we can arrange the Zanzibar driving permit for ${p.permit} per driver. Every item appears in your booking summary before you submit.`,
          ],
        },
        {
          heading: "How to keep your Zanzibar car hire affordable",
          list: [
            `Choose the smallest car that fits your group and luggage. The ${cheapest.name} at ${usd(cheapest.price_per_day)} a day suits up to ${cheapest.passenger_capacity} people on Stone Town and main-road trips.`,
            "Collect and return the car at Zanzibar Airport or in Stone Town, where handover is free.",
            "Return at the same time of day you collected the car. Each started 24-hour period is a rental day, so a late return can add a day.",
            "Add only the extras you need. Each one is listed with its own price before you book.",
            "Fill up before long drives to the coasts. Fuel stations are easiest to find around Stone Town.",
          ],
        },
        {
          heading: "Booking a cheap rental car with Mambo",
          paragraphs: [
            "[Book online](/book) in four short steps (car and dates, pickup and return points, extras and your details) or message us on WhatsApp. Your booking gets a reference straight away and our team then confirms the details with you.",
            "Want more room or a 4x4 for the east-coast tracks? [Compare every car in our fleet](/fleet) with its daily price, or read [what to know before you rent](/before-you-rent).",
          ],
        },
      ],
      faqs: [
        {
          q: "What is the cheapest car to rent in Zanzibar with Mambo Car Hire?",
          a: `The ${cheapest.name}, an automatic ${lowerCategory(cheapest.category_display)} car for up to ${cheapest.passenger_capacity} passengers, at ${usd(cheapest.price_per_day)} a day. Next come the ${nextCheapest.map((vehicle) => `${vehicle.name} (${lowerCategory(vehicle.category_display)}, ${usd(vehicle.price_per_day)} a day)`).join(" and the ")}.`,
        },
        {
          q: "Do I pay anything on top of the daily rate?",
          a: `Only what you choose: a delivery fee of ${p.zoneFee} per leg outside the free zone, and any extras such as baby seats or the driving permit. Fuel is not included. Your booking summary lists every item before you submit.`,
        },
        {
          q: "Do I need to pay online when I book?",
          a: "No. You don't pay online. You pay locally when you arrive or collect the car, and we issue a receipt for each payment we record.",
        },
        {
          q: "Is airport delivery included in the price?",
          a: "Yes. Handover at Abeid Amani Karume International Airport and in Zanzibar Town (Stone Town area) is free, for both pickup and return.",
        },
      ],
      related: [
        { to: "/self-drive-car-rental-zanzibar", label: "Self-drive car rental in Zanzibar" },
        { to: "/airport-car-rental-zanzibar", label: "Zanzibar Airport car rental" },
        { to: "/fleet", label: "All cars for rent in Zanzibar" },
        { to: "/before-you-rent", label: "Before you rent: permit, fuel and rules" },
      ],
    },
    {
      path: "/self-drive-car-rental-zanzibar",
      title: `Self-Drive Car Rental in Zanzibar | ${BRAND}`,
      description: "Explore Zanzibar at your own pace with a self-drive rental car: automatic cars, help with your Zanzibar driving permit and WhatsApp support day and night.",
      name: "Self-drive car rental in Zanzibar",
      eyebrow: "Self-drive car hire",
      heading: "Self-drive car rental in Zanzibar",
      accent: "at your own pace.",
      lead: "Rent an automatic car, collect it at the airport or in Stone Town and explore Unguja on your own schedule, with help arranging your Zanzibar driving permit and WhatsApp support day and night.",
      vehicles: {
        heading: "Popular cars for exploring the island",
        intro: "A few favourites with our self-drive customers. Every car can be collected at the airport or in Stone Town.",
        list: vehiclesWhere((vehicle) => vehicle.is_featured),
      },
      sections: [
        {
          heading: "Why self-drive in Zanzibar",
          paragraphs: [
            "Unguja, Zanzibar's main island, is about 85 km from tip to tail, so most beaches and sights are within a comfortable day's drive of Stone Town. With your own car you decide when to leave for the beach, how long to stay and where to stop on the way.",
          ],
          list: DRIVE_TIMES.map((item) => `${item.place}: ${item.time} from Stone Town, with ${item.note}.`),
        },
        {
          heading: "Your Zanzibar driving permit",
          paragraphs: [
            `Visitors driving in Zanzibar need a local driving permit in addition to their own driving licence. We can arrange it for ${p.permit} per driver: choose the number of drivers in the extras step when you book, and our team arranges the documents with you after booking.`,
            "Approval is decided by the issuing authority and is not guaranteed. Every driver must carry a valid driving licence and the permit. Read the [full guide to renting a car in Zanzibar](/before-you-rent) for the details.",
          ],
        },
        {
          heading: "Driving in Zanzibar: what to expect",
          list: [
            "Traffic drives on the left, as in the UK and Kenya. Every car in our current fleet has an automatic gearbox, which makes adjusting easier.",
            "Drive within the island's speed limits, and never under the influence of alcohol or drugs.",
            "Fuel is not included. Fill up before long drives to the coasts; stations are easiest to find around Stone Town.",
            "At handover, look for existing damage, photograph any scratches or dents and confirm the fuel type before you refuel.",
            "Report any accident, damage or breakdown to us straight away. We answer on WhatsApp day and night.",
          ],
        },
        {
          heading: "Choosing a car for self-drive",
          paragraphs: [
            `For Stone Town and the main roads an economy car such as the ${cheapest.name} is enough. For sandy tracks on the east coast, a 4x4 such as the Suzuki Escudo or Toyota Land Cruiser Prado gives you more ground clearance. Families and groups can choose the six-seat Toyota Alphard. [See all cars for rent in Zanzibar](/fleet).`,
          ],
        },
      ],
      faqs: [
        {
          q: "Can tourists drive in Zanzibar?",
          a: `Yes. Visitors can drive with their own valid driving licence plus a Zanzibar driving permit. We can arrange the permit for ${p.permit} per driver; approval is decided by the issuing authority.`,
        },
        {
          q: "Which side of the road do you drive on in Zanzibar?",
          a: "On the left, as in the UK and Kenya. All of our current cars are automatic, so you can concentrate on the road.",
        },
        {
          q: "Can more than one person drive the car?",
          a: "Yes. Book a permit for each driver in the extras step. Every driver must carry a valid licence and the permit.",
        },
        {
          q: "What if I need help during my trip?",
          a: "Message us on WhatsApp day or night for directions, fuel, a breakdown or anything else you need.",
        },
        {
          q: "Can I book a transfer instead of driving for part of my trip?",
          a: "Yes. Request a private transfer with your pickup point, destination, date and number of passengers, and we confirm the price with you on WhatsApp.",
        },
      ],
      related: [
        { to: "/airport-car-rental-zanzibar", label: "Pick up your car at Zanzibar Airport" },
        { to: "/cheap-car-rental-zanzibar", label: "Cheap car rental in Zanzibar" },
        { to: "/transfer", label: "Private transfers in Zanzibar" },
        { to: "/book", label: "Book a self-drive car" },
      ],
    },
    {
      path: "/airport-car-rental-zanzibar",
      title: `Zanzibar Airport Car Rental, Free Delivery | ${BRAND}`,
      description: "Pick up your rental car at Abeid Amani Karume International Airport (ZNZ) at no extra cost. We meet you in arrivals with a name sign and plan around your flight.",
      name: "Zanzibar Airport car rental",
      eyebrow: "Zanzibar Airport car rental",
      heading: "Car rental at Zanzibar Airport,",
      accent: "waiting at arrivals.",
      lead: "Collect your rental car at Abeid Amani Karume International Airport (ZNZ) at no extra cost. We meet you in the arrivals hall with a name sign and plan around your flight.",
      vehicles: {
        heading: "Cars you can collect at the airport",
        intro: "One car from each category in our fleet, from economy to minivan. Every car in the fleet can be collected at the airport.",
        list: cheapestPerCategory(),
      },
      sections: [
        {
          heading: "How airport pickup works",
          ordered: [
            "Book online and choose Zanzibar Airport as your pickup point. Adding your airline, flight number and arrival time is optional, but it lets us plan around your arrival and track delays.",
            "Our team contacts you to confirm the details of your booking.",
            "When you land, a member of our team meets you in the arrivals hall with a name sign and hands over the car.",
            "Check the car with us, pay locally when you collect it, and drive away.",
          ],
        },
        {
          heading: "Returning the car when you fly home",
          paragraphs: [
            "We meet you at the departures drop-off at the agreed time. Airport return is free, like airport pickup. Late returns may be charged as additional rental days, so allow time for traffic.",
            `You can also collect at the airport and return in Stone Town, which is free, or at a hotel outside the free zone, which costs ${p.zoneFee} for that leg.`,
          ],
        },
        {
          heading: "Car hire near Zanzibar Airport: driving times",
          paragraphs: [
            "The airport is just outside Zanzibar Town (Stone Town), so you can be on the road to the coast soon after landing. From Stone Town:",
          ],
          list: DRIVE_TIMES.map((item) => `${item.place}: ${item.time}.`),
        },
        {
          heading: "Before you fly",
          list: [
            "Bring your passport and a valid driving licence for each driver.",
            `Book a Zanzibar driving permit for each driver (${p.permit} per driver); approval is decided by the issuing authority.`,
            "Add your flight number when you book so we can track delays.",
            `Travelling with children? Add baby seats in the booking form (${p.seat} ${seatRule}).`,
          ],
        },
      ],
      faqs: [
        {
          q: "Is there a fee for airport pickup or return?",
          a: "No. Handover at Abeid Amani Karume International Airport is free for both pickup and return.",
        },
        {
          q: "Where do we meet at the airport?",
          a: "In the arrivals hall at Abeid Amani Karume International Airport. A member of our team waits with a name sign.",
        },
        {
          q: "What if my flight is delayed?",
          a: "Add your flight number when you book. We use it to plan around your arrival and track delays, and you can reach us on WhatsApp at any time.",
        },
        {
          q: "Can I return the car somewhere else?",
          a: `Yes. Return in Zanzibar Town (Stone Town area) is free; a hotel outside the free zone costs ${p.zoneFee} for that leg.`,
        },
        {
          q: "I don't need a car straight away. Can you take me from the airport?",
          a: "You can request a private transfer from the airport. Send your destination, date and number of passengers, and we confirm the price on WhatsApp.",
        },
      ],
      related: [
        { to: "/self-drive-car-rental-zanzibar", label: "Self-drive car rental in Zanzibar" },
        { to: "/cheap-car-rental-zanzibar", label: "Affordable car hire in Zanzibar" },
        { to: "/transfer", label: "Airport and island transfers" },
        { to: "/contact", label: "Contact our Zanzibar team" },
      ],
    },
  ];
}

export const LANDING_PATHS = landingPages().map((page) => page.path);
export const findLandingPage = (path, options) => landingPages(options).find((page) => page.path === path);

/** Title and description for any indexable path, including landing and vehicle pages. */
export function metaForPath(path) {
  if (PAGE_META[path]) return PAGE_META[path];
  const landing = findLandingPage(path);
  if (landing) return { title: landing.title, description: landing.description, name: landing.name };
  const slug = path.startsWith("/fleet/") ? path.slice("/fleet/".length) : null;
  const vehicle = slug && DEFAULT_VEHICLES.find((item) => item.slug === slug);
  return vehicle ? vehicleMeta(vehicle) : null;
}

/* ------------------------------------------------------- Structured data */

const absolute = (siteUrl, value) => (/^https?:\/\//.test(value) ? value : `${siteUrl}${value}`);

/**
 * The business itself, the one AutoRental node on every page. Only verified
 * details: the opening hours match the Google Business Profile (open 24 hours,
 * every day); no ratings, reviews or social profiles are on record.
 */
export function businessNode(siteUrl) {
  const base = resolveSiteUrl(siteUrl);
  return {
    "@type": "AutoRental",
    "@id": `${base}/#business`,
    name: BRAND,
    description: "Car rental agency in Zanzibar, Tanzania, renting self-drive economy cars, SUVs and 4x4s.",
    url: `${base}/`,
    telephone: businessInfo.phoneInternational,
    email: businessInfo.bookingEmail,
    logo: absolute(base, LOGO_IMAGE),
    image: absolute(base, DEFAULT_OG_IMAGE),
    address: {
      "@type": "PostalAddress",
      streetAddress: "Abeid Amani Karume International Airport",
      addressLocality: "Zanzibar",
      addressCountry: "TZ",
    },
    hasMap: `https://maps.google.com/?q=${encodeURIComponent(businessInfo.mapsQuery)}`,
    areaServed: { "@type": "Place", name: "Zanzibar (Unguja), Tanzania" },
    openingHoursSpecification: [{
      "@type": "OpeningHoursSpecification",
      dayOfWeek: [...businessInfo.openingHours.days],
      opens: businessInfo.openingHours.opens,
      closes: businessInfo.openingHours.closes,
    }],
    currenciesAccepted: "USD",
    priceRange: `${usd(fleetFacts.minPrice)}–${usd(fleetFacts.maxPrice)} per day`,
  };
}

function websiteNode(base) {
  return { "@type": "WebSite", "@id": `${base}/#website`, url: `${base}/`, name: BRAND, inLanguage: "en", publisher: { "@id": `${base}/#business` } };
}

/** Breadcrumb trail for a path: Home > [Fleet >] page. */
export function breadcrumbsFor(path, name) {
  if (path === "/") return [];
  const trail = [{ name: "Home", path: "/" }];
  if (path.startsWith("/fleet/")) trail.push({ name: PAGE_META["/fleet"].name, path: "/fleet" });
  trail.push({ name, path });
  return trail;
}

export const faqNode = (faqs) => ({
  "@type": "FAQPage",
  mainEntity: faqs.map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: stripLinks(item.a) } })),
});

/** A rental car offered at a daily price. */
export function vehicleNode(siteUrl, vehicle) {
  const base = resolveSiteUrl(siteUrl);
  const url = `${base}/fleet/${vehicle.slug}`;
  const properties = [
    ["Category", vehicle.category_display],
    ["Transmission", vehicle.transmission_display],
    ["Fuel", vehicle.fuel_type_display],
    ["Seats", vehicle.passenger_capacity],
    ["Doors", vehicle.doors],
    ["Luggage (bags)", vehicle.luggage_capacity],
  ];
  return {
    "@type": "Product",
    "@id": `${url}#vehicle`,
    name: `${vehicle.name} rental in Zanzibar`,
    description: vehicle.description,
    image: (vehicle.images || []).map((image) => absolute(base, image.url)),
    brand: { "@type": "Brand", name: vehicle.brand },
    model: vehicle.model,
    category: `Car rental / ${vehicle.category_display}`,
    additionalProperty: properties.map(([name, value]) => ({ "@type": "PropertyValue", name, value })),
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "USD",
      price: Number(vehicle.price_per_day).toFixed(2),
      priceSpecification: { "@type": "UnitPriceSpecification", price: Number(vehicle.price_per_day).toFixed(2), priceCurrency: "USD", unitCode: "DAY", referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode: "DAY" } },
      availability: "https://schema.org/InStock",
      seller: { "@id": `${base}/#business` },
    },
  };
}

/**
 * One JSON-LD @graph per indexable page: the business, the website, the page
 * itself, its breadcrumb trail and any page-specific nodes (FAQ, vehicle).
 */
export function pageGraph({ siteUrl = PRODUCTION_SITE_URL, path, title, description, name, image, extra = [] }) {
  const base = resolveSiteUrl(siteUrl);
  const url = `${base}${path}`;
  const crumbs = breadcrumbsFor(path, name || title);
  const nodes = [
    businessNode(base),
    websiteNode(base),
    {
      "@type": "WebPage",
      "@id": `${url}#webpage`,
      url,
      name: title,
      description,
      inLanguage: "en",
      isPartOf: { "@id": `${base}/#website` },
      about: { "@id": `${base}/#business` },
      primaryImageOfPage: { "@type": "ImageObject", url: absolute(base, image || DEFAULT_OG_IMAGE) },
      ...(crumbs.length ? { breadcrumb: { "@id": `${url}#breadcrumb` } } : {}),
    },
  ];
  if (crumbs.length) {
    nodes.push({
      "@type": "BreadcrumbList",
      "@id": `${url}#breadcrumb`,
      itemListElement: crumbs.map((crumb, index) => ({ "@type": "ListItem", position: index + 1, name: crumb.name, item: `${base}${crumb.path}` })),
    });
  }
  return { "@context": "https://schema.org", "@graph": [...nodes, ...extra] };
}

/* ---------------------------------------------------------- Inline links */

const LINK = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;

/** Split "text [anchor](/path) text" into strings and { text, to } parts. */
export function splitLinks(text) {
  const parts = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > last) parts.push(text.slice(last, match.index));
    parts.push({ text: match[1], to: match[2] });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return parts;
}

export const stripLinks = (text) => text.replace(LINK, "$1");

/** Fixed labels on the landing pages (the pages are written in English). */
export const LANDING_LABELS = {
  breadcrumb: "Breadcrumb",
  home: "Home",
  book: "Book your car",
  whatsapp: "Ask us on WhatsApp",
  whatsappMessage: "Hello Mambo Car Hire! I would like to ask about renting a car.",
  faq: "Frequently asked questions",
  related: "More about car rental in Zanzibar",
  ctaTitle: "Ready to explore Zanzibar?",
  ctaText: "Book online in a few minutes, or message our team on WhatsApp.",
};

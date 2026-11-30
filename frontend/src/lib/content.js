import { usd } from "./format.js";

// Prices are never hard-coded: they are read from the booking-options API.
export function priceOf(options, code) {
  return options?.extras?.find((e) => e.code === code)?.price;
}
export function zoneFee(options) {
  return options?.locations?.find((l) => l.code === "OUTSIDE_ZONE")?.fee;
}
const p = (v, fallback = "a small fee") => (v != null ? usd(v) : fallback);

/** Unit price for an extra at a quantity (baby seats stay at the configured per-seat price). */
export function unitPrice(extra, qty) {
  if (extra?.code !== "baby_seat" && extra?.bulk_min_quantity && extra.bulk_unit_price != null && qty >= extra.bulk_min_quantity) return Number(extra.bulk_unit_price);
  return Number(extra?.price || 0);
}

const SEAT_PRICING_EN = {
  PER_BOOKING: "per booking",
  PER_UNIT: "per seat, for the whole rental",
  PER_DAY: "per day",
  PER_UNIT_PER_DAY: "per seat, per day",
};

/** True when an extra is charged for every rental day. */
export const isPerDay = (pricingType) => pricingType === "PER_DAY" || pricingType === "PER_UNIT_PER_DAY";

/**
 * "$5.00 per seat, per day" — follows the configured price and pricing type,
 * so the copy can never contradict the calculation. Pass `t` to localise.
 */
export function babySeatText(options, t) {
  const e = options?.extras?.find((x) => x.code === "baby_seat");
  if (!e) return t ? t("booking.seatAsk", { defaultValue: "Ask us for details" }) : "Ask us for details";
  const fallback = SEAT_PRICING_EN[e.pricing_type] || "";
  const rule = t ? t(`booking.seatPricing.${e.pricing_type}`, { defaultValue: fallback }) : fallback;
  return `${usd(e.price)} ${rule}`.trim();
}

/** "1 × $5.00 × 3 days = $15.00" for per-day extras, "2 × $25.00 = $50.00" otherwise. */
export function extraMath(line, days, t) {
  const perDay = isPerDay(line.pricing_type);
  const span = perDay ? ` × ${t("booking.durationDays", { count: days })}` : "";
  const base = line.pricing_type === "PER_DAY" ? usd(line.unit_price) : `${line.quantity} × ${usd(line.unit_price)}`;
  return `${base}${span} = ${usd(line.total)}`;
}

/** FAQ question keys per category (text lives in the locale files under `faq`). */
const FAQ_LAYOUT = [
  ["booking", ["howToBook", "afterSubmit", "changeCancel"]],
  ["prices", ["priceCalc", "fuel", "pay"]],
  ["permit", ["permitNeeded", "permitDocs", "multipleDrivers"]],
  ["pickup", ["airport", "otherLocations", "flight", "returnCar"]],
  ["rental", ["rentalDay", "extend", "inspect"]],
  ["services", ["packages", "babySeats"]],
  ["driving", ["leftSide"]],
  ["support", ["duringTrip", "beforeBooking"]],
];

/**
 * FAQ grouped by topic, in the active language. Every answer describes rules
 * the booking system and the published terms already implement; prices are
 * read from the booking-options API, never hard-coded.
 */
export function faqCategories(options, t) {
  const seat = options?.extras?.find((x) => x.code === "baby_seat");
  const permitPrice = priceOf(options, "driving_permit");
  const packageNames = (options?.packages || []).map((pkg) =>
    t(`booking.packages.names.${pkg.code}.name`, { defaultValue: pkg.name }));
  const fee = (value) => (value != null ? usd(value) : t("faq.smallFee"));
  const vars = {
    permitPrice: fee(permitPrice),
    twoDrivers: permitPrice != null ? usd(Number(permitPrice) * 2) : "",
    zoneFee: fee(zoneFee(options)),
    packageList: packageNames.join(", "),
    seatText: seat ? babySeatText(options, t) : "",
    seatExample: seat ? usd(Number(seat.price) * (isPerDay(seat.pricing_type) ? 3 : 1)) : "",
    seatMax: seat?.max_quantity ?? "",
  };
  // Some answers have a variant for when the price or list they quote is unavailable.
  const answerKey = {
    multipleDrivers: permitPrice != null ? "a" : "aNoPrice",
    packages: packageNames.length ? "a" : "aNoList",
    babySeats: seat ? "a" : "aAsk",
  };
  return FAQ_LAYOUT.map(([id, keys]) => ({
    id,
    title: t(`faq.categories.${id}`),
    items: keys.map((key) => ({
      q: t(`faq.items.${key}.q`),
      a: t(`faq.items.${key}.${answerKey[key] || "a"}`, vars),
    })),
  }));
}

/** Flat list of every question (used for the FAQPage structured data). */
export function faqs(options, t) {
  return faqCategories(options, t).flatMap((category) => category.items);
}

export const HOW_IT_WORKS = [
  { title: "Choose your car", text: "Browse the fleet and pick a car that suits your group, luggage and itinerary." },
  { title: "Book in minutes", text: "Tell us your dates, where to meet you, and any extras. See the full price before you submit." },
  { title: "Get your invoice", text: "Your invoice and booking details arrive by email after you submit." },
  { title: "Drive Zanzibar", text: "Meet us at the airport, in Stone Town or at your hotel — and enjoy the island at your own pace." },
];

export const DESTINATIONS = [
  { name: "Stone Town", time: "Free zone", text: "Narrow streets, spice markets and sunset at Forodhani Gardens." },
  { name: "Nungwi & Kendwa", time: "≈ 1 hr 15 from town", text: "Calm turquoise water and long beaches on the northern tip." },
  { name: "Paje & Jambiani", time: "≈ 1 hr from town", text: "Kite-surfing lagoons and laid-back villages on the south-east coast." },
  { name: "Jozani Forest", time: "≈ 45 min from town", text: "Home of the rare red colobus monkey and mangrove boardwalks." },
];

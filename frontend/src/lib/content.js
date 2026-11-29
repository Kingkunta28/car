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

export function faqs(options) {
  const seat = options?.extras?.find((x) => x.code === "baby_seat");
  return [
    {
      q: "Can you deliver the car to Zanzibar Airport?",
      a: `Yes — and it's free. We meet you in the arrivals hall at Abeid Amani Karume International Airport with a name sign, and when you leave we meet you at the departures drop-off. Add your flight details when you book and we'll plan around your arrival time.`,
    },
    {
      q: "Where else can I collect and return the car?",
      a: `Zanzibar Airport and Zanzibar Town (Stone Town area) are free. Anywhere outside the free zone — such as Nungwi, Kendwa, Matemwe, Pongwe, Paje, Jambiani, Bwejuu, Michamvi or Kizimkazi — costs ${p(zoneFee(options))} each way. Pickup and return are charged separately, so you only pay for the leg that's outside the zone.`,
    },
    {
      q: "Do I need a special permit to drive in Zanzibar?",
      a: `Visitors driving in Zanzibar need a local driving permit in addition to their own licence. We can arrange it for you for ${p(priceOf(options, "driving_permit"))} — just upload a copy of your passport and driving licence securely when you book. We assist with the application, but approval is decided by the issuing authority.`,
    },
    {
      q: "Do you have child seats?",
      a: seat
        ? `Yes. Baby and child seats cost ${babySeatText(options)} — for example, one seat for 3 days is ${usd(Number(seat.price) * (isPerDay(seat.pricing_type) ? 3 : 1))}. Choose how many you need in the booking form and the total appears in your price summary.`
        : "Yes — ask us for details when you book.",
    },
    {
      q: "Is fuel included?",
      a: "Prices are per day and fuel is not included. Fuel stations are easy to find around Stone Town — fill up before long drives to the coasts.",
    },
    {
      q: "How do I pay?",
      a: "You do not pay online. Pay locally when you arrive or pick up the vehicle. Your booking request is reviewed separately, and the booking stays unpaid until our team records the money received. We issue a receipt for each recorded payment.",
    },
    {
      q: "What happens after I book?",
      a: "We record your booking and email your invoice and booking reference. You can use the private link in the email to view your booking details.",
    },
    {
      q: "How can I reach you during my trip?",
      a: "Message us on WhatsApp day or night — we offer 24/7 support for directions, fuel, breakdowns or anything else you need.",
    },
    {
      q: "Which side of the road do you drive on?",
      a: "Zanzibar drives on the left, like the UK and Kenya. Most of our vehicles are automatic, which makes adjusting easy.",
    },
  ];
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

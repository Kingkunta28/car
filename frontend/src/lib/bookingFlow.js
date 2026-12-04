// State, validation and API mapping for the four-step booking form:
//   0 Car & Dates · 1 Locations · 2 Extras · 3 Your Details
// Pure functions only (no React, no storage) so they can be tested in Node.
import { rentalDays, todayISO } from "./format.js";
import { effectiveReturn, emptyLeg, legErrors, legFields, spotFromLocationType } from "./bookingLocations.js";
import { vehicleSnapshot } from "../data/vehicles.js";

export const STEP_COUNT = 4;
export const STEPS = { CAR: 0, LOCATIONS: 1, EXTRAS: 2, DETAILS: 3 };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Mirrors the phone rule in both backends (CustomerInputSerializer.phone / BookingService::validate).
const PHONE_RE = /^\+?[0-9 ()-]{7,25}$/;
// Mirrors FlightInputSerializer.flight_number.
const FLIGHT_RE = /^[A-Za-z0-9 -]{0,20}$/;

export function initialState(params = new URLSearchParams()) {
  const pickupSpot = spotFromLocationType(params.get("pickup_type"));
  return {
    vehicle: params.get("vehicle") || "",
    pickup_date: params.get("pickup_date") || "", pickup_time: "10:00",
    return_date: params.get("return_date") || "", return_time: "10:00",
    pickup: { ...emptyLeg(), spot: pickupSpot },
    ret: emptyLeg(),
    sameReturn: true,
    flight_number: "",
    extras: params.get("permit") === "1" ? { driving_permit: 1 } : {},
    customer: { full_name: "", phone: "", email: "" },
  };
}

/** Merge a saved draft over the defaults; URL parameters (from other pages) win. */
export function mergeDraft(draft, params = new URLSearchParams()) {
  const base = initialState(params);
  if (!draft || typeof draft !== "object") return base;
  const obj = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
  const str = (value, fallback) => (typeof value === "string" ? value : fallback);
  const leg = (value, fallback) => ({ spot: str(obj(value).spot, fallback.spot), detail: str(obj(value).detail, fallback.detail) });
  const customer = obj(draft.customer);
  const extras = Object.fromEntries(Object.entries(obj(draft.extras))
    .filter(([, q]) => Number.isInteger(q) && q > 0));
  const merged = {
    ...base,
    vehicle: str(draft.vehicle, base.vehicle),
    pickup_date: str(draft.pickup_date, base.pickup_date), pickup_time: str(draft.pickup_time, base.pickup_time) || base.pickup_time,
    return_date: str(draft.return_date, base.return_date), return_time: str(draft.return_time, base.return_time) || base.return_time,
    pickup: leg(draft.pickup, base.pickup),
    ret: leg(draft.ret, base.ret),
    sameReturn: draft.sameReturn !== false,
    flight_number: str(draft.flight_number, ""),
    extras,
    customer: {
      full_name: str(customer.full_name, ""), phone: str(customer.phone, ""), email: str(customer.email, ""),
    },
  };
  for (const key of ["vehicle", "pickup_date", "return_date"]) if (params.get(key)) merged[key] = params.get(key);
  if (params.get("pickup_type")) merged.pickup = { ...merged.pickup, spot: base.pickup.spot };
  if (params.get("permit") === "1" && !merged.extras.driving_permit) merged.extras = { ...merged.extras, driving_permit: 1 };
  return merged;
}

/** Errors for the car and the rental window (step 0). */
function carAndDatesErrors(s, { options, vehicle, price, t, now }) {
  const e = {};
  if (!s.vehicle || !vehicle) e.vehicle = t("booking.validation.vehicle");
  else if (price?.error) e.vehicle = t("booking.priceConfigError");
  if (!s.pickup_date) e.pickup_date = t("booking.validation.pickupDate");
  else if (s.pickup_date < todayISO()) e.pickup_date = t("booking.validation.pickupPast");
  if (!s.pickup_time) e.pickup_time = t("booking.validation.pickupDate");
  if (!s.return_date) e.return_date = t("booking.validation.returnDate");
  if (!s.return_time) e.return_time = t("booking.validation.returnDate");
  if (!e.pickup_date && s.pickup_date && s.pickup_time) {
    // Both backends check the lead time in Zanzibar time (EAT, UTC+3, no DST).
    const lead = Math.max(0, Number(options?.min_lead_hours) || 0);
    const pickupAt = Date.parse(`${s.pickup_date}T${s.pickup_time.slice(0, 5)}:00+03:00`);
    if (Number.isFinite(pickupAt) && pickupAt < (now ?? Date.now()) + lead * 3_600_000) {
      e.pickup_date = lead ? t("booking.flow.leadTime", { count: lead }) : t("booking.validation.pickupPast");
    }
  }
  if (s.pickup_date && s.return_date && s.pickup_time && s.return_time) {
    const days = rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time);
    const maxDays = Number(options?.max_rental_days) || 30;
    if (days < 1) e.return_date = t("booking.validation.returnAfterPickup");
    else if (days > maxDays) e.return_date = t("booking.flow.tooLong", { days: maxDays });
  }
  return e;
}

export function validateStep(step, s, ctx) {
  const { options, t } = ctx;
  const e = {};
  if (step === STEPS.CAR) Object.assign(e, carAndDatesErrors(s, ctx));
  if (step === STEPS.LOCATIONS) {
    Object.assign(e, legErrors(s.pickup, "pickup", t));
    if (!s.sameReturn) Object.assign(e, legErrors(s.ret, "return", t));
    if (s.pickup.spot === "AIRPORT" && !FLIGHT_RE.test((s.flight_number || "").trim())) {
      e.flight_number = t("booking.flow.flightInvalid");
    }
  }
  if (step === STEPS.EXTRAS) {
    for (const [code, qty] of Object.entries(s.extras)) {
      const extra = options?.extras?.find((x) => x.code === code);
      if (qty > 0 && !extra) e.extras = t("booking.flow.extraUnavailable");
      else if (extra && qty > (extra.max_quantity || qty)) e.extras = t("booking.flow.extraTooMany", { count: extra.max_quantity });
    }
  }
  if (step === STEPS.DETAILS) {
    if ((s.customer.full_name || "").trim().length < 2) e["customer.full_name"] = t("booking.validation.fullName");
    if (!PHONE_RE.test((s.customer.phone || "").trim())) e["customer.phone"] = t("booking.validation.phone");
    if (!EMAIL_RE.test((s.customer.email || "").trim())) e["customer.email"] = t("booking.validation.email");
  }
  return e;
}

/** The step where a server-side field error is fixed. */
export function fieldStep(key) {
  if (key.startsWith("customer") || key.startsWith("payment") || key === "accept_terms") return STEPS.DETAILS;
  if (/^(vehicle|daily_rate|total_amount|pickup_date|pickup_time|return_date|return_time)/.test(key)) return STEPS.CAR;
  if (/^(pickup_|return_|flight)/.test(key)) return STEPS.LOCATIONS;
  if (/^(extras|package)/.test(key)) return STEPS.EXTRAS;
  return STEPS.DETAILS;
}

/** Rename a server field to the form's error key (location type → spot cards, area → the one address field). */
export function formErrorKey(key, sameReturn) {
  let k = key.replace(/^(\w+)\.0$/, "$1").replace(/^(pickup|return)_type$/, "$1_spot")
    .replace(/^(pickup|return)_area$/, "$1_address").replace(/^flight\.flight_number$/, "flight_number");
  if (sameReturn) k = k.replace(/^return_(spot|address)$/, "pickup_$1");
  return k;
}

/**
 * The request body for POST /bookings/. Only the three customer details are
 * collected; documents for the driving permit are arranged after booking.
 * Clicking CONFIRM BOOKING next to the terms link is the guest's acceptance.
 */
export function toPayload(s, { vehicle, totalAmount, submissionKey, language = "en" }) {
  const pickup = legFields(s.pickup);
  const ret = legFields(effectiveReturn(s));
  const trim = (value) => (value || "").trim();
  const flightNumber = trim(s.flight_number).toUpperCase();
  return {
    submission_key: submissionKey,
    customer: {
      full_name: trim(s.customer.full_name), email: trim(s.customer.email), phone: trim(s.customer.phone),
      nationality: "", additional_info: "",
    },
    vehicle: s.vehicle, vehicle_id: vehicle.id, language,
    vehicle_snapshot: vehicleSnapshot(vehicle), daily_rate: vehicle.price_per_day,
    // Display estimate only: the backend recalculates and stores its own total.
    ...(totalAmount ? { total_amount: totalAmount } : {}),
    pickup_date: s.pickup_date, pickup_time: s.pickup_time, return_date: s.return_date, return_time: s.return_time,
    pickup_type: pickup.type, pickup_area: pickup.area, pickup_address: pickup.address, pickup_instructions: "",
    return_type: ret.type, return_area: ret.area, return_address: ret.address, return_instructions: "",
    // Every key is sent so neither backend reads a missing field.
    flight: s.pickup.spot === "AIRPORT" && flightNumber
      ? { airline_name: "", flight_number: flightNumber, arrival_date: null, arrival_time: null, arrival_airport: "", notes: "" }
      : {},
    extras: Object.fromEntries(Object.entries(s.extras).filter(([, q]) => q > 0)),
    payment_method: "MANUAL",
    accept_terms: true,
  };
}

// State, validation and API mapping for the five-step booking form.
// Pure functions only (no React, no storage) so they can be tested in Node.
import { rentalDays, todayISO } from "./format.js";
import { effectiveReturn, emptyLeg, legErrors, legFields, spotFromLocationType } from "./bookingLocations.js";
import { vehicleSnapshot } from "../data/vehicles.js";

export const STEP_COUNT = 5;
export const MAX_PERMIT_GUESTS = 10;
export const newPermitGuest = () => ({ guest_name: "", passport: null, driving_licence: null });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// Mirrors CustomerInputSerializer.phone on the backend.
const PHONE_RE = /^\+?[0-9 ()-]{7,25}$/;

export function initialState(params = new URLSearchParams()) {
  const pickupSpot = spotFromLocationType(params.get("pickup_type"));
  return {
    pickup: { ...emptyLeg(), spot: pickupSpot },
    ret: emptyLeg(),
    sameReturn: true,
    pickup_date: params.get("pickup_date") || "", pickup_time: "10:00",
    return_date: params.get("return_date") || "", return_time: "10:00",
    flight: { airline_name: "", flight_number: "", arrival_date: "", arrival_time: "", arrival_airport: "", notes: "" },
    vehicle: params.get("vehicle") || "",
    extras: params.get("permit") === "1" ? { driving_permit: 1 } : {},
    customer: { full_name: "", email: "", phone: "", nationality: "", additional_info: "" },
    payment_method: "MANUAL",
    accept_terms: false,
  };
}

/** Merge a saved draft over the defaults; URL parameters (from other pages) win. */
export function mergeDraft(draft, params = new URLSearchParams()) {
  const base = initialState(params);
  if (!draft || typeof draft !== "object") return base;
  const obj = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});
  const merged = {
    ...base, ...draft,
    pickup: { ...base.pickup, ...obj(draft.pickup) },
    ret: { ...base.ret, ...obj(draft.ret) },
    flight: { ...base.flight, ...obj(draft.flight) },
    customer: { ...base.customer, ...obj(draft.customer) },
    extras: obj(draft.extras),
    sameReturn: draft.sameReturn !== false,
    payment_method: "MANUAL",
    accept_terms: false,
  };
  for (const key of ["vehicle", "pickup_date", "return_date"]) if (params.get(key)) merged[key] = params.get(key);
  if (params.get("pickup_type")) merged.pickup = { ...merged.pickup, spot: base.pickup.spot };
  if (params.get("permit") === "1") merged.extras = { ...merged.extras, driving_permit: 1 };
  return merged;
}

/** The permit is charged per driver: its quantity is the number of drivers with documents. */
export const pricedExtras = (extras, permitGuests) => (extras.driving_permit
  ? { ...extras, driving_permit: permitGuests.length } : extras);

export function validateStep(step, s, { permitGuests = [], options, vehicle, price, t, now }) {
  const e = {};
  if (step === 0) {
    Object.assign(e, legErrors(s.pickup, "pickup", t));
    if (!s.sameReturn) Object.assign(e, legErrors(s.ret, "return", t));
  }
  if (step === 1) {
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
  }
  if (step === 2) {
    if (!s.vehicle || !vehicle) e.vehicle = t("booking.validation.vehicle");
    else if (price?.error) e.vehicle = t("booking.priceConfigError");
  }
  if (step === 3) {
    const permit = options?.extras?.find((extra) => extra.code === "driving_permit");
    if (s.extras.driving_permit && permit?.requires_documents) {
      const maxMb = options?.max_upload_mb || 8;
      permitGuests.forEach((guest, index) => {
        if (!(guest.guest_name || "").trim()) e[`permit_guests.${index}.guest_name`] = t("booking.flow.driverNameRequired", { number: index + 1 });
        for (const [key, message] of [["passport", "passport"], ["driving_licence", "licence"]]) {
          const field = `permit_guests.${index}.${key}`;
          if (!guest[key]) e[field] = t(`booking.validation.${message}`);
          else if (guest[key].size > maxMb * 1024 * 1024) e[field] = t("booking.validation.fileSize", { size: maxMb });
        }
      });
    }
  }
  if (step === 4) {
    if ((s.customer.full_name || "").trim().length < 2) e["customer.full_name"] = t("booking.validation.fullName");
    if (!PHONE_RE.test((s.customer.phone || "").trim())) e["customer.phone"] = t("booking.validation.phone");
    if (!EMAIL_RE.test((s.customer.email || "").trim())) e["customer.email"] = t("booking.validation.email");
    if (s.payment_method !== "MANUAL") e.payment_method = t("booking.validation.payment");
    if (!s.accept_terms) e.accept_terms = t("booking.validation.terms");
  }
  return e;
}

/** The step where a server-side field error is fixed. */
export function fieldStep(key) {
  if (key.startsWith("customer") || key.startsWith("payment") || key === "accept_terms") return 4;
  if (/^(vehicle|daily_rate|total_amount)/.test(key)) return 2;
  if (/^(pickup_date|pickup_time|return_date|return_time|flight)/.test(key)) return 1;
  if (/^(pickup_|return_)/.test(key)) return 0;
  if (/^(extras|documents|passport|driving_licence|permit_guests)/.test(key)) return 3;
  return 4;
}

/** Rename a server field to the form's error key (location type → spot cards). */
export function formErrorKey(key, sameReturn) {
  let k = key.replace(/^(\w+)\.0$/, "$1").replace(/^(pickup|return)_type$/, "$1_spot");
  if (sameReturn) k = k.replace(/^return_(spot|area|address)$/, "pickup_$1");
  return k;
}

export function toPayload(s, { vehicle, totalAmount, submissionKey, permitGuests = [], language = "en" }) {
  const pickup = legFields(s.pickup);
  const ret = legFields(effectiveReturn(s));
  const flight = Object.fromEntries(Object.entries(s.flight).map(([k, v]) => [
    k, (typeof v === "string" ? v.trim() : v) || (k.includes("date") || k.includes("time") ? null : ""),
  ]));
  const extras = pricedExtras(s.extras, permitGuests);
  const trim = (value) => (value || "").trim();
  return {
    submission_key: submissionKey,
    customer: {
      full_name: trim(s.customer.full_name), email: trim(s.customer.email), phone: trim(s.customer.phone),
      nationality: trim(s.customer.nationality), additional_info: trim(s.customer.additional_info),
    },
    vehicle: s.vehicle, vehicle_id: vehicle.id, language,
    vehicle_snapshot: vehicleSnapshot(vehicle), daily_rate: vehicle.price_per_day,
    // Display estimate only: the backend recalculates and stores its own total.
    ...(totalAmount ? { total_amount: totalAmount } : {}),
    pickup_date: s.pickup_date, pickup_time: s.pickup_time, return_date: s.return_date, return_time: s.return_time,
    pickup_type: pickup.type, pickup_area: pickup.area, pickup_address: pickup.address, pickup_instructions: pickup.instructions,
    return_type: ret.type, return_area: ret.area, return_address: ret.address, return_instructions: ret.instructions,
    flight: s.pickup.spot === "AIRPORT" ? flight : {},
    extras: Object.fromEntries(Object.entries(extras).filter(([, q]) => q > 0)),
    ...(s.extras.driving_permit ? { permit_guests: permitGuests.map(({ guest_name }) => ({ guest_name: guest_name.trim() })) } : {}),
    payment_method: "MANUAL",
    accept_terms: s.accept_terms,
  };
}

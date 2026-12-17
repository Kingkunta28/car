import assert from "node:assert/strict";
import { rentalDays, usd } from "../src/lib/format.js";
import { calculateBookingPrice } from "../src/lib/bookingPrice.js";
import { DEFAULT_BOOKING_OPTIONS, DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { unitPrice } from "../src/lib/content.js";
import { effectiveReturn, legErrors, legFields, SPOTS, spotFee, spotFromLocationType } from "../src/lib/bookingLocations.js";
import {
  fieldStep, formErrorKey, initialState, mergeDraft, STEP_COUNT, STEPS, toPayload, validateStep,
} from "../src/lib/bookingFlow.js";

// Zanzibar booking times must not shift with a visitor's timezone or DST.
process.env.TZ = "Europe/Berlin";
assert.equal(rentalDays("2026-10-24", "10:00", "2026-10-25", "10:00"), 1);
assert.equal(rentalDays("2026-03-28", "10:00", "2026-03-29", "10:00"), 1);
assert.equal(rentalDays("2026-12-01", "10:00", "2026-12-04", "10:00"), 3);
assert.equal(rentalDays("2026-12-01", "10:00", "2026-12-01", "11:00"), 1);
assert.equal(rentalDays("2026-12-01", "10:00", "2026-12-01", "09:00"), 0);
assert.equal(rentalDays("not-a-date", "10:00", "2026-12-01", "11:00"), 0);
// Display format: whole amounts without ".00", cents only when present.
assert.equal(usd(20), String.fromCharCode(36) + "20");
assert.equal(usd("150.00"), String.fromCharCode(36) + "150");
assert.equal(usd(20.5), String.fromCharCode(36) + "20.50");
assert.equal(usd("not-a-price"), String.fromCharCode(0x2014));

const suzukiVehicles = DEFAULT_VEHICLES.filter((item) => item.brand.toLowerCase() === "suzuki");
assert.ok(suzukiVehicles.length > 0, "the fleet should include Suzuki vehicles");
assert.ok(suzukiVehicles.every((item) => item.price_per_day === "25.00"), "all Suzuki vehicles should cost $25/day");
assert.equal(DEFAULT_VEHICLES.find((item) => item.slug === "toyota-alphard")?.passenger_capacity, 6);
assert.equal(DEFAULT_VEHICLES.find((item) => item.slug === "toyota-land-cruiser-prado-classic")?.passenger_capacity, 5);
assert.equal(DEFAULT_VEHICLES.find((item) => item.slug === "toyota-ist-2018")?.passenger_capacity, 4);

const vehicle = DEFAULT_VEHICLES.find((item) => item.slug === "toyota-rav4-2018");
const booking = {
  vehicle,
  pickupDate: "2026-12-01", pickupTime: "10:00",
  returnDate: "2026-12-04", returnTime: "10:00",
  pickupType: "AIRPORT", returnType: "TOWN", extras: {}, options: DEFAULT_BOOKING_OPTIONS,
};
const basePrice = calculateBookingPrice(booking);
assert.equal(basePrice.rental_days, 3);
assert.equal(basePrice.rental_total, "105.00");
assert.equal(basePrice.grand_total, "105.00");

// Baby seats: $5 per seat, per day. 1 seat × 3 days = $15.
const oneSeat = calculateBookingPrice({ ...booking, extras: { baby_seat: 1 } });
assert.equal(oneSeat.baby_seat_total, "15.00");
assert.equal(oneSeat.grand_total, "120.00");
const seatLine = oneSeat.lines.find((line) => line.code === "baby_seat");
assert.equal(seatLine.unit_price, "5.00");
assert.equal(seatLine.quantity, 1);
assert.equal(seatLine.pricing_type, "PER_UNIT_PER_DAY");
const twoSeats = calculateBookingPrice({ ...booking, extras: { baby_seat: 2 } });
assert.equal(twoSeats.baby_seat_total, "30.00");
assert.equal(twoSeats.grand_total, "135.00");
const oneSeatOneDay = calculateBookingPrice({ ...booking, returnDate: "2026-12-02", extras: { baby_seat: 1 } });
assert.equal(oneSeatOneDay.baby_seat_total, "5.00");
const oneSeatWeek = calculateBookingPrice({ ...booking, returnDate: "2026-12-08", extras: { baby_seat: 1 } });
assert.equal(oneSeatWeek.baby_seat_total, "35.00");
assert.equal(unitPrice({ code: "baby_seat", price: "5.00", bulk_min_quantity: 2, bulk_unit_price: "1.00" }, 2), 5);

for (const pickupType of ["AIRPORT", "TOWN", "OUTSIDE_ZONE"]) {
  for (const returnType of ["AIRPORT", "TOWN", "OUTSIDE_ZONE"]) {
    const outsideZoneFee = DEFAULT_BOOKING_OPTIONS.locations.find((item) => item.code === "OUTSIDE_ZONE")?.fee;
    const pickupFee = pickupType === "OUTSIDE_ZONE" ? outsideZoneFee : "0.00";
    const returnFee = returnType === "OUTSIDE_ZONE" ? outsideZoneFee : "0.00";
    const quote = calculateBookingPrice({ ...booking, pickupType, returnType });
    assert.equal(quote.pickup_fee, pickupFee, `${pickupType} pickup, ${returnType} return`);
    assert.equal(quote.return_fee, returnFee, `${pickupType} pickup, ${returnType} return`);
    assert.equal(quote.delivery_fee, (Number(pickupFee) + Number(returnFee)).toFixed(2));
  }
}

const differentVehicle = calculateBookingPrice({ ...booking, vehicle: DEFAULT_VEHICLES.find((item) => item.slug === "toyota-ist-2018") });
assert.equal(differentVehicle.daily_rate, "24.00");
assert.equal(differentVehicle.rental_total, "72.00");
for (const suzuki of suzukiVehicles) {
  const suzukiPrice = calculateBookingPrice({ ...booking, vehicle: suzuki });
  assert.equal(suzukiPrice.daily_rate, "25.00");
  assert.equal(suzukiPrice.rental_total, "75.00");
}

const extrasAndTax = calculateBookingPrice({
  ...booking,
  extras: { baby_seat: 2, driving_permit: 1 },
  options: { ...DEFAULT_BOOKING_OPTIONS, tax_rate: "10.00" },
});
// 2 seats x 3 days x $5 + $20 permit = $50; ($105 + $50) x 1.10 = $170.50
assert.equal(extrasAndTax.extras_total, "50.00");
assert.equal(extrasAndTax.grand_total, "170.50");

// ---- Four-step booking flow: Car & Dates, Locations, Extras, Your Details ----
const t = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const opts = DEFAULT_BOOKING_OPTIONS;
assert.equal(STEP_COUNT, 4);
assert.deepEqual(STEPS, { CAR: 0, LOCATIONS: 1, EXTRAS: 2, DETAILS: 3 });

// Five spots map onto the backend's three priced location types; only outside the zone costs $20.
assert.deepEqual(SPOTS.map((spot) => [spot.id, spot.type]), [
  ["AIRPORT", "AIRPORT"], ["STONE_TOWN", "TOWN"], ["FERRY_PORT", "TOWN"], ["HOTEL_TOWN", "TOWN"], ["OUTSIDE_ZONE", "OUTSIDE_ZONE"],
]);
assert.deepEqual(SPOTS.map((spot) => spotFee(spot.id, opts)), [0, 0, 0, 0, 20]);
assert.deepEqual(legFields({ spot: "AIRPORT", detail: "y" }), { type: "AIRPORT", area: "", address: "", instructions: "" });
// TOWN legs always carry an address (the backend requires one and clears the area).
assert.equal(legFields({ spot: "STONE_TOWN", detail: "" }).address, "Stone Town");
assert.equal(legFields({ spot: "FERRY_PORT", detail: "" }).address, "Ferry Port");
assert.equal(legFields({ spot: "HOTEL_TOWN", detail: " Serena " }).address, "Hotel near town — Serena");
// Outside the free zone the one "address or hotel name" field becomes the address.
assert.deepEqual(legFields({ spot: "OUTSIDE_ZONE", detail: " Villa 7, Nungwi " }),
  { type: "OUTSIDE_ZONE", area: "", address: "Villa 7, Nungwi", instructions: "" });
assert.equal(spotFromLocationType("TOWN"), "STONE_TOWN");

// Outside Free Zone and the hotel spot need their one detail; the others need nothing.
assert.deepEqual(Object.keys(legErrors({ spot: "", detail: "" }, "pickup", t)), ["pickup_spot"]);
assert.deepEqual(Object.keys(legErrors({ spot: "OUTSIDE_ZONE", detail: " " }, "pickup", t)), ["pickup_address"]);
assert.deepEqual(Object.keys(legErrors({ spot: "OUTSIDE_ZONE", detail: "Hotel X, Paje" }, "pickup", t)), []);
assert.deepEqual(Object.keys(legErrors({ spot: "HOTEL_TOWN", detail: " " }, "return", t)), ["return_address"]);
for (const spot of ["AIRPORT", "STONE_TOWN", "FERRY_PORT"]) assert.deepEqual(legErrors({ spot, detail: "" }, "pickup", t), {});

const juke = DEFAULT_VEHICLES.find((item) => item.slug === "nissan-juke-2018");
const future = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString("en-CA"); };
const flow = {
  ...initialState(),
  vehicle: juke.slug, pickup_date: future(5), return_date: future(8),
  pickup: { spot: "OUTSIDE_ZONE", detail: "Villa 7, Nungwi" },
  customer: { full_name: "Test Guest", phone: "+44 7700 900123", email: "guest@example.com" },
};
const ctx = { options: opts, vehicle: juke, price: {}, t };
for (let step = 0; step < STEP_COUNT; step++) assert.deepEqual(validateStep(step, flow, ctx), {}, `step ${step} should be valid`);

// Step 1: car and dates.
assert.ok(validateStep(STEPS.CAR, { ...flow, vehicle: "" }, { ...ctx, vehicle: undefined }).vehicle, "car required");
assert.ok(validateStep(STEPS.CAR, flow, { ...ctx, price: { error: "x" } }).vehicle, "unpriced car");
assert.ok(validateStep(STEPS.CAR, { ...flow, return_date: flow.pickup_date, return_time: "09:00" }, ctx).return_date, "return before pickup");
assert.ok(validateStep(STEPS.CAR, { ...flow, pickup_date: "2020-01-01" }, ctx).pickup_date, "past pickup");
assert.ok(validateStep(STEPS.CAR, { ...flow, return_date: future(40) }, ctx).return_date, "longer than max rental days");
assert.ok(validateStep(STEPS.CAR, { ...flow, pickup_date: "" }, ctx).pickup_date, "pickup date required");
// Minimum lead time is measured in Zanzibar time (UTC+3): 10:00 EAT is 07:00 UTC.
const leadCtx = { ...ctx, options: { ...opts, min_lead_hours: 3 } };
// Dates are in the future, as the step also rejects a pickup before today's real date.
const leadDay = future(5);
const leadFlow = { ...flow, pickup_date: leadDay, pickup_time: "10:00", return_date: future(7) };
assert.ok(validateStep(STEPS.CAR, leadFlow, { ...leadCtx, now: Date.parse(`${leadDay}T05:00:00Z`) }).pickup_date, "2h before pickup is too late");
assert.deepEqual(validateStep(STEPS.CAR, leadFlow, { ...leadCtx, now: Date.parse(`${leadDay}T03:59:00Z`) }), {}, "3h01m before pickup is fine");

// Step 2: locations. A different return place is validated on its own; the flight number is optional.
assert.ok(validateStep(STEPS.LOCATIONS, { ...flow, pickup: { spot: "OUTSIDE_ZONE", detail: "" } }, ctx).pickup_address);
assert.ok(validateStep(STEPS.LOCATIONS, { ...flow, sameReturn: false, ret: { spot: "", detail: "" } }, ctx).return_spot);
const airport = { ...flow, pickup: { spot: "AIRPORT", detail: "" } };
assert.deepEqual(validateStep(STEPS.LOCATIONS, airport, ctx), {}, "flight number is optional");
assert.ok(validateStep(STEPS.LOCATIONS, { ...airport, flight_number: "KQ#484" }, ctx).flight_number);

// Step 3: extras are optional and capped by the configured maximum.
assert.deepEqual(validateStep(STEPS.EXTRAS, { ...flow, extras: {} }, ctx), {});
assert.deepEqual(validateStep(STEPS.EXTRAS, { ...flow, extras: { driving_permit: 3, baby_seat: 2 } }, ctx), {}, "no documents needed");
assert.ok(validateStep(STEPS.EXTRAS, { ...flow, extras: { baby_seat: 99 } }, ctx).extras);
assert.ok(validateStep(STEPS.EXTRAS, { ...flow, extras: { chauffeur: 1 } }, ctx).extras, "unknown extra");

// Step 4: only full name, WhatsApp and email, all required.
const details = (customer) => Object.keys(validateStep(STEPS.DETAILS, { ...flow, customer: { ...flow.customer, ...customer } }, ctx));
assert.deepEqual(details({ full_name: " " }), ["customer.full_name"]);
assert.deepEqual(details({ phone: "abc" }), ["customer.phone"]);
assert.deepEqual(details({ phone: "" }), ["customer.phone"]);
assert.deepEqual(details({ email: "guest@" }), ["customer.email"]);
assert.deepEqual(details({ email: "" }), ["customer.email"]);
assert.deepEqual(Object.keys(initialState().customer).sort(), ["email", "full_name", "phone"]);

// Prices: same-place return outside the zone is charged for delivery and collection.
const flowPrice = (state) => calculateBookingPrice({
  vehicle: juke, pickupDate: state.pickup_date, pickupTime: state.pickup_time, returnDate: state.return_date, returnTime: state.return_time,
  pickupType: legFields(state.pickup).type, returnType: legFields(effectiveReturn(state)).type,
  extras: state.extras, options: opts,
});
const sameReturn = flowPrice(flow);
assert.equal(sameReturn.rental_days, 3);
assert.equal(sameReturn.rental_total, "75.00"); // 3 days × $25
assert.equal(sameReturn.delivery_fee, "40.00");
assert.equal(sameReturn.grand_total, "115.00");
const airportReturn = flowPrice({ ...flow, sameReturn: false, ret: { spot: "AIRPORT", detail: "" } });
assert.equal(airportReturn.delivery_fee, "20.00");
const freeZone = flowPrice({ ...flow, pickup: { spot: "STONE_TOWN", detail: "" } });
assert.equal(freeZone.delivery_fee, "0.00");
assert.equal(freeZone.grand_total, "75.00");
// 2 permits ($40) + 2 baby seats × 3 days ($30) on top of $75 rental + $40 delivery.
const loaded = flowPrice({ ...flow, extras: { driving_permit: 2, baby_seat: 2 } });
assert.equal(loaded.extras_total, "70.00");
assert.equal(loaded.grand_total, "185.00");

const payload = toPayload({ ...flow, extras: { driving_permit: 2, baby_seat: 2 } },
  { vehicle: juke, totalAmount: loaded.grand_total, submissionKey: "k" });
assert.equal(payload.pickup_type, "OUTSIDE_ZONE");
assert.equal(payload.return_type, "OUTSIDE_ZONE");
assert.equal(payload.pickup_address, "Villa 7, Nungwi");
assert.equal(payload.return_address, "Villa 7, Nungwi");
assert.equal(payload.return_area, "");
assert.deepEqual(payload.extras, { driving_permit: 2, baby_seat: 2 });
assert.equal(payload.permit_guests, undefined, "no driver documents or names are sent");
assert.deepEqual(payload.customer, { full_name: "Test Guest", email: "guest@example.com", phone: "+44 7700 900123", nationality: "", additional_info: "" });
assert.equal(payload.payment_method, "MANUAL");
assert.equal(payload.accept_terms, true);
assert.equal(payload.daily_rate, "25.00");
assert.deepEqual(payload.flight, {}, "flight details are only sent for airport pickups");
assert.deepEqual(toPayload({ ...airport, flight_number: "" }, { vehicle: juke, submissionKey: "k" }).flight, {});
const flight = toPayload({ ...airport, flight_number: " kq 484 " }, { vehicle: juke, submissionKey: "k" }).flight;
assert.equal(flight.flight_number, "KQ 484");
assert.equal(flight.arrival_date, null);
assert.deepEqual(Object.keys(flight).sort(), ["airline_name", "arrival_airport", "arrival_date", "arrival_time", "flight_number", "notes"]);

// Server errors are routed back to the step where they are fixed.
assert.equal(fieldStep("customer.phone"), STEPS.DETAILS);
assert.equal(fieldStep("accept_terms"), STEPS.DETAILS);
assert.equal(fieldStep("pickup_address"), STEPS.LOCATIONS);
assert.equal(fieldStep("flight.flight_number"), STEPS.LOCATIONS);
assert.equal(fieldStep("return_date"), STEPS.CAR);
assert.equal(fieldStep("daily_rate"), STEPS.CAR);
assert.equal(fieldStep("vehicle"), STEPS.CAR);
assert.equal(fieldStep("extras"), STEPS.EXTRAS);
assert.equal(formErrorKey("return_type", false), "return_spot");
assert.equal(formErrorKey("return_address", true), "pickup_address");
assert.equal(formErrorKey("pickup_area", false), "pickup_address");
assert.equal(formErrorKey("flight.flight_number", false), "flight_number");

// Drafts keep their data; URL parameters win; old-shape fields are dropped.
const draft = mergeDraft({ ...flow, accept_terms: true, customer: { ...flow.customer, nationality: "UK" }, extras: { baby_seat: 1, bogus: "x" } },
  new URLSearchParams("vehicle=toyota-ist-2018&pickup_type=AIRPORT&permit=1"));
assert.equal(draft.accept_terms, undefined);
assert.equal(draft.vehicle, "toyota-ist-2018");
assert.equal(draft.pickup.spot, "AIRPORT");
assert.deepEqual(draft.customer, flow.customer);
assert.deepEqual(draft.extras, { baby_seat: 1, driving_permit: 1 });

console.log("Booking calculation checks passed.");

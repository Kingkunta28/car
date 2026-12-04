import assert from "node:assert/strict";
import { rentalDays, usd } from "../src/lib/format.js";
import { calculateBookingPrice } from "../src/lib/bookingPrice.js";
import { DEFAULT_BOOKING_OPTIONS, DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { unitPrice } from "../src/lib/content.js";
import { effectiveReturn, legErrors, legFields, SPOTS, spotFee, spotFromLocationType } from "../src/lib/bookingLocations.js";
import {
  fieldStep, formErrorKey, initialState, mergeDraft, newPermitGuest, pricedExtras, STEP_COUNT, toPayload, validateStep,
} from "../src/lib/bookingFlow.js";

// Zanzibar booking times must not shift with a visitor's timezone or DST.
process.env.TZ = "Europe/Berlin";
assert.equal(rentalDays("2026-10-24", "10:00", "2026-10-25", "10:00"), 1);
assert.equal(rentalDays("2026-03-28", "10:00", "2026-03-29", "10:00"), 1);
assert.equal(rentalDays("2026-12-01", "10:00", "2026-12-04", "10:00"), 3);
assert.equal(rentalDays("2026-12-01", "10:00", "2026-12-01", "11:00"), 1);
assert.equal(rentalDays("2026-12-01", "10:00", "2026-12-01", "09:00"), 0);
assert.equal(rentalDays("not-a-date", "10:00", "2026-12-01", "11:00"), 0);
assert.equal(usd(20), String.fromCharCode(36) + "20.00");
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
assert.equal(differentVehicle.rental_total, "60.00");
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

// ---- Five-step booking flow: locations, validation and API payload ----
const t = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const opts = DEFAULT_BOOKING_OPTIONS;

// Five spots map onto the backend's three priced location types.
assert.deepEqual(SPOTS.map((spot) => [spot.id, spot.type]), [
  ["AIRPORT", "AIRPORT"], ["STONE_TOWN", "TOWN"], ["FERRY_PORT", "TOWN"], ["HOTEL_TOWN", "TOWN"], ["OUTSIDE_ZONE", "OUTSIDE_ZONE"],
]);
assert.deepEqual(SPOTS.map((spot) => spotFee(spot.id, opts)), [0, 0, 0, 0, 20]);
assert.deepEqual(legFields({ spot: "AIRPORT", area: "x", detail: "y", instructions: "" }), { type: "AIRPORT", area: "", address: "", instructions: "" });
// TOWN legs always carry an address (the backend requires one and clears the area).
assert.equal(legFields({ spot: "STONE_TOWN", detail: "", area: "", instructions: "" }).address, "Stone Town");
assert.equal(legFields({ spot: "FERRY_PORT", detail: " 10:30 ferry ", area: "", instructions: "" }).address, "Ferry Port — 10:30 ferry");
assert.equal(legFields({ spot: "HOTEL_TOWN", detail: "Serena", area: "", instructions: "" }).address, "Hotel near town — Serena");
assert.deepEqual(legFields({ spot: "OUTSIDE_ZONE", area: "Nungwi", detail: "Villa 7", instructions: "Gate 2" }),
  { type: "OUTSIDE_ZONE", area: "Nungwi", address: "Villa 7", instructions: "Gate 2" });
assert.equal(spotFromLocationType("TOWN"), "STONE_TOWN");

// Outside Free Zone requires the area and the exact address; the hotel spot requires a hotel name.
assert.deepEqual(Object.keys(legErrors({ spot: "", area: "", detail: "" }, "pickup", t)), ["pickup_spot"]);
assert.deepEqual(Object.keys(legErrors({ spot: "OUTSIDE_ZONE", area: "", detail: "" }, "pickup", t)).sort(), ["pickup_address", "pickup_area"]);
assert.deepEqual(Object.keys(legErrors({ spot: "OUTSIDE_ZONE", area: "Paje", detail: "Hotel X" }, "pickup", t)), []);
assert.deepEqual(Object.keys(legErrors({ spot: "HOTEL_TOWN", area: "", detail: " " }, "return", t)), ["return_address"]);
assert.deepEqual(Object.keys(legErrors({ spot: "FERRY_PORT", area: "", detail: "" }, "pickup", t)), []);

const juke = DEFAULT_VEHICLES.find((item) => item.slug === "nissan-juke-2018");
const future = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return d.toLocaleDateString("en-CA"); };
const flow = {
  ...initialState(),
  pickup: { spot: "OUTSIDE_ZONE", area: "Nungwi", detail: "Villa 7", instructions: "" },
  pickup_date: future(5), return_date: future(8), vehicle: juke.slug,
  customer: { full_name: "Test Guest", email: "guest@example.com", phone: "+44 7700 900123", nationality: "UK", additional_info: "" },
  accept_terms: true,
};
const ctx = { permitGuests: [], options: opts, vehicle: juke, price: {}, t };
for (let step = 0; step < STEP_COUNT; step++) assert.deepEqual(validateStep(step, flow, ctx), {}, `step ${step} should be valid`);
assert.ok(validateStep(1, { ...flow, return_date: flow.pickup_date, return_time: "09:00" }, ctx).return_date, "return before pickup");
assert.ok(validateStep(1, { ...flow, pickup_date: "2020-01-01" }, ctx).pickup_date, "past pickup");
assert.ok(validateStep(1, { ...flow, return_date: future(40) }, ctx).return_date, "longer than max rental days");
// Minimum lead time is measured in Zanzibar time (UTC+3): 10:00 EAT is 07:00 UTC.
const leadCtx = { ...ctx, options: { ...opts, min_lead_hours: 3 } };
const leadFlow = { ...flow, pickup_date: "2026-12-10", pickup_time: "10:00", return_date: "2026-12-12" };
assert.ok(validateStep(1, leadFlow, { ...leadCtx, now: Date.parse("2026-12-10T05:00:00Z") }).pickup_date, "2h before pickup is too late");
assert.deepEqual(validateStep(1, leadFlow, { ...leadCtx, now: Date.parse("2026-12-10T03:59:00Z") }), {}, "3h01m before pickup is fine");
assert.ok(validateStep(2, { ...flow, vehicle: "" }, { ...ctx, vehicle: undefined }).vehicle);
assert.ok(validateStep(4, { ...flow, customer: { ...flow.customer, phone: "abc" } }, ctx)["customer.phone"]);
assert.ok(validateStep(4, { ...flow, accept_terms: false }, ctx).accept_terms);
// Every permit driver needs a name, passport and licence.
const permitFlow = { ...flow, extras: { driving_permit: 1 } };
const file = { name: "a.pdf", size: 1000 };
assert.deepEqual(Object.keys(validateStep(3, permitFlow, { ...ctx, permitGuests: [newPermitGuest()] })).sort(),
  ["permit_guests.0.driving_licence", "permit_guests.0.guest_name", "permit_guests.0.passport"]);
const twoDrivers = [{ guest_name: "A", passport: file, driving_licence: file }, { guest_name: "B", passport: file, driving_licence: file }];
assert.deepEqual(validateStep(3, permitFlow, { ...ctx, permitGuests: twoDrivers }), {});

// Same-place return: outside-zone pickup is charged for delivery and collection.
const flowPrice = (state, permitGuests = []) => calculateBookingPrice({
  vehicle: juke, pickupDate: state.pickup_date, pickupTime: state.pickup_time, returnDate: state.return_date, returnTime: state.return_time,
  pickupType: legFields(state.pickup).type, returnType: legFields(effectiveReturn(state)).type,
  extras: pricedExtras(state.extras, permitGuests), options: opts,
});
const sameReturn = flowPrice(flow);
assert.equal(sameReturn.rental_total, "75.00"); // 3 days × $25
assert.equal(sameReturn.delivery_fee, "40.00");
assert.equal(sameReturn.grand_total, "115.00");
const airportReturn = flowPrice({ ...flow, sameReturn: false, ret: { spot: "AIRPORT", area: "", detail: "", instructions: "" } });
assert.equal(airportReturn.delivery_fee, "20.00");
// 2 permits ($40) + 2 baby seats × 3 days ($30) on top of $75 rental + $40 delivery.
const loaded = flowPrice({ ...flow, extras: { driving_permit: 1, baby_seat: 2 } }, twoDrivers);
assert.equal(loaded.extras_total, "70.00");
assert.equal(loaded.grand_total, "185.00");

const payload = toPayload({ ...flow, extras: { driving_permit: 1, baby_seat: 2 } },
  { vehicle: juke, totalAmount: loaded.grand_total, submissionKey: "k", permitGuests: twoDrivers });
assert.equal(payload.pickup_type, "OUTSIDE_ZONE");
assert.equal(payload.return_type, "OUTSIDE_ZONE");
assert.equal(payload.return_area, "Nungwi");
assert.equal(payload.return_address, "Villa 7");
assert.deepEqual(payload.extras, { driving_permit: 2, baby_seat: 2 });
assert.deepEqual(payload.permit_guests, [{ guest_name: "A" }, { guest_name: "B" }]);
assert.equal(payload.payment_method, "MANUAL");
assert.equal(payload.daily_rate, "25.00");
assert.deepEqual(payload.flight, {}, "flight details are only sent for airport pickups");
assert.equal(toPayload({ ...flow, pickup: { spot: "AIRPORT", area: "", detail: "", instructions: "" } },
  { vehicle: juke, submissionKey: "k" }).flight.arrival_date, null);

// Server errors are routed back to the step where they are fixed.
assert.equal(fieldStep("customer.phone"), 4);
assert.equal(fieldStep("pickup_address"), 0);
assert.equal(fieldStep("return_date"), 1);
assert.equal(fieldStep("daily_rate"), 2);
assert.equal(fieldStep("documents"), 3);
assert.equal(formErrorKey("return_type", false), "return_spot");
assert.equal(formErrorKey("return_address", true), "pickup_address");
assert.equal(formErrorKey("documents.0", false), "documents");

// Drafts keep their data, but never pre-accept the terms; URL parameters win.
const draft = mergeDraft({ ...flow, accept_terms: true }, new URLSearchParams("vehicle=toyota-ist-2018&pickup_type=AIRPORT"));
assert.equal(draft.accept_terms, false);
assert.equal(draft.vehicle, "toyota-ist-2018");
assert.equal(draft.pickup.spot, "AIRPORT");
assert.equal(draft.customer.full_name, "Test Guest");

console.log("Booking calculation checks passed.");

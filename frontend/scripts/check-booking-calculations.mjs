import assert from "node:assert/strict";
import { rentalDays, usd } from "../src/lib/format.js";
import { calculateBookingPrice } from "../src/lib/bookingPrice.js";
import { DEFAULT_BOOKING_OPTIONS, DEFAULT_VEHICLES } from "../src/data/vehicles.js";
import { unitPrice } from "../src/lib/content.js";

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
console.log("Booking calculation checks passed.");

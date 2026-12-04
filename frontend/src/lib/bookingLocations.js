// Pickup and return spots shown in the booking form.
//
// The backend prices three location types (AIRPORT, TOWN, OUTSIDE_ZONE). The
// form offers five friendlier spots; the three in-town spots are all TOWN
// legs, so no new location type, fee or migration is needed. The chosen spot
// is written into the leg's address (in English, for staff, the voucher and
// emails), because the backend requires an address for TOWN legs and clears
// their area field.

export const SPOTS = [
  { id: "AIRPORT", type: "AIRPORT", label: "Zanzibar Airport" },
  { id: "STONE_TOWN", type: "TOWN", label: "Stone Town" },
  { id: "FERRY_PORT", type: "TOWN", label: "Ferry Port" },
  { id: "HOTEL_TOWN", type: "TOWN", label: "Hotel near town", detailRequired: true },
  { id: "OUTSIDE_ZONE", type: "OUTSIDE_ZONE", label: "Outside Free Zone", detailRequired: true, areaRequired: true },
];

export const MAX_AREA = 160;
// Leaves room for the "Hotel near town — " prefix inside the 255-character address.
export const MAX_DETAIL = 200;
export const MAX_INSTRUCTIONS = 1000;

export const emptyLeg = () => ({ spot: "", area: "", detail: "", instructions: "" });

export const spotById = (id) => SPOTS.find((spot) => spot.id === id) || null;

/** Map an old `pickup_type` query value (AIRPORT, TOWN, OUTSIDE_ZONE) to a spot. */
export function spotFromLocationType(type) {
  return { AIRPORT: "AIRPORT", TOWN: "STONE_TOWN", OUTSIDE_ZONE: "OUTSIDE_ZONE" }[type] || "";
}

/** Delivery fee for a spot, read from the booking options (never hard-coded). */
export function spotFee(spot, options) {
  const type = typeof spot === "string" ? spotById(spot)?.type : spot?.type;
  if (!type) return 0;
  const fee = options?.locations?.find((location) => location.code === type)?.fee;
  const value = Number(fee);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/** The leg the customer returns to: the pickup leg unless a different place was chosen. */
export const effectiveReturn = (state) => (state.sameReturn ? state.pickup : state.ret);

/** Backend fields for one leg: { type, area, address, instructions }. */
export function legFields(leg) {
  const spot = spotById(leg?.spot);
  if (!spot) return { type: "", area: "", address: "", instructions: "" };
  const detail = (leg.detail || "").trim();
  const instructions = (leg.instructions || "").trim();
  if (spot.type === "AIRPORT") return { type: "AIRPORT", area: "", address: "", instructions };
  if (spot.type === "OUTSIDE_ZONE") {
    return { type: "OUTSIDE_ZONE", area: (leg.area || "").trim(), address: detail, instructions };
  }
  return { type: "TOWN", area: "", address: detail ? `${spot.label} — ${detail}` : spot.label, instructions };
}

/** Validation errors for one leg, keyed `${prefix}_spot`, `${prefix}_area`, `${prefix}_address`. */
export function legErrors(leg, prefix, t) {
  const errors = {};
  const spot = spotById(leg?.spot);
  if (!spot) {
    errors[`${prefix}_spot`] = t("booking.validation.location");
    return errors;
  }
  if (spot.areaRequired && !(leg.area || "").trim()) errors[`${prefix}_area`] = t("booking.validation.area");
  if (spot.detailRequired && !(leg.detail || "").trim()) {
    errors[`${prefix}_address`] = spot.id === "HOTEL_TOWN"
      ? t("booking.flow.hotelRequired")
      : t("booking.validation.address");
  }
  return errors;
}

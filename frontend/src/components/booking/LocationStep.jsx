import { useTranslation } from "react-i18next";
import { Building2, Hotel, Info, MapPin, Plane, Ship } from "lucide-react";
import { cx, usd } from "../../lib/format";
import { MAX_DETAIL, SPOTS, spotById, spotFee } from "../../lib/bookingLocations";
import { Field } from "../ui";
import { FeePill, FieldError, SelectCard, StepHeading, Toggle } from "./controls";

export const SPOT_ICONS = { AIRPORT: Plane, STONE_TOWN: Building2, FERRY_PORT: Ship, HOTEL_TOWN: Hotel, OUTSIDE_ZONE: MapPin };

export function spotName(id, t) {
  const spot = spotById(id);
  return spot ? t(`booking.flow.spots.${id}.name`, { defaultValue: spot.label }) : "";
}

function SpotGrid({ prefix, leg, onChange, options, errors, compact }) {
  const { t } = useTranslation();
  const error = errors[`${prefix}_spot`];
  return (
    <fieldset>
      <legend className="sr-only">{t(prefix === "pickup" ? "booking.pickupLocation" : "booking.returnLocation")}</legend>
      <div role="radiogroup" aria-invalid={!!error} aria-describedby={error ? `${prefix}-spot-error` : undefined}
        className={cx("grid gap-3", compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 lg:grid-cols-3")}>
        {SPOTS.map((spot) => {
          const Icon = SPOT_ICONS[spot.id];
          const active = leg.spot === spot.id;
          return (
            <SelectCard key={spot.id} selected={active} className={cx("flex flex-col justify-start", compact ? "p-3" : "min-h-[7.25rem]")}
              onSelect={() => onChange({ ...leg, spot: spot.id })}>
              <span className="flex w-full items-start justify-between gap-2">
                <span className={cx("grid place-items-center rounded-xl transition", compact ? "size-8" : "size-10",
                  active ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-700 group-hover:bg-navy-100")}>
                  <Icon className={compact ? "size-4" : "size-5"} aria-hidden />
                </span>
                <FeePill fee={spotFee(spot, options)} />
              </span>
              <span className={cx("block font-semibold leading-snug text-navy-900", compact ? "mt-2 text-sm" : "mt-3 text-[15px]")}>
                {spotName(spot.id, t)}
              </span>
              {!compact && (
                <span className="mt-0.5 block text-xs leading-snug text-muted">
                  {t(`booking.flow.spots.${spot.id}.hint`)}
                </span>
              )}
            </SelectCard>
          );
        })}
      </div>
      <FieldError id={`${prefix}-spot-error`}>{error}</FieldError>
    </fieldset>
  );
}

function LegDetails({ prefix, leg, onChange, options, errors, flightNumber, onFlightNumber }) {
  const { t } = useTranslation();
  const spot = spotById(leg.spot);
  if (!spot) return null;
  const set = (patch) => onChange({ ...leg, ...patch });
  // Only the spots that need a detail show a field: the hotel name, the
  // address outside the free zone, or the flight number at the airport.
  const showDetail = spot.detailRequired;
  const showFlight = spot.id === "AIRPORT" && onFlightNumber;
  if (!showDetail && !showFlight && spot.id !== "OUTSIDE_ZONE") return null;
  return (
    <div key={spot.id} className="step-pane mt-4 space-y-4 rounded-2xl border border-navy-100 bg-navy-50/60 p-4">
      {spot.id === "OUTSIDE_ZONE" && (
        <p className="flex gap-2.5 text-sm text-navy-900">
          <Info className="mt-0.5 size-4 shrink-0 text-navy-600" aria-hidden />
          {t("booking.flow.outsideFeeNote", { amount: usd(spotFee(spot, options)) })}
        </p>
      )}
      {showDetail && (
        <Field label={t(`booking.flow.spots.${spot.id}.detailLabel`)} required
          error={errors[`${prefix}_address`]} hint={t(`booking.flow.spots.${spot.id}.detailHint`)}>
          {(a) => <input {...a} className="input" value={leg.detail} maxLength={MAX_DETAIL} autoComplete="off"
            onChange={(e) => set({ detail: e.target.value })} />}
        </Field>
      )}
      {showFlight && (
        <Field label={t("booking.flow.flightNumberOptional")} error={errors.flight_number} hint={t("booking.flow.flightHint")}>
          {(a) => <input {...a} className="input uppercase" placeholder={t("booking.flightExample")} value={flightNumber}
            maxLength={20} autoComplete="off" onChange={(e) => onFlightNumber(e.target.value)} />}
        </Field>
      )}
    </div>
  );
}

export default function LocationStep({ s, up, options, errors }) {
  const { t } = useTranslation();
  const pickupSpot = spotById(s.pickup.spot);
  const returnLeg = s.sameReturn ? s.pickup : s.ret;
  const pickupFee = spotFee(s.pickup.spot, options);
  const returnFee = spotFee(returnLeg.spot, options);
  return (
    <div>
      <StepHeading title={t("booking.flow.locationTitle")} lead={t("booking.flow.locationLead")} />
      <SpotGrid prefix="pickup" leg={s.pickup} options={options} errors={errors} onChange={(pickup) => up({ pickup })} />
      <LegDetails prefix="pickup" leg={s.pickup} options={options} errors={errors} onChange={(pickup) => up({ pickup })}
        flightNumber={s.flight_number} onFlightNumber={(flight_number) => up({ flight_number })} />

      <div className="mt-7 border-t border-line pt-6">
        <Toggle id="same-return" checked={s.sameReturn}
          onChange={(sameReturn) => up({ sameReturn, ...(!sameReturn && !s.ret.spot ? { ret: { ...s.pickup } } : {}) })}
          label={t("booking.flow.sameReturn")}
          description={s.sameReturn && pickupSpot
            ? t("booking.flow.sameReturnHint", { place: spotName(pickupSpot.id, t) })
            : t("booking.flow.differentReturnHint")} />
        {!s.sameReturn && (
          <div className="step-pane mt-5">
            <h3 className="mb-3 font-sans text-base font-semibold text-navy-900">{t("booking.flow.returnTitle")}</h3>
            <SpotGrid compact prefix="return" leg={s.ret} options={options} errors={errors} onChange={(ret) => up({ ret })} />
            <LegDetails prefix="return" leg={s.ret} options={options} errors={errors} onChange={(ret) => up({ ret })} />
          </div>
        )}
      </div>

      {(pickupFee > 0 || returnFee > 0) && (
        <p className="mt-5 rounded-xl bg-gold-300/20 px-4 py-3 text-sm text-navy-950 ring-1 ring-inset ring-gold-400/50" aria-live="polite">
          {t("booking.flow.deliverySummary", {
            pickup: pickupFee ? usd(pickupFee) : t("booking.free"),
            return: returnFee ? usd(returnFee) : t("booking.free"),
          })}
        </p>
      )}
    </div>
  );
}

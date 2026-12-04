import { useTranslation } from "react-i18next";
import { CalendarDays, CarFront, CirclePlus, Pencil } from "lucide-react";
import { cx, fmtDate, usd } from "../../lib/format";
import { isPerDay } from "../../lib/content";
import { effectiveReturn } from "../../lib/bookingLocations";
import { STEPS } from "../../lib/bookingFlow";
import { VehicleImage } from "../VehicleCard";
import { AnimatedPrice } from "../Motion";
import { SPOT_ICONS, spotName } from "./LocationStep";
import { extraLabel } from "./ExtrasStep";

const shortDate = (iso) => fmtDate(iso, { day: "numeric", month: "short" });

function legText(leg, t) {
  if (!leg?.spot) return "";
  const name = spotName(leg.spot, t);
  return leg.detail?.trim() ? `${name} — ${leg.detail.trim()}` : name;
}

/** Clickable recap chips under the progress bar: car · dates · location · extras. */
export function TripChips({ s, step, vehicle, price, extrasCount, onJump }) {
  const { t } = useTranslation();
  const chips = [];
  if (step > STEPS.CAR && vehicle) chips.push({ id: "car", to: STEPS.CAR, icon: CarFront, text: vehicle.name });
  if (step > STEPS.CAR && price.rental_days) {
    chips.push({ id: "dates", to: STEPS.CAR, icon: CalendarDays, text: `${shortDate(s.pickup_date)} → ${shortDate(s.return_date)} · ${t("booking.durationDays", { count: price.rental_days })}` });
  }
  if (step > STEPS.LOCATIONS && s.pickup.spot) chips.push({ id: "place", to: STEPS.LOCATIONS, icon: SPOT_ICONS[s.pickup.spot], text: spotName(s.pickup.spot, t) });
  if (step > STEPS.EXTRAS) chips.push({ id: "extras", to: STEPS.EXTRAS, icon: CirclePlus, text: extrasCount ? t("booking.flow.extrasCount", { count: extrasCount }) : t("booking.flow.noExtras") });
  if (!chips.length) return null;
  return (
    <ul className="mb-5 flex flex-wrap gap-2" aria-label={t("booking.yourBooking")}>
      {chips.map(({ id, to, icon: Icon, text }) => (
        <li key={id}>
          <button type="button" onClick={() => onJump(to)} aria-label={`${text} — ${t("booking.review.edit")}`}
            className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-navy-100 bg-navy-50/80 px-3 text-xs font-semibold text-navy-900 transition hover:border-navy-600 hover:bg-white">
            <Icon className="size-3.5 shrink-0 text-navy-600" aria-hidden />
            <span className="truncate">{text}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function Row({ label, value, sub, onEdit, editLabel }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className="min-w-0 text-sm text-muted">
        <span className="block">{label}</span>
        {sub && <span className="block break-words text-[13px] font-medium text-navy-900">{sub}</span>}
      </dt>
      <dd className="flex shrink-0 items-center gap-2 text-sm font-semibold tabular-nums text-navy-900">
        {value}
        {onEdit && (
          <button type="button" onClick={onEdit} aria-label={editLabel}
            className="grid size-8 place-items-center rounded-full text-navy-700 transition hover:bg-navy-50">
            <Pencil className="size-3.5" aria-hidden />
          </button>
        )}
      </dd>
    </div>
  );
}

/**
 * Full price breakdown. `onJump` (optional) adds edit buttons that return to
 * the step where each detail is set.
 */
export default function BookingSummary({ s, price, vehicle, options, onJump, showImage, showCustomer, className }) {
  const { t } = useTranslation();
  const q = price?.grand_total ? price : null;
  const ret = effectiveReturn(s);
  const edit = (step, label) => (onJump ? { onEdit: () => onJump(step), editLabel: `${t("booking.review.edit")}: ${label}` } : {});
  const extraLines = q?.lines?.filter((line) => line.kind === "extra") || [];
  const fee = (amount) => (Number(amount) ? usd(amount) : t("booking.free"));
  return (
    <div className={cx("glass-frost glass-rim overflow-hidden rounded-[var(--radius-panel)]", className)}>
      {showImage && vehicle && (
        <div className="relative aspect-[16/9] bg-sand-100">
          <VehicleImage vehicle={vehicle} sizes="360px" />
          <span className="glass-chip absolute bottom-3 left-3 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em]">{vehicle.category_display}</span>
        </div>
      )}
      <div className="p-5">
        <h3 className="font-display text-2xl font-bold">{t("booking.priceSummary")}</h3>
        <dl className="mt-2 divide-y divide-line">
          {showCustomer && [
            ["name", t("booking.fullName"), s.customer.full_name],
            ["phone", t("booking.flow.whatsapp"), s.customer.phone],
            ["email", t("booking.email"), s.customer.email],
          ].map(([key, label, value]) => <Row key={key} label={label} sub={(value || "").trim() || "—"} />)}
          <Row label={t("booking.vehicle")}
            sub={vehicle ? `${vehicle.name}${q ? ` · ${q.rental_days} × ${usd(q.daily_rate)}` : ""}` : "—"}
            value={q ? usd(q.rental_total) : null} {...edit(STEPS.CAR, t("booking.vehicle"))} />
          <Row label={t("booking.flow.whenLabel")}
            sub={s.pickup_date && s.return_date
              ? `${fmtDate(s.pickup_date)} ${s.pickup_time} → ${fmtDate(s.return_date)} ${s.return_time}`
              : "—"}
            value={q ? t("booking.durationDays", { count: q.rental_days }) : null}
            {...edit(STEPS.CAR, t("booking.flow.whenLabel"))} />
          <Row label={t("booking.pickupLocation")} sub={legText(s.pickup, t) || "—"} value={q ? fee(q.pickup_fee) : null}
            {...edit(STEPS.LOCATIONS, t("booking.pickupLocation"))} />
          <Row label={t("booking.returnLocation")} sub={legText(ret, t) || "—"} value={q ? fee(q.return_fee) : null}
            {...edit(STEPS.LOCATIONS, t("booking.returnLocation"))} />
          {s.pickup.spot === "AIRPORT" && s.flight_number?.trim() && (
            <Row label={t("booking.flightNumber")} sub={s.flight_number.trim().toUpperCase()} />
          )}
          {extraLines.length > 0 ? extraLines.map((line, index) => (
            <Row key={line.code}
              label={index === 0 ? t("booking.review.extras") : ""}
              sub={`${extraLabel(options.extras.find((x) => x.code === line.code) || { code: line.code, name: line.description }, t)}${
                isPerDay(line.pricing_type)
                  ? `${line.pricing_type === "PER_DAY" ? "" : ` × ${line.quantity}`} · ${t("booking.durationDays", { count: q.rental_days })}`
                  : line.quantity > 1 ? ` × ${line.quantity}` : ""}`}
              value={usd(line.total)} {...(index === 0 ? edit(STEPS.EXTRAS, t("booking.review.extras")) : {})} />
          )) : (
            <Row label={t("booking.review.extras")} sub={t("booking.review.none")} {...edit(STEPS.EXTRAS, t("booking.review.extras"))} />
          )}
          {q && Number(q.tax_amount) > 0 && <Row label={`${q.tax_label || t("booking.tax")} (${q.tax_rate}%)`} value={usd(q.tax_amount)} />}
        </dl>
        {q ? (
          <div className="mt-3 flex items-baseline justify-between gap-3 rounded-xl bg-navy-900 px-4 py-3 text-white">
            <span className="text-sm font-semibold">{t("booking.total")}</span>
            <span className="font-display text-3xl font-bold tabular-nums"><AnimatedPrice value={q.grand_total} format={usd} /></span>
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">{price?.error ? t("booking.priceConfigError") : t("booking.quoteHelp")}</p>
        )}
        {q && <p className="mt-2 text-xs text-muted">{t("booking.flow.serverCheck")}</p>}
      </div>
    </div>
  );
}

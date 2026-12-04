import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Briefcase, Cog, DoorOpen, RefreshCw, Users } from "lucide-react";
import { cx, rentalDays, usd } from "../../lib/format";
import { VehicleImage } from "../VehicleCard";
import { FieldError, SelectCard, StepHeading } from "./controls";
import DatesPanel from "./DatesStep";

// Filters are derived from the real catalogue; a filter with no matching car is hidden.
const BUDGET_MAX_PER_DAY = 25;
const FILTERS = [
  { id: "all", test: () => true },
  { id: "4x4", test: (v) => v.category === "4X4" },
  { id: "suv", test: (v) => v.category === "SUV" || v.category === "COMPACT_SUV" },
  { id: "family", test: (v) => v.passenger_capacity >= 6 },
  { id: "budget", test: (v) => Number(v.price_per_day) <= BUDGET_MAX_PER_DAY },
];

function Spec({ icon: Icon, children, label }) {
  if (children == null || children === "") return null;
  return (
    <span className="inline-flex items-center gap-1" title={label}>
      <Icon className="size-3.5 text-navy-600" aria-hidden />
      <span className="sr-only">{label}: </span>{children}
    </span>
  );
}

function Specs({ v, t }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
      <Spec icon={Users} label={t("vehicle.seats", { defaultValue: "Seats" })}>{v.passenger_capacity}</Spec>
      <Spec icon={Cog} label={t("booking.flow.transmission")}>{v.transmission_display}</Spec>
      <Spec icon={Briefcase} label={t("booking.flow.luggage")}>{v.luggage_capacity}</Spec>
      <Spec icon={DoorOpen} label={t("booking.flow.doors")}>{v.doors}</Spec>
    </span>
  );
}

function PriceBlock({ v, days, t }) {
  const total = days > 0 ? Number(v.price_per_day) * days : null;
  return (
    <span className="shrink-0 pr-1 text-right">
      <span className="block font-display text-xl font-bold leading-none text-navy-900 tabular-nums sm:text-2xl">{usd(v.price_per_day)}</span>
      <span className="mt-1 block text-[11px] text-muted">{t("vehicle.perDay")}</span>
      {total != null && <span className="block text-[11px] font-semibold text-navy-700 tabular-nums">{t("booking.flow.forDays", { total: usd(total), count: days })}</span>}
    </span>
  );
}

/** Step 1: choose the car, then the pickup and return dates and times. */
export default function VehicleStep({ s, up, vehicles, options, errors }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("all");
  const selected = vehicles.find((v) => v.slug === s.vehicle);
  const [listOpen, setListOpen] = useState(!selected);
  const datesRef = useRef(null);
  const days = rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time);
  const filters = useMemo(() => FILTERS.filter((f) => vehicles.some(f.test)), [vehicles]);
  const active = filters.find((f) => f.id === filter) || filters[0];
  const list = useMemo(() => vehicles.filter(active.test)
    .sort((a, b) => Number(a.price_per_day) - Number(b.price_per_day)), [vehicles, active]);
  const choose = (slug) => {
    up({ vehicle: slug });
    setListOpen(false);
    requestAnimationFrame(() => datesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  const showList = listOpen || !selected;

  return (
    <div>
      <StepHeading title={t("booking.flow.carTitle")} lead={t("booking.flow.carLead")} />

      {showList ? (
        <div className="step-pane">
          <div className="-mx-1 mb-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="toolbar" aria-label={t("booking.flow.filterLabel")}>
            {filters.map((f) => (
              <button key={f.id} type="button" aria-pressed={active.id === f.id} onClick={() => setFilter(f.id)}
                className={cx("min-h-10 shrink-0 rounded-full border px-4 text-sm font-semibold transition",
                  active.id === f.id ? "border-navy-900 bg-navy-900 text-white shadow-[0_8px_18px_-10px_rgb(4_31_112/0.7)]" : "border-line bg-white text-navy-900 hover:border-navy-600")}>
                {t(`booking.flow.filters.${f.id}`, { price: `$${BUDGET_MAX_PER_DAY}` })}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label={t("booking.vehicle")} aria-invalid={!!errors.vehicle}
            aria-describedby={errors.vehicle ? "vehicle-error" : undefined} className="grid grid-cols-1 gap-3">
            {list.map((v) => {
              const unavailable = v.availability_status && v.availability_status !== "AVAILABLE";
              return (
                <SelectCard key={v.slug} selected={s.vehicle === v.slug} disabled={unavailable} className="flex min-w-0 items-center gap-3 p-2.5 sm:gap-4"
                  onSelect={() => choose(v.slug)} aria-label={`${v.name}, ${usd(v.price_per_day)} ${t("vehicle.perDay")}`}>
                  <span className="relative aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-xl bg-sand-100 sm:w-36">
                    <VehicleImage vehicle={v} className="size-full object-cover transition duration-500 group-hover:scale-105" sizes="144px" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-navy-900">{v.name}</span>
                    <Specs v={v} t={t} />
                    <span className="mt-1.5 inline-flex rounded-full bg-navy-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-700">{v.category_display}</span>
                  </span>
                  <PriceBlock v={v} days={days} t={t} />
                </SelectCard>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="step-pane flex min-w-0 flex-col gap-3 rounded-2xl border-2 border-orange-400 bg-white p-3 shadow-[0_16px_34px_-22px_rgb(253_102_3/0.65)] sm:flex-row sm:items-center sm:gap-4">
          <span className="relative aspect-[16/9] w-full shrink-0 overflow-hidden rounded-xl bg-sand-100 sm:aspect-[4/3] sm:w-44">
            <VehicleImage vehicle={selected} className="size-full object-cover" sizes="(min-width: 640px) 176px, 100vw" />
          </span>
          <span className="flex min-w-0 flex-1 items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-navy-700">{t("booking.flow.yourCar")}</span>
              <span className="block truncate font-display text-xl font-bold text-navy-900">{selected.name}</span>
              <Specs v={selected} t={t} />
            </span>
            <PriceBlock v={selected} days={days} t={t} />
          </span>
          <button type="button" onClick={() => setListOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-white px-4 text-sm font-semibold text-navy-900 transition hover:border-navy-600 hover:bg-navy-50">
            <RefreshCw className="size-4" aria-hidden /> {t("booking.flow.changeCar")}
          </button>
        </div>
      )}
      <FieldError id="vehicle-error">{errors.vehicle}</FieldError>

      <div ref={datesRef} className="mt-8 scroll-mt-24 border-t border-line pt-6">
        <DatesPanel s={s} up={up} options={options} errors={errors} />
      </div>
    </div>
  );
}

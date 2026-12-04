import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Briefcase, Cog, DoorOpen, Users } from "lucide-react";
import { cx, rentalDays, usd } from "../../lib/format";
import { VehicleImage } from "../VehicleCard";
import { FieldError, SelectCard, StepHeading } from "./controls";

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
  return (
    <span className="inline-flex items-center gap-1" title={label}>
      <Icon className="size-3.5 text-navy-600" aria-hidden />
      <span className="sr-only">{label}: </span>{children}
    </span>
  );
}

export default function VehicleStep({ s, up, vehicles, errors }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState("all");
  const days = rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time);
  const filters = useMemo(() => FILTERS.filter((f) => vehicles.some(f.test)), [vehicles]);
  const active = filters.find((f) => f.id === filter) || filters[0];
  const list = useMemo(() => vehicles.filter(active.test)
    .sort((a, b) => Number(a.price_per_day) - Number(b.price_per_day)), [vehicles, active]);
  return (
    <div>
      <StepHeading title={t("booking.flow.vehicleTitle")} lead={t("booking.flow.vehicleLead")} />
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
          const selected = s.vehicle === v.slug;
          const unavailable = v.availability_status && v.availability_status !== "AVAILABLE";
          const total = days > 0 ? Number(v.price_per_day) * days : null;
          return (
            <SelectCard key={v.slug} selected={selected} disabled={unavailable} className="flex min-w-0 items-center gap-3 p-2.5 sm:gap-4"
              onSelect={() => up({ vehicle: v.slug })} aria-label={`${v.name}, ${usd(v.price_per_day)} ${t("vehicle.perDay")}`}>
              <span className="relative aspect-[4/3] w-28 shrink-0 overflow-hidden rounded-xl bg-sand-100 sm:w-32">
                <VehicleImage vehicle={v} className="size-full object-cover transition duration-500 group-hover:scale-105" sizes="128px" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-navy-900">{v.name}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <Spec icon={Users} label={t("vehicle.seats", { defaultValue: "Seats" })}>{v.passenger_capacity}</Spec>
                  <Spec icon={Briefcase} label={t("booking.flow.luggage")}>{v.luggage_capacity}</Spec>
                  <Spec icon={DoorOpen} label={t("booking.flow.doors")}>{v.doors}</Spec>
                  <Spec icon={Cog} label={t("booking.flow.transmission")}>{v.transmission_display}</Spec>
                </span>
                <span className="mt-1.5 inline-flex rounded-full bg-navy-50 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-navy-700">{v.category_display}</span>
              </span>
              <span className="shrink-0 pr-1 text-right">
                {total != null ? (
                  <>
                    <span className="block font-display text-xl font-bold leading-none text-navy-900 tabular-nums sm:text-2xl">{usd(total)}</span>
                    <span className="mt-1 block text-[11px] text-muted">{t("booking.durationDays", { count: days })}</span>
                    <span className="block text-[11px] text-muted tabular-nums">{usd(v.price_per_day)} {t("vehicle.perDay")}</span>
                  </>
                ) : (
                  <>
                    <span className="block font-display text-xl font-bold leading-none text-navy-900 tabular-nums">{usd(v.price_per_day)}</span>
                    <span className="mt-1 block text-[11px] text-muted">{t("vehicle.perDay")}</span>
                  </>
                )}
              </span>
            </SelectCard>
          );
        })}
      </div>
      <FieldError id="vehicle-error">{errors.vehicle}</FieldError>
    </div>
  );
}

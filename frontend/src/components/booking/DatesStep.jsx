import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ArrowRight, CalendarDays, ChevronDown, Clock, PlaneLanding } from "lucide-react";
import { cx, fmtDate, rentalDays, todayISO } from "../../lib/format";
import { Field } from "../ui";
import { StepHeading } from "./controls";

const TIME_SLOTS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);

/** Add whole days to a YYYY-MM-DD date without timezone or DST drift. */
export function addDays(iso, days) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return "";
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function TimeSelect({ value, onChange, ...a }) {
  const slots = TIME_SLOTS.includes(value) || !value ? TIME_SLOTS : [...TIME_SLOTS, value].sort();
  return (
    <select {...a} className="input appearance-none" value={value} onChange={(e) => onChange(e.target.value)}>
      {slots.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
    </select>
  );
}

function Leg({ icon: Icon, title, date, time, minDate, onDate, onTime, dateError, timeError, dateLabel, timeLabel }) {
  return (
    <div className="rounded-2xl border border-line bg-white/80 p-4">
      <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-navy-700">
        <Icon className="size-4 text-navy-600" aria-hidden /> {title}
      </p>
      <div className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-3">
        <Field label={dateLabel} required error={dateError}>
          {(a) => <input {...a} type="date" min={minDate} className="input" value={date} onChange={(e) => onDate(e.target.value)} />}
        </Field>
        <Field label={timeLabel} required error={timeError}>
          {(a) => <TimeSelect {...a} value={time} onChange={onTime} />}
        </Field>
      </div>
    </div>
  );
}

export default function DatesStep({ s, up, upFlight, options, errors }) {
  const { t } = useTranslation();
  const [flightOpen, setFlightOpen] = useState(!!(s.flight.flight_number || s.flight.airline_name));
  const days = rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time);
  const shortcuts = [3, 7, 14].filter((n) => n <= (options.max_rental_days || 30));
  const today = todayISO();
  return (
    <div>
      <StepHeading title={t("booking.flow.datesTitle")} lead={t("booking.flow.datesLead")} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Leg icon={CalendarDays} title={t("booking.flow.pickupLeg")} date={s.pickup_date} time={s.pickup_time} minDate={today}
          dateLabel={t("booking.pickupDate")} timeLabel={t("booking.pickupTime")}
          dateError={errors.pickup_date} timeError={errors.pickup_time}
          onDate={(pickup_date) => up({
            pickup_date,
            ...(s.return_date && pickup_date && s.return_date < pickup_date ? { return_date: "" } : {}),
          })}
          onTime={(pickup_time) => up({ pickup_time })} />
        <Leg icon={Clock} title={t("booking.flow.returnLeg")} date={s.return_date} time={s.return_time}
          minDate={s.pickup_date || today}
          dateLabel={t("booking.returnDate")} timeLabel={t("booking.returnTime")}
          dateError={errors.return_date} timeError={errors.return_time}
          onDate={(return_date) => up({ return_date })} onTime={(return_time) => up({ return_time })} />
      </div>

      {s.pickup_date && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">{t("booking.flow.quickPick")}</span>
          {shortcuts.map((n) => {
            const target = addDays(s.pickup_date, n);
            const active = s.return_date === target && s.return_time === s.pickup_time;
            return (
              <button key={n} type="button" aria-pressed={active}
                onClick={() => up({ return_date: target, return_time: s.pickup_time })}
                className={cx("min-h-10 rounded-full border px-4 text-sm font-semibold transition",
                  active ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-white text-navy-900 hover:border-navy-600")}>
                {t("booking.durationDays", { count: n })}
              </button>
            );
          })}
        </div>
      )}

      <div aria-live="polite">
        {days > 0 && (
          <div className="step-pane mt-5 flex flex-col gap-3 rounded-2xl bg-navy-900 p-4 text-white sm:flex-row sm:items-center sm:justify-between">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
              <span className="font-semibold">{fmtDate(s.pickup_date, { weekday: "short", day: "numeric", month: "short" })} · {s.pickup_time}</span>
              <ArrowRight className="size-4 text-orange-300" aria-hidden />
              <span className="font-semibold">{fmtDate(s.return_date, { weekday: "short", day: "numeric", month: "short" })} · {s.return_time}</span>
            </p>
            <p className="shrink-0">
              <span className="font-display text-3xl font-bold leading-none">{days}</span>
              <span className="ml-1.5 text-sm text-white/80">{t("booking.flow.rentalDaysUnit", { count: days })}</span>
            </p>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">{t("booking.durationRule")}</p>

      {s.pickup.spot === "AIRPORT" && (
        <div className="mt-6 rounded-2xl border border-line bg-white/70">
          <button type="button" aria-expanded={flightOpen} onClick={() => setFlightOpen((open) => !open)}
            className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left">
            <span className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-xl bg-navy-50 text-navy-700"><PlaneLanding className="size-5" aria-hidden /></span>
              <span>
                <span className="block font-semibold text-navy-900">{t("booking.flow.flightTitle")}</span>
                <span className="block text-xs text-muted">{t("booking.flightOptional")}</span>
              </span>
            </span>
            <ChevronDown className={cx("size-5 shrink-0 text-navy-700 transition", flightOpen && "rotate-180")} aria-hidden />
          </button>
          {flightOpen && (
            <div className="step-pane grid grid-cols-1 gap-4 border-t border-line p-4 sm:grid-cols-2">
              <Field label={t("booking.airline")}>{(a) => <input {...a} className="input" value={s.flight.airline_name} maxLength={80} onChange={(e) => upFlight("airline_name", e.target.value)} />}</Field>
              <Field label={t("booking.flightNumber")} error={errors["flight.flight_number"]}>{(a) => <input {...a} className="input uppercase" placeholder={t("booking.flightExample")} value={s.flight.flight_number} maxLength={20} onChange={(e) => upFlight("flight_number", e.target.value)} />}</Field>
              <Field label={t("booking.arrivalDate")}>{(a) => <input {...a} type="date" className="input" value={s.flight.arrival_date} onChange={(e) => upFlight("arrival_date", e.target.value)} />}</Field>
              <Field label={t("booking.arrivalTime")}>{(a) => <input {...a} type="time" className="input" value={s.flight.arrival_time} onChange={(e) => upFlight("arrival_time", e.target.value)} />}</Field>
              <Field label={t("booking.flightNotes")} className="sm:col-span-2">{(a) => <textarea {...a} rows={2} className="input" value={s.flight.notes} maxLength={1000} onChange={(e) => upFlight("notes", e.target.value)} />}</Field>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

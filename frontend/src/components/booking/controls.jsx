import { useTranslation } from "react-i18next";
import { Check, Minus, Plus } from "lucide-react";
import { cx, usd } from "../../lib/format";

export function StepHeading({ title, lead }) {
  return (
    <div className="mb-5">
      <h2 className="font-display text-[1.85rem] font-bold leading-tight sm:text-4xl">{title}</h2>
      {lead && <p className="mt-1.5 text-sm text-muted sm:text-[15px]">{lead}</p>}
    </div>
  );
}

export function FieldError({ id, children }) {
  if (!children) return null;
  return <p id={id} className="mt-2 text-sm font-medium text-red-600" role="alert">{children}</p>;
}

/** "Free" or "+$20.00" pill used on location cards. */
export function FeePill({ fee, className }) {
  const { t } = useTranslation();
  const paid = Number(fee) > 0;
  return (
    <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums",
      paid ? "bg-gold-300/35 text-navy-950 ring-1 ring-inset ring-gold-400/60" : "bg-navy-50 text-navy-700 ring-1 ring-inset ring-navy-100",
      className)}>
      {paid ? `+${usd(fee)}` : t("booking.free")}
    </span>
  );
}

/**
 * A large touch-friendly option. Renders as a radio (single choice) or a
 * checkbox-style toggle depending on `role`.
 */
export function SelectCard({ selected, onSelect, role = "radio", className, children, disabled, ...rest }) {
  return (
    <button type="button" role={role} aria-checked={selected} disabled={disabled} onClick={onSelect}
      className={cx(
        "group relative w-full rounded-2xl border-2 bg-white/80 p-4 text-left transition duration-300 ease-[var(--ease-out-soft)]",
        "focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        selected
          ? "border-orange-400 bg-white shadow-[0_16px_34px_-20px_rgb(253_102_3/0.65)]"
          : "border-line hover:-translate-y-0.5 hover:border-navy-200 hover:bg-white hover:shadow-[var(--shadow-card)]",
        className,
      )} {...rest}>
      {selected && (
        <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-navy-900 text-white shadow-md ring-2 ring-white" aria-hidden>
          <Check className="size-3.5" strokeWidth={3} />
        </span>
      )}
      {children}
    </button>
  );
}

export function Qty({ value, min = 0, max, onChange, label }) {
  const { t } = useTranslation();
  return (
    <div className="inline-flex items-center gap-1 rounded-full border border-line bg-white p-1 shadow-[0_1px_0_rgb(4_31_112/0.03)]" role="group" aria-label={label}>
      <button type="button" className="grid size-10 place-items-center rounded-full text-navy-900 transition hover:bg-navy-50 disabled:opacity-35"
        onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label={t("booking.fewer", { label })}>
        <Minus className="size-4" aria-hidden />
      </button>
      <output className="w-7 text-center text-base font-bold tabular-nums text-navy-900" aria-live="polite">{value}</output>
      <button type="button" className="grid size-10 place-items-center rounded-full text-navy-900 transition hover:bg-navy-50 disabled:opacity-35"
        onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={t("booking.more", { label })}>
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function Toggle({ checked, onChange, label, description, id }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center gap-3.5">
      <span className="relative inline-flex shrink-0">
        <input id={id} type="checkbox" role="switch" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="h-8 w-14 rounded-full bg-navy-900/15 transition peer-checked:bg-navy-900 peer-focus-visible:ring-4 peer-focus-visible:ring-orange-400/40" aria-hidden />
        <span className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-white text-navy-900 shadow transition duration-300 ease-[var(--ease-spring)] peer-checked:translate-x-6" aria-hidden>
          {checked && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      </span>
      <span>
        <span className="block font-semibold text-navy-900">{label}</span>
        {description && <span className="block text-sm text-muted">{description}</span>}
      </span>
    </label>
  );
}

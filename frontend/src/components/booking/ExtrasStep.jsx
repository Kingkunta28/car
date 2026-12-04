import { useTranslation } from "react-i18next";
import { Baby, IdCard, MessageCircle, PackagePlus } from "lucide-react";
import { cx, usd } from "../../lib/format";
import { babySeatText, extraMath, isPerDay } from "../../lib/content";
import { Alert } from "../ui";
import { FieldError, Qty, SelectCard, StepHeading } from "./controls";

export function extraLabel(extra, t) {
  if (!extra) return "";
  const key = { baby_seat: "booking.babySeats", driving_permit: "booking.flow.permitName", outside_zone_delivery: "booking.deliveryFee" }[extra.code];
  return key ? t(key) : extra.name;
}

function ExtraCard({ icon: Icon, title, price, description, control, selected, footer, note }) {
  return (
    <div className={cx("rounded-2xl border-2 bg-white/85 p-4 transition duration-300",
      selected ? "border-orange-400 shadow-[0_16px_34px_-22px_rgb(253_102_3/0.65)]" : "border-line")}>
      <div className="flex items-start gap-3.5">
        <span className={cx("grid size-11 shrink-0 place-items-center rounded-xl transition", selected ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-700")}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
            <div className="min-w-0">
              <h3 className="font-sans text-base font-semibold text-navy-900">{title}</h3>
              <p className="text-sm font-semibold text-navy-700">{price}</p>
            </div>
            {control}
          </div>
          {description && <p className="mt-1.5 text-sm leading-relaxed text-muted">{description}</p>}
          {footer && <p className="mt-2 text-sm font-semibold text-navy-900" aria-live="polite">{footer}</p>}
          {note && selected && (
            <p className="step-pane mt-3 flex items-start gap-2 rounded-xl bg-navy-50 px-3 py-2.5 text-sm text-navy-900">
              <MessageCircle className="mt-0.5 size-4 shrink-0 text-navy-600" aria-hidden /> {note}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/** Step 3: optional services with plus/minus quantities. Nothing here is required. */
export default function ExtrasStep({ s, setExtra, options, price, errors }) {
  const { t } = useTranslation();
  const permit = options.extras.find((x) => x.code === "driving_permit");
  const babySeat = options.extras.find((x) => x.code === "baby_seat");
  const others = options.extras.filter((x) => !["baby_seat", "driving_permit"].includes(x.code));
  const lineFor = (code) => price.lines?.find((line) => line.code === code);
  const permitCount = s.extras.driving_permit || 0;
  const permitLine = lineFor("driving_permit");
  const seatLine = lineFor("baby_seat");

  return (
    <div>
      <StepHeading title={t("booking.flow.extrasTitle")} lead={t("booking.flow.extrasLead")} />
      {options.isFallback && <Alert tone="info" className="mb-4">{t("booking.extrasFallback")}</Alert>}
      <div className="space-y-3">
        {permit && (
          <ExtraCard icon={IdCard} title={extraLabel(permit, t)} selected={permitCount > 0}
            price={t("booking.permitPerDriver", { price: usd(permit.price) })}
            description={t("booking.permitDescription")}
            control={<Qty label={extraLabel(permit, t)} value={permitCount} max={permit.max_quantity || 10}
              onChange={(q) => setExtra("driving_permit", q)} />}
            footer={permitLine && permitLine.quantity > 1 && t("booking.flow.permitMath", {
              count: permitLine.quantity, price: usd(permitLine.unit_price), total: usd(permitLine.total),
            })}
            note={t("booking.flow.permitNote")} />
        )}

        {babySeat && (
          <ExtraCard icon={Baby} title={t("booking.babySeats")} selected={(s.extras.baby_seat || 0) > 0}
            price={babySeatText(options, t)}
            control={<Qty label={t("booking.babySeats")} value={s.extras.baby_seat || 0} max={babySeat.max_quantity} onChange={(q) => setExtra("baby_seat", q)} />}
            footer={seatLine && extraMath(seatLine, price.rental_days, t)} />
        )}

        {others.map((x) => {
          const qty = s.extras[x.code] || 0;
          const line = lineFor(x.code);
          const priceText = `${usd(x.price)} ${t(`booking.pricing.${x.pricing_type}`, { defaultValue: x.pricing_type_display || "" })}`.trim();
          if (x.max_quantity > 1) {
            return (
              <ExtraCard key={x.code} icon={PackagePlus} title={extraLabel(x, t)} selected={qty > 0} price={priceText} description={x.description}
                control={<Qty label={extraLabel(x, t)} value={qty} max={x.max_quantity} onChange={(q) => setExtra(x.code, q)} />}
                footer={line && (isPerDay(line.pricing_type) || line.quantity > 1) && extraMath(line, price.rental_days, t)} />
            );
          }
          return (
            <SelectCard key={x.code} role="checkbox" selected={qty > 0} onSelect={() => setExtra(x.code, qty ? 0 : 1)} className="flex items-start gap-3.5">
              <span className={cx("grid size-11 shrink-0 place-items-center rounded-xl", qty ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-700")}>
                <PackagePlus className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-navy-900">{extraLabel(x, t)}</span>
                <span className="block text-sm font-semibold text-navy-700">{priceText}</span>
                {x.description && <span className="mt-1 block text-sm text-muted">{x.description}</span>}
                {line && <span className="mt-1 block text-sm font-semibold text-navy-900">{usd(line.total)}</span>}
              </span>
              <span className="shrink-0 rounded-full border border-line px-3 py-1 text-sm font-semibold text-navy-900">
                {qty ? t("booking.flow.added") : t("booking.flow.add")}
              </span>
            </SelectCard>
          );
        })}
        <FieldError>{errors.extras}</FieldError>
      </div>
      <p className="mt-4 text-sm text-muted">{t("booking.flow.extrasOptional")}</p>
    </div>
  );
}

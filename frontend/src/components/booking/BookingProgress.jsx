import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import { cx } from "../../lib/format";

export const STEP_KEYS = ["location", "dates", "vehicle", "extras", "details"];

/** Five-step indicator. Completed steps (and steps already reached) can be revisited. */
export default function BookingProgress({ step, canOpen, onJump }) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("booking.progress")} className="mb-6">
      <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
        {STEP_KEYS.map((key, i) => {
          const done = i < step;
          const current = i === step;
          const label = t(`booking.flow.steps.${key}`);
          const enabled = !current && canOpen(i);
          return (
            <li key={key} className="min-w-0">
              <button type="button" disabled={!enabled} onClick={() => onJump(i)}
                aria-current={current ? "step" : undefined}
                aria-label={t("booking.stepLabel", { number: i + 1, label })}
                className="group block w-full text-left disabled:cursor-default">
                <span className={cx("block h-1.5 rounded-full transition-all duration-500",
                  done ? "bg-navy-900 group-enabled:group-hover:bg-navy-600"
                    : current ? "bg-gradient-to-r from-orange-400 to-gold-300 shadow-[0_0_14px_rgb(253_102_3/0.5)]"
                      : "bg-navy-900/10")} />
                <span className={cx("mt-2 flex items-center gap-1 truncate text-[11px] font-semibold sm:text-xs",
                  current ? "text-navy-900" : done ? "text-navy-700" : "text-muted/80")}>
                  {done ? <Check className="size-3 shrink-0" strokeWidth={3} aria-hidden />
                    : <span className="hidden tabular-nums sm:inline" aria-hidden>{i + 1}.</span>}
                  <span className="truncate">{label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">{t("booking.stepOf", { current: step + 1, total: STEP_KEYS.length })}</p>
    </nav>
  );
}

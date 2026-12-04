import { useTranslation } from "react-i18next";
import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import { cx, usd } from "../../lib/format";
import { AnimatedPrice } from "../Motion";

/**
 * Fixed bottom bar: live total on the left, Back / Continue (or Confirm) on
 * the right. The page reserves matching bottom padding so nothing is hidden.
 */
export default function BookingBar({ total, days, isFirst, isLast, submitting, onBack, onNext, message }) {
  const { t } = useTranslation();
  const hasTotal = Number(total) > 0;
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto max-w-6xl px-2 pb-2 sm:px-6 sm:pb-4">
        <div className="pointer-events-auto rounded-[1.4rem] border border-white/70 bg-white/85 p-2.5 shadow-[0_-8px_40px_-12px_rgb(4_31_112/0.35)] backdrop-blur-xl sm:p-3">
          {message && (
            <p className="mb-2 rounded-lg bg-red-50 px-3 py-1.5 text-center text-xs font-semibold text-red-700 sm:text-sm" role="alert">{message}</p>
          )}
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="min-w-0 flex-1 pl-2" aria-live="polite">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted">{t("booking.flow.total")}</p>
              {hasTotal ? (
                <p className="font-display text-2xl font-bold leading-none text-navy-900 tabular-nums sm:text-3xl">
                  <AnimatedPrice value={total} format={usd} />
                </p>
              ) : (
                <p className="text-xs leading-snug text-muted sm:text-sm">{t("booking.quoteHelp")}</p>
              )}
              {hasTotal && days > 0 && <p className="truncate text-[11px] text-muted">{t("booking.durationDays", { count: days })}</p>}
            </div>
            {!isFirst && (
              <button type="button" onClick={onBack} disabled={submitting}
                className="inline-flex min-h-12 items-center gap-1.5 rounded-full border border-line bg-white px-4 text-sm font-semibold text-navy-900 transition hover:border-navy-600 hover:bg-navy-50 disabled:opacity-50 sm:px-5">
                <ArrowLeft className="size-4" aria-hidden /> <span>{t("actions.back")}</span>
              </button>
            )}
            <button type="button" onClick={onNext} disabled={submitting}
              className={cx("group inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-sm font-bold transition active:scale-[0.98] disabled:opacity-70 sm:px-7 sm:text-base",
                isLast
                  ? "uppercase tracking-[0.06em] bg-gradient-to-r from-orange-400 to-orange-300 text-navy-950 shadow-[0_12px_28px_-12px_rgb(253_102_3/0.85)] hover:from-orange-300 hover:to-gold-300"
                  : "bg-navy-900 text-white shadow-[0_12px_28px_-14px_rgb(4_31_112/0.8)] hover:bg-navy-800")}>
              {isLast ? (
                <>
                  {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Check className="size-4" aria-hidden />}
                  {submitting ? t("booking.flow.confirming") : t("booking.flow.confirm")}
                </>
              ) : (
                <>{t("actions.continue")} <ArrowRight className="arrow size-4" aria-hidden /></>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

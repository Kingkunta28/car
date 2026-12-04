import { useTranslation } from "react-i18next";
import { Banknote, ShieldCheck } from "lucide-react";
import { Field } from "../ui";
import BookingSummary from "./BookingSummary";
import { FieldError, SelectCard, StepHeading } from "./controls";

export default function DetailsStep({ s, upCustomer, up, errors, price, vehicle, options, onJump }) {
  const { t } = useTranslation();
  return (
    <div>
      <StepHeading title={t("booking.flow.detailsTitle")} lead={t("booking.flow.detailsLead")} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t("booking.fullName")} required error={errors["customer.full_name"]} className="sm:col-span-2">
          {(a) => <input {...a} className="input" autoComplete="name" maxLength={120} value={s.customer.full_name}
            onChange={(e) => upCustomer("full_name", e.target.value)} />}
        </Field>
        <Field label={t("booking.flow.whatsapp")} required error={errors["customer.phone"]} hint={t("booking.flow.whatsappHint")}>
          {(a) => <input {...a} type="tel" inputMode="tel" className="input" autoComplete="tel" placeholder="+255 777 123 456" maxLength={25}
            value={s.customer.phone} onChange={(e) => upCustomer("phone", e.target.value)} />}
        </Field>
        <Field label={t("booking.email")} required error={errors["customer.email"]} hint={t("booking.emailHint")}>
          {(a) => <input {...a} type="email" inputMode="email" className="input" autoComplete="email" maxLength={254}
            value={s.customer.email} onChange={(e) => upCustomer("email", e.target.value)} />}
        </Field>
        <Field label={t("booking.flow.country")} error={errors["customer.nationality"]}>
          {(a) => <input {...a} className="input" autoComplete="country-name" maxLength={80} value={s.customer.nationality}
            onChange={(e) => upCustomer("nationality", e.target.value)} />}
        </Field>
        <Field label={t("booking.additionalInfo")} className="sm:col-span-2">
          {(a) => <textarea {...a} rows={2} maxLength={2000} className="input" value={s.customer.additional_info}
            onChange={(e) => upCustomer("additional_info", e.target.value)} />}
        </Field>
      </div>

      <fieldset className="mt-7">
        <legend className="mb-3 font-sans text-base font-semibold text-navy-900">{t("booking.flow.payTitle")}</legend>
        <div role="radiogroup" aria-invalid={!!errors.payment_method}>
          <SelectCard selected={s.payment_method === "MANUAL"} onSelect={() => up({ payment_method: "MANUAL" })} className="flex items-start gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-white"><Banknote className="size-5" aria-hidden /></span>
            <span>
              <span className="block font-semibold text-navy-900">{t("booking.flow.payAtPickup")}</span>
              <span className="mt-0.5 block text-sm text-muted">{t("booking.manualDescription")}</span>
            </span>
          </SelectCard>
        </div>
        <FieldError>{errors.payment_method}</FieldError>
      </fieldset>

      <div className="mt-7 lg:hidden">
        <BookingSummary s={s} price={price} vehicle={vehicle} options={options} onJump={onJump} />
      </div>

      <label className="mt-6 flex gap-3 text-sm leading-relaxed text-navy-900">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-navy-900" checked={s.accept_terms}
          onChange={(e) => up({ accept_terms: e.target.checked })} aria-invalid={!!errors.accept_terms}
          aria-describedby={errors.accept_terms ? "terms-error" : undefined} />
        <span>
          {t("booking.termsIntro")}{" "}
          <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-navy-700 underline underline-offset-2">{t("footer.terms")}</a>{" "}
          {t("booking.and")}{" "}
          <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-navy-700 underline underline-offset-2">{t("footer.privacy")}</a>
          {", "}{t("booking.termsConfirm")}
        </span>
      </label>
      <FieldError id="terms-error">{errors.accept_terms}</FieldError>
      <p className="mt-4 flex items-center gap-2 text-sm text-muted">
        <ShieldCheck className="size-4 shrink-0 text-navy-600" aria-hidden /> {t("booking.holdNotice", { hours: options.hold_hours })}
      </p>
    </div>
  );
}

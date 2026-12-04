import { useTranslation } from "react-i18next";
import { Banknote, Mail } from "lucide-react";
import { Field } from "../ui";
import BookingSummary from "./BookingSummary";
import { StepHeading } from "./controls";

/** Step 4: the only three details we ask for, how payment works, the full summary and the terms. */
export default function DetailsStep({ s, upCustomer, errors, price, vehicle, options, onJump }) {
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
          {(a) => <input {...a} type="tel" inputMode="tel" className="input" autoComplete="tel" placeholder="+44 7700 900123" maxLength={25}
            value={s.customer.phone} onChange={(e) => upCustomer("phone", e.target.value)} />}
        </Field>
        <Field label={t("booking.email")} required error={errors["customer.email"]} hint={t("booking.flow.emailHint")}>
          {(a) => <input {...a} type="email" inputMode="email" className="input" autoComplete="email" maxLength={254}
            value={s.customer.email} onChange={(e) => upCustomer("email", e.target.value)} />}
        </Field>
      </div>

      <div className="mt-6 flex items-start gap-3.5 rounded-2xl border-2 border-navy-900/10 bg-white/85 p-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-navy-900 text-white"><Banknote className="size-5" aria-hidden /></span>
        <span>
          <span className="block font-semibold text-navy-900">{t("booking.flow.payTitle")}</span>
          <span className="mt-0.5 block text-sm text-muted">{t("booking.flow.payDescription")}</span>
        </span>
      </div>

      <div className="mt-6 lg:hidden">
        <BookingSummary s={s} price={price} vehicle={vehicle} options={options} onJump={onJump} showCustomer />
      </div>

      <p className="mt-6 text-sm leading-relaxed text-navy-900">
        {t("booking.flow.termsAgree")}{" "}
        <a href="/terms" target="_blank" rel="noopener" className="font-semibold text-navy-700 underline underline-offset-2">{t("footer.terms")}</a>{" "}
        {t("booking.and")}{" "}
        <a href="/privacy" target="_blank" rel="noopener" className="font-semibold text-navy-700 underline underline-offset-2">{t("footer.privacy")}</a>.
      </p>
      <p className="mt-3 flex items-start gap-2 text-sm text-muted">
        <Mail className="mt-0.5 size-4 shrink-0 text-navy-600" aria-hidden /> {t("booking.flow.afterBooking")}
      </p>
    </div>
  );
}

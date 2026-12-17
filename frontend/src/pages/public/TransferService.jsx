import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MessageCircle, Route } from "lucide-react";
import { Button, Field } from "../../components/ui";
import PageHero from "../../components/PageHero";
import { getBusinessInfo } from "../../data/businessInfo";
import { useSite } from "../../lib/hooks";
import { Seo } from "../../lib/seo";
import { todayISO, whatsappLink } from "../../lib/format";

const EMPTY_TRANSFER = { fullName: "", pickup: "", destination: "", date: "", passengers: "" };

export default function TransferService() {
  const { t } = useTranslation();
  const { data: site } = useSite();
  const business = getBusinessInfo(site);
  const formRef = useRef(null);
  const [form, setForm] = useState(EMPTY_TRANSFER);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");

  const setField = (field, value) => {
    setForm((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) => ({ ...previous, [field]: "" }));
    setSubmitError("");
  };

  const submit = (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (form.fullName.trim().length < 2) nextErrors.fullName = t("transfer.validationName");
    if (form.pickup.trim().length < 2) nextErrors.pickup = t("transfer.validationPickup");
    if (form.destination.trim().length < 2) nextErrors.destination = t("transfer.validationDestination");
    if (!form.date || form.date < todayISO()) nextErrors.date = t("transfer.validationDate");
    if (!Number.isInteger(Number(form.passengers)) || Number(form.passengers) < 1)
      nextErrors.passengers = t("transfer.validationPassengers");
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.focus());
      return;
    }

    const message = [
      t("transfer.messageIntro"),
      `${t("transfer.fullName")}: ${form.fullName.trim()}`,
      `${t("transfer.pickupLocation")}: ${form.pickup.trim()}`,
      `${t("transfer.destination")}: ${form.destination.trim()}`,
      `${t("transfer.messageDate")}: ${form.date}`,
      `${t("transfer.passengers")}: ${form.passengers} ${t("transfer.messagePassengers", { count: Number(form.passengers) })}`,
      t("transfer.priceNote"),
    ].join("\n");
    const url = whatsappLink(business.whatsappNumber, message);
    if (!url) {
      setSubmitError(t("transfer.whatsappUnavailable"));
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <>
      <Seo path="/transfer" />
      <PageHero tone="sand" eyebrow={t("transfer.eyebrow")} title={t("transfer.title")} lead={t("transfer.lead")} />
      <section className="ambient py-10 sm:py-16">
        <div className="container-x">
          <div className="mx-auto max-w-3xl overflow-hidden rounded-[var(--radius-panel)] border border-line bg-white shadow-[var(--shadow-card)]">
            <div className="border-b border-line bg-sand-50/80 px-5 py-5 sm:px-8">
              <div className="flex items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-navy-900 text-orange-400">
                  <Route className="size-6" aria-hidden />
                </span>
                <div>
                  <h2 className="font-display text-2xl font-bold text-navy-900">{t("transfer.formTitle")}</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{t("transfer.formLead")}</p>
                </div>
              </div>
            </div>
            {/* noValidate: the translated messages below replace the browser's own
                bubbles, which appear in the browser's language, not the site's. */}
            <form ref={formRef} onSubmit={submit} noValidate className="space-y-5 p-5 sm:p-8">
              <Field label={t("transfer.fullName")} required error={errors.fullName}>
                {(props) => <input {...props} className="input" type="text" autoComplete="name" maxLength={120}
                  required value={form.fullName} onChange={(event) => setField("fullName", event.target.value)} />}
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t("transfer.pickupLocation")} required error={errors.pickup}>
                  {(props) => <input {...props} className="input" type="text" autoComplete="off" maxLength={180}
                    required value={form.pickup} onChange={(event) => setField("pickup", event.target.value)} />}
                </Field>
                <Field label={t("transfer.destination")} required error={errors.destination}>
                  {(props) => <input {...props} className="input" type="text" autoComplete="off" maxLength={180}
                    required value={form.destination} onChange={(event) => setField("destination", event.target.value)} />}
                </Field>
                <Field label={t("transfer.pickupDate")} required error={errors.date}>
                  {(props) => <input {...props} className="input" type="date" min={todayISO()} required
                    value={form.date} onChange={(event) => setField("date", event.target.value)} />}
                </Field>
                <Field label={t("transfer.passengers")} required error={errors.passengers}>
                  {(props) => <input {...props} className="input" type="number" inputMode="numeric" min={1} step={1}
                    required value={form.passengers} onChange={(event) => setField("passengers", event.target.value)} />}
                </Field>
              </div>
              {submitError && <p className="text-sm text-red-700" role="alert">{submitError}</p>}
              <div className="border-t border-line pt-5">
                <p className="mb-4 text-sm leading-relaxed text-muted">{t("transfer.priceNote")}</p>
                <Button type="submit" variant="whatsapp" size="lg" icon={MessageCircle} className="w-full sm:w-auto">
                  {t("transfer.submit")}
                </Button>
              </div>
            </form>
          </div>
          <div className="mx-auto mt-10 grid max-w-3xl gap-6 sm:mt-14 md:grid-cols-2">
            <section className="rounded-[var(--radius-panel)] border border-line bg-white p-6 sm:p-7">
              <h2 className="font-display text-2xl font-bold text-navy-900">{t("transfer.howTitle")}</h2>
              <ol className="mt-4 space-y-3">
                {["step1", "step2", "step3"].map((key, index) => (
                  <li key={key} className="flex gap-3 leading-relaxed text-muted">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-navy-900 text-sm font-bold text-orange-400" aria-hidden>{index + 1}</span>
                    <span>{t(`transfer.${key}`)}</span>
                  </li>
                ))}
              </ol>
            </section>
            <section className="rounded-[var(--radius-panel)] border border-line bg-white p-6 sm:p-7">
              <h2 className="font-display text-2xl font-bold text-navy-900">{t("transfer.routesTitle")}</h2>
              <p className="mt-4 leading-relaxed text-muted">{t("transfer.routesText")}</p>
              <p className="mt-4 text-muted">
                {t("transfer.selfDriveText")}{" "}
                <Link to="/fleet" className="link-u font-semibold text-navy-700">{t("transfer.selfDriveLink")}</Link>
              </p>
            </section>
          </div>
        </div>
      </section>
    </>
  );
}

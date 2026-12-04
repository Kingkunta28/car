import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Baby, FileCheck2, IdCard, Lock, PackagePlus, Upload } from "lucide-react";
import { cx, usd } from "../../lib/format";
import { babySeatText, extraMath, isPerDay } from "../../lib/content";
import { Alert, Button, Field } from "../ui";
import { FieldError, Qty, SelectCard, StepHeading } from "./controls";

const ALLOWED_TYPES = ["pdf", "jpg", "jpeg", "png", "webp"];

export function extraLabel(extra, t) {
  if (!extra) return "";
  const key = { baby_seat: "booking.babySeats", driving_permit: "booking.flow.permitName", outside_zone_delivery: "booking.deliveryFee" }[extra.code];
  return key ? t(key) : extra.name;
}

function FileDrop({ id, label, file, onFile, error, maxMb, uploading, progress }) {
  const { t } = useTranslation();
  const ref = useRef(null);
  const [fileError, setFileError] = useState("");
  const selectFile = (candidate) => {
    if (!candidate) return;
    const extension = candidate.name.split(".").pop()?.toLowerCase();
    if (!ALLOWED_TYPES.includes(extension)) { setFileError(t("booking.validation.fileType")); return; }
    if (candidate.size > maxMb * 1024 * 1024) { setFileError(t("booking.validation.fileSize", { size: maxMb })); return; }
    setFileError("");
    onFile(candidate);
  };
  const shownError = fileError || error;
  return (
    <div>
      <span className="label">{label} <span className="text-orange-600" aria-hidden>*</span></span>
      <button type="button" disabled={uploading} onClick={() => ref.current?.click()}
        aria-invalid={!!shownError} aria-describedby={`${id}-h`}
        className={cx("flex w-full min-w-0 items-center gap-3 rounded-xl border-2 border-dashed p-3.5 text-left transition",
          shownError ? "border-red-400 bg-red-50" : file ? "border-navy-600 bg-navy-50" : "border-line bg-white hover:border-navy-600")}>
        <span className={cx("grid size-10 shrink-0 place-items-center rounded-lg", file ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-700")}>
          {file ? <FileCheck2 className="size-5" aria-hidden /> : <Upload className="size-5" aria-hidden />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-navy-900">{file?.name || t("booking.uploadDocument")}</span>
          <span id={`${id}-h`} className="block text-xs text-muted">{file && !uploading ? t("booking.documentReady") : t("booking.fileSize", { size: maxMb })}</span>
        </span>
      </button>
      {uploading && file && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-navy-50" role="progressbar" aria-label={t("booking.uploadingDocument")}
          aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress ?? 0}>
          <div className="h-full rounded-full bg-orange-400 transition-[width]" style={{ width: `${progress ?? 0}%` }} />
        </div>
      )}
      <input ref={ref} id={id} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1}
        onChange={(e) => { selectFile(e.target.files?.[0]); e.target.value = ""; }} />
      <FieldError>{shownError}</FieldError>
    </div>
  );
}

function ExtraCard({ icon: Icon, title, price, description, control, selected, children, footer }) {
  return (
    <div className={cx("rounded-2xl border-2 bg-white/85 p-4 transition duration-300",
      selected ? "border-orange-400 shadow-[0_16px_34px_-22px_rgb(253_102_3/0.65)]" : "border-line")}>
      <div className="flex items-start gap-3.5">
        <span className={cx("grid size-11 shrink-0 place-items-center rounded-xl", selected ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-700")}>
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
        </div>
      </div>
      {children}
    </div>
  );
}

export default function ExtrasStep({ s, setExtra, options, price, permitGuests, setPermitCount, updatePermitGuest,
  errors, clearError, submitting, uploadProgress }) {
  const { t } = useTranslation();
  const permit = options.extras.find((x) => x.code === "driving_permit");
  const babySeat = options.extras.find((x) => x.code === "baby_seat");
  const others = options.extras.filter((x) => !["baby_seat", "driving_permit"].includes(x.code));
  const lineFor = (code) => price.lines?.find((line) => line.code === code);
  const permitCount = s.extras.driving_permit ? permitGuests.length : 0;
  const permitLine = lineFor("driving_permit");
  const seatLine = lineFor("baby_seat");
  const maxMb = options.max_upload_mb || 8;

  return (
    <div>
      <StepHeading title={t("booking.flow.extrasTitle")} lead={t("booking.flow.extrasLead")} />
      {options.isFallback && <Alert tone="info" className="mb-4">{t("booking.extrasFallback")}</Alert>}
      <div className="space-y-3">
        {permit && (
          <ExtraCard icon={IdCard} title={extraLabel(permit, t)} selected={permitCount > 0}
            price={t("booking.permitPerDriver", { price: usd(permit.price) })}
            description={t("booking.permitDescription")}
            control={<Qty label={extraLabel(permit, t)} value={permitCount} max={Math.min(permit.max_quantity || 10, 10)} onChange={setPermitCount} />}
            footer={permitLine && t("booking.permitTotal", { count: permitLine.quantity, price: usd(permitLine.unit_price), total: usd(permitLine.total) })}>
            {permitCount > 0 && (
              <div className="step-pane mt-4 space-y-4 border-t border-line pt-4">
                <p className="flex items-start gap-2 text-sm text-navy-900">
                  <Lock className="mt-0.5 size-4 shrink-0 text-navy-600" aria-hidden /> {t("booking.documentPrivacy")}
                </p>
                {permitGuests.map((guest, index) => {
                  const number = index + 1;
                  const nameKey = `permit_guests.${index}.guest_name`;
                  const passportKey = `permit_guests.${index}.passport`;
                  const licenceKey = `permit_guests.${index}.driving_licence`;
                  return (
                    <section key={number} className="rounded-xl border border-line bg-sand-50/70 p-4" aria-labelledby={`permit-guest-${number}`}>
                      <h4 id={`permit-guest-${number}`} className="mb-3 font-sans text-sm font-bold uppercase tracking-wider text-navy-700">
                        {t("booking.flow.driverNumber", { number })}
                      </h4>
                      <Field label={t("booking.flow.driverName")} required error={errors[nameKey]} hint={t("booking.flow.driverNameHint")}>
                        {(a) => <input {...a} className="input" maxLength={120} autoComplete="off" value={guest.guest_name}
                          onChange={(e) => { clearError(nameKey); updatePermitGuest(index, { guest_name: e.target.value }); }} />}
                      </Field>
                      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <FileDrop id={`permit-guest-${number}-passport`} label={t("booking.passport")} file={guest.passport}
                          error={errors[passportKey]} maxMb={maxMb} uploading={submitting} progress={uploadProgress}
                          onFile={(file) => { clearError(passportKey); updatePermitGuest(index, { passport: file }); }} />
                        <FileDrop id={`permit-guest-${number}-licence`} label={t("booking.licence")} file={guest.driving_licence}
                          error={errors[licenceKey]} maxMb={maxMb} uploading={submitting} progress={uploadProgress}
                          onFile={(file) => { clearError(licenceKey); updatePermitGuest(index, { driving_licence: file }); }} />
                      </div>
                    </section>
                  );
                })}
                <FieldError>{errors.documents || errors.permit_guests}</FieldError>
              </div>
            )}
          </ExtraCard>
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
    </div>
  );
}

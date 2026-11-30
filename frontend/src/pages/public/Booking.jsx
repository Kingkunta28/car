import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft, ArrowRight, Baby, Building2, Check, FileCheck2, Landmark, Lock, MapPin, Minus, Plane,
  Plus, ShieldCheck, Upload,
} from "lucide-react";
import { api, ApiError, fetchPdf, triggerDownload } from "../../lib/api";
import { useBookingOptions, useVehicles } from "../../lib/hooks";
import { cx, fmtDate, rentalDays, todayISO, usd } from "../../lib/format";
import { babySeatText, extraMath, isPerDay } from "../../lib/content";
import { calculateBookingPrice } from "../../lib/bookingPrice";
import { DEFAULT_BOOKING_OPTIONS, vehicleSnapshot } from "../../data/vehicles";
import { saveGuest } from "../../lib/guest";
import { Seo } from "../../lib/seo";
import { Alert, Button, ErrorState, Field, PageLoader } from "../../components/ui";
import { VehicleImage } from "../../components/VehicleCard";
import { AnimatedPrice } from "../../components/Motion";

const STEPS = Array.from({ length: 8 }, (_, index) => `booking.steps.${index}`);
const DRAFT_KEY = "rafiki.booking-draft";
const SUBMISSION_KEY = "rafiki.booking-submission-key";
const MAX_PERMIT_GUESTS = 10;
const newPermitGuest = (number) => ({ guest_name: `Guest ${number}`, passport: null, driving_licence: null });
const newSubmissionKey = () => globalThis.crypto?.randomUUID?.()
  || "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    return (char === "x" ? random : (random & 3) | 8).toString(16);
  });

function getSubmissionKey() {
  try {
    let key = sessionStorage.getItem(SUBMISSION_KEY);
    if (!key) {
      key = newSubmissionKey();
      sessionStorage.setItem(SUBMISSION_KEY, key);
    }
    return key;
  } catch {
    return newSubmissionKey();
  }
}

const emptyLeg = { type: "", area: "", address: "", instructions: "" };
const initialState = (sp) => ({
  customer: { full_name: "", email: "", phone: "", nationality: "", additional_info: "" },
  vehicle: sp.get("vehicle") || "",
  pickup_date: sp.get("pickup_date") || "", pickup_time: "10:00",
  return_date: sp.get("return_date") || "", return_time: "10:00",
  pickup: { ...emptyLeg, type: sp.get("pickup_type") || "" },
  ret: { ...emptyLeg },
  flight: { airline_name: "", flight_number: "", arrival_date: "", arrival_time: "", arrival_airport: "", notes: "" },
  extras: sp.get("permit") === "1" ? { driving_permit: 1 } : {},
  package: "",
  payment_method: "",
  accept_terms: false,
});

function loadDraft(sp) {
  const base = initialState(sp);
  try {
    const d = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null");
    if (!d) return base;
    const merged = { ...base, ...d, accept_terms: false };
    merged.customer = { ...base.customer, ...(d.customer || {}) };
    merged.pickup = { ...base.pickup, ...(d.pickup || {}) };
    merged.ret = { ...base.ret, ...(d.ret || {}) };
    merged.flight = { ...base.flight, ...(d.flight || {}) };
    merged.extras = d.extras && typeof d.extras === "object" && !Array.isArray(d.extras) ? d.extras : {};
    if (merged.payment_method === "ONLINE") merged.payment_method = "MANUAL";
    if (sp.get("permit") === "1") merged.extras = { ...merged.extras, driving_permit: 1 };
    for (const k of ["vehicle", "pickup_date", "return_date"]) if (sp.get(k)) merged[k] = sp.get(k);
    if (sp.get("pickup_type")) merged.pickup = { ...merged.pickup, type: sp.get("pickup_type") };
    return merged;
  } catch { return base; }
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9 ()-]{7,25}$/;

function validateStep(step, s, permitGuests, options, t, vehicle) {
  const e = {};
  if (step === 0) {
    if ((s.customer.full_name || "").trim().length < 2) e["customer.full_name"] = t("booking.validation.fullName");
    if (!EMAIL_RE.test(s.customer.email || "")) e["customer.email"] = t("booking.validation.email");
    if (!PHONE_RE.test(s.customer.phone || "")) e["customer.phone"] = t("booking.validation.phone");
  }
  if (step === 1) {
    if (!s.vehicle || !vehicle) e.vehicle = t("booking.validation.vehicle");
    if (!s.pickup_date) e.pickup_date = t("booking.validation.pickupDate");
    if (!s.return_date) e.return_date = t("booking.validation.returnDate");
    if (s.pickup_date && s.return_date && rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time) < 1)
      e.return_date = t("booking.validation.returnAfterPickup");
    if (s.pickup_date && s.pickup_date < todayISO()) e.pickup_date = t("booking.validation.pickupPast");
  }
  const leg = (key, prefix) => {
    const l = s[key];
    if (!l.type) e[`${prefix}_type`] = t("booking.validation.location");
    if ((l.type === "TOWN" || l.type === "OUTSIDE_ZONE") && !l.address.trim()) e[`${prefix}_address`] = t("booking.validation.address");
    if (l.type === "OUTSIDE_ZONE" && !l.area.trim()) e[`${prefix}_area`] = t("booking.validation.area");
  };
  if (step === 2) leg("pickup", "pickup");
  if (step === 3) leg("ret", "return");
  const permit = options?.extras?.find((extra) => extra.code === "driving_permit");
  if (step === 5 && s.extras.driving_permit && permit?.requires_documents) {
    const max = (options?.max_upload_mb || 8) * 1024 * 1024;
    permitGuests.forEach((guest, index) => {
      if (!(guest.guest_name || "").trim()) e[`permit_guests.${index}.guest_name`] = t("booking.validation.guestName", { number: index + 1, defaultValue: `Enter a name for Guest ${index + 1}.` });
      for (const [key, message] of [["passport", "passport"], ["driving_licence", "licence"]]) {
        const field = `permit_guests.${index}.${key}`;
        if (!guest[key]) e[field] = t(`booking.validation.${message}`);
        else if (guest[key].size > max) e[field] = t("booking.validation.fileSize", { size: options?.max_upload_mb || 8 });
      }
    });
  }
  if (step === 6 && !s.payment_method) e.payment_method = t("booking.validation.payment");
  if (step === 7 && !s.accept_terms) e.accept_terms = t("booking.validation.terms");
  return e;
}

function localizedApiFieldError(field, t) {
  if (field.startsWith("customer.full_name")) return t("booking.validation.fullName");
  if (field.startsWith("customer.email")) return t("booking.validation.email");
  if (field.startsWith("customer.phone")) return t("booking.validation.phone");
  if (/^(vehicle|vehicle_snapshot)/.test(field)) return t("booking.validation.vehicle");
  if (/^(pickup_date|pickup_time)/.test(field)) return t("booking.validation.pickupDate");
  if (/^(return_date|return_time)/.test(field)) return t("booking.validation.returnDate");
  if (/^(pickup_type|return_type)$/.test(field)) return t("booking.validation.location");
  if (/(pickup|return)_address/.test(field)) return t("booking.validation.address");
  if (/(pickup|return)_area/.test(field)) return t("booking.validation.area");
  if (/^(passport|driving_licence|documents|permit_guests)/.test(field)) return t("booking.validation.documents");
  if (field.startsWith("payment")) return t("booking.validation.payment");
  if (field.startsWith("extras")) return t("booking.validation.extras");
  if (field.startsWith("flight")) return t("booking.validation.serverField");
  if (field === "accept_terms") return t("booking.validation.terms");
  if (/^(total_amount|daily_rate)$/.test(field)) return t("booking.validation.serverField");
  return t("booking.validation.serverField");
}

// Map server field names to the step where they're edited.
const FIELD_STEP = (k) => k.startsWith("customer") ? 0
  : /^(vehicle|total_amount|pickup_date|pickup_time|return_date|return_time|package)/.test(k) ? 1
  : k.startsWith("pickup_") ? 2 : k.startsWith("return_") ? 3 : k.startsWith("flight") ? 4
  : /^(extras|documents|passport|driving_licence|permit_guests)/.test(k) ? 5 : k.startsWith("payment") ? 6 : 7;

// The permit is charged per driver: its quantity is the number of guests with documents.
const pricedExtras = (extras, permitGuests) => (extras.driving_permit
  ? { ...extras, driving_permit: permitGuests.length } : extras);

// Packages only pre-select existing services; prices always come from the normal calculation.
function packageMatches(pkg, s) {
  if (!pkg) return false;
  if (pkg.pickup_type && s.pickup.type !== pkg.pickup_type) return false;
  if (pkg.return_type && s.ret.type !== pkg.return_type) return false;
  return Object.entries(pkg.extras || {}).every(([code, qty]) => Number(s.extras[code] || 0) >= qty);
}

/** Undo a package: drop the services it selected (used when removing or switching packages). */
function clearPackage(pkg, s) {
  if (!pkg) return { ...s, package: "" };
  const extras = { ...s.extras };
  for (const code of Object.keys({ ...pkg.extras, ...pkg.optional_extras })) delete extras[code];
  return {
    ...s, package: "", extras,
    pickup: pkg.pickup_type && s.pickup.type === pkg.pickup_type ? { ...s.pickup, type: "" } : s.pickup,
    ret: pkg.return_type && s.ret.type === pkg.return_type ? { ...s.ret, type: "" } : s.ret,
  };
}

/** Select a package's services. A service that is already selected is kept, never added a second time. */
function applyPackage(pkg, s) {
  const extras = { ...s.extras };
  for (const [code, qty] of Object.entries({ ...pkg.optional_extras, ...pkg.extras })) {
    extras[code] = Math.max(Number(extras[code] || 0), qty);
  }
  return {
    ...s, package: pkg.code, extras,
    pickup: pkg.pickup_type ? { ...s.pickup, type: pkg.pickup_type } : s.pickup,
    ret: pkg.return_type ? { ...s.ret, type: pkg.return_type } : s.ret,
  };
}

function toPayload(s, vehicle, totalAmount, submissionKey, permitGuests, packageCode) {
  const flight = Object.fromEntries(Object.entries(s.flight).map(([k, v]) => [k, v || (k.includes("date") || k.includes("time") ? null : "")]));
  const extras = pricedExtras(s.extras, permitGuests);
  return {
    submission_key: submissionKey, customer: s.customer, vehicle: s.vehicle, vehicle_id: vehicle.id, language: document.documentElement.lang || "en",
    vehicle_snapshot: vehicleSnapshot(vehicle), daily_rate: vehicle.price_per_day,
    ...(totalAmount ? { total_amount: totalAmount } : {}),
    pickup_date: s.pickup_date, pickup_time: s.pickup_time, return_date: s.return_date, return_time: s.return_time,
    pickup_type: s.pickup.type, pickup_area: s.pickup.area, pickup_address: s.pickup.address, pickup_instructions: s.pickup.instructions,
    return_type: s.ret.type, return_area: s.ret.area, return_address: s.ret.address, return_instructions: s.ret.instructions,
    flight, extras: Object.fromEntries(Object.entries(extras).filter(([, q]) => q > 0)),
    ...(s.extras.driving_permit ? { permit_guests: permitGuests.map(({ guest_name }) => ({ guest_name })) } : {}),
    package: packageCode || "",
    payment_method: s.payment_method, accept_terms: s.accept_terms,
  };
}

function extraLabel(extra, t) {
  if (!extra) return "";
  const key = { baby_seat: "booking.babySeats", driving_permit: "booking.permit", outside_zone_delivery: "booking.deliveryFee" }[extra.code];
  return key ? t(key) : extra.name;
}

function LocationPicker({ prefix, leg, onChange, options, errors, isReturn }) {
  const { t } = useTranslation();
  const icons = { AIRPORT: Plane, TOWN: Building2, OUTSIDE_ZONE: MapPin };
  const outsideFee = options.locations.find((item) => item.code === "OUTSIDE_ZONE")?.fee;
  return (
    <div className="space-y-6">
      <fieldset>
        <legend className="sr-only">{t(isReturn ? "booking.returnLocation" : "booking.pickupLocation")}</legend>
        <div className="grid gap-3 sm:grid-cols-3" role="radiogroup">
          {options.locations.map((l) => {
            const Icon = icons[l.code];
            const active = leg.type === l.code;
            return (
              <button key={l.code} type="button" role="radio" aria-checked={active} onClick={() => onChange({ ...leg, type: l.code })}
                className={cx("flex flex-col items-start rounded-2xl border-2 p-4 text-left transition",
                  active ? "border-orange-400 bg-white shadow-[0_14px_30px_-18px_rgb(253_102_3/0.6)]" : "border-line bg-white/60 hover:-translate-y-0.5 hover:border-navy-600 hover:bg-white")}>
                <Icon className={cx("size-6", active ? "text-orange-500" : "text-navy-600")} aria-hidden />
                <span className="mt-3 font-semibold text-navy-900">{t(`booking.locations.${l.code}`, { defaultValue: l.label })}</span>
                <span className={cx("mt-1 text-sm font-semibold", Number(l.fee) ? "text-navy-900" : "text-navy-600")}>
                  {Number(l.fee) ? usd(l.fee) : t("booking.free").toUpperCase()}
                </span>
              </button>
            );
          })}
        </div>
        {Number(outsideFee) > 0 && <p className="mt-2 text-xs text-muted">{t("booking.deliveryFeeRule", { amount: usd(outsideFee) })}</p>}
        {errors[`${prefix}_type`] && <p className="mt-2 text-sm text-red-600" role="alert">{errors[`${prefix}_type`]}</p>}
      </fieldset>

      {leg.type === "AIRPORT" && (
        <Alert tone="info">
          {t("booking.meetAtAirport", { airport: options.default_arrival_airport })}{!isReturn && ` ${t("booking.addFlightForDelays")}`}
        </Alert>
      )}
      {leg.type === "OUTSIDE_ZONE" && (
      <Field label={t("booking.location")} required error={errors[`${prefix}_area`]} hint={t("booking.destinationHint")}>
          {(a) => <input {...a} className="input" value={leg.area} maxLength={160} onChange={(e) => onChange({ ...leg, area: e.target.value })} />}
        </Field>
      )}
      {(leg.type === "TOWN" || leg.type === "OUTSIDE_ZONE") && (
      <Field label={t("booking.exactAddress")} required error={errors[`${prefix}_address`]} hint={t("booking.addressHint")}>
          {(a) => <input {...a} className="input" value={leg.address} maxLength={255} onChange={(e) => onChange({ ...leg, address: e.target.value })} />}
        </Field>
      )}
      {leg.type && (
      <Field label={t("booking.instructions")} hint={leg.type === "AIRPORT" ? t("booking.airportInstructions") : t("booking.addressInstructions")}>
          {(a) => <textarea {...a} rows={3} className="input" value={leg.instructions} maxLength={1000} onChange={(e) => onChange({ ...leg, instructions: e.target.value })} />}
        </Field>
      )}
    </div>
  );
}

function Qty({ value, max, onChange, label }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-white p-1" role="group" aria-label={label}>
      <button type="button" className="grid size-10 place-items-center rounded-lg text-navy-900 hover:bg-navy-50 disabled:opacity-40"
        onClick={() => onChange(Math.max(0, value - 1))} disabled={value <= 0} aria-label={t("booking.fewer", { label })}><Minus className="size-4" /></button>
      <output className="w-8 text-center font-semibold tabular-nums" aria-live="polite">{value}</output>
      <button type="button" className="grid size-10 place-items-center rounded-lg text-navy-900 hover:bg-navy-50 disabled:opacity-40"
        onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label={t("booking.more", { label })}><Plus className="size-4" /></button>
    </div>
  );
}

function FileDrop({ id, label, file, onFile, error, maxMb, uploading, progress }) {
  const { t } = useTranslation();
  const ref = useRef(null);
  const [fileError, setFileError] = useState("");
  const selectFile = (candidate) => {
    if (!candidate) return;
    const extension = candidate.name.split(".").pop()?.toLowerCase();
    if (!["pdf", "jpg", "jpeg", "png", "webp"].includes(extension)) {
      setFileError(t("booking.validation.fileType"));
      return;
    }
    if (candidate.size > maxMb * 1024 * 1024) {
      setFileError(t("booking.validation.fileSize", { size: maxMb }));
      return;
    }
    setFileError("");
    onFile(candidate);
  };
  return (
    <div>
      <span className="label">{label} <span className="text-orange-600">*</span></span>
      <div className={cx("rounded-xl border-2 border-dashed p-4 transition",
        error || fileError ? "border-red-400 bg-red-50" : file ? "border-navy-600 bg-navy-50" : "border-line")}>
        <div className="flex min-w-0 items-start gap-3">
          {file ? <FileCheck2 className="mt-1 size-6 shrink-0 text-navy-600" /> : <Upload className="mt-1 size-6 shrink-0 text-navy-600" />}
          <div className="min-w-0 flex-1">
            <p className="min-w-0 break-words font-medium text-navy-900">{file?.name || t("booking.chooseFile")}</p>
            <p id={`${id}-h`} className="text-sm text-muted">{t("booking.fileSize", { size: maxMb })}</p>
            {file && !uploading && <p className="mt-1 text-xs font-medium text-navy-700">{t("booking.documentReady")}</p>}
            {uploading && file && <div className="mt-3">
              <div className="flex justify-between text-xs text-muted"><span>{t("booking.uploadingDocument")}</span><span>{progress ?? 0}%</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white" role="progressbar" aria-label={t("booking.uploadingDocument")} aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress ?? 0}>
                <div className="h-full rounded-full bg-orange-400 transition-[width]" style={{ width: `${progress ?? 0}%` }} />
              </div>
            </div>}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" variant="outline" icon={file ? FileCheck2 : Upload} disabled={uploading} onClick={() => ref.current?.click()}>
            {t("booking.uploadDocument")}
          </Button>
          <span className="text-xs text-muted">PDF, JPG, JPEG, PNG, WebP</span>
        </div>
      </div>
      <input ref={ref} id={id} type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" className="sr-only"
        onChange={(e) => { selectFile(e.target.files?.[0]); e.target.value = ""; }} />
      {(error || fileError) && <p className="mt-1.5 text-sm text-red-600" role="alert">{fileError || error}</p>}
    </div>
  );
}

const packageName = (pkg, t) => t(`booking.packages.names.${pkg.code}.name`, { defaultValue: pkg.name });

/** Included services of a package, each with its real price from the booking options. */
function packageItems(pkg, options, t) {
  const zoneFee = options.locations.find((l) => l.code === "OUTSIDE_ZONE")?.fee;
  const legPrice = (type) => (type === "OUTSIDE_ZONE" ? usd(zoneFee) : t("booking.packages.free"));
  const legLabel = (type, isReturn) => ({
    AIRPORT: t(isReturn ? "booking.packages.items.airportReturn" : "booking.packages.items.airportPickup"),
    OUTSIDE_ZONE: t(isReturn ? "booking.packages.items.hotelCollection" : "booking.packages.items.hotelDelivery"),
  })[type] || t(`booking.locations.${type}`);
  const extraPrice = (code) => {
    const extra = options.extras.find((e) => e.code === code);
    if (code === "baby_seat") return babySeatText(options, t);
    if (code === "driving_permit") return t("booking.permitPerDriver", { price: usd(extra?.price) });
    return usd(extra?.price);
  };
  const items = [];
  if (pkg.pickup_type) items.push({ key: "pickup", label: legLabel(pkg.pickup_type, false), price: legPrice(pkg.pickup_type) });
  if (pkg.return_type) items.push({ key: "return", label: legLabel(pkg.return_type, true), price: legPrice(pkg.return_type) });
  for (const [code, optional] of [...Object.keys(pkg.extras || {}).map((c) => [c, false]),
    ...Object.keys(pkg.optional_extras || {}).map((c) => [c, true])]) {
    items.push({ key: code, label: t(`booking.packages.items.${code}`, { defaultValue: code }), price: extraPrice(code), optional });
  }
  return items;
}

function PackagePicker({ packages, options, s, active, vehicle, permitGuests, onChoose, onRemove }) {
  const { t } = useTranslation();
  if (!packages.length) return null;
  return (
    <section aria-labelledby="packages-title" className="border-t border-line pt-6">
      <p className="eyebrow">{t("booking.packages.eyebrow")}</p>
      <h2 id="packages-title" className="mt-2 text-xl font-semibold text-navy-900">{t("booking.packages.title")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted">{t("booking.packages.lead")}</p>
      <div className="mt-5 grid gap-4">
        {packages.map((pkg) => {
          const selected = active?.code === pkg.code;
          // Estimate with the same calculation as the summary, as if this package were chosen now.
          const preview = applyPackage(pkg, clearPackage(active, s));
          const estimate = calculateBookingPrice({
            vehicle, pickupDate: s.pickup_date, pickupTime: s.pickup_time, returnDate: s.return_date, returnTime: s.return_time,
            pickupType: preview.pickup.type, returnType: preview.ret.type,
            extras: pricedExtras(preview.extras, permitGuests), options,
          });
          return (
            <article key={pkg.code} className={cx("card p-5", selected && "ring-2 ring-navy-900")}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-semibold text-navy-900">{packageName(pkg, t)}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{t(`booking.packages.names.${pkg.code}.description`, { defaultValue: pkg.description })}</p>
                </div>
                {selected && <span className="inline-flex items-center gap-1 rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-900"><Check className="size-3.5" aria-hidden />{t("booking.packages.selected")}</span>}
              </div>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted">{t("booking.packages.included")}</p>
              <ul className="mt-2 space-y-1.5 text-sm">
                {packageItems(pkg, options, t).map((item) => (
                  <li key={item.key} className="flex justify-between gap-3">
                    <span className="flex min-w-0 items-start gap-2 text-navy-900"><Check className="mt-0.5 size-4 shrink-0 text-navy-600" aria-hidden />
                      <span>{item.label}{item.optional && <span className="block text-xs text-muted">{t("booking.packages.optional")}</span>}</span></span>
                    <span className="shrink-0 text-right tabular-nums text-navy-900">{item.price}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                <p className="text-sm">
                  {estimate.grand_total
                    ? <><span className="text-muted">{t("booking.packages.estimate")}: </span><strong className="tabular-nums text-navy-900">{usd(estimate.grand_total)}</strong></>
                    : <span className="text-muted">{t("booking.packages.estimateHelp")}</span>}
                </p>
                {selected
                  ? <Button type="button" size="sm" variant="outline" onClick={onRemove}>{t("booking.packages.remove")}</Button>
                  : <Button type="button" size="sm" onClick={() => onChoose(pkg)}>{t("booking.packages.choose")}</Button>}
              </div>
              {selected && [pkg.pickup_type, pkg.return_type].includes("OUTSIDE_ZONE") && (
                <p className="mt-3 text-xs text-muted">{t("booking.packages.addressNeeded")}</p>
              )}
            </article>
          );
        })}
      </div>
      <p className="mt-3 text-sm text-muted">{t("booking.packages.individual")}</p>
    </section>
  );
}

function Summary({ s, price, vehicle, compact, packageLabel }) {
  const { t } = useTranslation();
  const q = price?.grand_total ? price : null;
  const deliveryFee = q ? (q.delivery_fee ?? (Number(q.pickup_fee) + Number(q.return_fee))) : 0;
  return (
    <div data-sheen className="glass-frost glass-rim overflow-hidden rounded-[var(--radius-panel)]">
      {vehicle && !compact && (
        <div className="relative aspect-[16/9] bg-sand-100">
          <VehicleImage vehicle={vehicle} />
          <span className="glass-chip absolute bottom-3 left-3 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em]">{vehicle.category_display}</span>
        </div>
      )}
      <div className="p-5">
        <h2 className="text-lg font-semibold">{vehicle ? vehicle.name : t("booking.yourBooking")}</h2>
        {s.pickup_date && s.return_date && (
          <p className="mt-1 text-sm text-muted">{fmtDate(s.pickup_date)} {s.pickup_time} → {fmtDate(s.return_date)} {s.return_time}</p>
        )}
        {!q && !price?.error && <p className="mt-4 text-sm text-muted">{t("booking.quoteHelp")}</p>}
        {price?.error && <p className="mt-4 text-sm text-red-600" role="alert">{t("booking.priceConfigError")}</p>}
        {packageLabel && <p className="mt-3 inline-flex rounded-full bg-navy-50 px-3 py-1 text-xs font-semibold text-navy-900">{packageLabel}</p>}
        {q && (
          <>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted">{t("booking.rentalLine", { days: t("booking.durationDays", { count: q.rental_days }), rate: usd(q.daily_rate) })}</dt><dd className="font-medium tabular-nums">{usd(q.rental_total)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">{t("booking.deliveryFee")}</dt><dd className="tabular-nums">{Number(deliveryFee) ? usd(deliveryFee) : t("booking.free")}</dd></div>
              {q.lines.filter((l) => l.kind === "extra").map((l) => (
                <div key={l.code} className="flex justify-between gap-3"><dt className="text-muted">{extraLabel({ code: l.code, name: l.description }, t)}{isPerDay(l.pricing_type)
                  ? `${l.pricing_type === "PER_DAY" ? "" : ` × ${l.quantity}`} · ${t("booking.durationDays", { count: q.rental_days })}`
                  : l.quantity > 1 ? ` × ${l.quantity}` : ""}</dt><dd className="tabular-nums">{usd(l.total)}</dd></div>
              ))}
              {Number(q.tax_amount) > 0 && <div className="flex justify-between"><dt className="text-muted">{t("booking.tax")} ({q.tax_rate}%)</dt><dd className="tabular-nums">{usd(q.tax_amount)}</dd></div>}
              <div className="flex items-baseline justify-between border-t border-line pt-3">
                <dt className="font-semibold text-navy-900">{t("booking.total")}</dt>
                <dd className="font-display text-3xl font-bold text-navy-900"><AnimatedPrice value={q.grand_total} format={usd} /></dd>
              </div>
            </dl>
            <p className="mt-3 text-xs text-muted">{t("booking.finalPrice")}</p>
          </>
        )}
      </div>
    </div>
  );
}

export default function Booking() {
  const { t } = useTranslation();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const bookingOptions = useBookingOptions();
  const liveOptions = bookingOptions.data;
  const hasLiveOptions = Array.isArray(liveOptions?.extras) && Array.isArray(liveOptions?.locations)
    && !!liveOptions.payment_methods?.online && !!liveOptions.payment_methods?.manual;
  const options = hasLiveOptions ? liveOptions : DEFAULT_BOOKING_OPTIONS;
  const vehicles = useVehicles({});
  const [s, setS] = useState(() => loadDraft(sp));
  const [step, setStep] = useState(0);
  const [permitGuests, setPermitGuests] = useState([newPermitGuest(1)]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submitLock = useRef(false);
  const topRef = useRef(null);
  const vehicle = useMemo(() => vehicles.data?.find((v) => v.slug === s.vehicle), [vehicles.data, s.vehicle]);
  const price = useMemo(() => calculateBookingPrice({
    vehicle,
    pickupDate: s.pickup_date,
    pickupTime: s.pickup_time,
    returnDate: s.return_date,
    returnTime: s.return_time,
    pickupType: s.pickup.type,
    returnType: s.ret.type,
    extras: pricedExtras(s.extras, permitGuests),
    options,
  }), [vehicle, s.pickup_date, s.pickup_time, s.return_date, s.return_time,
    s.pickup.type, s.ret.type, s.extras, permitGuests, options]);
  const babySeatLine = price.lines?.find((line) => line.code === "baby_seat");
  const permitLine = price.lines?.find((line) => line.code === "driving_permit");
  // Packages whose required services are all currently offered.
  const packages = useMemo(() => (options.packages || []).filter((pkg) =>
    Object.keys({ ...pkg.extras, ...pkg.optional_extras }).every((code) => options.extras.some((e) => e.code === code))),
  [options]);
  const activePackage = packages.find((pkg) => pkg.code === s.package && packageMatches(pkg, s)) || null;
  const packageLabel = activePackage ? t("booking.packages.active", { name: packageName(activePackage, t) }) : "";

  // A package stays selected only while the booking still contains its required services.
  useEffect(() => {
    if (hasLiveOptions && s.package && !activePackage) setS((p) => ({ ...p, package: "" }));
  }, [hasLiveOptions, s.package, activePackage]);

  const choosePackage = (pkg) => {
    setSubmitError("");
    setS((p) => applyPackage(pkg, clearPackage(packages.find((x) => x.code === p.package), p)));
  };
  const removePackage = () => {
    setSubmitError("");
    if (activePackage && Object.keys({ ...activePackage.extras, ...activePackage.optional_extras }).includes("driving_permit")) {
      setPermitGuests([newPermitGuest(1)]);
    }
    setS((p) => clearPackage(activePackage, p));
  };

  useEffect(() => {
    const { accept_terms, ...draft } = s; // eslint-disable-line no-unused-vars
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ }
  }, [s]);

  const up = (patch) => { setSubmitError(""); setS((p) => ({ ...p, ...patch })); };
  const upCustomer = (k, v) => { setSubmitError(""); setS((p) => ({ ...p, customer: { ...p.customer, [k]: v } })); };
  const upFlight = (k, v) => { setSubmitError(""); setS((p) => ({ ...p, flight: { ...p.flight, [k]: v } })); };
  const setExtra = (code, qty) => { setSubmitError(""); setS((p) => ({ ...p, extras: { ...p.extras, [code]: qty } })); };
  const resizePermitGuests = (rawCount) => {
    const count = Number(rawCount);
    if (!Number.isInteger(count) || count < 1 || count > MAX_PERMIT_GUESTS) return;
    setPermitGuests((previous) => Array.from({ length: count }, (_, index) => previous[index] || newPermitGuest(index + 1)));
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith("permit_guests."))));
    setSubmitError("");
  };
  const updatePermitGuest = (index, patch) => setPermitGuests((previous) => previous.map((guest, i) =>
    i === index ? { ...guest, ...patch } : guest));

  const go = (n) => { setStep(n); setErrors({}); topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const next = () => {
    const e = validateStep(step, s, permitGuests, options, t, vehicle);
    setErrors(e);
    if (Object.keys(e).length) {
      requestAnimationFrame(() => document.querySelector('[aria-invalid="true"], [role="alert"]')?.focus?.());
      return;
    }
    go(step + 1);
  };

  const submit = async () => {
    if (submitLock.current) return;
    for (let i = 0; i < STEPS.length; i++) {
      const e = validateStep(i, s, permitGuests, options, t, vehicle);
      if (Object.keys(e).length) {
        setErrors(e);
        setStep(i);
        requestAnimationFrame(() => {
          topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus?.());
        });
        return;
      }
    }
    submitLock.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      // Submit the exact estimate displayed in the booking summary.
      if (price.error || !price.grand_total) {
        setSubmitError(t("booking.priceConfigError"));
        setStep(1);
        requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
        return;
      }
      const form = new FormData();
      const submissionKey = getSubmissionKey();
      form.append("payload", JSON.stringify(toPayload(s, vehicle, price.grand_total, submissionKey, permitGuests, activePackage?.code)));
      if (s.extras.driving_permit) {
        permitGuests.forEach((guest, index) => {
          const guestNumber = index + 1;
          form.append(`permit_guest_${guestNumber}_passport`, guest.passport);
          form.append(`permit_guest_${guestNumber}_driving_licence`, guest.driving_licence);
        });
        setUploadProgress(0);
      }
      const res = await api.upload("/bookings/", form, {
        onUploadProgress: s.extras.driving_permit ? ({ percent }) => setUploadProgress(percent ?? 0) : undefined,
      });
      if (s.extras.driving_permit) setUploadProgress(100);
      saveGuest(res.booking_reference, res.access_token);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      let voucher_ready = false;
      const guest = { reference: res.booking_reference, token: res.access_token };
      // If generation or the browser download failed, try the protected
      // endpoint once. The booking is already saved; never submit it again.
      try {
        const pdf = await fetchPdf("/bookings/confirmation/download/", { guest, params: { inline: 1 } }, `${res.booking_reference}-voucher.pdf`);
        triggerDownload(pdf.url, `${res.booking_reference}-voucher.pdf`);
        setTimeout(() => URL.revokeObjectURL(pdf.url), 30_000);
        voucher_ready = true;
      } catch (err) {
        if (import.meta.env.DEV) console.error("Saved booking voucher is not ready yet.", err);
      }
      nav(`/booking/confirmation/${encodeURIComponent(res.booking_reference)}`, {
        state: { ...res, voucher_ready }, replace: true,
      });
      try { sessionStorage.removeItem(SUBMISSION_KEY); } catch { /* ignore */ }
    } catch (err) {
      if (err instanceof ApiError) {
        const fe = err.fieldErrors();
        const keys = Object.keys(fe);
        if (keys.length) {
          const mapped = Object.fromEntries(keys.map((k) => [
            k.replace(/^(\w+)\.0$/, "$1"), fe[k] || localizedApiFieldError(k, t),
          ]));
          setErrors(mapped);
          setStep(Math.min(...keys.map(FIELD_STEP)));
        }
        setSubmitError(err.message);
      } else {
        setSubmitError(t("booking.submitNetworkError"));
      }
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  if (vehicles.isLoading) return <PageLoader />;
  if (vehicles.error) return <div className="container-x py-16"><ErrorState error={vehicles.error} onRetry={vehicles.refetch} /></div>;

  const babySeat = options.extras.find((x) => x.code === "baby_seat");
  const permit = options.extras.find((x) => x.code === "driving_permit");
  const others = options.extras.filter((x) => !["baby_seat", "driving_permit"].includes(x.code));
  const catalogueVehicles = vehicles.data || [];

  return (
    <>
      <Seo title={t("booking.title")} path="/book" description={t("seo.book")} />
      <div ref={topRef} className="relative isolate scroll-mt-24 overflow-hidden border-b border-navy-900/15 bg-sand-50">
        <div className="pointer-events-none absolute -right-20 -top-24 -z-10 size-80 rounded-full bg-orange-400/15 blur-3xl" aria-hidden />
        <div className="container-x py-8">
          <div className="grid items-end gap-6 lg:grid-cols-[1fr_1.25fr]">
            <div>
              <p className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.28em] text-navy-700"><span className="h-0.5 w-8 rounded-full bg-orange-400" />{t("booking.title")}</p>
              <h1 key={step} className="mt-2 animate-fade-up font-display text-5xl leading-none sm:text-6xl">{t(STEPS[step])}</h1>
            </div>
            <div>
          <ol className="mt-6 flex gap-1.5" aria-label={t("booking.progress", "Booking progress")}>
            {STEPS.map((label, i) => (
              <li key={label} className="flex-1">
                <button type="button" onClick={() => i < step && go(i)} disabled={i > step}
                  aria-current={i === step ? "step" : undefined} aria-label={t("booking.stepLabel", { number: i + 1, label: t(label), defaultValue: `Step ${i + 1}: ${t(label)}` })}
                  className={cx("h-1.5 w-full rounded-full transition duration-500", i < step ? "bg-navy-900 hover:bg-navy-600" : i === step ? "bg-gradient-to-r from-orange-400 to-gold-300 shadow-[0_0_14px_rgb(253_102_3/0.55)]" : "bg-navy-900/10")} />
                <span className="mt-2 hidden text-xs font-medium text-muted lg:block">{t(label)}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-muted lg:hidden">{t("booking.stepOf", { current: step + 1, total: STEPS.length, defaultValue: `Step ${step + 1} of ${STEPS.length}` })}</p>
            </div>
          </div>
        </div>
      </div>

      <div className="ambient">
      <div className="container-x grid gap-10 py-10 lg:grid-cols-[1fr_380px]">
        <form noValidate onSubmit={(e) => { e.preventDefault(); step === STEPS.length - 1 ? submit() : next(); }}
          className="glass-frost glass-rim min-w-0 rounded-[var(--radius-panel)] p-5 sm:p-8">
          <div className="mb-8 lg:hidden">
            <Summary s={s} price={price} vehicle={vehicle} compact packageLabel={packageLabel} />
          </div>
          <div key={step} className="step-pane">
          {step === 0 && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={t("booking.fullName")} required error={errors["customer.full_name"]} className="sm:col-span-2">
                {(a) => <input {...a} className="input" autoComplete="name" value={s.customer.full_name} onChange={(e) => upCustomer("full_name", e.target.value)} />}
              </Field>
              <Field label={t("booking.email")} required error={errors["customer.email"]} hint={t("booking.emailHint", "Your invoice and booking link will be sent here.")}>
                {(a) => <input {...a} type="email" className="input" autoComplete="email" value={s.customer.email} onChange={(e) => upCustomer("email", e.target.value)} />}
              </Field>
              <Field label={t("booking.phone")} required error={errors["customer.phone"]}>
                {(a) => <input {...a} type="tel" className="input" autoComplete="tel" placeholder="+44 7700 900123" value={s.customer.phone} onChange={(e) => upCustomer("phone", e.target.value)} />}
              </Field>
              <Field label={t("booking.nationality")} error={errors["customer.nationality"]}>
                {(a) => <input {...a} className="input" autoComplete="country-name" value={s.customer.nationality} onChange={(e) => upCustomer("nationality", e.target.value)} />}
              </Field>
              <Field label={t("booking.additionalInfo", "Anything else we should know? (optional)")} className="sm:col-span-2">
                {(a) => <textarea {...a} rows={3} maxLength={2000} className="input" value={s.customer.additional_info} onChange={(e) => upCustomer("additional_info", e.target.value)} />}
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-6">
              <Field label={t("booking.vehicle")} required error={errors.vehicle}>
                {(a) => (
                  <select {...a} className="input" value={s.vehicle} onChange={(e) => up({ vehicle: e.target.value })}>
                    <option value="">{t("booking.chooseVehicle")}</option>
                    {catalogueVehicles.map((v) => <option key={v.slug} value={v.slug}>{v.name} — {v.transmission_display}, {v.passenger_capacity} {t("vehicle.seats", { defaultValue: "seats" })} — {usd(v.price_per_day)}/{t("vehicle.perDay")}</option>)}
                  </select>
                )}
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t("booking.pickupDate")} required error={errors.pickup_date}>
                  {(a) => <input {...a} type="date" min={todayISO()} className="input" value={s.pickup_date} onChange={(e) => up({ pickup_date: e.target.value, ...(s.return_date && e.target.value > s.return_date ? { return_date: e.target.value } : {}) })} />}
                </Field>
                <Field label={t("booking.pickupTime")} required>
                  {(a) => <input {...a} type="time" step="900" className="input" value={s.pickup_time} onChange={(e) => up({ pickup_time: e.target.value })} />}
                </Field>
                <Field label={t("booking.returnDate")} required error={errors.return_date}>
                  {(a) => <input {...a} type="date" min={s.pickup_date || todayISO()} className="input" value={s.return_date} onChange={(e) => up({ return_date: e.target.value })} />}
                </Field>
                <Field label={t("booking.returnTime")} required error={errors.return_time}>
                  {(a) => <input {...a} type="time" step="900" className="input" value={s.return_time} onChange={(e) => up({ return_time: e.target.value })} />}
                </Field>
              </div>
              {rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time) > 0 && (
                <p className="rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-900">
                  {t("booking.duration")}: <strong>{t("booking.durationDays", { count: rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time), defaultValue: `${rentalDays(s.pickup_date, s.pickup_time, s.return_date, s.return_time)} days` })}</strong> — {t("booking.durationRule")}
                </p>
              )}
              <PackagePicker packages={packages} options={options} s={s} active={activePackage} vehicle={vehicle}
                permitGuests={permitGuests} onChoose={choosePackage} onRemove={removePackage} />
            </div>
          )}

          {step === 2 && <LocationPicker prefix="pickup" leg={s.pickup} options={options} errors={errors} onChange={(pickup) => up({ pickup })} />}
          {step === 3 && (
            <div className="space-y-4">
              {s.pickup.type && !s.ret.type && (
                <button type="button" className="text-sm font-semibold text-navy-700 underline underline-offset-4" onClick={() => up({ ret: { ...s.pickup } })}>
                  {t("booking.samePickup")}
                </button>
              )}
              <LocationPicker prefix="return" isReturn leg={s.ret} options={options} errors={errors} onChange={(ret) => up({ ret })} />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <Alert tone="info">{t("booking.flightOptional")}</Alert>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label={t("booking.airline")}>{(a) => <input {...a} className="input" value={s.flight.airline_name} maxLength={80} onChange={(e) => upFlight("airline_name", e.target.value)} />}</Field>
                <Field label={t("booking.flightNumber")} error={errors["flight.flight_number"]}>{(a) => <input {...a} className="input uppercase" placeholder={t("booking.flightExample")} value={s.flight.flight_number} maxLength={20} onChange={(e) => upFlight("flight_number", e.target.value)} />}</Field>
                <Field label={t("booking.arrivalDate")}>{(a) => <input {...a} type="date" className="input" value={s.flight.arrival_date} onChange={(e) => upFlight("arrival_date", e.target.value)} />}</Field>
                <Field label={t("booking.arrivalTime")}>{(a) => <input {...a} type="time" className="input" value={s.flight.arrival_time} onChange={(e) => upFlight("arrival_time", e.target.value)} />}</Field>
                <Field label={t("booking.arrivalAirport")} className="sm:col-span-2">{(a) => <input {...a} className="input" placeholder={options.default_arrival_airport} value={s.flight.arrival_airport} maxLength={160} onChange={(e) => upFlight("arrival_airport", e.target.value)} />}</Field>
                <Field label={t("booking.flightNotes")} className="sm:col-span-2">{(a) => <textarea {...a} rows={2} className="input" value={s.flight.notes} maxLength={1000} onChange={(e) => upFlight("notes", e.target.value)} />}</Field>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
              {options.isFallback && <Alert tone="info">{t("booking.extrasFallback")}</Alert>}
              {babySeat && (
                <div className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex gap-4">
                    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-orange-100 text-orange-600"><Baby className="size-6" /></span>
                    <div>
                      <h3 className="font-semibold">{t("booking.babySeats")}</h3>
                      <p className="text-sm text-muted">{babySeatText(options, t)}</p>
                      {babySeatLine && <p className="mt-1 text-sm font-semibold text-navy-900" aria-live="polite">{extraMath(babySeatLine, price.rental_days, t)}</p>}
                    </div>
                  </div>
                  <Qty label={t("booking.babySeats")} value={s.extras.baby_seat || 0} max={babySeat.max_quantity} onChange={(q) => setExtra("baby_seat", q)} />
                </div>
              )}
              {permit && (
                <div className={cx("card p-5", s.extras.driving_permit && "ring-2 ring-navy-900")}>
                  <label className="flex cursor-pointer gap-4">
                    <input type="checkbox" className="mt-1 size-5 accent-navy-900" checked={!!s.extras.driving_permit}
                      onChange={(e) => {
                        setExtra("driving_permit", e.target.checked ? 1 : 0);
                        if (!e.target.checked) setPermitGuests([newPermitGuest(1)]);
                      }} />
                    <span>
                      <span className="block font-semibold text-navy-900">{t("booking.permit")} — {t("booking.permitPerDriver", { price: usd(permit.price) })}</span>
                      <span className="mt-1 block text-sm leading-relaxed text-muted">
                        {t("booking.permitDescription")}
                      </span>
                      {permitLine && <span className="mt-1 block text-sm font-semibold text-navy-900" aria-live="polite">
                        {t("booking.permitTotal", { count: permitLine.quantity, price: usd(permitLine.unit_price), total: usd(permitLine.total) })}
                      </span>}
                    </span>
                  </label>
                  {!!s.extras.driving_permit && (
                    <div className="mt-5 space-y-4 border-t border-line pt-5">
                      <p className="flex items-start gap-2 text-sm text-navy-900"><Lock className="mt-0.5 size-4 shrink-0 text-navy-600" />
                        {t("booking.documentPrivacy")}</p>
                      <Field label={t("booking.multiplePermitQuestion", { defaultValue: "Do you need more than one driving permit?" })}>
                        {(a) => <select {...a} className="input" value={permitGuests.length > 1 ? "yes" : "no"}
                          onChange={(event) => resizePermitGuests(event.target.value === "yes" ? 2 : 1)}>
                          <option value="no">{t("common.no", "No")}</option>
                          <option value="yes">{t("common.yes", "Yes")}</option>
                        </select>}
                      </Field>
                      {permitGuests.length > 1 && <Field label={t("booking.permitGuestCount", { defaultValue: "Number of guests requiring permits" })}>
                        {(a) => <input {...a} className="input max-w-40" type="number" min="2" max={MAX_PERMIT_GUESTS}
                          step="1" value={permitGuests.length}
                          onChange={(event) => resizePermitGuests(event.target.value)} />}
                      </Field>}
                      <div className="space-y-5">
                        {permitGuests.map((guest, index) => {
                          const number = index + 1;
                          const passportField = `permit_guests.${index}.passport`;
                          const licenceField = `permit_guests.${index}.driving_licence`;
                          return <section key={number} className="rounded-xl border border-line p-4" aria-labelledby={`permit-guest-${number}-title`}>
                            <h4 id={`permit-guest-${number}-title`} className="mb-4 font-semibold text-navy-900">
                              {t("booking.permitGuestDocuments", { number, defaultValue: `Guest ${number} — Driving Permit Documents` })}
                            </h4>
                            <Field label={t("booking.permitGuestName", { defaultValue: "Guest name" })}>
                              {(a) => <input {...a} className="input" maxLength={120} value={guest.guest_name}
                                aria-invalid={!!errors[`permit_guests.${index}.guest_name`]}
                                onChange={(event) => updatePermitGuest(index, { guest_name: event.target.value })} />}
                            </Field>
                            {errors[`permit_guests.${index}.guest_name`] && <p className="mt-1 text-sm text-red-600" role="alert">{errors[`permit_guests.${index}.guest_name`]}</p>}
                            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                              <FileDrop id={`permit-guest-${number}-passport`} label={t("booking.passport")} file={guest.passport}
                                error={errors[passportField]} maxMb={options.max_upload_mb} uploading={submitting} progress={uploadProgress}
                                onFile={(file) => {
                                  setErrors((previous) => ({ ...previous, [passportField]: undefined }));
                                  setSubmitError(""); updatePermitGuest(index, { passport: file });
                                }} />
                              <FileDrop id={`permit-guest-${number}-licence`} label={t("booking.licence")} file={guest.driving_licence}
                                error={errors[licenceField]} maxMb={options.max_upload_mb} uploading={submitting} progress={uploadProgress}
                                onFile={(file) => {
                                  setErrors((previous) => ({ ...previous, [licenceField]: undefined }));
                                  setSubmitError(""); updatePermitGuest(index, { driving_licence: file });
                                }} />
                            </div>
                          </section>;
                        })}
                      </div>
                      {errors.documents && <p className="text-sm text-red-600" role="alert">{errors.documents}</p>}
                    </div>
                  )}
                </div>
              )}
              {others.map((x) => (
                <div key={x.code} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="font-semibold">{extraLabel(x, t)} — {usd(x.price)} <span className="text-sm font-normal text-muted">{t(`booking.pricing.${x.pricing_type}`, { defaultValue: x.pricing_type_display })}</span></h3>
                    {x.description && <p className="text-sm text-muted">{x.description}</p>}
                  </div>
                  {x.max_quantity > 1
                    ? <Qty label={x.name} value={s.extras[x.code] || 0} max={x.max_quantity} onChange={(q) => setExtra(x.code, q)} />
                    : <input type="checkbox" aria-label={t("booking.addExtra", { name: extraLabel(x, t) })} className="size-5 accent-navy-900" checked={!!s.extras[x.code]} onChange={(e) => setExtra(x.code, e.target.checked ? 1 : 0)} />}
                </div>
              ))}
              {errors.extras && <p className="text-sm text-red-600" role="alert">{errors.extras}</p>}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-6">
              <fieldset>
                <legend className="sr-only">{t("booking.payment")}</legend>
                <div className="grid gap-4" role="radiogroup">
                  {[{ code: "MANUAL", icon: Landmark, title: t("booking.manualPay"), text: t("booking.manualDescription") }].map((m) => (
                    <button key={m.code} type="button" role="radio" aria-checked={s.payment_method === m.code}
                      onClick={() => up({ payment_method: m.code })}
                      className={cx("flex flex-col items-start rounded-2xl border-2 p-5 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
                        s.payment_method === m.code ? "border-navy-900 bg-navy-50" : "border-line hover:border-navy-600")}>
                      <m.icon className="size-6 text-navy-700" />
                      <span className="mt-3 font-semibold text-navy-900">{m.title}</span>
                      <span className="mt-1 text-sm text-muted">{m.text}</span>
                    </button>
                  ))}
                </div>
                {errors.payment_method && <p className="mt-2 text-sm text-red-600" role="alert">{errors.payment_method}</p>}
              </fieldset>
              {s.payment_method === "MANUAL" && <Alert tone="info">{t("booking.localPaymentNote")}</Alert>}
            </div>
          )}

          {step === 7 && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  [t("booking.review.guest"), <>{s.customer.full_name}<br />{s.customer.email}<br />{s.customer.phone}</>, 0],
                  [t("booking.review.carDates"), <>{vehicle?.name}<br />{fmtDate(s.pickup_date)} {s.pickup_time}<br />? {fmtDate(s.return_date)} {s.return_time}</>, 1],
                  [t("booking.review.pickup"), <>{t(`booking.locations.${s.pickup.type}`, { defaultValue: options.locations.find((l) => l.code === s.pickup.type)?.label })}{s.pickup.area && ` — ${s.pickup.area}`}<br />{s.pickup.address}</>, 2],
                  [t("booking.review.return"), <>{t(`booking.locations.${s.ret.type}`, { defaultValue: options.locations.find((l) => l.code === s.ret.type)?.label })}{s.ret.area && ` — ${s.ret.area}`}<br />{s.ret.address}</>, 3],
                  [t("booking.review.flight"), s.flight.flight_number || s.flight.airline_name ? `${s.flight.airline_name} ${s.flight.flight_number}` : t("booking.review.notProvided"), 4],
                  [t("booking.packages.eyebrow"), activePackage ? packageName(activePackage, t) : t("booking.packages.none"), 1],
                  [t("booking.review.extras"), Object.entries(pricedExtras(s.extras, permitGuests)).filter(([, q]) => q > 0).map(([c, q]) => `${extraLabel(options.extras.find((e) => e.code === c), t)} × ${q}`).join(", ") || t("booking.review.none"), 5],
                  [t("booking.review.payment"), s.payment_method === "MANUAL" ? t("booking.manualPay") : t("booking.review.notChosen"), 6],
                ].map(([title, body, st]) => (
                  <div key={title} className="rounded-2xl border border-line p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold uppercase tracking-wider text-muted">{title}</h3>
                      <button type="button" onClick={() => go(st)} className="text-sm font-semibold text-navy-700 underline underline-offset-4">{t("booking.review.edit")}</button>
                    </div>
                    <p className="mt-2 text-[15px] leading-relaxed text-navy-900">{body}</p>
                  </div>
                ))}
              </div>
              <div className="lg:hidden"><Summary s={s} price={price} vehicle={vehicle} compact packageLabel={packageLabel} /></div>
              <label className="flex gap-3 text-sm leading-relaxed">
                <input type="checkbox" className="mt-0.5 size-5 accent-navy-900" checked={s.accept_terms} onChange={(e) => up({ accept_terms: e.target.checked })}
                  aria-invalid={!!errors.accept_terms} />
                <span>{t("booking.termsIntro")} <a href="/terms" target="_blank" className="font-semibold text-navy-700 underline">{t("footer.terms")}</a> {t("booking.and")} <a href="/privacy" target="_blank" className="font-semibold text-navy-700 underline">{t("footer.privacy")}</a>, {t("booking.termsConfirm")}</span>
              </label>
              {errors.accept_terms && <p className="text-sm text-red-600" role="alert">{errors.accept_terms}</p>}
              <p className="flex items-center gap-2 text-sm text-muted"><ShieldCheck className="size-4 text-navy-600" />
                {t("booking.holdNotice", { hours: options.hold_hours })}</p>
            </div>
          )}

          </div>

          {submitError && <Alert tone="error" className="mt-6">{submitError}</Alert>}

          <div className="mt-10 flex items-center justify-between gap-3 border-t border-line pt-6">
            {step > 0 ? <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => go(step - 1)}>{t("actions.back")}</Button> : <span />}
            {step < STEPS.length - 1
              ? <Button type="submit" size="lg">{step === 4 && !s.flight.flight_number && !s.flight.airline_name ? t("booking.skip") : t("actions.continue")} <ArrowRight className="size-4" /></Button>
              : <Button type="submit" size="lg" loading={submitting} icon={Check}>{t("actions.submitBooking")}</Button>}
          </div>
        </form>

        <aside className="hidden lg:block"><div className="sticky top-24"><Summary s={s} price={price} vehicle={vehicle} packageLabel={packageLabel} /></div></aside>
      </div>
      </div>
    </>
  );
}

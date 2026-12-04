import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api, ApiError, fetchPdf, triggerDownload } from "../../lib/api";
import { useBookingOptions, useVehicles } from "../../lib/hooks";
import { calculateBookingPrice } from "../../lib/bookingPrice";
import {
  fieldStep, formErrorKey, MAX_PERMIT_GUESTS, mergeDraft, newPermitGuest, pricedExtras, STEP_COUNT, toPayload, validateStep,
} from "../../lib/bookingFlow";
import { effectiveReturn, legFields } from "../../lib/bookingLocations";
import { DEFAULT_BOOKING_OPTIONS } from "../../data/vehicles";
import { saveGuest } from "../../lib/guest";
import { Seo } from "../../lib/seo";
import { Alert, ErrorState, PageLoader } from "../../components/ui";
import BookingProgress from "../../components/booking/BookingProgress";
import BookingBar from "../../components/booking/BookingBar";
import BookingSummary, { TripChips } from "../../components/booking/BookingSummary";
import LocationStep from "../../components/booking/LocationStep";
import DatesStep from "../../components/booking/DatesStep";
import VehicleStep from "../../components/booking/VehicleStep";
import ExtrasStep from "../../components/booking/ExtrasStep";
import DetailsStep from "../../components/booking/DetailsStep";

const DRAFT_KEY = "mambo.booking-draft.v2";
const LEGACY_DRAFT_KEY = "rafiki.booking-draft";
const SUBMISSION_KEY = "rafiki.booking-submission-key";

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

function loadDraft(params) {
  try {
    sessionStorage.removeItem(LEGACY_DRAFT_KEY); // Drafts from the old 8-step form use a different shape.
    return mergeDraft(JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"), params);
  } catch {
    return mergeDraft(null, params);
  }
}

export default function Booking() {
  const { t } = useTranslation();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const bookingOptions = useBookingOptions();
  const liveOptions = bookingOptions.data;
  const hasLiveOptions = Array.isArray(liveOptions?.extras) && Array.isArray(liveOptions?.locations)
    && !!liveOptions.payment_methods?.manual;
  const options = hasLiveOptions ? liveOptions : DEFAULT_BOOKING_OPTIONS;
  const vehicles = useVehicles({});
  const [s, setS] = useState(() => loadDraft(sp));
  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [permitGuests, setPermitGuests] = useState([newPermitGuest()]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errors, setErrors] = useState({});
  const [barMessage, setBarMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const submitLock = useRef(false);
  const topRef = useRef(null);

  const catalogue = vehicles.data || [];
  const vehicle = useMemo(() => catalogue.find((v) => v.slug === s.vehicle), [catalogue, s.vehicle]);
  const ret = effectiveReturn(s);
  const price = useMemo(() => calculateBookingPrice({
    vehicle,
    pickupDate: s.pickup_date, pickupTime: s.pickup_time,
    returnDate: s.return_date, returnTime: s.return_time,
    pickupType: legFields(s.pickup).type, returnType: legFields(ret).type,
    extras: pricedExtras(s.extras, permitGuests),
    options,
  }), [vehicle, s.pickup_date, s.pickup_time, s.return_date, s.return_time, s.pickup, ret, s.extras, permitGuests, options]);
  const extrasCount = Object.values(pricedExtras(s.extras, permitGuests)).filter((q) => q > 0).length;

  useEffect(() => {
    const { accept_terms, ...draft } = s; // eslint-disable-line no-unused-vars
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage may be unavailable */ }
  }, [s]);

  const touched = () => { setSubmitError(""); setBarMessage(""); };
  const up = (patch) => { touched(); setS((p) => ({ ...p, ...patch })); };
  const upCustomer = (k, v) => { touched(); setErrors((e) => ({ ...e, [`customer.${k}`]: undefined })); setS((p) => ({ ...p, customer: { ...p.customer, [k]: v } })); };
  const upFlight = (k, v) => { touched(); setS((p) => ({ ...p, flight: { ...p.flight, [k]: v } })); };
  const setExtra = (code, qty) => { touched(); setS((p) => ({ ...p, extras: { ...p.extras, [code]: qty } })); };
  const clearError = (key) => setErrors((e) => (e[key] ? { ...e, [key]: undefined } : e));
  const setPermitCount = (count) => {
    touched();
    const n = Math.max(0, Math.min(MAX_PERMIT_GUESTS, count));
    setExtra("driving_permit", n ? 1 : 0);
    setPermitGuests((previous) => (n ? Array.from({ length: n }, (_, i) => previous[i] || newPermitGuest()) : [newPermitGuest()]));
    setErrors((previous) => Object.fromEntries(Object.entries(previous).filter(([key]) => !key.startsWith("permit_guests."))));
  };
  const updatePermitGuest = (index, patch) => { touched(); setPermitGuests((previous) => previous.map((guest, i) => (i === index ? { ...guest, ...patch } : guest))); };

  const ctx = { permitGuests, options, vehicle, price, t };

  // Once a highlighted field is fixed, its message disappears; new problems
  // only appear when the guest presses Continue again.
  useEffect(() => {
    setErrors((previous) => {
      const keys = Object.keys(previous).filter((key) => previous[key]);
      if (!keys.length) return previous;
      const current = validateStep(step, s, ctx);
      const kept = Object.fromEntries(keys.filter((key) => current[key]).map((key) => [key, previous[key]]));
      return Object.keys(kept).length === keys.length ? previous : kept;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s, permitGuests]);
  const stepValid = (i) => Object.keys(validateStep(i, s, ctx)).length === 0;
  const canOpen = (i) => i < step || (i <= maxReached && Array.from({ length: i }, (_, k) => k).every(stepValid));

  const scrollToForm = () => requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  const focusFirstError = () => requestAnimationFrame(() => {
    const el = document.querySelector('[aria-invalid="true"]');
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    el?.focus?.({ preventScroll: true });
  });
  const go = (n) => {
    setStep(n);
    setMaxReached((m) => Math.max(m, n));
    setErrors({});
    setBarMessage("");
    scrollToForm();
  };
  const fail = (e) => {
    setErrors(e);
    setBarMessage(t("booking.flow.fixFields"));
    focusFirstError();
  };
  const next = () => {
    const e = validateStep(step, s, ctx);
    if (Object.keys(e).length) return fail(e);
    go(step + 1);
  };

  const submit = async () => {
    if (submitLock.current) return;
    for (let i = 0; i < STEP_COUNT; i++) {
      const e = validateStep(i, s, ctx);
      if (Object.keys(e).length) {
        if (i !== step) { setStep(i); scrollToForm(); }
        setErrors(e);
        setBarMessage(t("booking.flow.fixFields"));
        setTimeout(focusFirstError, 350);
        return;
      }
    }
    if (price.error || !price.grand_total) {
      setSubmitError(t("booking.priceConfigError"));
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    setSubmitError("");
    setBarMessage("");
    const withPermit = !!s.extras.driving_permit;
    try {
      const form = new FormData();
      form.append("payload", JSON.stringify(toPayload(s, {
        vehicle, totalAmount: price.grand_total, submissionKey: getSubmissionKey(), permitGuests,
        language: document.documentElement.lang || "en",
      })));
      if (withPermit) {
        permitGuests.forEach((guest, index) => {
          form.append(`permit_guest_${index + 1}_passport`, guest.passport);
          form.append(`permit_guest_${index + 1}_driving_licence`, guest.driving_licence);
        });
        setUploadProgress(0);
      }
      const res = await api.upload("/bookings/", form, {
        onUploadProgress: withPermit ? ({ percent }) => setUploadProgress(percent ?? 0) : undefined,
      });
      // Only a saved booking (201 with a reference and token) reaches the confirmation page.
      if (!res?.booking_reference || !res?.access_token) throw new Error("invalid_booking_response");
      if (withPermit) setUploadProgress(100);
      saveGuest(res.booking_reference, res.access_token);
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      let voucher_ready = false;
      const guest = { reference: res.booking_reference, token: res.access_token };
      // The booking is saved; fetch its voucher once. Never resubmit the booking.
      try {
        const pdf = await fetchPdf("/bookings/confirmation/download/", { guest, params: { inline: 1 } }, `${res.booking_reference}-voucher.pdf`);
        triggerDownload(pdf.url, `${res.booking_reference}-voucher.pdf`);
        setTimeout(() => URL.revokeObjectURL(pdf.url), 30_000);
        voucher_ready = true;
      } catch (err) {
        if (import.meta.env.DEV) console.error("Saved booking voucher is not ready yet.", err);
      }
      nav(`/booking/confirmation/${encodeURIComponent(res.booking_reference)}`, { state: { ...res, voucher_ready }, replace: true });
      try { sessionStorage.removeItem(SUBMISSION_KEY); } catch { /* ignore */ }
    } catch (err) {
      if (err instanceof ApiError) {
        const fe = err.fieldErrors();
        const keys = Object.keys(fe);
        if (keys.length) {
          setErrors(Object.fromEntries(keys.map((k) => [formErrorKey(k, s.sameReturn), fe[k] || t("booking.validation.serverField")])));
          const target = Math.min(...keys.map(fieldStep));
          if (target !== step) { setStep(target); scrollToForm(); }
          setTimeout(focusFirstError, 350);
        }
        setSubmitError(err.message || t("booking.submitError"));
      } else if (err?.message === "invalid_booking_response") {
        setSubmitError(t("booking.submitError"));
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

  const isLast = step === STEP_COUNT - 1;
  const stepProps = { s, up, options, errors };

  return (
    <>
      <Seo title={t("booking.title")} path="/book" description={t("seo.book")} />
      <section className="ambient pb-40">
        <div className="container-x max-w-6xl pt-6 sm:pt-10">
          <div className="mb-5 sm:mb-7">
            <p className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[0.28em] text-navy-700">
              <span className="h-0.5 w-8 rounded-full bg-orange-400" aria-hidden />MAMBO CAR HIRE
            </p>
            <h1 className="mt-2 font-display text-4xl font-bold leading-none sm:text-5xl">{t("booking.title")}</h1>
            <p className="mt-2 text-sm text-muted sm:text-base">{t("booking.flow.subtitle")}</p>
          </div>

          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
            <form ref={topRef} noValidate onSubmit={(e) => { e.preventDefault(); isLast ? submit() : next(); }}
              className="glass-frost glass-rim min-w-0 scroll-mt-24 rounded-[var(--radius-panel)] p-4 sm:p-7">
              <BookingProgress step={step} canOpen={canOpen} onJump={go} />
              <TripChips s={s} step={step} vehicle={vehicle} price={price} extrasCount={extrasCount} onJump={go} />
              <div key={step} className="step-pane">
                {step === 0 && <LocationStep {...stepProps} />}
                {step === 1 && <DatesStep {...stepProps} upFlight={upFlight} />}
                {step === 2 && <VehicleStep {...stepProps} vehicles={catalogue} />}
                {step === 3 && (
                  <ExtrasStep {...stepProps} setExtra={setExtra} price={price} permitGuests={permitGuests}
                    setPermitCount={setPermitCount} updatePermitGuest={updatePermitGuest} clearError={clearError}
                    submitting={submitting} uploadProgress={uploadProgress} />
                )}
                {step === 4 && <DetailsStep {...stepProps} upCustomer={upCustomer} price={price} vehicle={vehicle} onJump={go} />}
              </div>
              {submitError && <Alert tone="error" className="mt-6">{submitError}</Alert>}
              {/* Lets Enter submit from a text field; the visible buttons live in the bottom bar. */}
              <button type="submit" className="sr-only" tabIndex={-1} aria-hidden>{isLast ? t("booking.flow.confirm") : t("actions.continue")}</button>
            </form>

            <aside className="hidden lg:block">
              <div className="sticky top-24">
                <BookingSummary s={s} price={price} vehicle={vehicle} options={options} showImage onJump={isLast ? go : undefined} />
              </div>
            </aside>
          </div>
        </div>
      </section>

      <BookingBar total={price.grand_total} days={price.rental_days} isFirst={step === 0} isLast={isLast}
        submitting={submitting} message={barMessage}
        onBack={() => go(step - 1)} onNext={isLast ? submit : next} />
    </>
  );
}

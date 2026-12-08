import { useTranslation } from "react-i18next";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, CheckCircle2, Home, Info, MapPin, MessageCircle, Settings } from "lucide-react";
import { api } from "../../lib/api";
import { fmtDate, fmtTime, usd, whatsappLink } from "../../lib/format";
import { getBusinessInfo } from "../../data/businessInfo";
import { loadGuest } from "../../lib/guest";
import { Seo } from "../../lib/seo";
import { Alert, Badge, Button, Skeleton } from "../../components/ui";
import { VehicleImage } from "../../components/VehicleCard";

function Row({ label, value, strong }) {
  return (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className={strong ? "font-semibold text-navy-900" : "text-muted"}>{label}</dt>
      <dd className={strong ? "font-display text-xl font-bold text-navy-900 tabular-nums" : "tabular-nums text-navy-900"}>{value}</dd>
    </div>
  );
}

export default function Confirmation() {
  const { t } = useTranslation();
  const { state } = useLocation();
  const { bookingReference: routeReference } = useParams();
  const bookingReference = routeReference || state?.booking_reference;
  const business = getBusinessInfo();
  const confirmationWhatsApp = whatsappLink(business.whatsappNumber,
    `Hello Mambo Car Hire, I have a question about booking ${bookingReference || ""}.`);
  const storedGuest = loadGuest();
  const guest = storedGuest?.reference === bookingReference ? storedGuest : null;
  // Full booking details come from the backend (authorised by the guest token), never from the form.
  const booking = useQuery({ queryKey: ["guest-booking", bookingReference], enabled: !!guest && !!bookingReference,
    queryFn: () => api.get("/bookings/track/", { guest }), retry: 1 });
  const b = booking.data;
  const bookingStatus = state?.booking_status || b?.booking_status;
  const bookingStatusDisplay = state?.booking_status_display || b?.booking_status_display;
  const paymentMethod = state?.payment_method || b?.payment_method;
  const paymentMethodDisplay = state?.payment_method_display || b?.payment_method_display;
  const grandTotal = state?.grand_total || b?.grand_total;

  if (!bookingReference || !guest) return <Navigate to="/booking/manage" replace />;

  return (
    <>
      <Seo title={t("confirmation.title")} noindex />
      <section className="bg-sand-50">
        <div className="container-x max-w-5xl py-14 sm:py-20">
          <div className="stagger text-center">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-navy-50 text-navy-600">
              <CheckCircle2 className="size-9" />
            </span>
            <p className="eyebrow mt-6 justify-center">{bookingStatus === "CONFIRMED" ? t("confirmation.accepted") : t("confirmation.submitted")}</p>
            <h1 className="display-lg mt-3">{t("confirmation.thanks", { name: b?.customer?.full_name?.split(" ")[0] || "" })}</h1>
            <p className="lead mx-auto mt-4 max-w-xl" role="status">{t("confirmation.successMessage")}</p>
          </div>

          <div className="mt-12 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
            {/* Booking card */}
            <div className="card overflow-hidden">
              <div className="border-b border-line bg-white p-5"><p className="text-xs font-semibold uppercase tracking-wider text-muted">{t("confirmation.reference")}</p><p className="mt-1 font-display text-2xl font-bold tracking-wide text-navy-900">{bookingReference}</p></div>
              {booking.isLoading ? <div className="space-y-3 p-5"><Skeleton className="h-32" /><Skeleton className="h-16" /></div> : b ? (
                <div className="p-5">
                  <div className="flex gap-4">
                    <div className="h-20 w-28 shrink-0 overflow-hidden rounded-xl bg-sand-100"><VehicleImage vehicle={b.vehicle} image={b.vehicle.image ? { url: b.vehicle.image } : null} /></div>
                    <div>
                      <p className="font-display text-lg font-semibold text-navy-900">{b.vehicle.name}</p>
                      <p className="text-sm text-muted">{b.vehicle.transmission} · {b.vehicle.passenger_capacity} {t("vehicle.passengers")}</p>
                      <p className="mt-1 text-sm text-muted">{t("booking.durationDays", { count: b.rental_days })}</p>
                    </div>
                  </div>
                  <dl className="mt-5 grid gap-4 border-t border-line pt-5 sm:grid-cols-2">
                    <div className="flex gap-3"><CalendarDays className="mt-0.5 size-5 shrink-0 text-orange-600" /><div><dt className="text-xs font-semibold uppercase tracking-wider text-muted">{t("confirmation.pickup")}</dt>
                      <dd className="text-sm text-navy-900">{fmtDate(b.pickup_date)}, {fmtTime(b.pickup_time)}</dd>
                      <dd className="text-sm text-muted">{b.pickup_type_display}{b.pickup_area && ` — ${b.pickup_area}`}</dd></div></div>
                    <div className="flex gap-3"><MapPin className="mt-0.5 size-5 shrink-0 text-orange-600" /><div><dt className="text-xs font-semibold uppercase tracking-wider text-muted">{t("confirmation.return")}</dt>
                      <dd className="text-sm text-navy-900">{fmtDate(b.return_date)}, {fmtTime(b.return_time)}</dd>
                      <dd className="text-sm text-muted">{b.return_type_display}{b.return_area && ` — ${b.return_area}`}</dd></div></div>
                  </dl>
                </div>
              ) : <Alert tone="info" className="m-5">{t("confirmation.detailsUnavailable")}</Alert>}
              <div className="flex items-start gap-3 border-t border-line bg-sand-50 p-5 text-sm text-muted">
                <Info className="mt-0.5 size-5 shrink-0 text-orange-600" />
                <p>{t("confirmation.pendingNote")}</p>
              </div>
            </div>

            {/* Summary & actions */}
            <div className="space-y-6">
              <div className="card p-5">
                <div className="flex flex-wrap gap-2">
                  <Badge status={bookingStatus}>{bookingStatus === "CONFIRMED" ? t("confirmation.accepted") : bookingStatus === "PENDING_CONFIRMATION" ? t("manage.awaiting") : bookingStatusDisplay}</Badge>
                  <Badge status={b?.payment_status || state?.payment_status}>{b?.payment_status_display || state?.payment_status_display}</Badge>
                  <Badge tone="slate">{paymentMethod === "MANUAL" ? t("booking.manualPay") : paymentMethodDisplay}</Badge>
                </div>
                {paymentMethod === "MANUAL" && <Alert tone="info" className="mt-4">{t("confirmation.localPaymentNote")}</Alert>}
                <dl className="mt-4 divide-y divide-line">
                  {b && <>
                    <Row label={t("confirmation.rental", { days: b.rental_days, rate: usd(b.daily_rate) })} value={usd(b.rental_total)} />
                    <Row label={t("confirmation.pickupFee")} value={Number(b.pickup_fee) ? usd(b.pickup_fee) : t("confirmation.free")} />
                    <Row label={t("confirmation.returnFee")} value={Number(b.return_fee) ? usd(b.return_fee) : t("confirmation.free")} />
                    {b.extras.map((e) => <Row key={e.code} label={`${e.service_name} × ${e.quantity}`} value={usd(e.total_price)} />)}
                    {Number(b.tax_amount) > 0 && <Row label={t("confirmation.tax")} value={usd(b.tax_amount)} />}
                  </>}
                  <Row label={t("confirmation.total")} value={usd(grandTotal)} strong />
                </dl>
              </div>
              {!!b?.documents?.length && <div className="card p-5">
                <h2 className="font-semibold text-navy-900">{t("confirmation.uploadedDocuments")}</h2>
                <ul className="mt-3 space-y-2 text-sm text-muted">{b.documents.map((doc, index) => <li key={`${doc.document_type}-${index}`}>{doc.document_type_display}: {doc.status}</li>)}</ul>
              </div>}
              <div className="space-y-2.5">
                <Button to="/booking/manage" variant="navy" size="lg" icon={Settings} className="w-full">
                  {paymentMethod === "ONLINE" ? t("confirmation.payView") : t("confirmation.viewPayment")}
                </Button>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {confirmationWhatsApp && <Button href={confirmationWhatsApp} target="_blank" rel="noopener noreferrer" variant="whatsapp" icon={MessageCircle}>{t("confirmation.whatsapp")}</Button>}
                  <Button to="/" variant="outline" icon={Home} className={confirmationWhatsApp ? "" : "sm:col-span-2"}>{t("confirmation.home")}</Button>
                </div>
              </div>
              <p className="text-center text-xs text-muted">{t("confirmation.keepReference")}</p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

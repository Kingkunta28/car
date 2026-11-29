import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ArrowUpRight, Briefcase, Car, Fuel, Settings2, Users } from "lucide-react";
import { cx, usd } from "../lib/format";
import vehiclePhotos from "../lib/vehicle-photos";
import { Badge } from "./ui";

/** Real photo if uploaded; otherwise a composed, branded panel (never a cartoon car). */
export function VehicleImage({ vehicle, image, className, eager = false, sizes = "(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" }) {
  const { t } = useTranslation();
  const [useRemoteFallback, setUseRemoteFallback] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const img = image || vehicle?.images?.[0];
  const bundledUrl = vehiclePhotos[vehicle?.slug];
  const publicVehicleImage = img?.url?.startsWith("/images/cars/") ? img.url : null;
  const preferredUrl = publicVehicleImage || bundledUrl || img?.url;
  const remoteUrl = img?.url && img.url !== preferredUrl ? img.url : bundledUrl && bundledUrl !== preferredUrl ? bundledUrl : null;
  const imageUrl = useRemoteFallback ? remoteUrl : preferredUrl;
  if (imageUrl && !imageFailed) {
    return (
      <img src={imageUrl} alt={img?.alt_text || `${vehicle.brand} ${vehicle.model} for hire in Zanzibar`}
        loading={eager ? "eager" : "lazy"} decoding="async" sizes={sizes}
        onError={() => {
          if (!useRemoteFallback && remoteUrl) setUseRemoteFallback(true);
          else setImageFailed(true);
        }}
        className={cx("h-full w-full object-cover", className)} />
    );
  }
  return (
    <div role="img" aria-label={`${vehicle?.name || t("ui.vehicle")} — ${t("vehicle.photoSoon")}`}
      className={cx("relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-navy-900 text-white/70", className)}>
      <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_70%_20%,rgb(253_102_3/0.28),transparent_60%)]" aria-hidden />
      <div className="hairline-grid absolute inset-0" aria-hidden />
      <Car className="relative size-10 text-orange-400" strokeWidth={1.3} aria-hidden />
      <span className="relative mt-3 font-display text-lg font-semibold text-white">{vehicle?.brand} {vehicle?.model}</span>
      <span className="relative mt-0.5 text-[11px] uppercase tracking-[0.25em] text-white/50">{t("vehicle.photoSoon")}</span>
    </div>
  );
}

export function Spec({ icon: Icon, children }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted">
      <Icon className="size-4 text-navy-600" aria-hidden /> {children}
    </span>
  );
}

export default function VehicleCard({ vehicle, query = "" }) {
  const { t } = useTranslation();
  return (
    <article className="group relative flex h-full flex-col border-t border-navy-900/20 bg-white pt-4">
      <Link to={`/fleet/${vehicle.slug}`} data-reveal-img tabIndex={-1} aria-hidden="true" className="relative block aspect-[4/3] overflow-hidden rounded-[14px] bg-sand-100 shadow-[var(--shadow-card)] transition-shadow duration-500 group-hover:shadow-[var(--shadow-lift)]">
        <VehicleImage vehicle={vehicle} className="transition-[scale] duration-[1.2s] ease-[var(--ease-out-soft)] group-hover:scale-[1.035]" />
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-950/35 via-transparent to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" aria-hidden />
        <span className="glass-chip absolute left-3 top-3 rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.18em]">{vehicle.category_display}</span>
        <span className="absolute bottom-3 right-3 grid size-11 translate-y-2 place-items-center rounded-full bg-orange-400 text-navy-950 opacity-0 shadow-[var(--shadow-glow)] transition duration-500 group-hover:translate-y-0 group-hover:opacity-100" aria-hidden>
          <ArrowUpRight className="size-5" aria-hidden />
        </span>
      </Link>
      <div className="flex flex-1 flex-col px-1 py-5">
        <div className="flex items-start justify-between gap-4">
        <h3 className="font-display text-3xl font-semibold leading-none">
          <Link to={`/fleet/${vehicle.slug}`} className="after:absolute after:inset-0 focus:outline-none">{vehicle.name}</Link>
        </h3>
        <p className="shrink-0 text-right font-display text-2xl font-semibold text-navy-900">{usd(vehicle.price_per_day)}<span className="block font-sans text-[10px] uppercase tracking-wider text-muted">/ {t("vehicle.perDay")}</span></p>
        </div>
        <p className="mt-2 text-xs uppercase tracking-[0.14em] text-muted">{vehicle.brand} {vehicle.model}{vehicle.year ? ` · ${vehicle.year}` : ""}</p>
        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2.5 border-t border-navy-900/10 pt-5">
          <Spec icon={Settings2}>{vehicle.transmission_display}</Spec>
          <Spec icon={Users}>{vehicle.passenger_capacity} {t("vehicle.passengers")}</Spec>
          <Spec icon={Fuel}>{vehicle.fuel_type_display}</Spec>
          <Spec icon={Briefcase}>{vehicle.luggage_capacity} {t("vehicle.luggage")}</Spec>
        </div>
        <div className="relative z-10 mt-6 flex gap-2 pt-1">
          <Link to={`/fleet/${vehicle.slug}`} className="inline-flex h-10 flex-1 items-center justify-center rounded-full border border-line text-sm font-semibold text-navy-900 transition hover:border-navy-600 hover:bg-navy-50">{t("actions.details")}</Link>
          <Link to={`/book?vehicle=${vehicle.slug}${query}`} className="inline-flex h-10 flex-1 items-center justify-center rounded-full bg-orange-400 text-sm font-semibold text-navy-950 transition hover:bg-orange-300 active:bg-orange-500">{t("actions.book")}</Link>
        </div>
      </div>
    </article>
  );
}

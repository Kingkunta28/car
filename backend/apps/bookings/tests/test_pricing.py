from datetime import timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from apps.bookings.models import ExtraService
from apps.bookings.pricing import build_quote, rental_days_between
from apps.bookings.vehicle_data import STATIC_VEHICLE_RATES, quote_vehicle
from apps.core.models import SiteSettings
from apps.core.tests import factories as f


class PricingEngineTests(TestCase):
    def setUp(self):
        self.v = f.vehicle(price_per_day=Decimal("50.00"))
        self.start = timezone.now() + timedelta(days=5)

    def q(self, days=3, pickup="AIRPORT", ret="AIRPORT", extras=None, hours=0):
        return build_quote(vehicle=self.v, pickup_at=self.start, return_at=self.start + timedelta(days=days, hours=hours),
                           pickup_type=pickup, return_type=ret, extras=extras)

    def test_rental_total_per_day(self):
        q = self.q(days=3)
        self.assertEqual(q.rental_days, 3)
        self.assertEqual(q.rental_total, Decimal("150.00"))
        self.assertEqual(q.grand_total, Decimal("150.00"))

    def test_all_static_suzuki_vehicles_use_twenty_five_dollars_per_day(self):
        suzuki_rates = {slug: rate for slug, rate in STATIC_VEHICLE_RATES.items() if slug.startswith("suzuki-")}
        self.assertTrue(suzuki_rates)
        self.assertEqual(set(suzuki_rates.values()), {Decimal("25.00")})
        for slug, rate in suzuki_rates.items():
            vehicle = quote_vehicle({"slug": slug, "name": slug, "price_per_day": str(rate)})
            quote = build_quote(vehicle=vehicle, pickup_at=self.start, return_at=self.start + timedelta(days=3),
                                pickup_type="AIRPORT", return_type="AIRPORT")
            self.assertEqual(quote.rental_total, Decimal("75.00"))

    def test_partial_day_rounds_up(self):
        self.assertEqual(self.q(days=2, hours=1).rental_days, 3)
        self.assertEqual(rental_days_between(self.start, self.start + timedelta(hours=5)), 1)

    def test_airport_and_town_are_free(self):
        for loc in ("AIRPORT", "TOWN"):
            q = self.q(pickup=loc, ret=loc)
            self.assertEqual(q.pickup_fee, Decimal("0.00"))
            self.assertEqual(q.return_fee, Decimal("0.00"))

    def test_delivery_fee_is_charged_independently_for_each_outside_leg(self):
        airport = self.q(pickup="AIRPORT", ret="AIRPORT")
        self.assertEqual((airport.pickup_fee, airport.return_fee), (Decimal("0.00"), Decimal("0.00")))

        outside_pickup = self.q(pickup="OUTSIDE_ZONE", ret="AIRPORT")
        self.assertEqual((outside_pickup.pickup_fee, outside_pickup.return_fee),
                         (Decimal("20.00"), Decimal("0.00")))

        outside_return = self.q(pickup="AIRPORT", ret="OUTSIDE_ZONE")
        self.assertEqual((outside_return.pickup_fee, outside_return.return_fee),
                         (Decimal("0.00"), Decimal("20.00")))

        both_outside = self.q(pickup="OUTSIDE_ZONE", ret="OUTSIDE_ZONE")
        self.assertEqual((both_outside.pickup_fee, both_outside.return_fee),
                         (Decimal("20.00"), Decimal("20.00")))
        self.assertEqual(both_outside.grand_total, Decimal("190.00"))  # 150 rental + 20 pickup + 20 return

        for pickup in ("AIRPORT", "TOWN"):
            for ret in ("AIRPORT", "TOWN"):
                quote = self.q(pickup=pickup, ret=ret)
                self.assertEqual(quote.pickup_fee, Decimal("0.00"))
                self.assertEqual(quote.return_fee, Decimal("0.00"))

    def test_baby_seat_is_five_dollars_per_seat_per_day(self):
        q = self.q(days=3, extras={"baby_seat": 1})
        self.assertEqual(q.extras_total, Decimal("15.00"))  # 1 seat × 3 days × $5
        line = [l for l in q.lines if l.code == "baby_seat"][0]
        self.assertEqual(line.unit_price, Decimal("5.00"))
        self.assertEqual(line.quantity, 1)
        self.assertEqual(line.pricing_type, "PER_UNIT_PER_DAY")
        self.assertEqual(line.description, "Baby seat — 1 × 3 days")
        self.assertEqual(line.name, "Baby seat")

    def test_baby_seat_scales_with_days_and_seats(self):
        self.assertEqual(self.q(days=1, extras={"baby_seat": 1}).extras_total, Decimal("5.00"))
        self.assertEqual(self.q(days=7, extras={"baby_seat": 1}).extras_total, Decimal("35.00"))
        self.assertEqual(self.q(days=3, extras={"baby_seat": 2}).extras_total, Decimal("30.00"))
        # A started extra day is a rental day for the seat too.
        self.assertEqual(self.q(days=2, hours=1, extras={"baby_seat": 1}).extras_total, Decimal("15.00"))

    def test_baby_seat_unit_price_remains_editable_in_service_configuration(self):
        ExtraService.objects.filter(code="baby_seat").update(price=Decimal("6.00"))
        self.assertEqual(self.q(days=3, extras={"baby_seat": 2}).extras_total, Decimal("36.00"))

    def test_baby_seat_volume_discount_is_not_applied(self):
        ExtraService.objects.filter(code="baby_seat").update(
            bulk_min_quantity=2, bulk_unit_price=Decimal("1.00"),
        )
        self.assertEqual(self.q(days=3, extras={"baby_seat": 2}).extras_total, Decimal("30.00"))

    def test_baby_seat_zero_quantity_ignored(self):
        self.assertEqual(self.q(extras={"baby_seat": 0}).extras_total, Decimal("0.00"))

    def test_baby_seat_max_quantity_enforced(self):
        with self.assertRaises(ValidationError):
            self.q(extras={"baby_seat": 99})

    def test_driving_permit_is_charged_per_driver(self):
        self.assertEqual(self.q(extras={"driving_permit": 1}).extras_total, Decimal("20.00"))
        self.assertEqual(self.q(extras={"driving_permit": 2}).extras_total, Decimal("40.00"))

    def test_full_combination(self):
        q = self.q(days=4, pickup="OUTSIDE_ZONE", ret="TOWN", extras={"baby_seat": 2, "driving_permit": 1})
        # 4×50 + 20 delivery + 2 seats × 4 days × $5 + 20 permit
        self.assertEqual(q.grand_total, Decimal("280.00"))

    def test_prices_come_from_database(self):
        ExtraService.objects.filter(code="baby_seat").update(price=Decimal("7.50"))
        self.assertEqual(self.q(days=2, extras={"baby_seat": 1}).extras_total, Decimal("15.00"))

    def test_unknown_or_location_extra_rejected(self):
        for code in ("free_upgrade", ExtraService.OUTSIDE_ZONE):
            with self.assertRaises(ValidationError):
                self.q(extras={code: 1})

    def test_tax_applied_when_configured(self):
        s = SiteSettings.load()
        s.tax_rate = Decimal("18.00")
        s.save()
        q = self.q(days=1)
        self.assertEqual(q.tax_amount, Decimal("9.00"))
        self.assertEqual(q.grand_total, Decimal("59.00"))

    def test_daily_rate_override_keeps_agreed_price(self):
        self.v.price_per_day = Decimal("80.00")
        self.v.save()
        q = build_quote(vehicle=self.v, pickup_at=self.start, return_at=self.start + timedelta(days=2),
                        pickup_type="AIRPORT", return_type="AIRPORT", daily_rate=Decimal("50.00"))
        self.assertEqual(q.rental_total, Decimal("100.00"))

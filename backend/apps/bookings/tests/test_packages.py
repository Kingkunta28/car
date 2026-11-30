from decimal import Decimal

import pypdfium2 as pdfium
from django.test import TestCase
from rest_framework.test import APIClient

from apps.bookings.models import Booking
from apps.core.tests import factories as f

URL = "/api/v1/bookings/"


class PackageAndPermitPricingTests(TestCase):
    """Packages only pre-select existing services; prices come from the normal quote."""

    def setUp(self):
        self.client = APIClient()
        self.v = f.vehicle()  # $55/day; factory bookings are 3 days

    def create(self, payload, files=None):
        with self.captureOnCommitCallbacks(execute=True):
            if files:
                return self.client.post(URL, f.multipart(payload, **files), format="multipart")
            return self.client.post(URL, payload, format="json")

    def permit_files(self, drivers):
        files = {}
        for n in range(1, drivers + 1):
            files[f"permit_guest_{n}_passport"] = f.pdf_upload(f"passport-{n}.pdf")
            files[f"permit_guest_{n}_driving_licence"] = f.pdf_upload(f"licence-{n}.pdf")
        return files

    def voucher_text(self, res):
        pdf = self.client.get("/api/v1/bookings/confirmation/download/",
                              HTTP_X_BOOKING_REFERENCE=res.data["booking_reference"],
                              HTTP_X_BOOKING_TOKEN=res.data["access_token"])
        self.assertEqual(pdf.status_code, 200)
        doc = pdfium.PdfDocument(b"".join(pdf.streaming_content))
        try:
            return " ".join(doc[i].get_textpage().get_text_range() for i in range(len(doc)))
        finally:
            doc.close()

    def test_options_expose_packages_and_new_prices(self):
        data = self.client.get("/api/v1/booking-options/").data
        self.assertEqual(data["locations"][2]["fee"], "20.00")
        permit = next(e for e in data["extras"] if e["code"] == "driving_permit")
        self.assertEqual((permit["price"], permit["pricing_type"]), ("20.00", "PER_UNIT"))
        self.assertEqual([p["code"] for p in data["packages"]],
                         ["airport_arrival", "family_island", "hotel_door_to_door"])
        self.assertNotIn("price", data["packages"][0])  # packages carry no prices of their own

    def test_two_drivers_cost_forty(self):
        payload = f.booking_payload(self.v, extras={"driving_permit": 1})
        payload["permit_guests"] = [{"guest_name": "Asha"}, {"guest_name": "Baraka"}]
        res = self.create(payload, files=self.permit_files(2))
        self.assertEqual(res.status_code, 201, res.data)
        b = Booking.objects.get(booking_reference=res.data["booking_reference"])
        permit = b.extras.get(code="driving_permit")
        self.assertEqual((permit.quantity, permit.total_price), (2, Decimal("40.00")))
        self.assertEqual(b.extras.filter(code="driving_permit").count(), 1)  # one line, not duplicated
        self.assertEqual(b.grand_total, Decimal("205.00"))  # 165 rental + 40 permits
        text = self.voucher_text(res)
        self.assertIn("$20.00 per driver", text)
        self.assertIn("$40.00", text)

    def test_hotel_package_charges_each_outside_leg_once(self):
        payload = f.booking_payload(self.v, pickup_type="OUTSIDE_ZONE", return_type="OUTSIDE_ZONE",
                                    package="hotel_door_to_door")
        res = self.create(payload)
        self.assertEqual(res.status_code, 201, res.data)
        b = Booking.objects.get(booking_reference=res.data["booking_reference"])
        self.assertEqual((b.pickup_fee, b.return_fee), (Decimal("20.00"), Decimal("20.00")))
        self.assertEqual(b.grand_total, Decimal("205.00"))  # 165 + 20 + 20, no package fee or discount
        self.assertEqual(b.pricing_breakdown["package"], {"code": "hotel_door_to_door", "name": "Hotel Door-to-Door"})
        text = self.voucher_text(res)
        self.assertIn("PACKAGE: Hotel Door-to-Door", text)
        self.assertIn("$205.00", text)

    def test_package_does_not_duplicate_an_already_selected_service(self):
        payload = f.booking_payload(self.v, extras={"baby_seat": 2}, package="family_island")
        res = self.create(payload)
        self.assertEqual(res.status_code, 201, res.data)
        b = Booking.objects.get(booking_reference=res.data["booking_reference"])
        seat = b.extras.get(code="baby_seat")
        self.assertEqual((seat.quantity, seat.total_price), (2, Decimal("30.00")))  # 2 seats × 3 days × $5
        self.assertEqual(b.grand_total, Decimal("195.00"))

    def test_package_with_missing_required_service_is_rejected(self):
        res = self.create(f.booking_payload(self.v, package="airport_arrival"))  # no permit selected
        self.assertEqual(res.status_code, 400)
        self.assertIn("package", str(res.data))
        self.assertFalse(Booking.objects.exists())

    def test_unknown_package_is_rejected(self):
        res = self.create(f.booking_payload(self.v, package="free_upgrade"))
        self.assertEqual(res.status_code, 400)
        self.assertFalse(Booking.objects.exists())

    def test_booking_without_package_is_unchanged(self):
        res = self.create(f.booking_payload(self.v))
        self.assertEqual(res.status_code, 201, res.data)
        b = Booking.objects.get(booking_reference=res.data["booking_reference"])
        self.assertNotIn("package", b.pricing_breakdown)
        self.assertEqual(b.grand_total, Decimal("165.00"))

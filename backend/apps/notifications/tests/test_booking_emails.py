from django.core import mail
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.core.tests import factories as f

ADMIN = "kikosistar@gmail.com"


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", OWNER_NOTIFICATION_EMAIL=ADMIN)
class NewBookingEmailTests(TestCase):
    def test_new_booking_emails_admin_and_customer_with_booking_pdf(self):
        payload = f.booking_payload(f.vehicle())
        customer = payload["customer"]["email"]
        with self.captureOnCommitCallbacks(execute=True):
            res = APIClient().post("/api/v1/bookings/", payload, format="json")
        self.assertEqual(res.status_code, 201, res.data)
        ref = res.data["booking_reference"]

        # Exactly two emails: one to the admin, one to the customer.
        self.assertEqual(len(mail.outbox), 2)
        by_recipient = {tuple(m.to): m for m in mail.outbox}
        self.assertEqual(set(by_recipient), {(ADMIN,), (customer,)})
        admin_mail, customer_mail = by_recipient[(ADMIN,)], by_recipient[(customer,)]

        # Admin replies go straight to the customer.
        self.assertEqual(admin_mail.reply_to, [customer])
        self.assertEqual(admin_mail.cc, [])
        self.assertEqual(admin_mail.bcc, [])

        # Each email carries the booking PDF.
        for m in (admin_mail, customer_mail):
            self.assertIn(ref, m.subject)
            pdfs = {name: (content, mimetype) for name, content, mimetype in m.attachments}
            content, mimetype = pdfs[f"Mambo-Car-Hire-Booking-{ref}.pdf"]
            self.assertEqual(mimetype, "application/pdf")
            self.assertTrue(content.startswith(b"%PDF"))

"""Mailjet Transactional Email API v3.1 integration.

Every Mailjet HTTP call here is MOCKED (no real email is sent): these tests
check what the app sends to https://api.mailjet.com/v3.1/send and how it reacts
to Mailjet's answers.
"""
import base64
import json
import os
import subprocess
import sys
import uuid
from datetime import timedelta
from decimal import Decimal
from pathlib import Path
from unittest import mock

import requests
from django.core import mail
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.bookings.models import Booking, BookingStatus
from apps.bookings.services import change_status
from apps.core.exceptions import BusinessRuleError
from apps.core.tests import factories as f
from apps.notifications import services as notify
from apps.notifications.models import DeliveryStatus, NotificationLog
from apps.notifications.models import NotificationType as T
from apps.notifications.tasks import process_notification_queue

ADMIN = "kikosistar@gmail.com"
MAILJET = dict(
    EMAIL_BACKEND="anymail.backends.mailjet.EmailBackend",
    ANYMAIL={"MAILJET_API_KEY": "pub-key", "MAILJET_SECRET_KEY": "priv-key", "REQUESTS_TIMEOUT": 20},
    DEFAULT_FROM_EMAIL=f"MAMBO CAR HIRE <{ADMIN}>",
    OWNER_NOTIFICATION_EMAIL=ADMIN,
    BACKEND_URL="https://api.mambo.test",  # as on Render: images in emails need absolute HTTPS URLs
)
URL = "/api/v1/bookings/"


class FakeMailjet:
    """Stands in for requests.Session.request against the Mailjet API."""

    def __init__(self, status=200):
        self.status = status
        self.calls = []

    def __call__(self, session, method, url, **kwargs):
        body = json.loads(kwargs["data"])
        self.calls.append({"method": method, "url": url, "auth": kwargs.get("auth"), "body": body,
                           "timeout": kwargs.get("timeout")})
        if self.status == 200:
            data = {"Messages": [{"Status": "success", "To": [
                {"Email": m["To"][0]["Email"], "MessageUUID": str(uuid.uuid4()), "MessageID": 7000 + len(self.calls),
                 "MessageHref": "https://api.mailjet.com/v3/REST/message/1"}], "Cc": [], "Bcc": []}
                for m in body["Messages"]]}
        else:
            data = {"ErrorMessage": "simulated Mailjet error", "StatusCode": self.status}
        response = requests.Response()
        response.status_code, response.url, response.encoding = self.status, url, "utf-8"
        response.reason = "OK" if self.status == 200 else "Simulated error"
        response.headers["Content-Type"] = "application/json"
        response._content = json.dumps(data).encode()
        return response

    def messages(self):
        """Each sent message with Globals merged in (anymail puts shared fields there)."""
        out = []
        for call in self.calls:
            globals_ = call["body"].get("Globals", {})
            out.extend({**globals_, **m, "_call": call} for m in call["body"]["Messages"])
        return out


def patched(fake):
    return mock.patch("requests.Session.request", autospec=True, side_effect=fake)


@override_settings(**MAILJET)
class MailjetBookingEmailTests(TestCase):
    def setUp(self):
        self.v = f.vehicle()
        self.client = APIClient()

    def book(self, fake, **payload_kw):
        payload = f.booking_payload(self.v, **payload_kw)
        with patched(fake), self.captureOnCommitCallbacks(execute=True):
            res = self.client.post(URL, payload, format="json")
        return payload, res

    def test_new_booking_sends_customer_and_admin_email_through_mailjet_v31(self):
        fake = FakeMailjet()
        payload, res = self.book(fake)
        self.assertEqual(res.status_code, 201, res.data)
        booking = Booking.objects.get(booking_reference=res.data["booking_reference"])  # saved first
        ref, customer = booking.booking_reference, payload["customer"]["email"]

        self.assertEqual(len(fake.calls), 2)
        for call in fake.calls:
            self.assertEqual((call["method"], call["url"]), ("POST", "https://api.mailjet.com/v3.1/send"))
            self.assertEqual(call["auth"], ("pub-key", "priv-key"))  # HTTP Basic: public, private key
            self.assertEqual(call["timeout"], 20)
        by_to = {m["To"][0]["Email"]: m for m in fake.messages()}
        self.assertEqual(set(by_to), {customer, ADMIN})
        for m in by_to.values():
            self.assertEqual(m["From"], {"Email": ADMIN, "Name": "MAMBO CAR HIRE"})
            self.assertIn(ref, m["Subject"])
            names = {a["Filename"] for a in m["Attachments"]}
            self.assertIn(f"Mambo-Car-Hire-Booking-{ref}.pdf", names)
            pdf = next(a for a in m["Attachments"] if a["Filename"].endswith(f"Booking-{ref}.pdf"))
            self.assertTrue(base64.b64decode(pdf["Base64Content"]).startswith(b"%PDF"))
            self.assertNotIn("<", m["TextPart"])  # meaningful plain-text alternative, no markup
            self.assertIn(ref, m["TextPart"])
            log_id = json.loads(m["EventPayload"])["notification_id"]
            self.assertTrue(NotificationLog.objects.filter(pk=log_id).exists())

        guest, admin = by_to[customer], by_to[ADMIN]
        for text in ("Amina Guest", ref, self.v.name, "Pending confirmation", "pending confirmation",
                     "pay in person when you arrive"):
            self.assertIn(text, guest["HTMLPart"])
        self.assertNotIn("booking is confirmed", guest["HTMLPart"].lower())  # never claimed before staff confirm
        self.assertEqual(admin["ReplyTo"], {"Email": customer})  # admin reply goes to the customer
        for text in ("NEW BOOKING", ref, "Amina Guest", customer, payload["customer"]["phone"], self.v.name,
                     f"${booking.grand_total}", "Review in dashboard", f"/admin/bookings/{booking.pk}"):
            self.assertIn(text, admin["HTMLPart"])
        self.assertIn(f"mailto:{customer}", admin["HTMLPart"])
        self.assertIn('<img src="https://api.mambo.test/static/core/mambo-logo.png"', guest["HTMLPart"])

        logs = NotificationLog.objects.filter(booking=booking)
        self.assertEqual(logs.count(), 2)
        for log in logs:
            self.assertEqual(log.delivery_status, DeliveryStatus.SENT)  # accepted by Mailjet
            self.assertTrue(log.provider_message_id)
            self.assertEqual(log.provider_event, "")  # delivery not yet reported

    def test_simplified_booking_form_emails_customer_and_owner(self):
        # The four-step form sends only name, WhatsApp and email, and no documents.
        fake = FakeMailjet()
        payload, res = self.book(fake, pickup_type="OUTSIDE_ZONE", extras={"driving_permit": 2, "baby_seat": 1},
                                 pickup_area="", customer={"full_name": "Amina Guest", "email": "amina@example.com",
                                                           "phone": "+44 7700 900123", "nationality": "", "additional_info": ""})
        self.assertEqual(res.status_code, 201, res.data)
        booking = Booking.objects.get(booking_reference=res.data["booking_reference"])
        by_to = {m["To"][0]["Email"]: m for m in fake.messages()}
        self.assertEqual(set(by_to), {"amina@example.com", ADMIN})
        for m in by_to.values():
            self.assertTrue(any(a["Filename"].endswith(f"Booking-{booking.booking_reference}.pdf") for a in m["Attachments"]))
        admin = by_to[ADMIN]["HTMLPart"]
        for text in ("Amina Guest", "amina@example.com", "+44 7700 900123", f"${booking.grand_total}"):
            self.assertIn(text, admin)
        self.assertEqual(set(NotificationLog.objects.filter(booking=booking).values_list("delivery_status", flat=True)),
                         {DeliveryStatus.SENT})

    def test_mailjet_outage_never_affects_the_booking_and_is_retried(self):
        payload, res = self.book(FakeMailjet(status=503))
        self.assertEqual(res.status_code, 201, res.data)
        booking = Booking.objects.get(booking_reference=res.data["booking_reference"])
        self.assertEqual(booking.grand_total, Decimal("165.00"))  # pricing untouched
        logs = NotificationLog.objects.filter(booking=booking)
        self.assertEqual({l.delivery_status for l in logs}, {DeliveryStatus.FAILED})
        self.assertTrue(all("HTTP 503" in l.error_message and l.next_retry_at for l in logs))

        # The periodic sweep retries once the back-off has passed; Mailjet is back up.
        logs.update(next_retry_at=timezone.now() - timedelta(seconds=1))
        fake = FakeMailjet()
        with patched(fake):
            process_notification_queue()
        self.assertEqual(len(fake.calls), 2)
        self.assertEqual({l.delivery_status for l in logs.all()}, {DeliveryStatus.SENT})
        self.assertEqual({l.attempts for l in logs.all()}, {2})

    def test_rejected_request_is_not_retried(self):
        _, res = self.book(FakeMailjet(status=400))
        logs = NotificationLog.objects.filter(booking__booking_reference=res.data["booking_reference"])
        self.assertEqual({(l.delivery_status, l.attempts) for l in logs}, {(DeliveryStatus.ABANDONED, 1)})
        self.assertIsNone(logs.first().next_retry_at)

    def test_authentication_error_is_retried_until_keys_are_fixed(self):
        _, res = self.book(FakeMailjet(status=401))
        logs = NotificationLog.objects.filter(booking__booking_reference=res.data["booking_reference"])
        self.assertEqual({l.delivery_status for l in logs}, {DeliveryStatus.FAILED})
        self.assertTrue(all("HTTP 401" in l.error_message for l in logs))

    def test_rate_limit_is_retried(self):
        _, res = self.book(FakeMailjet(status=429))
        logs = NotificationLog.objects.filter(booking__booking_reference=res.data["booking_reference"])
        self.assertEqual({l.delivery_status for l in logs}, {DeliveryStatus.FAILED})

    def test_resubmitted_booking_does_not_send_duplicates(self):
        payload = f.booking_payload(self.v, submission_key=str(uuid.uuid4()))
        fake = FakeMailjet()
        with patched(fake), self.captureOnCommitCallbacks(execute=True):
            first = self.client.post(URL, payload, format="json")
            second = self.client.post(URL, payload, format="json")
        self.assertEqual(first.data["booking_reference"], second.data["booking_reference"])
        self.assertEqual(Booking.objects.count(), 1)
        self.assertEqual(len(fake.calls), 2)
        self.assertEqual(NotificationLog.objects.count(), 2)


@override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", OWNER_NOTIFICATION_EMAIL=ADMIN)
class StatusEmailTests(TestCase):
    def setUp(self):
        payload = f.booking_payload(f.vehicle())
        with self.captureOnCommitCallbacks(execute=True):
            res = APIClient().post(URL, payload, format="json")
        self.booking = Booking.objects.get(booking_reference=res.data["booking_reference"])
        self.customer = payload["customer"]["email"]
        self.staff = f.staff()
        mail.outbox.clear()

    def change(self, status, **kw):
        with self.captureOnCommitCallbacks(execute=True):
            return change_status(self.booking, status, actor=self.staff, **kw)

    def test_confirm_then_complete_each_send_one_customer_email(self):
        self.change(BookingStatus.CONFIRMED)
        self.assertEqual([m.to for m in mail.outbox], [[self.customer]])
        self.assertIn("is confirmed", mail.outbox[0].subject)
        self.assertIn("Confirmed", mail.outbox[0].alternatives[0][0])

        # Saving the same status again is refused by the existing rules: no email.
        with self.assertRaises(BusinessRuleError):
            self.change(BookingStatus.CONFIRMED)
        # Even if the event fires twice, the confirmation is queued once.
        with self.captureOnCommitCallbacks(execute=True):
            notify.booking_status_changed(self.booking, "CONFIRMED")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(NotificationLog.objects.filter(notification_type=T.BOOKING_CONFIRMED).count(), 1)

        self.change(BookingStatus.COMPLETED)
        self.assertEqual(len(mail.outbox), 2)
        self.assertIn(self.booking.booking_reference, mail.outbox[1].subject)
        self.assertIn("now complete", mail.outbox[1].body)
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.booking_status, BookingStatus.COMPLETED)

    def test_cancel_sends_cancellation(self):
        self.change(BookingStatus.CANCELLED, notes="Requested by guest")
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("cancelled", mail.outbox[0].subject)

    def test_staff_resend_bypasses_duplicate_protection(self):
        self.change(BookingStatus.CONFIRMED)
        log = NotificationLog.objects.get(notification_type=T.BOOKING_CONFIRMED)
        with self.captureOnCommitCallbacks(execute=True):
            new = notify.resend(log)
        self.assertNotEqual(new.pk, log.pk)
        self.assertEqual(len(mail.outbox), 2)

    def test_invalid_recipient_is_skipped_safely(self):
        with self.assertLogs("apps.notifications.services", "WARNING") as logs:
            result = notify.queue(T.BOOKING_CONFIRMED, "not-an-email", booking=self.booking)
        self.assertIsNone(result)
        self.assertNotIn("not-an-email", "\n".join(logs.output))  # address itself is not logged
        self.assertFalse(NotificationLog.objects.filter(recipient="not-an-email").exists())


@override_settings(ROOT_URLCONF="apps.notifications.tests.webhook_urls",
                   ANYMAIL={**MAILJET["ANYMAIL"], "WEBHOOK_SECRET": "mjhook:s3cret-value"},
                   EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend", OWNER_NOTIFICATION_EMAIL=ADMIN)
class MailjetWebhookTests(TestCase):
    URL = "/anymail/mailjet/tracking/"

    def setUp(self):
        with self.captureOnCommitCallbacks(execute=True):
            res = APIClient().post(URL, f.booking_payload(f.vehicle()), format="json")
        self.booking = Booking.objects.get(booking_reference=res.data["booking_reference"])
        self.log = NotificationLog.objects.get(notification_type=T.BOOKING_SUBMITTED_GUEST)

    def post(self, events, auth="mjhook:s3cret-value"):
        headers = {"HTTP_AUTHORIZATION": "Basic " + base64.b64encode(auth.encode()).decode()} if auth else {}
        return self.client.post(self.URL, json.dumps(events), content_type="application/json", **headers)

    def event(self, kind, ts, notification_id=None):
        return {"event": kind, "time": ts, "MessageID": 7001, "Message_GUID": str(uuid.uuid4()),
                "email": self.booking.customer.email, "mj_campaign_id": 0, "mj_contact_id": 1, "customcampaign": "",
                "CustomID": "", "Payload": json.dumps({"notification_id": str(notification_id or self.log.pk)})}

    def test_delivery_events_are_recorded_idempotently(self):
        now = int(timezone.now().timestamp())
        self.assertEqual(self.post([self.event("sent", now)]).status_code, 200)
        self.log.refresh_from_db()
        self.assertEqual(self.log.provider_event, "delivered")  # Mailjet "sent" = delivered to the inbox server
        self.assertEqual(self.post([self.event("sent", now)]).status_code, 200)  # replay: harmless
        self.assertEqual(self.post([self.event("open", now - 60)]).status_code, 200)  # older: ignored
        self.log.refresh_from_db()
        self.assertEqual(self.log.provider_event, "delivered")
        self.assertEqual(self.post([self.event("bounce", now + 60)]).status_code, 200)
        self.log.refresh_from_db()
        self.assertEqual(self.log.provider_event, "bounced")
        self.booking.refresh_from_db()
        self.assertEqual(self.booking.booking_status, BookingStatus.PENDING_CONFIRMATION)  # never changed by email

    def test_unknown_message_is_ignored(self):
        res = self.post([self.event("sent", int(timezone.now().timestamp()), notification_id=uuid.uuid4())])
        self.assertEqual(res.status_code, 200)

    def test_requests_without_valid_credentials_are_rejected(self):
        for auth in (None, "mjhook:wrong"):
            res = self.post([self.event("spam", int(timezone.now().timestamp()))], auth=auth)
            self.assertIn(res.status_code, (400, 401, 403))
        self.log.refresh_from_db()
        self.assertEqual(self.log.provider_event, "")


class MailjetSettingsTests(TestCase):
    """Start-up validation, run in a fresh interpreter with a controlled environment."""

    def settings_in_subprocess(self, module, **env):
        backend_dir = Path(__file__).resolve().parents[3]
        clean = {k: v for k, v in os.environ.items() if not k.startswith(("MJ_", "EMAIL_", "MAILJET_", "ADMIN_"))}
        clean.update(DJANGO_SETTINGS_MODULE=module, **env)
        code = ("import django; django.setup(); from django.conf import settings as s; "
                "print(s.EMAIL_BACKEND); print(s.DEFAULT_FROM_EMAIL); print(s.OWNER_NOTIFICATION_EMAIL)")
        return subprocess.run([sys.executable, "-c", code], cwd=backend_dir, env=clean, capture_output=True,
                              text=True, timeout=120)

    def test_only_one_mailjet_key_fails_at_startup(self):
        result = self.settings_in_subprocess("config.settings.test", MJ_APIKEY_PUBLIC="pub-only")
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("MJ_APIKEY_PRIVATE", result.stderr)

    def test_production_always_uses_mailjet_with_env_sender(self):
        result = self.settings_in_subprocess(
            "config.settings.prod", MJ_APIKEY_PUBLIC="pub", MJ_APIKEY_PRIVATE="priv", EMAIL_FROM=ADMIN,
            EMAIL_FROM_NAME="MAMBO CAR HIRE", ADMIN_NOTIFICATION_EMAIL=ADMIN, DJANGO_SECRET_KEY="x",
            DATABASE_URL="postgres://u:p@localhost:5432/db", DATABASE_URL_POOLED="", USE_S3="false",
            EMAIL_BACKEND="django.core.mail.backends.smtp.EmailBackend")  # SMTP request is ignored in production
        self.assertEqual(result.returncode, 0, result.stderr)
        backend, sender, admin = result.stdout.strip().splitlines()[-3:]
        self.assertEqual(backend, "anymail.backends.mailjet.EmailBackend")
        self.assertEqual(sender, f"MAMBO CAR HIRE <{ADMIN}>")
        self.assertEqual(admin, ADMIN)

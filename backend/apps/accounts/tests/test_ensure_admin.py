import os
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import OperationalError
from django.test import TestCase

from apps.accounts.models import Role

EMAIL = "admin@mambocarhire.com"
PASSWORD = "Correct-Horse-Zanzibar-42"


def run(**env):
    """Run ensure_admin with only the given superuser variables set; return its output."""
    keys = ("DJANGO_SUPERUSER_EMAIL", "DJANGO_SUPERUSER_PASSWORD", "DJANGO_SUPERUSER_FULL_NAME")
    clean = {k: v for k, v in os.environ.items() if k not in keys}
    clean.update(env)
    out = StringIO()
    with patch.dict(os.environ, clean, clear=True):
        call_command("ensure_admin", stdout=out)
    return out.getvalue()


class EnsureAdminTests(TestCase):
    def setUp(self):
        self.User = get_user_model()

    def test_first_deployment_creates_active_superuser(self):
        output = run(DJANGO_SUPERUSER_EMAIL=EMAIL, DJANGO_SUPERUSER_PASSWORD=PASSWORD)
        user = self.User.objects.get(email=EMAIL)
        self.assertTrue(user.is_active and user.is_staff and user.is_superuser)
        self.assertEqual(user.role, Role.ADMIN)
        self.assertTrue(user.check_password(PASSWORD))
        self.assertNotEqual(user.password, PASSWORD)  # hashed via set_password
        self.assertIn("created administrator", output)
        self.assertNotIn(PASSWORD, output)

    def test_second_deployment_creates_no_duplicate(self):
        run(DJANGO_SUPERUSER_EMAIL=EMAIL, DJANGO_SUPERUSER_PASSWORD=PASSWORD)
        output = run(DJANGO_SUPERUSER_EMAIL=EMAIL.upper(), DJANGO_SUPERUSER_PASSWORD=PASSWORD)
        self.assertEqual(self.User.objects.filter(email__iexact=EMAIL).count(), 1)
        self.assertIn("already exists", output)

    def test_existing_administrator_password_and_permissions_left_intact(self):
        user = self.User.objects.create_superuser(EMAIL, "Owner-Chosen-Password-77", full_name="Owner")
        before = (user.password, user.full_name, user.is_superuser, user.is_staff, user.role)
        run(DJANGO_SUPERUSER_EMAIL=EMAIL, DJANGO_SUPERUSER_PASSWORD="A-Different-Deploy-Password-9")
        user.refresh_from_db()
        self.assertEqual((user.password, user.full_name, user.is_superuser, user.is_staff, user.role), before)
        self.assertTrue(user.check_password("Owner-Chosen-Password-77"))

    def test_existing_non_superuser_is_not_modified(self):
        user = self.User.objects.create_user(EMAIL, "Staff-Password-Long-1", full_name="Staff", role=Role.STAFF)
        run(DJANGO_SUPERUSER_EMAIL=EMAIL, DJANGO_SUPERUSER_PASSWORD=PASSWORD)
        user.refresh_from_db()
        self.assertFalse(user.is_superuser)
        self.assertTrue(user.check_password("Staff-Password-Long-1"))

    def test_existing_admin_needs_no_password_variable(self):
        self.User.objects.create_superuser(EMAIL, PASSWORD, full_name="Owner")
        output = run(DJANGO_SUPERUSER_EMAIL=EMAIL)  # password removed after first deploy
        self.assertIn("already exists", output)

    def test_missing_password_fails_clearly_without_creating(self):
        with self.assertRaisesMessage(CommandError, "DJANGO_SUPERUSER_PASSWORD is not set"):
            run(DJANGO_SUPERUSER_EMAIL=EMAIL)
        self.assertFalse(self.User.objects.filter(email=EMAIL).exists())

    def test_weak_password_is_rejected_without_echoing_it(self):
        with self.assertRaises(CommandError) as ctx:
            run(DJANGO_SUPERUSER_EMAIL=EMAIL, DJANGO_SUPERUSER_PASSWORD="short1")
        self.assertIn("password policy", str(ctx.exception))
        self.assertNotIn("short1", str(ctx.exception))
        self.assertFalse(self.User.objects.filter(email=EMAIL).exists())

    def test_missing_email_skips_without_error(self):
        output = run(DJANGO_SUPERUSER_PASSWORD=PASSWORD)
        self.assertIn("skipping", output)
        self.assertFalse(self.User.objects.exists())

    def test_invalid_email_fails_clearly(self):
        with self.assertRaisesMessage(CommandError, "not a valid email"):
            run(DJANGO_SUPERUSER_EMAIL="not-an-email", DJANGO_SUPERUSER_PASSWORD=PASSWORD)

    def test_database_unavailable_reports_failure_clearly(self):
        with patch("django.db.models.query.QuerySet.first", side_effect=OperationalError("connection refused")):
            with self.assertRaisesMessage(CommandError, "database is unavailable"):
                run(DJANGO_SUPERUSER_EMAIL=EMAIL, DJANGO_SUPERUSER_PASSWORD=PASSWORD)

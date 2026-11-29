"""Idempotently ensure the deployment administrator account exists.

Reads credentials from the environment only:

* DJANGO_SUPERUSER_EMAIL      — required to enable this command
* DJANGO_SUPERUSER_PASSWORD   — required only when the account must be created
* DJANGO_SUPERUSER_FULL_NAME  — optional display name (default "Mambo Administrator")

Behaviour:

* Account missing  -> created as an active superuser (is_staff, is_superuser, ADMIN role),
                      password set with set_password() after Django's password validators.
* Account present  -> left exactly as it is: the password is never overwritten and
                      permissions are never changed (so nothing is ever downgraded).
* Email not set    -> skipped with a notice (exit 0), so deployments without an
                      administrator configured are unaffected.
* Password missing when creating, invalid email/password, or database unavailable
                   -> clear error and non-zero exit. Secrets are never printed.
"""
import os

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.core.validators import validate_email
from django.db import DatabaseError, IntegrityError, transaction

DEFAULT_FULL_NAME = "Mambo Administrator"


class Command(BaseCommand):
    help = "Create the deployment administrator from environment variables if it does not exist yet."

    def handle(self, *args, **options):
        email = (os.environ.get("DJANGO_SUPERUSER_EMAIL") or "").strip().lower()
        password = os.environ.get("DJANGO_SUPERUSER_PASSWORD") or ""
        full_name = (os.environ.get("DJANGO_SUPERUSER_FULL_NAME") or "").strip() or DEFAULT_FULL_NAME

        if not email:
            self.stdout.write("ensure_admin: DJANGO_SUPERUSER_EMAIL is not set — skipping administrator setup.")
            return
        try:
            validate_email(email)
        except ValidationError as exc:
            raise CommandError("ensure_admin: DJANGO_SUPERUSER_EMAIL is not a valid email address.") from exc

        User = get_user_model()
        username_field = User.USERNAME_FIELD
        lookup = {f"{username_field}__iexact": email}

        try:
            existing = User.objects.filter(**lookup).first()
        except DatabaseError as exc:
            raise CommandError(
                "ensure_admin: the database is unavailable, so the administrator could not be checked. "
                "Verify DATABASE_URL and that migrations have run, then redeploy."
            ) from exc

        if existing is not None:
            # Never touch an existing account: no password reset, no permission changes.
            state = "superuser" if existing.is_superuser else "existing account (permissions left unchanged)"
            self.stdout.write(f"ensure_admin: administrator {email} already exists as {state}; nothing to do.")
            return

        if not password:
            raise CommandError(
                "ensure_admin: DJANGO_SUPERUSER_PASSWORD is not set, so the administrator cannot be created. "
                "Set it in the Render environment and redeploy."
            )

        candidate = User(**{username_field: email}, full_name=full_name)
        try:
            validate_password(password, user=candidate)
        except ValidationError as exc:
            # Report the rules that failed, never the password itself.
            reasons = "; ".join(exc.messages)
            raise CommandError(f"ensure_admin: DJANGO_SUPERUSER_PASSWORD does not meet the password policy: {reasons}") from exc

        try:
            with transaction.atomic():
                User.objects.create_superuser(email, password, full_name=full_name, is_active=True)
        except IntegrityError:
            # Another instance created it at the same moment — that is fine, never duplicate.
            self.stdout.write(f"ensure_admin: administrator {email} was created concurrently; nothing to do.")
            return
        except DatabaseError as exc:
            raise CommandError("ensure_admin: the database is unavailable, so the administrator could not be created.") from exc

        self.stdout.write(self.style.SUCCESS(f"ensure_admin: created administrator {email}."))

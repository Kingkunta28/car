from decimal import Decimal

from django.db import migrations


def baby_seat_per_day(apps, schema_editor):
    """Baby seats cost $5 per seat, per day (1 seat × 3 days = $15).

    Existing bookings are unaffected: each booking keeps the quote snapshot
    it was priced with.
    """
    ExtraService = apps.get_model("bookings", "ExtraService")
    ExtraService.objects.using(schema_editor.connection.alias).filter(code="baby_seat").update(
        price=Decimal("5.00"),
        pricing_type="PER_UNIT_PER_DAY",
        bulk_min_quantity=None,
        bulk_unit_price=None,
        description="Per seat, per day.",
    )


def baby_seat_per_booking(apps, schema_editor):
    ExtraService = apps.get_model("bookings", "ExtraService")
    ExtraService.objects.using(schema_editor.connection.alias).filter(code="baby_seat").update(
        price=Decimal("60.00"),
        pricing_type="PER_UNIT",
        bulk_min_quantity=None,
        bulk_unit_price=None,
        description="Per seat, for the whole booking (not per day).",
    )


class Migration(migrations.Migration):
    dependencies = [("bookings", "0010_booking_voucher_file")]

    operations = [migrations.RunPython(baby_seat_per_day, baby_seat_per_booking)]

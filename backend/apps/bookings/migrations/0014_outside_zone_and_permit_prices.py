"""Outside Free Zone delivery: $20 per leg. Driving permit: $20 per driver.

Existing bookings are unaffected: each keeps the quote snapshot it was priced with.
"""
from decimal import Decimal

from django.db import migrations


def new_prices(apps, schema_editor):
    ExtraService = apps.get_model("bookings", "ExtraService")
    alias = schema_editor.connection.alias
    ExtraService.objects.using(alias).filter(code="outside_zone_delivery").update(
        price=Decimal("20.00"),
        description="Charged separately for pickup and for return outside Zanzibar Airport / Zanzibar Town.",
    )
    ExtraService.objects.using(alias).filter(code="driving_permit").update(
        price=Decimal("20.00"),
        pricing_type="PER_UNIT",
        max_quantity=10,
        description="Per driver. We arrange the Zanzibar driving permit; requires passport and driving licence copies.",
    )


def previous_prices(apps, schema_editor):
    ExtraService = apps.get_model("bookings", "ExtraService")
    alias = schema_editor.connection.alias
    ExtraService.objects.using(alias).filter(code="outside_zone_delivery").update(
        price=Decimal("25.00"),
        description="Charged once per booking when pickup or return is outside Zanzibar Airport / Zanzibar Town.",
    )
    ExtraService.objects.using(alias).filter(code="driving_permit").update(
        price=Decimal("25.00"),
        pricing_type="PER_BOOKING",
        max_quantity=1,
        description="We arrange the Zanzibar driving permit. Requires passport and driving licence copies.",
    )


class Migration(migrations.Migration):
    dependencies = [("bookings", "0013_bookingdocument_guest_fields")]

    operations = [migrations.RunPython(new_prices, previous_prices)]

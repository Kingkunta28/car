from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("bookings", "0014_outside_zone_and_permit_prices")]

    operations = [
        migrations.AlterModelOptions(
            name="bookingdocument",
            options={"ordering": ["guest_number", "document_type", "uploaded_at"]},
        ),
    ]

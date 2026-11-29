from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("bookings", "0012_booking_voucher_source_digest")]

    operations = [
        migrations.AddField(
            model_name="bookingdocument",
            name="guest_number",
            field=models.PositiveSmallIntegerField(default=1),
        ),
        migrations.AddField(
            model_name="bookingdocument",
            name="guest_name",
            field=models.CharField(blank=True, max_length=120),
        ),
    ]

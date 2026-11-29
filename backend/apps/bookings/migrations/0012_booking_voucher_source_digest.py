from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("bookings", "0011_baby_seat_per_day")]

    operations = [
        migrations.AddField(
            model_name="booking",
            name="voucher_source_digest",
            field=models.CharField(blank=True, max_length=64),
        ),
    ]

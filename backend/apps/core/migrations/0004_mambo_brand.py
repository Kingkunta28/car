from django.db import migrations, models


OLD_NAME = "Rafiki Car Hire"
NEW_NAME = "Mambo Car Hire"
OLD_FOOTER = "Thank you for choosing Rafiki Car Hire."
NEW_FOOTER = "Thank you for choosing Mambo Car Hire."
OLD_DEFAULT_LOGO = "branding/logo.png"


def rename_existing_defaults(apps, schema_editor):
    SiteSettings = apps.get_model("core", "SiteSettings")
    SiteSettings.objects.filter(business_name=OLD_NAME).update(business_name=NEW_NAME)
    SiteSettings.objects.filter(invoice_footer=OLD_FOOTER).update(invoice_footer=NEW_FOOTER)
    SiteSettings.objects.filter(logo=OLD_DEFAULT_LOGO).update(logo="")


class Migration(migrations.Migration):
    dependencies = [("core", "0003_booking_invoice_terms")]

    operations = [
        migrations.AlterField(
            model_name="sitesettings",
            name="business_name",
            field=models.CharField(default=NEW_NAME, max_length=120),
        ),
        migrations.AlterField(
            model_name="sitesettings",
            name="invoice_footer",
            field=models.TextField(blank=True, default=NEW_FOOTER),
        ),
        migrations.RunPython(rename_existing_defaults, migrations.RunPython.noop),
    ]

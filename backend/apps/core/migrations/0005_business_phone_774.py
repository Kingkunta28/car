from django.db import migrations, models


OLD_PHONE = "+255 715 518 980"
OLD_WHATSAPP = "255715518980"
PHONE = "+255 774 646 165"
WHATSAPP = "255774646165"


def use_new_number(apps, schema_editor):
    # Only rows still on the old official number; a number set in admin is kept.
    SiteSettings = apps.get_model("core", "SiteSettings")
    SiteSettings.objects.filter(business_phone=OLD_PHONE).update(business_phone=PHONE)
    SiteSettings.objects.filter(whatsapp_number=OLD_WHATSAPP).update(whatsapp_number=WHATSAPP)


def use_old_number(apps, schema_editor):
    SiteSettings = apps.get_model("core", "SiteSettings")
    SiteSettings.objects.filter(business_phone=PHONE).update(business_phone=OLD_PHONE)
    SiteSettings.objects.filter(whatsapp_number=WHATSAPP).update(whatsapp_number=OLD_WHATSAPP)


class Migration(migrations.Migration):
    dependencies = [("core", "0004_mambo_brand")]

    operations = [
        migrations.AlterField(
            model_name="sitesettings",
            name="business_phone",
            field=models.CharField(blank=True, default=PHONE, max_length=40),
        ),
        migrations.AlterField(
            model_name="sitesettings",
            name="whatsapp_number",
            field=models.CharField(
                blank=True,
                default=WHATSAPP,
                help_text="Official international WhatsApp number in digits only.",
                max_length=20,
            ),
        ),
        migrations.RunPython(use_new_number, use_old_number),
    ]

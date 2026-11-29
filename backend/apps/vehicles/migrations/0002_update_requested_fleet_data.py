from django.db import migrations


def update_fleet(apps, schema_editor):
    Vehicle = apps.get_model("vehicles", "Vehicle")
    VehicleFeature = apps.get_model("vehicles", "VehicleFeature")
    database = schema_editor.connection.alias

    # Update current records only; never create a vehicle during this migration.
    Vehicle.objects.using(database).filter(brand__iexact="Suzuki").update(price_per_day="25.00")
    Vehicle.objects.using(database).filter(slug="toyota-alphard").update(passenger_capacity=6)
    Vehicle.objects.using(database).filter(slug="toyota-land-cruiser-prado-classic").update(passenger_capacity=5)
    Vehicle.objects.using(database).filter(slug="toyota-ist-2018").update(passenger_capacity=4)

    # Keep legacy imported feature labels consistent with the passenger field.
    for slug, old_label, new_label in (
        ("toyota-alphard", "8 seats", "6 seats"),
        ("toyota-land-cruiser-prado-classic", "7 seats", "5 seats"),
    ):
        old_features = VehicleFeature.objects.using(database).filter(vehicle__slug=slug, feature_name=old_label)
        if VehicleFeature.objects.using(database).filter(vehicle__slug=slug, feature_name=new_label).exists():
            old_features.delete()
        else:
            old_features.update(feature_name=new_label)


class Migration(migrations.Migration):
    dependencies = [("vehicles", "0001_initial")]

    operations = [migrations.RunPython(update_fleet, migrations.RunPython.noop)]

from django.db import migrations


def set_vehicles_to_petrol(apps, schema_editor):
    Vehicle = apps.get_model("vehicles", "Vehicle")
    Vehicle.objects.using(schema_editor.connection.alias).update(fuel_type="PETROL")


class Migration(migrations.Migration):
    dependencies = [("vehicles", "0002_update_requested_fleet_data")]

    operations = [migrations.RunPython(set_vehicles_to_petrol, migrations.RunPython.noop)]

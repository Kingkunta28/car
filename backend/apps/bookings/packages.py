"""Bookable service packages: ready-made combinations of existing services.

A package carries no prices of its own. It only pre-selects existing services
(pickup/return location types and ExtraService codes), and the booking is
priced by ``pricing.build_quote`` exactly as if the guest had chosen those
services one by one. There is no package discount.

* ``pickup_type`` / ``return_type`` — required location types (None = any).
* ``extras`` — required services: {code: minimum quantity}.
* ``optional_extras`` — pre-selected when the package is chosen, but the guest
  may remove them and keep the package.

Edit this list to add, change or retire packages; the booking form reads it
from the booking-options API.
"""
from django.core.exceptions import ValidationError

from .models import ExtraService, LocationType

PACKAGES = [
    {
        "code": "airport_arrival",
        "name": "Airport Arrival",
        "description": "Land, meet us in the arrivals hall and drive away with your Zanzibar driving permit "
                       "arranged by our team. Return the car at the airport when you fly home.",
        "pickup_type": LocationType.AIRPORT,
        "return_type": LocationType.AIRPORT,
        "extras": {ExtraService.DRIVING_PERMIT: 1},
        "optional_extras": {},
    },
    {
        "code": "family_island",
        "name": "Family Island",
        "description": "Airport meet-and-greet and airport return with a baby seat fitted for your little one. "
                       "Add more seats or the driving permit as you need.",
        "pickup_type": LocationType.AIRPORT,
        "return_type": LocationType.AIRPORT,
        "extras": {ExtraService.BABY_SEAT: 1},
        "optional_extras": {ExtraService.DRIVING_PERMIT: 1},
    },
    {
        "code": "hotel_door_to_door",
        "name": "Hotel Door-to-Door",
        "description": "Staying outside the free zone? We deliver the car to your hotel and collect it from "
                       "there at the end of your rental.",
        "pickup_type": LocationType.OUTSIDE_ZONE,
        "return_type": LocationType.OUTSIDE_ZONE,
        "extras": {},
        "optional_extras": {ExtraService.DRIVING_PERMIT: 1},
    },
]

_BY_CODE = {p["code"]: p for p in PACKAGES}


def get_package(code):
    return _BY_CODE.get(code or "")


def public_packages() -> list[dict]:
    return [
        {
            "code": p["code"], "name": p["name"], "description": p["description"],
            "pickup_type": p["pickup_type"], "return_type": p["return_type"],
            "extras": dict(p["extras"]), "optional_extras": dict(p["optional_extras"]),
        }
        for p in PACKAGES
    ]


def package_matches(package, *, pickup_type, return_type, extras) -> bool:
    """True when the selection still contains every required service of ``package``."""
    if package["pickup_type"] and pickup_type != package["pickup_type"]:
        return False
    if package["return_type"] and return_type != package["return_type"]:
        return False
    extras = extras or {}
    return all(int(extras.get(code) or 0) >= qty for code, qty in package["extras"].items())


def validate_package(code, *, pickup_type, return_type, extras):
    """Return the package for ``code`` (or None when blank); reject unknown or unmet packages."""
    if not code:
        return None
    package = get_package(code)
    if package is None:
        raise ValidationError({"package": "Choose a valid package."})
    if not package_matches(package, pickup_type=pickup_type, return_type=return_type, extras=extras):
        raise ValidationError({"package": f"Your selection no longer includes every service in the "
                                          f"{package['name']} package."})
    return package


def package_snapshot(package) -> dict:
    """Stored on the booking's pricing snapshot so later edits to PACKAGES never alter history."""
    return {"code": package["code"], "name": package["name"]}

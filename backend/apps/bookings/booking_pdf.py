"""Booking PDF attached to the new-booking emails (customer and admin).

Reuses the existing Booking Confirmation voucher (``pdf.render_confirmation_pdf``)
so the emailed copy matches the one guests download from the site. Identity
documents (passport / driving licence) are never included.
"""
from .pdf import render_confirmation_pdf


def generate_booking_pdf(booking) -> bytes:
    return render_confirmation_pdf(booking)


def booking_pdf_filename(booking) -> str:
    return f"Mambo-Car-Hire-Booking-{booking.booking_reference}.pdf"

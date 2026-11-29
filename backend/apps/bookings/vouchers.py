"""Persist and retrieve the customer voucher through private storage."""
from hashlib import sha256
from io import BytesIO

import pypdfium2 as pdfium
from django.core.files.base import ContentFile

from .models import DocumentStatus
from .pdf import render_confirmation_pdf


def _merge_booking_and_permit_pdf(booking_pdf: bytes, permit_pdf: bytes) -> bytes:
    """Append the permit document package after the booking voucher pages."""
    booking_document = pdfium.PdfDocument(booking_pdf)
    permit_document = pdfium.PdfDocument(permit_pdf)
    combined = pdfium.PdfDocument.new()
    try:
        combined.import_pages(booking_document)
        combined.import_pages(permit_document)
        output = BytesIO()
        combined.save(output)
        return output.getvalue()
    finally:
        combined.close()
        permit_document.close()
        booking_document.close()


def ensure_voucher(booking):
    """Return one private PDF containing the booking voucher and permit documents."""
    from .dossier import booking_source_digest, ensure_dossier

    dossier = None
    if booking.documents.exclude(verification_status=DocumentStatus.PURGED).exists():
        dossier = ensure_dossier(booking)
        source_digest = dossier.source_digest
    else:
        source_digest = booking_source_digest(booking)

    voucher = booking.voucher_file
    if voucher:
        try:
            if voucher.storage.exists(voucher.name) and booking.voucher_source_digest == source_digest:
                return voucher
        except Exception:
            # A transient private-storage failure may be recoverable on retry.
            pass

    pdf = render_confirmation_pdf(booking)
    if dossier:
        with dossier.pdf_file.open("rb") as source:
            pdf = _merge_booking_and_permit_pdf(pdf, source.read())

    digest = sha256(pdf).hexdigest()
    old_storage = voucher.storage if voucher else None
    old_name = voucher.name if voucher else ""
    booking.voucher_file.save(
        f"{booking.booking_reference}.pdf", ContentFile(pdf), save=False,
    )
    booking.voucher_sha256 = digest
    booking.voucher_source_digest = source_digest
    # Do not touch updated_at: it participates in the booking source digest.
    booking.save(update_fields=["voucher_file", "voucher_sha256", "voucher_source_digest"])
    if old_name and old_name != booking.voucher_file.name:
        try:
            old_storage.delete(old_name)
        except Exception:
            # A failed cleanup should not make the newly saved voucher unavailable.
            pass
    return booking.voucher_file

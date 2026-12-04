"""PDF 02 — Driving Permit Document Package.

Contains the customer's actual uploaded identity documents (passport page and
driving licence), embedded at print resolution with their original proportions:
images as uploaded, and every page of uploaded PDFs. Missing, removed or
unreadable files are reported honestly — nothing is invented, and the package
never claims a permit has been approved or issued.
"""
from io import BytesIO

import pypdfium2 as pdfium
from PIL import Image as PillowImage, ImageOps

from apps.core.models import SiteSettings
from apps.core.pdf import logo_path, site_dict
from apps.core.pdf_editorial import (
    CONTENT_W, ELECTRIC, F, GOLD, LINE, M, MUTED, NAVY, ORANGE, PAGE_W, PAPER, WHITE, WHITE_70, Band, EditorialDocument,
    Eyebrow, Icon, P, SectionRule, Spacer, Table, TableStyle, boxed, columns, draw_icon, esc, mm, page_heading,
    picture, pill, rows_table, tracked,
)
from apps.bookings.models import DocumentStatus, DocumentType
from apps.bookings.vehicle_data import booking_vehicle_snapshot

COPY = {
    "en": {
        "doc": "Driving Permit Document Package", "eyebrow": "Driving permit", "title": "Document Package",
        "ref": "Booking reference", "applicant": "Applicant", "submitted": "Submitted",
        "state": {"complete": "Documents submitted", "checked": "Documents checked", "action": "Action needed",
                  "incomplete": "Incomplete"},
        "intro": "This package contains the identity documents submitted to Mambo Car Hire to arrange a Zanzibar driving permit.",
        "disclaimer": "This package is not a driving permit. Approval is decided by the issuing authority.",
        "contents": "Contents", "page": "Page",
        "toc": ["Applicant information", "Passport identification page", "Driving licence", "Document checklist"],
        "p2_eyebrow": "Applicant", "p2_title": "Applicant Information",
        "personal": "Personal details", "name": "Full name", "email": "Email", "phone": "Phone", "nationality": "Nationality",
        "booking": "Booking", "vehicle": "Vehicle", "period": "Rental period", "permit": "Permit service",
        "requested": "Requested with this booking", "not_requested": "Not selected on the booking",
        "submission": "Submission", "received": "Documents received", "first": "First upload", "last": "Latest upload",
        "of": "of",
        "doc_no": "Document", "passport": "Passport identification page", "licence": "Driving licence",
        "format": "Format", "uploaded": "Uploaded", "status": "Status", "pages": "Pages",
        "doc_state": {"PENDING": "Submitted — awaiting review", "VERIFIED": "Checked by Mambo Car Hire",
                      "REJECTED": "Replacement needed", "PURGED": "Removed (data retention)"},
        "not_provided": "NOT PROVIDED", "not_provided_body": "No file was uploaded for this document.",
        "purged_body": "The original file was deleted under the data-retention policy.",
        "unreadable_body": "This file could not be displayed. The original is kept securely — please contact Mambo Car Hire.",
        "original": "Original upload", "unavailable": "File unavailable", "page_of": "Page {n} of {total}",
        "p5_eyebrow": "Summary", "p5_title": "Document Checklist", "document": "Document",
        "privacy": "Documents are stored privately and shared only through this secure booking link with you and authorised staff.",
        "questions": "Questions about your permit documents?",
    },
    "de": {
        "doc": "Dokumentenpaket Fahrerlaubnis", "eyebrow": "Fahrerlaubnis", "title": "Dokumentenpaket",
        "ref": "Buchungsnummer", "applicant": "Antragsteller", "submitted": "Eingereicht",
        "state": {"complete": "Dokumente eingereicht", "checked": "Dokumente geprüft", "action": "Handlung erforderlich",
                  "incomplete": "Unvollständig"},
        "intro": "Dieses Paket enthält die Ausweisdokumente, die Mambo Car Hire zur Beantragung einer Fahrerlaubnis für Sansibar eingereicht wurden.",
        "disclaimer": "Dieses Paket ist keine Fahrerlaubnis. Über die Genehmigung entscheidet die ausstellende Behörde.",
        "contents": "Inhalt", "page": "Seite",
        "toc": ["Angaben zum Antragsteller", "Reisepass-Identifikationsseite", "Führerschein", "Dokumenten-Checkliste"],
        "p2_eyebrow": "Antragsteller", "p2_title": "Angaben zum Antragsteller",
        "personal": "Persönliche Angaben", "name": "Vollständiger Name", "email": "E-Mail", "phone": "Telefon", "nationality": "Nationalität",
        "booking": "Buchung", "vehicle": "Fahrzeug", "period": "Mietzeitraum", "permit": "Fahrerlaubnis-Service",
        "requested": "Mit dieser Buchung angefragt", "not_requested": "In der Buchung nicht gewählt",
        "submission": "Einreichung", "received": "Erhaltene Dokumente", "first": "Erster Upload", "last": "Letzter Upload",
        "of": "von",
        "doc_no": "Dokument", "passport": "Reisepass-Identifikationsseite", "licence": "Führerschein",
        "format": "Format", "uploaded": "Hochgeladen", "status": "Status", "pages": "Seiten",
        "doc_state": {"PENDING": "Eingereicht – Prüfung ausstehend", "VERIFIED": "Von Mambo Car Hire geprüft",
                      "REJECTED": "Ersatz erforderlich", "PURGED": "Gelöscht (Aufbewahrungsfrist)"},
        "not_provided": "NICHT VORHANDEN", "not_provided_body": "Für dieses Dokument wurde keine Datei hochgeladen.",
        "purged_body": "Die Originaldatei wurde gemäß der Aufbewahrungsrichtlinie gelöscht.",
        "unreadable_body": "Diese Datei kann nicht angezeigt werden. Das Original ist sicher gespeichert – bitte kontaktieren Sie Mambo Car Hire.",
        "original": "Original-Upload", "unavailable": "Datei nicht verfügbar", "page_of": "Seite {n} von {total}",
        "p5_eyebrow": "Übersicht", "p5_title": "Dokumenten-Checkliste", "document": "Dokument",
        "privacy": "Dokumente werden vertraulich gespeichert und nur über diesen sicheren Buchungslink mit Ihnen und befugtem Personal geteilt.",
        "questions": "Fragen zu Ihren Unterlagen?",
    },
    "es": {
        "doc": "Paquete de documentos del permiso de conducir", "eyebrow": "Permiso de conducir", "title": "Paquete de documentos",
        "ref": "Referencia de reserva", "applicant": "Solicitante", "submitted": "Enviado",
        "state": {"complete": "Documentos enviados", "checked": "Documentos revisados", "action": "Acción necesaria",
                  "incomplete": "Incompleto"},
        "intro": "Este paquete contiene los documentos de identidad enviados a Mambo Car Hire para tramitar un permiso de conducir de Zanzíbar.",
        "disclaimer": "Este paquete no es un permiso de conducir. La aprobación la decide la autoridad emisora.",
        "contents": "Contenido", "page": "Página",
        "toc": ["Datos del solicitante", "Página de identificación del pasaporte", "Permiso de conducir", "Lista de documentos"],
        "p2_eyebrow": "Solicitante", "p2_title": "Datos del solicitante",
        "personal": "Datos personales", "name": "Nombre completo", "email": "Correo", "phone": "Teléfono", "nationality": "Nacionalidad",
        "booking": "Reserva", "vehicle": "Vehículo", "period": "Periodo de alquiler", "permit": "Gestión del permiso",
        "requested": "Solicitado con esta reserva", "not_requested": "No seleccionado en la reserva",
        "submission": "Envío", "received": "Documentos recibidos", "first": "Primera subida", "last": "Última subida",
        "of": "de",
        "doc_no": "Documento", "passport": "Página de identificación del pasaporte", "licence": "Permiso de conducir",
        "format": "Formato", "uploaded": "Subido", "status": "Estado", "pages": "Páginas",
        "doc_state": {"PENDING": "Enviado — pendiente de revisión", "VERIFIED": "Revisado por Mambo Car Hire",
                      "REJECTED": "Se necesita reemplazo", "PURGED": "Eliminado (conservación de datos)"},
        "not_provided": "NO APORTADO", "not_provided_body": "No se subió ningún archivo para este documento.",
        "purged_body": "El archivo original se eliminó según la política de conservación de datos.",
        "unreadable_body": "No se puede mostrar este archivo. El original se guarda de forma segura; contacta con Mambo Car Hire.",
        "original": "Archivo original", "unavailable": "Archivo no disponible", "page_of": "Página {n} de {total}",
        "p5_eyebrow": "Resumen", "p5_title": "Lista de documentos", "document": "Documento",
        "privacy": "Los documentos se guardan de forma privada y solo se comparten mediante este enlace seguro de reserva contigo y con el personal autorizado.",
        "questions": "¿Preguntas sobre tus documentos?",
    },
    "fr": {
        "doc": "Dossier de documents du permis de conduire", "eyebrow": "Permis de conduire", "title": "Dossier de documents",
        "ref": "Référence de réservation", "applicant": "Demandeur", "submitted": "Envoyé le",
        "state": {"complete": "Documents envoyés", "checked": "Documents vérifiés", "action": "Action requise",
                  "incomplete": "Incomplet"},
        "intro": "Ce dossier contient les pièces d'identité transmises à Mambo Car Hire pour obtenir un permis de conduire de Zanzibar.",
        "disclaimer": "Ce dossier n'est pas un permis de conduire. L'approbation relève de l'autorité de délivrance.",
        "contents": "Sommaire", "page": "Page",
        "toc": ["Informations du demandeur", "Page d'identité du passeport", "Permis de conduire", "Liste de contrôle"],
        "p2_eyebrow": "Demandeur", "p2_title": "Informations du demandeur",
        "personal": "Informations personnelles", "name": "Nom complet", "email": "E-mail", "phone": "Téléphone", "nationality": "Nationalité",
        "booking": "Réservation", "vehicle": "Véhicule", "period": "Période de location", "permit": "Démarches du permis",
        "requested": "Demandé avec cette réservation", "not_requested": "Non sélectionné dans la réservation",
        "submission": "Envoi", "received": "Documents reçus", "first": "Premier envoi", "last": "Dernier envoi",
        "of": "sur",
        "doc_no": "Document", "passport": "Page d'identité du passeport", "licence": "Permis de conduire",
        "format": "Format", "uploaded": "Envoyé", "status": "Statut", "pages": "Pages",
        "doc_state": {"PENDING": "Envoyé — en attente d'examen", "VERIFIED": "Vérifié par Mambo Car Hire",
                      "REJECTED": "Remplacement nécessaire", "PURGED": "Supprimé (conservation des données)"},
        "not_provided": "NON FOURNI", "not_provided_body": "Aucun fichier n'a été envoyé pour ce document.",
        "purged_body": "Le fichier original a été supprimé conformément à la politique de conservation.",
        "unreadable_body": "Ce fichier ne peut pas être affiché. L'original est conservé en sécurité — contactez Mambo Car Hire.",
        "original": "Fichier original", "unavailable": "Fichier indisponible", "page_of": "Page {n} sur {total}",
        "p5_eyebrow": "Récapitulatif", "p5_title": "Liste de contrôle", "document": "Document",
        "privacy": "Les documents sont conservés de manière privée et partagés uniquement par ce lien de réservation sécurisé avec vous et le personnel autorisé.",
        "questions": "Des questions sur vos documents ?",
    },
    "it": {
        "doc": "Pacchetto documenti per il permesso di guida", "eyebrow": "Permesso di guida", "title": "Pacchetto documenti",
        "ref": "Codice di prenotazione", "applicant": "Richiedente", "submitted": "Inviato il",
        "state": {"complete": "Documenti inviati", "checked": "Documenti controllati", "action": "Azione richiesta",
                  "incomplete": "Incompleto"},
        "intro": "Questo pacchetto contiene i documenti d'identità inviati a Mambo Car Hire per ottenere un permesso di guida di Zanzibar.",
        "disclaimer": "Questo pacchetto non è un permesso di guida. L'approvazione spetta all'autorità di rilascio.",
        "contents": "Indice", "page": "Pagina",
        "toc": ["Dati del richiedente", "Pagina identificativa del passaporto", "Patente di guida", "Lista di controllo"],
        "p2_eyebrow": "Richiedente", "p2_title": "Dati del richiedente",
        "personal": "Dati personali", "name": "Nome completo", "email": "Email", "phone": "Telefono", "nationality": "Nazionalità",
        "booking": "Prenotazione", "vehicle": "Veicolo", "period": "Periodo di noleggio", "permit": "Pratica del permesso",
        "requested": "Richiesto con questa prenotazione", "not_requested": "Non selezionato nella prenotazione",
        "submission": "Invio", "received": "Documenti ricevuti", "first": "Primo caricamento", "last": "Ultimo caricamento",
        "of": "di",
        "doc_no": "Documento", "passport": "Pagina identificativa del passaporto", "licence": "Patente di guida",
        "format": "Formato", "uploaded": "Caricato", "status": "Stato", "pages": "Pagine",
        "doc_state": {"PENDING": "Inviato — in attesa di verifica", "VERIFIED": "Controllato da Mambo Car Hire",
                      "REJECTED": "Sostituzione necessaria", "PURGED": "Eliminato (conservazione dati)"},
        "not_provided": "NON FORNITO", "not_provided_body": "Nessun file è stato caricato per questo documento.",
        "purged_body": "Il file originale è stato eliminato secondo la politica di conservazione dei dati.",
        "unreadable_body": "Impossibile visualizzare questo file. L'originale è conservato in sicurezza: contatta Mambo Car Hire.",
        "original": "File originale", "unavailable": "File non disponibile", "page_of": "Pagina {n} di {total}",
        "p5_eyebrow": "Riepilogo", "p5_title": "Lista di controllo", "document": "Documento",
        "privacy": "I documenti sono conservati in modo riservato e condivisi solo tramite questo link sicuro della prenotazione con te e il personale autorizzato.",
        "questions": "Domande sui tuoi documenti?",
    },
    "pt": {
        "doc": "Pacote de documentos da licença de condução", "eyebrow": "Licença de condução", "title": "Pacote de documentos",
        "ref": "Referência da reserva", "applicant": "Requerente", "submitted": "Enviado em",
        "state": {"complete": "Documentos enviados", "checked": "Documentos verificados", "action": "Ação necessária",
                  "incomplete": "Incompleto"},
        "intro": "Este pacote contém os documentos de identificação enviados à Mambo Car Hire para tratar de uma licença de condução de Zanzibar.",
        "disclaimer": "Este pacote não é uma licença de condução. A aprovação é decidida pela autoridade emissora.",
        "contents": "Índice", "page": "Página",
        "toc": ["Dados do requerente", "Página de identificação do passaporte", "Carta de condução", "Lista de verificação"],
        "p2_eyebrow": "Requerente", "p2_title": "Dados do requerente",
        "personal": "Dados pessoais", "name": "Nome completo", "email": "Email", "phone": "Telefone", "nationality": "Nacionalidade",
        "booking": "Reserva", "vehicle": "Veículo", "period": "Período de aluguer", "permit": "Tratamento da licença",
        "requested": "Pedido com esta reserva", "not_requested": "Não selecionado na reserva",
        "submission": "Envio", "received": "Documentos recebidos", "first": "Primeiro envio", "last": "Último envio",
        "of": "de",
        "doc_no": "Documento", "passport": "Página de identificação do passaporte", "licence": "Carta de condução",
        "format": "Formato", "uploaded": "Enviado", "status": "Estado", "pages": "Páginas",
        "doc_state": {"PENDING": "Enviado — a aguardar revisão", "VERIFIED": "Verificado pela Mambo Car Hire",
                      "REJECTED": "Substituição necessária", "PURGED": "Removido (retenção de dados)"},
        "not_provided": "NÃO FORNECIDO", "not_provided_body": "Não foi enviado nenhum ficheiro para este documento.",
        "purged_body": "O ficheiro original foi eliminado ao abrigo da política de retenção de dados.",
        "unreadable_body": "Não é possível apresentar este ficheiro. O original está guardado em segurança — contacte a Mambo Car Hire.",
        "original": "Ficheiro original", "unavailable": "Ficheiro indisponível", "page_of": "Página {n} de {total}",
        "p5_eyebrow": "Resumo", "p5_title": "Lista de verificação", "document": "Documento",
        "privacy": "Os documentos são guardados de forma privada e partilhados apenas através deste link seguro da reserva consigo e com o pessoal autorizado.",
        "questions": "Dúvidas sobre os seus documentos?",
    },
}

DOC_ORDER = (DocumentType.PASSPORT, DocumentType.DRIVING_LICENCE)
DOC_AREA_W = CONTENT_W - 12 * mm
DOC_AREA_H = 178 * mm


# --------------------------------------------------------------------------
# Reading the original uploads
# --------------------------------------------------------------------------
def _read_doc(doc):
    if not doc.secure_file:
        return None
    doc.secure_file.open("rb")
    try:
        return doc.secure_file.read()
    finally:
        doc.secure_file.close()


def _render_pdf_pages(raw):
    """Yield (page_number, PIL image) for every page of an uploaded PDF at ~200 dpi."""
    source = pdfium.PdfDocument(raw)
    try:
        for index in range(len(source)):
            page = source[index]
            try:
                width, height = page.get_size()
                scale = min(200 / 72, (14_000_000 / max(width * height, 1)) ** 0.5)
                bitmap = page.render(scale=scale, rotation=page.get_rotation(), fill_color=(255, 255, 255, 255))
                try:
                    yield index + 1, bitmap.to_pil().copy()
                finally:
                    bitmap.close()
            finally:
                page.close()
    finally:
        source.close()


def _open_image(raw):
    with PillowImage.open(BytesIO(raw)) as opened:
        if getattr(opened, "is_animated", False):
            opened.seek(0)
        image = ImageOps.exif_transpose(opened)
        return image.convert("RGBA" if "A" in image.getbands() else "RGB").copy()


def _document_pages(doc):
    """Return ("ok", [PIL pages]) or ("missing"|"purged"|"unreadable", [])."""
    if doc is None:
        return "missing", []
    if doc.verification_status == DocumentStatus.PURGED:
        return "purged", []
    try:
        raw = _read_doc(doc)
        if not raw:
            return "unreadable", []
        if doc.file_kind == "pdf":
            pages = [image for _, image in _render_pdf_pages(raw)]
        else:
            pages = [_open_image(raw)]
        return ("ok", pages) if pages else ("unreadable", [])
    except Exception:
        return "unreadable", []


# --------------------------------------------------------------------------
# Page builders
# --------------------------------------------------------------------------
def _doc_meta(doc, t, page_label):
    fmt = (doc.file_kind or "").upper() if doc else "—"
    uploaded = doc.uploaded_at.strftime("%d %b %Y · %H:%M") if doc else "—"
    state = t["doc_state"].get(doc.verification_status, doc.get_verification_status_display()) if doc else t["not_provided"].title()
    cells = [(t["format"], fmt), (t["uploaded"], uploaded), (t["status"], state), (t["pages"], page_label)]
    data = [[P(esc(k).upper(), "label") for k, _ in cells], [P(esc(v), "cell_b") for _, v in cells]]
    table = Table(data, colWidths=[22 * mm, 44 * mm, 70 * mm, CONTENT_W - 136 * mm], hAlign="LEFT")
    table.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 3 * mm),
                               ("TOPPADDING", (0, 0), (-1, -1), 0.6 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 0.6 * mm),
                               ("LINEBELOW", (0, 1), (-1, 1), 0.6, LINE), ("BOTTOMPADDING", (0, 1), (-1, 1), 3 * mm)]))
    return table


def _framed(image):
    """An elegant mat around the original document image (never stretched or cropped)."""
    pic = picture(image, DOC_AREA_W, DOC_AREA_H, dpi=230, quality=92)
    # The mat hugs the document: portrait pages fill the page, landscape cards stay compact.
    frame = Table([[pic]], colWidths=[CONTENT_W], rowHeights=[pic.drawHeight + 12 * mm], hAlign="LEFT")
    frame.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PAPER), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
        ("LINEABOVE", (0, 0), (-1, 0), 1.8, ORANGE),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6 * mm), ("RIGHTPADDING", (0, 0), (-1, -1), 6 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 6 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 6 * mm),
    ]))
    return frame


def _placeholder(t, kind):
    body = {"missing": t["not_provided_body"], "purged": t["purged_body"], "unreadable": t["unreadable_body"]}[kind]
    head = t["not_provided"] if kind == "missing" else t["doc_state"]["PURGED"].upper() if kind == "purged" else t["unavailable"].upper()
    inner = [Icon("dash" if kind != "unreadable" else "doc", 9 * mm, MUTED), Spacer(1, 4 * mm),
             P(f'<font name="{F["display"]}" size="13" color="#041F70">{esc(head)}</font>', "body"),
             Spacer(1, 2 * mm), P(esc(body), "body_muted")]
    box = Table([[inner]], colWidths=[CONTENT_W], rowHeights=[80 * mm], hAlign="LEFT")
    box.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), PAPER), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                             ("LINEABOVE", (0, 0), (-1, 0), 1.8, ORANGE), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                             ("LEFTPADDING", (0, 0), (-1, -1), 12 * mm), ("RIGHTPADDING", (0, 0), (-1, -1), 12 * mm)]))
    return box


def _document_section(number, title, doc, state, images, t):
    """One or more pages for a document: heading, file facts, then the framed original."""
    pages = []
    if state == "ok":
        total = len(images)
        for n, image in enumerate(images, start=1):
            label = t["page_of"].format(n=n, total=total)
            pages.append(page_heading(f'{t["doc_no"]} {number}', title) + [
                _doc_meta(doc, t, label), Spacer(1, 4 * mm), _framed(image),
            ])
    else:
        pages.append(page_heading(f'{t["doc_no"]} {number}', title) + [
            _doc_meta(doc if state != "missing" else None, t, "—"), Spacer(1, 6 * mm), _placeholder(t, state),
        ])
    return pages


def _cover_state(docs, states):
    if any(states[k] == "missing" for k in DOC_ORDER) or any(states[k] == "purged" for k in DOC_ORDER):
        return "incomplete"
    if any(d and d.verification_status == DocumentStatus.REJECTED for d in docs.values()):
        return "action"
    if all(d and d.verification_status == DocumentStatus.VERIFIED for d in docs.values()):
        return "checked"
    return "complete"


def _cover_painter(booking, t, state_key, submitted):
    def paint(c, top):
        x = M
        c.setFillColor(ORANGE)
        c.rect(x, top + 65.6 * mm, 7 * mm, 0.7 * mm, stroke=0, fill=1)
        tracked(c, t["eyebrow"].upper(), x + 9.5 * mm, top + 65 * mm, F["semibold"], 7.2, 1.8)
        c.setFillColor(WHITE)
        c.setFont(F["display_xb"], 33)
        c.drawString(x, top + 51 * mm, t["title"])
        c.setFillColor(WHITE_70)
        tracked(c, t["ref"].upper(), x, top + 38 * mm, F["semibold"], 6.8, 1.6)
        c.setFillColor(GOLD)
        tracked(c, booking.booking_reference, x, top + 27 * mm, F["display_xb"], 25, 2.2)
        label = t["state"][state_key]
        if state_key == "checked":
            pill(c, label, PAGE_W - M, top + 27.6 * mm, fill=ELECTRIC, color=WHITE, align="right")
        elif state_key == "complete":
            pill(c, label, PAGE_W - M, top + 27.6 * mm, stroke=GOLD, color=GOLD, align="right")
        else:
            pill(c, label, PAGE_W - M, top + 27.6 * mm, stroke=WHITE_70, color=WHITE_70, align="right")
        c.setFillColor(WHITE_70)
        tracked(c, t["applicant"].upper(), x, top + 9.6 * mm, F["semibold"], 6.2, 1.4)
        c.setFillColor(WHITE)
        c.setFont(F["semibold"], 10)
        c.drawString(x, top + 4.2 * mm, booking.customer.full_name[:60])
        c.setFillColor(WHITE_70)
        tracked(c, t["submitted"].upper(), PAGE_W - M, top + 9.6 * mm, F["semibold"], 6.2, 1.4, align="right")
        c.setFillColor(WHITE)
        c.setFont(F["semibold"], 10)
        c.drawRightString(PAGE_W - M, top + 4.2 * mm, submitted)

    return paint


def render_booking_dossier(booking) -> bytes:
    """Build the Driving Permit Document Package for a booking (kept under its historic name)."""
    settings = SiteSettings.load()
    site = site_dict(settings)
    language = booking.language if booking.language in COPY else "en"
    t = COPY[language]
    phone = site.get("business_phone") or "+255 774 646 165"
    email = site.get("business_email") or ""
    address = site.get("business_address") or "Abeid Amani Karume International Airport, Zanzibar, Tanzania"
    contact_line = "  ·  ".join(x for x in ("Mambo Car Hire", phone, email, site.get("website"), address) if x)

    all_docs = list(booking.documents.order_by("guest_number", "uploaded_at"))
    guest_numbers = sorted({d.guest_number for d in all_docs} or {1})
    document_pages, checklist_rows, all_states = [], [], []
    uploaded = [d.uploaded_at for d in all_docs]
    toc_rows = [("01", t["toc"][0], 2)]
    next_page = 3
    for guest_number in guest_numbers:
        guest_docs = {}
        for kind in DOC_ORDER:
            matches = [d for d in all_docs if d.guest_number == guest_number and d.document_type == kind]
            guest_docs[kind] = matches[-1] if matches else None
        guest_name = next((d.guest_name.strip() for d in guest_docs.values() if d and d.guest_name.strip()), "")
        guest_name = guest_name or (booking.customer.full_name if guest_number == 1 else f"Guest {guest_number}")
        toc_rows.append((f"{len(toc_rows) + 1:02d}", f"Guest {guest_number} - {guest_name} - Driving Permit Documents", next_page))
        for kind, label in ((DocumentType.PASSPORT, t["passport"]), (DocumentType.DRIVING_LICENCE, t["licence"])):
            document = guest_docs[kind]
            state, images = _document_pages(document)
            all_states.append((document, state))
            title = f"Guest {guest_number} - {guest_name} - {label}"
            pages = _document_section(f"{guest_number:02d}", title, document, state, images, t)
            document_pages.extend(pages)
            next_page += len(pages)
            ok = state == "ok"
            status = (t["doc_state"].get(document.verification_status) if document else None) or t["not_provided"].title()
            if state == "unreadable":
                status = f'{status} - {t["unavailable"]}'
            checklist_rows.append([Icon("doc" if ok else "dash", 5 * mm, ELECTRIC if ok else MUTED),
                                  P(esc(f"Guest {guest_number} - {label}"), "cell_b"), P(esc(status), "cell"),
                                  P(esc((document.file_kind or "").upper()) if document else "-", "cell"),
                                  P(str(len(images)) if ok else "-", "cell"),
                                  P(document.uploaded_at.strftime("%d %b %Y") if document else "-", "cell")])
    submitted = min(uploaded).strftime("%d %b %Y") if uploaded else "-"
    if any(state in ("missing", "purged") for _, state in all_states):
        state_key = "incomplete"
    elif any(document and document.verification_status == DocumentStatus.REJECTED for document, _ in all_states):
        state_key = "action"
    elif all(document and document.verification_status == DocumentStatus.VERIFIED for document, _ in all_states):
        state_key = "checked"
    else:
        state_key = "complete"
    checklist_page = next_page
    toc_rows.append((f"{len(toc_rows) + 1:02d}", t["toc"][3], checklist_page))

    # ---- Cover: introduction, contents with real page numbers, disclaimer ------
    toc = Table([[P(f'<font color="#FD6603">{n}</font>', "cell_b"), P(esc(title), "cell_b"),
                  P(f'{esc(t["page"])} {page:02d}', "cell_r")] for n, title, page in toc_rows],
                colWidths=[12 * mm, CONTENT_W - 42 * mm, 30 * mm], hAlign="LEFT")
    toc.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                             ("TOPPADDING", (0, 0), (-1, -1), 2.6 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.6 * mm),
                             ("LINEBELOW", (0, 0), (-1, -1), 0.5, LINE), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    disclaimer = boxed([columns([Icon("shield", 5 * mm, ORANGE), P(esc(t["disclaimer"]), "value_b")],
                                [10 * mm, CONTENT_W - 22 * mm], valign="MIDDLE")],
                       CONTENT_W, bg=PAPER, pad=5 * mm, accent=ORANGE)
    cover = [Spacer(1, 4 * mm), P(esc(t["intro"]), "lead"), Spacer(1, 8 * mm),
             Eyebrow(t["contents"]), Spacer(1, 2 * mm), toc, Spacer(1, 9 * mm), disclaimer]

    # ---- Page 2: applicant information ----------------------------------------
    customer = booking.customer
    vehicle = booking_vehicle_snapshot(booking)
    personal = [(t["name"], customer.full_name), (t["email"], customer.email), (t["phone"], customer.phone)]
    if customer.nationality:
        personal.append((t["nationality"], customer.nationality))
    permit_requested = booking.extras.filter(code="driving_permit").exists()
    booking_rows = [(t["ref"], booking.booking_reference), (t["vehicle"], vehicle.get("name") or "—"),
                    (t["period"], f"{booking.pickup_date:%d %b %Y} — {booking.return_date:%d %b %Y}"),
                    (t["permit"], t["requested"] if permit_requested else t["not_requested"])]
    present = [d for d in all_docs if d.verification_status != DocumentStatus.PURGED]
    submission_rows = [(t["received"], f"{len(present)} {t['of']} {len(guest_numbers) * len(DOC_ORDER)}")]
    if uploaded:
        submission_rows += [(t["first"], min(uploaded).strftime("%d %b %Y · %H:%M")),
                            (t["last"], max(uploaded).strftime("%d %b %Y · %H:%M"))]
    page2 = page_heading(t["p2_eyebrow"], t["p2_title"]) + [
        SectionRule("01", t["personal"]), Spacer(1, 1 * mm), rows_table(personal), Spacer(1, 8 * mm),
        SectionRule("02", t["booking"]), Spacer(1, 1 * mm), rows_table(booking_rows), Spacer(1, 8 * mm),
        SectionRule("03", t["submission"]), Spacer(1, 1 * mm), rows_table(submission_rows),
    ]

    # ---- Checklist ----------------------------------------------------------------
    head = [P(x.upper(), "th") for x in ("", t["document"], t["status"], t["format"], t["pages"], t["uploaded"])]
    rows = [head] + checklist_rows
    checklist = Table(rows, colWidths=[10 * mm, 52 * mm, 50 * mm, 16 * mm, 14 * mm, CONTENT_W - 142 * mm], hAlign="LEFT")
    checklist.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 2 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 1.5 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5 * mm),
        ("LINEBELOW", (0, 0), (-1, 0), 0.9, NAVY), ("LINEBELOW", (0, 1), (-1, -1), 0.5, LINE),
    ]))

    def contact_content(c, w, h):
        c.setFillColor(GOLD)
        tracked(c, t["questions"].upper(), 8 * mm, h - 9 * mm, F["semibold"], 7, 1.4)
        draw_icon(c, "phone", 8 * mm, h - 21.6 * mm, 4.4 * mm, ORANGE)
        c.setFillColor(WHITE)
        c.setFont(F["display"], 13)
        c.drawString(15 * mm, h - 20.6 * mm, phone)
        c.setFillColor(WHITE_70)
        c.setFont(F["regular"], 7.6)
        c.drawString(8 * mm, 6 * mm, address)
        c.setFillColor(WHITE_70)
        tracked(c, t["ref"].upper(), w - 8 * mm, h - 9 * mm, F["semibold"], 6, 1.2, align="right")
        c.setFillColor(GOLD)
        tracked(c, booking.booking_reference, w - 8 * mm, h - 20.6 * mm, F["display_xb"], 13, 1.2, align="right")

    page5 = page_heading(t["p5_eyebrow"], t["p5_title"]) + [
        checklist, Spacer(1, 8 * mm), disclaimer, Spacer(1, 4 * mm),
        columns([Icon("shield", 4.4 * mm, ELECTRIC), P(esc(t["privacy"]), "small")], [8 * mm, CONTENT_W - 8 * mm],
                valign="MIDDLE"),
        Spacer(1, 10 * mm), Band(32 * mm, content=contact_content),
    ]

    doc = EditorialDocument(
        title=f"{t['doc']} {booking.booking_reference}", running_title=t["doc"], reference=booking.booking_reference,
        logo=logo_path(settings), contact_line=contact_line,
        cover_painter=_cover_painter(booking, t, state_key, submitted),
    )
    return doc.build(cover, [page2] + document_pages + [page5])

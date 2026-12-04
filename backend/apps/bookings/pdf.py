"""PDF 01 — Booking Confirmation & Rental Voucher (customer-facing, four pages).

Every value comes from the saved booking: its customer, vehicle snapshot and
the priced quote snapshot (``pricing_breakdown``). Nothing is invented; absent
details are omitted. The cover only says "Confirmed" once the backend has
confirmed the booking.
"""
from decimal import Decimal

from django.conf import settings as dj_settings

from reportlab.pdfbase.pdfmetrics import stringWidth

from apps.core.models import SiteSettings
from apps.core.pdf import logo_path, site_dict
from apps.core.pdf_editorial import (
    CONTENT_W, DEEP, ELECTRIC, GOLD, LINE, M, MUTED, NAVY, ORANGE, PAGE_W, PAPER, WHITE, WHITE_70, Band,
    EditorialDocument, Eyebrow, F, Icon, P, SectionRule, Spacer, Table, TableStyle, boxed, columns, draw_icon, esc, mm,
    money, page_heading, picture, pill, rows_table, tracked, vehicle_photo_path,
)
from .vehicle_data import booking_vehicle_snapshot

CONFIRMED_STATES = {"CONFIRMED", "COMPLETED"}

COPY = {
    "en": {
        "doc": "Booking Confirmation", "eyebrow": "Rental voucher", "ref": "Booking reference", "guest": "Guest",
        "issued": "Issued", "status": {"CONFIRMED": "Confirmed", "COMPLETED": "Completed", "PENDING_CONFIRMATION": "Pending confirmation",
                                       "CANCELLED": "Cancelled", "REJECTED": "Not accepted", "EXPIRED": "Expired"},
        "note_confirmed": "Your booking is confirmed. Please present this voucher at vehicle handover.",
        "note_pending": "We have received your booking request. It becomes confirmed once our team accepts it — we will email you.",
        "note_closed": "This booking is no longer active. Contact us if you would like to book again.",
        "pickup": "Pickup", "return": "Return", "duration": "Duration", "day": "day", "days": "days", "total": "Total (USD)",
        "p2_eyebrow": "Your rental", "p2_title": "Customer & Vehicle",
        "customer": "Customer", "name": "Full name", "email": "Email", "phone": "Phone", "nationality": "Nationality",
        "vehicle": "Vehicle", "model": "Make & model", "category": "Category", "transmission": "Transmission",
        "fuel": "Fuel", "capacity": "Seats / luggage", "start": "Rental start", "end": "Rental return",
        "seats": "seats", "bags": "bags",
        "p3_eyebrow": "Your journey", "p3_title": "Pickup, Return & Price",
        "journey": "Pickup & return", "location": "Location", "address": "Address", "when": "Date & time",
        "instructions": "Instructions", "airport_note": "We meet you in the arrivals hall at {airport} with a name sign.",
        "flight": "Flight", "airline": "Airline & flight", "arrival": "Arrival", "airport": "Airport",
        "price": "Price breakdown", "item": "Item", "rate": "Rate", "qty": "Qty", "amount": "Amount",
        "rental": "rental", "per_day": "/ day", "included": "Included", "subtotal": "Subtotal", "tax": "Tax",
        "per_seat_day": "per seat, per day", "per_day_extra": "per day", "per_unit": "each", "per_booking": "per booking",
        "per_driver": "per driver", "package": "Package", "package_note": "Priced from the individual services below — no separate package fee.",
        "extras": {"baby_seat": "Baby seat", "driving_permit": "Driving permit arrangement"},
        "payment": "Payment", "method": "Method", "pay_status": "Payment status", "paid": "Paid", "balance": "Balance due",
        "p4_eyebrow": "Before you drive", "p4_title": "Important Rental Information",
        "inspect": "Inspect your car before driving",
        "inspect_items": [
            ("Look for existing damage", "Carefully inspect the vehicle for visible damage."),
            ("Take photos of scratches", "Photograph any existing scratches, dents or other damage before driving."),
            ("Check the fuel type", "Confirm the correct fuel type before refuelling."),
            ("Payment", "Pay when you arrive."),
        ],
        "reminders": "Rental reminders",
        "reminder_items": [
            "Bring your passport and driving licence. Visitors also need a Zanzibar driving permit.",
            "Prices are per day and fuel is not included.",
            "Each started 24-hour period counts as one rental day.",
            "Zanzibar drives on the left.",
        ],
        "contact": "Contact Mambo Car Hire", "call": "Phone", "whatsapp": "WhatsApp · 24/7", "mail": "Email",
        "base": "Location", "keep_ref": "Quote this reference",
        "thanks": "Thank you for choosing Mambo Car Hire.", "tagline": "DRIVE ZANZIBAR WITH CONFIDENCE",
    },
    "de": {
        "doc": "Buchungsbestätigung", "eyebrow": "Mietgutschein", "ref": "Buchungsnummer", "guest": "Gast",
        "issued": "Ausgestellt", "status": {"CONFIRMED": "Bestätigt", "COMPLETED": "Abgeschlossen", "PENDING_CONFIRMATION": "Bestätigung ausstehend",
                                            "CANCELLED": "Storniert", "REJECTED": "Nicht angenommen", "EXPIRED": "Abgelaufen"},
        "note_confirmed": "Ihre Buchung ist bestätigt. Bitte legen Sie diesen Gutschein bei der Fahrzeugübergabe vor.",
        "note_pending": "Wir haben Ihre Buchungsanfrage erhalten. Sie ist bestätigt, sobald unser Team sie annimmt – wir informieren Sie per E-Mail.",
        "note_closed": "Diese Buchung ist nicht mehr aktiv. Kontaktieren Sie uns für eine neue Buchung.",
        "pickup": "Abholung", "return": "Rückgabe", "duration": "Dauer", "day": "Tag", "days": "Tage", "total": "Gesamt (USD)",
        "p2_eyebrow": "Ihre Miete", "p2_title": "Kunde & Fahrzeug",
        "customer": "Kunde", "name": "Vollständiger Name", "email": "E-Mail", "phone": "Telefon", "nationality": "Nationalität",
        "vehicle": "Fahrzeug", "model": "Marke & Modell", "category": "Kategorie", "transmission": "Getriebe",
        "fuel": "Kraftstoff", "capacity": "Sitze / Gepäck", "start": "Mietbeginn", "end": "Rückgabe",
        "seats": "Sitze", "bags": "Taschen",
        "p3_eyebrow": "Ihre Reise", "p3_title": "Abholung, Rückgabe & Preis",
        "journey": "Abholung & Rückgabe", "location": "Ort", "address": "Adresse", "when": "Datum & Uhrzeit",
        "instructions": "Hinweise", "airport_note": "Wir empfangen Sie in der Ankunftshalle am {airport} mit einem Namensschild.",
        "flight": "Flug", "airline": "Fluggesellschaft & Flug", "arrival": "Ankunft", "airport": "Flughafen",
        "price": "Preisübersicht", "item": "Position", "rate": "Preis", "qty": "Menge", "amount": "Betrag",
        "rental": "Miete", "per_day": "/ Tag", "included": "Inklusive", "subtotal": "Zwischensumme", "tax": "Steuer",
        "per_seat_day": "pro Sitz und Tag", "per_day_extra": "pro Tag", "per_unit": "pro Stück", "per_booking": "pro Buchung",
        "per_driver": "pro Fahrer", "package": "Paket", "package_note": "Preis aus den einzelnen Leistungen unten — keine separate Paketgebühr.",
        "extras": {"baby_seat": "Kindersitz", "driving_permit": "Fahrerlaubnis-Service"},
        "payment": "Zahlung", "method": "Zahlungsart", "pay_status": "Zahlungsstatus", "paid": "Bezahlt", "balance": "Offener Betrag",
        "p4_eyebrow": "Vor der Fahrt", "p4_title": "Wichtige Mietinformationen",
        "inspect": "Prüfen Sie Ihr Auto vor der Fahrt",
        "inspect_items": [
            ("Auf vorhandene Schäden achten", "Prüfen Sie das Fahrzeug sorgfältig auf sichtbare Schäden."),
            ("Kratzer fotografieren", "Fotografieren Sie vorhandene Kratzer, Dellen oder andere Schäden vor der Fahrt."),
            ("Kraftstoffart prüfen", "Vergewissern Sie sich vor dem Tanken, welcher Kraftstoff benötigt wird."),
            ("Zahlung", "Bezahlen Sie bei Ihrer Ankunft."),
        ],
        "reminders": "Hinweise zur Miete",
        "reminder_items": [
            "Bringen Sie Reisepass und Führerschein mit. Besucher benötigen zudem eine Fahrerlaubnis für Sansibar.",
            "Die Preise gelten pro Tag; Kraftstoff ist nicht enthalten.",
            "Jeder angefangene 24-Stunden-Zeitraum zählt als ein Miettag.",
            "Auf Sansibar herrscht Linksverkehr.",
        ],
        "contact": "Mambo Car Hire kontaktieren", "call": "Telefon", "whatsapp": "WhatsApp · rund um die Uhr", "mail": "E-Mail",
        "base": "Standort", "keep_ref": "Bitte diese Nummer angeben",
        "thanks": "Vielen Dank, dass Sie Mambo Car Hire gewählt haben.", "tagline": "SANSIBAR SICHER ENTDECKEN",
    },
    "es": {
        "doc": "Confirmación de reserva", "eyebrow": "Bono de alquiler", "ref": "Referencia de reserva", "guest": "Cliente",
        "issued": "Emitido", "status": {"CONFIRMED": "Confirmada", "COMPLETED": "Completada", "PENDING_CONFIRMATION": "Pendiente de confirmación",
                                        "CANCELLED": "Cancelada", "REJECTED": "No aceptada", "EXPIRED": "Caducada"},
        "note_confirmed": "Tu reserva está confirmada. Presenta este bono en la entrega del vehículo.",
        "note_pending": "Hemos recibido tu solicitud. Quedará confirmada cuando nuestro equipo la acepte; te avisaremos por correo.",
        "note_closed": "Esta reserva ya no está activa. Contáctanos si quieres reservar de nuevo.",
        "pickup": "Recogida", "return": "Devolución", "duration": "Duración", "day": "día", "days": "días", "total": "Total (USD)",
        "p2_eyebrow": "Tu alquiler", "p2_title": "Cliente y vehículo",
        "customer": "Cliente", "name": "Nombre completo", "email": "Correo", "phone": "Teléfono", "nationality": "Nacionalidad",
        "vehicle": "Vehículo", "model": "Marca y modelo", "category": "Categoría", "transmission": "Transmisión",
        "fuel": "Combustible", "capacity": "Plazas / equipaje", "start": "Inicio del alquiler", "end": "Devolución",
        "seats": "plazas", "bags": "maletas",
        "p3_eyebrow": "Tu viaje", "p3_title": "Recogida, devolución y precio",
        "journey": "Recogida y devolución", "location": "Lugar", "address": "Dirección", "when": "Fecha y hora",
        "instructions": "Instrucciones", "airport_note": "Te esperamos en la sala de llegadas de {airport} con un cartel con tu nombre.",
        "flight": "Vuelo", "airline": "Aerolínea y vuelo", "arrival": "Llegada", "airport": "Aeropuerto",
        "price": "Desglose del precio", "item": "Concepto", "rate": "Tarifa", "qty": "Cant.", "amount": "Importe",
        "rental": "alquiler", "per_day": "/ día", "included": "Incluido", "subtotal": "Subtotal", "tax": "Impuestos",
        "per_seat_day": "por silla y día", "per_day_extra": "por día", "per_unit": "por unidad", "per_booking": "por reserva",
        "per_driver": "por conductor", "package": "Paquete", "package_note": "Precio calculado con los servicios individuales indicados abajo; sin cargo adicional por paquete.",
        "extras": {"baby_seat": "Silla infantil", "driving_permit": "Gestión del permiso de conducir"},
        "payment": "Pago", "method": "Método", "pay_status": "Estado del pago", "paid": "Pagado", "balance": "Saldo pendiente",
        "p4_eyebrow": "Antes de conducir", "p4_title": "Información importante del alquiler",
        "inspect": "Inspecciona tu coche antes de conducir",
        "inspect_items": [
            ("Busca daños existentes", "Revisa con atención el vehículo en busca de daños visibles."),
            ("Fotografía los arañazos", "Fotografía arañazos, abolladuras u otros daños existentes antes de conducir."),
            ("Comprueba el combustible", "Confirma el tipo de combustible correcto antes de repostar."),
            ("Pago", "Paga a tu llegada."),
        ],
        "reminders": "Recordatorios",
        "reminder_items": [
            "Trae tu pasaporte y permiso de conducir. Los visitantes también necesitan un permiso de conducir de Zanzíbar.",
            "Los precios son por día y el combustible no está incluido.",
            "Cada periodo de 24 horas iniciado cuenta como un día de alquiler.",
            "En Zanzíbar se conduce por la izquierda.",
        ],
        "contact": "Contacta con Mambo Car Hire", "call": "Teléfono", "whatsapp": "WhatsApp · 24/7", "mail": "Correo",
        "base": "Ubicación", "keep_ref": "Indica esta referencia",
        "thanks": "Gracias por elegir Mambo Car Hire.", "tagline": "CONDUCE ZANZÍBAR CON CONFIANZA",
    },
    "fr": {
        "doc": "Confirmation de réservation", "eyebrow": "Bon de location", "ref": "Référence de réservation", "guest": "Client",
        "issued": "Émis le", "status": {"CONFIRMED": "Confirmée", "COMPLETED": "Terminée", "PENDING_CONFIRMATION": "En attente de confirmation",
                                        "CANCELLED": "Annulée", "REJECTED": "Non acceptée", "EXPIRED": "Expirée"},
        "note_confirmed": "Votre réservation est confirmée. Présentez ce bon lors de la remise du véhicule.",
        "note_pending": "Nous avons reçu votre demande. Elle sera confirmée dès que notre équipe l'aura acceptée — nous vous écrirons.",
        "note_closed": "Cette réservation n'est plus active. Contactez-nous pour réserver à nouveau.",
        "pickup": "Prise en charge", "return": "Retour", "duration": "Durée", "day": "jour", "days": "jours", "total": "Total (USD)",
        "p2_eyebrow": "Votre location", "p2_title": "Client et véhicule",
        "customer": "Client", "name": "Nom complet", "email": "E-mail", "phone": "Téléphone", "nationality": "Nationalité",
        "vehicle": "Véhicule", "model": "Marque et modèle", "category": "Catégorie", "transmission": "Transmission",
        "fuel": "Carburant", "capacity": "Places / bagages", "start": "Début de location", "end": "Retour",
        "seats": "places", "bags": "bagages",
        "p3_eyebrow": "Votre trajet", "p3_title": "Prise en charge, retour et prix",
        "journey": "Prise en charge et retour", "location": "Lieu", "address": "Adresse", "when": "Date et heure",
        "instructions": "Instructions", "airport_note": "Nous vous accueillons dans le hall des arrivées de {airport} avec une pancarte à votre nom.",
        "flight": "Vol", "airline": "Compagnie et vol", "arrival": "Arrivée", "airport": "Aéroport",
        "price": "Détail du prix", "item": "Prestation", "rate": "Tarif", "qty": "Qté", "amount": "Montant",
        "rental": "location", "per_day": "/ jour", "included": "Inclus", "subtotal": "Sous-total", "tax": "Taxes",
        "per_seat_day": "par siège et par jour", "per_day_extra": "par jour", "per_unit": "l'unité", "per_booking": "par réservation",
        "per_driver": "par conducteur", "package": "Formule", "package_note": "Prix calculé à partir des prestations ci-dessous — aucun frais de formule en plus.",
        "extras": {"baby_seat": "Siège enfant", "driving_permit": "Démarches du permis de conduire"},
        "payment": "Paiement", "method": "Mode", "pay_status": "Statut du paiement", "paid": "Payé", "balance": "Solde dû",
        "p4_eyebrow": "Avant de partir", "p4_title": "Informations importantes",
        "inspect": "Inspectez votre voiture avant de prendre la route",
        "inspect_items": [
            ("Repérez les dommages existants", "Inspectez attentivement le véhicule pour détecter tout dommage visible."),
            ("Photographiez les rayures", "Photographiez rayures, bosses ou autres dommages existants avant de partir."),
            ("Vérifiez le carburant", "Confirmez le bon type de carburant avant de faire le plein."),
            ("Paiement", "Payez à votre arrivée."),
        ],
        "reminders": "Rappels",
        "reminder_items": [
            "Munissez-vous de votre passeport et de votre permis. Les visiteurs ont aussi besoin d'un permis de conduire de Zanzibar.",
            "Les prix sont par jour et le carburant n'est pas inclus.",
            "Toute période de 24 heures commencée compte comme un jour de location.",
            "À Zanzibar, on roule à gauche.",
        ],
        "contact": "Contacter Mambo Car Hire", "call": "Téléphone", "whatsapp": "WhatsApp · 24 h/24", "mail": "E-mail",
        "base": "Adresse", "keep_ref": "Mentionnez cette référence",
        "thanks": "Merci d'avoir choisi Mambo Car Hire.", "tagline": "CONDUISEZ À ZANZIBAR EN TOUTE CONFIANCE",
    },
    "it": {
        "doc": "Conferma di prenotazione", "eyebrow": "Voucher di noleggio", "ref": "Codice di prenotazione", "guest": "Cliente",
        "issued": "Emesso il", "status": {"CONFIRMED": "Confermata", "COMPLETED": "Completata", "PENDING_CONFIRMATION": "In attesa di conferma",
                                          "CANCELLED": "Annullata", "REJECTED": "Non accettata", "EXPIRED": "Scaduta"},
        "note_confirmed": "La tua prenotazione è confermata. Mostra questo voucher alla consegna del veicolo.",
        "note_pending": "Abbiamo ricevuto la tua richiesta. Sarà confermata quando il nostro team la accetterà: ti scriveremo.",
        "note_closed": "Questa prenotazione non è più attiva. Contattaci se desideri prenotare di nuovo.",
        "pickup": "Ritiro", "return": "Riconsegna", "duration": "Durata", "day": "giorno", "days": "giorni", "total": "Totale (USD)",
        "p2_eyebrow": "Il tuo noleggio", "p2_title": "Cliente e veicolo",
        "customer": "Cliente", "name": "Nome completo", "email": "Email", "phone": "Telefono", "nationality": "Nazionalità",
        "vehicle": "Veicolo", "model": "Marca e modello", "category": "Categoria", "transmission": "Cambio",
        "fuel": "Carburante", "capacity": "Posti / bagagli", "start": "Inizio noleggio", "end": "Riconsegna",
        "seats": "posti", "bags": "bagagli",
        "p3_eyebrow": "Il tuo viaggio", "p3_title": "Ritiro, riconsegna e prezzo",
        "journey": "Ritiro e riconsegna", "location": "Luogo", "address": "Indirizzo", "when": "Data e ora",
        "instructions": "Istruzioni", "airport_note": "Ti aspettiamo nella sala arrivi di {airport} con un cartello con il tuo nome.",
        "flight": "Volo", "airline": "Compagnia e volo", "arrival": "Arrivo", "airport": "Aeroporto",
        "price": "Dettaglio dei costi", "item": "Voce", "rate": "Tariffa", "qty": "Qtà", "amount": "Importo",
        "rental": "noleggio", "per_day": "/ giorno", "included": "Incluso", "subtotal": "Subtotale", "tax": "Imposte",
        "per_seat_day": "per seggiolino, al giorno", "per_day_extra": "al giorno", "per_unit": "cad.", "per_booking": "per prenotazione",
        "per_driver": "per conducente", "package": "Pacchetto", "package_note": "Prezzo calcolato dai singoli servizi qui sotto — nessun costo aggiuntivo per il pacchetto.",
        "extras": {"baby_seat": "Seggiolino per bambini", "driving_permit": "Pratica del permesso di guida"},
        "payment": "Pagamento", "method": "Metodo", "pay_status": "Stato del pagamento", "paid": "Pagato", "balance": "Saldo dovuto",
        "p4_eyebrow": "Prima di partire", "p4_title": "Informazioni importanti sul noleggio",
        "inspect": "Ispeziona l'auto prima di partire",
        "inspect_items": [
            ("Cerca danni esistenti", "Controlla con attenzione il veicolo per individuare danni visibili."),
            ("Fotografa i graffi", "Fotografa graffi, ammaccature o altri danni esistenti prima di partire."),
            ("Controlla il carburante", "Verifica il tipo di carburante corretto prima del rifornimento."),
            ("Pagamento", "Paga al tuo arrivo."),
        ],
        "reminders": "Promemoria",
        "reminder_items": [
            "Porta passaporto e patente. I visitatori necessitano anche di un permesso di guida di Zanzibar.",
            "I prezzi sono al giorno e il carburante non è incluso.",
            "Ogni periodo di 24 ore iniziato conta come un giorno di noleggio.",
            "A Zanzibar si guida a sinistra.",
        ],
        "contact": "Contatta Mambo Car Hire", "call": "Telefono", "whatsapp": "WhatsApp · 24/7", "mail": "Email",
        "base": "Sede", "keep_ref": "Indica questo codice",
        "thanks": "Grazie per aver scelto Mambo Car Hire.", "tagline": "GUIDA ZANZIBAR IN TUTTA SICUREZZA",
    },
    "pt": {
        "doc": "Confirmação da reserva", "eyebrow": "Voucher de aluguer", "ref": "Referência da reserva", "guest": "Cliente",
        "issued": "Emitido em", "status": {"CONFIRMED": "Confirmada", "COMPLETED": "Concluída", "PENDING_CONFIRMATION": "A aguardar confirmação",
                                           "CANCELLED": "Cancelada", "REJECTED": "Não aceite", "EXPIRED": "Expirada"},
        "note_confirmed": "A sua reserva está confirmada. Apresente este voucher na entrega do veículo.",
        "note_pending": "Recebemos o seu pedido. Ficará confirmado quando a nossa equipa o aceitar — enviaremos um email.",
        "note_closed": "Esta reserva já não está ativa. Contacte-nos se quiser reservar novamente.",
        "pickup": "Levantamento", "return": "Devolução", "duration": "Duração", "day": "dia", "days": "dias", "total": "Total (USD)",
        "p2_eyebrow": "O seu aluguer", "p2_title": "Cliente e veículo",
        "customer": "Cliente", "name": "Nome completo", "email": "Email", "phone": "Telefone", "nationality": "Nacionalidade",
        "vehicle": "Veículo", "model": "Marca e modelo", "category": "Categoria", "transmission": "Transmissão",
        "fuel": "Combustível", "capacity": "Lugares / bagagem", "start": "Início do aluguer", "end": "Devolução",
        "seats": "lugares", "bags": "malas",
        "p3_eyebrow": "A sua viagem", "p3_title": "Levantamento, devolução e preço",
        "journey": "Levantamento e devolução", "location": "Local", "address": "Morada", "when": "Data e hora",
        "instructions": "Instruções", "airport_note": "Esperamos por si na zona de chegadas de {airport} com uma placa com o seu nome.",
        "flight": "Voo", "airline": "Companhia e voo", "arrival": "Chegada", "airport": "Aeroporto",
        "price": "Discriminação do preço", "item": "Item", "rate": "Tarifa", "qty": "Qtd.", "amount": "Valor",
        "rental": "aluguer", "per_day": "/ dia", "included": "Incluído", "subtotal": "Subtotal", "tax": "Impostos",
        "per_seat_day": "por cadeira, por dia", "per_day_extra": "por dia", "per_unit": "cada", "per_booking": "por reserva",
        "per_driver": "por condutor", "package": "Pacote", "package_note": "Preço calculado a partir dos serviços individuais abaixo — sem taxa de pacote adicional.",
        "extras": {"baby_seat": "Cadeira de bebé", "driving_permit": "Tratamento da licença de condução"},
        "payment": "Pagamento", "method": "Método", "pay_status": "Estado do pagamento", "paid": "Pago", "balance": "Saldo em dívida",
        "p4_eyebrow": "Antes de conduzir", "p4_title": "Informações importantes do aluguer",
        "inspect": "Inspecione o seu carro antes de conduzir",
        "inspect_items": [
            ("Procure danos existentes", "Inspecione cuidadosamente o veículo à procura de danos visíveis."),
            ("Fotografe os riscos", "Fotografe riscos, amolgadelas ou outros danos existentes antes de conduzir."),
            ("Confirme o combustível", "Confirme o tipo de combustível correto antes de abastecer."),
            ("Pagamento", "Pague quando chegar."),
        ],
        "reminders": "Lembretes",
        "reminder_items": [
            "Traga o passaporte e a carta de condução. Os visitantes também precisam de uma licença de condução de Zanzibar.",
            "Os preços são por dia e o combustível não está incluído.",
            "Cada período de 24 horas iniciado conta como um dia de aluguer.",
            "Em Zanzibar conduz-se pela esquerda.",
        ],
        "contact": "Contactar a Mambo Car Hire", "call": "Telefone", "whatsapp": "WhatsApp · 24/7", "mail": "Email",
        "base": "Morada", "keep_ref": "Indique esta referência",
        "thanks": "Obrigado por escolher a Mambo Car Hire.", "tagline": "EXPLORE ZANZIBAR COM CONFIANÇA",
    },
}

PER_DAY_TYPES = {"PER_DAY", "PER_UNIT_PER_DAY"}


def _days(n, t):
    return f"{n} {t['day'] if n == 1 else t['days']}"


def _status_label(booking, t):
    return t["status"].get(booking.booking_status, booking.get_booking_status_display())


def _contact(site):
    phone = site.get("business_phone") or "+255 774 646 165"
    email = site.get("business_email") or ""
    address = site.get("business_address") or "Abeid Amani Karume International Airport, Zanzibar, Tanzania"
    whatsapp = "".join(ch for ch in (site.get("whatsapp_number") or "") if ch.isdigit())
    # Show WhatsApp in the same readable grouping as the phone when it is the same number.
    if whatsapp and whatsapp == "".join(ch for ch in phone if ch.isdigit()):
        whatsapp = phone
    elif whatsapp:
        whatsapp = "+" + whatsapp
    return phone, whatsapp, email, address


def _price_rows(booking, t, vehicle_name):
    """Turn the saved quote lines into transparent, labelled rows (never re-priced)."""
    days = booking.rental_days
    rows = []
    for line in booking.pricing_breakdown.get("lines", []):
        kind, code = line.get("kind"), line.get("code")
        qty = int(line.get("quantity") or 1)
        unit, total = Decimal(str(line.get("unit_price") or 0)), Decimal(str(line.get("total") or 0))
        ptype = line.get("pricing_type") or ""
        if kind == "rental":
            item, sub = f"{vehicle_name} — {t['rental']}", _days(qty, t)
            rate, qty_s = f"{money(unit)} {t['per_day']}", str(qty)
        elif kind in ("pickup", "return"):
            item = line.get("description") or t[kind]
            sub, rate, qty_s = "", "", ""
        else:
            name = t["extras"].get(code) or str(line.get("description") or "").split(" — ")[0]
            item = name
            if ptype == "PER_UNIT_PER_DAY":
                sub = f"{money(unit)} {t['per_seat_day'] if code == 'baby_seat' else t['per_day_extra']} · {qty} × {_days(days, t)}"
                rate, qty_s = f"{money(unit)} {t['per_day']}", f"{qty} × {days}"
            elif ptype == "PER_DAY":
                sub = f"{money(unit)} {t['per_day_extra']} · {_days(days, t)}"
                rate, qty_s = f"{money(unit)} {t['per_day']}", str(days)
            elif ptype == "PER_UNIT":
                per = t["per_driver"] if code == "driving_permit" else t["per_unit"]
                sub, rate, qty_s = f"{money(unit)} {per}", money(unit), str(qty)
            else:
                sub, rate, qty_s = t["per_booking"], money(unit), str(qty)
        amount = t["included"] if (kind in ("pickup", "return") and total == 0) else money(total)
        rows.append((item, sub, rate, qty_s, amount, kind in ("pickup", "return") and total == 0))
    return rows


def _price_table(rows, t):
    widths = [80 * mm, 36 * mm, 24 * mm, CONTENT_W - 140 * mm]
    head = [P(t["item"].upper(), "th"), P(t["rate"].upper(), "th_r"), P(t["qty"].upper(), "th_r"), P(t["amount"].upper(), "th_r")]
    data = [head]
    for item, sub, rate, qty, amount, free in rows:
        cell = [P(esc(item), "cell_b")] + ([P(esc(sub), "cell_sub")] if sub else [])
        data.append([cell, P(esc(rate), "cell_r"), P(esc(qty), "cell_r"),
                     P(f'<font color="#1166E5">{esc(amount)}</font>' if free else esc(amount), "cell_rb")])
    table = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    table.setStyle(TableStyle([
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
        ("RIGHTPADDING", (0, 0), (0, -1), 4 * mm),
        ("TOPPADDING", (0, 0), (-1, -1), 2.6 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.6 * mm),
        ("LINEBELOW", (0, 0), (-1, 0), 0.9, NAVY),
        ("LINEBELOW", (0, 1), (-1, -1), 0.5, LINE),
    ]))
    return table


def _total_band(label, amount, height=17 * mm):
    def content(c, w, h):
        c.setFillColor(WHITE_70)
        tracked(c, label.upper(), 8 * mm, h / 2 - 1.2 * mm, F["semibold"], 7.6, 1.6)
        c.setFillColor(WHITE)
        c.setFont(F["display_xb"], 22)
        c.drawRightString(w - 7 * mm, h / 2 - 3.2 * mm, amount)

    return Band(height, content=content)


def _cover_painter(booking, t, vehicle_name, customer_name, issued):
    status = booking.booking_status
    confirmed = status in CONFIRMED_STATES
    label = _status_label(booking, t)

    def paint(c, top):
        x = M
        c.setFillColor(ORANGE)
        c.rect(x, top + 65.6 * mm, 7 * mm, 0.7 * mm, stroke=0, fill=1)
        tracked(c, t["eyebrow"].upper(), x + 9.5 * mm, top + 65 * mm, F["semibold"], 7.2, 1.8)
        c.setFillColor(WHITE)
        c.setFont(F["display_xb"], 33)
        c.drawString(x, top + 51 * mm, t["doc"])
        # Booking reference — the most prominent fact on the page.
        c.setFillColor(WHITE_70)
        tracked(c, t["ref"].upper(), x, top + 38 * mm, F["semibold"], 6.8, 1.6)
        c.setFillColor(GOLD)
        tracked(c, booking.booking_reference, x, top + 27 * mm, F["display_xb"], 25, 2.2)
        # Status: only "confirmed" when the backend has confirmed it.
        if confirmed:
            pill(c, label, PAGE_W - M, top + 27.6 * mm, fill=ELECTRIC, color=WHITE, align="right")
        elif status == "PENDING_CONFIRMATION":
            pill(c, label, PAGE_W - M, top + 27.6 * mm, stroke=GOLD, color=GOLD, align="right")
        else:
            pill(c, label, PAGE_W - M, top + 27.6 * mm, stroke=WHITE_70, color=WHITE_70, align="right")
        # Deep band: guest and issue date.
        c.setFillColor(WHITE_70)
        tracked(c, t["guest"].upper(), x, top + 9.6 * mm, F["semibold"], 6.2, 1.4)
        c.setFillColor(WHITE)
        c.setFont(F["semibold"], 10)
        c.drawString(x, top + 4.2 * mm, customer_name[:60])
        c.setFillColor(WHITE_70)
        tracked(c, t["issued"].upper(), PAGE_W - M, top + 9.6 * mm, F["semibold"], 6.2, 1.4, align="right")
        c.setFillColor(WHITE)
        c.setFont(F["semibold"], 10)
        c.drawRightString(PAGE_W - M, top + 4.2 * mm, issued)

    return paint


def _stat(icon, label, value, sub):
    return [Icon(icon, 5 * mm, ORANGE), Spacer(1, 2 * mm), P(esc(label).upper(), "label"), Spacer(1, 0.6 * mm),
            P(esc(value), "value_b"), P(esc(sub), "small")]


def render_confirmation_pdf(booking) -> bytes:
    """Render the saved booking as a four-page branded rental voucher."""
    settings = SiteSettings.load()
    site = site_dict(settings)
    language = booking.language if booking.language in COPY else "en"
    t = COPY[language]
    vehicle = booking_vehicle_snapshot(booking)
    vehicle_name = vehicle.get("name") or "Vehicle"
    customer = booking.customer
    phone, whatsapp, email, address = _contact(site)
    contact_line = "  ·  ".join(x for x in ("Mambo Car Hire", phone, email, site.get("website"), address) if x)
    issued = booking.created_at.strftime("%d %b %Y")
    pickup_when = f"{booking.pickup_date:%a %d %b %Y} · {booking.pickup_time:%H:%M}"
    return_when = f"{booking.return_date:%a %d %b %Y} · {booking.return_time:%H:%M}"
    status = booking.booking_status
    note = (t["note_confirmed"] if status in CONFIRMED_STATES
            else t["note_pending"] if status == "PENDING_CONFIRMATION" else t["note_closed"])

    # ---- Page 1: cover --------------------------------------------------------
    photo = picture(vehicle_photo_path(vehicle), 92 * mm, 50 * mm) if vehicle_photo_path(vehicle) else None
    make = " ".join(str(x) for x in (vehicle.get("brand"), vehicle.get("model"), vehicle.get("year")) if x)
    facts = [Eyebrow(t["vehicle"], width=CONTENT_W - 100 * mm), Spacer(1, 2.5 * mm),
             P(esc(vehicle_name), "value_xl"), P(esc(make), "small"), Spacer(1, 4 * mm),
             P(esc(note), "body_muted")]
    hero = columns([photo or Spacer(1, 1), facts], [100 * mm, CONTENT_W - 100 * mm], valign="MIDDLE") if photo \
        else columns([facts], [CONTENT_W])
    stats = columns([
        _stat("calendar", t["pickup"], pickup_when, booking.location_label("pickup")),
        _stat("pin", t["return"], return_when, booking.location_label("return")),
        _stat("clock", t["duration"], _days(booking.rental_days, t), f"{money(booking.daily_rate)} {t['per_day']}"),
    ], [CONTENT_W * 0.38, CONTENT_W * 0.38, CONTENT_W * 0.24], gap=5 * mm)
    glance = columns([
        _stat("wallet", t["pay_status"], booking.get_payment_status_display(), f"{t['balance']}: {money(booking.balance_due)}"),
        _stat("shield", t["method"], booking.get_payment_method_display(), t["inspect_items"][3][1]),
        _stat("phone", t["whatsapp"], whatsapp or phone, t["keep_ref"]),
    ], [CONTENT_W * 0.38, CONTENT_W * 0.38, CONTENT_W * 0.24], gap=5 * mm)
    cover = [Spacer(1, 2 * mm), hero, Spacer(1, 7 * mm), stats, Spacer(1, 7 * mm),
             _total_band(t["total"], money(booking.grand_total)), Spacer(1, 7 * mm), glance]

    # ---- Page 2: customer & vehicle --------------------------------------------
    capacity = " / ".join(x for x in (
        f"{vehicle['passenger_capacity']} {t['seats']}" if vehicle.get("passenger_capacity") else "",
        f"{vehicle['luggage_capacity']} {t['bags']}" if vehicle.get("luggage_capacity") else "") if x)
    vehicle_rows = [(t["vehicle"], vehicle_name)]
    if make:
        vehicle_rows.append((t["model"], make))
    for key, value in ((t["category"], vehicle.get("category_display")),
                       (t["transmission"], vehicle.get("transmission_display")),
                       (t["fuel"], vehicle.get("fuel_type_display")), (t["capacity"], capacity)):
        if value:
            vehicle_rows.append((key, value))
    vehicle_rows += [(t["start"], pickup_when), (t["end"], return_when), (t["duration"], _days(booking.rental_days, t))]
    customer_rows = [(t["name"], customer.full_name), (t["email"], customer.email), (t["phone"], customer.phone)]
    if customer.nationality:
        customer_rows.append((t["nationality"], customer.nationality))
    side_photo = picture(vehicle_photo_path(vehicle), 62 * mm, 40 * mm) if vehicle_photo_path(vehicle) else None
    vehicle_block = columns([rows_table(vehicle_rows, width=CONTENT_W - 70 * mm), side_photo or Spacer(1, 1)],
                            [CONTENT_W - 66 * mm, 66 * mm], valign="TOP") if side_photo else rows_table(vehicle_rows)
    payment_rows = [(t["method"], booking.get_payment_method_display()), (t["pay_status"], booking.get_payment_status_display()),
                    (t["paid"], money(booking.amount_paid)), (t["balance"], money(booking.balance_due))]
    page2 = page_heading(t["p2_eyebrow"], t["p2_title"]) + [
        SectionRule("01", t["customer"]), Spacer(1, 1 * mm), rows_table(customer_rows), Spacer(1, 9 * mm),
        SectionRule("02", t["vehicle"]), Spacer(1, 1 * mm), vehicle_block, Spacer(1, 9 * mm),
        SectionRule("03", t["payment"]), Spacer(1, 1 * mm),
        columns([rows_table(payment_rows[:2], label_w=30 * mm, width=CONTENT_W / 2 - 4 * mm),
                 rows_table(payment_rows[2:], label_w=30 * mm, width=CONTENT_W / 2 - 4 * mm)],
                [CONTENT_W / 2, CONTENT_W / 2], gap=4 * mm),
    ]

    # ---- Page 3: pickup, return & price ---------------------------------------
    def leg_box(leg, label, when):
        rows = [(t["location"], booking.location_label(leg)), (t["when"], when)]
        address_value = booking.location_address(leg)
        if address_value:
            rows.append((t["address"], address_value))
        instructions = getattr(booking, f"{leg}_instructions", "")
        if instructions:
            rows.append((t["instructions"], instructions))
        head = columns([Icon("pin" if leg == "pickup" else "calendar", 4.6 * mm, ORANGE), P(esc(label), "h3")],
                       [8 * mm, CONTENT_W / 2 - 22 * mm], valign="MIDDLE")
        return boxed([head, Spacer(1, 2 * mm), rows_table(rows, label_w=26 * mm, width=CONTENT_W / 2 - 15 * mm)],
                     CONTENT_W / 2 - 3 * mm, bg=PAPER, pad=5 * mm, accent=ORANGE)

    page3 = page_heading(t["p3_eyebrow"], t["p3_title"]) + [
        SectionRule("01", t["journey"]), Spacer(1, 3 * mm),
        columns([leg_box("pickup", t["pickup"], pickup_when), leg_box("return", t["return"], return_when)],
                [CONTENT_W / 2, CONTENT_W / 2], gap=3 * mm),
    ]
    if "AIRPORT" in (booking.pickup_type, booking.return_type):
        page3 += [Spacer(1, 2 * mm), columns([Icon("plane", 4.2 * mm, ELECTRIC),
                                              P(esc(t["airport_note"].format(airport=dj_settings.DEFAULT_ARRIVAL_AIRPORT)), "small")],
                                             [8 * mm, CONTENT_W - 8 * mm], valign="MIDDLE")]
    flight = getattr(booking, "flight", None)
    if flight and (flight.airline_name or flight.flight_number):
        arrival = " · ".join(x for x in (f"{flight.arrival_date:%d %b %Y}" if flight.arrival_date else "",
                                          f"{flight.arrival_time:%H:%M}" if flight.arrival_time else "") if x)
        flight_rows = [(t["airline"], f"{flight.airline_name} {flight.flight_number}".strip())]
        if arrival:
            flight_rows.append((t["arrival"], arrival))
        if flight.arrival_airport:
            flight_rows.append((t["airport"], flight.arrival_airport))
        page3 += [Spacer(1, 2.5 * mm), columns([Icon("plane", 4.2 * mm, ORANGE), P(esc(t["flight"]), "h3")],
                                             [8 * mm, CONTENT_W - 8 * mm], valign="MIDDLE"),
                  Spacer(1, 1 * mm), rows_table(flight_rows)]
    totals = [(t["subtotal"], money(booking.pricing_breakdown.get("subtotal", booking.grand_total)))]
    if booking.tax_amount:
        totals.append((f"{t['tax']} ({booking.pricing_breakdown.get('tax_rate', '')}%)", money(booking.tax_amount)))
    totals_table = Table([[P(esc(k).upper(), "label_r"), P(esc(v), "cell_rb")] for k, v in totals],
                         colWidths=[CONTENT_W - 36 * mm, 36 * mm], hAlign="LEFT")
    totals_table.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                                      ("TOPPADDING", (0, 0), (-1, -1), 1.6 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 1.6 * mm),
                                      ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    page3 += [Spacer(1, 5.5 * mm), SectionRule("02", t["price"]), Spacer(1, 1 * mm)]
    package = (booking.pricing_breakdown or {}).get("package")
    if package and package.get("name"):
        page3 += [P(f"{esc(t['package']).upper()}: {esc(package['name'])}", "cell_b"),
                  P(esc(t["package_note"]), "cell_sub"), Spacer(1, 1.5 * mm)]
    page3 += [_price_table(_price_rows(booking, t, vehicle_name), t), Spacer(1, 2 * mm), totals_table, Spacer(1, 3 * mm),
              _total_band(t["total"], money(booking.grand_total))]

    # ---- Page 4: important information ----------------------------------------
    def inspect_card(index, icon, title, body):
        head = columns([P(f"{index:02d}", "num"), Icon(icon, 5.4 * mm, NAVY)], [CONTENT_W / 2 - 22 * mm, 10 * mm],
                       valign="MIDDLE")
        return boxed([head, Spacer(1, 2.4 * mm), P(esc(title), "h3"), Spacer(1, 1.2 * mm), P(esc(body), "body_muted")],
                     CONTENT_W / 2 - 2.5 * mm, bg=PAPER, pad=5 * mm, accent=ORANGE, height=36 * mm)

    icons = ["search", "camera", "fuel", "wallet"]
    cards = [inspect_card(i + 1, icons[i], *t["inspect_items"][i]) for i in range(4)]
    grid = Table([[cards[0], cards[1]], [cards[2], cards[3]]], colWidths=[CONTENT_W / 2, CONTENT_W / 2], hAlign="LEFT")
    grid.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                              ("RIGHTPADDING", (0, 0), (0, -1), 2.5 * mm), ("RIGHTPADDING", (1, 0), (1, -1), 0),
                              ("LEFTPADDING", (1, 0), (1, -1), 2.5 * mm),
                              ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 5 * mm)]))
    reminder_rows = Table([[P('<font color="#FD6603">■</font>', "small"), P(esc(item), "body")] for item in t["reminder_items"]],
                          colWidths=[6 * mm, CONTENT_W - 6 * mm], hAlign="LEFT")
    reminder_rows.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                                       ("TOPPADDING", (0, 0), (-1, -1), 1.3 * mm), ("BOTTOMPADDING", (0, 0), (-1, -1), 1.3 * mm),
                                       ("VALIGN", (0, 0), (-1, -1), "TOP")]))

    def contact_content(c, w, h):
        y = h - 9 * mm
        c.setFillColor(GOLD)
        tracked(c, t["contact"].upper(), 8 * mm, y, F["semibold"], 7, 1.6)
        entries = [("phone", t["call"], phone), ("chat", t["whatsapp"], whatsapp or phone)]
        if email:
            entries.append(("mail", t["mail"], email))
        entries.append(("pin", t["base"], address))
        col_w = (w - 16 * mm - 58 * mm) / 2
        for i, (icon, label, value) in enumerate(entries):
            wide = icon == "pin" or (icon == "mail" and i % 2 == 0)
            cx = 8 * mm + (0 if wide else (i % 2) * col_w)
            cy = h - 21 * mm - (i // 2) * 12.5 * mm
            draw_icon(c, icon, cx, cy - 0.6 * mm, 4.4 * mm, ORANGE)
            c.setFillColor(WHITE_70)
            tracked(c, label.upper(), cx + 7 * mm, cy + 2.6 * mm, F["semibold"], 5.8, 1.2)
            c.setFillColor(WHITE)
            size = 9.2 if not wide else 8.4
            limit = (2 * col_w if wide else col_w) - 9 * mm
            while size > 6 and stringWidth(value, F["semibold"], size) > limit:
                size -= 0.2
            c.setFont(F["semibold"], size)
            c.drawString(cx + 7 * mm, cy - 1.6 * mm, value)
        # Reference block on the right.
        bx = w - 58 * mm
        c.setStrokeColor(WHITE_70)
        c.setLineWidth(0.6)
        c.line(bx, 7 * mm, bx, h - 7 * mm)
        c.setFillColor(WHITE_70)
        tracked(c, t["keep_ref"].upper(), bx + 7 * mm, h / 2 + 4 * mm, F["semibold"], 5.8, 1.2)
        c.setFillColor(GOLD)
        tracked(c, booking.booking_reference, bx + 7 * mm, h / 2 - 4.5 * mm, F["display_xb"], 14, 1.4)

    page4 = page_heading(t["p4_eyebrow"], t["p4_title"]) + [
        SectionRule("01", t["inspect"]), Spacer(1, 4 * mm), grid, Spacer(1, 2 * mm),
        SectionRule("02", t["reminders"]), Spacer(1, 2 * mm), reminder_rows, Spacer(1, 8 * mm),
        Band(46 * mm, content=contact_content), Spacer(1, 8 * mm),
        P(esc(t["thanks"]), "closing"), Spacer(1, 1.6 * mm), P(esc(t["tagline"]), "tagline"),
    ]

    doc = EditorialDocument(
        title=f"{t['doc']} {booking.booking_reference}", running_title=t["doc"], reference=booking.booking_reference,
        logo=logo_path(settings), contact_line=contact_line,
        cover_painter=_cover_painter(booking, t, vehicle_name, customer.full_name, issued),
    )
    return doc.build(cover, [page2, page3, page4])

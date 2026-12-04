<?php

declare(strict_types=1);

namespace Mambo\Documents;

use Mambo\Http\ApiException;
use Mambo\Http\Request;
use Mambo\Http\Response;
use PDO;

final class DocumentService
{
    public function __construct(private PDO $db) {}

    public function bookingConfirmation(Request $request): Response
    {
        $booking = $this->authorizedBooking($request);
        return $this->pdfResponse($request, $booking['booking_reference'] . '-confirmation.pdf', $this->confirmationLines($booking));
    }

    /**
     * The same confirmation voucher the guest downloads, for a saved booking,
     * as [filename, PDF bytes]. Used to attach the voucher to booking emails.
     */
    public function confirmationPdf(string $bookingId): array
    {
        $booking = $this->one(
            'SELECT b.*, c.full_name, c.email, c.phone, c.nationality FROM bookings b '
            . 'JOIN customers c ON c.id = b.customer_id WHERE b.id = ? LIMIT 1',
            $bookingId
        );
        if (!$booking) {
            throw new \RuntimeException('Booking not found for its voucher.');
        }
        return [$booking['booking_reference'] . '-confirmation.pdf', $this->buildPdf($this->confirmationLines($booking))];
    }

    private function confirmationLines(array $booking): array
    {
        $extras = $this->all(
            'SELECT service_name, quantity, total_price FROM booking_extras WHERE booking_id = ? ORDER BY service_name',
            $booking['id']
        );
        $lines = $this->header('Booking confirmation', $booking['booking_reference']);
        $lines = array_merge($lines, [
            'Guest: ' . $booking['full_name'],
            'Email: ' . $booking['email'],
            'Phone: ' . $booking['phone'],
            '',
            'Vehicle: ' . $this->vehicleName($booking),
            'Pickup: ' . $booking['pickup_date'] . ' ' . substr((string) $booking['pickup_time'], 0, 5) . ' - ' . $this->location($booking, 'pickup'),
            'Return: ' . $booking['return_date'] . ' ' . substr((string) $booking['return_time'], 0, 5) . ' - ' . $this->location($booking, 'return'),
            'Rental days: ' . $booking['rental_days'],
            '',
            'Rental: ' . $this->money($booking['rental_total'], $booking['currency']),
            'Pickup fee: ' . $this->money($booking['pickup_fee'], $booking['currency']),
            'Return fee: ' . $this->money($booking['return_fee'], $booking['currency']),
        ]);
        foreach ($extras as $extra) {
            $lines[] = $extra['service_name'] . ' x ' . $extra['quantity'] . ': ' . $this->money($extra['total_price'], $booking['currency']);
        }
        $lines = array_merge($lines, [
            'Tax: ' . $this->money($booking['tax_amount'], $booking['currency']),
            'Total: ' . $this->money($booking['grand_total'], $booking['currency']),
            '',
            'Booking status: ' . $this->label($booking['booking_status']),
            'Payment status: ' . $this->label($booking['payment_status']),
            '',
            'Keep your booking reference private and contact us if any detail is incorrect.',
        ]);
        return $lines;
    }

    public function invoice(Request $request, string $invoiceNumber): Response
    {
        $booking = $this->authorizedBooking($request);
        if ($invoiceNumber === '') {
            throw new ApiException('validation_error', 'Choose an invoice to download.', 400);
        }
        $stmt = $this->db->prepare(
            'SELECT * FROM invoices WHERE booking_id = ? AND invoice_number = ? LIMIT 1'
        );
        $stmt->execute([$booking['id'], $invoiceNumber]);
        $invoice = $stmt->fetch();
        if (!$invoice) $this->notFound();
        $items = $this->all(
            'SELECT description, quantity, unit_price, total_price FROM invoice_items WHERE invoice_id = ? ORDER BY sort_order, id',
            $invoice['id']
        );
        $flight = $this->one(
            'SELECT airline_name, flight_number, arrival_date, arrival_time, arrival_airport, notes FROM booking_flights WHERE booking_id = ?',
            $booking['id']
        );
        $site = $this->db->query(
            'SELECT business_name, tagline, business_email, business_phone, business_address, invoice_terms FROM site_settings WHERE id = 1'
        )->fetch() ?: [];
        $pdf = (new StyledInvoicePdf())->render($site, $booking, $invoice, $items, $flight ?: null);
        return $this->rawPdfResponse($request, $invoiceNumber . '.pdf', $pdf);
    }

    public function receipt(Request $request, string $receiptNumber): Response
    {
        $booking = $this->authorizedBooking($request);
        if ($receiptNumber === '') {
            throw new ApiException('validation_error', 'Choose a receipt to download.', 400);
        }
        $stmt = $this->db->prepare(
            'SELECT r.*, p.payment_reference, p.payment_method, p.channel, p.transaction_reference '
            . 'FROM receipts r JOIN payments p ON p.id = r.payment_id '
            . 'WHERE r.booking_id = ? AND r.receipt_number = ? LIMIT 1'
        );
        $stmt->execute([$booking['id'], $receiptNumber]);
        $receipt = $stmt->fetch();
        if (!$receipt) $this->notFound();
        $lines = array_merge($this->header('Payment receipt', $receiptNumber), [
            'Issue date: ' . $receipt['issue_date'],
            'Booking reference: ' . $booking['booking_reference'],
            'Received from: ' . $booking['full_name'],
            'Amount received: ' . $this->money($receipt['amount'], $receipt['currency']),
            'Payment reference: ' . $receipt['payment_reference'],
            'Payment method: ' . $this->label($receipt['payment_method']),
            'Channel: ' . $this->label((string) ($receipt['channel'] ?? '')),
            'Transaction reference: ' . ($receipt['transaction_reference'] ?: 'Not provided'),
            '',
            'This receipt confirms that the payment above was verified and recorded.',
        ]);
        return $this->pdfResponse($request, $receiptNumber . '.pdf', $lines);
    }

    private function authorizedBooking(Request $request): array
    {
        $reference = $request->header('X-Booking-Reference') ?? ($request->query['reference'] ?? null);
        $token = $request->header('X-Booking-Token');
        if (!is_string($reference) || !is_string($token) || strlen($token) < 32) $this->notFound();
        $stmt = $this->db->prepare(
            'SELECT b.*, c.full_name, c.email, c.phone, c.nationality FROM bookings b '
            . 'JOIN customers c ON c.id = b.customer_id '
            . 'JOIN booking_access_tokens t ON t.booking_id = b.id '
            . 'WHERE b.booking_reference = ? AND t.token_hash = ? AND t.revoked_at IS NULL AND t.expires_at > NOW() LIMIT 1'
        );
        $stmt->execute([$reference, hash('sha256', $token)]);
        $booking = $stmt->fetch();
        if (!$booking) $this->notFound();
        return $booking;
    }

    private function header(string $title, string $number): array
    {
        $site = $this->db->query('SELECT business_name, business_email, business_phone, business_address FROM site_settings WHERE id = 1')->fetch() ?: [];
        return [
            (string) ($site['business_name'] ?? 'Mambo Car Hire'),
            (string) ($site['business_address'] ?? 'Zanzibar, Tanzania'),
            trim((string) ($site['business_phone'] ?? '') . '  ' . (string) ($site['business_email'] ?? '')),
            '',
            strtoupper($title),
            $number,
            str_repeat('-', 72),
            '',
        ];
    }

    private function pdfResponse(Request $request, string $filename, array $lines): Response
    {
        return $this->rawPdfResponse($request, $filename, $this->buildPdf($lines));
    }

    private function rawPdfResponse(Request $request, string $filename, string $pdf): Response
    {
        $filename = preg_replace('/[^A-Za-z0-9._-]+/', '-', $filename) ?: 'document.pdf';
        $disposition = !empty($request->query['inline']) ? 'inline' : 'attachment';
        return Response::binary($pdf, 'application/pdf', [
            'Content-Disposition' => $disposition . '; filename="' . $filename . '"',
            'Content-Length' => (string) strlen($pdf),
            'Cache-Control' => 'private, no-store, max-age=0',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function buildPdf(array $lines): string
    {
        $textLines = [];
        foreach ($lines as $line) {
            $line = str_replace(["\r", "\n"], ' ', (string) $line);
            foreach (explode("\n", wordwrap($line, 88, "\n", true)) as $wrapped) {
                $encoded = iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', $wrapped);
                $encoded = $encoded === false ? $wrapped : $encoded;
                $textLines[] = '(' . str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $encoded) . ') Tj T*';
            }
        }
        $stream = "BT\n/F1 10 Tf\n50 792 Td\n14 TL\n" . implode("\n", array_slice($textLines, 0, 52)) . "\nET";
        $objects = [
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
            '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
            '<< /Length ' . strlen($stream) . " >>\nstream\n" . $stream . "\nendstream",
        ];
        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [0];
        foreach ($objects as $index => $object) {
            $offsets[] = strlen($pdf);
            $pdf .= ($index + 1) . " 0 obj\n" . $object . "\nendobj\n";
        }
        $xref = strlen($pdf);
        $pdf .= "xref\n0 " . (count($objects) + 1) . "\n0000000000 65535 f \n";
        for ($i = 1; $i <= count($objects); $i++) {
            $pdf .= sprintf('%010d 00000 n ', $offsets[$i]) . "\n";
        }
        return $pdf . 'trailer << /Size ' . (count($objects) + 1) . " /Root 1 0 R >>\nstartxref\n{$xref}\n%%EOF\n";
    }

    private function vehicleName(array $booking): string
    {
        $vehicle = json_decode((string) $booking['vehicle_snapshot'], true);
        return is_array($vehicle) ? (string) ($vehicle['name'] ?? $booking['vehicle_slug']) : (string) $booking['vehicle_slug'];
    }

    private function location(array $booking, string $leg): string
    {
        $parts = [$this->label((string) $booking[$leg . '_type']), $booking[$leg . '_area'], $booking[$leg . '_address']];
        return implode(', ', array_values(array_filter($parts, static fn ($value) => trim((string) $value) !== '')));
    }

    private function money(mixed $amount, string $currency): string
    {
        return strtoupper($currency) . ' ' . number_format((float) $amount, 2, '.', ',');
    }

    private function label(string $value): string
    {
        return ucwords(strtolower(str_replace('_', ' ', $value)));
    }

    private function all(string $sql, string $id): array
    {
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        return $stmt->fetchAll();
    }

    private function one(string $sql, string $id): array|false
    {
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        return $stmt->fetch();
    }

    private function notFound(): never
    {
        throw new ApiException('not_found', 'The requested document was not found or the access link has expired.', 404);
    }
}

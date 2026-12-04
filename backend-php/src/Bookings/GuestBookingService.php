<?php

declare(strict_types=1);

namespace Mambo\Bookings;

use Mambo\Http\ApiException;
use PDO;

final class GuestBookingService
{
    private const BOOKING_LABELS = [
        'PENDING_CONFIRMATION' => 'Pending confirmation', 'CONFIRMED' => 'Confirmed', 'REJECTED' => 'Rejected',
        'CANCELLED' => 'Cancelled', 'COMPLETED' => 'Completed', 'EXPIRED' => 'Expired',
    ];
    private const PAYMENT_LABELS = [
        'UNPAID' => 'Unpaid', 'PENDING_VERIFICATION' => 'Payment pending verification',
        'PARTIALLY_PAID' => 'Partially paid', 'PAID' => 'Paid',
        'PARTIALLY_REFUNDED' => 'Partially refunded', 'REFUNDED' => 'Refunded',
    ];
    private const LOCATION_LABELS = ['AIRPORT' => 'Zanzibar Airport', 'TOWN' => 'Zanzibar Town', 'OUTSIDE_ZONE' => 'Outside Free Zone'];

    public function __construct(private PDO $db) {}

    public function find(?string $reference, ?string $token): array
    {
        if (!$reference || !$token || strlen($token) < 32) $this->notFound();
        $stmt = $this->db->prepare(
            'SELECT b.*, c.full_name, c.email, c.phone, c.nationality, t.id AS access_token_id '
            . 'FROM bookings b JOIN customers c ON c.id = b.customer_id '
            . 'JOIN booking_access_tokens t ON t.booking_id = b.id '
            . 'WHERE b.booking_reference = ? AND t.token_hash = ? AND t.revoked_at IS NULL AND t.expires_at > NOW() LIMIT 1'
        );
        $stmt->execute([$reference, hash('sha256', $token)]);
        $booking = $stmt->fetch();
        if (!$booking) $this->notFound();
        $touch = $this->db->prepare('UPDATE booking_access_tokens SET last_used_at = NOW() WHERE id = ?');
        $touch->execute([$booking['access_token_id']]);

        $bookingId = $booking['id'];
        $vehicle = json_decode((string) $booking['vehicle_snapshot'], true) ?: [];
        $vehicle['image'] = $vehicle['main_image'] ?? $vehicle['image'] ?? null;
        $vehicle['transmission'] = $vehicle['transmission_display'] ?? $vehicle['transmission'] ?? '';
        $extras = $this->all('SELECT code, service_name, pricing_type, quantity, unit_price, total_price FROM booking_extras WHERE booking_id = ? ORDER BY service_name', $bookingId);
        $flight = $this->one('SELECT airline_name, flight_number, arrival_date, arrival_time, arrival_airport, notes FROM booking_flights WHERE booking_id = ?', $bookingId);
        $invoices = $this->all('SELECT invoice_number, issue_date, total_amount, invoice_status, revision_number FROM invoices WHERE booking_id = ? ORDER BY revision_number DESC', $bookingId);
        $receipts = $this->all('SELECT receipt_number, issue_date, amount FROM receipts WHERE booking_id = ? ORDER BY created_at DESC', $bookingId);
        $payments = $this->all("SELECT payment_reference, amount, payment_method, payment_status AS status, created_at FROM payments WHERE booking_id = ? AND payment_status <> 'CANCELLED' ORDER BY created_at DESC", $bookingId);
        foreach ($payments as &$payment) {
            $payment['payment_method'] = $payment['payment_method'] === 'ONLINE' ? 'Online payment' : 'Manual payment';
            $payment['status_display'] = ucwords(strtolower(str_replace('_', ' ', $payment['status'])));
        }
        unset($payment);
        $documents = $this->all("SELECT document_type, verification_status, guest_number, guest_name FROM booking_documents WHERE booking_id = ? ORDER BY guest_number, document_type, uploaded_at", $bookingId);
        foreach ($documents as &$document) {
            $document['document_type'] = $document['document_type'] === 'PASSPORT' ? 'Passport' : 'Driving licence';
            $document['status'] = ucwords(strtolower($document['verification_status']));
            $document['available'] = $document['verification_status'] !== 'PURGED';
            unset($document['verification_status']);
        }
        unset($document);

        $site = $this->db->query('SELECT whatsapp_number, payment_instructions FROM site_settings WHERE id = 1')->fetch();
        $number = preg_replace('/\D+/', '', (string) ($site['whatsapp_number'] ?? '255774646165'));
        $result = [
            'booking_reference' => $booking['booking_reference'], 'vehicle' => $vehicle,
            'pickup_date' => $booking['pickup_date'], 'pickup_time' => $booking['pickup_time'],
            'return_date' => $booking['return_date'], 'return_time' => $booking['return_time'],
            'rental_days' => (int) $booking['rental_days'],
            'pickup_type' => $booking['pickup_type'], 'pickup_type_display' => self::LOCATION_LABELS[$booking['pickup_type']],
            'pickup_area' => $booking['pickup_area'], 'pickup_address' => $booking['pickup_address'], 'pickup_instructions' => $booking['pickup_instructions'],
            'return_type' => $booking['return_type'], 'return_type_display' => self::LOCATION_LABELS[$booking['return_type']],
            'return_area' => $booking['return_area'], 'return_address' => $booking['return_address'], 'return_instructions' => $booking['return_instructions'],
            'daily_rate' => $booking['daily_rate'], 'rental_total' => $booking['rental_total'],
            'pickup_fee' => $booking['pickup_fee'], 'return_fee' => $booking['return_fee'], 'extras_total' => $booking['extras_total'],
            'tax_amount' => $booking['tax_amount'], 'grand_total' => $booking['grand_total'], 'amount_paid' => $booking['amount_paid'],
            'balance_due' => number_format(max(0, (float) $booking['grand_total'] - (float) $booking['amount_paid']), 2, '.', ''),
            'currency' => $booking['currency'], 'extras' => $extras,
            'booking_status' => $booking['booking_status'], 'booking_status_display' => self::BOOKING_LABELS[$booking['booking_status']] ?? $booking['booking_status'],
            'payment_status' => $booking['payment_status'], 'payment_status_display' => self::PAYMENT_LABELS[$booking['payment_status']] ?? $booking['payment_status'],
            'payment_method' => $booking['payment_method'], 'payment_method_display' => $booking['payment_method'] === 'ONLINE' ? 'Online payment' : 'Manual payment',
            'language' => $booking['language'], 'created_at' => $booking['created_at'], 'hold_expires_at' => $booking['hold_expires_at'],
            'customer' => ['full_name' => $booking['full_name'], 'email' => $booking['email'], 'phone' => $booking['phone'], 'nationality' => $booking['nationality']],
            'flight' => $flight ?: null, 'invoices' => $invoices, 'receipts' => $receipts, 'payments' => $payments, 'documents' => $documents,
            'whatsapp_url' => 'https://wa.me/' . $number . '?text=' . rawurlencode("Hello Mambo Car Hire, I am asking about booking {$booking['booking_reference']}."),
            'payment_options' => [
                'manual' => ['available' => true, 'instructions' => $site['payment_instructions'] ?? ''],
                'online' => ['available' => false, 'gateways' => []],
            ],
        ];
        return $result;
    }

    private function one(string $sql, string $bookingId): array|false
    {
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$bookingId]);
        return $stmt->fetch();
    }

    private function all(string $sql, string $bookingId): array
    {
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$bookingId]);
        return $stmt->fetchAll();
    }

    private function notFound(): never
    {
        throw new ApiException('not_found', 'We could not find a booking for that link. It may have expired — contact us for a new one.', 404);
    }
}


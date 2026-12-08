<?php

declare(strict_types=1);

namespace Mambo\Bookings;

use DateTimeImmutable;
use Mambo\Config\Env;
use Mambo\Http\ApiException;
use Mambo\Support\Uuid;
use PDO;
use Throwable;

final class BookingService
{
    /** Set only when create() saved a new booking (not for a repeated submission). */
    public ?string $createdBookingId = null;

    public function __construct(private PDO $db) {}

    public function create(array $data, array $files = []): array
    {
        if (isset($data['payload']) && is_string($data['payload'])) {
            try {
                $decoded = json_decode($data['payload'], true, 512, JSON_THROW_ON_ERROR);
                $data = is_array($decoded) ? $decoded : [];
            } catch (\JsonException) {
                throw new ApiException('validation_error', 'Invalid booking data.', 400, ['payload' => ['Invalid booking data.']]);
            }
        }
        $this->validate($data);
        $pricing = new PricingService($this->db);
        $quote = $pricing->quote($data);
        $slug = trim((string) $data['vehicle']);
        // Every vehicle can always be booked: there is no availability or
        // date-overlap check, so several customers may book the same car for
        // the same or overlapping dates. The only lock is per submission key,
        // so a double click or a retried request saves one booking, not two.
        $submissionKey = is_string($data['submission_key'] ?? null) ? $data['submission_key'] : '';
        $lockName = $submissionKey !== '' ? 'mambo-submission-' . sha1($submissionKey) : null;
        if ($lockName !== null) {
            $lockStmt = $this->db->prepare('SELECT GET_LOCK(?, 10)');
            $lockStmt->execute([$lockName]);
            if ((int) $lockStmt->fetchColumn() !== 1) {
                throw new ApiException('submission_in_progress', 'This booking is already being submitted. Please wait a moment and check your booking before trying again.', 409);
            }
        }

        try {
            $this->db->beginTransaction();
            $existing = $this->findExistingSubmission($data['submission_key'] ?? null);
            if ($existing) {
                $token = $this->createAccessToken($existing['id']);
                $this->db->commit();
                return $this->response($existing, $token, $existing['invoice_number'] ?? '');
            }

            // blocked_until and blocks_inventory are still stored (the schema
            // requires them), but nothing reads them to refuse a booking.
            $blockedUntil = (new DateTimeImmutable($quote['_return_at']))
                ->modify('+' . (int) Env::get('BOOKING_TURNAROUND_HOURS', '2') . ' hours')
                ->format('Y-m-d H:i:s');
            $customer = $data['customer'];
            $customerId = $this->upsertCustomer($customer);
            $bookingId = Uuid::v4();
            $bookingReference = 'MC-' . date('Y') . '-' . str_pad((string) $this->nextSequence('MC-' . date('Y')), 5, '0', STR_PAD_LEFT);
            $holdExpires = (new DateTimeImmutable())->modify('+' . (int) Env::get('BOOKING_HOLD_HOURS', '24') . ' hours')->format('Y-m-d H:i:s');
            $snapshot = is_array($data['vehicle_snapshot'] ?? null) ? $data['vehicle_snapshot'] : [
                'id' => $slug, 'slug' => $slug, 'name' => $slug, 'price_per_day' => $quote['daily_rate'],
            ];
            $snapshot['price_per_day'] = $quote['daily_rate'];
            $pricingSnapshot = $quote;
            unset($pricingSnapshot['_pickup_at'], $pricingSnapshot['_return_at'], $pricingSnapshot['_extra_lines']);

            $sql = <<<'SQL'
INSERT INTO bookings (
 id, submission_key, booking_reference, customer_id, vehicle_id, vehicle_slug, vehicle_snapshot,
 pickup_date, pickup_time, return_date, return_time, pickup_at, return_at, blocked_until, rental_days,
 pickup_type, pickup_area, pickup_address, pickup_instructions, return_type, return_area, return_address, return_instructions,
 daily_rate, rental_total, pickup_fee, return_fee, extras_total, tax_amount, grand_total, currency, pricing_breakdown,
 booking_status, payment_status, payment_method, language, blocks_inventory, hold_expires_at, customer_notes
) VALUES (
 ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
 'PENDING_CONFIRMATION', 'UNPAID', ?, ?, 1, ?, ?
)
SQL;
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $bookingId, $data['submission_key'] ?? null, $bookingReference, $customerId, $slug,
                json_encode($snapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
                $data['pickup_date'], $data['pickup_time'], $data['return_date'], $data['return_time'],
                $quote['_pickup_at'], $quote['_return_at'], $blockedUntil, $quote['rental_days'],
                $data['pickup_type'], trim((string) ($data['pickup_area'] ?? '')), trim((string) ($data['pickup_address'] ?? '')),
                trim((string) ($data['pickup_instructions'] ?? '')), $data['return_type'], trim((string) ($data['return_area'] ?? '')),
                trim((string) ($data['return_address'] ?? '')), trim((string) ($data['return_instructions'] ?? '')),
                $quote['daily_rate'], $quote['rental_total'], $quote['pickup_fee'], $quote['return_fee'], $quote['extras_total'],
                $quote['tax_amount'], $quote['grand_total'], $quote['currency'],
                json_encode($pricingSnapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
                $data['payment_method'], $data['language'] ?? 'en', $holdExpires,
                trim((string) ($customer['additional_info'] ?? '')),
            ]);

            foreach ($quote['_extra_lines'] as $line) {
                $extra = $this->db->prepare('INSERT INTO booking_extras (id, booking_id, extra_service_id, code, service_name, pricing_type, quantity, unit_price, total_price) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
                $extra->execute([Uuid::v4(), $bookingId, $line['_service_id'], $line['code'], $line['_name'], $line['pricing_type'], $line['quantity'], $line['unit_price'], $line['total']]);
            }
            $this->insertFlight($bookingId, is_array($data['flight'] ?? null) ? $data['flight'] : []);
            $this->saveDocuments($bookingId, $data, $files);

            $history = $this->db->prepare("INSERT INTO booking_status_history (id, booking_id, status_field, previous_status, new_status, notes) VALUES (?, ?, 'booking_status', '', 'PENDING_CONFIRMATION', 'Booking submitted by guest')");
            $history->execute([Uuid::v4(), $bookingId]);

            $invoiceNumber = 'INV-' . date('Y') . '-' . str_pad((string) $this->nextSequence('INV-' . date('Y')), 5, '0', STR_PAD_LEFT);
            $invoiceId = Uuid::v4();
            $invoiceSnapshot = ['booking_reference' => $bookingReference, 'customer' => $customer, 'vehicle' => $snapshot, 'pricing' => $pricingSnapshot];
            $invoice = $this->db->prepare("INSERT INTO invoices (id, invoice_number, booking_id, current_booking_id, issue_date, subtotal, tax_amount, total_amount, currency, snapshot) VALUES (?, ?, ?, ?, CURRENT_DATE, ?, ?, ?, ?, ?)");
            $invoice->execute([$invoiceId, $invoiceNumber, $bookingId, $bookingId, $quote['subtotal'], $quote['tax_amount'], $quote['grand_total'], $quote['currency'], json_encode($invoiceSnapshot, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)]);
            $sort = 0;
            foreach ($quote['lines'] as $line) {
                $item = $this->db->prepare('INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, total_price, sort_order) VALUES (?, ?, ?, ?, ?, ?)');
                $item->execute([$invoiceId, $line['description'], $line['quantity'], $line['unit_price'], $line['total'], $sort++]);
            }

            $token = $this->createAccessToken($bookingId);
            $this->db->commit();
            $this->createdBookingId = $bookingId;
            $booking = [
                'id' => $bookingId, 'booking_reference' => $bookingReference,
                'booking_status' => 'PENDING_CONFIRMATION', 'payment_status' => 'UNPAID',
                'payment_method' => $data['payment_method'], 'grand_total' => $quote['grand_total'],
                'currency' => $quote['currency'], 'hold_expires_at' => $holdExpires,
            ];
            return $this->response($booking, $token, $invoiceNumber);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        } finally {
            if ($lockName !== null) {
                $release = $this->db->prepare('SELECT RELEASE_LOCK(?)');
                $release->execute([$lockName]);
            }
        }
    }

    private function validate(array $data): void
    {
        $errors = [];
        foreach (['vehicle', 'pickup_date', 'pickup_time', 'return_date', 'return_time', 'pickup_type', 'return_type', 'payment_method'] as $field) {
            if (!isset($data[$field]) || trim((string) $data[$field]) === '') $errors[$field] = ['This field is required.'];
        }
        $customer = is_array($data['customer'] ?? null) ? $data['customer'] : [];
        if (mb_strlen(trim((string) ($customer['full_name'] ?? ''))) < 2) $errors['customer.full_name'] = ['Enter the customer name.'];
        if (!filter_var($customer['email'] ?? '', FILTER_VALIDATE_EMAIL)) $errors['customer.email'] = ['Enter a valid email address.'];
        if (!preg_match('/^\+?[0-9 ()\-]{7,25}$/', (string) ($customer['phone'] ?? ''))) $errors['customer.phone'] = ['Enter a valid phone number including country code.'];
        if (($data['accept_terms'] ?? false) !== true) $errors['accept_terms'] = ['You must accept the rental terms and privacy policy.'];
        if (!in_array($data['payment_method'] ?? '', ['MANUAL', 'ONLINE'], true)) $errors['payment_method'] = ['Choose a valid payment method.'];
        if (($data['payment_method'] ?? '') === 'ONLINE' && (Env::get('PESAPAL_CONSUMER_KEY') === '' || Env::get('PESAPAL_CONSUMER_SECRET') === '')) {
            $errors['payment_method'] = ['Online payment is temporarily unavailable. Please choose manual payment.'];
        }
        if (!in_array($data['language'] ?? 'en', ['en', 'it', 'es', 'fr', 'de', 'pt'], true)) $errors['language'] = ['Choose a valid language.'];
        if (!empty($data['submission_key']) && !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', (string) $data['submission_key'])) {
            $errors['submission_key'] = ['Enter a valid UUID.'];
        }
        if ($errors) throw new ApiException('validation_error', 'Please correct the highlighted fields.', 400, $errors);
    }

    private function upsertCustomer(array $customer): string
    {
        $email = strtolower(trim((string) $customer['email']));
        $find = $this->db->prepare('SELECT id FROM customers WHERE email = ? LIMIT 1 FOR UPDATE');
        $find->execute([$email]);
        $id = $find->fetchColumn();
        if ($id) {
            $stmt = $this->db->prepare('UPDATE customers SET full_name = ?, phone = ?, nationality = ? WHERE id = ?');
            $stmt->execute([trim((string) $customer['full_name']), trim((string) $customer['phone']), trim((string) ($customer['nationality'] ?? '')), $id]);
            return (string) $id;
        }
        $id = Uuid::v4();
        $stmt = $this->db->prepare('INSERT INTO customers (id, full_name, email, phone, nationality) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([$id, trim((string) $customer['full_name']), $email, trim((string) $customer['phone']), trim((string) ($customer['nationality'] ?? ''))]);
        return $id;
    }

    private function nextSequence(string $key): int
    {
        $stmt = $this->db->prepare('INSERT INTO sequences (sequence_key, `last_value`) VALUES (?, 0) ON DUPLICATE KEY UPDATE sequence_key = VALUES(sequence_key)');
        $stmt->execute([$key]);
        $select = $this->db->prepare('SELECT `last_value` FROM sequences WHERE sequence_key = ? FOR UPDATE');
        $select->execute([$key]);
        $next = (int) $select->fetchColumn() + 1;
        $update = $this->db->prepare('UPDATE sequences SET `last_value` = ? WHERE sequence_key = ?');
        $update->execute([$next, $key]);
        return $next;
    }

    private function createAccessToken(string $bookingId): string
    {
        $token = bin2hex(random_bytes(32));
        $stmt = $this->db->prepare('INSERT INTO booking_access_tokens (id, booking_id, token_hash, purpose, expires_at) VALUES (?, ?, ?, ?, ?)');
        $stmt->execute([Uuid::v4(), $bookingId, hash('sha256', $token), 'guest', (new DateTimeImmutable())->modify('+90 days')->format('Y-m-d H:i:s')]);
        return $token;
    }

    private function findExistingSubmission(mixed $key): ?array
    {
        if (!is_string($key) || $key === '') return null;
        $stmt = $this->db->prepare('SELECT b.id, b.booking_reference, b.booking_status, b.payment_status, b.payment_method, b.grand_total, b.currency, b.hold_expires_at, i.invoice_number FROM bookings b LEFT JOIN invoices i ON i.booking_id = b.id AND i.invoice_status = \'ISSUED\' WHERE b.submission_key = ? LIMIT 1 FOR UPDATE');
        $stmt->execute([$key]);
        return $stmt->fetch() ?: null;
    }

    private function insertFlight(string $bookingId, array $flight): void
    {
        if (!array_filter($flight, static fn ($value) => $value !== '' && $value !== null)) return;
        $stmt = $this->db->prepare('INSERT INTO booking_flights (id, booking_id, airline_name, flight_number, arrival_date, arrival_time, arrival_airport, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([Uuid::v4(), $bookingId, trim((string) ($flight['airline_name'] ?? '')), trim((string) ($flight['flight_number'] ?? '')), $flight['arrival_date'] ?: null, $flight['arrival_time'] ?: null, trim((string) ($flight['arrival_airport'] ?? '')), trim((string) ($flight['notes'] ?? ''))]);
    }

    private function saveDocuments(string $bookingId, array $data, array $files): void
    {
        $permitGuests = is_array($data['permit_guests'] ?? null) ? $data['permit_guests'] : [];
        foreach ($permitGuests as $index => $guest) {
            $number = $index + 1;
            foreach (['passport' => 'PASSPORT', 'driving_licence' => 'DRIVING_LICENCE'] as $suffix => $type) {
                $key = "permit_guest_{$number}_{$suffix}";
                if (!isset($files[$key]) || (int) $files[$key]['error'] !== UPLOAD_ERR_OK) continue;
                $this->storeDocument($bookingId, $number, trim((string) ($guest['guest_name'] ?? '')), $type, $files[$key]);
            }
        }
        if (!$permitGuests) {
            foreach (['passport' => 'PASSPORT', 'driving_licence' => 'DRIVING_LICENCE'] as $key => $type) {
                if (isset($files[$key]) && (int) $files[$key]['error'] === UPLOAD_ERR_OK) {
                    $this->storeDocument($bookingId, 1, trim((string) ($data['customer']['full_name'] ?? '')), $type, $files[$key]);
                }
            }
        }
    }

    private function storeDocument(string $bookingId, int $guestNumber, string $guestName, string $type, array $file): void
    {
        $max = (int) Env::get('MAX_UPLOAD_BYTES', '10485760');
        if ((int) $file['size'] > $max) throw new ApiException('validation_error', 'A document is too large.', 400, ['documents' => ['A document exceeds the upload limit.']]);
        $mime = (new \finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        $extensions = ['application/pdf' => 'pdf', 'image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
        if (!isset($extensions[$mime])) throw new ApiException('validation_error', 'Unsupported document format.', 400, ['documents' => ['Use PDF, JPEG, PNG or WebP.']]);
        $root = rtrim(Env::get('PRIVATE_STORAGE_PATH', BASE_PATH . '/storage/private'), '/\\');
        $folder = $root . DIRECTORY_SEPARATOR . 'documents';
        if (!is_dir($folder) && !mkdir($folder, 0700, true) && !is_dir($folder)) throw new \RuntimeException('Unable to create private storage.');
        $relative = 'documents/' . bin2hex(random_bytes(24)) . '.' . $extensions[$mime];
        $destination = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relative);
        if (!move_uploaded_file($file['tmp_name'], $destination)) throw new \RuntimeException('Unable to store uploaded document.');
        chmod($destination, 0600);
        $stmt = $this->db->prepare('INSERT INTO booking_documents (id, booking_id, document_type, guest_number, guest_name, secure_file_path, original_filename, file_kind, file_size, sha256) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $stmt->execute([Uuid::v4(), $bookingId, $type, $guestNumber, $guestName, $relative, basename((string) $file['name']), $extensions[$mime], (int) $file['size'], hash_file('sha256', $destination)]);
    }

    private function response(array $booking, string $token, string $invoiceNumber): array
    {
        $site = $this->db->query('SELECT whatsapp_number FROM site_settings WHERE id = 1')->fetch();
        $number = preg_replace('/\D+/', '', (string) ($site['whatsapp_number'] ?? '255774646165'));
        $text = "Hello Mambo Car Hire, I have submitted booking {$booking['booking_reference']}.";
        return [
            'booking_id' => $booking['id'], 'booking_reference' => $booking['booking_reference'],
            'access_token' => $token, 'invoice_number' => $invoiceNumber,
            'booking_status' => $booking['booking_status'], 'booking_status_display' => 'Pending confirmation',
            'payment_status' => $booking['payment_status'], 'payment_status_display' => 'Unpaid',
            'payment_method' => $booking['payment_method'],
            'payment_method_display' => $booking['payment_method'] === 'ONLINE' ? 'Online payment' : 'Manual payment',
            'grand_total' => (string) $booking['grand_total'], 'currency' => $booking['currency'],
            'hold_expires_at' => $booking['hold_expires_at'],
            'whatsapp_url' => 'https://wa.me/' . $number . '?text=' . rawurlencode($text),
        ];
    }
}

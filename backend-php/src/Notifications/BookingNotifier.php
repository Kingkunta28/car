<?php

declare(strict_types=1);

namespace Mambo\Notifications;

use DateTimeImmutable;
use Mambo\Config\Env;
use Mambo\Documents\DocumentService;
use Mambo\Support\Uuid;
use PDO;
use Throwable;

/**
 * Booking emails: a confirmation to the customer (PDF voucher attached) and a
 * new-booking notice to the owner. Always runs after the booking is saved, so
 * a mail failure can never undo a booking. Every email is recorded in
 * notification_logs (QUEUED → SENT, or FAILED with the error and the next
 * retry time, ABANDONED after MAX_ATTEMPTS or a rejected address); failed
 * emails are retried by `php bin/send-pending-emails.php` (run it from cron).
 */
final class BookingNotifier
{
    /** kind => notification_logs.notification_type (the same names Django uses). */
    public const TYPES = ['customer' => 'BOOKING_SUBMITTED_GUEST', 'owner' => 'BOOKING_SUBMITTED_OWNER'];
    private const MAX_ATTEMPTS = 8;

    private MailjetMailer $mailer;

    public function __construct(private PDO $db, ?MailjetMailer $mailer = null)
    {
        $this->mailer = $mailer ?? MailjetMailer::fromEnv();
    }

    /**
     * Send both emails for a newly saved booking. An email already sent is not sent again.
     * @return array<string, string> kind => sent | failed | abandoned | skipped
     */
    public function bookingCreated(string $bookingId): array
    {
        $results = [];
        foreach (array_keys(self::TYPES) as $kind) {
            $results[$kind] = $this->deliver($bookingId, $kind);
        }
        return $results;
    }

    /**
     * Retry booking emails that are due: FAILED ones whose next retry time has
     * passed, and QUEUED ones left behind by an interrupted request. With
     * $includeAbandoned, ABANDONED ones are tried once more.
     * @return array{sent: int, failed: int, abandoned: int, skipped: int}
     */
    public function retryDue(bool $includeAbandoned = false): array
    {
        $types = "'" . implode("','", self::TYPES) . "'";
        $rows = $this->db->query(
            "SELECT booking_id, notification_type, delivery_status FROM notification_logs WHERE booking_id IS NOT NULL AND notification_type IN ({$types}) AND ("
            . "(delivery_status = 'FAILED' AND next_retry_at <= NOW()) OR (delivery_status = 'QUEUED' AND created_at <= NOW() - INTERVAL 2 MINUTE)"
            . ($includeAbandoned ? " OR delivery_status = 'ABANDONED'" : '') . ') ORDER BY created_at'
        )->fetchAll();
        $summary = ['sent' => 0, 'failed' => 0, 'abandoned' => 0, 'skipped' => 0];
        foreach ($rows as $row) {
            $kind = (string) array_search($row['notification_type'], self::TYPES, true);
            if ($row['delivery_status'] === 'ABANDONED') {
                // A manual retry starts a fresh attempt count; the last error stays until it is replaced.
                $this->db->prepare("UPDATE notification_logs SET delivery_status = 'FAILED', attempts = 0 WHERE booking_id = ? AND notification_type = ?")
                    ->execute([$row['booking_id'], $row['notification_type']]);
            }
            $summary[$this->deliver((string) $row['booking_id'], $kind)]++;
        }
        return $summary;
    }

    /** One email: sent now, or recorded as FAILED (to retry) or ABANDONED with the reason. */
    private function deliver(string $bookingId, string $kind): string
    {
        $type = self::TYPES[$kind];
        $log = $this->logRow($bookingId, $type);
        if ($log && $log['delivery_status'] === 'SENT') return 'sent';
        try {
            $message = $this->buildMessage($bookingId, $kind);
        } catch (Throwable $e) {
            return $this->failed($bookingId, $type, $log, '', '', 'Could not build the email: ' . $e->getMessage(), false);
        }
        if ($message === null) {
            error_log("[mail] booking={$bookingId} email={$type} skipped: no valid recipient address is configured");
            return 'skipped';
        }
        $recipient = (string) $message['To'][0]['Email'];
        if (!$log) $log = $this->createLog($bookingId, $type, $recipient, (string) $message['Subject']);
        try {
            $messageId = $this->mailer->send($message);
        } catch (MailDeliveryException $e) {
            return $this->failed($bookingId, $type, $log, $recipient, (string) $message['Subject'], $e->getMessage(), $e->isPermanent());
        }
        $this->write(
            "UPDATE notification_logs SET recipient = ?, subject = ?, delivery_status = 'SENT', attempts = attempts + 1, error_message = '', "
            . 'last_attempt_at = NOW(), next_retry_at = NULL, sent_at = NOW(), provider_message_id = ? WHERE booking_id = ? AND notification_type = ?',
            [$recipient, mb_substr((string) $message['Subject'], 0, 200), mb_substr($messageId, 0, 255), $bookingId, $type],
            "booking={$bookingId} email={$type} was sent (Mailjet {$messageId}) but could not be recorded"
        );
        return 'sent';
    }

    /** @return array<string, mixed>|null Null when there is no address to send to. */
    private function buildMessage(string $bookingId, string $kind): ?array
    {
        $b = $this->fetch(
            'SELECT b.*, c.full_name, c.email, c.phone FROM bookings b JOIN customers c ON c.id = b.customer_id WHERE b.id = ? LIMIT 1',
            [$bookingId]
        );
        if (!$b) throw new \RuntimeException('The booking no longer exists.');
        $site = $this->db->query('SELECT * FROM site_settings WHERE id = 1')->fetch() ?: [];
        $extrasStmt = $this->db->prepare('SELECT service_name, pricing_type, quantity, unit_price, total_price FROM booking_extras WHERE booking_id = ? ORDER BY service_name');
        $extrasStmt->execute([$bookingId]);
        $extras = $extrasStmt->fetchAll();
        $flight = $this->fetch('SELECT flight_number FROM booking_flights WHERE booking_id = ? LIMIT 1', [$bookingId]) ?: [];

        $business = trim((string) ($site['business_name'] ?? '')) ?: 'Mambo Car Hire';
        $from = ['Email' => Env::get('MAIL_FROM_EMAIL', 'bookings@mambocarhire.com'), 'Name' => Env::get('MAIL_FROM_NAME', $business)];
        $rows = $this->summaryRows($b, $extras, $flight);
        [$filename, $pdf] = (new DocumentService($this->db))->confirmationPdf($bookingId);
        $attachment = ['ContentType' => 'application/pdf', 'Filename' => $filename, 'Base64Content' => base64_encode($pdf)];
        $ref = (string) $b['booking_reference'];

        if ($kind === 'customer') {
            $to = trim((string) $b['email']);
            if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return null;
            $phone = trim((string) ($site['business_phone'] ?? ''));
            $intro = [
                "Hello {$b['full_name']},",
                "Thank you for booking with {$business}. We have received your booking request {$ref}. It is pending confirmation: our team will confirm it with you shortly.",
                'Pay when you arrive: no payment is taken online. You pay when you receive the car.',
                "Your booking voucher is attached as a PDF. Quote your booking reference {$ref} whenever you contact us" . ($phone !== '' ? " on {$phone} (WhatsApp)." : '.'),
            ];
            return [
                'From' => $from,
                'To' => [['Email' => $to, 'Name' => (string) $b['full_name']]],
                'Subject' => "Booking received – {$ref} | {$business}",
                'TextPart' => $this->text($intro, $rows, "Thank you for choosing {$business}."),
                'HTMLPart' => $this->html("Booking received", $intro, $rows, "Thank you for choosing {$business}.", null),
                'Attachments' => [$attachment],
                'CustomID' => "booking-{$ref}-customer",
            ];
        }

        $to = trim((string) ($site['owner_notification_email'] ?? '')) ?: Env::get('OWNER_NOTIFICATION_EMAIL') ?: trim((string) ($site['business_email'] ?? ''));
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return null;
        $whatsapp = preg_replace('/\D+/', '', (string) $b['phone']);
        $intro = [
            "A new booking {$ref} has been submitted and is waiting for confirmation.",
            "Customer: {$b['full_name']}",
            "WhatsApp: {$b['phone']}" . ($whatsapp !== '' ? " (https://wa.me/{$whatsapp})" : ''),
            "Email: {$b['email']}",
        ];
        $closing = 'Reply to this email to write to the customer.';
        $chat = $whatsapp !== '' ? ['Message the customer on WhatsApp', "https://wa.me/{$whatsapp}?text=" . rawurlencode("Hello {$b['full_name']}, this is {$business} about your booking {$ref}.")] : null;
        $message = [
            'From' => $from,
            'To' => [['Email' => $to]],
            'Subject' => "New booking {$ref} – {$b['full_name']} – " . $this->vehicleName($b),
            'TextPart' => $this->text($intro, $rows, $closing),
            'HTMLPart' => $this->html('New booking', $intro, $rows, $closing, $chat),
            'Attachments' => [$attachment],
            'CustomID' => "booking-{$ref}-owner",
        ];
        if (filter_var((string) $b['email'], FILTER_VALIDATE_EMAIL)) {
            $message['ReplyTo'] = ['Email' => (string) $b['email'], 'Name' => (string) $b['full_name']];
        }
        return $message;
    }

    /** @return list<array{0: string, 1: string}> label => value, in the order the guest booked. */
    private function summaryRows(array $b, array $extras, array $flight): array
    {
        $currency = (string) ($b['currency'] ?: 'USD');
        $money = static fn ($amount): string => ($currency === 'USD' ? '$' : $currency . ' ') . number_format((float) $amount, 2, '.', ',');
        $when = static fn (string $date, string $time): string => (new DateTimeImmutable($date))->format('D j M Y') . ', ' . substr($time, 0, 5);
        $days = (int) $b['rental_days'];
        $rows = [
            ['Booking reference', (string) $b['booking_reference']],
            ['Status', 'Pending confirmation'],
            ['Vehicle', $this->vehicleName($b)],
            ['Pickup', $when((string) $b['pickup_date'], (string) $b['pickup_time']) . ' — ' . $this->place($b, 'pickup')],
            ['Return', $when((string) $b['return_date'], (string) $b['return_time']) . ' — ' . $this->place($b, 'return')],
        ];
        if (!empty($flight['flight_number'])) $rows[] = ['Flight number', (string) $flight['flight_number']];
        $rows[] = ['Rental', $days . ' day' . ($days === 1 ? '' : 's') . ' × ' . $money($b['daily_rate']) . ' = ' . $money($b['rental_total'])];
        $rows[] = ['Pickup delivery', (float) $b['pickup_fee'] > 0 ? $money($b['pickup_fee']) : 'Free'];
        $rows[] = ['Return collection', (float) $b['return_fee'] > 0 ? $money($b['return_fee']) : 'Free'];
        foreach ($extras as $extra) {
            $perDay = str_contains((string) $extra['pricing_type'], 'PER_DAY');
            $rows[] = [(string) $extra['service_name'], (int) $extra['quantity'] . ($perDay ? " × {$days} day" . ($days === 1 ? '' : 's') : '') . ' — ' . $money($extra['total_price'])];
        }
        if ((float) $b['tax_amount'] > 0) $rows[] = ['Tax', $money($b['tax_amount'])];
        $rows[] = ['Total (' . $currency . ')', $money($b['grand_total'])];
        $rows[] = ['Payment', 'Pay when you arrive'];
        return $rows;
    }

    private function place(array $b, string $leg): string
    {
        $type = (string) $b[$leg . '_type'];
        $address = trim((string) $b[$leg . '_address']);
        $area = trim((string) $b[$leg . '_area']);
        return match ($type) {
            'AIRPORT' => 'Zanzibar Airport',
            'OUTSIDE_ZONE' => implode(' — ', array_filter(['Outside Free Zone', $area, $address], static fn ($v) => $v !== '')),
            default => $address !== '' ? $address : 'Zanzibar Town',
        };
    }

    private function vehicleName(array $b): string
    {
        $snapshot = json_decode((string) $b['vehicle_snapshot'], true);
        return is_array($snapshot) && !empty($snapshot['name']) ? (string) $snapshot['name'] : (string) $b['vehicle_slug'];
    }

    private function text(array $intro, array $rows, string $closing): string
    {
        $width = max(array_map(static fn ($row) => mb_strlen($row[0]), $rows));
        $lines = array_map(static fn ($row) => str_pad($row[0] . ':', $width + 2) . $row[1], $rows);
        return implode("\n\n", $intro) . "\n\n" . implode("\n", $lines) . "\n\n" . $closing . "\n";
    }

    /** @param array{0: string, 1: string}|null $button [label, url] */
    private function html(string $title, array $intro, array $rows, string $closing, ?array $button): string
    {
        $e = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $paragraphs = implode('', array_map(static fn ($p) => '<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#041F70">' . $e($p) . '</p>', $intro));
        $last = count($rows) - 2; // the total row is highlighted
        $table = '';
        foreach ($rows as $i => [$label, $value]) {
            $strong = $i === $last;
            $table .= '<tr><td style="padding:9px 12px;border-top:1px solid #DCE3ED;font-size:13px;color:#3C5A8D;vertical-align:top;width:38%">' . $e($label) . '</td>'
                . '<td style="padding:9px 12px;border-top:1px solid #DCE3ED;font-size:' . ($strong ? '17px;font-weight:700' : '14px;font-weight:600') . ';color:#041F70">' . $e($value) . '</td></tr>';
        }
        $button = $button === null ? '' : '<p style="margin:22px 0 0"><a href="' . $e($button[1]) . '" style="display:inline-block;background:#041F70;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px">' . $e($button[0]) . '</a></p>';
        return '<!DOCTYPE html><html><body style="margin:0;background:#F5F8FD;font-family:Arial,Helvetica,sans-serif">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F8FD;padding:24px 12px"><tr><td align="center">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #DCE3ED">'
            . '<tr><td style="background:#041F70;padding:20px 24px;color:#ffffff"><div style="font-size:11px;letter-spacing:3px;font-weight:700;color:#FCCB03">MAMBO CAR HIRE</div>'
            . '<div style="font-size:22px;font-weight:700;margin-top:6px">' . $e($title) . '</div></td></tr>'
            . '<tr><td style="padding:24px">' . $paragraphs
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:8px;border-bottom:1px solid #DCE3ED">' . $table . '</table>'
            . $button . '<p style="margin:22px 0 0;font-size:14px;color:#3C5A8D">' . $e($closing) . '</p>'
            . '</td></tr></table></td></tr></table></body></html>';
    }

    private function logRow(string $bookingId, string $type): array|false
    {
        try {
            return $this->fetch('SELECT * FROM notification_logs WHERE booking_id = ? AND notification_type = ? ORDER BY created_at LIMIT 1', [$bookingId, $type]);
        } catch (Throwable $e) {
            error_log("[mail] notification_logs is not readable: " . $e->getMessage());
            return false;
        }
    }

    private function createLog(string $bookingId, string $type, string $recipient, string $subject): array|false
    {
        $this->write(
            "INSERT INTO notification_logs (id, booking_id, recipient, notification_type, subject, context, delivery_status, attempts, error_message) VALUES (?, ?, ?, ?, ?, '{}', 'QUEUED', 0, '')",
            [Uuid::v4(), $bookingId, mb_substr($recipient, 0, 254), $type, mb_substr($subject, 0, 200)],
            "booking={$bookingId} email={$type} could not be queued"
        );
        return $this->logRow($bookingId, $type);
    }

    private function failed(string $bookingId, string $type, array|false $log, string $recipient, string $subject, string $error, bool $permanent): string
    {
        $log = $log ?: $this->createLog($bookingId, $type, $recipient, $subject);
        $attempts = (int) ($log['attempts'] ?? 0) + 1;
        $abandon = $permanent || $attempts >= self::MAX_ATTEMPTS;
        // Back-off: 2, 4, 8 ... minutes between attempts.
        $next = $abandon ? null : (new DateTimeImmutable())->modify('+' . (2 ** $attempts) . ' minutes')->format('Y-m-d H:i:s');
        $this->write(
            "UPDATE notification_logs SET delivery_status = ?, attempts = ?, error_message = ?, last_attempt_at = NOW(), next_retry_at = ? WHERE booking_id = ? AND notification_type = ?",
            [$abandon ? 'ABANDONED' : 'FAILED', $attempts, mb_substr($error, 0, 2000), $next, $bookingId, $type],
            "booking={$bookingId} email={$type} failed and could not be recorded: {$error}"
        );
        // The log names the booking and the outcome only, never the address or content.
        error_log("[mail] booking={$bookingId} email={$type} attempt={$attempts} " . ($abandon ? 'abandoned' : 'will retry') . ": {$error}");
        return $abandon ? 'abandoned' : 'failed';
    }

    private function write(string $sql, array $params, string $context): void
    {
        try {
            $this->db->prepare($sql)->execute($params);
        } catch (Throwable $e) {
            error_log("[mail] {$context}: " . $e->getMessage());
        }
    }

    private function fetch(string $sql, array $params): array|false
    {
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetch();
    }
}

<?php

declare(strict_types=1);

namespace Mambo\Notifications;

use DateTimeImmutable;
use Mambo\Config\Env;
use Mambo\Support\Uuid;
use PDO;
use Throwable;

/**
 * The new-booking notice, sent through Resend (see MailerFactory) to the
 * administrator only: booking@mambocarhire.com, or ADMIN_BOOKING_EMAIL when the
 * server .env sets another address. Customers never receive an email from the
 * booking system (no confirmation, voucher, PDF or follow-up).
 *
 * It always runs after the booking is committed, so a mail failure can never
 * undo or duplicate a booking. The email is recorded in notification_logs
 * (QUEUED → SENT, or FAILED with the error and the next retry time, ABANDONED
 * after MAX_ATTEMPTS or a rejected message); failed emails are retried by
 * `php bin/send-pending-emails.php` (run it from cron). A booking whose notice
 * is SENT is never emailed again, and every attempt carries the same Resend
 * Idempotency-Key, so a retry after a lost response does not send a second copy.
 */
final class BookingNotifier
{
    /** kind => notification_logs.notification_type (the same name Django uses). */
    public const TYPES = ['owner' => 'BOOKING_SUBMITTED_OWNER'];
    public const ADMIN_EMAIL = 'booking@mambocarhire.com';
    public const SUBJECT = 'New Booking Received – MAMBO CAR HIRE';
    private const MAX_ATTEMPTS = 8;

    private Mailer $mailer;

    public function __construct(private PDO $db, ?Mailer $mailer = null)
    {
        $this->mailer = $mailer ?? MailerFactory::fromEnv();
    }

    /** The only recipient of booking notices: ADMIN_BOOKING_EMAIL if valid, else booking@mambocarhire.com. */
    public function adminRecipient(): string
    {
        $configured = trim(Env::get('ADMIN_BOOKING_EMAIL'));
        return filter_var($configured, FILTER_VALIDATE_EMAIL) ? $configured : self::ADMIN_EMAIL;
    }

    public function mailer(): Mailer
    {
        return $this->mailer;
    }

    /**
     * Send the admin notice for a newly saved booking. A notice already sent is not sent again.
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
     * Retry admin notices that are due: FAILED ones whose next retry time has
     * passed, and QUEUED ones left behind by an interrupted request. With
     * $includeAbandoned, ABANDONED ones are tried once more. Customer emails
     * queued by older versions (BOOKING_SUBMITTED_GUEST) are never picked up.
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
            $message = $this->buildMessage($bookingId);
        } catch (Throwable $e) {
            return $this->failed($bookingId, $type, $log, '', '', 'Could not build the email: ' . $e->getMessage(), false);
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
            "booking={$bookingId} email={$type} was sent ({$this->mailer->name()} {$messageId}) but could not be recorded"
        );
        return 'sent';
    }

    /** @return array<string, mixed> The admin notice in the Mailer message format. */
    private function buildMessage(string $bookingId): array
    {
        $b = $this->fetch(
            'SELECT b.*, c.full_name, c.email, c.phone, c.nationality FROM bookings b JOIN customers c ON c.id = b.customer_id WHERE b.id = ? LIMIT 1',
            [$bookingId]
        );
        if (!$b) throw new \RuntimeException('The booking no longer exists.');
        $extrasStmt = $this->db->prepare('SELECT service_name, pricing_type, quantity, total_price FROM booking_extras WHERE booking_id = ? ORDER BY service_name');
        $extrasStmt->execute([$bookingId]);
        $extras = $extrasStmt->fetchAll();
        $flight = $this->fetch('SELECT airline_name, flight_number FROM booking_flights WHERE booking_id = ? LIMIT 1', [$bookingId]) ?: [];

        $details = $this->details($b, $extras, $flight);
        $from = [
            'Email' => Env::get('RESEND_FROM_EMAIL') ?: Env::get('MAIL_FROM_EMAIL', self::ADMIN_EMAIL),
            'Name' => Env::get('MAIL_FROM_NAME', 'Mambo Car Hire'),
        ];
        $html = $this->html($details);
        $text = $this->text($details);
        $message = [
            'From' => $from,
            'To' => [['Email' => $this->adminRecipient()]],
            // A fixed subject: nothing the customer typed reaches an email header.
            'Subject' => self::SUBJECT,
            'TextPart' => $text,
            'HTMLPart' => $html,
            'CustomID' => 'booking-' . $b['booking_reference'] . '-owner',
            // Same booking + same content = same key, so Resend never delivers a retry twice.
            'IdempotencyKey' => 'booking-' . $bookingId . '-owner-' . substr(hash('sha256', $html . $text), 0, 16),
        ];
        // "Reply" in the admin's mailbox writes to the customer. The address passed
        // FILTER_VALIDATE_EMAIL at booking time and again here, so it cannot carry a line break.
        if (filter_var((string) $b['email'], FILTER_VALIDATE_EMAIL)) {
            $message['ReplyTo'] = ['Email' => (string) $b['email']];
        }
        return $message;
    }

    /**
     * Everything the email shows, grouped into sections. Rows whose value is
     * empty in the booking record are left out.
     * @return array{ref: string, total: string, submitted: string, status: string, customer: array, sections: list<array{title: string, rows: list<array{0: string, 1: string}>}>, notes: string, whatsapp: string, email: string}
     */
    private function details(array $b, array $extras, array $flight): array
    {
        $currency = (string) ($b['currency'] ?: 'USD');
        $days = (int) $b['rental_days'];
        $plural = static fn (int $n): string => $n . ' day' . ($n === 1 ? '' : 's');
        $when = static fn (string $date, string $time): string => (new DateTimeImmutable($date))->format('D j M Y') . ($time !== '' ? ', ' . substr($time, 0, 5) : '');
        $filled = static fn (array $rows): array => array_values(array_filter($rows, static fn (array $row): bool => trim($row[1]) !== ''));

        $customer = $filled([
            ['Full name', (string) $b['full_name']],
            ['Email', (string) $b['email']],
            ['Phone / WhatsApp', (string) $b['phone']],
            ['Nationality', (string) ($b['nationality'] ?? '')],
        ]);
        $rental = $filled([
            ['Vehicle', $this->vehicleName($b)],
            ['Pickup date', $when((string) $b['pickup_date'], (string) $b['pickup_time'])],
            ['Pickup location', $this->place($b, 'pickup')],
            ['Return date', $when((string) $b['return_date'], (string) $b['return_time'])],
            ['Return location', $this->place($b, 'return')],
            ['Rental duration', $days > 0 ? $plural($days) : ''],
            ['Flight', trim(($flight['airline_name'] ?? '') . ' ' . ($flight['flight_number'] ?? ''))],
        ]);
        $services = [];
        foreach ($extras as $extra) {
            $perDay = str_contains((string) $extra['pricing_type'], 'PER_DAY');
            $services[] = [
                $extra['service_name'] . ' × ' . (int) $extra['quantity'] . ($perDay ? ' × ' . $plural($days) : ''),
                $this->money($extra['total_price'], $currency),
            ];
        }
        $prices = [['Vehicle rental (' . $plural($days) . ' × ' . $this->money($b['daily_rate'], $currency) . ')', $this->money($b['rental_total'], $currency)]];
        if ((float) $b['extras_total'] > 0) $prices[] = ['Additional services', $this->money($b['extras_total'], $currency)];
        $prices[] = ['Pickup delivery', (float) $b['pickup_fee'] > 0 ? $this->money($b['pickup_fee'], $currency) : 'Free'];
        $prices[] = ['Return collection', (float) $b['return_fee'] > 0 ? $this->money($b['return_fee'], $currency) : 'Free'];
        if ((float) $b['tax_amount'] > 0) $prices[] = ['Tax', $this->money($b['tax_amount'], $currency)];

        $payment = $b['payment_status'] === 'PAID' ? 'Paid' : 'Not paid yet' . ($b['payment_method'] === 'ONLINE' ? ' (online payment chosen)' : ' (pay on arrival)');
        $sections = [
            ['title' => 'Customer', 'rows' => $customer],
            ['title' => 'Rental', 'rows' => $rental],
            ['title' => 'Additional services', 'rows' => $services ?: [['None selected', '']]],
            ['title' => 'Price', 'rows' => $prices],
        ];
        return [
            'ref' => (string) $b['booking_reference'],
            'total' => $this->money($b['grand_total'], $currency),
            'currency' => $currency,
            // created_at is stored in East Africa Time (Database sets time_zone +03:00).
            'submitted' => !empty($b['created_at']) ? (new DateTimeImmutable((string) $b['created_at']))->format('D j M Y, H:i') . ' (EAT)' : '',
            'status' => 'Pending confirmation · ' . $payment,
            'sections' => $sections,
            'notes' => trim((string) ($b['customer_notes'] ?? '')),
            'whatsapp' => preg_replace('/\D+/', '', (string) $b['phone']),
            'email' => filter_var((string) $b['email'], FILTER_VALIDATE_EMAIL) ? (string) $b['email'] : '',
            'name' => (string) $b['full_name'],
        ];
    }

    /** "$20" for whole amounts, "$12.50" otherwise (the site shows prices the same way). */
    private function money(mixed $amount, string $currency): string
    {
        $value = (float) $amount;
        $decimals = abs($value - round($value)) < 0.005 ? 0 : 2;
        return ($currency === 'USD' ? '$' : $currency . ' ') . number_format($value, $decimals, '.', ',');
    }

    private function place(array $b, string $leg): string
    {
        $type = (string) $b[$leg . '_type'];
        $address = trim((string) $b[$leg . '_address']);
        $area = trim((string) $b[$leg . '_area']);
        return match ($type) {
            'AIRPORT' => 'Zanzibar Airport',
            'OUTSIDE_ZONE' => implode(' — ', array_filter(['Outside Free Zone', $area, $address], static fn ($v) => $v !== '')),
            default => $address !== '' ? 'Zanzibar Town — ' . $address : 'Zanzibar Town',
        };
    }

    private function vehicleName(array $b): string
    {
        $snapshot = json_decode((string) $b['vehicle_snapshot'], true);
        return is_array($snapshot) && !empty($snapshot['name']) ? (string) $snapshot['name'] : (string) $b['vehicle_slug'];
    }

    private function text(array $d): string
    {
        $lines = ['NEW BOOKING RECEIVED – MAMBO CAR HIRE', '', "Booking reference: {$d['ref']}", "Total: {$d['total']} ({$d['currency']})"];
        if ($d['submitted'] !== '') $lines[] = "Submitted: {$d['submitted']}";
        $lines[] = "Status: {$d['status']}";
        foreach ($d['sections'] as $section) {
            $lines[] = '';
            $lines[] = strtoupper($section['title']);
            foreach ($section['rows'] as [$label, $value]) {
                $lines[] = $value === '' ? "- {$label}" : "- {$label}: {$value}";
            }
            if ($section['title'] === 'Price') $lines[] = "- Total: {$d['total']}";
        }
        if ($d['notes'] !== '') {
            $lines[] = '';
            $lines[] = 'CUSTOMER NOTES';
            $lines[] = $d['notes'];
        }
        $lines[] = '';
        $lines[] = 'Reply to this email to write to the customer.';
        if ($d['whatsapp'] !== '') $lines[] = "WhatsApp: https://wa.me/{$d['whatsapp']}";
        return implode("\n", $lines) . "\n";
    }

    private function html(array $d): string
    {
        $e = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        // Logo colours: navy #041F70, deep blue #071743, royal blue #0237A4, golden yellow #FCCB03.
        $navy = '#041F70';
        $muted = '#4A5F8A';
        $line = '#E1E7F2';

        $sections = '';
        foreach ($d['sections'] as $section) {
            $rows = '';
            foreach ($section['rows'] as [$label, $value]) {
                $rows .= '<tr>'
                    . '<td class="cell lbl" style="padding:9px 0;border-top:1px solid ' . $line . ';font-size:13px;line-height:1.45;color:' . $muted . ';vertical-align:top;width:42%">' . $e($label) . '</td>'
                    . '<td class="cell val" style="padding:9px 0 9px 12px;border-top:1px solid ' . $line . ';font-size:14px;line-height:1.45;font-weight:600;color:' . $navy . ';vertical-align:top;text-align:right">' . nl2br($e($value)) . '</td>'
                    . '</tr>';
            }
            if ($section['title'] === 'Price') {
                $rows .= '<tr><td class="cell lbl" style="padding:12px 0 2px;border-top:2px solid ' . $navy . ';font-size:14px;font-weight:700;color:' . $navy . '">Total (' . $e($d['currency']) . ')</td>'
                    . '<td class="cell val" style="padding:12px 0 2px 12px;border-top:2px solid ' . $navy . ';font-size:20px;font-weight:700;color:' . $navy . ';text-align:right">' . $e($d['total']) . '</td></tr>';
            }
            $sections .= '<tr><td style="padding:22px 28px 0" class="pad">'
                . '<div style="font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#0237A4;padding-bottom:8px;border-bottom:2px solid #FCCB03;display:inline-block">' . $e($section['title']) . '</div>'
                . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:6px">' . $rows . '</table>'
                . '</td></tr>';
        }
        if ($d['notes'] !== '') {
            $sections .= '<tr><td style="padding:22px 28px 0" class="pad">'
                . '<div style="font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:#0237A4;padding-bottom:8px;border-bottom:2px solid #FCCB03;display:inline-block">Customer notes</div>'
                . '<div style="margin-top:12px;padding:12px 14px;background:#F3F6FC;border-radius:10px;font-size:14px;line-height:1.55;color:' . $navy . '">' . nl2br($e($d['notes'])) . '</div>'
                . '</td></tr>';
        }

        $buttons = '';
        if ($d['whatsapp'] !== '') {
            $chat = 'https://wa.me/' . $d['whatsapp'] . '?text=' . rawurlencode("Hello {$d['name']}, this is Mambo Car Hire about your booking {$d['ref']}.");
            $buttons .= '<a href="' . $e($chat) . '" class="btn" style="display:inline-block;margin:0 8px 10px 0;background:#25D366;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 20px;border-radius:999px">WhatsApp the customer</a>';
        }
        if ($d['email'] !== '') {
            $mail = 'mailto:' . $d['email'] . '?subject=' . rawurlencode("Your Mambo Car Hire booking {$d['ref']}");
            $buttons .= '<a href="' . $e($mail) . '" class="btn" style="display:inline-block;margin:0 8px 10px 0;background:' . $navy . ';color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:12px 20px;border-radius:999px">Email the customer</a>';
        }

        $summary = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#F3F6FC;border-radius:12px">'
            . '<tr><td class="col" style="padding:16px 18px;width:50%;vertical-align:top">'
            . '<div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:' . $muted . '">Booking reference</div>'
            . '<div style="font-size:20px;font-weight:700;color:' . $navy . ';margin-top:4px">' . $e($d['ref']) . '</div></td>'
            . '<td class="col" style="padding:16px 18px;width:50%;vertical-align:top;text-align:right">'
            . '<div style="font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:' . $muted . '">Total booking amount</div>'
            . '<div style="font-size:20px;font-weight:700;color:' . $navy . ';margin-top:4px">' . $e($d['total']) . '</div></td></tr></table>';

        $meta = ($d['submitted'] !== '' ? 'Submitted ' . $e($d['submitted']) . '<br>' : '') . $e($d['status']);

        return '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            . '<meta name="color-scheme" content="light"><title>' . $e(self::SUBJECT) . '</title>'
            . '<style>@media only screen and (max-width:540px){.pad{padding-left:18px!important;padding-right:18px!important}'
            . '.col{display:block!important;width:auto!important;text-align:left!important}'
            . '.cell{display:block!important;width:auto!important;text-align:left!important}.lbl{padding-bottom:0!important}.val{padding:2px 0 9px!important;border-top:0!important}'
            . '.btn{display:block!important;text-align:center!important;margin-right:0!important}}</style></head>'
            . '<body style="margin:0;padding:0;background:#EEF2F9;font-family:\'Segoe UI\',Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%">'
            . '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' . $e("{$d['ref']} · {$d['name']} · {$d['total']}") . '</div>'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EEF2F9;padding:28px 10px"><tr><td align="center">'
            . '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid ' . $line . '">'
            . '<tr><td class="pad" style="background:' . $navy . ';background-image:linear-gradient(135deg,#071743,' . $navy . ' 55%,#0237A4);padding:26px 28px 24px;color:#ffffff">'
            . '<div style="font-size:12px;letter-spacing:4px;font-weight:700;color:#FCCB03">MAMBO CAR HIRE</div>'
            . '<div style="font-size:26px;line-height:1.25;font-weight:700;margin-top:10px">New Booking Received</div>'
            . '<div style="font-size:14px;line-height:1.5;margin-top:6px;color:#D6DEEF">A customer has submitted a booking on mambocarhire.com. It is saved and waiting for your confirmation.</div>'
            . '</td></tr>'
            . '<tr><td style="height:4px;background:#FCCB03;font-size:0;line-height:0">&nbsp;</td></tr>'
            . '<tr><td class="pad" style="padding:24px 28px 0">' . $summary
            . '<div style="margin-top:12px;font-size:13px;line-height:1.55;color:' . $muted . '">' . $meta . '</div></td></tr>'
            . $sections
            . ($buttons !== '' ? '<tr><td class="pad" style="padding:24px 28px 0">' . $buttons . '</td></tr>' : '')
            . '<tr><td class="pad" style="padding:18px 28px 26px;font-size:13px;line-height:1.55;color:' . $muted . '">Reply to this email to write to the customer directly.</td></tr>'
            . '</table>'
            . '<div style="max-width:620px;padding:16px 8px 0;font-size:12px;line-height:1.5;color:#7A89A8">Booking notification from the Mambo Car Hire booking system. Only the administrator receives this email; the customer is not sent a copy.</div>'
            . '</td></tr></table></body></html>';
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
        // The log names the booking and the outcome only, never the address, content or API key.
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

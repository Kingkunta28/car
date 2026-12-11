<?php

declare(strict_types=1);

// Production health check for the API. Run it on the server from cPanel → Terminal:
//
//   cd ~/mambo-api && php bin/diagnose.php
//
// It prints which settings are present (never their values), whether MySQL
// accepts the connection, whether every table and column the API uses exists,
// and the last lines of the API error log. It changes nothing.

use Mambo\Config\Env;
use Mambo\Database;

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}

$app = require dirname(__DIR__) . '/bootstrap.php';
$problems = 0;
$line = static function (bool $ok, string $label, string $detail = '') use (&$problems): void {
    if (!$ok) $problems++;
    fwrite(STDOUT, ($ok ? '  OK    ' : '  FAIL  ') . $label . ($detail !== '' ? " — {$detail}" : '') . "\n");
};

fwrite(STDOUT, 'PHP ' . PHP_VERSION . ' (' . PHP_SAPI . ")\n\nConfiguration\n");
$envFile = BASE_PATH . '/.env';
$line(is_file($envFile), '.env file', $envFile);
foreach (['DB_HOST', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD'] as $key) {
    $line(Env::get($key) !== '', $key . ' is set');
}
foreach (['curl', 'json', 'mbstring', 'openssl', 'pdo_mysql', 'fileinfo'] as $extension) {
    $line(extension_loaded($extension), "PHP extension {$extension}");
}
$logDir = BASE_PATH . '/storage/logs';
$line(is_dir($logDir) && is_writable($logDir), 'storage/logs is writable', $logDir);
$line(Env::get('RESEND_API_KEY') !== '', 'RESEND_API_KEY is set (booking emails)');

fwrite(STDOUT, "\nDatabase\n");
try {
    $db = Database::connect();
    $line(true, 'connected to ' . Env::get('DB_DATABASE') . ' on ' . Env::get('DB_HOST', 'localhost'));
} catch (Throwable $e) {
    $line(false, 'connection', $e->getMessage());
    if ($e instanceof Mambo\DatabaseUnavailable) {
        fwrite(STDOUT, "        reason: {$e->reason}\n        fix:    {$e->hint()}\n");
    }
    $db = null;
}

if ($db) {
    // Every table and column the public API reads or writes.
    $required = [
        'site_settings' => ['business_name', 'tagline', 'business_email', 'business_phone', 'whatsapp_number', 'business_address', 'owner_notification_email', 'currency', 'tax_rate', 'tax_label', 'payment_instructions'],
        'extra_services' => ['code', 'name', 'description', 'price', 'pricing_type', 'max_quantity', 'bulk_min_quantity', 'bulk_unit_price', 'requires_documents', 'is_active', 'display_order'],
        'customers' => ['id', 'full_name', 'email', 'phone', 'nationality'],
        'bookings' => ['id', 'submission_key', 'booking_reference', 'customer_id', 'vehicle_slug', 'vehicle_snapshot', 'pickup_at', 'return_at', 'blocked_until', 'extras_total', 'grand_total', 'pricing_breakdown', 'hold_expires_at', 'customer_notes'],
        'booking_extras' => ['booking_id', 'extra_service_id', 'code', 'service_name', 'pricing_type', 'quantity', 'unit_price', 'total_price'],
        'booking_flights' => ['booking_id', 'airline_name', 'flight_number', 'arrival_date', 'arrival_time', 'arrival_airport', 'notes'],
        'booking_status_history' => ['booking_id', 'status_field', 'previous_status', 'new_status', 'notes'],
        'booking_access_tokens' => ['booking_id', 'token_hash', 'purpose', 'expires_at'],
        'invoices' => ['invoice_number', 'booking_id', 'current_booking_id', 'issue_date', 'subtotal', 'snapshot'],
        'invoice_items' => ['invoice_id', 'description', 'quantity', 'unit_price', 'total_price', 'sort_order'],
        'sequences' => ['sequence_key', 'last_value'],
        'notification_logs' => ['booking_id', 'recipient', 'notification_type', 'delivery_status', 'attempts', 'next_retry_at', 'provider_message_id'],
        'testimonials' => ['customer_name', 'quote', 'is_published'],
        'contact_messages' => ['name', 'email', 'message'],
        'admin_users' => ['email', 'password_hash', 'is_active', 'dashboard_access'],
    ];
    $stmt = $db->prepare('SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?');
    foreach ($required as $table => $columns) {
        $stmt->execute([$table]);
        $present = $stmt->fetchAll(PDO::FETCH_COLUMN);
        if (!$present) {
            $line(false, "table {$table}", 'missing (load database/schema.sql)');
            continue;
        }
        $missing = array_diff($columns, $present);
        $line(!$missing, "table {$table}", $missing ? 'missing columns: ' . implode(', ', $missing) : '');
    }
    $row = $db->query('SELECT COUNT(*) FROM site_settings WHERE id = 1')->fetchColumn();
    $line((int) $row === 1, 'site_settings row 1 exists');
    $active = $db->query('SELECT COUNT(*) FROM extra_services WHERE is_active = 1')->fetchColumn();
    $line((int) $active > 0, 'active extra services', (string) $active);
}

fwrite(STDOUT, "\nLast lines of the API error log\n");
$log = (string) ini_get('error_log');
if ($log !== '' && is_file($log)) {
    $lines = array_slice(file($log, FILE_IGNORE_NEW_LINES) ?: [], -15);
    foreach ($lines as $entry) fwrite(STDOUT, '  ' . mb_substr($entry, 0, 400) . "\n");
    fwrite(STDOUT, "  ({$log})\n");
} else {
    fwrite(STDOUT, "  (no log file yet at " . ($log ?: 'storage/logs/php-error.log') . ")\n");
}

fwrite(STDOUT, "\n" . ($problems === 0 ? 'No problems found.' : "{$problems} problem(s) found.") . "\n");
exit($problems === 0 ? 0 : 1);

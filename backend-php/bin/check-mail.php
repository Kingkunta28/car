<?php

declare(strict_types=1);

// Checks the booking email set-up by sending one test email. Prints which
// provider, sender and admin address are used, never the API key.
//
//   php bin/check-mail.php                    test email to the admin address (ADMIN_BOOKING_EMAIL)
//   php bin/check-mail.php --to=you@example.com

use Mambo\Config\Env;
use Mambo\Notifications\BookingNotifier;
use Mambo\Notifications\MailDeliveryException;

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}

$app = require dirname(__DIR__) . '/bootstrap.php';
$notifier = new BookingNotifier(Mambo\Database::connect());
$mailer = $notifier->mailer();
$from = Env::get('RESEND_FROM_EMAIL') ?: Env::get('MAIL_FROM_EMAIL', 'booking@mambocarhire.com');
$admin = $notifier->adminRecipient();
$options = getopt('', ['to:']);
$to = trim((string) ($options['to'] ?? $admin));

fwrite(STDOUT, "Provider:      {$mailer->name()}" . ($mailer->isConfigured() ? '' : ' (NOT configured: set RESEND_API_KEY)') . "\n");
fwrite(STDOUT, "Sender:        {$from}\n");
fwrite(STDOUT, 'Admin address: ' . ($admin !== '' ? $admin : '(none: set ADMIN_BOOKING_EMAIL)') . "\n");
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "No valid address to send the test to. Use --to=you@example.com\n");
    exit(2);
}

try {
    $id = $mailer->send([
        'From' => ['Email' => $from, 'Name' => Env::get('MAIL_FROM_NAME', 'Mambo Car Hire')],
        'To' => [['Email' => $to]],
        'Subject' => 'TEST – Mambo Car Hire booking email check',
        'TextPart' => "This is a test from the Mambo Car Hire booking system. If you can read it, booking emails work.\n",
        'HTMLPart' => '<p>This is a test from the Mambo Car Hire booking system. If you can read it, booking emails work.</p>',
        'CustomID' => 'check-mail',
    ]);
    fwrite(STDOUT, "Sent to {$to}. Message id: {$id}\n");
    exit(0);
} catch (MailDeliveryException $e) {
    fwrite(STDERR, 'Not sent: ' . $e->getMessage() . "\n");
    exit(1);
}

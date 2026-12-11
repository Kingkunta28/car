<?php

declare(strict_types=1);

// Retries new-booking notices to the administrator (sent through Resend) that
// were not accepted. Customers are never emailed. Each notice is recorded in
// notification_logs; FAILED ones carry the error and their next retry time.
//
//   php bin/send-pending-emails.php            emails whose retry is due
//   php bin/send-pending-emails.php --all      also ABANDONED emails
//   php bin/send-pending-emails.php --booking=<booking id>   send the admin notice for one booking now (never twice)
//
// cPanel → Cron Jobs, every 5 minutes:
//   */5 * * * * /usr/local/bin/php /home/<user>/<api folder>/bin/send-pending-emails.php

use Mambo\Notifications\BookingNotifier;

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}

$app = require dirname(__DIR__) . '/bootstrap.php';
$notifier = new BookingNotifier(Mambo\Database::connect());

$options = getopt('', ['all', 'booking:']);
if (isset($options['booking'])) {
    $results = $notifier->bookingCreated((string) $options['booking']);
    foreach ($results as $kind => $result) {
        fwrite(STDOUT, "{$kind}: {$result}\n");
    }
    exit(array_intersect(['failed', 'abandoned'], $results) ? 1 : 0);
}

$summary = $notifier->retryDue(isset($options['all']));
fwrite(STDOUT, sprintf("sent %d, failed (will retry) %d, abandoned %d, skipped %d\n",
    $summary['sent'], $summary['failed'], $summary['abandoned'], $summary['skipped']));
exit($summary['failed'] + $summary['abandoned'] > 0 ? 1 : 0);

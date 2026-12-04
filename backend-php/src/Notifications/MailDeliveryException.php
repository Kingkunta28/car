<?php

declare(strict_types=1);

namespace Mambo\Notifications;

/** An email that was not accepted for delivery. The code is the provider's HTTP status (0 = unreachable). */
final class MailDeliveryException extends \RuntimeException
{
    /** A rejected address or message fails the same way on every retry. */
    public function isPermanent(): bool
    {
        $status = $this->getCode();
        return $status >= 400 && $status < 500 && !in_array($status, [401, 403, 408, 429], true);
    }
}

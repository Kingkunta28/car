<?php

declare(strict_types=1);

namespace Mambo\Notifications;

/**
 * Sends one booking email. The message uses these keys: From {Email, Name},
 * To [{Email, Name?}], Subject, TextPart, HTMLPart, optional ReplyTo {Email, Name?},
 * CustomID and IdempotencyKey (Resend only). Each provider converts it to its own API format.
 */
interface Mailer
{
    public function isConfigured(): bool;

    /** Provider name for logs, e.g. "Resend". */
    public function name(): string;

    /**
     * @param array<string, mixed> $message
     * @return string The provider's message id.
     * @throws MailDeliveryException When the provider is unreachable or does not accept the message.
     */
    public function send(array $message): string;
}

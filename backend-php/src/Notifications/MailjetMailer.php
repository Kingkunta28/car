<?php

declare(strict_types=1);

namespace Mambo\Notifications;

use Mambo\Config\Env;

/**
 * Sends one message through the Mailjet Send API v3.1 with the keys from the
 * server's .env (MAILJET_API_KEY / MAILJET_SECRET_KEY). Keys never leave the
 * server. A message counts as sent only when Mailjet answers "success".
 */
final class MailjetMailer implements Mailer
{
    public function __construct(
        private string $apiKey,
        private string $secretKey,
        private string $endpoint = 'https://api.mailjet.com/v3.1/send',
        private int $timeoutSeconds = 20,
    ) {}

    public static function fromEnv(): self
    {
        return new self(
            Env::get('MAILJET_API_KEY'),
            Env::get('MAILJET_SECRET_KEY'),
            Env::get('MAILJET_API_URL', 'https://api.mailjet.com/v3.1/send'),
        );
    }

    public function isConfigured(): bool
    {
        return $this->apiKey !== '' && $this->secretKey !== '';
    }

    public function name(): string
    {
        return 'Mailjet';
    }

    /**
     * @param array<string, mixed> $message One entry of the v3.1 "Messages" array.
     * @return string Mailjet's message id.
     * @throws MailDeliveryException When Mailjet is unreachable or does not accept the message.
     */
    public function send(array $message): string
    {
        if (!$this->isConfigured()) {
            throw new MailDeliveryException('Mailjet is not configured: set MAILJET_API_KEY and MAILJET_SECRET_KEY.');
        }
        $body = json_encode(['Messages' => [$message]], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
        $curl = curl_init($this->endpoint);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json'],
            CURLOPT_USERPWD => $this->apiKey . ':' . $this->secretKey,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => $this->timeoutSeconds,
        ]);
        $raw = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $transportError = $raw === false ? curl_error($curl) : '';
        curl_close($curl);

        if ($raw === false) {
            throw new MailDeliveryException("Mailjet could not be reached: {$transportError}", 0);
        }
        $data = json_decode((string) $raw, true);
        $result = is_array($data) ? ($data['Messages'][0] ?? null) : null;
        if ($status === 200 && is_array($result) && ($result['Status'] ?? '') === 'success') {
            return (string) ($result['To'][0]['MessageID'] ?? '');
        }
        $reason = is_array($result) && isset($result['Errors'][0]['ErrorMessage'])
            ? (string) $result['Errors'][0]['ErrorMessage']
            : (is_array($data) ? (string) ($data['ErrorMessage'] ?? 'Unexpected response') : 'Unexpected response');
        throw new MailDeliveryException("Mailjet did not accept the message (HTTP {$status}): {$reason}", $status);
    }
}

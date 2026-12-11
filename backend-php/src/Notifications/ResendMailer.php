<?php

declare(strict_types=1);

namespace Mambo\Notifications;

use Mambo\Config\Env;

/**
 * Sends one message through the Resend API (POST https://api.resend.com/emails)
 * with RESEND_API_KEY from the server's .env. The key is only ever sent to
 * Resend, never to the browser, and never written to a log. A message counts
 * as sent only when Resend answers with a message id.
 */
final class ResendMailer implements Mailer
{
    public const API_URL = 'https://api.resend.com/emails';

    public function __construct(
        private string $apiKey,
        private string $endpoint = self::API_URL,
        private int $timeoutSeconds = 20,
    ) {}

    public static function fromEnv(): self
    {
        return new self(
            trim(Env::get('RESEND_API_KEY')),
            trim(Env::get('RESEND_API_URL', self::API_URL)) ?: self::API_URL,
            max(5, (int) Env::get('RESEND_TIMEOUT', '20')),
        );
    }

    public function isConfigured(): bool
    {
        return $this->apiKey !== '';
    }

    public function name(): string
    {
        return 'Resend';
    }

    public function send(array $message): string
    {
        if (!$this->isConfigured()) {
            throw new MailDeliveryException('Resend is not configured: set RESEND_API_KEY in the server .env.');
        }
        // The key may only travel to Resend itself (or to a local test server).
        if ($this->endpoint !== self::API_URL && !preg_match('#^http://127\.0\.0\.1:\d+/#', $this->endpoint)) {
            throw new MailDeliveryException('RESEND_API_URL must be ' . self::API_URL . '.', 400);
        }

        $payload = [
            'from' => self::address($message['From'] ?? []),
            'to' => array_values(array_map(static fn (array $to): string => (string) $to['Email'], $message['To'] ?? [])),
            // No line break or control character may reach the header, whatever
            // the subject holds.
            'subject' => trim((string) preg_replace('/[\x00-\x1F\x7F]+/u', ' ', (string) ($message['Subject'] ?? ''))),
            'html' => (string) ($message['HTMLPart'] ?? ''),
            'text' => (string) ($message['TextPart'] ?? ''),
        ];
        if (!empty($message['ReplyTo']['Email'])) {
            $payload['reply_to'] = (string) $message['ReplyTo']['Email'];
        }
        if (!empty($message['CustomID'])) {
            // Tags allow only letters, numbers, "_" and "-".
            $payload['tags'] = [['name' => 'notification', 'value' => preg_replace('/[^A-Za-z0-9_-]/', '_', (string) $message['CustomID'])]];
        }

        $headers = [
            'Authorization: Bearer ' . $this->apiKey,
            'Content-Type: application/json',
            'Accept: application/json',
            'User-Agent: mambo-car-hire-api',
        ];
        $idempotencyKey = (string) preg_replace('/[^A-Za-z0-9_.:-]/', '', (string) ($message['IdempotencyKey'] ?? ''));
        if ($idempotencyKey !== '') {
            // Resend keeps the key for 24 hours: a repeat with the same key and
            // payload returns the first result without sending the email again.
            $headers[] = 'Idempotency-Key: ' . substr($idempotencyKey, 0, 256);
        }

        $curl = curl_init($this->endpoint);
        curl_setopt_array($curl, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($payload, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT => $this->timeoutSeconds,
        ]);
        $raw = curl_exec($curl);
        $status = (int) curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        $transportError = $raw === false ? curl_error($curl) : '';
        curl_close($curl);

        if ($raw === false) {
            throw new MailDeliveryException("Resend could not be reached: {$transportError}", 0);
        }
        $data = json_decode((string) $raw, true);
        if ($status >= 200 && $status < 300 && is_array($data) && !empty($data['id'])) {
            return (string) $data['id'];
        }
        $reason = is_array($data) ? trim(($data['name'] ?? '') . ': ' . ($data['message'] ?? ''), ': ') : '';
        throw new MailDeliveryException('Resend did not accept the message (HTTP ' . $status . '): ' . ($reason !== '' ? $reason : 'unexpected response'), $status);
    }

    /** "Name <email>", or just the address. */
    private static function address(array $from): string
    {
        $email = (string) ($from['Email'] ?? '');
        $name = trim((string) preg_replace('/[\x00-\x1F\x7F"<>]+/u', '', (string) ($from['Name'] ?? '')));
        return $name !== '' ? "{$name} <{$email}>" : $email;
    }
}

<?php

declare(strict_types=1);

namespace Mambo\Http;

final class Response
{
    /** @param array<string, string> $headers */
    public function __construct(
        private mixed $body = null,
        private int $status = 200,
        private array $headers = [],
    ) {}

    public static function json(mixed $body, int $status = 200): self
    {
        return new self($body, $status, ['Content-Type' => 'application/json; charset=utf-8']);
    }

    public static function noContent(): self
    {
        return new self(null, 204);
    }

    /** @param array<string, string> $headers */
    public static function binary(string $body, string $contentType, array $headers = []): self
    {
        return new self($body, 200, array_merge(['Content-Type' => $contentType], $headers));
    }

    public static function error(string $code, string $message, int $status, mixed $details = null): self
    {
        $error = ['code' => $code, 'message' => $message];
        if ($details !== null) {
            $error['details'] = $details;
        }
        return self::json(['error' => $error], $status);
    }

    public function send(): never
    {
        http_response_code($this->status);
        foreach ($this->headers as $name => $value) {
            header($name . ': ' . $value);
        }
        if ($this->body !== null) {
            echo isset($this->headers['Content-Type']) && str_starts_with($this->headers['Content-Type'], 'application/json')
                ? json_encode($this->body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR)
                : (string) $this->body;
        }
        exit;
    }
}

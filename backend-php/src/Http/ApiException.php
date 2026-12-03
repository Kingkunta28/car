<?php

declare(strict_types=1);

namespace Mambo\Http;

use RuntimeException;

final class ApiException extends RuntimeException
{
    public function __construct(
        public string $errorCode,
        string $message,
        public int $status = 400,
        public mixed $details = null,
    ) {
        parent::__construct($message);
    }
}

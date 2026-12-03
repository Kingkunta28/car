<?php

declare(strict_types=1);

// Router for PHP's built-in development server. Existing public files are
// served directly; every API request is handled by the front controller.
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$publicFile = __DIR__ . '/public/' . ltrim($path, '/');

if ($path !== '/' && is_file($publicFile)) {
    return false;
}

require __DIR__ . '/public/index.php';

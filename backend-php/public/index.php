<?php

declare(strict_types=1);

use Mambo\Config\Env;
use Mambo\Database;
use Mambo\DatabaseUnavailable;
use Mambo\Http\ApiException;
use Mambo\Http\Request;
use Mambo\Http\Response;

// Order matters: CORS headers and the OPTIONS preflight are handled before
// anything that can fail (database, session, routes), so a browser always gets
// a readable JSON error with CORS headers instead of an empty "500 + CORS error".

$app = require dirname(__DIR__) . '/bootstrap.php';
$router = $app['router'];

// The website's own origin is always allowed; CORS_ALLOWED_ORIGINS may add more
// (comma-separated, exact origins only, never "*").
$allowedOrigins = array_values(array_unique(array_filter(array_map('trim', array_merge(
    ['https://mambocarhire.com', 'https://www.mambocarhire.com'],
    explode(',', Env::get('CORS_ALLOWED_ORIGINS'))
)), static fn (string $o): bool => $o !== '' && $o !== '*')));
$origin = $_SERVER['HTTP_ORIGIN'] ?? null;
if (is_string($origin) && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
}
header('Vary: Origin');
header('Access-Control-Allow-Headers: Accept, Content-Type, X-CSRFToken, X-Booking-Reference, X-Booking-Token');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Max-Age: 600');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');
// api.mambocarhire.com is machine-to-machine JSON. Its URLs appear in the
// website's JavaScript, so tell search engines never to index them. (This is
// a header, not a robots.txt block, so crawlers can actually see it.)
header('X-Robots-Tag: noindex, nofollow');

if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

try {
    $request = Request::capture();

    try {
        $db = Database::connect();
    } catch (Throwable $e) {
        // The full message and the fix go to the private log. The browser gets a
        // short reason code (e.g. "access_denied") that names no host, user or password.
        $reason = $e instanceof DatabaseUnavailable ? $e->reason : 'unknown';
        error_log("[api] database unavailable ({$reason}): " . $e->getMessage() . ($e instanceof DatabaseUnavailable ? ' | Fix: ' . $e->hint() : ''));
        Response::error('service_unavailable', 'The booking service is temporarily unavailable. Please try again in a few minutes or contact us on WhatsApp.', 503, ['reason' => $reason])->send();
    }

    require dirname(__DIR__) . '/routes/api.php';

    $forwardedProto = strtolower($request->header('X-Forwarded-Proto') ?? '');
    $secure = $forwardedProto === 'https'
        || (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off')
        || (int) ($_SERVER['SERVER_PORT'] ?? 0) === 443;
    $sessionDomain = Env::get('SESSION_DOMAIN', '');
    $requestHost = strtolower(preg_replace('/:\d+$/', '', $request->header('Host') ?? '') ?? '');
    $cookieHost = strtolower(ltrim($sessionDomain, '.'));
    if ($cookieHost !== '' && $requestHost !== $cookieHost && !str_ends_with($requestHost, '.' . $cookieHost)) {
        // A production .env may also be used for local development. Do not emit a
        // foreign Domain attribute because browsers will reject that cookie.
        $sessionDomain = '';
    }
    session_name('mambo_session');
    session_set_cookie_params([
        'lifetime' => 0,
        'path' => '/',
        'domain' => $sessionDomain,
        'secure' => $secure,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();

    $response = $router->dispatch($request, $db);
} catch (ApiException $e) {
    $response = Response::error($e->errorCode, $e->getMessage(), $e->status, $e->details);
} catch (Throwable $e) {
    error_log('[api] ' . $e::class . ': ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine() . "\n" . $e->getTraceAsString());
    $message = Env::bool('APP_DEBUG') ? $e->getMessage() : 'An unexpected server error occurred.';
    $response = Response::error('server_error', $message, 500);
}

$response->send();

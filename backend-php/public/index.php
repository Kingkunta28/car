<?php

declare(strict_types=1);

use Mambo\Config\Env;
use Mambo\Http\ApiException;
use Mambo\Http\Request;
use Mambo\Http\Response;

$app = require dirname(__DIR__) . '/bootstrap.php';
$router = $app['router'];
$db = $app['db'];

require dirname(__DIR__) . '/routes/api.php';

$request = Request::capture();
$origin = $request->header('Origin');
$allowedOrigins = array_filter(array_map('trim', explode(',', Env::get(
    'CORS_ALLOWED_ORIGINS',
    Env::get('FRONTEND_URL', 'https://www.mambocarhire.com') . ',https://mambocarhire.com'
))));

if ($origin !== null && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Access-Control-Allow-Credentials: true');
    header('Vary: Origin');
}
header('Access-Control-Allow-Headers: Accept, Content-Type, X-CSRFToken, X-Booking-Reference, X-Booking-Token');
header('Access-Control-Allow-Methods: GET, POST, PATCH, DELETE, OPTIONS');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');

if ($request->method === 'OPTIONS') {
    http_response_code(204);
    exit;
}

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

try {
    $response = $router->dispatch($request, $db);
} catch (ApiException $e) {
    $response = Response::error($e->errorCode, $e->getMessage(), $e->status, $e->details);
} catch (Throwable $e) {
    error_log((string) $e);
    $message = Env::bool('APP_DEBUG') ? $e->getMessage() : 'An unexpected server error occurred.';
    $response = Response::error('server_error', $message, 500);
}

$response->send();

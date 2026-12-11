<?php

declare(strict_types=1);

use Mambo\Config\Env;
use Mambo\Http\Router;

define('BASE_PATH', __DIR__);

// PHP errors are logged to storage/logs/php-error.log (outside the public web
// root), never shown to visitors. Without this, cPanel writes an "error_log"
// file next to index.php, inside the public folder.
$logDir = BASE_PATH . '/storage/logs';
if (is_dir($logDir) && is_writable($logDir)) {
    ini_set('error_log', $logDir . '/php-error.log');
}
ini_set('log_errors', '1');
ini_set('display_errors', '0');
// Stack traces never carry function arguments (the database password is one).
ini_set('zend.exception_ignore_args', '1');

spl_autoload_register(static function (string $class): void {
    $prefix = 'Mambo\\';
    if (!str_starts_with($class, $prefix)) {
        return;
    }
    $relative = substr($class, strlen($prefix));
    $path = BASE_PATH . '/src/' . str_replace('\\', '/', $relative) . '.php';
    if (is_file($path)) {
        require $path;
    }
});

if (PHP_SAPI !== 'cli') {
    // A fatal error (parse error, missing class, memory limit ...) would otherwise
    // end the request as an empty "500 text/html" without CORS headers.
    register_shutdown_function(static function (): void {
        $error = error_get_last();
        if ($error === null || !in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR, E_USER_ERROR], true)) {
            return;
        }
        error_log(sprintf('[api] fatal: %s in %s:%d', $error['message'], $error['file'], $error['line']));
        if (headers_sent()) {
            return;
        }
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        if (in_array($origin, ['https://mambocarhire.com', 'https://www.mambocarhire.com'], true)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Allow-Credentials: true');
            header('Vary: Origin');
        }
        echo '{"error":{"code":"server_error","message":"An unexpected server error occurred."}}';
    });
}

$envFile = BASE_PATH . '/.env';
if (is_file($envFile)) {
    Env::load($envFile);
} else {
    error_log("[api] configuration file not found: {$envFile} (copy .env.example to .env and fill in the database settings)");
}
if (Env::bool('APP_DEBUG') && PHP_SAPI === 'cli') {
    ini_set('display_errors', '1');
}
date_default_timezone_set(Env::get('APP_TIMEZONE', 'Africa/Dar_es_Salaam'));

// The database is connected on demand (Mambo\Database::connect()), so the
// OPTIONS preflight and the CORS headers never depend on MySQL being reachable.
return [
    'router' => new Router(),
];

<?php

declare(strict_types=1);

use Mambo\Config\Env;
use Mambo\Database;
use Mambo\Http\Router;

define('BASE_PATH', __DIR__);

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

Env::load(BASE_PATH . '/.env');
if (!Env::bool('APP_DEBUG')) {
    // Never print PHP errors to visitors: a stack trace can carry the database
    // password or other settings. Errors still go to the server's error log.
    ini_set('display_errors', '0');
    ini_set('zend.exception_ignore_args', '1');
}
date_default_timezone_set(Env::get('APP_TIMEZONE', 'Africa/Dar_es_Salaam'));

return [
    'db' => Database::connect(),
    'router' => new Router(),
];


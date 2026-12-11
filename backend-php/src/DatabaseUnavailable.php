<?php

declare(strict_types=1);

namespace Mambo;

use RuntimeException;
use Throwable;

/**
 * MySQL could not be reached. $reason is a short public code (safe to return
 * to the browser); $hint says how to fix it and goes to the private log only.
 */
final class DatabaseUnavailable extends RuntimeException
{
    public const HINTS = [
        'not_configured' => 'The .env file is missing or DB_DATABASE is empty. Create /home/<user>/mambo-api/.env from .env.example with the DB_* values from cPanel → MySQL Databases.',
        'unsupported_database' => 'This API uses MySQL (cPanel → MySQL Databases). DB_HOST / DATABASE_URL points at PostgreSQL (e.g. Neon), which it cannot use.',
        'driver_missing' => 'The pdo_mysql PHP extension is off. Enable it in cPanel → Select PHP Version → Extensions.',
        'access_denied' => 'MySQL rejected DB_USERNAME / DB_PASSWORD. Reset the user password in cPanel → MySQL Databases and copy it into .env.',
        'no_privileges' => 'The MySQL user has no rights on DB_DATABASE. In cPanel → MySQL Databases → "Add User To Database", grant ALL PRIVILEGES.',
        'unknown_database' => 'DB_DATABASE does not exist. Use the full cPanel name including the account prefix, e.g. mambocar_mambo.',
        'too_many_connections' => 'MySQL refused the connection: the hosting connection limit (max_user_connections) is reached. Ask the host or wait.',
        'connection_failed' => 'MySQL did not answer at DB_HOST:DB_PORT. On cPanel use DB_HOST=localhost and DB_PORT=3306; check that MySQL is running.',
        'unknown' => 'See the error message.',
    ];

    public function __construct(public readonly string $reason, string $message, ?Throwable $previous = null)
    {
        parent::__construct($message, 0, $previous);
    }

    public function hint(): string
    {
        return self::HINTS[$this->reason] ?? self::HINTS['unknown'];
    }
}

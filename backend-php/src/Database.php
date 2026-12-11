<?php

declare(strict_types=1);

namespace Mambo;

use Mambo\Config\Env;
use PDO;
use PDOException;

final class Database
{
    /** MySQL error numbers => DatabaseUnavailable reason. */
    private const REASONS = [
        1044 => 'no_privileges', 1045 => 'access_denied', 1049 => 'unknown_database',
        1040 => 'too_many_connections', 1203 => 'too_many_connections',
        2002 => 'connection_failed', 2003 => 'connection_failed', 2005 => 'connection_failed', 2006 => 'connection_failed', 2013 => 'connection_failed',
    ];

    /** @throws DatabaseUnavailable */
    public static function connect(): PDO
    {
        $host = Env::get('DB_HOST', 'localhost');
        $port = Env::get('DB_PORT', '3306');
        $database = Env::get('DB_DATABASE');
        $envFile = BASE_PATH . '/.env';
        if (preg_match('/neon\.tech|postgres/i', $host . ' ' . Env::get('DB_CONNECTION')) || ($database === '' && str_starts_with(Env::get('DATABASE_URL'), 'postgres'))) {
            throw new DatabaseUnavailable('unsupported_database', 'The database settings point at PostgreSQL; this API needs the cPanel MySQL database.');
        }
        if ($database === '') {
            throw new DatabaseUnavailable('not_configured', 'DB_DATABASE is not configured: ' . (is_file($envFile) ? 'set it in ' : 'the configuration file is missing: ') . $envFile);
        }
        if (!extension_loaded('pdo_mysql')) {
            throw new DatabaseUnavailable('driver_missing', 'The pdo_mysql PHP extension is not loaded.');
        }
        $dsn = "mysql:host={$host};port={$port};dbname={$database};charset=utf8mb4";
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_TIMEOUT => 5,
            PDO::MYSQL_ATTR_INIT_COMMAND => "SET time_zone = '+03:00', sql_mode = 'STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'",
        ];
        for ($attempt = 1; ; $attempt++) {
            try {
                return new PDO($dsn, Env::get('DB_USERNAME'), Env::get('DB_PASSWORD'), $options);
            } catch (PDOException $e) {
                // "SQLSTATE[HY000] [1045] Access denied ..." — the MySQL error number is in brackets.
                $number = preg_match('/\[(\d{4})\]/', $e->getMessage(), $m) ? (int) $m[1] : 0;
                $reason = self::REASONS[$number] ?? 'unknown';
                // A busy server or a full connection pool often clears within a moment: try once more.
                if ($attempt === 1 && in_array($reason, ['too_many_connections', 'connection_failed'], true)) {
                    usleep(300000);
                    continue;
                }
                // The PDO message names the user and host, never the password.
                throw new DatabaseUnavailable($reason, 'Database connection failed: ' . $e->getMessage(), $e);
            }
        }
    }
}

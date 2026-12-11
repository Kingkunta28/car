<?php

declare(strict_types=1);

use Mambo\Support\Uuid;

$app = require dirname(__DIR__) . '/bootstrap.php';
$db = Mambo\Database::connect();

if (PHP_SAPI !== 'cli') {
    exit("CLI only.\n");
}

$email = strtolower(trim((string) readline('Admin email: ')));
$name = trim((string) readline('Full name: '));
fwrite(STDOUT, 'Password: ');
if (strncasecmp(PHP_OS, 'WIN', 3) !== 0) system('stty -echo');
$password = trim((string) fgets(STDIN));
if (strncasecmp(PHP_OS, 'WIN', 3) !== 0) system('stty echo');
fwrite(STDOUT, PHP_EOL);

if (!filter_var($email, FILTER_VALIDATE_EMAIL) || $name === '' || strlen($password) < 12) {
    exit("A valid email, name, and password of at least 12 characters are required.\n");
}

$stmt = $db->prepare('INSERT INTO admin_users (id, email, full_name, password_hash, role, is_active, dashboard_access) VALUES (?, ?, ?, ?, \'ADMIN\', 1, 1)');
$stmt->execute([Uuid::v4(), $email, $name, password_hash($password, PASSWORD_DEFAULT)]);
fwrite(STDOUT, "Administrator created.\n");


<?php

declare(strict_types=1);

use Mambo\Config\Env;
use Mambo\Bookings\PricingService;
use Mambo\Bookings\BookingService;
use Mambo\Bookings\GuestBookingService;
use Mambo\Documents\DocumentService;
use Mambo\Http\ApiException;
use Mambo\Http\Request;
use Mambo\Http\Response;
use Mambo\Notifications\BookingNotifier;

$router->get('/api/v1/health', static function (Request $request, \PDO $db): Response {
    $db->query('SELECT 1');
    return Response::json(['status' => 'ok']);
});

$router->get('/api/v1/admin/auth/csrf', static function (): Response {
    $_SESSION['csrf_token'] ??= bin2hex(random_bytes(32));
    return Response::json(['csrfToken' => $_SESSION['csrf_token']]);
});

$router->post('/api/v1/admin/auth/login', static function (Request $request, \PDO $db): Response {
    $token = $request->header('X-CSRFToken');
    if (!isset($_SESSION['csrf_token']) || !is_string($token) || !hash_equals($_SESSION['csrf_token'], $token)) {
        throw new ApiException('csrf_failed', 'CSRF verification failed.', 403);
    }
    $email = strtolower(trim((string) $request->input('email')));
    $password = (string) $request->input('password');
    $stmt = $db->prepare('SELECT id, email, full_name, role, password_hash FROM admin_users WHERE email = ? AND is_active = 1 AND dashboard_access = 1 LIMIT 1');
    $stmt->execute([$email]);
    $user = $stmt->fetch();
    if (!$user || !password_verify($password, $user['password_hash'])) {
        throw new ApiException('invalid_credentials', 'Invalid email or password.', 400);
    }
    session_regenerate_id(true);
    $_SESSION['admin_user_id'] = $user['id'];
    unset($user['password_hash']);
    return Response::json($user);
});

$router->post('/api/v1/admin/auth/logout', static function (Request $request): Response {
    $token = $request->header('X-CSRFToken');
    if (!isset($_SESSION['csrf_token']) || !is_string($token) || !hash_equals($_SESSION['csrf_token'], $token)) {
        throw new ApiException('csrf_failed', 'CSRF verification failed.', 403);
    }
    $_SESSION = [];
    session_destroy();
    return Response::noContent();
});

$router->get('/api/v1/admin/auth/me', static function (Request $request, \PDO $db): Response {
    $id = $_SESSION['admin_user_id'] ?? null;
    if (!is_string($id)) {
        throw new ApiException('not_authenticated', 'Authentication credentials were not provided.', 401);
    }
    $stmt = $db->prepare('SELECT id, email, full_name, role FROM admin_users WHERE id = ? AND is_active = 1 AND dashboard_access = 1');
    $stmt->execute([$id]);
    $user = $stmt->fetch();
    if (!$user) {
        unset($_SESSION['admin_user_id']);
        throw new ApiException('not_authenticated', 'Your session is no longer valid.', 401);
    }
    return Response::json($user);
});

$router->get('/api/v1/site', static function (Request $request, \PDO $db): Response {
    $site = $db->query('SELECT * FROM site_settings WHERE id = 1')->fetch();
    return Response::json($site ?: []);
});

$router->get('/api/v1/testimonials', static function (Request $request, \PDO $db): Response {
    $rows = $db->query('SELECT id, customer_name, country, quote, rating FROM testimonials WHERE is_published = 1 ORDER BY display_order, created_at DESC')->fetchAll();
    return Response::json($rows);
});

$router->post('/api/v1/contact', static function (Request $request, \PDO $db): Response {
    $name = trim((string) $request->input('name'));
    $email = strtolower(trim((string) $request->input('email')));
    $message = trim((string) $request->input('message'));
    $errors = [];
    if ($name === '' || mb_strlen($name) > 120) $errors['name'] = ['Enter your name.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $errors['email'] = ['Enter a valid email address.'];
    if ($message === '' || mb_strlen($message) > 4000) $errors['message'] = ['Enter a message of up to 4000 characters.'];
    if ($errors) throw new ApiException('validation_error', 'Please correct the highlighted fields.', 400, $errors);
    $id = Mambo\Support\Uuid::v4();
    $stmt = $db->prepare('INSERT INTO contact_messages (id, name, email, phone, subject, message) VALUES (?, ?, ?, ?, ?, ?)');
    $stmt->execute([$id, $name, $email, trim((string) $request->input('phone')), trim((string) $request->input('subject')), $message]);
    return Response::json(['id' => $id, 'message' => 'Your message has been received.'], 201);
});

$router->get('/api/v1/booking-options', static function (Request $request, \PDO $db): Response {
    $site = $db->query('SELECT currency, tax_rate, tax_label, payment_instructions FROM site_settings WHERE id = 1')->fetch();
    $rows = $db->query("SELECT code, name, description, price, pricing_type, max_quantity, bulk_min_quantity, bulk_unit_price, requires_documents FROM extra_services WHERE is_active = 1 ORDER BY display_order, name")->fetchAll();
    $outsideFee = '0.00';
    $extras = [];
    $pricingLabels = ['PER_BOOKING' => 'Per booking', 'PER_UNIT' => 'Per unit, per booking', 'PER_DAY' => 'Per day', 'PER_UNIT_PER_DAY' => 'Per unit, per day'];
    foreach ($rows as $row) {
        $row['requires_documents'] = (bool) $row['requires_documents'];
        $row['pricing_type_display'] = $pricingLabels[$row['pricing_type']] ?? $row['pricing_type'];
        if ($row['code'] === 'outside_zone_delivery') $outsideFee = $row['price'];
        else $extras[] = $row;
    }
    $online = Env::get('PESAPAL_CONSUMER_KEY') !== '' && Env::get('PESAPAL_CONSUMER_SECRET') !== '' && Env::get('PESAPAL_IPN_ID') !== '';
    return Response::json([
        'currency' => $site['currency'] ?? 'USD',
        'locations' => [
            ['code' => 'AIRPORT', 'label' => 'Zanzibar Airport', 'fee' => '0.00'],
            ['code' => 'TOWN', 'label' => 'Zanzibar Town', 'fee' => '0.00'],
            ['code' => 'OUTSIDE_ZONE', 'label' => 'Outside Free Zone', 'fee' => $outsideFee],
        ],
        'extras' => $extras,
        'tax_rate' => $site['tax_rate'] ?? '0.00', 'tax_label' => $site['tax_label'] ?? 'VAT',
        'default_arrival_airport' => Env::get('DEFAULT_ARRIVAL_AIRPORT', 'Abeid Amani Karume International Airport, Zanzibar, Tanzania'),
        'hold_hours' => (int) Env::get('BOOKING_HOLD_HOURS', '24'),
        'min_lead_hours' => (int) Env::get('BOOKING_MIN_LEAD_HOURS', '3'),
        'max_rental_days' => (int) Env::get('BOOKING_MAX_RENTAL_DAYS', '90'),
        'max_upload_mb' => (int) ceil((int) Env::get('MAX_UPLOAD_BYTES', '10485760') / 1048576),
        'payment_methods' => [
            'manual' => ['available' => true, 'instructions' => $site['payment_instructions'] ?? ''],
            'online' => ['available' => $online, 'gateways' => $online ? [['code' => 'pesapal', 'name' => 'Pesapal']] : []],
        ],
    ]);
});

$router->post('/api/v1/bookings/quote', static function (Request $request, \PDO $db): Response {
    $quote = (new PricingService($db))->quote($request->body);
    unset($quote['_pickup_at'], $quote['_return_at'], $quote['_extra_lines']);
    return Response::json($quote);
});

$router->post('/api/v1/bookings', static function (Request $request, \PDO $db): Response {
    $service = new BookingService($db);
    $result = $service->create($request->body, $request->files);
    if ($service->createdBookingId !== null) {
        // The booking is committed. Emails go out after the response is sent,
        // so the guest is never kept waiting and a mail failure cannot undo it.
        $bookingId = $service->createdBookingId;
        register_shutdown_function(static function () use ($db, $bookingId): void {
            ignore_user_abort(true);
            // Release the session lock first: the guest's next request (the voucher download) must not wait for mail.
            if (session_status() === PHP_SESSION_ACTIVE) session_write_close();
            if (function_exists('litespeed_finish_request')) litespeed_finish_request();
            elseif (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
            try {
                (new BookingNotifier($db))->bookingCreated($bookingId);
            } catch (\Throwable $e) {
                error_log("[mail] booking={$bookingId} notification error: " . $e->getMessage());
            }
        });
    }
    return Response::json($result, 201);
});

$router->get('/api/v1/bookings/track', static function (Request $request, \PDO $db): Response {
    return Response::json((new GuestBookingService($db))->find(
        $request->header('X-Booking-Reference') ?? ($request->query['reference'] ?? null),
        $request->header('X-Booking-Token')
    ));
});

$router->get('/api/v1/bookings/confirmation/download', static function (Request $request, \PDO $db): Response {
    return (new DocumentService($db))->bookingConfirmation($request);
});

$router->get('/api/v1/invoices/download', static function (Request $request, \PDO $db): Response {
    return (new DocumentService($db))->invoice($request, (string) ($request->query['invoice'] ?? ''));
});

$router->get('/api/v1/receipts/download', static function (Request $request, \PDO $db): Response {
    return (new DocumentService($db))->receipt($request, (string) ($request->query['receipt'] ?? ''));
});

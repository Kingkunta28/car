SET NAMES utf8mb4;
SET time_zone = '+03:00';

CREATE TABLE admin_users (
    id CHAR(36) PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('ADMIN','MANAGER','STAFF') NOT NULL DEFAULT 'STAFF',
    dashboard_access BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE sequences (
    sequence_key VARCHAR(40) PRIMARY KEY,
    `last_value` BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE site_settings (
    id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
    business_name VARCHAR(120) NOT NULL DEFAULT 'Mambo Car Hire',
    tagline VARCHAR(160) NOT NULL DEFAULT 'Drive Zanzibar with Confidence.',
    business_email VARCHAR(254) NOT NULL DEFAULT 'support@mambocarhire.com',
    business_phone VARCHAR(40) NOT NULL DEFAULT '0774 646 165',
    whatsapp_number VARCHAR(20) NOT NULL DEFAULT '255774646165',
    business_address VARCHAR(255) NOT NULL DEFAULT 'Abeid Amani Karume International Airport, Zanzibar',
    logo_path VARCHAR(255) NOT NULL DEFAULT '',
    hero_image_path VARCHAR(255) NOT NULL DEFAULT '',
    owner_notification_email VARCHAR(254) NOT NULL DEFAULT '',
    invoice_footer TEXT NOT NULL,
    invoice_terms TEXT NOT NULL,
    payment_instructions TEXT NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    tax_label VARCHAR(40) NOT NULL DEFAULT 'VAT',
    email_configuration_reference VARCHAR(200) NOT NULL DEFAULT '',
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT site_singleton CHECK (id = 1),
    CONSTRAINT site_tax_rate CHECK (tax_rate BETWEEN 0 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO site_settings (id, invoice_footer, invoice_terms, payment_instructions)
VALUES (1, 'Thank you for choosing Mambo Car Hire.', 'This invoice records the selected vehicle, rental dates, customer details and total. A payment receipt is issued separately for each verified payment.', '');

CREATE TABLE audit_logs (
    id CHAR(36) PRIMARY KEY,
    actor_id CHAR(36) NULL,
    action VARCHAR(80) NOT NULL,
    target_type VARCHAR(60) NOT NULL DEFAULT '',
    target_id VARCHAR(64) NOT NULL DEFAULT '',
    summary VARCHAR(255) NOT NULL DEFAULT '',
    metadata JSON NOT NULL,
    ip_address VARCHAR(45) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX audit_action_idx (action),
    INDEX audit_target_idx (target_type, target_id),
    INDEX audit_created_idx (created_at),
    CONSTRAINT audit_actor_fk FOREIGN KEY (actor_id) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE contact_messages (
    id CHAR(36) PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL,
    phone VARCHAR(40) NOT NULL DEFAULT '',
    subject VARCHAR(160) NOT NULL DEFAULT '',
    message TEXT NOT NULL,
    is_handled BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    INDEX contact_created_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE testimonials (
    id CHAR(36) PRIMARY KEY,
    customer_name VARCHAR(120) NOT NULL,
    country VARCHAR(80) NOT NULL DEFAULT '',
    quote VARCHAR(1000) NOT NULL,
    rating TINYINT UNSIGNED NOT NULL DEFAULT 5,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    display_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT testimonial_rating CHECK (rating BETWEEN 1 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicles (
    id CHAR(36) PRIMARY KEY,
    slug VARCHAR(140) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    brand VARCHAR(60) NOT NULL,
    model VARCHAR(60) NOT NULL,
    year SMALLINT UNSIGNED NULL,
    category ENUM('ECONOMY','COMPACT','COMPACT_SUV','SUV','4X4','MINIVAN','LUXURY') NOT NULL,
    description TEXT NOT NULL,
    price_per_day DECIMAL(10,2) NOT NULL,
    transmission ENUM('AUTOMATIC','MANUAL') NOT NULL,
    fuel_type ENUM('PETROL','DIESEL','HYBRID','ELECTRIC') NOT NULL,
    passenger_capacity TINYINT UNSIGNED NOT NULL,
    luggage_capacity TINYINT UNSIGNED NOT NULL DEFAULT 2,
    doors TINYINT UNSIGNED NOT NULL DEFAULT 4,
    availability_status ENUM('AVAILABLE','MAINTENANCE','UNAVAILABLE') NOT NULL DEFAULT 'AVAILABLE',
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    INDEX vehicle_active_idx (is_active, availability_status),
    CONSTRAINT vehicle_price_positive CHECK (price_per_day > 0),
    CONSTRAINT vehicle_capacity_positive CHECK (passenger_capacity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicle_images (
    id CHAR(36) PRIMARY KEY,
    vehicle_id CHAR(36) NOT NULL,
    image_path VARCHAR(255) NOT NULL,
    alt_text VARCHAR(160) NOT NULL DEFAULT '',
    display_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX vehicle_image_order_idx (vehicle_id, display_order, created_at),
    CONSTRAINT vehicle_image_vehicle_fk FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE vehicle_features (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    vehicle_id CHAR(36) NOT NULL,
    feature_name VARCHAR(80) NOT NULL,
    UNIQUE KEY vehicle_feature_unique (vehicle_id, feature_name),
    CONSTRAINT vehicle_feature_vehicle_fk FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE customers (
    id CHAR(36) PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL UNIQUE,
    phone VARCHAR(40) NOT NULL,
    nationality VARCHAR(80) NOT NULL DEFAULT '',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    INDEX customer_created_idx (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE extra_services (
    id CHAR(36) PRIMARY KEY,
    code VARCHAR(50) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    pricing_type ENUM('PER_BOOKING','PER_UNIT','PER_DAY','PER_UNIT_PER_DAY') NOT NULL DEFAULT 'PER_BOOKING',
    max_quantity SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    bulk_min_quantity SMALLINT UNSIGNED NULL,
    bulk_unit_price DECIMAL(10,2) NULL,
    requires_documents BOOLEAN NOT NULL DEFAULT FALSE,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    display_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT extra_price_nonnegative CHECK (price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO extra_services (id, code, name, description, price, pricing_type, max_quantity, requires_documents, is_system, display_order) VALUES
('00000000-0000-4000-8000-000000000001', 'outside_zone_delivery', 'Outside free zone delivery', 'Charged separately for pickup and for return outside Zanzibar Airport / Zanzibar Town.', 20.00, 'PER_BOOKING', 1, FALSE, TRUE, 10),
('00000000-0000-4000-8000-000000000002', 'baby_seat', 'Baby seat', 'Per seat, per day.', 5.00, 'PER_UNIT_PER_DAY', 5, FALSE, TRUE, 20),
('00000000-0000-4000-8000-000000000003', 'driving_permit', 'Driving permit arrangement', 'Per driver. We arrange the Zanzibar driving permit; requires passport and driving licence copies.', 20.00, 'PER_UNIT', 10, TRUE, TRUE, 30);

CREATE TABLE bookings (
    id CHAR(36) PRIMARY KEY,
    submission_key CHAR(36) NULL UNIQUE,
    booking_reference VARCHAR(20) NOT NULL UNIQUE,
    voucher_file_path VARCHAR(255) NOT NULL DEFAULT '',
    voucher_sha256 CHAR(64) NOT NULL DEFAULT '',
    voucher_source_digest CHAR(64) NOT NULL DEFAULT '',
    customer_id CHAR(36) NOT NULL,
    vehicle_id CHAR(36) NULL,
    vehicle_slug VARCHAR(140) NOT NULL,
    vehicle_snapshot JSON NOT NULL,
    pickup_date DATE NOT NULL,
    pickup_time TIME NOT NULL,
    return_date DATE NOT NULL,
    return_time TIME NOT NULL,
    pickup_at DATETIME NOT NULL,
    return_at DATETIME NOT NULL,
    blocked_until DATETIME NOT NULL,
    rental_days SMALLINT UNSIGNED NOT NULL,
    pickup_type ENUM('AIRPORT','TOWN','OUTSIDE_ZONE') NOT NULL,
    pickup_area VARCHAR(160) NOT NULL DEFAULT '',
    pickup_address VARCHAR(255) NOT NULL DEFAULT '',
    pickup_instructions VARCHAR(1000) NOT NULL DEFAULT '',
    return_type ENUM('AIRPORT','TOWN','OUTSIDE_ZONE') NOT NULL,
    return_area VARCHAR(160) NOT NULL DEFAULT '',
    return_address VARCHAR(255) NOT NULL DEFAULT '',
    return_instructions VARCHAR(1000) NOT NULL DEFAULT '',
    daily_rate DECIMAL(10,2) NOT NULL,
    rental_total DECIMAL(12,2) NOT NULL,
    pickup_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    return_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    extras_total DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    grand_total DECIMAL(12,2) NOT NULL,
    amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    pricing_breakdown JSON NOT NULL,
    booking_status ENUM('PENDING_CONFIRMATION','CONFIRMED','REJECTED','CANCELLED','COMPLETED','EXPIRED') NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    payment_status ENUM('UNPAID','PENDING_VERIFICATION','PARTIALLY_PAID','PAID','PARTIALLY_REFUNDED','REFUNDED') NOT NULL DEFAULT 'UNPAID',
    payment_method ENUM('MANUAL','ONLINE') NOT NULL,
    language ENUM('en','it','es','fr','de','pt') NOT NULL DEFAULT 'en',
    blocks_inventory BOOLEAN NOT NULL DEFAULT TRUE,
    hold_expires_at DATETIME NULL,
    customer_notes VARCHAR(2000) NOT NULL DEFAULT '',
    confirmed_at DATETIME NULL,
    cancelled_at DATETIME NULL,
    completed_at DATETIME NULL,
    status_reason VARCHAR(255) NOT NULL DEFAULT '',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    INDEX booking_vehicle_busy_idx (vehicle_id, blocks_inventory, pickup_at),
    INDEX booking_slug_busy_idx (vehicle_slug, blocks_inventory, pickup_at),
    INDEX booking_status_hold_idx (booking_status, hold_expires_at),
    INDEX booking_created_idx (created_at),
    CONSTRAINT booking_customer_fk FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
    CONSTRAINT booking_vehicle_fk FOREIGN KEY (vehicle_id) REFERENCES vehicles(id) ON DELETE RESTRICT,
    CONSTRAINT booking_dates_valid CHECK (return_at > pickup_at AND blocked_until >= return_at),
    CONSTRAINT booking_days_valid CHECK (rental_days >= 1),
    CONSTRAINT booking_total_nonnegative CHECK (grand_total >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_extras (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL,
    extra_service_id CHAR(36) NULL,
    code VARCHAR(50) NOT NULL,
    service_name VARCHAR(100) NOT NULL,
    pricing_type ENUM('PER_BOOKING','PER_UNIT','PER_DAY','PER_UNIT_PER_DAY') NOT NULL,
    quantity SMALLINT UNSIGNED NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    total_price DECIMAL(12,2) NOT NULL,
    UNIQUE KEY booking_extra_code_unique (booking_id, code),
    CONSTRAINT booking_extra_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT booking_extra_service_fk FOREIGN KEY (extra_service_id) REFERENCES extra_services(id) ON DELETE SET NULL,
    CONSTRAINT booking_extra_quantity CHECK (quantity >= 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_flights (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL UNIQUE,
    airline_name VARCHAR(80) NOT NULL DEFAULT '',
    flight_number VARCHAR(20) NOT NULL DEFAULT '',
    arrival_date DATE NULL,
    arrival_time TIME NULL,
    arrival_airport VARCHAR(160) NOT NULL DEFAULT '',
    notes VARCHAR(1000) NOT NULL DEFAULT '',
    CONSTRAINT booking_flight_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_documents (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL,
    document_type ENUM('PASSPORT','DRIVING_LICENCE') NOT NULL,
    guest_number SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    guest_name VARCHAR(120) NOT NULL DEFAULT '',
    secure_file_path VARCHAR(255) NOT NULL DEFAULT '',
    original_filename VARCHAR(255) NOT NULL DEFAULT '',
    file_kind VARCHAR(10) NOT NULL DEFAULT '',
    file_size INT UNSIGNED NOT NULL DEFAULT 0,
    sha256 CHAR(64) NOT NULL DEFAULT '',
    uploaded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    verification_status ENUM('PENDING','VERIFIED','REJECTED','PURGED') NOT NULL DEFAULT 'PENDING',
    verified_by CHAR(36) NULL,
    verified_at DATETIME NULL,
    purged_at DATETIME NULL,
    INDEX booking_document_order_idx (booking_id, guest_number, document_type, uploaded_at),
    CONSTRAINT booking_document_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT booking_document_verifier_fk FOREIGN KEY (verified_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_dossiers (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL UNIQUE,
    pdf_file_path VARCHAR(255) NOT NULL DEFAULT '',
    source_digest CHAR(64) NOT NULL DEFAULT '',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    CONSTRAINT booking_dossier_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_status_history (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL,
    status_field ENUM('booking_status','payment_status') NOT NULL DEFAULT 'booking_status',
    previous_status VARCHAR(22) NOT NULL DEFAULT '',
    new_status VARCHAR(22) NOT NULL,
    changed_by CHAR(36) NULL,
    notes TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX booking_history_idx (booking_id, created_at),
    CONSTRAINT booking_history_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT booking_history_user_fk FOREIGN KEY (changed_by) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_notes (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL,
    author_id CHAR(36) NULL,
    body VARCHAR(4000) NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT booking_note_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT booking_note_author_fk FOREIGN KEY (author_id) REFERENCES admin_users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE booking_access_tokens (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL,
    token_hash CHAR(64) NOT NULL UNIQUE,
    purpose VARCHAR(64) NOT NULL DEFAULT 'guest',
    expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL,
    last_used_at DATETIME NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    INDEX booking_token_expiry_idx (booking_id, expires_at),
    CONSTRAINT booking_token_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE invoices (
    id CHAR(36) PRIMARY KEY,
    invoice_number VARCHAR(30) NOT NULL UNIQUE,
    booking_id CHAR(36) NOT NULL,
    issue_date DATE NOT NULL,
    revision_number SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    original_invoice_id CHAR(36) NULL,
    supersedes_id CHAR(36) NULL UNIQUE,
    revision_reason VARCHAR(255) NOT NULL DEFAULT '',
    subtotal DECIMAL(12,2) NOT NULL,
    tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    invoice_status ENUM('ISSUED','SUPERSEDED','VOID') NOT NULL DEFAULT 'ISSUED',
    -- Populated by the application for the one ISSUED invoice per booking.
    -- Kept as a normal nullable column for cPanel MariaDB compatibility;
    -- generated columns cannot reference ENUM values on some MariaDB releases.
    current_booking_id CHAR(36) NULL,
    snapshot JSON NOT NULL,
    pdf_file_path VARCHAR(255) NOT NULL DEFAULT '',
    pdf_sha256 CHAR(64) NOT NULL DEFAULT '',
    issued_by CHAR(36) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    UNIQUE KEY invoice_booking_revision_unique (booking_id, revision_number),
    UNIQUE KEY invoice_current_booking_unique (current_booking_id),
    INDEX invoice_created_idx (created_at),
    CONSTRAINT invoice_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
    CONSTRAINT invoice_original_fk FOREIGN KEY (original_invoice_id) REFERENCES invoices(id) ON DELETE RESTRICT,
    CONSTRAINT invoice_supersedes_fk FOREIGN KEY (supersedes_id) REFERENCES invoices(id) ON DELETE RESTRICT,
    CONSTRAINT invoice_issuer_fk FOREIGN KEY (issued_by) REFERENCES admin_users(id) ON DELETE SET NULL,
    CONSTRAINT invoice_total_nonnegative CHECK (total_amount >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE invoice_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invoice_id CHAR(36) NOT NULL,
    description VARCHAR(255) NOT NULL,
    quantity INT UNSIGNED NOT NULL DEFAULT 1,
    unit_price DECIMAL(12,2) NOT NULL,
    total_price DECIMAL(12,2) NOT NULL,
    sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    INDEX invoice_item_order_idx (invoice_id, sort_order, id),
    CONSTRAINT invoice_item_invoice_fk FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE payments (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NOT NULL,
    payment_reference VARCHAR(20) NOT NULL UNIQUE,
    payment_method ENUM('MANUAL','ONLINE') NOT NULL,
    channel ENUM('BANK_TRANSFER','MOBILE_MONEY','CASH','CARD','OTHER') NULL,
    gateway VARCHAR(30) NOT NULL DEFAULT '',
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    payment_status ENUM('INITIATED','PENDING_VERIFICATION','VERIFIED','FAILED','REJECTED','CANCELLED','REVERSED') NOT NULL,
    transaction_reference VARCHAR(120) NOT NULL DEFAULT '',
    gateway_order_id VARCHAR(120) NULL,
    -- For online payments the application stores transaction_reference here too.
    -- NULL for manual/empty references so the unique index permits multiple rows.
    online_transaction_key VARCHAR(120) NULL,
    gateway_response_reference VARCHAR(120) NOT NULL DEFAULT '',
    gateway_payload JSON NOT NULL,
    checkout_url VARCHAR(500) NOT NULL DEFAULT '',
    proof_file_path VARCHAR(255) NOT NULL DEFAULT '',
    payer_note VARCHAR(1000) NOT NULL DEFAULT '',
    refunded_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    recorded_by CHAR(36) NULL,
    verified_by CHAR(36) NULL,
    verified_at DATETIME NULL,
    verification_source ENUM('GATEWAY_API','STAFF_REVIEW','STAFF_RECORDED') NULL,
    review_notes TEXT NOT NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    UNIQUE KEY payment_gateway_order_unique (gateway, gateway_order_id),
    UNIQUE KEY payment_gateway_transaction_unique (gateway, online_transaction_key),
    INDEX payment_booking_idx (booking_id),
    INDEX payment_status_idx (payment_status),
    INDEX payment_gateway_idx (gateway),
    CONSTRAINT payment_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT,
    CONSTRAINT payment_recorder_fk FOREIGN KEY (recorded_by) REFERENCES admin_users(id) ON DELETE SET NULL,
    CONSTRAINT payment_verifier_fk FOREIGN KEY (verified_by) REFERENCES admin_users(id) ON DELETE SET NULL,
    CONSTRAINT payment_amount_positive CHECK (amount > 0),
    CONSTRAINT payment_refund_valid CHECK (refunded_amount >= 0 AND refunded_amount <= amount),
    CONSTRAINT payment_verified_audited CHECK (payment_status <> 'VERIFIED' OR (verified_at IS NOT NULL AND verification_source IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE refunds (
    id CHAR(36) PRIMARY KEY,
    payment_id CHAR(36) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    reason VARCHAR(255) NOT NULL,
    status ENUM('REQUESTED','COMPLETED','FAILED') NOT NULL,
    gateway_reference VARCHAR(120) NOT NULL DEFAULT '',
    recorded_by CHAR(36) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    processed_at DATETIME NULL,
    CONSTRAINT refund_payment_fk FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT,
    CONSTRAINT refund_recorder_fk FOREIGN KEY (recorded_by) REFERENCES admin_users(id) ON DELETE SET NULL,
    CONSTRAINT refund_amount_positive CHECK (amount > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE receipts (
    id CHAR(36) PRIMARY KEY,
    receipt_number VARCHAR(30) NOT NULL UNIQUE,
    payment_id CHAR(36) NOT NULL UNIQUE,
    booking_id CHAR(36) NOT NULL,
    issue_date DATE NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'USD',
    snapshot JSON NOT NULL,
    pdf_file_path VARCHAR(255) NOT NULL DEFAULT '',
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    CONSTRAINT receipt_payment_fk FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT,
    CONSTRAINT receipt_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE notification_logs (
    id CHAR(36) PRIMARY KEY,
    booking_id CHAR(36) NULL,
    invoice_id CHAR(36) NULL,
    payment_id CHAR(36) NULL,
    recipient VARCHAR(254) NOT NULL,
    notification_type VARCHAR(40) NOT NULL,
    subject VARCHAR(200) NOT NULL DEFAULT '',
    context JSON NOT NULL,
    delivery_status ENUM('QUEUED','SENT','FAILED','ABANDONED') NOT NULL DEFAULT 'QUEUED',
    attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    error_message TEXT NOT NULL,
    last_attempt_at DATETIME NULL,
    next_retry_at DATETIME NULL,
    sent_at DATETIME NULL,
    provider_message_id VARCHAR(255) NOT NULL DEFAULT '',
    provider_event VARCHAR(20) NOT NULL DEFAULT '',
    provider_event_at DATETIME NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    INDEX notification_status_idx (delivery_status),
    INDEX notification_type_idx (notification_type),
    INDEX notification_retry_idx (next_retry_at),
    INDEX notification_provider_idx (provider_message_id),
    CONSTRAINT notification_booking_fk FOREIGN KEY (booking_id) REFERENCES bookings(id) ON DELETE CASCADE,
    CONSTRAINT notification_invoice_fk FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
    CONSTRAINT notification_payment_fk FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

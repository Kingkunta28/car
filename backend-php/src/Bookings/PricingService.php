<?php

declare(strict_types=1);

namespace Mambo\Bookings;

use DateTimeImmutable;
use DateTimeZone;
use Mambo\Config\Env;
use Mambo\Http\ApiException;
use PDO;

final class PricingService
{
    private const LOCATION_LABELS = [
        'AIRPORT' => 'Zanzibar Airport',
        'TOWN' => 'Zanzibar Town',
        'OUTSIDE_ZONE' => 'Outside Free Zone',
    ];

    public function __construct(private PDO $db) {}

    /** @return array{0: DateTimeImmutable, 1: DateTimeImmutable} */
    public function dates(array $data): array
    {
        try {
            $timezone = new DateTimeZone('Africa/Dar_es_Salaam');
            $pickup = new DateTimeImmutable((string) ($data['pickup_date'] ?? '') . ' ' . (string) ($data['pickup_time'] ?? ''), $timezone);
            $return = new DateTimeImmutable((string) ($data['return_date'] ?? '') . ' ' . (string) ($data['return_time'] ?? ''), $timezone);
        } catch (\Throwable) {
            throw new ApiException('validation_error', 'Enter valid pickup and return dates.', 400, [
                'pickup_date' => ['Enter a valid date and time.'],
            ]);
        }
        if ($return <= $pickup) {
            throw new ApiException('validation_error', 'Return must be after pickup.', 400, ['return_date' => ['Return must be after pickup.']]);
        }
        $leadHours = (int) Env::get('BOOKING_MIN_LEAD_HOURS', '3');
        $now = new DateTimeImmutable('now', $timezone);
        if ($pickup < $now->modify('+' . $leadHours . ' hours')) {
            throw new ApiException('validation_error', "Pickup must be at least {$leadHours} hours from now.", 400, [
                'pickup_date' => ["Pickup must be at least {$leadHours} hours from now."],
            ]);
        }
        $days = max(1, (int) ceil(($return->getTimestamp() - $pickup->getTimestamp()) / 86400));
        $maximum = (int) Env::get('BOOKING_MAX_RENTAL_DAYS', '90');
        if ($days > $maximum) {
            throw new ApiException('validation_error', "A rental cannot exceed {$maximum} days.", 400, [
                'return_date' => ["A rental cannot exceed {$maximum} days."],
            ]);
        }
        return [$pickup, $return];
    }

    public function quote(array $data): array
    {
        [$pickup, $return] = $this->dates($data);
        $slug = trim((string) ($data['vehicle'] ?? ''));
        $catalog = require BASE_PATH . '/config/catalog.php';
        $rate = $catalog[$slug] ?? null;

        if ($rate === null) {
            $stmt = $this->db->prepare("SELECT price_per_day FROM vehicles WHERE slug = ? AND is_active = 1 AND availability_status = 'AVAILABLE'");
            $stmt->execute([$slug]);
            $rate = $stmt->fetchColumn() ?: null;
        }
        if ($rate === null) {
            throw new ApiException('validation_error', 'This vehicle is not in the approved booking catalogue.', 400, [
                'vehicle' => ['This vehicle is not available.'],
            ]);
        }
        $submittedRate = $data['daily_rate'] ?? ($data['vehicle_snapshot']['price_per_day'] ?? null);
        if ($submittedRate !== null && $this->money((float) $submittedRate) !== $this->money((float) $rate)) {
            throw new ApiException('validation_error', 'The vehicle rate has changed. Refresh the fleet and try again.', 400, [
                'daily_rate' => ['The submitted rate does not match the current rate.'],
            ]);
        }
        foreach (['pickup_type', 'return_type'] as $field) {
            if (!isset(self::LOCATION_LABELS[$data[$field] ?? ''])) {
                throw new ApiException('validation_error', 'Choose a valid location.', 400, [$field => ['Choose a valid location.']]);
            }
        }

        $days = max(1, (int) ceil(($return->getTimestamp() - $pickup->getTimestamp()) / 86400));
        $lines = [[
            'code' => 'rental',
            'description' => trim((string) ($data['vehicle_snapshot']['name'] ?? $slug)) . " — {$days} day" . ($days === 1 ? '' : 's') . " × \${$rate}",
            'quantity' => $days,
            'unit_price' => $this->money((float) $rate),
            'total' => $this->money((float) $rate * $days),
            'kind' => 'rental',
            'pricing_type' => 'PER_DAY',
        ]];

        $services = [];
        foreach ($this->db->query('SELECT * FROM extra_services WHERE is_active = 1')->fetchAll() as $service) {
            $services[$service['code']] = $service;
        }
        $outsideFee = (float) ($services['outside_zone_delivery']['price'] ?? 0);
        foreach (['pickup', 'return'] as $leg) {
            $type = (string) $data[$leg . '_type'];
            $fee = $type === 'OUTSIDE_ZONE' ? $outsideFee : 0.0;
            $lines[] = [
                'code' => $leg . '_location', 'description' => ucfirst($leg) . ': ' . self::LOCATION_LABELS[$type],
                'quantity' => 1, 'unit_price' => $this->money($fee), 'total' => $this->money($fee),
                'kind' => $leg, 'pricing_type' => 'PER_BOOKING',
            ];
        }

        $requestedExtras = is_array($data['extras'] ?? null) ? $data['extras'] : [];
        foreach ($requestedExtras as $code => $quantity) {
            $quantity = (int) $quantity;
            if ($quantity <= 0) continue;
            $service = $services[$code] ?? null;
            if (!$service || $code === 'outside_zone_delivery') {
                throw new ApiException('validation_error', "'{$code}' is not an available service.", 400, ['extras' => ["'{$code}' is not available."]]);
            }
            if ($quantity > (int) $service['max_quantity']) {
                throw new ApiException('validation_error', "A maximum of {$service['max_quantity']} × {$service['name']} can be booked.", 400, ['extras' => ['Quantity is too high.']]);
            }
            $unit = (float) $service['price'];
            if ($code !== 'baby_seat' && $service['bulk_min_quantity'] !== null && $quantity >= (int) $service['bulk_min_quantity']) {
                $unit = (float) $service['bulk_unit_price'];
            }
            $multiplier = match ($service['pricing_type']) {
                'PER_UNIT' => $quantity,
                'PER_DAY' => $days,
                'PER_UNIT_PER_DAY' => $quantity * $days,
                default => 1,
            };
            $description = $service['name'];
            if ($service['pricing_type'] === 'PER_DAY') $description .= " — {$days} day" . ($days === 1 ? '' : 's');
            if ($service['pricing_type'] === 'PER_UNIT_PER_DAY') $description .= " — {$quantity} × {$days} day" . ($days === 1 ? '' : 's');
            $lines[] = [
                'code' => $code, 'description' => $description, 'quantity' => $quantity,
                'unit_price' => $this->money($unit), 'total' => $this->money($unit * $multiplier),
                'kind' => 'extra', 'pricing_type' => $service['pricing_type'],
                '_service_id' => $service['id'], '_name' => $service['name'],
            ];
        }

        $sums = ['rental' => 0.0, 'pickup' => 0.0, 'return' => 0.0, 'extra' => 0.0];
        foreach ($lines as $line) $sums[$line['kind']] += (float) $line['total'];
        $site = $this->db->query('SELECT currency, tax_rate, tax_label FROM site_settings WHERE id = 1')->fetch();
        $subtotal = array_sum($sums);
        $taxRate = (float) ($site['tax_rate'] ?? 0);
        $tax = round($subtotal * $taxRate / 100, 2);
        $publicLines = array_map(static function (array $line): array {
            unset($line['_service_id'], $line['_name']);
            return $line;
        }, $lines);

        return [
            'currency' => $site['currency'] ?? 'USD', 'rental_days' => $days,
            'daily_rate' => $this->money((float) $rate), 'lines' => $publicLines,
            'rental_total' => $this->money($sums['rental']), 'pickup_fee' => $this->money($sums['pickup']),
            'return_fee' => $this->money($sums['return']), 'extras_total' => $this->money($sums['extra']),
            'subtotal' => $this->money($subtotal), 'tax_rate' => $this->money($taxRate),
            'tax_label' => $site['tax_label'] ?? 'VAT', 'tax_amount' => $this->money($tax),
            'grand_total' => $this->money($subtotal + $tax),
            '_pickup_at' => $pickup->format('Y-m-d H:i:s'), '_return_at' => $return->format('Y-m-d H:i:s'),
            '_extra_lines' => array_values(array_filter($lines, static fn ($line) => $line['kind'] === 'extra')),
        ];
    }

    private function money(float $value): string
    {
        return number_format(round($value + 1e-9, 2), 2, '.', '');
    }
}


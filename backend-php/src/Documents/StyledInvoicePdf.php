<?php

declare(strict_types=1);

namespace Mambo\Documents;

final class StyledInvoicePdf
{
    private const W = 595.0;
    private const H = 842.0;
    private const NAVY = [0.025, 0.125, 0.430];
    private const BLUE = [0.055, 0.345, 0.850];
    private const ORANGE = [1.000, 0.310, 0.000];
    private const MUTED = [0.180, 0.320, 0.550];
    private const PALE = [0.950, 0.967, 0.990];
    private const LINE = [0.820, 0.860, 0.920];

    /** @param array<int, array<string, mixed>> $items */
    public function render(array $site, array $booking, array $invoice, array $items, ?array $flight): string
    {
        $vehicle = json_decode((string) $booking['vehicle_snapshot'], true) ?: [];
        $name = (string) ($vehicle['name'] ?? $booking['vehicle_slug']);
        $pages = [
            $this->cover($site, $booking, $invoice, $name),
            $this->journey($site, $booking, $invoice, $name, $flight),
            $this->financial($site, $booking, $invoice, $items),
            $this->finalDetails($site, $booking, $invoice),
        ];
        return $this->assemble($pages, $this->logo());
    }

    private function cover(array $site, array $b, array $i, string $vehicle): string
    {
        $o = $this->pageHeader($site, $i, $b, '', 1);
        $o .= $this->text(52, 153, '01 / FINANCIAL DOCUMENT', 8, 'F2', self::ORANGE);
        $o .= $this->text(52, 178, 'BOOKING', 35, 'F3', self::NAVY);
        $o .= $this->text(52, 216, 'INVOICE', 35, 'F3', self::NAVY);
        $o .= $this->label(52, 262, 'BOOKING STATUS');
        $o .= $this->label(190, 262, 'PAYMENT STATUS');
        $o .= $this->pill(52, 276, $this->labelText($b['booking_status']));
        $o .= $this->pill(190, 276, $this->labelText($b['payment_status']));
        $o .= $this->marker(52, 312, 'A');
        $o .= $this->section(52, 350, 'A NOTE FOR THE TRAVELLER');
        $o .= $this->rect(46, 370, 503, 78, self::PALE);
        $o .= $this->field(58, 383, 'FULL NAME', (string) $b['full_name']);
        $o .= $this->label(315, 383, 'EMAIL');
        $o .= $this->wrappedText(315, 396, (string) $b['email'], 9, 220, 'F1', self::NAVY, 11);
        $o .= $this->field(58, 420, 'PHONE', (string) $b['phone']);
        $o .= $this->field(315, 420, 'NATIONALITY', (string) ($b['nationality'] ?? ''));
        $o .= $this->marker(52, 470, 'B');
        $o .= $this->section(52, 510, 'THE VEHICLE');
        $o .= $this->text(52, 540, $vehicle, 12, 'F2', self::NAVY);
        $o .= $this->text(52, 558, $b['rental_days'] . ' rental day(s)', 11, 'F1', self::NAVY);
        $o .= $this->text(52, 574, $this->money($b['daily_rate'], $b['currency']) . ' per day', 9, 'F1', self::MUTED);
        $o .= $this->line(46, 603, 549, 603, self::LINE, 0.8);
        $o .= $this->rect(46, 618, 503, 74, self::PALE);
        $o .= $this->rect(46, 618, 3, 74, self::ORANGE);
        $o .= $this->label(62, 640, 'TOTAL BOOKING VALUE');
        $o .= $this->text(62, 666, 'Pricing preserved at invoice issue', 8, 'F1', self::MUTED);
        $o .= $this->rightText(532, 637, $this->money($i['total_amount'], $i['currency']), 30, 'F2', self::NAVY);
        $o .= $this->rightText(532, 672, strtoupper((string) $i['currency']), 8, 'F1', self::MUTED);
        return $o . $this->footer($site, 1);
    }

    private function journey(array $site, array $b, array $i, string $vehicle, ?array $flight): string
    {
        $o = $this->pageHeader($site, $i, $b, 'YOUR JOURNEY', 2);
        $o .= $this->text(52, 153, '02 / YOUR JOURNEY', 8, 'F2', self::ORANGE);
        $o .= $this->text(52, 178, 'YOUR JOURNEY, BEAUTIFULLY', 22, 'F3', self::NAVY);
        $o .= $this->text(52, 204, 'ARRANGED.', 22, 'F3', self::NAVY);
        $o .= $this->marker(52, 236, 'A');
        $o .= $this->section(52, 269, 'VEHICLE & RENTAL DATES');
        $o .= $this->rect(46, 289, 503, 120, self::PALE);
        $o .= $this->field(58, 302, 'VEHICLE', $vehicle, 9);
        $o .= $this->field(315, 302, 'RENTAL DURATION', $b['rental_days'] . ' day(s)', 9);
        $o .= $this->field(58, 342, 'DAILY RENTAL RATE', $this->money($b['daily_rate'], $b['currency']), 9);
        $o .= $this->field(315, 342, 'PICKUP', $this->dateTime($b['pickup_date'], $b['pickup_time']), 9);
        $o .= $this->field(58, 382, 'RETURN', $this->dateTime($b['return_date'], $b['return_time']), 9);
        $o .= $this->line(65, 432, 530, 432, self::LINE, 0.8);
        $o .= $this->circle(66, 432, 5, self::ORANGE) . $this->circle(530, 432, 5, self::NAVY);
        $o .= $this->marker(52, 451, 'B');
        $o .= $this->section(52, 483, 'PICKUP TO RETURN');
        $o .= $this->rect(46, 503, 239, 94, self::PALE) . $this->rect(310, 503, 239, 94, self::PALE);
        $o .= $this->rect(46, 503, 2, 94, self::ORANGE) . $this->rect(310, 503, 2, 94, self::NAVY);
        $o .= $this->field(58, 516, 'PICKUP', $this->location($b, 'pickup'), 9, self::ORANGE);
        $o .= $this->text(58, 548, $this->dateTime($b['pickup_date'], $b['pickup_time']), 8, 'F1', self::NAVY);
        $o .= $this->text(58, 565, 'Instructions - ' . ($b['pickup_instructions'] ?: 'None'), 7, 'F1', self::MUTED);
        $o .= $this->field(322, 516, 'RETURN', $this->location($b, 'return'), 9);
        $o .= $this->text(322, 548, $this->dateTime($b['return_date'], $b['return_time']), 8, 'F1', self::NAVY);
        $o .= $this->text(322, 565, 'Instructions - ' . ($b['return_instructions'] ?: 'None'), 7, 'F1', self::MUTED);
        $o .= $this->marker(52, 615, 'C');
        $o .= $this->section(52, 646, 'ARRIVAL INFORMATION');
        $o .= $this->rect(46, 666, 503, 70, self::PALE);
        $o .= $this->field(58, 679, 'AIRLINE / FLIGHT', $flight ? trim($flight['airline_name'] . ' ' . $flight['flight_number']) : 'Not provided', 8);
        $arrival = $flight && $flight['arrival_date'] ? $flight['arrival_date'] . ' ' . substr((string) $flight['arrival_time'], 0, 5) : 'Not provided';
        $o .= $this->field(315, 679, 'ARRIVAL', $arrival, 8);
        $o .= $this->field(58, 714, 'AIRPORT', $flight['arrival_airport'] ?? 'Not provided', 8);
        return $o . $this->footer($site, 2);
    }

    /** @param array<int, array<string, mixed>> $items */
    private function financial(array $site, array $b, array $i, array $items): string
    {
        $o = $this->pageHeader($site, $i, $b, "FINANCIAL\nDETAILS", 3);
        $o .= $this->text(52, 153, '03 / FINANCIAL RECORD', 8, 'F2', self::ORANGE);
        $o .= $this->text(52, 178, 'YOUR BOOKING, CLEARLY ACCOUNTED', 21, 'F3', self::NAVY);
        $o .= $this->text(52, 202, 'FOR.', 21, 'F3', self::NAVY);
        $o .= $this->marker(52, 231, 'A');
        $o .= $this->section(52, 263, 'ITEMIZED CHARGES');
        $o .= $this->label(52, 293, 'DESCRIPTION');
        $o .= $this->rightLabel(380, 293, 'QUANTITY') . $this->rightLabel(468, 293, 'UNIT PRICE') . $this->rightLabel(548, 293, 'AMOUNT');
        $o .= $this->line(46, 308, 549, 308, self::NAVY, 0.8);
        $top = 318;
        foreach (array_slice($items, 0, 8) as $index => $item) {
            if ($index % 2 === 1) $o .= $this->rect(46, $top - 6, 503, 23, self::PALE);
            $o .= $this->text(52, $top, (string) $item['description'], 8, 'F1', self::NAVY);
            $o .= $this->rightText(380, $top, (string) $item['quantity'], 8, 'F1', self::NAVY);
            $o .= $this->rightText(468, $top, $this->money($item['unit_price'], $i['currency']), 8, 'F1', self::NAVY);
            $o .= $this->rightText(548, $top, $this->money($item['total_price'], $i['currency']), 8, 'F1', self::NAVY);
            $top += 24;
        }
        $o .= $this->line(46, $top, 549, $top, self::LINE, 0.6);
        $o .= $this->label(58, $top + 13, 'SUBTOTAL');
        $o .= $this->rightText(285, $top + 11, $this->money($i['subtotal'], $i['currency']), 10, 'F2', self::NAVY);
        $o .= $this->rect(46, $top + 32, 240, 44, self::NAVY);
        $o .= $this->rect(46, $top + 32, 3, 44, self::ORANGE);
        $o .= $this->text(59, $top + 49, 'GRAND TOTAL - ' . strtoupper((string) $i['currency']), 7, 'F2', [1, 1, 1]);
        $o .= $this->rightText(275, $top + 43, $this->money($i['total_amount'], $i['currency']), 18, 'F2', [1, 1, 1]);
        $payTop = max($top + 105, 520);
        $o .= $this->marker(52, $payTop, 'B');
        $o .= $this->section(52, $payTop + 32, 'PAYMENT RECORD');
        $o .= $this->rect(46, $payTop + 52, 503, 84, self::PALE);
        $o .= $this->field(58, $payTop + 65, 'PAYMENT METHOD', $this->labelText($b['payment_method']), 8);
        $o .= $this->field(315, $payTop + 65, 'PAYMENT STATUS AT ISSUE', $this->labelText($b['payment_status']), 8);
        $o .= $this->field(58, $payTop + 104, 'AMOUNT PAID AT ISSUE', $this->money($b['amount_paid'], $b['currency']), 8);
        $balance = max(0, (float) $i['total_amount'] - (float) $b['amount_paid']);
        $o .= $this->field(315, $payTop + 104, 'OUTSTANDING BALANCE AT ISSUE', $this->money($balance, $b['currency']), 8);
        $o .= $this->text(52, $payTop + 149, 'A separate receipt is issued only after payment is verified.', 7, 'F1', self::MUTED);
        return $o . $this->footer($site, 3);
    }

    private function finalDetails(array $site, array $b, array $i): string
    {
        $o = $this->pageHeader($site, $i, $b, 'FINAL DETAILS', 4);
        $o .= $this->text(52, 153, '04 / BEFORE YOU SET OFF', 8, 'F2', self::ORANGE);
        $o .= $this->text(52, 180, 'IMPORTANT RENTAL INFORMATION.', 22, 'F3', self::NAVY);
        $o .= $this->section(52, 236, 'BOOKING CONDITIONS');
        $terms = trim((string) ($site['invoice_terms'] ?? 'This invoice records the selected vehicle, rental dates, customer details and total.'));
        $o .= $this->wrappedText(52, 263, $terms, 9, 490, 'F1', self::NAVY, 13);
        $o .= $this->section(52, 333, 'YOUR INSTRUCTIONS');
        $o .= $this->text(52, 360, 'Pickup - ' . ($b['pickup_instructions'] ?: 'None'), 9, 'F2', self::NAVY);
        $o .= $this->text(52, 377, 'Return - ' . ($b['return_instructions'] ?: 'None'), 9, 'F2', self::NAVY);
        $o .= $this->text(52, 420, 'This is a booking invoice and is not necessarily proof of payment.', 8, 'F1', self::MUTED);
        $o .= $this->text(52, 472, strtoupper((string) ($site['business_name'] ?? 'Mambo Car Hire')), 14, 'F2', self::NAVY);
        $o .= $this->text(52, 490, strtoupper((string) ($site['tagline'] ?? 'Drive Zanzibar with Confidence.')), 8, 'F2', self::ORANGE);
        return $o . $this->footer($site, 4);
    }

    private function pageHeader(array $site, array $i, array $b, string $pageTitle, int $page): string
    {
        $o = $this->rect(0, 0, self::W, 4, self::ORANGE);
        $o .= "q 78 0 0 70 46 " . (self::H - 112) . " cm /Im1 Do Q\n";
        $o .= $this->text(145, 52, (string) ($site['business_name'] ?? 'Mambo Car Hire'), 15, 'F2', self::NAVY);
        $o .= $this->text(145, 70, (string) ($site['tagline'] ?? 'Drive Zanzibar with Confidence.'), 8, 'F1', self::ORANGE);
        $o .= $this->wrappedText(145, 86, (string) ($site['business_address'] ?? 'Zanzibar, Tanzania'), 7, 190, 'F1', self::MUTED, 10);
        $o .= $this->text(145, 115, (string) ($site['business_phone'] ?? ''), 7, 'F1', self::MUTED);
        if ($pageTitle !== '') {
            $titleLines = explode("\n", $pageTitle);
            foreach ($titleLines as $index => $line) $o .= $this->rightText(548, 48 + $index * 23, $line, 22, 'F2', self::NAVY);
        }
        $metaTop = $pageTitle === '' ? 55 : (count($titleLines) > 1 ? 98 : 91);
        $o .= $this->rightLabel(422, $metaTop, 'INVOICE NO.');
        $o .= $this->rightText(548, $metaTop - 2, (string) $i['invoice_number'], 9, 'F2', self::NAVY);
        $o .= $this->rightLabel(422, $metaTop + 18, 'ISSUE DATE');
        $o .= $this->rightText(548, $metaTop + 16, $this->date((string) $i['issue_date']), 9, 'F2', self::NAVY);
        $o .= $this->rightLabel(422, $metaTop + 36, 'BOOKING REF.');
        $o .= $this->rightText(548, $metaTop + 34, (string) $b['booking_reference'], 9, 'F2', self::NAVY);
        return $o . $this->line(46, 142, 549, 142, self::LINE, 0.8);
    }

    private function footer(array $site, int $page): string
    {
        $o = $this->line(46, 795, 549, 795, self::LINE, 0.7);
        $tagline = trim((string) ($site['business_name'] ?? 'Mambo Car Hire') . ' - ' . (string) ($site['tagline'] ?? ''));
        $o .= $this->text(46, 807, 'Thank you for choosing ' . $tagline, 6, 'F1', self::MUTED);
        $o .= $this->text(46, 819, (string) ($site['business_phone'] ?? ''), 6, 'F2', self::NAVY);
        return $o . $this->rightText(549, 815, 'Page ' . $page . ' of 4', 6, 'F1', self::MUTED);
    }

    private function section(float $x, float $top, string $title): string
    {
        $width = min(320, 8 + strlen($title) * 5.8);
        return $this->rect($x, $top + 1, 3, 10, self::ORANGE)
            . $this->text($x + 9, $top, $title, 9, 'F2', self::NAVY)
            . $this->line($x + $width, $top + 7, 549, $top + 7, self::LINE, 0.7);
    }

    private function marker(float $x, float $top, string $text): string { return $this->text($x, $top, $text, 8, 'F2', self::ORANGE); }
    private function label(float $x, float $top, string $text): string { return $this->text($x, $top, $text, 6, 'F2', self::MUTED); }
    private function rightLabel(float $x, float $top, string $text): string { return $this->rightText($x, $top, $text, 6, 'F2', self::MUTED); }

    private function field(float $x, float $top, string $label, string $value, float $size = 10, ?array $labelColor = null): string
    {
        return $this->text($x, $top, $label, 6, 'F2', $labelColor ?? self::MUTED)
            . $this->text($x, $top + 13, $value !== '' ? $value : 'Not provided', $size, 'F1', self::NAVY);
    }

    private function pill(float $x, float $top, string $text): string
    {
        $width = max(70, 18 + strlen($text) * 5.2);
        return $this->rect($x, $top, $width, 17, [0.925, 0.950, 0.990])
            . $this->circle($x + 9, $top + 8.5, 2.2, self::BLUE)
            . $this->text($x + 15, $top + 4, $text, 7, 'F2', self::BLUE);
    }

    private function rect(float $x, float $top, float $w, float $h, array $color): string
    {
        return $this->color($color, false) . sprintf(" %.2F %.2F %.2F %.2F re f\n", $x, self::H - $top - $h, $w, $h);
    }

    private function line(float $x1, float $top1, float $x2, float $top2, array $color, float $width): string
    {
        return $this->color($color, true) . sprintf(" %.2F w %.2F %.2F m %.2F %.2F l S\n", $width, $x1, self::H - $top1, $x2, self::H - $top2);
    }

    private function circle(float $x, float $top, float $r, array $color): string
    {
        $y = self::H - $top;
        $k = 0.5522847498 * $r;
        return $this->color($color, false) . sprintf(
            " %.2F %.2F m %.2F %.2F %.2F %.2F %.2F %.2F c %.2F %.2F %.2F %.2F %.2F %.2F c %.2F %.2F %.2F %.2F %.2F %.2F c %.2F %.2F %.2F %.2F %.2F %.2F c f\n",
            $x + $r, $y, $x + $r, $y + $k, $x + $k, $y + $r, $x, $y + $r,
            $x - $k, $y + $r, $x - $r, $y + $k, $x - $r, $y,
            $x - $r, $y - $k, $x - $k, $y - $r, $x, $y - $r,
            $x + $k, $y - $r, $x + $r, $y - $k, $x + $r, $y
        );
    }

    private function text(float $x, float $top, string $text, float $size, string $font, array $color): string
    {
        $encoded = $this->encode($text);
        return $this->color($color, false) . sprintf(" BT /%s %.2F Tf %.2F %.2F Td (%s) Tj ET\n", $font, $size, $x, self::H - $top - $size, $encoded);
    }

    private function rightText(float $right, float $top, string $text, float $size, string $font, array $color): string
    {
        $factor = $font === 'F3' ? 0.52 : ($font === 'F2' ? 0.55 : 0.50);
        return $this->text(max(10, $right - strlen($this->encode($text)) * $size * $factor), $top, $text, $size, $font, $color);
    }

    private function wrappedText(float $x, float $top, string $text, float $size, float $width, string $font, array $color, float $leading): string
    {
        $chars = max(10, (int) floor($width / ($size * 0.52)));
        $o = '';
        foreach (explode("\n", wordwrap($text, $chars, "\n", true)) as $index => $line) {
            $o .= $this->text($x, $top + $index * $leading, $line, $size, $font, $color);
        }
        return $o;
    }

    private function color(array $color, bool $stroke): string
    {
        return sprintf('%.3F %.3F %.3F %s', $color[0], $color[1], $color[2], $stroke ? 'RG' : 'rg');
    }

    private function encode(string $text): string
    {
        $encoded = iconv('UTF-8', 'Windows-1252//TRANSLIT//IGNORE', str_replace(["\r", "\n"], ' ', $text));
        $encoded = $encoded === false ? $text : $encoded;
        return str_replace(['\\', '(', ')'], ['\\\\', '\\(', '\\)'], $encoded);
    }

    private function money(mixed $amount, string $currency): string
    {
        $symbol = strtoupper($currency) === 'USD' ? '$' : strtoupper($currency) . ' ';
        return $symbol . number_format((float) $amount, 2, '.', ',');
    }

    private function date(string $value): string
    {
        try { return (new \DateTimeImmutable($value))->format('d F Y'); } catch (\Throwable) { return $value; }
    }

    private function dateTime(string $date, string $time): string
    {
        try { return (new \DateTimeImmutable($date . ' ' . $time))->format('D d M Y \a\t H:i'); } catch (\Throwable) { return $date . ' ' . substr($time, 0, 5); }
    }

    private function labelText(string $value): string { return strtoupper(str_replace('_', ' ', $value)); }

    private function location(array $b, string $leg): string
    {
        $labels = ['AIRPORT' => 'Zanzibar Airport', 'TOWN' => 'Zanzibar Town', 'OUTSIDE_ZONE' => 'Outside Free Zone'];
        $parts = [$labels[$b[$leg . '_type']] ?? $b[$leg . '_type'], $b[$leg . '_area'], $b[$leg . '_address']];
        return implode(' - ', array_values(array_filter($parts, static fn ($value) => trim((string) $value) !== '')));
    }

    /** @return array{data: string, width: int, height: int} */
    private function logo(): array
    {
        $path = BASE_PATH . '/resources/mambo-logo.jpg';
        $size = is_file($path) ? @getimagesize($path) : false;
        $data = $size !== false ? @file_get_contents($path) : false;
        if ($size !== false && $data !== false && $data !== '') {
            return ['data' => $data, 'width' => (int) $size[0], 'height' => (int) $size[1]];
        }
        return ['data' => '', 'width' => 1, 'height' => 1];
    }

    /** @param list<string> $pages @param array{data: string, width: int, height: int} $logo */
    private function assemble(array $pages, array $logo): string
    {
        $objects = [
            1 => '<< /Type /Catalog /Pages 2 0 R >>',
            2 => '',
            3 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
            4 => '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
            5 => '<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>',
        ];
        $imageId = 6;
        $objects[$imageId] = '<< /Type /XObject /Subtype /Image /Width ' . $logo['width'] . ' /Height ' . $logo['height']
            . ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' . strlen($logo['data']) . " >>\nstream\n"
            . $logo['data'] . "\nendstream";
        $kids = [];
        foreach ($pages as $content) {
            $pageId = count($objects) + 1;
            $contentId = $pageId + 1;
            $kids[] = $pageId . ' 0 R';
            $objects[$pageId] = '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] '
                . '/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> /XObject << /Im1 6 0 R >> >> '
                . '/Contents ' . $contentId . ' 0 R >>';
            $objects[$contentId] = '<< /Length ' . strlen($content) . " >>\nstream\n" . $content . "\nendstream";
        }
        $objects[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . count($kids) . ' >>';
        ksort($objects);
        $pdf = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
        $offsets = [0];
        foreach ($objects as $id => $object) {
            $offsets[$id] = strlen($pdf);
            $pdf .= $id . " 0 obj\n" . $object . "\nendobj\n";
        }
        $xref = strlen($pdf);
        $size = count($objects) + 1;
        $pdf .= "xref\n0 {$size}\n0000000000 65535 f \n";
        for ($id = 1; $id < $size; $id++) $pdf .= sprintf('%010d 00000 n ', $offsets[$id]) . "\n";
        return $pdf . "trailer << /Size {$size} /Root 1 0 R >>\nstartxref\n{$xref}\n%%EOF\n";
    }
}

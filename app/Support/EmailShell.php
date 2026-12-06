<?php

namespace App\Support;

final class EmailShell
{
    public static function shell(string $title, string $subtitle, string $innerHtml): string
    {
        return ''.
            '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>'.
            '<body style="margin:0;padding:0;background:#FFFBEB;font-family:\'Nunito Sans\',system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0F172A;-webkit-text-size-adjust:100%;">'.
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFBEB;padding:24px 16px;">'.
            '<tr><td align="center">'.
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #FAEEE1;border-radius:24px;overflow:hidden;box-shadow:0 6px 12px rgba(180,160,120,0.18),0 -6px 12px rgba(255,255,255,0.9);">'.
            '<tr><td align="center" style="background:linear-gradient(135deg,#F59E0B,#D97706);padding:32px 24px;">'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;max-width:552px;">'.
            '<tr><td align="center">'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;"><tr>'.
            '<td style="padding:0 14px 0 0;vertical-align:middle;">'.
            '<img src="https://olaarowolo.com/assets/img/favicon/olaarowolo.com_logo_black.png" alt="Dr Ola Arowolo" width="150" style="display:block;width:150px;height:auto;border:0;outline:none;text-decoration:none;" />'.
            '</td>'.
            '<td style="padding:0 14px 0 0;color:#000000;font-family:\'Varela Round\',\'Nunito Sans\',sans-serif;font-size:28px;font-weight:300;vertical-align:middle;">|</td>'.
            '<td style="vertical-align:middle;">'.
            '<h1 style="margin:0;color:#000000;font-family:\'Varela Round\',\'Nunito Sans\',sans-serif;font-size:22px;font-weight:400;letter-spacing:0.2px;">'.$title.'</h1>'.
            '</td></tr></table>'.
            ($subtitle !== '' ? '<p style="margin:6px 0 0;color:#FFFFFF;font-size:14px;font-weight:600;">'.$subtitle.'</p>' : '').
            '</td></tr>'.
            '</table>'.
            '</td></tr>'.
            '<tr><td style="padding:32px 24px;">'.$innerHtml.'</td></tr>'.
            '<tr><td style="background:#FCF6F0;border-top:1px solid #FAEEE1;padding:24px 24px 16px;">'.
            '<p style="margin:0;font-family:\'Nunito Sans\',sans-serif;font-size:12px;color:#6D28D9;text-align:center;line-height:1.5;">40 Days Purpose Driven Life Tracker</p>'.
            '</td></tr>'.
            '</table>'.
            '</td></tr>'.
            '</table>'.
            '</body></html>';
    }

    public static function button(string $href, string $label, bool $primary = true): string
    {
        if ($primary !== false) {
            return '<a href="'.$href.'" style="display:inline-block;background:#D97706;color:#000000;'.
                'text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:15px;font-weight:600;'.
                'padding:14px 28px;border-radius:14px;border:none;box-shadow:0 4px 6px rgba(217,119,6,0.28);">'.$label.'</a>';
        }

        return '<a href="'.$href.'" style="display:inline-block;background:transparent;color:#D97706;'.
            'text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;'.
            'padding:12px 24px;border:2px solid #D97706;border-radius:14px;">'.$label.'</a>';
    }

    public static function escapeHtml(string $s): string
    {
        return str_replace(
            ['&', '<', '>', '"', '\''],
            ['&amp;', '&lt;', '&gt;', '&quot;', '&#39;'],
            (string) $s
        );
    }

    public static function beyondSuccessBlock(): string
    {
        return '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>'.
            '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Continue your growth with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>'.
            '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>';
    }

    public static function baseUrl(): string
    {
        return rtrim((string) config('app.url'), '/');
    }
}

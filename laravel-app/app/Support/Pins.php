<?php

namespace App\Support;

use Illuminate\Support\Str;

/**
 * PIN hashing and verification, byte-compatible with the Apps Script
 * implementation: sha256(salt + ':' + pin + ':' + pepper) as lowercase hex.
 * Keeping the formula stable lets Sheets data (PinHash + Salt) be imported
 * without resetting anyone's PIN.
 */
class Pins
{
    public static function hash(string $pin, ?string $salt = null): array
    {
        $salt = $salt ?: (string) Str::uuid();

        return [
            'hash' => hash('sha256', $salt.':'.$pin.':'.self::pepper()),
            'salt' => $salt,
        ];
    }

    public static function verify(string $pin, string $salt, string $expectedHash): bool
    {
        return hash_equals($expectedHash, self::hash($pin, $salt)['hash']);
    }

    public static function validate(string $pin): void
    {
        if (! preg_match('/^\d{4,6}$/', $pin)) {
            throw new \InvalidArgumentException('PIN must be 4-6 digits.');
        }
    }

    public static function pepper(): string
    {
        return (string) (config('services.auth_pepper') ?: config('app.key'));
    }
}

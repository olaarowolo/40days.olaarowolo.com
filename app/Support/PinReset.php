<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * Pending PIN reset: a temporary PIN emailed to the user that becomes the
 * real PIN when used to sign in. Expires after 15 minutes.
 */
class PinReset
{
    public const TTL = 15 * 60;

    public static function set(string $email, string $hash, string $salt, string $role): void
    {
        Cache::put(self::key($email), [
            'hash' => $hash,
            'salt' => $salt,
            'role' => $role,
            'exp' => now()->getTimestamp() + self::TTL,
        ], now()->addSeconds(self::TTL));
    }

    public static function get(string $email): ?array
    {
        $reset = Cache::get(self::key($email));
        if (! is_array($reset) || ($reset['exp'] ?? 0) < now()->getTimestamp()) {
            Cache::forget(self::key($email));

            return null;
        }

        return $reset;
    }

    public static function clear(string $email): void
    {
        Cache::forget(self::key($email));
    }

    private static function key(string $email): string
    {
        return 'pinreset.'.strtolower($email);
    }
}

<?php

namespace App\Support;

use Illuminate\Support\Facades\Cache;

/**
 * PIN brute-force lockout: 5 failures locks the account for 15 minutes.
 */
class Lockout
{
    public const MAX_ATTEMPTS = 5;

    public const LOCK_SECONDS = 15 * 60;

    public static function assertNotLocked(string $role, string $email): void
    {
        $until = (int) Cache::get(self::lockKey($role, $email), 0);
        if ($until > now()->getTimestamp()) {
            $mins = (int) ceil(($until - now()->getTimestamp()) / 60);

            throw new \RuntimeException('Too many failed attempts. Try again in '.$mins.' minute(s).');
        }
    }

    /** Returns true when this failure triggered a lockout. */
    public static function recordFailure(string $role, string $email): bool
    {
        $key = self::failKey($role, $email);
        $count = (int) Cache::get($key, 0) + 1;
        if ($count >= self::MAX_ATTEMPTS) {
            Cache::put(self::lockKey($role, $email), now()->getTimestamp() + self::LOCK_SECONDS, now()->addSeconds(self::LOCK_SECONDS));
            Cache::forget($key);

            return true;
        }
        Cache::put($key, $count, now()->addSeconds(self::LOCK_SECONDS));

        return false;
    }

    public static function clear(string $role, string $email): void
    {
        Cache::forget(self::failKey($role, $email));
        Cache::forget(self::lockKey($role, $email));
    }

    private static function failKey(string $role, string $email): string
    {
        return 'pinfail.'.$role.'.'.strtolower($email);
    }

    private static function lockKey(string $role, string $email): string
    {
        return 'pinlock.'.$role.'.'.strtolower($email);
    }
}

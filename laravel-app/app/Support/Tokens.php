<?php

namespace App\Support;

/**
 * Stateless signed session tokens, ported from the Apps Script
 * signToken_/verifyToken_ pair: base64url(JSON payload) + '.' + HMAC-SHA256
 * hex signature, with an expiry claim checked on verify.
 */
class Tokens
{
    public const SESSION_TTL = 6 * 3600;       // ~6h

    public const REMEMBER_TTL = 30 * 24 * 3600; // 30 days ("keep me signed in")

    public static function issue(string $email, string $role, ?int $ttlSeconds = null): string
    {
        $now = now()->getTimestamp();
        $payload = [
            'email' => $email,
            'role' => $role,
            'iat' => $now,
            'exp' => $now + ($ttlSeconds ?: self::SESSION_TTL),
        ];

        return self::sign($payload);
    }

    /** Returns the payload array, or null when the token is invalid or expired. */
    public static function verify(?string $token): ?array
    {
        if (! $token || substr_count($token, '.') !== 1) {
            return null;
        }
        [$body, $sig] = explode('.', $token);
        if (! hash_equals(self::signature($body), $sig)) {
            return null;
        }
        $payload = json_decode(self::base64UrlDecode($body), true);
        if (! is_array($payload)) {
            return null;
        }
        if (isset($payload['exp']) && $payload['exp'] < now()->getTimestamp()) {
            return null;
        }

        return $payload;
    }

    private static function sign(array $payload): string
    {
        $body = self::base64UrlEncode(json_encode($payload));

        return $body.'.'.self::signature($body);
    }

    private static function signature(string $body): string
    {
        return hash_hmac('sha256', $body, Pins::pepper());
    }

    private static function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }

    private static function base64UrlDecode(string $data): string
    {
        return base64_decode(strtr($data, '-_', '+/').str_repeat('=', (4 - strlen($data) % 4) % 4), true);
    }
}

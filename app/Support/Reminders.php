<?php

namespace App\Support;

use App\Models\Invite;
use App\Models\Mentee;
use App\Models\Response;
use Illuminate\Support\Str;

/**
 * Shared helpers for the reminder commands: each reminder email carries a
 * one-time magic login link (ported from the Apps Script reminders).
 */
class Reminders
{
    /** Responses of a mentee keyed by journey day. */
    public static function byDay(Mentee $mentee): array
    {
        $byDay = [];
        foreach (Response::where('mentee_id', $mentee->mentee_id)->get() as $r) {
            $byDay[(int) $r->day] = $r;
        }

        return $byDay;
    }

    public static function magicLink(Mentee $mentee): string
    {
        $token = (string) Str::uuid();
        Invite::create([
            'invite_id' => (string) Str::uuid(),
            'token' => $token,
            'name' => '',
            'email' => $mentee->email,
            'mentor_email' => '',
            'type' => 'magic',
            'created_at' => now(),
            'expires_at' => now()->addMinutes(15),
            'used' => 'no',
        ]);

        return rtrim((string) config('app.url'), '/').'?magic='.$token;
    }
}

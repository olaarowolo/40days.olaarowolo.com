<?php

namespace App\Services\Rpc;

use App\Mail\LoginLinkMail;
use App\Mail\PinLockedMail;
use App\Mail\PinResetMail;
use App\Mail\WelcomeMail;
use App\Models\Invite;
use App\Models\Mentee;
use App\Support\Journey;
use App\Support\Lockout;
use App\Support\PinReset;
use App\Support\Pins;
use App\Support\Streaks;
use App\Support\Tokens;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;

class AuthRpc extends Rpc
{
    /** createMentee(p) — signUp with invite support. */
    public function createMentee(array $args): array
    {
        $p = $args[0] ?? [];
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        $name = trim((string) ($p['firstName'] ?? ''));
        $this->validateNameEmail($name, $email);
        Pins::validate((string) ($p['pin'] ?? ''));

        $mentorEmail = $this->defaultMentorEmail();
        $resolvedStart = null;
        if (! empty($p['inviteToken'])) {
            $invite = $this->findInvite((string) $p['inviteToken'], 'mentee');
            if (! $invite) {
                throw new \RuntimeException('Invite invalid or expired.');
            }
            $mentorEmail = $invite->mentor_email;
            if ($invite->start_date) {
                $resolvedStart = Streaks::parseStartDate($invite->start_date);
            }
        }
        if (! $resolvedStart && ! empty($p['startDate'])) {
            $resolvedStart = Streaks::parseStartDate($p['startDate']);
        }
        $resolvedStart = $resolvedStart ?? now()->startOfDay();
        if (! $this->mentorByEmail($mentorEmail)) {
            throw new \RuntimeException('Assigned mentor not found. Contact your mentor.');
        }
        if ($this->menteeByEmail($email)) {
            throw new \RuntimeException('An account with this email already exists.');
        }

        $cred = Pins::hash((string) $p['pin']);
        $mentee = Mentee::create([
            'mentee_id' => (string) Str::uuid(),
            'name' => $name,
            'email' => $email,
            'pin_hash' => $cred['hash'],
            'salt' => $cred['salt'],
            'mentor_email' => $mentorEmail,
            'start_date' => $resolvedStart->toDateString(),
            'created_at' => now(),
        ]);
        if (! empty($p['inviteToken'])) {
            $invite->update(['used' => 'yes']);
        }
        Mail::to($email)->send(new WelcomeMail($email, $name, $mentorEmail));

        return [
            'ok' => true,
            'menteeId' => $mentee->mentee_id,
            'firstName' => $name,
            'email' => $email,
            'role' => 'mentee',
            'token' => Tokens::issue($email, 'mentee'),
        ];
    }

    /** loginWithPin(p) — signIn with pending reset-PIN and lockout handling. */
    public function loginWithPin(array $args): array
    {
        $p = $args[0] ?? [];
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        $pin = (string) ($p['pin'] ?? '');
        $role = 'mentee';
        $record = $this->menteeByEmail($email);
        if (! $record) {
            $record = $this->mentorByEmail($email);
            if (! $record) {
                throw new \RuntimeException('Invalid credentials.');
            }
            $role = 'mentor';
        }
        if ($role === 'mentee' && $record->status === Journey::DELISTED) {
            throw new \RuntimeException('This account has been delisted from the programme. Contact your mentor.');
        }
        Lockout::assertNotLocked($role, $email);
        $ttl = ! empty($p['rememberMe']) ? Tokens::REMEMBER_TTL : Tokens::SESSION_TTL;

        $reset = PinReset::get($email);
        if ($reset && $reset['role'] === $role && Pins::verify($pin, $reset['salt'], $reset['hash'])) {
            $record->update(['pin_hash' => $reset['hash'], 'salt' => $reset['salt']]);
            PinReset::clear($email);
            Lockout::clear($role, $email);

            return [
                'ok' => true,
                'role' => $role,
                'token' => Tokens::issue($email, $role, $ttl),
                'firstName' => $record->name ?? '',
                'email' => $email,
                'resetPin' => true,
            ];
        }
        if (! Pins::verify($pin, $record->salt, $record->pin_hash)) {
            $locked = Lockout::recordFailure($role, $email);
            if ($locked) {
                Mail::to($email)->send(new PinLockedMail($email, (string) ($record->name ?? '')));
            }
            throw new \RuntimeException('Invalid credentials.');
        }
        Lockout::clear($role, $email);

        return [
            'ok' => true,
            'role' => $role,
            'token' => Tokens::issue($email, $role, $ttl),
            'firstName' => $record->name ?? '',
            'email' => $email,
            'resetPin' => false,
        ];
    }

    /** verifyPin(p) — check a PIN without issuing a session. */
    public function verifyPin(array $args): array
    {
        $p = $args[0] ?? [];
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        $record = (($p['role'] ?? '') === 'mentor') ? $this->mentorByEmail($email) : $this->menteeByEmail($email);
        if (! $record) {
            throw new \RuntimeException('Account not found.');
        }
        if (! Pins::verify((string) ($p['pin'] ?? ''), $record->salt, $record->pin_hash)) {
            throw new \RuntimeException('Incorrect PIN.');
        }

        return [
            'ok' => true,
            'id' => $record->mentee_id ?? $record->mentor_id,
            'firstName' => $record->name ?? '',
            'email' => $email,
        ];
    }

    /** changePin(p) — verify the old PIN, set a new one. */
    public function changePin(array $args): array
    {
        $p = $args[0] ?? [];
        $this->requireSession($p['token'] ?? null, $p['role'] ?? null);
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        $record = (($p['role'] ?? '') === 'mentor') ? $this->mentorByEmail($email) : $this->menteeByEmail($email);
        if (! $record) {
            throw new \RuntimeException('Account not found.');
        }
        if (! Pins::verify((string) ($p['oldPin'] ?? ''), $record->salt, $record->pin_hash)) {
            throw new \RuntimeException('Incorrect PIN.');
        }
        Pins::validate((string) ($p['newPin'] ?? ''));
        $cred = Pins::hash((string) $p['newPin']);
        $record->update(['pin_hash' => $cred['hash'], 'salt' => $cred['salt']]);

        return ['ok' => true];
    }

    /** requestLogin(p) — email a one-time magic login link. */
    public function requestLogin(array $args): array
    {
        $p = $args[0] ?? [];
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new \RuntimeException('Please enter a valid email.');
        }
        $token = (string) Str::uuid();
        Invite::create([
            'invite_id' => (string) Str::uuid(),
            'token' => $token,
            'name' => '',
            'email' => $email,
            'mentor_email' => '',
            'type' => 'magic',
            'created_at' => now(),
            'expires_at' => now()->addMinutes(15),
            'used' => 'no',
        ]);
        Mail::to($email)->send(new LoginLinkMail($email, $this->appUrl().'?magic='.$token));

        return ['ok' => true, 'previewLink' => '?magic='.$token];
    }

    /** claimLogin(token) — redeem a magic link into a session. */
    public function claimLogin(array $args): array
    {
        $token = (string) ($args[0] ?? '');
        $invite = $this->findInvite($token, 'magic');
        if (! $invite) {
            throw new \RuntimeException('This login link is invalid or has expired.');
        }
        $invite->update(['used' => 'yes']);
        $role = $this->mentorByEmail($invite->email) ? 'mentor' : 'mentee';
        $record = $role === 'mentor' ? $this->mentorByEmail($invite->email) : $this->menteeByEmail($invite->email);
        if ($role === 'mentee' && $record?->status === Journey::DELISTED) {
            throw new \RuntimeException('This account has been delisted from the programme. Contact your mentor.');
        }

        return [
            'ok' => true,
            'role' => $role,
            'token' => Tokens::issue($invite->email, $role),
            'email' => $invite->email,
            'firstName' => $record->name ?? '',
        ];
    }

    /** requestPinReset(p) — email a temporary PIN that becomes the new PIN. */
    public function requestPinReset(array $args): array
    {
        $p = $args[0] ?? [];
        $email = strtolower(trim((string) ($p['email'] ?? '')));
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new \RuntimeException('Enter a valid email.');
        }
        $record = $this->menteeByEmail($email);
        $role = 'mentee';
        if (! $record) {
            $record = $this->mentorByEmail($email);
            $role = 'mentor';
        }
        if ($record) {
            $tempPin = (string) random_int(100000, 999999);
            $cred = Pins::hash($tempPin);
            PinReset::set($email, $cred['hash'], $cred['salt'], $role);
            Lockout::clear($role, $email);
            Mail::to($email)->send(new PinResetMail($email, (string) ($record->name ?? ''), $tempPin));
        }

        return [
            'ok' => true,
            'message' => 'If an account exists for this email, a temporary PIN has been sent. It expires in 15 minutes and becomes your new PIN when you sign in with it.',
        ];
    }

    /** signOut(token) — tokens are stateless and expire on their own. */
    public function signOut(array $args): array
    {
        return ['ok' => true];
    }

    private function findInvite(string $token, string $type): ?Invite
    {
        return Invite::where('token', $token)
            ->where('type', $type)
            ->where('used', '!=', 'yes')
            ->where('expires_at', '>', now())
            ->first();
    }

    private function validateNameEmail(string $name, string $email): void
    {
        if (strlen($name) < 2) {
            throw new \InvalidArgumentException('Please enter your name.');
        }
        if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
            throw new \InvalidArgumentException('Please enter a valid email.');
        }
    }
}

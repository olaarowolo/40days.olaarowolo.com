<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PinLockedMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $name)
    {
        $this->recipient = $to;
        $who = $this->name !== '' ? EmailShell::escapeHtml($this->name).', s' : 'S';
        $this->htmlBody = $this->buildHtml($who);
        $this->textBody = $who.'omeone made too many failed sign-in attempts with your email, so the account is locked for 15 minutes. If this was not you, use Forgot PIN on the sign-in screen to set a new PIN by email.';
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your 40 Days account was locked (15 min)',
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->htmlBody
        );
    }

    private function buildHtml(string $who): string
    {
        return EmailShell::shell('Your account was locked', 'Too many failed PIN attempts',
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">'.$who.'omeone made too many failed sign-in attempts with your email, so the account is locked for 15 minutes.</p>'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">If this was you, wait 15 minutes and try again. If it was not you, secure your account now with <strong style="color:#B45309;">Forgot PIN</strong> on the sign-in screen &ndash; a new temporary PIN will be emailed to you and the lockout is lifted.</p>'.
            EmailShell::button(EmailShell::baseUrl(), 'Go to sign in'));
    }
}

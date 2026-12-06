<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class PinResetMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $name, public string $tempPin)
    {
        $this->recipient = $to;
        $who = $this->name !== '' ? EmailShell::escapeHtml($this->name).', t' : 'T';
        $this->htmlBody = $this->buildHtml($who);
        $this->textBody = $who.'his temporary PIN signs you in and becomes your new PIN: '.$this->tempPin.' (expires in 15 minutes). If you did not request this, ignore this email.';
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your 40 Days temporary PIN',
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
        return EmailShell::shell('Your temporary PIN', 'Use it to sign in',
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">'.$who.'his temporary PIN signs you in and becomes your new PIN.</p>'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 20px;"><tr><td style="padding:14px 28px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:26px;font-weight:700;letter-spacing:6px;color:#B45309;">'.EmailShell::escapeHtml($this->tempPin).'</td></tr></table>'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">It expires in 15 minutes. If you did not request this, ignore this email &ndash; your current PIN still works until you sign in with the temporary one.</p>'.
            EmailShell::button(EmailShell::baseUrl(), 'Sign in with this PIN').
            '<p style="margin:16px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;">After signing in you can change your PIN any time in Settings.</p>');
    }
}

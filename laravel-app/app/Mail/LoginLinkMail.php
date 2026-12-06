<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class LoginLinkMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $link)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = 'Sign in: '.$this->link.' (expires in 15 minutes)';
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your 40 Days login link',
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->htmlBody
        );
    }

    private function buildHtml(): string
    {
        return EmailShell::shell('Your login link', 'Sign in to your 40 Days tracker',
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Use the button below to sign in. This link expires in 15 minutes and works once.</p>'.
            EmailShell::button($this->link, 'Sign in now').
            EmailShell::beyondSuccessBlock());
    }
}

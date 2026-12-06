<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class MessageMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $fromName, public string $body)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = EmailShell::escapeHtml($this->fromName).': '.$this->body;
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'New message from '.$this->fromName,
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
        return EmailShell::shell('New message from '.EmailShell::escapeHtml($this->fromName), '',
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;white-space:pre-wrap;">'.EmailShell::escapeHtml($this->body).'</p>'.
            EmailShell::button(EmailShell::baseUrl(), 'Open tracker').
            EmailShell::beyondSuccessBlock());
    }
}

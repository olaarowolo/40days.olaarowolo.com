<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class InviteMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $name, public string $mentorEmail, public string $link)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = 'Accept invite: '.$this->link.' (expires in 7 days)';
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Invitation to 40 Days Purpose Driven Life',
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
        return EmailShell::shell('You are invited', 'Join the 40 Days journey',
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Hi '.EmailShell::escapeHtml($this->name).', <strong style="color:#D97706;">'.EmailShell::escapeHtml($this->mentorEmail).'</strong> invited you to the 40 Days journey.</p>'.
            EmailShell::button($this->link, 'Accept invite & set PIN').
            EmailShell::beyondSuccessBlock());
    }
}

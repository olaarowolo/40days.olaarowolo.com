<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class CompletedMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(
        string $to,
        public string $name,
        public int $daysDone,
        public int $longestStreak,
        public string $certificateUrl,
        public string $certificateCode,
        public string $link,
    ) {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = 'Congratulations '.$this->name.'! You completed the 40 Days journey ('.$this->daysDone.'/40 days, longest streak '.$this->longestStreak.'). '
            .'Certificate '.$this->certificateCode.': '.$this->certificateUrl.' | View your archived journey: '.$this->link
            .' | Want a physical signature? Download the certificate and send it to your mentor (the name shown on the certificate) or the facilitator, Dr. Olasunkanmi Arowolo.'
            .' | Next step - Beyond Success: https://olaarowolo.com/beyond-success';
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Congratulations, '.$this->name.' – you completed the 40 Days journey',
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
        $inner =
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Hi '.EmailShell::escapeHtml($this->name).', <strong style="color:#D97706;">congratulations</strong> – you have completed the <strong style="color:#D97706;">40 Days Purpose Driven Life</strong> journey.</p>'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">'.
            '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Your journey in numbers</p>'.
            '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">'.
            'Days completed: <strong>'.$this->daysDone.'/40</strong><br>'.
            'Longest streak: <strong>'.$this->longestStreak.' days</strong><br>'.
            'Certificate code: <strong>'.$this->certificateCode.'</strong>'.
            '</p>'.
            '<p style="margin:0 0 0;">'.EmailShell::button($this->certificateUrl, 'View your certificate').'</p>'.
            '</td></tr>'.
            '</table>'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">'.
            '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Would you like a physical signature on your certificate?</p>'.
            '<p style="margin:0 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">Download your certificate (Save as PNG or Print / save as PDF) and send it to your mentor &ndash; the name shown on the certificate &ndash; or to the programme facilitator, <strong style="color:#D97706;">Dr. Olasunkanmi Arowolo</strong>, and they can append their physical signature.</p>'.
            '</td></tr>'.
            '</table>'.
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">Your reflections have been archived and remain viewable anytime &ndash; the form is now read-only.</p>'.
            '<p style="margin:0 0 20px;">'.EmailShell::button($this->link, 'View my archived journey', false).'</p>'.
            EmailShell::beyondSuccessBlock();

        return EmailShell::shell('Journey complete, '.$this->name, 'You finished all 40 days', $inner);
    }
}

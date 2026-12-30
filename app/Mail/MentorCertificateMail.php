<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class MentorCertificateMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(
        string $to,
        public string $menteeName,
        public int $daysDone,
        public int $longestStreak,
        public string $certificateUrl,
        public string $certificateCode,
    ) {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = $this->menteeName.' completed the 40 Days journey ('.$this->daysDone.'/40 days, longest streak '.$this->longestStreak.'). '
            .'Certificate '.$this->certificateCode.': '.$this->certificateUrl;
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Certificate issued – '.$this->menteeName.' completed the 40 Days journey',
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
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Hi,'.
            '<br><strong style="color:#D97706;">'.EmailShell::escapeHtml($this->menteeName).'</strong> has completed the <strong style="color:#D97706;">40 Days Purpose Driven Life</strong> journey under your mentorship.</p>'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">'.
            '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Journey summary</p>'.
            '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">'.
            'Mentee: <strong>'.EmailShell::escapeHtml($this->menteeName).'</strong><br>'.
            'Days completed: <strong>'.$this->daysDone.'/40</strong><br>'.
            'Longest streak: <strong>'.$this->longestStreak.' days</strong><br>'.
            'Certificate code: <strong>'.$this->certificateCode.'</strong>'.
            '</p>'.
            '<p style="margin:0 0 0;">'.EmailShell::button($this->certificateUrl, 'View certificate').'</p>'.
            '</td></tr>'.
            '</table>'.
            '<p style="margin:0;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.6;">A copy of the certificate has also been sent to the mentee. Thank you for your guidance.</p>';

        return EmailShell::shell('Certificate issued', $this->menteeName.' completed 40 Days', $inner);
    }
}

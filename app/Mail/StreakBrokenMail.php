<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class StreakBrokenMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $name, public int $daysDone, public string $link, public ?int $hoursLeft = null)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = $this->buildText();
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: $this->hoursLeft ? 'Keep your 40 Days streak going' : 'Your 40 Days streak was broken',
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->htmlBody
        );
    }

    private function buildText(): string
    {
        if ($this->hoursLeft) {
            return 'Days done '.$this->daysDone.'/40. Continue: '.$this->link;
        }

        return 'Your streak was broken ('.$this->daysDone.' days done). Restart or discuss an extenuating circumstance with your mentor: '.$this->link;
    }

    private function buildBody(): string
    {
        if ($this->hoursLeft) {
            $label = $this->hoursLeft === 1 ? '1 hour' : $this->hoursLeft.' hours';
            $countdown = '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:15px;color:#DC2626;font-weight:600;line-height:1.6;">⏱ Only '.$label.' left today to keep your streak going before it locks (or ask your mentor to approve backdating for an extenuating circumstance).</p>';

            return '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">You have <strong style="color:#059669;">'.$this->daysDone.' days done</strong> so far. <strong style="color:#DC2626;">Do not let your streak break</strong> &ndash; keep going today and stay on track.</p>'.
                $countdown.
                '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">Days done: <strong>'.$this->daysDone.'/40</strong>. A fresh start is one click away.</p>';
        }

        return '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Your <strong style="color:#DC2626;">'.$this->daysDone.'-day streak was broken</strong> because a day was missed. <strong>It is not the end of the work</strong> &ndash; you can restart your journey today, or discuss an extenuating circumstance with your mentor for backdate approval.</p>'.
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;line-height:1.6;">Days done so far: <strong>'.$this->daysDone.'/40</strong>. A fresh start is one click away.</p>';
    }

    private function buildHtml(): string
    {
        $title = $this->hoursLeft ? 'Keep your streak going, '.$this->name : 'Your streak was broken, '.$this->name;
        $subtitle = $this->hoursLeft ? 'Do not let your streak break' : 'It is not the end of the work';

        return EmailShell::shell($title, $subtitle,
            $this->buildBody().
            EmailShell::button($this->link, $this->hoursLeft ? 'Continue today' : 'Restart today').
            '<p style="margin:24px 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>'.
            '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>');
    }
}

<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class ReminderMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $name, public int $streak, public int $daysDone, public string $link, public ?int $hoursLeft = null)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = 'Streak '.$this->streak.', days done '.$this->daysDone.'/40. Continue: '.$this->link;
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Your daily 40 Days reminder',
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->htmlBody
        );
    }

    private function buildTiles(): string
    {
        $tiles = '';
        for ($i = 1; $i <= 40; $i++) {
            $done = $i <= $this->daysDone;
            $current = $i === $this->daysDone + 1;
            $color = $done ? '#059669' : '#FAEEE1';
            $tiles .= '<td width="5%" height="24" align="center" style="background:'.$color.
                ';border-radius:3px;'.($current ? 'outline:2px solid #D97706;outline-offset:1px;' : '').'"></td>';
            if ($i === 20) {
                $tiles .= '</tr><tr>';
            }
        }

        return $tiles;
    }

    private function buildCountdown(): string
    {
        if (! $this->hoursLeft) {
            return '';
        }
        $label = $this->hoursLeft === 1 ? '1 hour' : $this->hoursLeft.' hours';

        return '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:15px;color:#DC2626;font-weight:600;line-height:1.6;">⏱ Only '.$label.' left today to restart your journey or backdate the missed day before it locks.</p>';
    }

    private function buildHtml(): string
    {
        return EmailShell::shell('Day '.($this->daysDone + 1).' awaits, '.$this->name, 'Keep your streak going',
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Current streak: <strong style="color:#059669;">'.$this->streak.'</strong> days. Days done: <strong>'.$this->daysDone.'/40</strong>.</p>'.
            $this->buildCountdown().
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="2" style="margin:0 0 20px;table-layout:fixed;"><tr>'.$this->buildTiles().'</tr></table>'.
            EmailShell::button($this->link, 'Continue today').
            EmailShell::beyondSuccessBlock());
    }
}

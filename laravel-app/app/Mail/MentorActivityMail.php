<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class MentorActivityMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    /**
     * @param  array<string, mixed>  $answers
     * @param  array<string, mixed>  $stats
     */
    public function __construct(string $to, public string $menteeName, public int $day, public array $answers, public array $stats)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = $this->buildText();
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Mentee activity: '.$this->menteeName.' day '.$this->day,
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->htmlBody
        );
    }

    private function buildPreview(): string
    {
        $q1 = ($this->answers['q1'] ?? '') !== '' && ($this->answers['q1'] ?? null) !== null ? EmailShell::escapeHtml((string) $this->answers['q1']) : '';
        $q2 = ($this->answers['q2'] ?? '') !== '' && ($this->answers['q2'] ?? null) !== null ? EmailShell::escapeHtml((string) $this->answers['q2']) : '';
        $q3 = ($this->answers['q3'] ?? '') !== '' && ($this->answers['q3'] ?? null) !== null ? EmailShell::escapeHtml((string) $this->answers['q3']) : '';
        $other = ($this->answers['otherReflections'] ?? '') !== '' && ($this->answers['otherReflections'] ?? null) !== null ? EmailShell::escapeHtml((string) $this->answers['otherReflections']) : '';
        $preview = '';
        if ($q1 || $q2 || $q3 || $other) {
            $preview .= '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">';
            if ($q1) {
                $preview .= '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#D97706;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Q1 &ndash; What is God saying?</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">'.$q1.'</p></td></tr>';
            }
            if ($q2) {
                $preview .= '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#059669;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Q2 &ndash; How to apply today?</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">'.$q2.'</p></td></tr>';
            }
            if ($q3) {
                $preview .= '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#7C3AED;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Q3 &ndash; Step for tomorrow?</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">'.$q3.'</p></td></tr>';
            }
            if ($other) {
                $preview .= '<tr><td style="padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#0F172A;line-height:1.6;"><strong style="color:#475569;font-size:12px;text-transform:uppercase;letter-spacing:0.5px;">Other reflections</strong><p style="margin:6px 0 0;white-space:pre-wrap;word-break:break-word;">'.$other.'</p></td></tr>';
            }
            $preview .= '</table>';
        }

        return $preview;
    }

    private function buildStatsHtml(): string
    {
        if ($this->stats === []) {
            return '';
        }
        $daysDone = $this->stats['daysDone'] ?? 0;
        $current = $this->stats['current'] ?? 0;
        $best = $this->stats['best'] ?? 0;
        $broken = $this->stats['broken'] ?? false;
        $streakColor = $broken ? '#DC2626' : '#059669';
        $statsHtml = '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 24px;">'.
            '<tr>'.
            '<td style="width:33.33%;padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;"><p style="margin:0 0 4px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.5px;">Days done</p><p style="margin:0;font-size:20px;font-weight:700;color:#0F172A;">'.($daysDone ?: 0).'/40</p></td>'.
            '<td style="width:33.33%;padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;"><p style="margin:0 0 4px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.5px;">Current streak</p><p style="margin:0;font-size:20px;font-weight:700;color:'.$streakColor.';">'.($current ?: 0).' day'.(($current ?: 0) !== 1 ? 's' : '').'</p></td>'.
            '<td style="width:33.33%;padding:12px 16px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:12px;font-family:\'Nunito Sans\',sans-serif;"><p style="margin:0 0 4px;font-size:12px;color:#475569;text-transform:uppercase;letter-spacing:0.5px;">Best streak</p><p style="margin:0;font-size:20px;font-weight:700;color:#D97706;">'.($best ?: 0).' day'.(($best ?: 0) !== 1 ? 's' : '').'</p></td>'.
            '</tr>'.
            '</table>';
        if ($broken) {
            $statsHtml .= '<p style="margin:0 0 0;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#DC2626;font-weight:600;"><strong style="color:#DC2626;">&hearts; Streak alert:</strong> '.EmailShell::escapeHtml($this->menteeName).'\'s streak appears broken &ndash; consider reaching out to encourage them.</p>';
        }

        return $statsHtml;
    }

    private function buildText(): string
    {
        $textParts = [$this->menteeName.' submitted day '.$this->day.'.'];
        if (! empty($this->answers['q1'])) {
            $textParts[] = 'Q1 - What is God saying?'."\n".(string) $this->answers['q1'];
        }
        if (! empty($this->answers['q2'])) {
            $textParts[] = 'Q2 - How to apply today?'."\n".(string) $this->answers['q2'];
        }
        if (! empty($this->answers['q3'])) {
            $textParts[] = 'Q3 - Step for tomorrow?'."\n".(string) $this->answers['q3'];
        }
        if (! empty($this->answers['otherReflections'])) {
            $textParts[] = 'Other reflections'."\n".(string) $this->answers['otherReflections'];
        }
        $textParts[] = 'Days done: '.($this->stats['daysDone'] ?? 0).'/40. Review: '.EmailShell::baseUrl();

        return implode("\n\n", $textParts);
    }

    private function buildHtml(): string
    {
        return EmailShell::shell('New reflection submitted', EmailShell::escapeHtml($this->menteeName).'&rsquo;s Day '.$this->day,
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;"><strong style="color:#D97706;">'.EmailShell::escapeHtml($this->menteeName).'</strong> submitted their reflection for <strong style="color:#0F172A;">Day '.$this->day.'</strong>. Review it below and leave a comment.</p>'.
            $this->buildStatsHtml().
            $this->buildPreview().
            EmailShell::button(EmailShell::baseUrl(), 'Review as mentor').
            EmailShell::beyondSuccessBlock());
    }
}

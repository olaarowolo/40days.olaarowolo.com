<?php

namespace App\Mail;

use App\Support\EmailShell;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class WelcomeMail extends Mailable implements ShouldQueue
{
    use Queueable, SerializesModels;

    public string $recipient;

    private string $htmlBody;

    private string $textBody;

    public function __construct(string $to, public string $name, public string $mentorEmail)
    {
        $this->recipient = $to;
        $this->htmlBody = $this->buildHtml();
        $this->textBody = 'Welcome '.$this->name.'. Download the ebook: '.$this->ebookUrl().' | Sign in: '.EmailShell::baseUrl().' (email '.$to.' + your PIN). Mentor: '.$this->mentorEmail.' ('.$this->mentorEmail.').';
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: 'Welcome to 40 Days  –  your ebook & how to start',
        );
    }

    public function content(): Content
    {
        return new Content(
            htmlString: $this->htmlBody
        );
    }

    private function ebookUrl(): string
    {
        return 'https://drive.google.com/uc?export=download&id=1-pre0GELPsrp_YdGkNXZumKLqjW5RycS';
    }

    private function buildHtml(): string
    {
        $mentorName = $this->mentorEmail;
        $inner =
            '<p style="margin:0 0 16px;font-family:\'Nunito Sans\',sans-serif;font-size:16px;color:#0F172A;line-height:1.6;">Hi '.EmailShell::escapeHtml($this->name).', welcome to the <strong style="color:#D97706;">40 Days Purpose Driven Life</strong> journey. Your private record is ready.</p>'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;"><strong style="color:#D97706;">What to download:</strong> the 40 Days ebook (PDF). Read the day&rsquo;s chapter, then come back and reflect.</p>'.
            '<p style="margin:0 0 20px;">'.EmailShell::button($this->ebookUrl(), 'Download the ebook (PDF)').'</p>'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;"><strong style="color:#D97706;">How to sign in:</strong> open the tracker and sign in with <strong style="color:#0F172A;">'.EmailShell::escapeHtml($this->recipient).'</strong> and the PIN you just created.</p>'.
            '<p style="margin:0 0 20px;">'.EmailShell::button(EmailShell::baseUrl(), 'Open your tracker', false).'</p>'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;color:#475569;"><strong style="color:#D97706;">Your mentor:</strong> '.EmailShell::escapeHtml($mentorName).' ('.EmailShell::escapeHtml($this->mentorEmail).'). They will see your reflections and can comment.</p>'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">'.
            '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Keep going beyond 40 days</p>'.
            '<p style="margin:0 0 10px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">You have walked the 40-day journey. Now take it deeper with <strong style="color:#D97706;">Beyond Success</strong>, a 7-week leadership programme facilitated by Dr. Olasunkanmi Arowolo, built on "Transformation Tables" &ndash; small groups that meet weekly to grow in Attitude, Personal Growth, Priorities, Relationships, and Significance. Keep going beyond 40 days and earn a certificate signed by John Maxwell.</p>'.
            '<p style="margin:0 0 0;"><a href="https://olaarowolo.com/beyond-success" style="display:inline-block;background:#D97706;color:#000000;text-decoration:none;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Join the next cohort</a></p>'.
            '</td></tr>'.
            '</table>'.
            '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;margin:0 0 20px;">'.
            '<tr><td style="padding:20px 18px;background:#FFFBEB;border:1px solid #FAEEE1;border-radius:14px;">'.
            '<p style="margin:0 0 8px;font-family:\'Nunito Sans\',sans-serif;font-size:14px;font-weight:600;color:#B45309;">Statement of expectations</p>'.
            '<ul style="margin:0;padding-left:18px;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#475569;line-height:1.7;">'.
            '<li style="margin-bottom:6px;">Set aside about 10&ndash;15 minutes each day for the full 40 days &ndash; consistency matters more than perfection.</li>'.
            '<li style="margin-bottom:6px;">Answer each day&rsquo;s three questions honestly and in your own words; your record is private to you and your mentor.</li>'.
            '<li style="margin-bottom:6px;">Keep your PIN safe and never share it. You are responsible for activity under your account.</li>'.
            '<li style="margin-bottom:6px;">Share on the Black Page only what you are comfortable making visible to the community.</li>'.
            '<li style="margin-bottom:6px;">Your mentor will review your reflections and may comment &ndash; engage respectfully and act on feedback.</li>'.
            '<li>If you must break the journey, restart it rather than skipping days silently.</li>'.
            '</ul>'.
            '</td></tr>'.
            '</table>'.
            '<p style="margin:0;font-family:\'Nunito Sans\',sans-serif;font-size:13px;color:#6D28D9;text-align:center;line-height:1.5;">Each day: read the chapter, answer the three reflection questions, save, then share your &ldquo;step for tomorrow&rdquo; on the Black Page.</p>';

        return EmailShell::shell('Welcome to 40 Days', 'Your journey begins now', $inner);
    }
}

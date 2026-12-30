<?php

namespace App\Http\Controllers;

use App\Models\JourneyCompletion;
use App\Models\Mentor;

class CertificateController extends Controller
{
    public function __invoke(string $code)
    {
        $completion = JourneyCompletion::where('certificate_code', $code)->first();
        if (! $completion) {
            abort(404);
        }
        $mentee = $completion->mentee;
        $mentor = $mentee ? Mentor::where('email', $mentee->mentor_email)->first() : null;

        return view('certificate', [
            'name' => $mentee?->name ?? 'Graduate',
            'daysDone' => $completion->days_done,
            'longestStreak' => $completion->longest_streak,
            'code' => $completion->certificate_code,
            'issuedAt' => $completion->certificate_issued_at ?? $completion->created_at,
            'mentorName' => $mentor?->name ?? ($mentee?->mentor_email ?? ''),
        ]);
    }
}

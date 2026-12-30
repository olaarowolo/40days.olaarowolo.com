<?php

namespace App\Http\Controllers;

use App\Models\JourneyCompletion;

class CertificateController extends Controller
{
    public function __invoke(string $code)
    {
        $completion = JourneyCompletion::where('certificate_code', $code)->first();
        if (! $completion) {
            abort(404);
        }
        $mentee = $completion->mentee;

        return view('certificate', [
            'name' => $mentee?->name ?? 'Graduate',
            'daysDone' => $completion->days_done,
            'longestStreak' => $completion->longest_streak,
            'code' => $completion->certificate_code,
            'issuedAt' => $completion->certificate_issued_at ?? $completion->created_at,
            'mentorName' => $mentee?->mentor_email ?? '',
        ]);
    }
}

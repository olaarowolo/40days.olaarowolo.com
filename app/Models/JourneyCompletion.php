<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class JourneyCompletion extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'mentee_id', 'days_done', 'longest_streak', 'certificate_code',
        'certificate_issued_at', 'mentor_certificate_sent_at',
        'beyond_success_interested', 'beyond_success_enrolled_at', 'created_at',
    ];

    protected $casts = [
        'certificate_issued_at' => 'datetime',
        'mentor_certificate_sent_at' => 'datetime',
        'beyond_success_enrolled_at' => 'datetime',
        'created_at' => 'datetime',
    ];

    public function mentee(): BelongsTo
    {
        return $this->belongsTo(Mentee::class, 'mentee_id', 'mentee_id');
    }
}

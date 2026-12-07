<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Response extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'response_id';

    protected $fillable = ['response_id', 'mentee_id', 'day', 'q1', 'q2', 'q3', 'other_reflections', 'remarks', 'remarks_added_at', 'remarks_updated_at', 'submitted_at', 'updated_at'];

    protected $casts = ['day' => 'integer', 'submitted_at' => 'datetime', 'updated_at' => 'datetime', 'remarks_added_at' => 'datetime', 'remarks_updated_at' => 'datetime'];

    public function mentee(): BelongsTo
    {
        return $this->belongsTo(Mentee::class, 'mentee_id', 'mentee_id');
    }

    /** Front-end shape ported from the Apps Script feResponse_ adapter. */
    public function toFeArray(): array
    {
        return [
            'day' => $this->day,
            'whatIsGodSaying' => $this->q1 ?? '',
            'howToApply' => $this->q2 ?? '',
            'stepTomorrow' => $this->q3 ?? '',
            'otherReflections' => $this->other_reflections ?? '',
            'remarks' => $this->remarks ?? '',
            'remarksAddedAt' => $this->remarks_added_at?->toISOString(),
            'remarksUpdatedAt' => $this->remarks_updated_at?->toISOString(),
            'submittedAt' => $this->submitted_at?->toISOString(),
            'updatedAt' => $this->updated_at?->toISOString(),
        ];
    }
}

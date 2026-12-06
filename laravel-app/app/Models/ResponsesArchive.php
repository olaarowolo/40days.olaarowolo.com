<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ResponsesArchive extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'archive_id';

    protected $table = 'responses_archive';

    protected $fillable = ['archive_id', 'mentee_id', 'day', 'q1', 'q2', 'q3', 'other_reflections', 'remarks', 'submitted_at', 'attempt_no', 'archived_at'];

    protected $casts = ['day' => 'integer', 'attempt_no' => 'integer', 'submitted_at' => 'datetime', 'archived_at' => 'datetime'];
}

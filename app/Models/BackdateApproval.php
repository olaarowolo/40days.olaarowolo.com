<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BackdateApproval extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'approval_id';

    protected $fillable = ['approval_id', 'mentee_id', 'mentor_email', 'day', 'created_at', 'used'];

    protected $casts = ['day' => 'integer', 'created_at' => 'datetime'];
}

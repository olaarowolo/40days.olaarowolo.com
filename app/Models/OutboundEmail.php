<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OutboundEmail extends Model
{
    public $timestamps = false;

    protected $fillable = ['kind', 'to_email', 'payload', 'created_at', 'sent_at', 'last_error'];

    protected $casts = ['payload' => 'array', 'created_at' => 'datetime', 'sent_at' => 'datetime'];
}

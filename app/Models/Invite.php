<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Invite extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'invite_id';

    protected $fillable = ['invite_id', 'token', 'name', 'email', 'mentor_email', 'type', 'start_date', 'created_at', 'expires_at', 'used'];

    protected $casts = ['start_date' => 'date', 'created_at' => 'datetime', 'expires_at' => 'datetime'];
}

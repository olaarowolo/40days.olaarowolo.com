<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Message extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'message_id';

    protected $fillable = ['message_id', 'from_email', 'to_email', 'mentee_id', 'body', 'created_at', 'read_flag'];

    protected $casts = ['created_at' => 'datetime'];
}

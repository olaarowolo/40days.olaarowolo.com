<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MentorComment extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'comment_id';

    protected $fillable = ['comment_id', 'mentee_id', 'mentor_email', 'author', 'day', 'text', 'created_at'];

    protected $casts = ['day' => 'integer', 'created_at' => 'datetime'];

    public function isFromMentee(): bool
    {
        return strtolower((string) $this->author) === 'mentee';
    }

    public function mentee()
    {
        return $this->belongsTo(Mentee::class, 'mentee_id', 'mentee_id');
    }
}

<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Mentee extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'mentee_id';

    protected $fillable = ['mentee_id', 'name', 'email', 'mentor_email', 'pin_hash', 'salt', 'start_date', 'status', 'ended_at', 'created_at', 'last_access_at'];

    protected $casts = ['start_date' => 'date', 'ended_at' => 'datetime', 'created_at' => 'datetime', 'last_access_at' => 'datetime'];

    public function responses(): HasMany
    {
        return $this->hasMany(Response::class, 'mentee_id', 'mentee_id');
    }

    public function toArray(): array
    {
        return [
            'MenteeId' => $this->mentee_id,
            'Name' => $this->name,
            'Email' => $this->email,
            'MentorEmail' => $this->mentor_email,
            'StartDate' => $this->start_date?->toDateString(),
            'CreatedAt' => $this->created_at?->toISOString(),
        ];
    }
}

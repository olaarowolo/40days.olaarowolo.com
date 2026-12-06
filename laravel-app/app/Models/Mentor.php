<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Mentor extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'mentor_id';

    protected $fillable = ['mentor_id', 'name', 'email', 'pin_hash', 'salt', 'created_at'];

    protected $casts = ['created_at' => 'datetime'];

    public function mentees(): HasMany
    {
        return $this->hasMany(Mentee::class, 'mentor_email', 'email');
    }
}

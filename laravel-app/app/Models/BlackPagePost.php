<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class BlackPagePost extends Model
{
    public $timestamps = false;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $primaryKey = 'post_id';

    protected $table = 'black_page';

    protected $fillable = ['post_id', 'mentee_id', 'author_name', 'day', 'third_question', 'created_at'];

    protected $casts = ['day' => 'integer', 'created_at' => 'datetime'];
}

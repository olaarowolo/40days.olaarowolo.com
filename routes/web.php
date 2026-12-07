<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => view('app'));

Route::redirect('/40-days-purpose-driven-life', 'https://40days.olaarowolo.com/', 301);

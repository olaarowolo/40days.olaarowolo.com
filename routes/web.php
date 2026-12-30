<?php

use App\Http\Controllers\CertificateController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => view('app'));

Route::get('/certificate/{code}', CertificateController::class)->name('certificate');

Route::view('/about', 'about')->name('about');

Route::redirect('/40-days-purpose-driven-life', 'https://40days.olaarowolo.com/', 301);

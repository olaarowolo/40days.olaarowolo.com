<?php

use App\Http\Controllers\Api\RpcController;
use Illuminate\Support\Facades\Route;

Route::post('server/{function}', RpcController::class)->name('rpc');

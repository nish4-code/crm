<?php

use App\Http\Controllers\Api\V1\AvisoIngestaController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')
    ->middleware(['auth.dispositivo', 'throttle:dispositivo-avisos'])
    ->group(function (): void {
        Route::post('/avisos', [AvisoIngestaController::class, 'store'])->name('api.v1.avisos.store');
    });

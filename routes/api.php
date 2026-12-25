<?php

use App\Http\Controllers\Api\V1\NotificationIngestController;
use App\Http\Controllers\Api\V1\PublicApiController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')
    ->middleware(['auth.device', 'throttle:device-notifications'])
    ->group(function (): void {
        Route::post('/notifications', [NotificationIngestController::class, 'store'])->name('api.v1.notifications.store');
    });

Route::prefix('v1')
    ->middleware(['auth.company.api'])
    ->group(function (): void {
        Route::get('/clients', [PublicApiController::class, 'indexClients']);
        Route::post('/clients', [PublicApiController::class, 'storeClient']);
        Route::get('/debts', [PublicApiController::class, 'indexDebts']);
        Route::post('/debts', [PublicApiController::class, 'storeDebt']);
        Route::get('/payments', [PublicApiController::class, 'indexPayments']);
    });

<?php

use App\Http\Controllers\Api\V1\AvisoIngestaController;
use App\Http\Controllers\Api\V1\PublicApiController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')
    ->middleware(['auth.dispositivo', 'throttle:dispositivo-avisos'])
    ->group(function (): void {
        Route::post('/avisos', [AvisoIngestaController::class, 'store'])->name('api.v1.avisos.store');
    });

Route::prefix('v1')
    ->middleware(['auth.empresa.api'])
    ->group(function (): void {
        Route::get('/clientes', [PublicApiController::class, 'indexClientes']);
        Route::post('/clientes', [PublicApiController::class, 'storeCliente']);
        Route::get('/deudas', [PublicApiController::class, 'indexDeudas']);
        Route::post('/deudas', [PublicApiController::class, 'storeDeuda']);
        Route::get('/pagos', [PublicApiController::class, 'indexPagos']);
    });

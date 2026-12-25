<?php

use App\Http\Controllers\Web\AuthController;
use App\Http\Controllers\Web\ClienteController;
use App\Http\Controllers\Web\CuentaDispositivoController;
use App\Http\Controllers\Web\DashboardController;
use App\Http\Controllers\Web\DeudaController;
use App\Http\Controllers\Web\ReporteController;
use App\Http\Controllers\Web\RevisionController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => redirect()->route('dashboard'));

Route::middleware('guest')->group(function (): void {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.store');
});

Route::middleware(['auth', 'empresa.context'])->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    Route::get('/revision', [RevisionController::class, 'index'])->name('revision.index');
    Route::post('/revision/{pago}/asignar', [RevisionController::class, 'asignar'])->name('revision.asignar');
    Route::post('/revision/{pago}/ignorar', [RevisionController::class, 'ignorar'])->name('revision.ignorar');
    Route::post('/revision/{pago}/deshacer', [RevisionController::class, 'deshacer'])->name('revision.deshacer');

    Route::get('/clientes', [ClienteController::class, 'index'])->name('clientes.index');
    Route::post('/clientes', [ClienteController::class, 'store'])->name('clientes.store');
    Route::get('/clientes/plantilla', [ClienteController::class, 'downloadTemplate'])->name('clientes.template');
    Route::post('/clientes/importar', [ClienteController::class, 'import'])->name('clientes.import');
    Route::put('/clientes/{cliente}', [ClienteController::class, 'update'])->name('clientes.update');
    Route::post('/clientes/{cliente}/aliases', [ClienteController::class, 'storeAlias'])->name('clientes.aliases.store');
    Route::delete('/clientes/{cliente}/aliases/{alias}', [ClienteController::class, 'destroyAlias'])->name('clientes.aliases.destroy');

    Route::get('/deudas', [DeudaController::class, 'index'])->name('deudas.index');
    Route::post('/deudas', [DeudaController::class, 'store'])->name('deudas.store');
    Route::get('/deudas/plantilla', [DeudaController::class, 'downloadTemplate'])->name('deudas.template');
    Route::post('/deudas/importar', [DeudaController::class, 'import'])->name('deudas.import');

    Route::get('/reportes', [ReporteController::class, 'index'])->name('reportes.index');
    Route::get('/reportes/exportar/cobranzas', [ReporteController::class, 'exportCobranzas'])->name('reportes.export.cobranzas');
    Route::get('/reportes/exportar/deudas', [ReporteController::class, 'exportDeudas'])->name('reportes.export.deudas');

    Route::get('/configuracion/cuentas', [CuentaDispositivoController::class, 'index'])->name('configuracion.cuentas');
    Route::post('/configuracion/cuentas', [CuentaDispositivoController::class, 'storeCuenta'])->name('configuracion.cuentas.store');
    Route::put('/configuracion/cuentas/{cuenta}', [CuentaDispositivoController::class, 'updateCuenta'])->name('configuracion.cuentas.update');
    Route::post('/configuracion/dispositivos', [CuentaDispositivoController::class, 'storeDispositivo'])->name('configuracion.dispositivos.store');
    Route::patch('/configuracion/dispositivos/{dispositivo}/toggle', [CuentaDispositivoController::class, 'toggleDispositivo'])->name('configuracion.dispositivos.toggle');
});

<?php

use App\Http\Controllers\Web\AlertaConfigController;
use App\Http\Controllers\Web\AuthController;
use App\Http\Controllers\Web\CajaController;
use App\Http\Controllers\Web\ClienteController;
use App\Http\Controllers\Web\CobranzaController;
use App\Http\Controllers\Web\CrmSoporteController;
use App\Http\Controllers\Web\CuentaDispositivoController;
use App\Http\Controllers\Web\DashboardController;
use App\Http\Controllers\Web\DeudaAjusteController;
use App\Http\Controllers\Web\DeudaController;
use App\Http\Controllers\Web\EquipoController;
use App\Http\Controllers\Web\IntegracionController;
use App\Http\Controllers\Web\NotificacionFeedController;
use App\Http\Controllers\Web\PerfilController;
use App\Http\Controllers\Web\PortalClienteController;
use App\Http\Controllers\Web\PromesaPagoController;
use App\Http\Controllers\Web\ReciboController;
use App\Http\Controllers\Web\ReglaCobranzaController;
use App\Http\Controllers\Web\ReporteController;
use App\Http\Controllers\Web\RevisionController;
use App\Http\Controllers\Web\SearchController;
use App\Http\Controllers\Web\SistemaController;
use App\Http\Controllers\Web\SuperadminController;
use App\Http\Controllers\Web\SuscripcionController;
use App\Http\Controllers\Web\VoucherPortalController;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => redirect()->route('dashboard'));
Route::get('/portal/{token}', [PortalClienteController::class, 'show'])->name('portal.show');
Route::post('/portal/{token}/voucher', [PortalClienteController::class, 'storeVoucher'])->name('portal.voucher');
Route::get('/portal/{token}/recibo/{deudaId}', [ReciboController::class, 'showPublic'])->name('portal.recibo');

Route::middleware('guest')->group(function (): void {
    Route::get('/login', [AuthController::class, 'showLogin'])->name('login');
    Route::post('/login', [AuthController::class, 'login'])->name('login.store');
});

Route::middleware(['auth', 'empresa.context'])->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout'])->name('logout');

    Route::get('/dashboard', [DashboardController::class, 'index'])->name('dashboard');

    Route::get('/notificaciones/feed', [NotificacionFeedController::class, 'feed'])->name('notificaciones.feed');
    Route::post('/notificaciones/leer', [NotificacionFeedController::class, 'marcarLeidas'])->name('notificaciones.leer');

    Route::get('/perfil', [PerfilController::class, 'index'])->name('perfil.index');
    Route::put('/perfil/datos', [PerfilController::class, 'updateDatos'])->name('perfil.datos');
    Route::put('/perfil/password', [PerfilController::class, 'updatePassword'])->name('perfil.password');
    Route::delete('/perfil/sesiones', [PerfilController::class, 'cerrarOtrasSesiones'])->name('perfil.sesiones');

    Route::get('/buscar/clientes', [SearchController::class, 'clientes'])->name('buscar.clientes');
    Route::get('/buscar/deudas-disponibles', [SearchController::class, 'deudasDisponibles'])->name('buscar.deudas');

    Route::get('/revision', [RevisionController::class, 'index'])->name('revision.index');
    Route::post('/revision/{pago}/asignar', [RevisionController::class, 'asignar'])->name('revision.asignar');
    Route::post('/revision/{pago}/aplicar-multiple', [RevisionController::class, 'aplicarMultiple'])->name('revision.aplicar_multiple');
    Route::post('/revision/{pago}/ignorar', [RevisionController::class, 'ignorar'])->name('revision.ignorar');
    Route::post('/revision/{pago}/deshacer', [RevisionController::class, 'deshacer'])->name('revision.deshacer');
    Route::post('/revision/importar-extracto', [RevisionController::class, 'importarExtracto'])->name('revision.importar_extracto');
    Route::get('/revision/vouchers', [VoucherPortalController::class, 'index'])->name('revision.vouchers');
    Route::post('/revision/vouchers/{voucher}/aprobar', [VoucherPortalController::class, 'aprobar'])->name('revision.vouchers.aprobar');
    Route::post('/revision/vouchers/{voucher}/rechazar', [VoucherPortalController::class, 'rechazar'])->name('revision.vouchers.rechazar');

    Route::get('/clientes', [ClienteController::class, 'index'])->name('clientes.index');
    Route::post('/clientes', [ClienteController::class, 'store'])->name('clientes.store');
    Route::get('/clientes/plantilla', [ClienteController::class, 'downloadTemplate'])->name('clientes.template');
    Route::post('/clientes/importar', [ClienteController::class, 'import'])->name('clientes.import');
    Route::get('/clientes/{cliente}', [ClienteController::class, 'show'])->name('clientes.show');
    Route::put('/clientes/{cliente}', [ClienteController::class, 'update'])->name('clientes.update');
    Route::patch('/clientes/{cliente}/toggle', [ClienteController::class, 'toggle'])->name('clientes.toggle');
    Route::post('/clientes/{cliente}/aliases', [ClienteController::class, 'storeAlias'])->name('clientes.aliases.store');
    Route::delete('/clientes/{cliente}/aliases/{alias}', [ClienteController::class, 'destroyAlias'])->name('clientes.aliases.destroy');
    Route::post('/clientes/{cliente}/gestiones', [CrmSoporteController::class, 'storeGestion'])->name('clientes.gestiones.store');

    Route::get('/deudas', [DeudaController::class, 'index'])->name('deudas.index');
    Route::post('/deudas', [DeudaController::class, 'store'])->name('deudas.store');
    Route::post('/deudas/acciones-masivas', [DeudaController::class, 'accionesMasivas'])->name('deudas.masivas');
    Route::get('/deudas/plantilla', [DeudaController::class, 'downloadTemplate'])->name('deudas.template');
    Route::post('/deudas/importar', [DeudaController::class, 'import'])->name('deudas.import');
    Route::get('/deudas/{deuda}', [DeudaController::class, 'show'])->name('deudas.show');
    Route::put('/deudas/{deuda}', [DeudaController::class, 'update'])->name('deudas.update');
    Route::post('/deudas/{deuda}/pagar-manual', [DeudaController::class, 'pagarManual'])->name('deudas.pagar_manual');
    Route::patch('/deudas/{deuda}/anular', [DeudaController::class, 'anular'])->name('deudas.anular');
    Route::post('/deudas/{deuda}/ajustes', [DeudaAjusteController::class, 'store'])->name('deudas.ajustes.store');
    Route::post('/deudas/{deuda}/fraccionar', [PromesaPagoController::class, 'fraccionar'])->name('deudas.fraccionar');
    Route::patch('/deudas/{deuda}/cobrador', [CobranzaController::class, 'asignarCobrador'])->name('deudas.cobrador');
    Route::get('/deudas/{deuda}/recibo', [ReciboController::class, 'show'])->name('deudas.recibo');

    Route::get('/caja', [CajaController::class, 'index'])->name('caja.index');
    Route::post('/caja/abrir', [CajaController::class, 'abrir'])->name('caja.abrir');
    Route::post('/caja/{turno}/cerrar', [CajaController::class, 'cerrar'])->name('caja.cerrar');
    Route::post('/caja/movimientos', [CajaController::class, 'storeMovimiento'])->name('caja.movimientos.store');
    Route::delete('/caja/movimientos/{movimiento}', [CajaController::class, 'destroyMovimiento'])->name('caja.movimientos.destroy');

    Route::get('/suscripciones', [SuscripcionController::class, 'index'])->name('suscripciones.index');
    Route::post('/suscripciones/planes', [SuscripcionController::class, 'storePlan'])->name('suscripciones.planes.store');
    Route::post('/suscripciones', [SuscripcionController::class, 'storeSuscripcion'])->name('suscripciones.store');
    Route::patch('/suscripciones/{suscripcion}/estado', [SuscripcionController::class, 'updateEstado'])->name('suscripciones.estado');
    Route::post('/suscripciones/{suscripcion}/generar-cuota', [SuscripcionController::class, 'generarCuotaIndividual'])->name('suscripciones.generar_individual');
    Route::post('/suscripciones/generar-ciclo', [SuscripcionController::class, 'generarCiclo'])->name('suscripciones.generar_ciclo');

    Route::get('/cobranza', [CobranzaController::class, 'index'])->name('cobranza.index');
    Route::post('/cobranza/plantillas', [CobranzaController::class, 'storePlantilla'])->name('cobranza.plantillas.store');
    Route::post('/cobranza/deudas/{deuda}/recordatorio', [CobranzaController::class, 'enviarRecordatorio'])->name('cobranza.recordatorio');
    Route::post('/cobranza/reglas', [ReglaCobranzaController::class, 'store'])->name('cobranza.reglas.store');
    Route::patch('/cobranza/reglas/{regla}/toggle', [ReglaCobranzaController::class, 'toggle'])->name('cobranza.reglas.toggle');
    Route::delete('/cobranza/reglas/{regla}', [ReglaCobranzaController::class, 'destroy'])->name('cobranza.reglas.destroy');
    Route::post('/cobranza/reglas/ejecutar', [ReglaCobranzaController::class, 'ejecutarAhora'])->name('cobranza.reglas.ejecutar');

    Route::get('/promesas', [PromesaPagoController::class, 'index'])->name('promesas.index');
    Route::post('/promesas', [PromesaPagoController::class, 'store'])->name('promesas.store');
    Route::patch('/promesas/{promesa}/estado', [PromesaPagoController::class, 'updateEstado'])->name('promesas.estado');

    Route::get('/tickets', [CrmSoporteController::class, 'indexTickets'])->name('tickets.index');
    Route::post('/tickets', [CrmSoporteController::class, 'storeTicket'])->name('tickets.store');
    Route::patch('/tickets/{ticket}/estado', [CrmSoporteController::class, 'updateTicketEstado'])->name('tickets.estado');

    Route::get('/reportes', [ReporteController::class, 'index'])->name('reportes.index');
    Route::get('/reportes/exportar/cobranzas', [ReporteController::class, 'exportCobranzas'])->name('reportes.export.cobranzas');
    Route::get('/reportes/exportar/deudas', [ReporteController::class, 'exportDeudas'])->name('reportes.export.deudas');
    Route::get('/reportes/exportar/cierre-diario', [ReporteController::class, 'exportCierreDiario'])->name('reportes.export.cierre');

    Route::get('/configuracion/cuentas', [CuentaDispositivoController::class, 'index'])->name('configuracion.cuentas');
    Route::post('/configuracion/cuentas', [CuentaDispositivoController::class, 'storeCuenta'])->name('configuracion.cuentas.store');
    Route::put('/configuracion/cuentas/{cuenta}', [CuentaDispositivoController::class, 'updateCuenta'])->name('configuracion.cuentas.update');
    Route::patch('/configuracion/cuentas/{cuenta}/toggle', [CuentaDispositivoController::class, 'toggleCuenta'])->name('configuracion.cuentas.toggle');
    Route::post('/configuracion/dispositivos', [CuentaDispositivoController::class, 'storeDispositivo'])->name('configuracion.dispositivos.store');
    Route::patch('/configuracion/dispositivos/{dispositivo}/toggle', [CuentaDispositivoController::class, 'toggleDispositivo'])->name('configuracion.dispositivos.toggle');
    Route::post('/configuracion/dispositivos/{dispositivo}/rotar-token', [CuentaDispositivoController::class, 'rotarToken'])->name('configuracion.dispositivos.rotar');

    Route::get('/configuracion/equipo', [EquipoController::class, 'index'])->name('configuracion.equipo');
    Route::post('/configuracion/equipo/usuarios', [EquipoController::class, 'storeUsuario'])->name('configuracion.equipo.usuarios.store');
    Route::patch('/configuracion/equipo/usuarios/{usuario}/rol', [EquipoController::class, 'updateRol'])->name('configuracion.equipo.usuarios.rol');
    Route::patch('/configuracion/equipo/usuarios/{usuario}/toggle', [EquipoController::class, 'toggleUsuario'])->name('configuracion.equipo.usuarios.toggle');
    Route::post('/configuracion/equipo/sucursales', [EquipoController::class, 'storeSucursal'])->name('configuracion.equipo.sucursales.store');

    Route::get('/configuracion/integraciones', [IntegracionController::class, 'index'])->name('configuracion.integraciones');
    Route::post('/configuracion/integraciones/webhooks', [IntegracionController::class, 'storeWebhook'])->name('configuracion.integraciones.webhooks.store');
    Route::patch('/configuracion/integraciones/webhooks/{webhook}/toggle', [IntegracionController::class, 'toggleWebhook'])->name('configuracion.integraciones.webhooks.toggle');
    Route::post('/configuracion/integraciones/webhooks/{webhook}/test', [IntegracionController::class, 'testWebhook'])->name('configuracion.integraciones.webhooks.test');
    Route::delete('/configuracion/integraciones/webhooks/{webhook}', [IntegracionController::class, 'destroyWebhook'])->name('configuracion.integraciones.webhooks.destroy');
    Route::post('/configuracion/integraciones/api-tokens', [IntegracionController::class, 'storeApiToken'])->name('configuracion.integraciones.tokens.store');
    Route::delete('/configuracion/integraciones/api-tokens/{apiToken}', [IntegracionController::class, 'destroyApiToken'])->name('configuracion.integraciones.tokens.destroy');

    Route::get('/superadmin', [SuperadminController::class, 'index'])->name('superadmin.index');
    Route::post('/superadmin/empresas', [SuperadminController::class, 'storeEmpresa'])->name('superadmin.empresas.store');
    Route::patch('/superadmin/empresas/{empresa}/toggle', [SuperadminController::class, 'toggleEmpresa'])->name('superadmin.empresas.toggle');

    Route::get('/configuracion/alertas', [AlertaConfigController::class, 'index'])->name('configuracion.alertas');
    Route::put('/configuracion/alertas', [AlertaConfigController::class, 'update'])->name('configuracion.alertas.update');
    Route::post('/configuracion/alertas/test-correo', [AlertaConfigController::class, 'testCorreo'])->name('configuracion.alertas.test_correo');
    Route::post('/configuracion/alertas/test-telegram', [AlertaConfigController::class, 'testTelegram'])->name('configuracion.alertas.test_telegram');

    Route::get('/configuracion/sistema', [SistemaController::class, 'index'])->name('configuracion.sistema');
});

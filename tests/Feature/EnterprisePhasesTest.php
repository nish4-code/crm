<?php

namespace Tests\Feature;

use App\Enums\DeudaEstado;
use App\Enums\PagoEstado;
use App\Models\AvisoCrudo;
use App\Models\Cliente;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\Dispositivo;
use App\Models\Empresa;
use App\Models\PagoRecibido;
use App\Models\Plan;
use App\Models\Suscripcion;
use App\Models\User;
use App\Services\Webhooks\WebhookDispatcherService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EnterprisePhasesTest extends TestCase
{
    use RefreshDatabase;

    private Empresa $empresa;

    private User $user;

    private CuentaReceptora $cuenta;

    private Dispositivo $dispositivo;

    protected function setUp(): void
    {
        parent::setUp();

        $this->empresa = Empresa::query()->create([
            'nombre' => 'Empresa Enterprise',
            'slug' => 'empresa-enterprise',
            'ruc' => '20601234567',
            'activo' => true,
        ]);

        $this->user = User::query()->create([
            'empresa_id' => $this->empresa->id,
            'name' => 'Admin Enterprise',
            'email' => 'admin@enterprise.pe',
            'password' => bcrypt('password'),
            'rol' => 'admin',
            'activo' => true,
        ]);

        $this->cuenta = CuentaReceptora::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre' => 'Yape Enterprise',
            'proveedor' => 'yape',
            'identificador' => '999111222',
            'activo' => true,
        ]);

        $this->dispositivo = Dispositivo::query()->create([
            'empresa_id' => $this->empresa->id,
            'cuenta_receptora_id' => $this->cuenta->id,
            'nombre' => 'Android Enterprise',
            'api_key_hash' => hash('sha256', 'dev_enterprise_token_001'),
            'api_key_prefix' => 'dev_enterpri',
            'activo' => true,
        ]);
    }

    public function test_phase_2_multi_debt_partial_payment_saldo_favor_and_undo(): void
    {
        $cliente = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Ana Torres',
            'documento' => '45123456',
            'activo' => true,
        ]);

        $deuda1 = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota enero',
            'monto_cents' => 7000,
            'vencimiento' => '2026-01-15',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $deuda2 = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota febrero',
            'monto_cents' => 7000,
            'vencimiento' => '2026-02-15',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $aviso = AvisoCrudo::query()->create([
            'empresa_id' => $this->empresa->id,
            'dispositivo_id' => $this->dispositivo->id,
            'cuenta_receptora_id' => $this->cuenta->id,
            'app_origen' => 'yape',
            'titulo_raw' => 'Yape!',
            'cuerpo_raw' => 'Yape! Ana Torres te envio un pago por S/ 120.00',
            'payload_raw' => [],
            'hash_dedupe' => hash('sha256', 'aviso-multi-1'),
            'estado_proceso' => 'procesado',
        ]);

        $pago = PagoRecibido::query()->create([
            'empresa_id' => $this->empresa->id,
            'aviso_crudo_id' => $aviso->id,
            'cuenta_receptora_id' => $this->cuenta->id,
            'proveedor' => 'yape',
            'pagador_raw' => 'Ana Torres',
            'pagador_normalizado' => 'ana torres',
            'monto_cents' => 12000,
            'fecha_pago' => now(),
            'estado' => PagoEstado::EnRevision,
        ]);

        $this->actingAs($this->user)
            ->post("/revision/{$pago->id}/aplicar-multiple", [
                'aplicaciones' => [
                    ['deuda_id' => $deuda1->id, 'monto_cents' => 7000],
                    ['deuda_id' => $deuda2->id, 'monto_cents' => 4000],
                ],
                'guardar_alias' => true,
                'enviar_excedente_saldo_favor' => true,
            ])
            ->assertRedirect();

        $this->assertSame(DeudaEstado::Pagada, $deuda1->fresh()->estado);
        $this->assertSame(0, $deuda1->fresh()->saldo_pendiente_cents);
        $this->assertSame(DeudaEstado::ParcialmentePagada, $deuda2->fresh()->estado);
        $this->assertSame(4000, $deuda2->fresh()->monto_pagado_cents);
        $this->assertSame(3000, $deuda2->fresh()->saldo_pendiente_cents);
        $this->assertSame(1000, $cliente->fresh()->saldo_favor_cents);

        $this->actingAs($this->user)
            ->post("/revision/{$pago->id}/deshacer")
            ->assertRedirect();

        $this->assertSame(DeudaEstado::Pendiente, $deuda1->fresh()->estado);
        $this->assertSame(DeudaEstado::Pendiente, $deuda2->fresh()->estado);
        $this->assertSame(7000, $deuda2->fresh()->saldo_pendiente_cents);
        $this->assertSame(0, $cliente->fresh()->saldo_favor_cents);
    }

    public function test_phase_3_subscriptions_collections_and_public_portal(): void
    {
        $cliente = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Luis Ramos',
            'documento' => '44112233',
            'telefono' => '987654321',
            'activo' => true,
        ]);

        $this->actingAs($this->user)
            ->post('/suscripciones/planes', [
                'nombre' => 'Fibra 200 Mbps',
                'monto_soles' => '89.90',
                'periodicidad' => 'mensual',
                'dia_vencimiento_default' => 10,
                'mora_diaria_soles' => '1.00',
            ])
            ->assertRedirect();

        $plan = Plan::withoutGlobalScope('empresa')->firstOrFail();
        $this->assertSame(8990, $plan->monto_cents);

        $this->actingAs($this->user)
            ->post('/suscripciones', [
                'cliente_id' => $cliente->id,
                'plan_id' => $plan->id,
                'fecha_inicio' => now()->format('Y-m-d'),
                'proximo_vencimiento' => now()->format('Y-m-d'),
                'dia_vencimiento' => 10,
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/suscripciones/generar-ciclo')
            ->assertRedirect();

        $deuda = Deuda::withoutGlobalScope('empresa')->where('cliente_id', $cliente->id)->firstOrFail();
        $this->assertSame(8990, $deuda->monto_cents);
        $this->assertNotNull(Suscripcion::withoutGlobalScope('empresa')->first()->ultimo_periodo_generado);

        $this->actingAs($this->user)
            ->post("/cobranza/deudas/{$deuda->id}/recordatorio", [
                'canal' => 'whatsapp',
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('notificaciones_cobranza', [
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'deuda_id' => $deuda->id,
            'canal' => 'whatsapp',
        ]);

        $this->get('/portal/'.$cliente->portal_token)->assertOk();
    }

    public function test_phase_4_and_5_team_webhooks_and_system_health(): void
    {
        $this->actingAs($this->user)
            ->post('/configuracion/equipo/sucursales', [
                'nombre' => 'Sede Sur',
                'codigo' => 'LIM-SUR',
                'direccion' => 'Av. Principal 123',
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/configuracion/equipo/usuarios', [
                'name' => 'Operador Uno',
                'email' => 'operador1@enterprise.pe',
                'password' => 'secreto123',
                'rol' => 'operador',
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/configuracion/integraciones/webhooks', [
                'nombre' => 'MikroTik Reconexion',
                'url' => 'https://example.com/webhook',
                'eventos' => ['pago.conciliado', 'deuda.pagada'],
            ])
            ->assertRedirect();

        $dispatcher = app(WebhookDispatcherService::class);
        $this->assertSame(
            hash_hmac('sha256', '{"ok":true}', 'secret'),
            $dispatcher->signPayload('{"ok":true}', 'secret')
        );

        $this->actingAs($this->user)->get('/suscripciones')->assertOk();
        $this->actingAs($this->user)->get('/cobranza')->assertOk();
        $this->actingAs($this->user)->get('/configuracion/equipo')->assertOk();
        $this->actingAs($this->user)->get('/configuracion/integraciones')->assertOk();
        $this->actingAs($this->user)->get('/configuracion/sistema')->assertOk();

        $this->artisan('crm:generar-cuotas')->assertSuccessful();
        $this->artisan('crm:verificar-dispositivos')->assertSuccessful();
    }

    public function test_manual_payment_annulment_and_bulk_actions_on_deudas(): void
    {
        $cliente = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'María Salazar',
            'documento' => '45990011',
            'telefono' => '988776655',
            'activo' => true,
        ]);

        $deudaParcial = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota marzo',
            'monto_cents' => 10000,
            'vencimiento' => '2026-03-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $deudaAnular = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota duplicada',
            'monto_cents' => 5000,
            'vencimiento' => '2026-03-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $deudaMasiva = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota abril',
            'monto_cents' => 8000,
            'vencimiento' => '2026-04-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->actingAs($this->user)
            ->post("/deudas/{$deudaParcial->id}/pagar-manual", [
                'monto_soles' => '40.00',
                'metodo' => 'efectivo',
                'nota' => 'Abono en caja',
            ])
            ->assertRedirect();

        $this->assertSame(DeudaEstado::ParcialmentePagada, $deudaParcial->fresh()->estado);
        $this->assertSame(6000, $deudaParcial->fresh()->saldo_pendiente_cents);

        $this->actingAs($this->user)
            ->patch("/deudas/{$deudaAnular->id}/anular")
            ->assertRedirect();

        $this->assertSame(DeudaEstado::Anulada, $deudaAnular->fresh()->estado);
        $this->assertSame(0, $deudaAnular->fresh()->saldo_pendiente_cents);

        $this->actingAs($this->user)
            ->post('/deudas/acciones-masivas', [
                'accion' => 'marcar_pagadas',
                'deuda_ids' => [$deudaMasiva->id],
            ])
            ->assertRedirect();

        $this->assertSame(DeudaEstado::Pagada, $deudaMasiva->fresh()->estado);
        $this->assertSame(0, $deudaMasiva->fresh()->saldo_pendiente_cents);
    }

    public function test_full_detail_pages_and_row_actions(): void
    {
        $cliente = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Jorge Quispe',
            'documento' => '46112233',
            'telefono' => '991122334',
            'activo' => true,
        ]);

        $deuda = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota mayo',
            'monto_cents' => 9500,
            'vencimiento' => '2026-05-15',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->actingAs($this->user)->get("/clientes/{$cliente->id}")->assertOk();
        $this->actingAs($this->user)->get("/deudas/{$deuda->id}")->assertOk();

        $this->actingAs($this->user)
            ->put("/deudas/{$deuda->id}", [
                'concepto' => 'Cuota mayo actualizada',
                'vencimiento' => '2026-05-20',
            ])
            ->assertRedirect();

        $this->assertSame('Cuota mayo actualizada', $deuda->fresh()->concepto);

        $this->actingAs($this->user)
            ->patch("/clientes/{$cliente->id}/toggle")
            ->assertRedirect();
        $this->assertFalse($cliente->fresh()->activo);

        $oldHash = $this->dispositivo->api_key_hash;
        $this->actingAs($this->user)
            ->post("/configuracion/dispositivos/{$this->dispositivo->id}/rotar-token")
            ->assertRedirect();
        $this->assertNotSame($oldHash, $this->dispositivo->fresh()->api_key_hash);
    }

    public function test_profile_notifications_feed_and_daily_cash_closing(): void
    {
        $this->actingAs($this->user)->get('/perfil')->assertOk();

        $this->actingAs($this->user)
            ->put('/perfil/datos', [
                'name' => 'Admin Actualizado',
                'email' => $this->user->email,
                'densidad_tabla' => 'compacta',
            ])
            ->assertRedirect();

        $this->assertSame('compacta', $this->user->fresh()->densidad_tabla);

        $this->actingAs($this->user)
            ->put('/perfil/password', [
                'current_password' => 'password',
                'password' => 'nuevaClave2027',
                'password_confirmation' => 'nuevaClave2027',
            ])
            ->assertRedirect();

        $feed = $this->actingAs($this->user)
            ->getJson('/notificaciones/feed')
            ->assertOk()
            ->assertJsonStructure(['pending_review_count', 'unread_count', 'checked_at', 'items']);

        $this->assertIsInt($feed->json('pending_review_count'));

        $this->actingAs($this->user)
            ->postJson('/notificaciones/leer')
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertNotNull($this->user->fresh()->notificaciones_leidas_at);

        $this->actingAs($this->user)
            ->get('/reportes/exportar/cierre-diario?fecha='.now()->format('Y-m-d'))
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }

    public function test_payment_alerts_configuration_email_and_telegram(): void
    {
        \Illuminate\Support\Facades\Http::fake([
            'api.telegram.org/*' => \Illuminate\Support\Facades\Http::response(['ok' => true], 200),
        ]);

        $this->actingAs($this->user)->get('/configuracion/alertas')->assertOk();

        $this->actingAs($this->user)
            ->put('/configuracion/alertas', [
                'correo_habilitado' => true,
                'correo_remitente_nombre' => 'Kobra Alertas',
                'correo_remitente_email' => 'alertas@enterprise.pe',
                'usuarios_destinatarios' => [$this->user->id],
                'correos_adicionales' => 'gerencia@enterprise.pe, contador@enterprise.pe',
                'telegram_habilitado' => true,
                'telegram_bot_token' => '123456:fake-bot-token',
                'telegram_chat_id' => '-100999888777',
                'eventos' => ['pago.auto_conciliado', 'pago.en_revision', 'pago.manual'],
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/configuracion/alertas/test-correo')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->actingAs($this->user)
            ->post('/configuracion/alertas/test-telegram')
            ->assertRedirect()
            ->assertSessionHas('success');

        $cliente = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Rosa Mendoza',
            'documento' => '47889900',
            'activo' => true,
        ]);

        $deuda = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota junio',
            'monto_cents' => 6000,
            'vencimiento' => '2026-06-15',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->actingAs($this->user)
            ->post("/deudas/{$deuda->id}/pagar-manual", [
                'monto_soles' => '60.00',
                'metodo' => 'efectivo',
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('auditoria_eventos', [
            'empresa_id' => $this->empresa->id,
            'evento' => 'alerta.enviada',
        ]);
    }

    public function test_v2_public_api_cash_shift_receipt_voucher_and_superadmin(): void
    {
        $plainApiToken = 'kbr_test_public_api_token_1234567890';
        \App\Models\ApiTokenEmpresa::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre' => 'ERP Test',
            'token_hash' => hash('sha256', $plainApiToken),
            'token_prefix' => substr($plainApiToken, 0, 14),
            'permisos' => ['clientes:rw', 'deudas:rw', 'pagos:r'],
            'activo' => true,
        ]);

        $createdClient = $this->withToken($plainApiToken)
            ->postJson('/api/v1/clientes', [
                'nombre_completo' => 'Cliente API Externo',
                'documento' => '48112233',
            ])
            ->assertCreated();

        $clienteId = (string) $createdClient->json('data.id');

        $createdDebt = $this->withToken($plainApiToken)
            ->postJson('/api/v1/deudas', [
                'cliente_id' => $clienteId,
                'concepto' => 'Cuota API',
                'monto_cents' => 12500,
                'vencimiento' => '2026-07-15',
            ])
            ->assertCreated();

        $deudaId = (string) $createdDebt->json('data.id');
        $this->withToken($plainApiToken)->getJson('/api/v1/pagos')->assertOk();

        $this->actingAs($this->user)->get("/deudas/{$deudaId}/recibo")->assertOk();

        $this->actingAs($this->user)
            ->post('/caja/abrir', ['monto_inicial_soles' => '100.00'])
            ->assertRedirect();

        $turno = \App\Models\TurnoCaja::withoutGlobalScope('empresa')->firstOrFail();

        $this->actingAs($this->user)
            ->post("/caja/{$turno->id}/cerrar", ['efectivo_contado_soles' => '100.00'])
            ->assertRedirect();

        $this->assertSame('cerrado', $turno->fresh()->estado);
        $this->assertSame(0, $turno->fresh()->diferencia_cents);

        $cliente = Cliente::withoutGlobalScope('empresa')->findOrFail($clienteId);
        $this->post("/portal/{$cliente->portal_token}/voucher", [
            'canal' => 'yape',
            'numero_operacion' => '00991122',
            'monto_soles' => '125.00',
        ])->assertRedirect();

        $this->assertDatabaseHas('vouchers_portal', [
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $clienteId,
            'numero_operacion' => '00991122',
            'monto_cents' => 12500,
        ]);

        $this->actingAs($this->user)->get('/superadmin')->assertOk();
        $this->artisan('crm:procesar-cobranza')->assertSuccessful();
    }

    public function test_v3_competitive_modules_end_to_end(): void
    {
        $cliente = Cliente::withoutGlobalScope('empresa')->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Sofía Paredes Ruiz',
            'documento' => '45990011',
            'telefono' => '999888777',
            'activo' => true,
        ]);

        $deuda1 = Deuda::withoutGlobalScope('empresa')->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota Fibra Marzo',
            'monto_cents' => 10000,
            'monto_pagado_cents' => 0,
            'saldo_pendiente_cents' => 10000,
            'vencimiento' => '2026-03-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $voucher = \App\Models\VoucherPortal::withoutGlobalScope('empresa')->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'deuda_id' => $deuda1->id,
            'canal' => 'yape',
            'numero_operacion' => 'OP-778899',
            'monto_cents' => 10000,
            'estado' => 'pendiente',
        ]);

        $this->actingAs($this->user)->get('/revision/vouchers')->assertOk();
        $this->actingAs($this->user)->post("/revision/vouchers/{$voucher->id}/aprobar")->assertRedirect();
        $this->assertSame('aprobado', $voucher->fresh()->estado);
        $this->assertSame(DeudaEstado::Pagada, $deuda1->fresh()->estado);

        $deuda2 = Deuda::withoutGlobalScope('empresa')->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota Fibra Abril',
            'monto_cents' => 10000,
            'monto_pagado_cents' => 0,
            'saldo_pendiente_cents' => 10000,
            'vencimiento' => '2026-04-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->actingAs($this->user)->post('/promesas', [
            'deuda_id' => $deuda2->id,
            'fecha_limite' => '2026-04-20',
            'notas' => 'Paga el lunes por Plin',
        ])->assertRedirect();
        $this->actingAs($this->user)->get('/promesas')->assertOk();

        $this->actingAs($this->user)->post("/deudas/{$deuda2->id}/ajustes", [
            'tipo' => 'descuento',
            'monto_soles' => '10.00',
            'motivo' => 'Descuento fidelidad',
        ])->assertRedirect();
        $this->assertSame(9000, $deuda2->fresh()->saldo_pendiente_cents);

        $this->actingAs($this->user)->post("/deudas/{$deuda2->id}/fraccionar", [
            'cuotas' => 3,
            'primera_fecha' => '2026-05-01',
            'frecuencia' => 'mensual',
        ])->assertRedirect();
        $this->assertSame(DeudaEstado::Anulada, $deuda2->fresh()->estado);
        $this->assertSame(
            9000,
            (int) Deuda::withoutGlobalScope('empresa')
                ->where('cliente_id', $cliente->id)
                ->where('estado', DeudaEstado::Pendiente->value)
                ->sum('monto_cents')
        );

        $this->actingAs($this->user)->post('/cobranza/reglas', [
            'nombre' => 'Aviso 3 días antes',
            'dias_relativos' => -3,
            'accion' => 'notificar_whatsapp',
            'canal' => 'whatsapp',
        ])->assertRedirect();

        $this->actingAs($this->user)->post('/caja/abrir', ['monto_inicial_soles' => '200.00'])->assertRedirect();
        $this->actingAs($this->user)->post('/caja/movimientos', [
            'tipo' => 'egreso',
            'categoria' => 'gasto_operativo',
            'monto_soles' => '45.00',
            'descripcion' => 'Movilidad cobranza',
        ])->assertRedirect();

        $turno = \App\Models\TurnoCaja::withoutGlobalScope('empresa')->where('estado', 'abierto')->firstOrFail();
        $this->actingAs($this->user)->post("/caja/{$turno->id}/cerrar", [
            'efectivo_contado_soles' => '155.00',
        ])->assertRedirect();
        $this->assertSame(15500, $turno->fresh()->efectivo_esperado_cents);
        $this->assertSame(0, $turno->fresh()->diferencia_cents);

        $this->actingAs($this->user)->post("/clientes/{$cliente->id}/gestiones", [
            'canal' => 'llamada',
            'resultado' => 'contactado',
            'resumen' => 'Confirmó acuerdo de 3 cuotas',
        ])->assertRedirect();

        $this->actingAs($this->user)->post('/tickets', [
            'cliente_id' => $cliente->id,
            'asunto' => 'Consulta por fraccionamiento',
            'descripcion' => 'Solicita cronograma por WhatsApp',
            'prioridad' => 'media',
        ])->assertRedirect();
        $this->actingAs($this->user)->get('/tickets')->assertOk();
        $this->actingAs($this->user)->get('/reportes')->assertOk();
    }
}

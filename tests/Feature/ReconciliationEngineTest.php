<?php

namespace Tests\Feature;

use App\Enums\DeudaEstado;
use App\Enums\HistorialAccion;
use App\Enums\MotivoRevision;
use App\Enums\PagoEstado;
use App\Models\AvisoCrudo;
use App\Models\Cliente;
use App\Models\ClienteAlias;
use App\Models\ConciliacionHistorial;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\Dispositivo;
use App\Models\Empresa;
use App\Models\PagoRecibido;
use App\Models\User;
use App\Services\Reconciliation\AliasNormalizer;
use App\Services\Reconciliation\ReviewActionService;
use App\Support\EmpresaContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReconciliationEngineTest extends TestCase
{
    use RefreshDatabase;

    private Empresa $empresa;

    private User $user;

    private CuentaReceptora $cuenta;

    private Dispositivo $dispositivo;

    private string $plainToken = 'dev_test_token_123456';

    protected function setUp(): void
    {
        parent::setUp();

        $this->empresa = Empresa::query()->create([
            'nombre' => 'Empresa A',
            'slug' => 'empresa-a',
            'activo' => true,
        ]);

        $this->user = User::query()->create([
            'empresa_id' => $this->empresa->id,
            'name' => 'Operador A',
            'email' => 'operador@empresaa.pe',
            'password' => bcrypt('password'),
            'rol' => 'admin',
            'activo' => true,
        ]);

        $this->cuenta = CuentaReceptora::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre' => 'Yape Principal',
            'proveedor' => 'yape',
            'identificador' => '987654321',
            'titular_alias_propio' => 'Empresa Pro*',
            'activo' => true,
        ]);

        $this->dispositivo = Dispositivo::query()->create([
            'empresa_id' => $this->empresa->id,
            'cuenta_receptora_id' => $this->cuenta->id,
            'nombre' => 'Moto G Prueba',
            'api_key_hash' => hash('sha256', $this->plainToken),
            'api_key_prefix' => substr($this->plainToken, 0, 12),
            'activo' => true,
        ]);
    }

    private function postAviso(string $cuerpo, string $timestamp = '2026-12-24T20:15:00-05:00', ?string $token = null)
    {
        return $this->withHeader('Authorization', 'Bearer '.($token ?? $this->plainToken))
            ->postJson('/api/v1/avisos', [
                'app_origen' => 'com.bcp.innovacxion.yapeapp',
                'titulo' => 'Confirmación de Pago',
                'cuerpo' => $cuerpo,
                'timestamp_dispositivo' => $timestamp,
            ]);
    }

    private function createClienteWithAlias(string $nombre, ?string $alias = null, ?Empresa $empresa = null): Cliente
    {
        $targetEmpresa = $empresa ?? $this->empresa;
        $normalizer = app(AliasNormalizer::class);

        $cliente = Cliente::query()->create([
            'empresa_id' => $targetEmpresa->id,
            'nombre_completo' => $nombre,
            'activo' => true,
        ]);

        if ($alias !== null) {
            ClienteAlias::query()->create([
                'empresa_id' => $targetEmpresa->id,
                'cliente_id' => $cliente->id,
                'alias_original' => $alias,
                'alias_normalizado' => $normalizer->normalize($alias),
                'origen' => 'manual',
            ]);
        }

        return $cliente;
    }

    public function test_exact_unique_match_auto_reconciles_debt_and_logs_history(): void
    {
        $cliente = $this->createClienteWithAlias('Adan Jurado', 'Adan Jur*');
        $deuda = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Mensualidad diciembre',
            'monto_cents' => 1000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $response = $this->postAviso('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805');

        $response->assertStatus(202)->assertJson(['status' => 'queued']);

        $deuda->refresh();
        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        $this->assertSame(DeudaEstado::Pagada, $deuda->estado);
        $this->assertSame($pago->id, $deuda->pago_asignado_id);
        $this->assertSame(PagoEstado::AutoConciliado, $pago->estado);
        $this->assertSame($deuda->id, $pago->deuda_id);

        $this->assertDatabaseHas('conciliacion_historial', [
            'empresa_id' => $this->empresa->id,
            'pago_recibido_id' => $pago->id,
            'deuda_id' => $deuda->id,
            'accion' => HistorialAccion::AutoAsignar->value,
        ]);
    }

    public function test_first_payment_without_alias_routes_to_review_sin_alias(): void
    {
        $cliente = $this->createClienteWithAlias('Adan Jurado');
        $deuda = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Mensualidad diciembre',
            'monto_cents' => 1000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805')
            ->assertStatus(202);

        $deuda->refresh();
        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        $this->assertSame(DeudaEstado::Pendiente, $deuda->estado);
        $this->assertSame(PagoEstado::EnRevision, $pago->estado);
        $this->assertSame(MotivoRevision::SinAlias, $pago->motivo_revision);
    }

    public function test_tie_marks_both_debts_en_verificacion_and_payment_en_revision(): void
    {
        $cliente = $this->createClienteWithAlias('Nicolle Medina', 'Nicolle Med*');

        $deuda1 = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Noviembre',
            'monto_cents' => 2000,
            'vencimiento' => '2026-11-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $deuda2 = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Diciembre',
            'monto_cents' => 2000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Nicolle Med* te envió un pago por S/ 20. El cód. de seguridad es: 123')
            ->assertStatus(202);

        $deuda1->refresh();
        $deuda2->refresh();
        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        $this->assertSame(PagoEstado::EnRevision, $pago->estado);
        $this->assertSame(MotivoRevision::Empate, $pago->motivo_revision);
        $this->assertSame(DeudaEstado::EnVerificacion, $deuda1->estado);
        $this->assertSame(DeudaEstado::EnVerificacion, $deuda2->estado);
        $this->assertSame($pago->id, $deuda1->empate_pago_id);
        $this->assertSame($pago->id, $deuda2->empate_pago_id);
    }

    public function test_different_amount_routes_to_review_monto_distinto(): void
    {
        $cliente = $this->createClienteWithAlias('Adan Jurado', 'Adan Jur*');
        Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Mensualidad',
            'monto_cents' => 7000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Adan Jur* te envió un pago por S/ 65. El cód. de seguridad es: 501')
            ->assertStatus(202);

        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        $this->assertSame(PagoEstado::EnRevision, $pago->estado);
        $this->assertSame(MotivoRevision::MontoDistinto, $pago->motivo_revision);
    }

    public function test_macrodroid_retry_with_same_hash_dedupe_returns_200_and_creates_single_record(): void
    {
        $cuerpo = 'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805';
        $timestamp = '2026-12-24T20:15:00-05:00';

        $first = $this->postAviso($cuerpo, $timestamp);
        $first->assertStatus(202)->assertJson(['status' => 'queued']);

        $second = $this->postAviso($cuerpo, $timestamp);
        $second->assertStatus(200)->assertJson([
            'status' => 'duplicate_ignored',
            'aviso_id' => $first->json('aviso_id'),
        ]);

        $this->assertSame(1, AvisoCrudo::withoutGlobalScope('empresa')->count());
        $this->assertSame(1, PagoRecibido::withoutGlobalScope('empresa')->count());
    }

    public function test_two_real_identical_payments_within_15_minutes_flags_second_as_posible_duplicado(): void
    {
        $cliente = $this->createClienteWithAlias('Adan Jurado', 'Adan Jur*');
        Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota 1',
            'monto_cents' => 1000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);
        Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota 2',
            'monto_cents' => 1000,
            'vencimiento' => '2026-12-25',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso(
            'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805',
            '2026-12-24T20:15:00-05:00'
        )->assertStatus(202);

        $this->postAviso(
            'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 912',
            '2026-12-24T20:17:00-05:00'
        )->assertStatus(202);

        $pagos = PagoRecibido::withoutGlobalScope('empresa')->orderBy('id')->get();

        $this->assertCount(2, $pagos);
        $this->assertSame(PagoEstado::EnRevision, $pagos[1]->estado);
        $this->assertSame(MotivoRevision::PosibleDuplicado, $pagos[1]->motivo_revision);
    }

    public function test_self_transfer_is_automatically_ignored(): void
    {
        $this->postAviso('Empresa Pro* te envió un pago por S/ 100. El cód. de seguridad es: 333')
            ->assertStatus(202);

        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        $this->assertSame(PagoEstado::Ignorado, $pago->estado);
        $this->assertSame(MotivoRevision::TransferenciaPropia, $pago->motivo_revision);
        $this->assertDatabaseHas('conciliacion_historial', [
            'pago_recibido_id' => $pago->id,
            'accion' => HistorialAccion::Ignorar->value,
        ]);
    }

    public function test_manual_assignment_marks_debt_paid_and_learns_alias(): void
    {
        $cliente = $this->createClienteWithAlias('Luis Paredes');
        $deuda = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Diciembre',
            'monto_cents' => 5000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Luis Par* te envió un pago por S/ 50. El cód. de seguridad es: 777')
            ->assertStatus(202);

        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();
        $this->assertSame(MotivoRevision::SinAlias, $pago->motivo_revision);

        EmpresaContext::runWith($this->empresa->id, function () use ($pago, $deuda): void {
            app(ReviewActionService::class)->asignarPago($pago->id, $deuda->id, $this->user->id, true);
        });

        $deuda->refresh();
        $pago->refresh();

        $this->assertSame(DeudaEstado::Pagada, $deuda->estado);
        $this->assertSame(PagoEstado::Asignado, $pago->estado);
        $this->assertDatabaseHas('cliente_alias', [
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'alias_normalizado' => 'luis par*',
            'origen' => 'asignacion',
        ]);
        $this->assertDatabaseHas('conciliacion_historial', [
            'pago_recibido_id' => $pago->id,
            'deuda_id' => $deuda->id,
            'accion' => HistorialAccion::AsignarManual->value,
        ]);
    }

    public function test_tie_resolution_pays_selected_debt_and_releases_other_to_pendiente(): void
    {
        $cliente = $this->createClienteWithAlias('Nicolle Medina', 'Nicolle Med*');

        $deuda1 = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota 1',
            'monto_cents' => 2000,
            'vencimiento' => '2026-11-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $deuda2 = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Cuota 2',
            'monto_cents' => 2000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Nicolle Med* te envió un pago por S/ 20. El cód. de seguridad es: 123')
            ->assertStatus(202);

        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        EmpresaContext::runWith($this->empresa->id, function () use ($pago, $deuda1): void {
            app(ReviewActionService::class)->asignarPago($pago->id, $deuda1->id, $this->user->id, false);
        });

        $deuda1->refresh();
        $deuda2->refresh();

        $this->assertSame(DeudaEstado::Pagada, $deuda1->estado);
        $this->assertNull($deuda1->empate_pago_id);
        $this->assertSame(DeudaEstado::Pendiente, $deuda2->estado);
        $this->assertNull($deuda2->empate_pago_id);
    }

    public function test_undo_reverts_debt_to_pendiente_and_payment_to_en_revision(): void
    {
        $cliente = $this->createClienteWithAlias('Adan Jurado', 'Adan Jur*');
        $deuda = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Diciembre',
            'monto_cents' => 1000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805')
            ->assertStatus(202);

        $pago = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();
        $this->assertSame(PagoEstado::AutoConciliado, $pago->estado);

        EmpresaContext::runWith($this->empresa->id, function () use ($pago): void {
            app(ReviewActionService::class)->deshacerPago($pago->id, $this->user->id, 'Error de asignacion');
        });

        $deuda->refresh();
        $pago->refresh();

        $this->assertSame(DeudaEstado::Pendiente, $deuda->estado);
        $this->assertNull($deuda->pago_asignado_id);
        $this->assertSame(PagoEstado::EnRevision, $pago->estado);
        $this->assertNull($pago->deuda_id);

        $this->assertSame(2, ConciliacionHistorial::withoutGlobalScope('empresa')->where('pago_recibido_id', $pago->id)->count());
        $this->assertDatabaseHas('conciliacion_historial', [
            'pago_recibido_id' => $pago->id,
            'accion' => HistorialAccion::Deshacer->value,
        ]);
    }

    public function test_multi_tenant_isolation_prevents_cross_company_matching(): void
    {
        $empresaB = Empresa::query()->create([
            'nombre' => 'Empresa B',
            'slug' => 'empresa-b',
            'activo' => true,
        ]);

        $clienteB = $this->createClienteWithAlias('Adan Jurado B', 'Adan Jur*', $empresaB);
        $deudaB = Deuda::query()->create([
            'empresa_id' => $empresaB->id,
            'cliente_id' => $clienteB->id,
            'concepto' => 'Deuda empresa B',
            'monto_cents' => 1000,
            'vencimiento' => '2026-12-24',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->postAviso('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805')
            ->assertStatus(202);

        $deudaB->refresh();
        $pagoA = PagoRecibido::withoutGlobalScope('empresa')->firstOrFail();

        $this->assertSame($this->empresa->id, $pagoA->empresa_id);
        $this->assertSame(PagoEstado::EnRevision, $pagoA->estado);
        $this->assertSame(MotivoRevision::SinAlias, $pagoA->motivo_revision);
        $this->assertSame(DeudaEstado::Pendiente, $deudaB->estado);
        $this->assertNull($deudaB->pago_asignado_id);
    }
}

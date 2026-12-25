<?php

namespace Tests\Feature;

use App\Enums\DeudaEstado;
use App\Models\Cliente;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\Dispositivo;
use App\Models\Empresa;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ScalingPhaseOneTest extends TestCase
{
    use RefreshDatabase;

    private Empresa $empresa;

    private User $user;

    private CuentaReceptora $cuenta;

    private Dispositivo $dispositivo;

    private string $plainToken = 'dev_scaling_phase1_token_1234567890';

    protected function setUp(): void
    {
        parent::setUp();

        $this->empresa = Empresa::query()->create([
            'nombre' => 'Empresa Escala',
            'slug' => 'empresa-escala',
            'activo' => true,
        ]);

        $this->user = User::query()->create([
            'empresa_id' => $this->empresa->id,
            'name' => 'Admin Escala',
            'email' => 'admin@escala.pe',
            'password' => bcrypt('password'),
            'rol' => 'admin',
            'activo' => true,
        ]);

        $this->cuenta = CuentaReceptora::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre' => 'Yape Escala',
            'proveedor' => 'yape',
            'identificador' => '999888777',
            'activo' => true,
        ]);

        $this->dispositivo = Dispositivo::query()->create([
            'empresa_id' => $this->empresa->id,
            'cuenta_receptora_id' => $this->cuenta->id,
            'nombre' => 'Android Escala',
            'api_key_hash' => hash('sha256', $this->plainToken),
            'api_key_prefix' => substr($this->plainToken, 0, 12),
            'activo' => true,
        ]);
    }

    public function test_async_search_endpoints_filter_and_isolate_by_empresa(): void
    {
        $clienteA = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Carlos Mendoza',
            'documento' => '40112233',
            'activo' => true,
        ]);

        $deudaOtra = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $clienteA->id,
            'concepto' => 'Cuota octubre',
            'monto_cents' => 5000,
            'vencimiento' => '2026-10-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $deudaExacta = Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $clienteA->id,
            'concepto' => 'Cuota noviembre',
            'monto_cents' => 7500,
            'vencimiento' => '2026-11-10',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $otraEmpresa = Empresa::query()->create([
            'nombre' => 'Otra Empresa',
            'slug' => 'otra-empresa',
            'activo' => true,
        ]);

        $clienteOtro = Cliente::query()->create([
            'empresa_id' => $otraEmpresa->id,
            'nombre_completo' => 'Carlos Externo',
            'documento' => '40998877',
            'activo' => true,
        ]);

        Deuda::query()->create([
            'empresa_id' => $otraEmpresa->id,
            'cliente_id' => $clienteOtro->id,
            'concepto' => 'Cuota externa',
            'monto_cents' => 7500,
            'vencimiento' => '2026-10-01',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $clientesResponse = $this->actingAs($this->user)
            ->getJson('/buscar/clientes?q=Carlos')
            ->assertOk();

        $this->assertCount(1, $clientesResponse->json('data'));
        $this->assertSame($clienteA->id, $clientesResponse->json('data.0.id'));

        $deudasResponse = $this->actingAs($this->user)
            ->getJson('/buscar/deudas-disponibles?q=Carlos&monto_cents=7500')
            ->assertOk();

        $this->assertCount(2, $deudasResponse->json('data'));
        $this->assertSame($deudaExacta->id, $deudasResponse->json('data.0.id'));
        $this->assertSame($deudaOtra->id, $deudasResponse->json('data.1.id'));
    }

    public function test_suspended_empresa_is_blocked_in_web_and_api(): void
    {
        $this->empresa->update(['activo' => false]);

        $this->actingAs($this->user)
            ->get('/dashboard')
            ->assertForbidden();

        $this->withToken($this->plainToken)
            ->postJson('/api/v1/avisos', [
                'app_origen' => 'com.bcp.innovacxion.yapeapp',
                'titulo' => 'Yape!',
                'cuerpo' => 'Yape! Juan Perez* te envio un pago por S/ 50.00',
                'timestamp_dispositivo' => '2026-12-25T10:00:00-05:00',
            ])
            ->assertUnauthorized();
    }

    public function test_core_paginated_views_and_dashboard_render_successfully(): void
    {
        $cliente = Cliente::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Lucia Paredes',
            'documento' => '41223344',
            'activo' => true,
        ]);

        Deuda::query()->create([
            'empresa_id' => $this->empresa->id,
            'cliente_id' => $cliente->id,
            'concepto' => 'Mensualidad diciembre',
            'monto_cents' => 8900,
            'vencimiento' => '2026-12-20',
            'estado' => DeudaEstado::Pendiente,
        ]);

        $this->actingAs($this->user)->get('/dashboard')->assertOk();
        $this->actingAs($this->user)->get('/clientes')->assertOk();
        $this->actingAs($this->user)->get('/deudas')->assertOk();
        $this->actingAs($this->user)->get('/revision')->assertOk();
        $this->actingAs($this->user)->get('/reportes')->assertOk();
    }
}

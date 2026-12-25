<?php

namespace Database\Seeders;

use App\Enums\AvisoEstado;
use App\Enums\DeudaEstado;
use App\Models\AvisoCrudo;
use App\Models\Cliente;
use App\Models\ClienteAlias;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\Dispositivo;
use App\Models\Empresa;
use App\Models\User;
use App\Services\Reconciliation\AliasNormalizer;
use App\Services\Reconciliation\ReconciliationEngine;
use App\Support\EmpresaContext;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $normalizer = app(AliasNormalizer::class);
        $engine = app(ReconciliationEngine::class);

        $empresa = Empresa::query()->create([
            'nombre' => 'Fibra Norte Perú',
            'slug' => 'fibra-norte-peru',
            'activo' => true,
        ]);

        $admin = User::query()->create([
            'empresa_id' => $empresa->id,
            'name' => 'Carlos Mendoza',
            'email' => 'admin@fibranorte.pe',
            'password' => Hash::make('password'),
            'rol' => 'superadmin',
            'activo' => true,
        ]);

        EmpresaContext::runWith($empresa->id, function () use ($empresa, $admin, $normalizer, $engine): void {
            $cuentaPrincipal = CuentaReceptora::query()->create([
                'empresa_id' => $empresa->id,
                'nombre' => 'Yape Principal',
                'proveedor' => 'yape',
                'identificador' => '987654321',
                'titular_alias_propio' => 'Fibra Nor*',
                'activo' => true,
            ]);

            $cuentaSecundaria = CuentaReceptora::query()->create([
                'empresa_id' => $empresa->id,
                'nombre' => 'Yape Secundario',
                'proveedor' => 'yape',
                'identificador' => '912345678',
                'titular_alias_propio' => 'Carlos Men*',
                'activo' => true,
            ]);

            $tokenDemo = 'dev_token_12345';
            $dispositivoPrincipal = Dispositivo::query()->create([
                'empresa_id' => $empresa->id,
                'cuenta_receptora_id' => $cuentaPrincipal->id,
                'nombre' => 'Moto G - Yape 1',
                'api_key_hash' => hash('sha256', $tokenDemo),
                'api_key_prefix' => substr($tokenDemo, 0, 12),
                'activo' => true,
                'ultimo_ping_at' => now()->subMinutes(4),
            ]);

            Dispositivo::query()->create([
                'empresa_id' => $empresa->id,
                'cuenta_receptora_id' => $cuentaSecundaria->id,
                'nombre' => 'Redmi Note - Yape 2',
                'api_key_hash' => hash('sha256', 'dev_token_67890'),
                'api_key_prefix' => 'dev_token_67',
                'activo' => true,
                'ultimo_ping_at' => now()->subMinutes(65),
            ]);

            $clienteAdan = Cliente::query()->create([
                'empresa_id' => $empresa->id,
                'nombre_completo' => 'Adan Jurado Quispe',
                'documento' => '45891234',
                'telefono' => '984112233',
                'notas' => 'Plan fibra 100 Mbps',
                'activo' => true,
            ]);

            ClienteAlias::query()->create([
                'empresa_id' => $empresa->id,
                'cliente_id' => $clienteAdan->id,
                'alias_original' => 'Adan Jur*',
                'alias_normalizado' => $normalizer->normalize('Adan Jur*'),
                'origen' => 'manual',
                'created_by' => $admin->id,
            ]);

            $clienteNicolle = Cliente::query()->create([
                'empresa_id' => $empresa->id,
                'nombre_completo' => 'Nicolle Medina Rojas',
                'documento' => '72114589',
                'telefono' => '976445566',
                'notas' => 'Plan fibra 200 Mbps',
                'activo' => true,
            ]);

            ClienteAlias::query()->create([
                'empresa_id' => $empresa->id,
                'cliente_id' => $clienteNicolle->id,
                'alias_original' => 'Nicolle Med*',
                'alias_normalizado' => $normalizer->normalize('Nicolle Med*'),
                'origen' => 'manual',
                'created_by' => $admin->id,
            ]);

            $clienteLuis = Cliente::query()->create([
                'empresa_id' => $empresa->id,
                'nombre_completo' => 'Luis Paredes Vargas',
                'documento' => '41239876',
                'telefono' => '955889900',
                'notas' => 'Plan basico 50 Mbps',
                'activo' => true,
            ]);

            $today = CarbonImmutable::now('America/Lima');

            Deuda::query()->create([
                'empresa_id' => $empresa->id,
                'cliente_id' => $clienteAdan->id,
                'concepto' => 'Mensualidad diciembre 2026',
                'monto_cents' => 7000,
                'vencimiento' => $today->format('Y-m-d'),
                'estado' => DeudaEstado::Pendiente,
            ]);

            Deuda::query()->create([
                'empresa_id' => $empresa->id,
                'cliente_id' => $clienteNicolle->id,
                'concepto' => 'Mensualidad noviembre 2026',
                'monto_cents' => 9000,
                'vencimiento' => $today->subDays(12)->format('Y-m-d'),
                'estado' => DeudaEstado::Pendiente,
            ]);

            Deuda::query()->create([
                'empresa_id' => $empresa->id,
                'cliente_id' => $clienteNicolle->id,
                'concepto' => 'Mensualidad diciembre 2026',
                'monto_cents' => 9000,
                'vencimiento' => $today->addDays(5)->format('Y-m-d'),
                'estado' => DeudaEstado::Pendiente,
            ]);

            Deuda::query()->create([
                'empresa_id' => $empresa->id,
                'cliente_id' => $clienteLuis->id,
                'concepto' => 'Mensualidad diciembre 2026',
                'monto_cents' => 5000,
                'vencimiento' => $today->subDays(3)->format('Y-m-d'),
                'estado' => DeudaEstado::Pendiente,
            ]);

            $avisoAuto = AvisoCrudo::query()->create([
                'empresa_id' => $empresa->id,
                'dispositivo_id' => $dispositivoPrincipal->id,
                'cuenta_receptora_id' => $cuentaPrincipal->id,
                'app_origen' => 'com.bcp.innovacxion.yapeapp',
                'titulo_raw' => 'Confirmacion de pago',
                'cuerpo_raw' => 'Adan Jur* te envio un pago por S/ 70. El cod. de seguridad es: 805',
                'payload_raw' => [
                    'timestamp_dispositivo' => $today->subHours(2)->toIso8601String(),
                ],
                'hash_dedupe' => hash('sha256', 'seed-auto-1'),
                'estado_proceso' => AvisoEstado::Recibido,
                'recibido_at' => $today->subHours(2),
            ]);
            $engine->processAviso($avisoAuto);

            $avisoEmpate = AvisoCrudo::query()->create([
                'empresa_id' => $empresa->id,
                'dispositivo_id' => $dispositivoPrincipal->id,
                'cuenta_receptora_id' => $cuentaPrincipal->id,
                'app_origen' => 'com.bcp.innovacxion.yapeapp',
                'titulo_raw' => 'Confirmacion de pago',
                'cuerpo_raw' => 'Nicolle Med* te envio un pago por S/ 90. El cod. de seguridad es: 123',
                'payload_raw' => [
                    'timestamp_dispositivo' => $today->subMinutes(45)->toIso8601String(),
                ],
                'hash_dedupe' => hash('sha256', 'seed-empate-1'),
                'estado_proceso' => AvisoEstado::Recibido,
                'recibido_at' => $today->subMinutes(45),
            ]);
            $engine->processAviso($avisoEmpate);

            $avisoSinAlias = AvisoCrudo::query()->create([
                'empresa_id' => $empresa->id,
                'dispositivo_id' => $dispositivoPrincipal->id,
                'cuenta_receptora_id' => $cuentaPrincipal->id,
                'app_origen' => 'com.bcp.innovacxion.yapeapp',
                'titulo_raw' => 'Confirmacion de pago',
                'cuerpo_raw' => 'Maria Lop* te envio un pago por S/ 50. El cod. de seguridad es: 441',
                'payload_raw' => [
                    'timestamp_dispositivo' => $today->subMinutes(15)->toIso8601String(),
                ],
                'hash_dedupe' => hash('sha256', 'seed-sin-alias-1'),
                'estado_proceso' => AvisoEstado::Recibido,
                'recibido_at' => $today->subMinutes(15),
            ]);
            $engine->processAviso($avisoSinAlias);
        });
    }
}

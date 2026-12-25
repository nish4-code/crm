<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AuditoriaEvento;
use App\Models\Cliente;
use App\Models\Dispositivo;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class SistemaController extends Controller
{
    public function index(Request $request): Response
    {
        $empresa = $request->user()->empresa;
        $driver = DB::getDriverName();

        $pendingJobs = Schema::hasTable('jobs') ? DB::table('jobs')->count() : 0;
        $failedJobs = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;

        $clientesCount = Cliente::query()->count();
        $dispositivosCount = Dispositivo::query()->count();

        $eventos = AuditoriaEvento::query()
            ->with('usuario:id,name')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(fn (AuditoriaEvento $e): array => [
                'id' => $e->id,
                'evento' => $e->evento,
                'usuario' => $e->usuario?->name ?? 'Sistema',
                'ip_address' => $e->ip_address,
                'metadata' => $e->metadata,
                'created_at' => $e->created_at?->setTimezone('America/Lima')->format('Y-m-d H:i:s'),
            ]);

        return Inertia::render('Configuracion/Sistema', [
            'infraestructura' => [
                'db_driver' => $driver,
                'rls_habilitado' => $driver === 'pgsql',
                'queue_connection' => config('queue.default'),
                'cache_store' => config('cache.default'),
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'pending_jobs' => $pendingJobs,
                'failed_jobs' => $failedJobs,
            ],
            'plan' => [
                'nombre' => $empresa?->plan_saas ?? 'empresarial',
                'ruc' => $empresa?->ruc,
                'clientes_usados' => $clientesCount,
                'limite_clientes' => (int) ($empresa?->limite_clientes ?? 50000),
                'dispositivos_usados' => $dispositivosCount,
                'limite_dispositivos' => (int) ($empresa?->limite_dispositivos ?? 20),
            ],
            'eventos' => $eventos,
        ]);
    }
}

<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\AuditEvent;
use App\Models\Client;
use App\Models\Device;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class SystemController extends Controller
{
    public function index(Request $request): Response
    {
        $company = $request->user()->company;
        $driver = DB::getDriverName();

        $pendingJobs = Schema::hasTable('jobs') ? DB::table('jobs')->count() : 0;
        $failedJobs = Schema::hasTable('failed_jobs') ? DB::table('failed_jobs')->count() : 0;

        $clientsCount = Client::query()->count();
        $devicesCount = Device::query()->count();

        $events = AuditEvent::query()
            ->with('user:id,name')
            ->orderByDesc('id')
            ->limit(30)
            ->get()
            ->map(fn (AuditEvent $e): array => [
                'id' => $e->id,
                'event' => $e->event,
                'user' => $e->user?->name ?? 'Sistema',
                'ip_address' => $e->ip_address,
                'metadata' => $e->metadata,
                'created_at' => $e->created_at?->setTimezone('America/Lima')->format('Y-m-d H:i:s'),
            ]);

        return Inertia::render('Settings/System', [
            'infrastructure' => [
                'db_driver' => $driver,
                'rls_enabled' => $driver === 'pgsql',
                'queue_connection' => config('queue.default'),
                'cache_store' => config('cache.default'),
                'php_version' => PHP_VERSION,
                'laravel_version' => app()->version(),
                'pending_jobs' => $pendingJobs,
                'failed_jobs' => $failedJobs,
            ],
            'plan' => [
                'name' => $company?->saas_plan ?? 'enterprise',
                'tax_id' => $company?->tax_id,
                'clients_used' => $clientsCount,
                'client_limit' => (int) ($company?->client_limit ?? 50000),
                'devices_used' => $devicesCount,
                'device_limit' => (int) ($company?->device_limit ?? 20),
            ],
            'events' => $events,
        ]);
    }
}

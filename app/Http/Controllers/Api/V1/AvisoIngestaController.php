<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AvisoEstado;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\StoreAvisoRequest;
use App\Jobs\ProcessAvisoCrudoJob;
use App\Models\AvisoCrudo;
use App\Models\Dispositivo;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Str;

class AvisoIngestaController extends Controller
{
    public function store(StoreAvisoRequest $request): JsonResponse
    {
        $dispositivo = $request->attributes->get('dispositivo');

        if (! $dispositivo instanceof Dispositivo) {
            return response()->json(['message' => 'Dispositivo no encontrado en el contexto.'], 401);
        }

        $validated = $request->validated();
        $appOrigen = $validated['app_origen'];
        $titulo = trim($validated['titulo']);
        $cuerpo = trim($validated['cuerpo']);
        $timestampDispositivo = (string) ($validated['timestamp_dispositivo'] ?? '');

        $hashDedupe = hash('sha256', implode('|', [
            (string) $dispositivo->id,
            $appOrigen,
            $titulo,
            $cuerpo,
            $timestampDispositivo,
        ]));

        $inserted = AvisoCrudo::query()->insertOrIgnore([
            'id' => (string) Str::uuid7(),
            'empresa_id' => $dispositivo->empresa_id,
            'dispositivo_id' => $dispositivo->id,
            'cuenta_receptora_id' => $dispositivo->cuenta_receptora_id,
            'app_origen' => $appOrigen,
            'titulo_raw' => $titulo,
            'cuerpo_raw' => $cuerpo,
            'payload_raw' => json_encode($validated, JSON_THROW_ON_ERROR),
            'hash_dedupe' => $hashDedupe,
            'estado_proceso' => AvisoEstado::Recibido->value,
            'recibido_at' => now(),
        ]);

        $avisoId = (string) AvisoCrudo::query()
            ->where('empresa_id', $dispositivo->empresa_id)
            ->where('hash_dedupe', $hashDedupe)
            ->value('id');

        if ($inserted === 0) {
            return response()->json([
                'status' => 'duplicate_ignored',
                'aviso_id' => $avisoId,
            ], 200);
        }

        ProcessAvisoCrudoJob::dispatch($avisoId)->onQueue('reconciliation');

        return response()->json([
            'status' => 'queued',
            'aviso_id' => $avisoId,
        ], 202);
    }
}

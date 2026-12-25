<?php

namespace App\Http\Controllers\Web;

use App\Enums\DeudaEstado;
use App\Http\Controllers\Controller;
use App\Models\Deuda;
use App\Models\NotificacionCobranza;
use App\Models\PlantillaNotificacion;
use App\Models\ReglaCobranza;
use App\Models\User;
use App\Services\Collections\CollectionNotificationService;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CobranzaController extends Controller
{
    public function __construct(
        private readonly CollectionNotificationService $notificationService,
    ) {}

    public function index(Request $request): Response
    {
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');
        $portalBaseUrl = $request->getSchemeAndHttpHost();

        $plantillas = PlantillaNotificacion::query()
            ->orderBy('nombre')
            ->get()
            ->map(fn (PlantillaNotificacion $p): array => [
                'id' => $p->id,
                'nombre' => $p->nombre,
                'canal' => $p->canal,
                'evento' => $p->evento,
                'asunto' => $p->asunto,
                'cuerpo' => $p->cuerpo,
                'activo' => $p->activo,
            ]);

        $deudasPorCobrar = Deuda::query()
            ->with(['cliente:id,nombre_completo,documento,telefono,portal_token', 'cobrador:id,name'])
            ->whereIn('estado', [DeudaEstado::Pendiente, DeudaEstado::ParcialmentePagada, DeudaEstado::EnVerificacion])
            ->orderBy('vencimiento')
            ->paginate(20, ['*'], 'cartera_page')
            ->withQueryString()
            ->through(fn (Deuda $deuda): array => [
                'id' => $deuda->id,
                'concepto' => $deuda->concepto,
                'monto_cents' => $deuda->monto_cents,
                'saldo_pendiente_cents' => $deuda->saldo_pendiente_cents > 0 ? $deuda->saldo_pendiente_cents : $deuda->monto_cents,
                'vencimiento' => $deuda->vencimiento->format('Y-m-d'),
                'vencida' => $deuda->vencimiento->format('Y-m-d') < $today,
                'cliente_id' => $deuda->cliente_id,
                'cliente_nombre' => $deuda->cliente?->nombre_completo ?? 'Sin cliente',
                'cliente_telefono' => $deuda->cliente?->telefono,
                'cobrador_id' => $deuda->cobrador_id,
                'cobrador_nombre' => $deuda->cobrador?->name,
                'portal_url' => $deuda->cliente?->portal_token
                    ? $portalBaseUrl.'/portal/'.$deuda->cliente->portal_token
                    : null,
            ]);

        $reglas = ReglaCobranza::query()
            ->orderBy('dias_relativos')
            ->get()
            ->map(fn (ReglaCobranza $r): array => [
                'id' => $r->id,
                'nombre' => $r->nombre,
                'dias_relativos' => $r->dias_relativos,
                'accion' => $r->accion,
                'canal' => $r->canal,
                'mensaje_plantilla' => $r->mensaje_plantilla,
                'activo' => $r->activo,
            ]);

        $cobradores = User::query()
            ->where('empresa_id', (string) $request->user()->empresa_id)
            ->where('activo', true)
            ->orderBy('name')
            ->get(['id', 'name', 'rol']);

        $historial = NotificacionCobranza::query()
            ->with(['cliente:id,nombre_completo', 'deuda:id,concepto'])
            ->orderByDesc('id')
            ->paginate(20, ['*'], 'historial_page')
            ->withQueryString()
            ->through(fn (NotificacionCobranza $n): array => [
                'id' => $n->id,
                'cliente_nombre' => $n->cliente?->nombre_completo ?? 'Sin cliente',
                'deuda_concepto' => $n->deuda?->concepto ?? '-',
                'canal' => $n->canal,
                'destino' => $n->destino,
                'mensaje' => $n->mensaje,
                'estado' => $n->estado,
                'enviada_at' => $n->enviada_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        return Inertia::render('Cobranza/Index', [
            'plantillas' => $plantillas,
            'deudasPorCobrar' => $deudasPorCobrar,
            'historial' => $historial,
            'reglas' => $reglas,
            'cobradores' => $cobradores,
        ]);
    }

    public function asignarCobrador(Request $request, Deuda $deuda): RedirectResponse
    {
        $validated = $request->validate([
            'cobrador_id' => ['nullable', 'uuid'],
        ]);

        $deuda->update([
            'cobrador_id' => $validated['cobrador_id'] ?: null,
        ]);

        return back()->with('success', 'Cobrador asignado a la cuota.');
    }

    public function storePlantilla(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'nombre' => ['required', 'string', 'max:120'],
            'canal' => ['required', 'in:whatsapp,email,sms'],
            'evento' => ['required', 'in:recordatorio_previo,aviso_vencido,comprobante_pago,manual'],
            'asunto' => ['nullable', 'string', 'max:160'],
            'cuerpo' => ['required', 'string', 'max:2000'],
        ]);

        PlantillaNotificacion::query()->create([
            ...$validated,
            'activo' => true,
        ]);

        return back()->with('success', 'Plantilla de cobranza creada.');
    }

    public function enviarRecordatorio(Request $request, Deuda $deuda): RedirectResponse
    {
        $validated = $request->validate([
            'canal' => ['required', 'in:whatsapp,email,sms'],
            'plantilla_id' => ['nullable', 'uuid'],
            'mensaje' => ['nullable', 'string', 'max:2000'],
        ]);

        $deuda->load('cliente');
        $cliente = $deuda->cliente;

        $templateText = $validated['mensaje'] ?? null;
        if (($templateText === null || trim($templateText) === '') && ! empty($validated['plantilla_id'])) {
            $plantilla = PlantillaNotificacion::query()->find((string) $validated['plantilla_id']);
            $templateText = $plantilla?->cuerpo;
        }

        if ($templateText === null || trim($templateText) === '') {
            $templateText = 'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} con vencimiento {vencimiento}. Consulta tu estado aqui: {portal_url}';
        }

        $rendered = $this->notificationService->renderTemplate(
            $templateText,
            $cliente,
            $deuda,
            $request->getSchemeAndHttpHost()
        );

        $this->notificationService->dispatch(
            cliente: $cliente,
            deuda: $deuda,
            canal: $validated['canal'],
            mensaje: $rendered,
            userId: (string) $request->user()->id,
        );

        return back()->with('success', 'Recordatorio registrado y enviado al cliente.');
    }
}

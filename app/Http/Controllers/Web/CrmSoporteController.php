<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Cliente;
use App\Models\GestionCobranza;
use App\Models\TicketSoporte;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CrmSoporteController extends Controller
{
    public function storeGestion(Request $request, Cliente $cliente): RedirectResponse
    {
        $validated = $request->validate([
            'deuda_id' => ['nullable', 'uuid'],
            'canal' => ['required', 'in:llamada,whatsapp,visita,correo,otro'],
            'resultado' => ['required', 'in:contactado,promesa,sin_respuesta,reclamo,acuerdo'],
            'resumen' => ['required', 'string', 'max:1000'],
            'proximo_contacto_at' => ['nullable', 'date'],
        ]);

        GestionCobranza::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'deuda_id' => ($validated['deuda_id'] ?? null) ?: null,
            'usuario_id' => (string) $request->user()->id,
            'canal' => $validated['canal'],
            'resultado' => $validated['resultado'],
            'resumen' => trim($validated['resumen']),
            'proximo_contacto_at' => ($validated['proximo_contacto_at'] ?? null) ?: null,
        ]);

        return back()->with('success', 'Gestión registrada en la bitácora del cliente.');
    }

    public function indexTickets(Request $request): Response
    {
        $estado = $request->string('estado')->toString() ?: 'todos';

        $query = TicketSoporte::query()
            ->with([
                'cliente:id,nombre_completo,documento',
                'deuda:id,concepto',
                'asignado:id,name',
                'creador:id,name',
            ]);

        if ($estado !== 'todos') {
            $query->where('estado', $estado);
        }

        $tickets = $query
            ->orderByDesc('created_at')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (TicketSoporte $t): array => [
                'id' => $t->id,
                'cliente_id' => $t->cliente_id,
                'cliente_nombre' => $t->cliente?->nombre_completo ?? 'Cliente',
                'deuda_id' => $t->deuda_id,
                'deuda_concepto' => $t->deuda?->concepto,
                'asunto' => $t->asunto,
                'descripcion' => $t->descripcion,
                'prioridad' => $t->prioridad,
                'estado' => $t->estado,
                'asignado_nombre' => $t->asignado?->name ?? 'Sin asignar',
                'creador_nombre' => $t->creador?->name ?? 'Sistema',
                'created_at' => $t->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $clientes = Cliente::query()
            ->where('activo', true)
            ->orderBy('nombre_completo')
            ->limit(200)
            ->get(['id', 'nombre_completo', 'documento']);

        $usuarios = User::query()
            ->where('empresa_id', (string) $request->user()->empresa_id)
            ->where('activo', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        $counts = [
            'abiertos' => TicketSoporte::query()->where('estado', 'abierto')->count(),
            'en_proceso' => TicketSoporte::query()->where('estado', 'en_proceso')->count(),
            'resueltos' => TicketSoporte::query()->whereIn('estado', ['resuelto', 'cerrado'])->count(),
        ];

        return Inertia::render('Cobranza/Tickets', [
            'tickets' => $tickets,
            'clientes' => $clientes,
            'usuarios' => $usuarios,
            'counts' => $counts,
            'filters' => [
                'estado' => $estado,
            ],
        ]);
    }

    public function storeTicket(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'cliente_id' => ['required', 'uuid'],
            'deuda_id' => ['nullable', 'uuid'],
            'asignado_a' => ['nullable', 'uuid'],
            'asunto' => ['required', 'string', 'max:160'],
            'descripcion' => ['required', 'string', 'max:2000'],
            'prioridad' => ['required', 'in:baja,media,alta'],
        ]);

        $cliente = Cliente::query()->findOrFail((string) $validated['cliente_id']);

        TicketSoporte::query()->create([
            'empresa_id' => $cliente->empresa_id,
            'cliente_id' => $cliente->id,
            'deuda_id' => ($validated['deuda_id'] ?? null) ?: null,
            'asignado_a' => ($validated['asignado_a'] ?? null) ?: null,
            'creado_por' => (string) $request->user()->id,
            'asunto' => trim($validated['asunto']),
            'descripcion' => trim($validated['descripcion']),
            'prioridad' => $validated['prioridad'],
            'estado' => 'abierto',
        ]);

        return back()->with('success', 'Ticket de soporte registrado correctamente.');
    }

    public function updateTicketEstado(Request $request, TicketSoporte $ticket): RedirectResponse
    {
        $validated = $request->validate([
            'estado' => ['required', 'in:abierto,en_proceso,resuelto,cerrado'],
        ]);

        $ticket->update([
            'estado' => $validated['estado'],
            'resuelto_at' => in_array($validated['estado'], ['resuelto', 'cerrado'], true) ? now() : null,
        ]);

        return back()->with('success', 'Estado del ticket actualizado.');
    }
}

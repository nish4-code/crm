<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\CollectionActivity;
use App\Models\SupportTicket;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class SupportController extends Controller
{
    public function storeActivity(Request $request, Client $client): RedirectResponse
    {
        $validated = $request->validate([
            'debt_id' => ['nullable', 'uuid'],
            'channel' => ['required', 'in:call,whatsapp,visit,email,other'],
            'outcome' => ['required', 'in:contacted,promise,no_answer,complaint,agreement'],
            'summary' => ['required', 'string', 'max:1000'],
            'next_followup_at' => ['nullable', 'date'],
        ]);

        CollectionActivity::query()->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'debt_id' => ($validated['debt_id'] ?? null) ?: null,
            'user_id' => (string) $request->user()->id,
            'channel' => $validated['channel'],
            'outcome' => $validated['outcome'],
            'summary' => trim($validated['summary']),
            'next_followup_at' => ($validated['next_followup_at'] ?? null) ?: null,
        ]);

        return back()->with('success', 'Gestión registrada en la bitácora del cliente.');
    }

    public function indexTickets(Request $request): Response
    {
        $status = $request->string('status')->toString() ?: 'all';

        $query = SupportTicket::query()
            ->with([
                'client:id,full_name,document_number',
                'debt:id,concept',
                'assignee:id,name',
                'creator:id,name',
            ]);

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        $tickets = $query
            ->orderByDesc('created_at')
            ->paginate(25)
            ->withQueryString()
            ->through(fn (SupportTicket $t): array => [
                'id' => $t->id,
                'client_id' => $t->client_id,
                'client_name' => $t->client?->full_name ?? 'Cliente',
                'debt_id' => $t->debt_id,
                'debt_concept' => $t->debt?->concept,
                'subject' => $t->subject,
                'description' => $t->description,
                'priority' => $t->priority,
                'status' => $t->status,
                'assignee_name' => $t->assignee?->name ?? 'Sin asignar',
                'creator_name' => $t->creator?->name ?? 'Sistema',
                'created_at' => $t->created_at?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        $clients = Client::query()
            ->where('is_active', true)
            ->orderBy('full_name')
            ->limit(200)
            ->get(['id', 'full_name', 'document_number']);

        $users = User::query()
            ->where('company_id', (string) $request->user()->company_id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        $counts = [
            'open' => SupportTicket::query()->where('status', 'open')->count(),
            'in_progress' => SupportTicket::query()->where('status', 'in_progress')->count(),
            'resolved' => SupportTicket::query()->whereIn('status', ['resolved', 'closed'])->count(),
        ];

        return Inertia::render('Collections/Tickets', [
            'tickets' => $tickets,
            'clients' => $clients,
            'users' => $users,
            'counts' => $counts,
            'filters' => [
                'status' => $status,
            ],
        ]);
    }

    public function storeTicket(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'client_id' => ['required', 'uuid'],
            'debt_id' => ['nullable', 'uuid'],
            'assigned_to' => ['nullable', 'uuid'],
            'subject' => ['required', 'string', 'max:160'],
            'description' => ['required', 'string', 'max:2000'],
            'priority' => ['required', 'in:low,medium,high'],
        ]);

        $client = Client::query()->findOrFail((string) $validated['client_id']);

        SupportTicket::query()->create([
            'company_id' => $client->company_id,
            'client_id' => $client->id,
            'debt_id' => ($validated['debt_id'] ?? null) ?: null,
            'assigned_to' => ($validated['assigned_to'] ?? null) ?: null,
            'created_by' => (string) $request->user()->id,
            'subject' => trim($validated['subject']),
            'description' => trim($validated['description']),
            'priority' => $validated['priority'],
            'status' => 'open',
        ]);

        return back()->with('success', 'Ticket de soporte registrado correctamente.');
    }

    public function updateTicketStatus(Request $request, SupportTicket $ticket): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:open,in_progress,resolved,closed'],
        ]);

        $ticket->update([
            'status' => $validated['status'],
            'resolved_at' => in_array($validated['status'], ['resolved', 'closed'], true) ? now() : null,
        ]);

        return back()->with('success', 'Estado del ticket actualizado.');
    }
}

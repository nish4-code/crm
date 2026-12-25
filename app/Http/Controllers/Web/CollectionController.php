<?php

namespace App\Http\Controllers\Web;

use App\Enums\DebtStatus;
use App\Http\Controllers\Controller;
use App\Models\CollectionNotification;
use App\Models\CollectionRule;
use App\Models\Debt;
use App\Models\NotificationTemplate;
use App\Models\User;
use App\Services\Collections\CollectionNotificationService;
use Carbon\CarbonImmutable;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CollectionController extends Controller
{
    public function __construct(
        private readonly CollectionNotificationService $notificationService,
    ) {}

    public function index(Request $request): Response
    {
        $today = CarbonImmutable::now('America/Lima')->format('Y-m-d');
        $portalBaseUrl = $request->getSchemeAndHttpHost();

        $templates = NotificationTemplate::query()
            ->orderBy('name')
            ->get()
            ->map(fn (NotificationTemplate $p): array => [
                'id' => $p->id,
                'name' => $p->name,
                'channel' => $p->channel,
                'event' => $p->event,
                'subject' => $p->subject,
                'body' => $p->body,
                'is_active' => $p->is_active,
            ]);

        $collectibleDebts = Debt::query()
            ->with(['client:id,full_name,document_number,phone,portal_token', 'collector:id,name'])
            ->whereIn('status', [DebtStatus::Pending, DebtStatus::PartiallyPaid, DebtStatus::UnderReview])
            ->orderBy('due_date')
            ->paginate(20, ['*'], 'portfolio_page')
            ->withQueryString()
            ->through(fn (Debt $debt): array => [
                'id' => $debt->id,
                'concept' => $debt->concept,
                'amount_cents' => $debt->amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents > 0 ? $debt->pending_balance_cents : $debt->amount_cents,
                'due_date' => $debt->due_date->format('Y-m-d'),
                'is_overdue' => $debt->due_date->format('Y-m-d') < $today,
                'client_id' => $debt->client_id,
                'client_name' => $debt->client?->full_name ?? 'Sin cliente',
                'client_phone' => $debt->client?->phone,
                'collector_id' => $debt->collector_id,
                'collector_name' => $debt->collector?->name,
                'portal_url' => $debt->client?->portal_token
                    ? $portalBaseUrl.'/portal/'.$debt->client->portal_token
                    : null,
            ]);

        $rules = CollectionRule::query()
            ->orderBy('relative_days')
            ->get()
            ->map(fn (CollectionRule $r): array => [
                'id' => $r->id,
                'name' => $r->name,
                'relative_days' => $r->relative_days,
                'action' => $r->action,
                'channel' => $r->channel,
                'message_template' => $r->message_template,
                'is_active' => $r->is_active,
            ]);

        $collectors = User::query()
            ->where('company_id', (string) $request->user()->company_id)
            ->where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name', 'role']);

        $history = CollectionNotification::query()
            ->with(['client:id,full_name', 'debt:id,concept'])
            ->orderByDesc('id')
            ->paginate(20, ['*'], 'history_page')
            ->withQueryString()
            ->through(fn (CollectionNotification $n): array => [
                'id' => $n->id,
                'client_name' => $n->client?->full_name ?? 'Sin cliente',
                'debt_concept' => $n->debt?->concept ?? '-',
                'channel' => $n->channel,
                'destination' => $n->destination,
                'message' => $n->message,
                'status' => $n->status,
                'sent_at' => $n->sent_at?->setTimezone('America/Lima')->format('Y-m-d H:i'),
            ]);

        return Inertia::render('Collections/Index', [
            'templates' => $templates,
            'collectibleDebts' => $collectibleDebts,
            'history' => $history,
            'rules' => $rules,
            'collectors' => $collectors,
        ]);
    }

    public function assignCollector(Request $request, Debt $debt): RedirectResponse
    {
        $validated = $request->validate([
            'collector_id' => ['nullable', 'uuid'],
        ]);

        $debt->update([
            'collector_id' => ($validated['collector_id'] ?? null) ?: null,
        ]);

        return back()->with('success', 'Cobrador asignado a la cuota.');
    }

    public function storeTemplate(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'channel' => ['required', 'in:whatsapp,email,sms'],
            'event' => ['required', 'in:pre_due_reminder,overdue_notice,payment_receipt,manual'],
            'subject' => ['nullable', 'string', 'max:160'],
            'body' => ['required', 'string', 'max:2000'],
        ]);

        NotificationTemplate::query()->create([
            ...$validated,
            'is_active' => true,
        ]);

        return back()->with('success', 'Plantilla de cobranza creada.');
    }

    public function sendReminder(Request $request, Debt $debt): RedirectResponse
    {
        $validated = $request->validate([
            'channel' => ['required', 'in:whatsapp,email,sms'],
            'template_id' => ['nullable', 'uuid'],
            'message' => ['nullable', 'string', 'max:2000'],
        ]);

        $debt->load('client');
        $client = $debt->client;

        $templateText = $validated['message'] ?? null;
        if (($templateText === null || trim($templateText) === '') && ! empty($validated['template_id'])) {
            $template = NotificationTemplate::query()->find((string) $validated['template_id']);
            $templateText = $template?->body;
        }

        if ($templateText === null || trim($templateText) === '') {
            $templateText = 'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} con vencimiento {vencimiento}. Consulta tu estado aquí: {portal_url}';
        }

        $rendered = $this->notificationService->renderTemplate(
            $templateText,
            $client,
            $debt,
            $request->getSchemeAndHttpHost()
        );

        $this->notificationService->dispatch(
            client: $client,
            debt: $debt,
            channel: $validated['channel'],
            message: $rendered,
            userId: (string) $request->user()->id,
        );

        return back()->with('success', 'Recordatorio registrado y enviado al cliente.');
    }
}

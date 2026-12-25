<?php

namespace App\Http\Controllers\Web;

use App\Http\Controllers\Controller;
use App\Models\Client;
use App\Models\Debt;
use App\Models\PaymentApplication;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ReceiptController extends Controller
{
    public function show(Debt $debt): Response
    {
        return $this->renderReceipt($debt);
    }

    public function showPublic(string $token, string $debtId): Response
    {
        $client = Client::withoutGlobalScope('company')
            ->where('portal_token', $token)
            ->where('is_active', true)
            ->firstOrFail();

        $debt = Debt::withoutGlobalScope('company')
            ->where('company_id', $client->company_id)
            ->where('client_id', $client->id)
            ->findOrFail($debtId);

        return $this->renderReceipt($debt);
    }

    private function renderReceipt(Debt $debt): Response
    {
        $debt->load(['client', 'company:id,name,tax_id,logo_path']);

        $applications = PaymentApplication::withoutGlobalScope('company')
            ->with('receivedPayment:id,provider,payer_raw,payment_date')
            ->where('company_id', $debt->company_id)
            ->where('debt_id', $debt->id)
            ->where('type', 'application')
            ->orderBy('id')
            ->get()
            ->map(fn (PaymentApplication $ap): array => [
                'id' => $ap->id,
                'amount_cents' => $ap->applied_amount_cents,
                'channel' => ucfirst($ap->receivedPayment?->provider ?? 'caja'),
                'payer' => $ap->receivedPayment?->payer_raw ?? 'Pago en caja',
                'date' => ($ap->receivedPayment?->payment_date ?? $ap->created_at)?->setTimezone('America/Lima')->format('d/m/Y H:i'),
            ]);

        return Inertia::render('Receipts/Show', [
            'receipt' => [
                'number' => 'REC-'.strtoupper(substr(str_replace('-', '', (string) $debt->id), -8)),
                'issued_at' => now('America/Lima')->format('d/m/Y H:i'),
                'company_name' => $debt->company?->name ?? 'Kobra',
                'company_tax_id' => $debt->company?->tax_id,
                'company_logo_url' => $debt->company?->logo_path
                    ? Storage::disk('public')->url($debt->company->logo_path)
                    : null,
                'client_name' => $debt->client?->full_name ?? 'Cliente',
                'client_document' => $debt->client?->document_number,
                'concept' => $debt->concept,
                'due_date' => $debt->due_date->format('d/m/Y'),
                'status' => $debt->status->value,
                'amount_cents' => $debt->amount_cents,
                'paid_amount_cents' => $debt->paid_amount_cents,
                'pending_balance_cents' => $debt->pending_balance_cents,
            ],
            'applications' => $applications,
        ]);
    }
}

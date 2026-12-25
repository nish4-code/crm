<?php

namespace Tests\Feature;

use App\Enums\DebtStatus;
use App\Enums\HistoryAction;
use App\Enums\PaymentStatus;
use App\Enums\ReviewReason;
use App\Models\Client;
use App\Models\ClientAlias;
use App\Models\Company;
use App\Models\Debt;
use App\Models\Device;
use App\Models\RawNotification;
use App\Models\ReceivedPayment;
use App\Models\ReceivingAccount;
use App\Models\ReconciliationHistory;
use App\Models\User;
use App\Services\Reconciliation\AliasNormalizer;
use App\Services\Reconciliation\ReviewActionService;
use App\Support\CompanyContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReconciliationEngineTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private User $user;

    private ReceivingAccount $account;

    private Device $device;

    private string $plainToken = 'dev_test_token_123456';

    protected function setUp(): void
    {
        parent::setUp();

        $this->company = Company::query()->create([
            'name' => 'Empresa A',
            'slug' => 'empresa-a',
            'is_active' => true,
        ]);

        $this->user = User::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Operador A',
            'email' => 'operador@empresaa.pe',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->account = ReceivingAccount::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Yape Principal',
            'provider' => 'yape',
            'identifier' => '987654321',
            'owner_alias' => 'Empresa Pro*',
            'is_active' => true,
        ]);

        $this->device = Device::query()->create([
            'company_id' => $this->company->id,
            'receiving_account_id' => $this->account->id,
            'name' => 'Moto G Prueba',
            'api_key_hash' => hash('sha256', $this->plainToken),
            'api_key_prefix' => substr($this->plainToken, 0, 12),
            'is_active' => true,
        ]);
    }

    private function postNotification(string $body, string $timestamp = '2026-12-24T20:15:00-05:00', ?string $token = null)
    {
        return $this->withHeader('Authorization', 'Bearer '.($token ?? $this->plainToken))
            ->postJson('/api/v1/notifications', [
                'source_app' => 'com.bcp.innovacxion.yapeapp',
                'title' => 'Confirmación de Pago',
                'body' => $body,
                'device_timestamp' => $timestamp,
            ]);
    }

    private function createClientWithAlias(string $name, ?string $alias = null, ?Company $company = null): Client
    {
        $targetCompany = $company ?? $this->company;
        $normalizer = app(AliasNormalizer::class);

        $client = Client::query()->create([
            'company_id' => $targetCompany->id,
            'full_name' => $name,
            'is_active' => true,
        ]);

        if ($alias !== null) {
            ClientAlias::query()->create([
                'company_id' => $targetCompany->id,
                'client_id' => $client->id,
                'raw_alias' => $alias,
                'normalized_alias' => $normalizer->normalize($alias),
                'source' => 'manual',
            ]);
        }

        return $client;
    }

    public function test_exact_unique_match_auto_reconciles_debt_and_logs_history(): void
    {
        $client = $this->createClientWithAlias('Adan Jurado', 'Adan Jur*');
        $debt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Mensualidad diciembre',
            'amount_cents' => 1000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $response = $this->postNotification('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805');

        $response->assertStatus(202)->assertJson(['status' => 'queued']);

        $debt->refresh();
        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        $this->assertSame(DebtStatus::Paid, $debt->status);
        $this->assertSame($payment->id, $debt->assigned_payment_id);
        $this->assertSame(PaymentStatus::AutoReconciled, $payment->status);
        $this->assertSame($debt->id, $payment->debt_id);

        $this->assertDatabaseHas('reconciliation_histories', [
            'company_id' => $this->company->id,
            'received_payment_id' => $payment->id,
            'debt_id' => $debt->id,
            'action' => HistoryAction::AutoReconciled->value,
        ]);
    }

    public function test_first_payment_without_alias_routes_to_review_no_alias(): void
    {
        $client = $this->createClientWithAlias('Adan Jurado');
        $debt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Mensualidad diciembre',
            'amount_cents' => 1000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805')
            ->assertStatus(202);

        $debt->refresh();
        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        $this->assertSame(DebtStatus::Pending, $debt->status);
        $this->assertSame(PaymentStatus::InReview, $payment->status);
        $this->assertSame(ReviewReason::UnknownAlias, $payment->review_reason);
    }

    public function test_tie_marks_both_debts_under_review_and_payment_in_review(): void
    {
        $client = $this->createClientWithAlias('Nicolle Medina', 'Nicolle Med*');

        $debt1 = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Noviembre',
            'amount_cents' => 2000,
            'due_date' => '2026-11-24',
            'status' => DebtStatus::Pending,
        ]);

        $debt2 = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Diciembre',
            'amount_cents' => 2000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Nicolle Med* te envió un pago por S/ 20. El cód. de seguridad es: 123')
            ->assertStatus(202);

        $debt1->refresh();
        $debt2->refresh();
        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        $this->assertSame(PaymentStatus::InReview, $payment->status);
        $this->assertSame(ReviewReason::AmbiguousTie, $payment->review_reason);
        $this->assertSame(DebtStatus::UnderReview, $debt1->status);
        $this->assertSame(DebtStatus::UnderReview, $debt2->status);
        $this->assertSame($payment->id, $debt1->tie_payment_id);
        $this->assertSame($payment->id, $debt2->tie_payment_id);
    }

    public function test_different_amount_routes_to_review_amount_mismatch(): void
    {
        $client = $this->createClientWithAlias('Adan Jurado', 'Adan Jur*');
        Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Mensualidad',
            'amount_cents' => 7000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Adan Jur* te envió un pago por S/ 65. El cód. de seguridad es: 501')
            ->assertStatus(202);

        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        $this->assertSame(PaymentStatus::InReview, $payment->status);
        $this->assertSame(ReviewReason::AmountMismatch, $payment->review_reason);
    }

    public function test_macrodroid_retry_with_same_dedupe_hash_returns_200_and_creates_single_record(): void
    {
        $body = 'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805';
        $timestamp = '2026-12-24T20:15:00-05:00';

        $first = $this->postNotification($body, $timestamp);
        $first->assertStatus(202)->assertJson(['status' => 'queued']);

        $second = $this->postNotification($body, $timestamp);
        $second->assertStatus(200)->assertJson([
            'status' => 'duplicate_ignored',
            'notification_id' => $first->json('notification_id'),
        ]);

        $this->assertSame(1, RawNotification::withoutGlobalScope('company')->count());
        $this->assertSame(1, ReceivedPayment::withoutGlobalScope('company')->count());
    }

    public function test_two_real_identical_payments_within_15_minutes_flags_second_as_possible_duplicate(): void
    {
        $client = $this->createClientWithAlias('Adan Jurado', 'Adan Jur*');
        Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota 1',
            'amount_cents' => 1000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);
        Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota 2',
            'amount_cents' => 1000,
            'due_date' => '2026-12-25',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification(
            'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805',
            '2026-12-24T20:15:00-05:00'
        )->assertStatus(202);

        $this->postNotification(
            'Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 912',
            '2026-12-24T20:17:00-05:00'
        )->assertStatus(202);

        $payments = ReceivedPayment::withoutGlobalScope('company')->orderBy('id')->get();

        $this->assertCount(2, $payments);
        $this->assertSame(PaymentStatus::InReview, $payments[1]->status);
        $this->assertSame(ReviewReason::PossibleDuplicate, $payments[1]->review_reason);
    }

    public function test_self_transfer_is_automatically_ignored(): void
    {
        $this->postNotification('Empresa Pro* te envió un pago por S/ 100. El cód. de seguridad es: 333')
            ->assertStatus(202);

        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        $this->assertSame(PaymentStatus::Ignored, $payment->status);
        $this->assertSame(ReviewReason::OwnTransfer, $payment->review_reason);
        $this->assertDatabaseHas('reconciliation_histories', [
            'received_payment_id' => $payment->id,
            'action' => HistoryAction::Ignored->value,
        ]);
    }

    public function test_manual_assignment_marks_debt_paid_and_learns_alias(): void
    {
        $client = $this->createClientWithAlias('Luis Paredes');
        $debt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Diciembre',
            'amount_cents' => 5000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Luis Par* te envió un pago por S/ 50. El cód. de seguridad es: 777')
            ->assertStatus(202);

        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();
        $this->assertSame(ReviewReason::UnknownAlias, $payment->review_reason);

        CompanyContext::runWith($this->company->id, function () use ($payment, $debt): void {
            app(ReviewActionService::class)->assignPayment($payment->id, $debt->id, $this->user->id, true);
        });

        $debt->refresh();
        $payment->refresh();

        $this->assertSame(DebtStatus::Paid, $debt->status);
        $this->assertSame(PaymentStatus::Assigned, $payment->status);
        $this->assertDatabaseHas('client_aliases', [
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'normalized_alias' => 'luis par*',
            'source' => 'assignment',
        ]);
        $this->assertDatabaseHas('reconciliation_histories', [
            'received_payment_id' => $payment->id,
            'debt_id' => $debt->id,
            'action' => HistoryAction::ManuallyAssigned->value,
        ]);
    }

    public function test_tie_resolution_pays_selected_debt_and_releases_other_to_pending(): void
    {
        $client = $this->createClientWithAlias('Nicolle Medina', 'Nicolle Med*');

        $debt1 = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota 1',
            'amount_cents' => 2000,
            'due_date' => '2026-11-24',
            'status' => DebtStatus::Pending,
        ]);

        $debt2 = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota 2',
            'amount_cents' => 2000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Nicolle Med* te envió un pago por S/ 20. El cód. de seguridad es: 123')
            ->assertStatus(202);

        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        CompanyContext::runWith($this->company->id, function () use ($payment, $debt1): void {
            app(ReviewActionService::class)->assignPayment($payment->id, $debt1->id, $this->user->id, false);
        });

        $debt1->refresh();
        $debt2->refresh();

        $this->assertSame(DebtStatus::Paid, $debt1->status);
        $this->assertNull($debt1->tie_payment_id);
        $this->assertSame(DebtStatus::Pending, $debt2->status);
        $this->assertNull($debt2->tie_payment_id);
    }

    public function test_undo_reverts_debt_to_pending_and_payment_to_in_review(): void
    {
        $client = $this->createClientWithAlias('Adan Jurado', 'Adan Jur*');
        $debt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Diciembre',
            'amount_cents' => 1000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805')
            ->assertStatus(202);

        $payment = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();
        $this->assertSame(PaymentStatus::AutoReconciled, $payment->status);

        CompanyContext::runWith($this->company->id, function () use ($payment): void {
            app(ReviewActionService::class)->undoPayment($payment->id, $this->user->id, 'Error de asignación');
        });

        $debt->refresh();
        $payment->refresh();

        $this->assertSame(DebtStatus::Pending, $debt->status);
        $this->assertNull($debt->assigned_payment_id);
        $this->assertSame(PaymentStatus::InReview, $payment->status);
        $this->assertNull($payment->debt_id);

        $this->assertSame(2, ReconciliationHistory::withoutGlobalScope('company')->where('received_payment_id', $payment->id)->count());
        $this->assertDatabaseHas('reconciliation_histories', [
            'received_payment_id' => $payment->id,
            'action' => HistoryAction::Reverted->value,
        ]);
    }

    public function test_multi_tenant_isolation_prevents_cross_company_matching(): void
    {
        $companyB = Company::query()->create([
            'name' => 'Empresa B',
            'slug' => 'empresa-b',
            'is_active' => true,
        ]);

        $clientB = $this->createClientWithAlias('Adan Jurado B', 'Adan Jur*', $companyB);
        $debtB = Debt::query()->create([
            'company_id' => $companyB->id,
            'client_id' => $clientB->id,
            'concept' => 'Deuda empresa B',
            'amount_cents' => 1000,
            'due_date' => '2026-12-24',
            'status' => DebtStatus::Pending,
        ]);

        $this->postNotification('Adan Jur* te envió un pago por S/ 10. El cód. de seguridad es: 805')
            ->assertStatus(202);

        $debtB->refresh();
        $paymentA = ReceivedPayment::withoutGlobalScope('company')->firstOrFail();

        $this->assertSame($this->company->id, $paymentA->company_id);
        $this->assertSame(PaymentStatus::InReview, $paymentA->status);
        $this->assertSame(ReviewReason::UnknownAlias, $paymentA->review_reason);
        $this->assertSame(DebtStatus::Pending, $debtB->status);
        $this->assertNull($debtB->assigned_payment_id);
    }
}

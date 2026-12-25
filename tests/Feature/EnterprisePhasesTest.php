<?php

namespace Tests\Feature;

use App\Enums\DebtStatus;
use App\Enums\PaymentStatus;
use App\Models\CashShift;
use App\Models\Client;
use App\Models\Company;
use App\Models\CompanyApiToken;
use App\Models\Debt;
use App\Models\Device;
use App\Models\Plan;
use App\Models\PortalVoucher;
use App\Models\RawNotification;
use App\Models\ReceivedPayment;
use App\Models\ReceivingAccount;
use App\Models\Subscription;
use App\Models\User;
use App\Services\Webhooks\WebhookDispatcherService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class EnterprisePhasesTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private User $user;

    private ReceivingAccount $account;

    private Device $device;

    protected function setUp(): void
    {
        parent::setUp();

        $this->company = Company::query()->create([
            'name' => 'Empresa Enterprise',
            'slug' => 'empresa-enterprise',
            'tax_id' => '20601234567',
            'is_active' => true,
        ]);

        $this->user = User::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Admin Enterprise',
            'email' => 'admin@enterprise.pe',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->account = ReceivingAccount::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Yape Enterprise',
            'provider' => 'yape',
            'identifier' => '999111222',
            'is_active' => true,
        ]);

        $this->device = Device::query()->create([
            'company_id' => $this->company->id,
            'receiving_account_id' => $this->account->id,
            'name' => 'Android Enterprise',
            'api_key_hash' => hash('sha256', 'dev_enterprise_token_001'),
            'api_key_prefix' => 'dev_enterpri',
            'is_active' => true,
        ]);
    }

    public function test_phase_2_multi_debt_partial_payment_credit_balance_and_undo(): void
    {
        $client = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'Ana Torres',
            'document_number' => '45123456',
            'is_active' => true,
        ]);

        $debt1 = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota enero',
            'amount_cents' => 7000,
            'due_date' => '2026-01-15',
            'status' => DebtStatus::Pending,
        ]);

        $debt2 = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota febrero',
            'amount_cents' => 7000,
            'due_date' => '2026-02-15',
            'status' => DebtStatus::Pending,
        ]);

        $notification = RawNotification::query()->create([
            'company_id' => $this->company->id,
            'device_id' => $this->device->id,
            'receiving_account_id' => $this->account->id,
            'source_app' => 'yape',
            'raw_title' => 'Yape!',
            'raw_body' => 'Yape! Ana Torres te envio un pago por S/ 120.00',
            'raw_payload' => [],
            'dedupe_hash' => hash('sha256', 'aviso-multi-1'),
            'processing_status' => 'processed',
        ]);

        $payment = ReceivedPayment::query()->create([
            'company_id' => $this->company->id,
            'raw_notification_id' => $notification->id,
            'receiving_account_id' => $this->account->id,
            'provider' => 'yape',
            'payer_raw' => 'Ana Torres',
            'payer_normalized' => 'ana torres',
            'amount_cents' => 12000,
            'payment_date' => now(),
            'status' => PaymentStatus::InReview,
        ]);

        $this->actingAs($this->user)
            ->post("/reconciliation/{$payment->id}/apply-multiple", [
                'applications' => [
                    ['debt_id' => $debt1->id, 'amount_cents' => 7000],
                    ['debt_id' => $debt2->id, 'amount_cents' => 4000],
                ],
                'save_alias' => true,
                'send_excess_to_credit' => true,
            ])
            ->assertRedirect();

        $this->assertSame(DebtStatus::Paid, $debt1->fresh()->status);
        $this->assertSame(0, $debt1->fresh()->pending_balance_cents);
        $this->assertSame(DebtStatus::PartiallyPaid, $debt2->fresh()->status);
        $this->assertSame(4000, $debt2->fresh()->paid_amount_cents);
        $this->assertSame(3000, $debt2->fresh()->pending_balance_cents);
        $this->assertSame(1000, $client->fresh()->credit_balance_cents);

        $this->actingAs($this->user)
            ->post("/reconciliation/{$payment->id}/undo")
            ->assertRedirect();

        $this->assertSame(DebtStatus::Pending, $debt1->fresh()->status);
        $this->assertSame(DebtStatus::Pending, $debt2->fresh()->status);
        $this->assertSame(7000, $debt2->fresh()->pending_balance_cents);
        $this->assertSame(0, $client->fresh()->credit_balance_cents);
    }

    public function test_phase_3_subscriptions_collections_and_public_portal(): void
    {
        $client = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'Luis Ramos',
            'document_number' => '44112233',
            'phone' => '987654321',
            'is_active' => true,
        ]);

        $this->actingAs($this->user)
            ->post('/subscriptions/plans', [
                'name' => 'Fibra 200 Mbps',
                'amount_soles' => '89.90',
                'billing_cycle' => 'monthly',
                'default_due_day' => 10,
                'daily_late_fee_soles' => '1.00',
            ])
            ->assertRedirect();

        $plan = Plan::withoutGlobalScope('company')->firstOrFail();
        $this->assertSame(8990, $plan->amount_cents);

        $this->actingAs($this->user)
            ->post('/subscriptions', [
                'client_id' => $client->id,
                'plan_id' => $plan->id,
                'start_date' => now()->format('Y-m-d'),
                'next_due_date' => now()->format('Y-m-d'),
                'due_day' => 10,
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/subscriptions/generate-cycle')
            ->assertRedirect();

        $debt = Debt::withoutGlobalScope('company')->where('client_id', $client->id)->firstOrFail();
        $this->assertSame(8990, $debt->amount_cents);
        $this->assertNotNull(Subscription::withoutGlobalScope('company')->first()->last_generated_period);

        $this->actingAs($this->user)
            ->post("/collections/debts/{$debt->id}/reminder", [
                'channel' => 'whatsapp',
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('collection_notifications', [
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'debt_id' => $debt->id,
            'channel' => 'whatsapp',
        ]);

        $this->get('/portal/'.$client->portal_token)->assertOk();
    }

    public function test_phase_4_and_5_team_webhooks_and_system_health(): void
    {
        $this->actingAs($this->user)
            ->post('/settings/team/branches', [
                'name' => 'Sede Sur',
                'code' => 'LIM-SUR',
                'address' => 'Av. Principal 123',
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/settings/team/users', [
                'name' => 'Operador Uno',
                'email' => 'operador1@enterprise.pe',
                'password' => 'secreto123',
                'role' => 'operator',
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/settings/integrations/webhooks', [
                'name' => 'MikroTik Reconexion',
                'url' => 'https://example.com/webhook',
                'events' => ['payment.reconciled', 'debt.paid'],
            ])
            ->assertRedirect();

        $dispatcher = app(WebhookDispatcherService::class);
        $this->assertSame(
            hash_hmac('sha256', '{"ok":true}', 'secret'),
            $dispatcher->signPayload('{"ok":true}', 'secret')
        );

        $this->actingAs($this->user)->get('/subscriptions')->assertOk();
        $this->actingAs($this->user)->get('/collections')->assertOk();
        $this->actingAs($this->user)->get('/settings/team')->assertOk();
        $this->actingAs($this->user)->get('/settings/integrations')->assertOk();
        $this->actingAs($this->user)->get('/settings/system')->assertOk();

        $this->artisan('kobra:generate-installments')->assertSuccessful();
        $this->artisan('kobra:check-devices')->assertSuccessful();
    }

    public function test_manual_payment_cancellation_and_bulk_actions_on_debts(): void
    {
        $client = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'María Salazar',
            'document_number' => '45990011',
            'phone' => '988776655',
            'is_active' => true,
        ]);

        $partialDebt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota marzo',
            'amount_cents' => 10000,
            'due_date' => '2026-03-10',
            'status' => DebtStatus::Pending,
        ]);

        $cancelDebt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota duplicada',
            'amount_cents' => 5000,
            'due_date' => '2026-03-10',
            'status' => DebtStatus::Pending,
        ]);

        $bulkDebt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota abril',
            'amount_cents' => 8000,
            'due_date' => '2026-04-10',
            'status' => DebtStatus::Pending,
        ]);

        $this->actingAs($this->user)
            ->post("/debts/{$partialDebt->id}/manual-payment", [
                'amount_soles' => '40.00',
                'method' => 'cash',
                'note' => 'Abono en caja',
            ])
            ->assertRedirect();

        $this->assertSame(DebtStatus::PartiallyPaid, $partialDebt->fresh()->status);
        $this->assertSame(6000, $partialDebt->fresh()->pending_balance_cents);

        $this->actingAs($this->user)
            ->patch("/debts/{$cancelDebt->id}/cancel")
            ->assertRedirect();

        $this->assertSame(DebtStatus::Cancelled, $cancelDebt->fresh()->status);
        $this->assertSame(0, $cancelDebt->fresh()->pending_balance_cents);

        $this->actingAs($this->user)
            ->post('/debts/bulk-actions', [
                'action' => 'mark_paid',
                'debt_ids' => [$bulkDebt->id],
            ])
            ->assertRedirect();

        $this->assertSame(DebtStatus::Paid, $bulkDebt->fresh()->status);
        $this->assertSame(0, $bulkDebt->fresh()->pending_balance_cents);
    }

    public function test_full_detail_pages_and_row_actions(): void
    {
        $client = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'Jorge Quispe',
            'document_number' => '46112233',
            'phone' => '991122334',
            'is_active' => true,
        ]);

        $debt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota mayo',
            'amount_cents' => 9500,
            'due_date' => '2026-05-15',
            'status' => DebtStatus::Pending,
        ]);

        $this->actingAs($this->user)->get("/clients/{$client->id}")->assertOk();
        $this->actingAs($this->user)->get("/debts/{$debt->id}")->assertOk();

        $this->actingAs($this->user)
            ->put("/debts/{$debt->id}", [
                'concept' => 'Cuota mayo actualizada',
                'due_date' => '2026-05-20',
            ])
            ->assertRedirect();

        $this->assertSame('Cuota mayo actualizada', $debt->fresh()->concept);

        $this->actingAs($this->user)
            ->patch("/clients/{$client->id}/toggle")
            ->assertRedirect();
        $this->assertFalse($client->fresh()->is_active);

        $oldHash = $this->device->api_key_hash;
        $this->actingAs($this->user)
            ->post("/settings/devices/{$this->device->id}/rotate-token")
            ->assertRedirect();
        $this->assertNotSame($oldHash, $this->device->fresh()->api_key_hash);
    }

    public function test_profile_notifications_feed_and_daily_cash_closing(): void
    {
        $this->actingAs($this->user)->get('/profile')->assertOk();

        $this->actingAs($this->user)
            ->put('/profile/details', [
                'name' => 'Admin Actualizado',
                'email' => $this->user->email,
                'table_density' => 'compact',
            ])
            ->assertRedirect();

        $this->assertSame('compact', $this->user->fresh()->table_density);

        $this->actingAs($this->user)
            ->put('/profile/password', [
                'current_password' => 'password',
                'password' => 'nuevaClave2027',
                'password_confirmation' => 'nuevaClave2027',
            ])
            ->assertRedirect();

        $feed = $this->actingAs($this->user)
            ->getJson('/notifications/feed')
            ->assertOk()
            ->assertJsonStructure(['pending_review_count', 'unread_count', 'checked_at', 'items']);

        $this->assertIsInt($feed->json('pending_review_count'));

        $this->actingAs($this->user)
            ->postJson('/notifications/read')
            ->assertOk()
            ->assertJson(['ok' => true]);

        $this->assertNotNull($this->user->fresh()->notifications_read_at);

        $this->actingAs($this->user)
            ->get('/reports/export/daily-closing?date='.now()->format('Y-m-d'))
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }

    public function test_payment_alerts_configuration_email_and_telegram(): void
    {
        Http::fake([
            'api.telegram.org/*' => Http::response(['ok' => true], 200),
        ]);

        $this->actingAs($this->user)->get('/settings/alerts')->assertOk();

        $this->actingAs($this->user)
            ->put('/settings/alerts', [
                'email_enabled' => true,
                'sender_name' => 'Kobra Alertas',
                'sender_email' => 'alertas@enterprise.pe',
                'recipient_user_ids' => [$this->user->id],
                'extra_emails' => 'gerencia@enterprise.pe, contador@enterprise.pe',
                'telegram_enabled' => true,
                'telegram_bot_token' => '123456:fake-bot-token',
                'telegram_chat_id' => '-100999888777',
                'events' => ['payment.auto_reconciled', 'payment.in_review', 'payment.manual'],
            ])
            ->assertRedirect();

        $this->actingAs($this->user)
            ->post('/settings/alerts/test-email')
            ->assertRedirect()
            ->assertSessionHas('success');

        $this->actingAs($this->user)
            ->post('/settings/alerts/test-telegram')
            ->assertRedirect()
            ->assertSessionHas('success');

        $client = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'Rosa Mendoza',
            'document_number' => '47889900',
            'is_active' => true,
        ]);

        $debt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota junio',
            'amount_cents' => 6000,
            'due_date' => '2026-06-15',
            'status' => DebtStatus::Pending,
        ]);

        $this->actingAs($this->user)
            ->post("/debts/{$debt->id}/manual-payment", [
                'amount_soles' => '60.00',
                'method' => 'cash',
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('audit_events', [
            'company_id' => $this->company->id,
            'event' => 'alert.sent',
        ]);
    }

    public function test_v2_public_api_cash_shift_receipt_voucher_and_superadmin(): void
    {
        $plainApiToken = 'kbr_test_public_api_token_1234567890';
        CompanyApiToken::query()->create([
            'company_id' => $this->company->id,
            'name' => 'ERP Test',
            'token_hash' => hash('sha256', $plainApiToken),
            'token_prefix' => substr($plainApiToken, 0, 14),
            'abilities' => ['clients:rw', 'debts:rw', 'payments:r'],
            'is_active' => true,
        ]);

        $createdClient = $this->withToken($plainApiToken)
            ->postJson('/api/v1/clients', [
                'full_name' => 'Cliente API Externo',
                'document_number' => '48112233',
            ])
            ->assertCreated();

        $clientId = (string) $createdClient->json('data.id');

        $createdDebt = $this->withToken($plainApiToken)
            ->postJson('/api/v1/debts', [
                'client_id' => $clientId,
                'concept' => 'Cuota API',
                'amount_cents' => 12500,
                'due_date' => '2026-07-15',
            ])
            ->assertCreated();

        $debtId = (string) $createdDebt->json('data.id');
        $this->withToken($plainApiToken)->getJson('/api/v1/payments')->assertOk();

        $this->actingAs($this->user)->get("/debts/{$debtId}/receipt")->assertOk();

        $this->actingAs($this->user)
            ->post('/cash-register/open', ['opening_amount_soles' => '100.00'])
            ->assertRedirect();

        $shift = CashShift::withoutGlobalScope('company')->firstOrFail();

        $this->actingAs($this->user)
            ->post("/cash-register/{$shift->id}/close", ['counted_cash_soles' => '100.00'])
            ->assertRedirect();

        $this->assertSame('closed', $shift->fresh()->status);
        $this->assertSame(0, $shift->fresh()->difference_cents);

        $client = Client::withoutGlobalScope('company')->findOrFail($clientId);
        $this->post("/portal/{$client->portal_token}/voucher", [
            'channel' => 'yape',
            'operation_number' => '00991122',
            'amount_soles' => '125.00',
        ])->assertRedirect();

        $this->assertDatabaseHas('portal_vouchers', [
            'company_id' => $this->company->id,
            'client_id' => $clientId,
            'operation_number' => '00991122',
            'amount_cents' => 12500,
        ]);

        $this->actingAs($this->user)->get('/superadmin')->assertOk();
        $this->artisan('kobra:process-collections')->assertSuccessful();
    }

    public function test_v3_competitive_modules_end_to_end(): void
    {
        $client = Client::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'full_name' => 'Sofía Paredes Ruiz',
            'document_number' => '45990011',
            'phone' => '999888777',
            'is_active' => true,
        ]);

        $debt1 = Debt::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota Fibra Marzo',
            'amount_cents' => 10000,
            'paid_amount_cents' => 0,
            'pending_balance_cents' => 10000,
            'due_date' => '2026-03-10',
            'status' => DebtStatus::Pending,
        ]);

        $voucher = PortalVoucher::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'debt_id' => $debt1->id,
            'channel' => 'yape',
            'operation_number' => 'OP-778899',
            'amount_cents' => 10000,
            'status' => 'pending',
        ]);

        $this->actingAs($this->user)->get('/reconciliation/vouchers')->assertOk();
        $this->actingAs($this->user)->post("/reconciliation/vouchers/{$voucher->id}/approve")->assertRedirect();
        $this->assertSame('approved', $voucher->fresh()->status);
        $this->assertSame(DebtStatus::Paid, $debt1->fresh()->status);

        $debt2 = Debt::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Cuota Fibra Abril',
            'amount_cents' => 10000,
            'paid_amount_cents' => 0,
            'pending_balance_cents' => 10000,
            'due_date' => '2026-04-10',
            'status' => DebtStatus::Pending,
        ]);

        $this->actingAs($this->user)->post('/promises', [
            'debt_id' => $debt2->id,
            'due_date' => '2026-04-20',
            'notes' => 'Paga el lunes por Plin',
        ])->assertRedirect();
        $this->actingAs($this->user)->get('/promises')->assertOk();

        $this->actingAs($this->user)->post("/debts/{$debt2->id}/adjustments", [
            'type' => 'discount',
            'amount_soles' => '10.00',
            'reason' => 'Descuento fidelidad',
        ])->assertRedirect();
        $this->assertSame(9000, $debt2->fresh()->pending_balance_cents);

        $this->actingAs($this->user)->post("/debts/{$debt2->id}/split", [
            'installments' => 3,
            'first_due_date' => '2026-05-01',
            'frequency' => 'monthly',
        ])->assertRedirect();
        $this->assertSame(DebtStatus::Cancelled, $debt2->fresh()->status);
        $this->assertSame(
            9000,
            (int) Debt::withoutGlobalScope('company')
                ->where('client_id', $client->id)
                ->where('status', DebtStatus::Pending->value)
                ->sum('amount_cents')
        );

        $this->actingAs($this->user)->post('/collections/rules', [
            'name' => 'Aviso 3 días antes',
            'relative_days' => -3,
            'action' => 'notify_whatsapp',
            'channel' => 'whatsapp',
        ])->assertRedirect();

        $this->actingAs($this->user)->post('/cash-register/open', ['opening_amount_soles' => '200.00'])->assertRedirect();
        $this->actingAs($this->user)->post('/cash-register/movements', [
            'type' => 'expense',
            'category' => 'operating_expense',
            'amount_soles' => '45.00',
            'description' => 'Movilidad cobranza',
        ])->assertRedirect();

        $shift = CashShift::withoutGlobalScope('company')->where('status', 'open')->firstOrFail();
        $this->actingAs($this->user)->post("/cash-register/{$shift->id}/close", [
            'counted_cash_soles' => '155.00',
        ])->assertRedirect();
        $this->assertSame(15500, $shift->fresh()->expected_cash_cents);
        $this->assertSame(0, $shift->fresh()->difference_cents);

        $this->actingAs($this->user)->post("/clients/{$client->id}/activities", [
            'channel' => 'call',
            'outcome' => 'contacted',
            'summary' => 'Confirmó acuerdo de 3 cuotas',
        ])->assertRedirect();

        $this->actingAs($this->user)->post('/tickets', [
            'client_id' => $client->id,
            'subject' => 'Consulta por fraccionamiento',
            'description' => 'Solicita cronograma por WhatsApp',
            'priority' => 'medium',
        ])->assertRedirect();
        $this->actingAs($this->user)->get('/tickets')->assertOk();
        $this->actingAs($this->user)->get('/reports')->assertOk();
    }

    public function test_v4_branding_qr_and_dashboard_action_center(): void
    {
        Storage::fake('public');

        $this->actingAs($this->user)->get('/settings/brand')->assertOk();

        $logo = UploadedFile::fake()->image('logo.png', 200, 200);
        $this->actingAs($this->user)
            ->post('/settings/brand', [
                'name' => 'Fibra Norte SAC',
                'tax_id' => '20601234567',
                'portal_color' => '#0f172a',
                'portal_message' => 'Bienvenido a tu portal de pagos.',
                'support_whatsapp' => '987654321',
                'logo' => $logo,
            ])
            ->assertRedirect();

        $this->company->refresh();
        $this->assertSame('#0f172a', $this->company->portal_color);
        $this->assertNotNull($this->company->logo_path);

        $qr = UploadedFile::fake()->image('qr-yape.png', 300, 300);
        $this->actingAs($this->user)
            ->post("/settings/accounts/{$this->account->id}/qr", [
                'qr' => $qr,
            ])
            ->assertRedirect();

        $this->account->refresh();
        $this->assertNotNull($this->account->qr_path);

        $client = Client::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'full_name' => 'Carlos Ramos Vega',
            'document_number' => '45123456',
            'is_active' => true,
        ]);

        $this->get("/portal/{$client->portal_token}")->assertOk();
        $this->actingAs($this->user)->get('/dashboard')->assertOk();
    }

    public function test_client_portal_dni_first_entry_and_passcode_flow(): void
    {
        $client = Client::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'full_name' => 'Lucía Quispe Mamani',
            'document_number' => '74125896',
            'is_active' => true,
        ]);

        $this->get('/portal')->assertOk();

        $this->post('/portal/lookup', ['document_number' => '00000000'])
            ->assertSessionHasErrors('document_number');

        $this->post('/portal/lookup', ['document_number' => '74125896'])
            ->assertRedirect("/portal/{$client->portal_token}");

        $this->post("/portal/{$client->portal_token}/passcode", [
            'passcode_type' => 'pin',
            'passcode' => '4829',
            'passcode_confirmation' => '4829',
        ])->assertRedirect();

        $client->refresh();
        $this->assertTrue($client->hasPortalPasscode());
        $this->assertSame('pin', $client->portal_passcode_type);

        $this->post("/portal/{$client->portal_token}/logout")
            ->assertRedirect("/portal/{$client->portal_token}");

        $this->post("/portal/{$client->portal_token}/authenticate", [
            'passcode' => '9999',
        ])->assertSessionHasErrors('passcode');

        $this->post("/portal/{$client->portal_token}/authenticate", [
            'passcode' => '4829',
        ])->assertRedirect("/portal/{$client->portal_token}");

        $this->actingAs($this->user)
            ->post("/clients/{$client->id}/reset-portal-passcode")
            ->assertRedirect();

        $client->refresh();
        $this->assertFalse($client->hasPortalPasscode());
    }

    public function test_portal_voucher_anti_duplication_and_payment_linking(): void
    {
        $client = Client::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'full_name' => 'Rosa Mendoza Paz',
            'document_number' => '70123456',
            'is_active' => true,
        ]);

        $openDebt = Debt::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Mensualidad diciembre',
            'amount_cents' => 8000,
            'paid_amount_cents' => 0,
            'pending_balance_cents' => 8000,
            'due_date' => '2026-12-25',
            'status' => \App\Enums\DebtStatus::Pending,
        ]);

        $this->post("/portal/{$client->portal_token}/voucher", [
            'debt_id' => $openDebt->id,
            'channel' => 'yape',
            'operation_number' => 'OP-778899',
            'amount_soles' => '80.00',
        ])->assertRedirect();

        $this->post("/portal/{$client->portal_token}/voucher", [
            'debt_id' => $openDebt->id,
            'channel' => 'yape',
            'operation_number' => 'op-778899',
            'amount_soles' => '80.00',
        ])->assertSessionHasErrors('operation_number');

        $rawNotification = \App\Models\RawNotification::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'device_id' => $this->device->id,
            'receiving_account_id' => $this->account->id,
            'source_app' => 'com.bcp.innovacxion.yapeapp',
            'raw_title' => 'Yape!',
            'raw_body' => 'Familiar Desconocido te envió un pago por S/ 80.00',
            'raw_payload' => ['amount' => 8000],
            'dedupe_hash' => hash('sha256', 'voucher-link-test-1'),
            'processing_status' => \App\Enums\NotificationStatus::Processed,
            'received_at' => now(),
            'processed_at' => now(),
        ]);

        $receivedPayment = \App\Models\ReceivedPayment::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'raw_notification_id' => $rawNotification->id,
            'receiving_account_id' => $this->account->id,
            'provider' => 'yape',
            'payer_raw' => 'Familiar Desconocido',
            'payer_normalized' => 'familiar desconocido',
            'amount_cents' => 8000,
            'applied_amount_cents' => 0,
            'available_amount_cents' => 8000,
            'payment_date' => now(),
            'status' => \App\Enums\PaymentStatus::InReview,
        ]);

        $voucher = \App\Models\PortalVoucher::withoutGlobalScope('company')
            ->where('client_id', $client->id)
            ->firstOrFail();

        $this->actingAs($this->user)
            ->post("/reconciliation/vouchers/{$voucher->id}/approve", [
                'review_note' => 'Verificado y vinculado con Yape',
                'link_received_payment_id' => $receivedPayment->id,
            ])
            ->assertRedirect();

        $this->assertSame(\App\Enums\DebtStatus::Paid, $openDebt->fresh()->status);
        $this->assertSame(\App\Enums\PaymentStatus::Assigned, $receivedPayment->fresh()->status);
        $this->assertSame(0, $client->fresh()->credit_balance_cents);

        $duplicateVoucher = \App\Models\PortalVoucher::withoutGlobalScope('company')->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'debt_id' => $openDebt->id,
            'channel' => 'yape',
            'operation_number' => 'OP-999999',
            'amount_cents' => 8000,
            'status' => 'pending',
        ]);

        $this->actingAs($this->user)
            ->post("/reconciliation/vouchers/{$duplicateVoucher->id}/approve")
            ->assertSessionHas('error');

        $this->assertSame('pending', $duplicateVoucher->fresh()->status);
        $this->assertSame(0, $client->fresh()->credit_balance_cents);
    }
}

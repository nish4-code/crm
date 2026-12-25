<?php

namespace Tests\Feature;

use App\Enums\DebtStatus;
use App\Models\Client;
use App\Models\Company;
use App\Models\Debt;
use App\Models\Device;
use App\Models\ReceivingAccount;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ScalingPhaseOneTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private User $user;

    private ReceivingAccount $account;

    private Device $device;

    private string $plainToken = 'dev_scaling_phase1_token_1234567890';

    protected function setUp(): void
    {
        parent::setUp();

        $this->company = Company::query()->create([
            'name' => 'Empresa Escala',
            'slug' => 'empresa-escala',
            'is_active' => true,
        ]);

        $this->user = User::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Admin Escala',
            'email' => 'admin@escala.pe',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'is_active' => true,
        ]);

        $this->account = ReceivingAccount::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Yape Escala',
            'provider' => 'yape',
            'identifier' => '999888777',
            'is_active' => true,
        ]);

        $this->device = Device::query()->create([
            'company_id' => $this->company->id,
            'receiving_account_id' => $this->account->id,
            'name' => 'Android Escala',
            'api_key_hash' => hash('sha256', $this->plainToken),
            'api_key_prefix' => substr($this->plainToken, 0, 12),
            'is_active' => true,
        ]);
    }

    public function test_async_search_endpoints_filter_and_isolate_by_company(): void
    {
        $clientA = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'Carlos Mendoza',
            'document_number' => '40112233',
            'is_active' => true,
        ]);

        $otherDebt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $clientA->id,
            'concept' => 'Cuota octubre',
            'amount_cents' => 5000,
            'due_date' => '2026-10-10',
            'status' => DebtStatus::Pending,
        ]);

        $exactDebt = Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $clientA->id,
            'concept' => 'Cuota noviembre',
            'amount_cents' => 7500,
            'due_date' => '2026-11-10',
            'status' => DebtStatus::Pending,
        ]);

        $otherCompany = Company::query()->create([
            'name' => 'Otra Empresa',
            'slug' => 'otra-empresa',
            'is_active' => true,
        ]);

        $otherClient = Client::query()->create([
            'company_id' => $otherCompany->id,
            'full_name' => 'Carlos Externo',
            'document_number' => '40998877',
            'is_active' => true,
        ]);

        Debt::query()->create([
            'company_id' => $otherCompany->id,
            'client_id' => $otherClient->id,
            'concept' => 'Cuota externa',
            'amount_cents' => 7500,
            'due_date' => '2026-10-01',
            'status' => DebtStatus::Pending,
        ]);

        $clientsResponse = $this->actingAs($this->user)
            ->getJson('/search/clients?q=Carlos')
            ->assertOk();

        $this->assertCount(1, $clientsResponse->json('data'));
        $this->assertSame($clientA->id, $clientsResponse->json('data.0.id'));

        $debtsResponse = $this->actingAs($this->user)
            ->getJson('/search/available-debts?q=Carlos&amount_cents=7500')
            ->assertOk();

        $this->assertCount(2, $debtsResponse->json('data'));
        $this->assertSame($exactDebt->id, $debtsResponse->json('data.0.id'));
        $this->assertSame($otherDebt->id, $debtsResponse->json('data.1.id'));
    }

    public function test_suspended_company_is_blocked_in_web_and_api(): void
    {
        $this->company->update(['is_active' => false]);

        $this->actingAs($this->user)
            ->get('/dashboard')
            ->assertForbidden();

        $this->withToken($this->plainToken)
            ->postJson('/api/v1/notifications', [
                'source_app' => 'com.bcp.innovacxion.yapeapp',
                'title' => 'Yape!',
                'body' => 'Yape! Juan Perez* te envio un pago por S/ 50.00',
                'device_timestamp' => '2026-12-25T10:00:00-05:00',
            ])
            ->assertUnauthorized();
    }

    public function test_core_paginated_views_and_dashboard_render_successfully(): void
    {
        $client = Client::query()->create([
            'company_id' => $this->company->id,
            'full_name' => 'Lucia Paredes',
            'document_number' => '41223344',
            'is_active' => true,
        ]);

        Debt::query()->create([
            'company_id' => $this->company->id,
            'client_id' => $client->id,
            'concept' => 'Mensualidad diciembre',
            'amount_cents' => 8900,
            'due_date' => '2026-12-20',
            'status' => DebtStatus::Pending,
        ]);

        $this->actingAs($this->user)->get('/dashboard')->assertOk();
        $this->actingAs($this->user)->get('/clients')->assertOk();
        $this->actingAs($this->user)->get('/debts')->assertOk();
        $this->actingAs($this->user)->get('/reconciliation')->assertOk();
        $this->actingAs($this->user)->get('/reports')->assertOk();
    }
}

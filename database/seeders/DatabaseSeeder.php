<?php

namespace Database\Seeders;

use App\Enums\DebtStatus;
use App\Enums\NotificationStatus;
use App\Models\Client;
use App\Models\ClientAlias;
use App\Models\Company;
use App\Models\Debt;
use App\Models\Device;
use App\Models\RawNotification;
use App\Models\ReceivingAccount;
use App\Models\User;
use App\Services\Reconciliation\AliasNormalizer;
use App\Services\Reconciliation\ReconciliationEngine;
use App\Support\CompanyContext;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $normalizer = app(AliasNormalizer::class);
        $engine = app(ReconciliationEngine::class);

        $company = Company::query()->create([
            'name' => 'Fibra Norte Perú',
            'slug' => 'fibra-norte-peru',
            'is_active' => true,
        ]);

        $admin = User::query()->create([
            'company_id' => $company->id,
            'name' => 'Carlos Mendoza',
            'email' => 'admin@fibranorte.pe',
            'password' => Hash::make('password'),
            'role' => 'superadmin',
            'is_active' => true,
        ]);

        CompanyContext::runWith($company->id, function () use ($company, $admin, $normalizer, $engine): void {
            $primaryAccount = ReceivingAccount::query()->create([
                'company_id' => $company->id,
                'name' => 'Yape Principal',
                'provider' => 'yape',
                'identifier' => '987654321',
                'owner_alias' => 'Fibra Nor*',
                'is_active' => true,
            ]);

            $secondaryAccount = ReceivingAccount::query()->create([
                'company_id' => $company->id,
                'name' => 'Yape Secundario',
                'provider' => 'yape',
                'identifier' => '912345678',
                'owner_alias' => 'Carlos Men*',
                'is_active' => true,
            ]);

            $demoToken = 'dev_token_12345';
            $primaryDevice = Device::query()->create([
                'company_id' => $company->id,
                'receiving_account_id' => $primaryAccount->id,
                'name' => 'Moto G - Yape 1',
                'api_key_hash' => hash('sha256', $demoToken),
                'api_key_prefix' => substr($demoToken, 0, 12),
                'is_active' => true,
                'last_ping_at' => now()->subMinutes(4),
            ]);

            Device::query()->create([
                'company_id' => $company->id,
                'receiving_account_id' => $secondaryAccount->id,
                'name' => 'Redmi Note - Yape 2',
                'api_key_hash' => hash('sha256', 'dev_token_67890'),
                'api_key_prefix' => 'dev_token_67',
                'is_active' => true,
                'last_ping_at' => now()->subMinutes(65),
            ]);

            $clientAdan = Client::query()->create([
                'company_id' => $company->id,
                'full_name' => 'Adán Jurado Quispe',
                'document_number' => '45891234',
                'phone' => '984112233',
                'notes' => 'Plan fibra 100 Mbps',
                'is_active' => true,
            ]);

            ClientAlias::query()->create([
                'company_id' => $company->id,
                'client_id' => $clientAdan->id,
                'raw_alias' => 'Adan Jur*',
                'normalized_alias' => $normalizer->normalize('Adan Jur*'),
                'source' => 'manual',
                'created_by' => $admin->id,
            ]);

            $clientNicolle = Client::query()->create([
                'company_id' => $company->id,
                'full_name' => 'Nicolle Medina Rojas',
                'document_number' => '72114589',
                'phone' => '976445566',
                'notes' => 'Plan fibra 200 Mbps',
                'is_active' => true,
            ]);

            ClientAlias::query()->create([
                'company_id' => $company->id,
                'client_id' => $clientNicolle->id,
                'raw_alias' => 'Nicolle Med*',
                'normalized_alias' => $normalizer->normalize('Nicolle Med*'),
                'source' => 'manual',
                'created_by' => $admin->id,
            ]);

            $clientLuis = Client::query()->create([
                'company_id' => $company->id,
                'full_name' => 'Luis Paredes Vargas',
                'document_number' => '41239876',
                'phone' => '955889900',
                'notes' => 'Plan básico 50 Mbps',
                'is_active' => true,
            ]);

            $today = CarbonImmutable::now('America/Lima');

            Debt::query()->create([
                'company_id' => $company->id,
                'client_id' => $clientAdan->id,
                'concept' => 'Mensualidad diciembre 2026',
                'amount_cents' => 7000,
                'paid_amount_cents' => 0,
                'pending_balance_cents' => 7000,
                'due_date' => $today->format('Y-m-d'),
                'status' => DebtStatus::Pending,
            ]);

            Debt::query()->create([
                'company_id' => $company->id,
                'client_id' => $clientNicolle->id,
                'concept' => 'Mensualidad noviembre 2026',
                'amount_cents' => 9000,
                'paid_amount_cents' => 0,
                'pending_balance_cents' => 9000,
                'due_date' => $today->subDays(12)->format('Y-m-d'),
                'status' => DebtStatus::Pending,
            ]);

            Debt::query()->create([
                'company_id' => $company->id,
                'client_id' => $clientNicolle->id,
                'concept' => 'Mensualidad diciembre 2026',
                'amount_cents' => 9000,
                'paid_amount_cents' => 0,
                'pending_balance_cents' => 9000,
                'due_date' => $today->addDays(5)->format('Y-m-d'),
                'status' => DebtStatus::Pending,
            ]);

            Debt::query()->create([
                'company_id' => $company->id,
                'client_id' => $clientLuis->id,
                'concept' => 'Mensualidad diciembre 2026',
                'amount_cents' => 5000,
                'paid_amount_cents' => 0,
                'pending_balance_cents' => 5000,
                'due_date' => $today->subDays(3)->format('Y-m-d'),
                'status' => DebtStatus::Pending,
            ]);

            $autoNotification = RawNotification::query()->create([
                'company_id' => $company->id,
                'device_id' => $primaryDevice->id,
                'receiving_account_id' => $primaryAccount->id,
                'source_app' => 'com.bcp.innovacxion.yapeapp',
                'raw_title' => 'Confirmacion de pago',
                'raw_body' => 'Adan Jur* te envio un pago por S/ 70. El cod. de seguridad es: 805',
                'raw_payload' => [
                    'device_timestamp' => $today->subHours(2)->toIso8601String(),
                ],
                'dedupe_hash' => hash('sha256', 'seed-auto-1'),
                'processing_status' => NotificationStatus::Received,
                'received_at' => $today->subHours(2),
            ]);
            $engine->processNotification($autoNotification);

            $tieNotification = RawNotification::query()->create([
                'company_id' => $company->id,
                'device_id' => $primaryDevice->id,
                'receiving_account_id' => $primaryAccount->id,
                'source_app' => 'com.bcp.innovacxion.yapeapp',
                'raw_title' => 'Confirmacion de pago',
                'raw_body' => 'Nicolle Med* te envio un pago por S/ 90. El cod. de seguridad es: 123',
                'raw_payload' => [
                    'device_timestamp' => $today->subMinutes(45)->toIso8601String(),
                ],
                'dedupe_hash' => hash('sha256', 'seed-empate-1'),
                'processing_status' => NotificationStatus::Received,
                'received_at' => $today->subMinutes(45),
            ]);
            $engine->processNotification($tieNotification);

            $unknownAliasNotification = RawNotification::query()->create([
                'company_id' => $company->id,
                'device_id' => $primaryDevice->id,
                'receiving_account_id' => $primaryAccount->id,
                'source_app' => 'com.bcp.innovacxion.yapeapp',
                'raw_title' => 'Confirmacion de pago',
                'raw_body' => 'Maria Lop* te envio un pago por S/ 50. El cod. de seguridad es: 441',
                'raw_payload' => [
                    'device_timestamp' => $today->subMinutes(15)->toIso8601String(),
                ],
                'dedupe_hash' => hash('sha256', 'seed-sin-alias-1'),
                'processing_status' => NotificationStatus::Received,
                'received_at' => $today->subMinutes(15),
            ]);
            $engine->processNotification($unknownAliasNotification);
        });
    }
}

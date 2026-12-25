<?php

namespace Tests\Feature;

use App\Enums\DebtStatus;
use App\Models\Client;
use App\Models\Company;
use App\Models\Debt;
use App\Models\ReceivingAccount;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

class ReportsAndExcelImportTest extends TestCase
{
    use RefreshDatabase;

    private Company $company;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->company = Company::query()->create([
            'name' => 'Empresa Reportes',
            'slug' => 'empresa-reportes',
            'is_active' => true,
        ]);

        $this->user = User::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Admin Reportes',
            'email' => 'admin@reportes.pe',
            'password' => bcrypt('password'),
            'role' => 'admin',
            'is_active' => true,
        ]);

        ReceivingAccount::query()->create([
            'company_id' => $this->company->id,
            'name' => 'Yape Principal',
            'provider' => 'yape',
            'identifier' => '987654321',
            'is_active' => true,
        ]);
    }

    private function createExcelFile(array $rows, string $filename): UploadedFile
    {
        $spreadsheet = new Spreadsheet;
        $spreadsheet->getActiveSheet()->fromArray($rows, null, 'A1');
        $path = sys_get_temp_dir().'/'.$filename;
        (new Xlsx($spreadsheet))->save($path);

        return new UploadedFile(
            $path,
            $filename,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            null,
            true
        );
    }

    public function test_imports_clients_and_aliases_from_excel(): void
    {
        $file = $this->createExcelFile([
            ['nombre_completo', 'documento', 'telefono', 'alias', 'notas'],
            ['Rosa Campos', '44556677', '991122334', 'Rosa Cam*; R Campos*', 'Plan 100'],
            ['Pedro Silva', '77889900', '998877665', 'Pedro Sil*', 'Plan 200'],
        ], 'clientes-test.xlsx');

        $response = $this->actingAs($this->user)->post('/clients/import', [
            'file' => $file,
        ]);

        $response->assertRedirect();
        $this->assertSame(2, Client::withoutGlobalScope('company')->count());
        $this->assertDatabaseHas('clients', [
            'company_id' => $this->company->id,
            'full_name' => 'Rosa Campos',
            'document_number' => '44556677',
        ]);
        $this->assertDatabaseHas('client_aliases', [
            'company_id' => $this->company->id,
            'normalized_alias' => 'rosa cam*',
        ]);
        $this->assertDatabaseHas('client_aliases', [
            'company_id' => $this->company->id,
            'normalized_alias' => 'r campos*',
        ]);
    }

    public function test_imports_debts_from_excel_with_exact_integer_cents(): void
    {
        $file = $this->createExcelFile([
            ['documento_cliente', 'nombre_cliente', 'concepto', 'monto_soles', 'vencimiento'],
            ['44556677', 'Rosa Campos', 'Cuota enero', '70.50', '2027-01-25'],
            ['77889900', 'Pedro Silva', 'Cuota enero', 'S/ 1,250.90', '25/01/2027'],
        ], 'deudas-test.xlsx');

        $response = $this->actingAs($this->user)->post('/debts/import', [
            'file' => $file,
            'create_missing_clients' => true,
        ]);

        $response->assertRedirect();
        $this->assertSame(2, Debt::withoutGlobalScope('company')->count());
        $this->assertDatabaseHas('debts', [
            'company_id' => $this->company->id,
            'concept' => 'Cuota enero',
            'amount_cents' => 7050,
            'status' => DebtStatus::Pending->value,
        ]);
        $second = Debt::withoutGlobalScope('company')
            ->where('amount_cents', 125090)
            ->firstOrFail();

        $this->assertSame('2027-01-25', $second->due_date->format('Y-m-d'));
    }

    public function test_exports_backend_excel_reports_and_templates(): void
    {
        $this->actingAs($this->user)
            ->get('/reports/export/collections?from=2026-12-01&to=2026-12-31')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->actingAs($this->user)
            ->get('/reports/export/debts?from=2026-12-01&to=2026-12-31')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->actingAs($this->user)
            ->get('/clients/template')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->actingAs($this->user)
            ->get('/debts/template')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
}

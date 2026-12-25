<?php

namespace Tests\Feature;

use App\Enums\DeudaEstado;
use App\Models\Cliente;
use App\Models\CuentaReceptora;
use App\Models\Deuda;
use App\Models\Empresa;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;
use Tests\TestCase;

class ReportsAndExcelImportTest extends TestCase
{
    use RefreshDatabase;

    private Empresa $empresa;

    private User $user;

    protected function setUp(): void
    {
        parent::setUp();

        $this->empresa = Empresa::query()->create([
            'nombre' => 'Empresa Reportes',
            'slug' => 'empresa-reportes',
            'activo' => true,
        ]);

        $this->user = User::query()->create([
            'empresa_id' => $this->empresa->id,
            'name' => 'Admin Reportes',
            'email' => 'admin@reportes.pe',
            'password' => bcrypt('password'),
            'rol' => 'admin',
            'activo' => true,
        ]);

        CuentaReceptora::query()->create([
            'empresa_id' => $this->empresa->id,
            'nombre' => 'Yape Principal',
            'proveedor' => 'yape',
            'identificador' => '987654321',
            'activo' => true,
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

        $response = $this->actingAs($this->user)->post('/clientes/importar', [
            'archivo' => $file,
        ]);

        $response->assertRedirect();
        $this->assertSame(2, Cliente::withoutGlobalScope('empresa')->count());
        $this->assertDatabaseHas('clientes', [
            'empresa_id' => $this->empresa->id,
            'nombre_completo' => 'Rosa Campos',
            'documento' => '44556677',
        ]);
        $this->assertDatabaseHas('cliente_alias', [
            'empresa_id' => $this->empresa->id,
            'alias_normalizado' => 'rosa cam*',
        ]);
        $this->assertDatabaseHas('cliente_alias', [
            'empresa_id' => $this->empresa->id,
            'alias_normalizado' => 'r campos*',
        ]);
    }

    public function test_imports_debts_from_excel_with_exact_integer_cents(): void
    {
        $file = $this->createExcelFile([
            ['documento_cliente', 'nombre_cliente', 'concepto', 'monto_soles', 'vencimiento'],
            ['44556677', 'Rosa Campos', 'Cuota enero', '70.50', '2027-01-25'],
            ['77889900', 'Pedro Silva', 'Cuota enero', 'S/ 1,250.90', '25/01/2027'],
        ], 'deudas-test.xlsx');

        $response = $this->actingAs($this->user)->post('/deudas/importar', [
            'archivo' => $file,
            'crear_clientes_faltantes' => true,
        ]);

        $response->assertRedirect();
        $this->assertSame(2, Deuda::withoutGlobalScope('empresa')->count());
        $this->assertDatabaseHas('deudas', [
            'empresa_id' => $this->empresa->id,
            'concepto' => 'Cuota enero',
            'monto_cents' => 7050,
            'estado' => DeudaEstado::Pendiente->value,
        ]);
        $second = Deuda::withoutGlobalScope('empresa')
            ->where('monto_cents', 125090)
            ->firstOrFail();

        $this->assertSame('2027-01-25', $second->vencimiento->format('Y-m-d'));
    }

    public function test_exports_backend_excel_reports_and_templates(): void
    {
        $this->actingAs($this->user)
            ->get('/reportes/exportar/cobranzas?desde=2026-12-01&hasta=2026-12-31')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->actingAs($this->user)
            ->get('/reportes/exportar/deudas?desde=2026-12-01&hasta=2026-12-31')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->actingAs($this->user)
            ->get('/clientes/plantilla')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

        $this->actingAs($this->user)
            ->get('/deudas/plantilla')
            ->assertOk()
            ->assertHeader('content-type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
}

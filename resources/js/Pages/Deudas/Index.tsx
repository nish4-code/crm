import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Download, FileSpreadsheet, Plus, Upload } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { formatFechaCorta, formatSoles } from '@/lib/utils';
import type { SharedProps } from '@/types';

interface DeudaItem {
    id: number;
    concepto: string;
    monto_cents: number;
    vencimiento: string;
    vencida: boolean;
    estado: string;
    pagada_at: string | null;
    cliente_id: number;
    cliente_nombre: string;
    cliente_documento: string | null;
}

interface ClienteOption {
    id: number;
    nombre_completo: string;
    documento: string | null;
}

interface DeudasProps {
    deudas: DeudaItem[];
    clientes: ClienteOption[];
    resumen: {
        pendiente_cents: number;
        vencido_cents: number;
        pagado_cents: number;
        filtrado_cents: number;
        filtrado_count: number;
    };
    filters: {
        estado: string;
    };
}

const filterPills = [
    { key: 'todas', label: 'Todas' },
    { key: 'pendientes', label: 'Pendientes' },
    { key: 'en_verificacion', label: 'En verificacion' },
    { key: 'pagadas', label: 'Pagadas' },
    { key: 'vencidas', label: 'Vencidas' },
];

function DeudaEstadoBadge({ estado, vencida }: { estado: string; vencida: boolean }) {
    if (estado === 'pagada') {
        return <Badge variant="success">Pagada</Badge>;
    }
    if (estado === 'en_verificacion') {
        return <Badge variant="warning">En verificacion</Badge>;
    }
    if (vencida) {
        return <Badge variant="destructive">Vencida</Badge>;
    }
    return <Badge variant="default">Pendiente</Badge>;
}

export default function DeudasIndex({ deudas, clientes, resumen, filters }: DeudasProps) {
    const { props } = usePage<SharedProps>();
    const importSummary = props.flash?.import_summary?.tipo === 'deudas' ? props.flash.import_summary : null;

    const [open, setOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);

    const form = useForm({
        cliente_id: clientes[0] ? String(clientes[0].id) : '',
        concepto: '',
        monto_soles: '',
        vencimiento: new Date().toISOString().slice(0, 10),
    });

    const importForm = useForm<{ archivo: File | null; crear_clientes_faltantes: boolean }>({
        archivo: null,
        crear_clientes_faltantes: true,
    });

    const handleFilter = (estado: string) => {
        router.get('/deudas', { estado }, { preserveState: true, replace: true });
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.post('/deudas', {
            onSuccess: () => {
                form.reset('concepto', 'monto_soles');
                setOpen(false);
            },
        });
    };

    const handleImport = (event: FormEvent) => {
        event.preventDefault();
        importForm.post('/deudas/importar', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset('archivo');
                setImportOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Deudas"
            subtitle="Control de cuotas, calculo exacto y carga masiva desde Excel"
            actions={
                <div className="flex items-center gap-2">
                    <Dialog open={importOpen} onOpenChange={setImportOpen}>
                        <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                                <FileSpreadsheet className="h-4 w-4 text-orange-600" />
                                Importar Excel
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Importar deudas desde Excel</DialogTitle>
                                <DialogDescription>
                                    Carga cuotas masivamente con conversion exacta a centimos enteros.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 text-xs text-neutral-600 space-y-2">
                                    <p className="font-semibold text-neutral-900">
                                        Paso 1: Descarga la plantilla oficial
                                    </p>
                                    <p>
                                        Columnas: <span className="font-mono text-neutral-800">documento_cliente</span>,{' '}
                                        <span className="font-mono text-neutral-800">nombre_cliente</span>,{' '}
                                        <span className="font-mono text-neutral-800">concepto</span>,{' '}
                                        <span className="font-mono text-neutral-800">monto_soles</span> y{' '}
                                        <span className="font-mono text-neutral-800">vencimiento</span>.
                                    </p>
                                    <Button asChild size="sm" variant="outline">
                                        <a href="/deudas/plantilla">
                                            <Download className="h-3.5 w-3.5" />
                                            Descargar plantilla (.xlsx)
                                        </a>
                                    </Button>
                                </div>

                                <form onSubmit={handleImport} className="space-y-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="archivo-deudas">Paso 2: Selecciona tu archivo</Label>
                                        <Input
                                            id="archivo-deudas"
                                            type="file"
                                            accept=".xlsx,.xls,.csv"
                                            onChange={(e) =>
                                                importForm.setData('archivo', e.target.files?.[0] ?? null)
                                            }
                                            required
                                        />
                                        {importForm.errors.archivo && (
                                            <p className="text-xs text-red-600">{importForm.errors.archivo}</p>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id="crear-clientes-faltantes"
                                            checked={importForm.data.crear_clientes_faltantes}
                                            onCheckedChange={(checked) =>
                                                importForm.setData('crear_clientes_faltantes', Boolean(checked))
                                            }
                                        />
                                        <Label
                                            htmlFor="crear-clientes-faltantes"
                                            className="text-xs font-normal text-neutral-600 cursor-pointer"
                                        >
                                            Crear automaticamente clientes que aun no existan
                                        </Label>
                                    </div>

                                    <DialogFooter>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setImportOpen(false)}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="submit"
                                            variant="accent"
                                            disabled={importForm.processing || !importForm.data.archivo}
                                        >
                                            <Upload className="h-4 w-4" />
                                            {importForm.processing ? 'Importando...' : 'Importar deudas'}
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </div>
                        </DialogContent>
                    </Dialog>

                    <Dialog open={open} onOpenChange={setOpen}>
                        <DialogTrigger asChild>
                            <Button variant="accent" size="sm">
                                <Plus className="h-4 w-4" />
                                Nueva deuda
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Registrar nueva deuda</DialogTitle>
                                <DialogDescription>
                                    El monto en soles se almacena con precision exacta en centimos.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label>Cliente</Label>
                                    <Select
                                        value={form.data.cliente_id}
                                        onValueChange={(value) => form.setData('cliente_id', value)}
                                    >
                                        <SelectTrigger>
                                            <SelectValue placeholder="Selecciona un cliente" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {clientes.map((cliente) => (
                                                <SelectItem key={cliente.id} value={String(cliente.id)}>
                                                    {cliente.nombre_completo}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                    {form.errors.cliente_id && (
                                        <p className="text-xs text-red-600">{form.errors.cliente_id}</p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="concepto">Concepto</Label>
                                    <Input
                                        id="concepto"
                                        placeholder="Ej. Mensualidad enero 2027"
                                        value={form.data.concepto}
                                        onChange={(e) => form.setData('concepto', e.target.value)}
                                        required
                                    />
                                    {form.errors.concepto && (
                                        <p className="text-xs text-red-600">{form.errors.concepto}</p>
                                    )}
                                </div>

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="monto_soles">Monto (S/)</Label>
                                        <Input
                                            id="monto_soles"
                                            placeholder="70.00"
                                            inputMode="decimal"
                                            value={form.data.monto_soles}
                                            onChange={(e) => form.setData('monto_soles', e.target.value)}
                                            required
                                        />
                                        {form.errors.monto_soles && (
                                            <p className="text-xs text-red-600">{form.errors.monto_soles}</p>
                                        )}
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="vencimiento">Fecha de vencimiento</Label>
                                        <Input
                                            id="vencimiento"
                                            type="date"
                                            value={form.data.vencimiento}
                                            onChange={(e) => form.setData('vencimiento', e.target.value)}
                                            required
                                        />
                                        {form.errors.vencimiento && (
                                            <p className="text-xs text-red-600">{form.errors.vencimiento}</p>
                                        )}
                                    </div>
                                </div>

                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={form.processing}>
                                        Guardar deuda
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title="Deudas" />

            <div className="space-y-4">
                {importSummary && (
                    <Card className="border-orange-200 bg-orange-50/50">
                        <CardContent className="space-y-2 p-4 text-xs">
                            <p className="font-semibold text-neutral-900">
                                Resultado de la carga masiva de deudas
                            </p>
                            <p className="text-neutral-700 tabular-nums">
                                Deudas creadas: {importSummary.creadas ?? 0} · Monto total cargado:{' '}
                                {formatSoles(importSummary.monto_total_cents)} · Clientes creados:{' '}
                                {importSummary.clientes_creados ?? 0}
                            </p>
                            {importSummary.errores.length > 0 && (
                                <ul className="list-disc space-y-0.5 pl-4 text-red-700">
                                    {importSummary.errores.map((err, idx) => (
                                        <li key={idx}>{err}</li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                )}

                <section className="grid grid-cols-2 divide-x divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200/90 bg-white lg:grid-cols-4">
                    <div className="p-4">
                        <p className="text-xs text-neutral-500">Pendiente total</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-neutral-900">
                            {formatSoles(resumen.pendiente_cents)}
                        </p>
                    </div>
                    <div className="p-4">
                        <p className="text-xs text-neutral-500">Vencido</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                            {formatSoles(resumen.vencido_cents)}
                        </p>
                    </div>
                    <div className="border-t border-neutral-200/80 p-4 lg:border-t-0">
                        <p className="text-xs text-neutral-500">Cobrado</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                            {formatSoles(resumen.pagado_cents)}
                        </p>
                    </div>
                    <div className="border-t border-neutral-200/80 p-4 lg:border-t-0">
                        <p className="text-xs text-neutral-500 tabular-nums">
                            En vista ({resumen.filtrado_count})
                        </p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-orange-600">
                            {formatSoles(resumen.filtrado_cents)}
                        </p>
                    </div>
                </section>

                <div className="flex flex-wrap gap-2">
                    {filterPills.map((pill) => (
                        <Button
                            key={pill.key}
                            size="sm"
                            variant={filters.estado === pill.key ? 'accent' : 'outline'}
                            onClick={() => handleFilter(pill.key)}
                        >
                            {pill.label}
                        </Button>
                    ))}
                </div>

                <Card className="hidden overflow-hidden md:block">
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>Concepto</TableHead>
                                    <TableHead>Vencimiento</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Monto</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {deudas.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="py-10 text-center text-neutral-500">
                                            No hay deudas para el filtro seleccionado.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    deudas.map((deuda) => (
                                        <TableRow key={deuda.id}>
                                            <TableCell>
                                                <p className="font-semibold text-neutral-900">
                                                    {deuda.cliente_nombre}
                                                </p>
                                                {deuda.cliente_documento && (
                                                    <p className="text-xs text-neutral-500 tabular-nums">
                                                        DNI {deuda.cliente_documento}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell>{deuda.concepto}</TableCell>
                                            <TableCell
                                                className={`tabular-nums ${
                                                    deuda.vencida ? 'font-semibold text-red-600' : 'text-neutral-600'
                                                }`}
                                            >
                                                {formatFechaCorta(deuda.vencimiento)}
                                            </TableCell>
                                            <TableCell>
                                                <DeudaEstadoBadge estado={deuda.estado} vencida={deuda.vencida} />
                                            </TableCell>
                                            <TableCell className="text-right font-bold tabular-nums text-neutral-900">
                                                {formatSoles(deuda.monto_cents)}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <div className="space-y-3 md:hidden">
                    {deudas.length === 0 ? (
                        <Card>
                            <CardContent className="py-8 text-center text-sm text-neutral-500">
                                No hay deudas para el filtro seleccionado.
                            </CardContent>
                        </Card>
                    ) : (
                        deudas.map((deuda) => (
                            <Card key={deuda.id}>
                                <CardContent className="space-y-2 p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <p className="font-semibold text-neutral-900">
                                                {deuda.cliente_nombre}
                                            </p>
                                            <p className="text-xs text-neutral-500">{deuda.concepto}</p>
                                        </div>
                                        <span className="text-base font-bold tabular-nums text-neutral-900">
                                            {formatSoles(deuda.monto_cents)}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between pt-1">
                                        <span
                                            className={`text-xs tabular-nums ${
                                                deuda.vencida ? 'font-semibold text-red-600' : 'text-neutral-500'
                                            }`}
                                        >
                                            Vence {formatFechaCorta(deuda.vencimiento)}
                                        </span>
                                        <DeudaEstadoBadge estado={deuda.estado} vencida={deuda.vencida} />
                                    </div>
                                </CardContent>
                            </Card>
                        ))
                    )}
                </div>
            </div>
        </AppLayout>
    );
}

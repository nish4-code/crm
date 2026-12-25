import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Ban,
    Banknote,
    Check,
    ChevronsUpDown,
    Download,
    Eye,
    FileSpreadsheet,
    MessageSquare,
    Plus,
    ReceiptText,
    Send,
    Upload,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { CarteraNavBar } from '@/components/CarteraNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber } from '@/components/DataTableShell';
import { FileDropzone } from '@/components/FileDropzone';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { cn, formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';
import type { PaginatedData, SharedProps } from '@/types';

interface DeudaItem {
    id: string;
    concepto: string;
    monto_cents: number;
    monto_pagado_cents: number;
    saldo_pendiente_cents: number;
    vencimiento: string;
    vencida: boolean;
    estado: string;
    pagada_at: string | null;
    cliente_id: string;
    cliente_nombre: string;
    cliente_documento: string | null;
    cliente_telefono: string | null;
    cliente_saldo_favor_cents: number;
}

interface ClienteOption {
    id: string;
    nombre_completo: string;
    documento: string | null;
}

interface DeudasProps {
    deudas: PaginatedData<DeudaItem>;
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
        q: string;
    };
}

const filterPills = [
    { value: 'todas', label: 'Todas' },
    { value: 'pendientes', label: 'Pendientes' },
    { value: 'parciales', label: 'Parciales' },
    { value: 'vencidas', label: 'Vencidas' },
    { value: 'en_verificacion', label: 'En verificación' },
    { value: 'pagadas', label: 'Pagadas' },
    { value: 'anuladas', label: 'Anuladas' },
];

function DeudaEstadoBadge({ estado, vencida }: { estado: string; vencida: boolean }) {
    if (estado === 'pagada') return <Badge variant="success">Pagada</Badge>;
    if (estado === 'anulada') return <Badge variant="outline">Anulada</Badge>;
    if (estado === 'parcialmente_pagada') return <Badge variant="accent">Parcial</Badge>;
    if (estado === 'en_verificacion') return <Badge variant="warning">En verificación</Badge>;
    if (vencida) return <Badge variant="destructive">Vencida</Badge>;
    return <Badge variant="default">Pendiente</Badge>;
}

export default function DeudasIndex({ deudas, clientes, resumen, filters }: DeudasProps) {
    const { props } = usePage<SharedProps>();
    const importSummary = props.flash?.import_summary?.tipo === 'deudas' ? props.flash.import_summary : null;
    const deudaRows = deudas.data;

    const [open, setOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [search, setSearch] = useState(filters.q ?? '');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [clientePopoverOpen, setClientePopoverOpen] = useState(false);
    const [clienteQuery, setClienteQuery] = useState('');
    const [clienteOptions, setClienteOptions] = useState<ClienteOption[]>(clientes);
    const [selectedCliente, setSelectedCliente] = useState<ClienteOption | null>(clientes[0] ?? null);
    const [bulkProcessing, setBulkProcessing] = useState(false);

    const form = useForm({
        cliente_id: clientes[0] ? String(clientes[0].id) : '',
        concepto: '',
        monto_soles: '',
        vencimiento: todayLimaIso(),
    });

    const importForm = useForm<{ archivo: File | null; crear_clientes_faltantes: boolean }>({
        archivo: null,
        crear_clientes_faltantes: true,
    });

    const deudaValidation = useClientValidation<typeof form.data>({
        cliente_id: [v.required('Selecciona un cliente.')],
        concepto: [v.required('Ingresa el concepto de la deuda.'), v.minLength(3)],
        monto_soles: [v.required('Ingresa el monto en soles.'), v.money()],
        vencimiento: [v.required('Selecciona la fecha de vencimiento.'), v.date()],
    });

    const importValidation = useClientValidation<typeof importForm.data>({
        archivo: [v.required('Selecciona un archivo Excel o CSV para importar.')],
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== (filters.q ?? '')) {
                router.get('/deudas', { estado: filters.estado, q: search }, { preserveState: true, replace: true });
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (!clientePopoverOpen) return;

        const controller = new AbortController();
        const timer = setTimeout(() => {
            const params = new URLSearchParams();
            if (clienteQuery.trim() !== '') {
                params.set('q', clienteQuery.trim());
            }

            fetch(`/buscar/clientes?${params.toString()}`, {
                signal: controller.signal,
                headers: { Accept: 'application/json' },
            })
                .then((res) => (res.ok ? res.json() : { data: [] }))
                .then((payload: { data?: ClienteOption[] }) => {
                    setClienteOptions(payload.data ?? []);
                })
                .catch(() => {});
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [clientePopoverOpen, clienteQuery]);

    const handleFilter = (estado: string) => {
        setSelectedIds([]);
        router.get('/deudas', { estado, q: search }, { preserveState: true, replace: true });
    };

    const toggleSelectAll = (checked: boolean) => {
        setSelectedIds(checked ? deudaRows.map((d) => d.id) : []);
    };

    const toggleRow = (id: string) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const handleBulkAction = (accion: 'marcar_pagadas' | 'anular' | 'enviar_recordatorio') => {
        if (selectedIds.length === 0) return;
        setBulkProcessing(true);
        router.post(
            '/deudas/acciones-masivas',
            { accion, deuda_ids: selectedIds, metodo: 'efectivo' },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setBulkProcessing(false),
            }
        );
    };

    const handleAnular = (deudaId: string) => {
        router.patch(`/deudas/${deudaId}/anular`, {}, { preserveScroll: true });
    };

    const handleRecordatorio = (deudaId: string) => {
        router.post(`/cobranza/deudas/${deudaId}/recordatorio`, { canal: 'whatsapp' }, { preserveScroll: true });
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!deudaValidation.validate(form.data)) return;
        form.post('/deudas', {
            onSuccess: () => {
                form.reset('concepto', 'monto_soles');
                deudaValidation.clear();
                setOpen(false);
            },
        });
    };

    const handleImport = (event: FormEvent) => {
        event.preventDefault();
        if (!importValidation.validate(importForm.data)) return;
        importForm.post('/deudas/importar', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset('archivo');
                importValidation.clear();
                setImportOpen(false);
            },
        });
    };

    const allChecked = deudaRows.length > 0 && selectedIds.length === deudaRows.length;

    return (
        <AppLayout
            title="Gestor de cartera"
            subtitle="Control de cuotas, pagos manuales en caja, acciones masivas e importación Excel"
            actions={
                <div className="flex items-center gap-2">
                    <Dialog open={importOpen} onOpenChange={setImportOpen}>
                        <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                                <FileSpreadsheet className="h-4 w-4 text-blue-700" />
                                Importar Excel
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<FileSpreadsheet className="h-4 w-4" />}
                                badge="Carga masiva"
                            >
                                <DialogTitle>Importar deudas desde Excel</DialogTitle>
                                <DialogDescription>
                                    Carga cuotas masivamente con conversión exacta a céntimos enteros.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleImport} noValidate>
                                <DialogBody>
                                    <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs">
                                        <div>
                                            <p className="font-semibold text-zinc-900">Paso 1: Plantilla oficial</p>
                                            <p className="text-[11px] text-zinc-500">
                                                Formato validado con columnas de cliente, concepto y monto.
                                            </p>
                                        </div>
                                        <Button asChild size="sm" variant="outline">
                                            <a href="/deudas/plantilla">
                                                <Download className="h-3.5 w-3.5" />
                                                Descargar (.xlsx)
                                            </a>
                                        </Button>
                                    </div>

                                    <FormField
                                        label="Paso 2: Sube tu archivo"
                                        htmlFor="archivo-deudas"
                                        required
                                        error={importValidation.getError('archivo', importForm.errors)}
                                    >
                                        <FileDropzone
                                            id="archivo-deudas"
                                            file={importForm.data.archivo}
                                            onChange={(file) => {
                                                importForm.setData('archivo', file);
                                                importValidation.validateField('archivo', file);
                                            }}
                                        />
                                    </FormField>

                                    <div className="flex items-center gap-2.5 rounded-xl border border-zinc-100 bg-zinc-50/60 px-3.5 py-2.5">
                                        <Checkbox
                                            id="crear-clientes-faltantes"
                                            checked={importForm.data.crear_clientes_faltantes}
                                            onCheckedChange={(checked) =>
                                                importForm.setData('crear_clientes_faltantes', Boolean(checked))
                                            }
                                        />
                                        <Label htmlFor="crear-clientes-faltantes" className="text-xs font-normal text-zinc-700 cursor-pointer">
                                            Crear automáticamente clientes que aún no existan
                                        </Label>
                                    </div>
                                </DialogBody>
                                <DialogFooter hint="Soporta .xlsx, .xls y .csv">
                                    <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={importForm.processing}>
                                        <Upload className="h-4 w-4" />
                                        {importForm.processing ? 'Importando...' : 'Importar deudas'}
                                    </Button>
                                </DialogFooter>
                            </form>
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
                            <DialogHeader
                                icon={<ReceiptText className="h-4 w-4" />}
                                badge="Cartera"
                            >
                                <DialogTitle>Registrar nueva deuda</DialogTitle>
                                <DialogDescription>
                                    El monto en soles se almacena con precisión exacta en céntimos.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleSubmit} noValidate>
                                <DialogBody>
                                    <FormField
                                        label="Cliente"
                                        required
                                        error={deudaValidation.getError('cliente_id', form.errors)}
                                    >
                                        <Popover open={clientePopoverOpen} onOpenChange={setClientePopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    role="combobox"
                                                    aria-expanded={clientePopoverOpen}
                                                    className={cn(
                                                        'h-10 w-full justify-between font-normal',
                                                        errorRing(deudaValidation.getError('cliente_id', form.errors))
                                                    )}
                                                >
                                                    <span className="truncate">
                                                        {selectedCliente
                                                            ? `${selectedCliente.nombre_completo}${selectedCliente.documento ? ` (DNI ${selectedCliente.documento})` : ''}`
                                                            : 'Buscar cliente por nombre o DNI...'}
                                                    </span>
                                                    <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-400" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                                                <Command shouldFilter={false}>
                                                    <CommandInput
                                                        placeholder="Buscar cliente por nombre, DNI o alias..."
                                                        value={clienteQuery}
                                                        onValueChange={setClienteQuery}
                                                    />
                                                    <CommandList>
                                                        <CommandEmpty>No se encontraron clientes.</CommandEmpty>
                                                        <CommandGroup>
                                                            {clienteOptions.map((cliente) => (
                                                                <CommandItem
                                                                    key={cliente.id}
                                                                    value={String(cliente.id)}
                                                                    onSelect={() => {
                                                                        setSelectedCliente(cliente);
                                                                        form.setData('cliente_id', String(cliente.id));
                                                                        deudaValidation.validateField('cliente_id', String(cliente.id));
                                                                        setClientePopoverOpen(false);
                                                                    }}
                                                                >
                                                                    <Check
                                                                        className={cn(
                                                                            'mr-2 h-4 w-4 text-zinc-900',
                                                                            form.data.cliente_id === String(cliente.id)
                                                                                ? 'opacity-100'
                                                                                : 'opacity-0'
                                                                        )}
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-zinc-900">
                                                                            {cliente.nombre_completo}
                                                                        </p>
                                                                        {cliente.documento && (
                                                                            <p className="text-xs text-zinc-500 tabular-nums">
                                                                                DNI {cliente.documento}
                                                                            </p>
                                                                        )}
                                                                    </div>
                                                                </CommandItem>
                                                            ))}
                                                        </CommandGroup>
                                                    </CommandList>
                                                </Command>
                                            </PopoverContent>
                                        </Popover>
                                    </FormField>

                                    <FormField
                                        label="Concepto"
                                        htmlFor="concepto"
                                        required
                                        error={deudaValidation.getError('concepto', form.errors)}
                                    >
                                        <Input
                                            id="concepto"
                                            placeholder="Ej. Mensualidad enero 2027"
                                            className={errorRing(deudaValidation.getError('concepto', form.errors))}
                                            value={form.data.concepto}
                                            onChange={(e) => {
                                                form.setData('concepto', e.target.value);
                                                deudaValidation.validateField('concepto', e.target.value);
                                            }}
                                        />
                                    </FormField>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField
                                            label="Monto (S/)"
                                            htmlFor="monto_soles"
                                            required
                                            error={deudaValidation.getError('monto_soles', form.errors)}
                                        >
                                            <Input
                                                id="monto_soles"
                                                placeholder="70.00"
                                                inputMode="decimal"
                                                className={errorRing(deudaValidation.getError('monto_soles', form.errors))}
                                                value={form.data.monto_soles}
                                                onChange={(e) => {
                                                    form.setData('monto_soles', e.target.value);
                                                    deudaValidation.validateField('monto_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Fecha de vencimiento"
                                            htmlFor="vencimiento"
                                            required
                                            error={deudaValidation.getError('vencimiento', form.errors)}
                                        >
                                            <Input
                                                id="vencimiento"
                                                type="date"
                                                className={errorRing(deudaValidation.getError('vencimiento', form.errors))}
                                                value={form.data.vencimiento}
                                                onChange={(e) => {
                                                    form.setData('vencimiento', e.target.value);
                                                    deudaValidation.validateField('vencimiento', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                </DialogBody>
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
            <Head title="Gestor de cartera" />

            <CarteraNavBar />

            <div className="space-y-4">
                {importSummary && (
                    <Card className="border-blue-200 bg-blue-50/50">
                        <CardContent className="space-y-1.5 p-4 text-xs">
                            <p className="font-semibold text-slate-900">Resultado de la carga masiva</p>
                            <p className="text-slate-700 tabular-nums">
                                Deudas creadas: {importSummary.creadas ?? 0} · Monto:{' '}
                                {formatSoles(importSummary.monto_total_cents)} · Clientes creados:{' '}
                                {importSummary.clientes_creados ?? 0}
                            </p>
                        </CardContent>
                    </Card>
                )}

                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Pendiente total</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(resumen.pendiente_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Cartera vencida</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                            {formatSoles(resumen.vencido_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Cobrado</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                            {formatSoles(resumen.pagado_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500 tabular-nums">
                            En vista ({resumen.filtrado_count})
                        </p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(resumen.filtrado_cents)}
                        </p>
                    </div>
                </section>

                <DataTableShell
                    filterOptions={filterPills}
                    activeFilter={filters.estado}
                    onFilterChange={handleFilter}
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar cliente, DNI o concepto..."
                    paginated={deudas}
                    itemLabel="deudas"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={allChecked}
                                        onCheckedChange={(c) => toggleSelectAll(Boolean(c))}
                                        aria-label="Seleccionar todas las deudas"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Cliente</TableHead>
                                <TableHead>Concepto</TableHead>
                                <TableHead>Vencimiento</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Monto / Saldo</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {deudaRows.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={8}
                                    icon={<ReceiptText className="h-7 w-7" />}
                                    title="No hay deudas para el filtro seleccionado"
                                    description="Prueba con otro estado o registra una nueva cuota."
                                />
                            ) : (
                                deudaRows.map((deuda, index) => {
                                    const isOpen =
                                        deuda.estado === 'pendiente' ||
                                        deuda.estado === 'parcialmente_pagada' ||
                                        deuda.estado === 'en_verificacion';
                                    const checked = selectedIds.includes(deuda.id);
                                    return (
                                        <TableRow
                                            key={deuda.id}
                                            className={checked ? 'bg-zinc-100/70' : ''}
                                        >
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => toggleRow(deuda.id)}
                                                    aria-label={`Seleccionar deuda ${deuda.id}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index, deudas.from)}
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    href={`/clientes/${deuda.cliente_id}`}
                                                    className="font-semibold text-zinc-900 hover:underline"
                                                >
                                                    {deuda.cliente_nombre}
                                                </Link>
                                                {deuda.cliente_documento && (
                                                    <p className="text-xs text-zinc-500 tabular-nums">
                                                        DNI {deuda.cliente_documento}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell>{deuda.concepto}</TableCell>
                                            <TableCell
                                                className={`tabular-nums ${
                                                    deuda.vencida ? 'font-semibold text-red-600' : 'text-zinc-600'
                                                }`}
                                            >
                                                {formatFechaCorta(deuda.vencimiento)}
                                            </TableCell>
                                            <TableCell>
                                                <DeudaEstadoBadge estado={deuda.estado} vencida={deuda.vencida} />
                                            </TableCell>
                                            <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                <p>{formatSoles(deuda.monto_cents)}</p>
                                                {deuda.estado === 'parcialmente_pagada' && (
                                                    <p className="text-[11px] font-medium text-zinc-500">
                                                        Saldo {formatSoles(deuda.saldo_pendiente_cents)}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button asChild size="sm" variant="outline">
                                                        <Link href={`/deudas/${deuda.id}`}>
                                                            {isOpen ? (
                                                                <>
                                                                    <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                                                                    Cobrar
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <Eye className="h-3.5 w-3.5 text-zinc-700" />
                                                                    Detalle
                                                                </>
                                                            )}
                                                        </Link>
                                                    </Button>
                                                    {isOpen && (
                                                        <>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8"
                                                                onClick={() => handleRecordatorio(deuda.id)}
                                                                aria-label="Enviar recordatorio"
                                                            >
                                                                <Send className="h-3.5 w-3.5 text-zinc-600" />
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8"
                                                                onClick={() => handleAnular(deuda.id)}
                                                                aria-label="Anular deuda"
                                                            >
                                                                <Ban className="h-3.5 w-3.5 text-red-600" />
                                                            </Button>
                                                        </>
                                                    )}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>
            </div>

            {selectedIds.length > 0 && (
                <div className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 flex-wrap items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs text-white shadow-xl lg:bottom-6">
                    <span className="font-semibold tabular-nums">
                        {selectedIds.length} seleccionadas
                    </span>
                    <span className="h-4 w-px bg-slate-700" />
                    <Button
                        type="button"
                        size="sm"
                        variant="accent"
                        disabled={bulkProcessing}
                        onClick={() => handleBulkAction('marcar_pagadas')}
                    >
                        <Banknote className="h-3.5 w-3.5" />
                        Marcar pagadas
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={bulkProcessing}
                        onClick={() => handleBulkAction('enviar_recordatorio')}
                    >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Enviar recordatorio
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={bulkProcessing}
                        onClick={() => handleBulkAction('anular')}
                    >
                        <Ban className="h-3.5 w-3.5" />
                        Anular
                    </Button>
                    <button
                        type="button"
                        onClick={() => setSelectedIds([])}
                        className="ml-1 text-slate-400 hover:text-white cursor-pointer"
                    >
                        Limpiar
                    </button>
                </div>
            )}
        </AppLayout>
    );
}

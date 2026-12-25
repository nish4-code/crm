import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Ban,
    Banknote,
    CalendarClock,
    Check,
    ChevronsUpDown,
    Download,
    Eye,
    FileSpreadsheet,
    MessageSquare,
    Plus,
    ReceiptText,
    Search,
    Send,
    Table as TableIcon,
    Upload,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { PortfolioNavBar } from '@/components/PortfolioNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber } from '@/components/DataTableShell';
import { FileDropzone } from '@/components/FileDropzone';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { PaginationBar } from '@/components/PaginationBar';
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

interface DebtItem {
    id: string;
    concept: string;
    amount_cents: number;
    paid_amount_cents: number;
    pending_balance_cents: number;
    due_date: string;
    is_overdue: boolean;
    status: string;
    paid_at: string | null;
    client_id: string;
    client_name: string;
    client_document: string | null;
    client_phone: string | null;
    client_credit_balance_cents: number;
}

interface ClientOption {
    id: string;
    full_name: string;
    document_number: string | null;
}

interface DebtsProps {
    debts: PaginatedData<DebtItem>;
    clients: ClientOption[];
    summary: {
        pending_cents: number;
        overdue_cents: number;
        paid_cents: number;
        filtered_cents: number;
        filtered_count: number;
    };
    filters: {
        status: string;
        q: string;
    };
}

const filterPills = [
    { value: 'all', label: 'Todas' },
    { value: 'pending', label: 'Pendientes' },
    { value: 'partial', label: 'Parciales' },
    { value: 'overdue', label: 'Vencidas' },
    { value: 'under_review', label: 'En verificación' },
    { value: 'paid', label: 'Pagadas' },
    { value: 'cancelled', label: 'Anuladas' },
];

function DebtStatusBadge({ status, isOverdue }: { status: string; isOverdue: boolean }) {
    if (status === 'paid') return <Badge variant="success">Pagada</Badge>;
    if (status === 'cancelled') return <Badge variant="outline">Anulada</Badge>;
    if (status === 'partially_paid') return <Badge variant="accent">Parcial</Badge>;
    if (status === 'under_review') return <Badge variant="warning">En verificación</Badge>;
    if (isOverdue) return <Badge variant="destructive">Vencida</Badge>;
    return <Badge variant="default">Pendiente</Badge>;
}

export default function DebtsIndex({ debts, clients, summary, filters }: DebtsProps) {
    const { props } = usePage<SharedProps>();
    const importSummary = props.flash?.import_summary?.type === 'debts' ? props.flash.import_summary : null;
    const debtRows = debts.data;

    const [viewMode, setViewMode] = useState<'agenda' | 'table'>('agenda');
    const [open, setOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [search, setSearch] = useState(filters.q ?? '');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [clientPopoverOpen, setClientPopoverOpen] = useState(false);
    const [clientQuery, setClientQuery] = useState('');
    const [clientOptions, setClientOptions] = useState<ClientOption[]>(clients);
    const [selectedClient, setSelectedClient] = useState<ClientOption | null>(clients[0] ?? null);
    const [bulkProcessing, setBulkProcessing] = useState(false);

    const form = useForm({
        client_id: clients[0] ? String(clients[0].id) : '',
        concept: '',
        amount_soles: '',
        due_date: todayLimaIso(),
    });

    const importForm = useForm<{ file: File | null; create_missing_clients: boolean }>({
        file: null,
        create_missing_clients: true,
    });

    const debtValidation = useClientValidation<typeof form.data>({
        client_id: [v.required('Selecciona un cliente.')],
        concept: [v.required('Ingresa el concepto de la deuda.'), v.minLength(3)],
        amount_soles: [v.required('Ingresa el monto en soles.'), v.money()],
        due_date: [v.required('Selecciona la fecha de vencimiento.'), v.date()],
    });

    const importValidation = useClientValidation<typeof importForm.data>({
        file: [v.required('Selecciona un archivo Excel o CSV para importar.')],
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== (filters.q ?? '')) {
                router.get('/debts', { status: filters.status, q: search }, { preserveState: true, replace: true });
            }
        }, 250);
        return () => clearTimeout(timer);
    }, [search]);

    useEffect(() => {
        if (!clientPopoverOpen) return;

        const controller = new AbortController();
        const timer = setTimeout(() => {
            const params = new URLSearchParams();
            if (clientQuery.trim() !== '') {
                params.set('q', clientQuery.trim());
            }

            fetch(`/search/clients?${params.toString()}`, {
                signal: controller.signal,
                headers: { Accept: 'application/json' },
            })
                .then((res) => (res.ok ? res.json() : { data: [] }))
                .then((payload: { data?: ClientOption[] }) => {
                    setClientOptions(payload.data ?? []);
                })
                .catch(() => {});
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [clientPopoverOpen, clientQuery]);

    const handleFilter = (status: string) => {
        setSelectedIds([]);
        router.get('/debts', { status, q: search }, { preserveState: true, replace: true });
    };

    const toggleSelectAll = (checked: boolean) => {
        setSelectedIds(checked ? debtRows.map((d) => d.id) : []);
    };

    const toggleRow = (id: string) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const handleBulkAction = (action: 'mark_paid' | 'cancel' | 'send_reminder') => {
        if (selectedIds.length === 0) return;
        setBulkProcessing(true);
        router.post(
            '/debts/bulk-actions',
            { action, debt_ids: selectedIds, method: 'cash' },
            {
                preserveScroll: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setBulkProcessing(false),
            }
        );
    };

    const handleCancel = (debtId: string) => {
        router.patch(`/debts/${debtId}/cancel`, {}, { preserveScroll: true });
    };

    const handleReminder = (debtId: string) => {
        router.post(`/collections/debts/${debtId}/reminder`, { channel: 'whatsapp' }, { preserveScroll: true });
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!debtValidation.validate(form.data)) return;
        form.post('/debts', {
            onSuccess: () => {
                form.reset('concept', 'amount_soles');
                debtValidation.clear();
                setOpen(false);
            },
        });
    };

    const handleImport = (event: FormEvent) => {
        event.preventDefault();
        if (!importValidation.validate(importForm.data)) return;
        importForm.post('/debts/import', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset('file');
                importValidation.clear();
                setImportOpen(false);
            },
        });
    };

    const allChecked = debtRows.length > 0 && selectedIds.length === debtRows.length;

    const agendaGroups = useMemo(() => {
        const today = todayLimaIso();
        const limitDate = new Date(`${today}T12:00:00-05:00`);
        limitDate.setDate(limitDate.getDate() + 7);
        const next7Days = limitDate.toISOString().slice(0, 10);

        const overdue: DebtItem[] = [];
        const dueToday: DebtItem[] = [];
        const upcoming7: DebtItem[] = [];
        const others: DebtItem[] = [];

        for (const d of debtRows) {
            const isOpen =
                d.status === 'pending' ||
                d.status === 'partially_paid' ||
                d.status === 'under_review';
            if (isOpen && (d.is_overdue || d.due_date < today)) {
                overdue.push(d);
            } else if (isOpen && d.due_date === today) {
                dueToday.push(d);
            } else if (isOpen && d.due_date > today && d.due_date <= next7Days) {
                upcoming7.push(d);
            } else {
                others.push(d);
            }
        }

        return [
            { key: 'overdue', title: 'Vencidas', dot: 'bg-red-500', items: overdue },
            { key: 'today', title: 'Vencen hoy', dot: 'bg-amber-500', items: dueToday },
            { key: 'upcoming', title: 'Próximos 7 días', dot: 'bg-zinc-900', items: upcoming7 },
            { key: 'others', title: 'Otras cuotas y cerradas', dot: 'bg-emerald-600', items: others },
        ].filter((g) => g.items.length > 0);
    }, [debtRows]);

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
                                            <a href="/debts/template">
                                                <Download className="h-3.5 w-3.5" />
                                                Descargar (.xlsx)
                                            </a>
                                        </Button>
                                    </div>

                                    <FormField
                                        label="Paso 2: Sube tu archivo"
                                        htmlFor="debts-file"
                                        required
                                        error={importValidation.getError('file', importForm.errors)}
                                    >
                                        <FileDropzone
                                            id="debts-file"
                                            file={importForm.data.file}
                                            onChange={(file) => {
                                                importForm.setData('file', file);
                                                importValidation.validateField('file', file);
                                            }}
                                        />
                                    </FormField>

                                    <div className="flex items-center gap-2.5 rounded-xl border border-zinc-100 bg-zinc-50/60 px-3.5 py-2.5">
                                        <Checkbox
                                            id="create-missing-clients"
                                            checked={importForm.data.create_missing_clients}
                                            onCheckedChange={(checked) =>
                                                importForm.setData('create_missing_clients', Boolean(checked))
                                            }
                                        />
                                        <Label htmlFor="create-missing-clients" className="text-xs font-normal text-zinc-700 cursor-pointer">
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
                                        error={debtValidation.getError('client_id', form.errors)}
                                    >
                                        <Popover open={clientPopoverOpen} onOpenChange={setClientPopoverOpen}>
                                            <PopoverTrigger asChild>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    role="combobox"
                                                    aria-expanded={clientPopoverOpen}
                                                    className={cn(
                                                        'h-10 w-full justify-between font-normal',
                                                        errorRing(debtValidation.getError('client_id', form.errors))
                                                    )}
                                                >
                                                    <span className="truncate">
                                                        {selectedClient
                                                            ? `${selectedClient.full_name}${selectedClient.document_number ? ` (DNI ${selectedClient.document_number})` : ''}`
                                                            : 'Buscar cliente por nombre o DNI...'}
                                                    </span>
                                                    <ChevronsUpDown className="h-4 w-4 shrink-0 text-zinc-400" />
                                                </Button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0">
                                                <Command shouldFilter={false}>
                                                    <CommandInput
                                                        placeholder="Buscar cliente por nombre, DNI o alias..."
                                                        value={clientQuery}
                                                        onValueChange={setClientQuery}
                                                    />
                                                    <CommandList>
                                                        <CommandEmpty>No se encontraron clientes.</CommandEmpty>
                                                        <CommandGroup>
                                                            {clientOptions.map((client) => (
                                                                <CommandItem
                                                                    key={client.id}
                                                                    value={String(client.id)}
                                                                    onSelect={() => {
                                                                        setSelectedClient(client);
                                                                        form.setData('client_id', String(client.id));
                                                                        debtValidation.validateField('client_id', String(client.id));
                                                                        setClientPopoverOpen(false);
                                                                    }}
                                                                >
                                                                    <Check
                                                                        className={cn(
                                                                            'mr-2 h-4 w-4 text-zinc-900',
                                                                            form.data.client_id === String(client.id)
                                                                                ? 'opacity-100'
                                                                                : 'opacity-0'
                                                                        )}
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-zinc-900">
                                                                            {client.full_name}
                                                                        </p>
                                                                        {client.document_number && (
                                                                            <p className="text-xs text-zinc-500 tabular-nums">
                                                                                DNI {client.document_number}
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
                                        htmlFor="concept"
                                        required
                                        error={debtValidation.getError('concept', form.errors)}
                                    >
                                        <Input
                                            id="concept"
                                            placeholder="Ej. Mensualidad enero 2027"
                                            className={errorRing(debtValidation.getError('concept', form.errors))}
                                            value={form.data.concept}
                                            onChange={(e) => {
                                                form.setData('concept', e.target.value);
                                                debtValidation.validateField('concept', e.target.value);
                                            }}
                                        />
                                    </FormField>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField
                                            label="Monto (S/)"
                                            htmlFor="amount_soles"
                                            required
                                            error={debtValidation.getError('amount_soles', form.errors)}
                                        >
                                            <Input
                                                id="amount_soles"
                                                placeholder="70.00"
                                                inputMode="decimal"
                                                className={errorRing(debtValidation.getError('amount_soles', form.errors))}
                                                value={form.data.amount_soles}
                                                onChange={(e) => {
                                                    form.setData('amount_soles', e.target.value);
                                                    debtValidation.validateField('amount_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Fecha de vencimiento"
                                            htmlFor="due_date"
                                            required
                                            error={debtValidation.getError('due_date', form.errors)}
                                        >
                                            <Input
                                                id="due_date"
                                                type="date"
                                                className={errorRing(debtValidation.getError('due_date', form.errors))}
                                                value={form.data.due_date}
                                                onChange={(e) => {
                                                    form.setData('due_date', e.target.value);
                                                    debtValidation.validateField('due_date', e.target.value);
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

            <PortfolioNavBar />

            <div className="space-y-4">
                {importSummary && (
                    <Card className="border-blue-200 bg-blue-50/50">
                        <CardContent className="space-y-1.5 p-4 text-xs">
                            <p className="font-semibold text-slate-900">Resultado de la carga masiva</p>
                            <p className="text-slate-700 tabular-nums">
                                Deudas creadas: {importSummary.created ?? 0} · Monto:{' '}
                                {formatSoles(importSummary.total_amount_cents)} · Clientes creados:{' '}
                                {importSummary.clients_created ?? 0}
                            </p>
                        </CardContent>
                    </Card>
                )}

                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Pendiente total</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(summary.pending_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Cartera vencida</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                            {formatSoles(summary.overdue_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Cobrado</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                            {formatSoles(summary.paid_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500 tabular-nums">
                            En vista ({summary.filtered_count})
                        </p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(summary.filtered_cents)}
                        </p>
                    </div>
                </section>

                <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {filterPills.map((pill) => (
                                <button
                                    key={pill.value}
                                    type="button"
                                    onClick={() => handleFilter(pill.value)}
                                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                        filters.status === pill.value
                                            ? 'bg-zinc-900 text-white'
                                            : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900'
                                    }`}
                                >
                                    {pill.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="relative w-full sm:w-56">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar cliente, DNI o concepto..."
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                            <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('agenda')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                        viewMode === 'agenda'
                                            ? 'bg-zinc-900 text-white shadow-xs'
                                            : 'text-zinc-600 hover:text-zinc-900'
                                    }`}
                                >
                                    <CalendarClock className="h-3.5 w-3.5" />
                                    Agenda
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setViewMode('table')}
                                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                        viewMode === 'table'
                                            ? 'bg-zinc-900 text-white shadow-xs'
                                            : 'text-zinc-600 hover:text-zinc-900'
                                    }`}
                                >
                                    <TableIcon className="h-3.5 w-3.5" />
                                    Tabla
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {viewMode === 'agenda' ? (
                    <div className="space-y-5">
                        {agendaGroups.length === 0 ? (
                            <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center">
                                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                                    <ReceiptText className="h-6 w-6" />
                                </div>
                                <p className="mt-3 text-sm font-semibold text-zinc-900">
                                    No hay deudas para el filtro seleccionado
                                </p>
                                <p className="mt-1 text-xs text-zinc-500">
                                    Prueba con otro estado o registra una nueva cuota.
                                </p>
                            </div>
                        ) : (
                            agendaGroups.map((group) => {
                                const groupTotal = group.items.reduce(
                                    (acc, item) =>
                                        acc +
                                        (item.status === 'paid' ? item.amount_cents : item.pending_balance_cents),
                                    0
                                );
                                return (
                                    <section key={group.key} className="space-y-2.5">
                                        <div className="flex items-center justify-between px-1">
                                            <div className="flex items-center gap-2">
                                                <span className={`h-2.5 w-2.5 rounded-full ${group.dot}`} />
                                                <h2 className="text-sm font-semibold text-zinc-900">{group.title}</h2>
                                                <Badge variant="outline">{group.items.length}</Badge>
                                            </div>
                                            <span className="text-xs font-semibold tabular-nums text-zinc-600">
                                                {formatSoles(groupTotal)}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                                            {group.items.map((debt) => {
                                                const isOpen =
                                                    debt.status === 'pending' ||
                                                    debt.status === 'partially_paid' ||
                                                    debt.status === 'under_review';
                                                const checked = selectedIds.includes(debt.id);
                                                const pctPaid =
                                                    debt.amount_cents > 0
                                                        ? Math.min(
                                                              100,
                                                              Math.round((debt.paid_amount_cents / debt.amount_cents) * 100)
                                                          )
                                                        : 0;
                                                return (
                                                    <Card
                                                        key={debt.id}
                                                        className={`border-zinc-200 bg-white transition-colors ${
                                                            checked ? 'ring-2 ring-zinc-900/20 bg-zinc-50/70' : 'hover:border-zinc-300'
                                                        }`}
                                                    >
                                                        <CardContent className="space-y-3 p-4">
                                                            <div className="flex items-start justify-between gap-2">
                                                                <div className="flex min-w-0 items-start gap-2.5">
                                                                    <Checkbox
                                                                        checked={checked}
                                                                        onCheckedChange={() => toggleRow(debt.id)}
                                                                        aria-label={`Seleccionar deuda ${debt.id}`}
                                                                        className="mt-0.5"
                                                                    />
                                                                    <div className="min-w-0">
                                                                        <Link
                                                                            href={`/clients/${debt.client_id}`}
                                                                            className="block truncate text-sm font-semibold text-zinc-900 hover:underline"
                                                                        >
                                                                            {debt.client_name}
                                                                        </Link>
                                                                        <p className="truncate text-xs text-zinc-500">
                                                                            {debt.concept}
                                                                        </p>
                                                                    </div>
                                                                </div>
                                                                <DebtStatusBadge
                                                                    status={debt.status}
                                                                    isOverdue={debt.is_overdue}
                                                                />
                                                            </div>

                                                            <div className="flex items-baseline justify-between gap-2 rounded-lg border border-zinc-100 bg-zinc-50/70 px-3 py-2">
                                                                <div>
                                                                    <p className="text-[11px] text-zinc-500">Vencimiento</p>
                                                                    <p
                                                                        className={`text-xs font-semibold tabular-nums ${
                                                                            debt.is_overdue ? 'text-red-600' : 'text-zinc-800'
                                                                        }`}
                                                                    >
                                                                        {formatFechaCorta(debt.due_date)}
                                                                    </p>
                                                                </div>
                                                                <div className="text-right">
                                                                    <p className="text-base font-bold tabular-nums text-zinc-900">
                                                                        {formatSoles(debt.amount_cents)}
                                                                    </p>
                                                                    {debt.status === 'partially_paid' && (
                                                                        <p className="text-[11px] font-medium tabular-nums text-zinc-500">
                                                                            Saldo {formatSoles(debt.pending_balance_cents)}
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            </div>

                                                            {debt.paid_amount_cents > 0 && debt.status !== 'paid' && (
                                                                <div className="space-y-1">
                                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                                                                        <div
                                                                            className="h-full rounded-full bg-emerald-600"
                                                                            style={{ width: `${pctPaid}%` }}
                                                                        />
                                                                    </div>
                                                                    <p className="text-[11px] text-zinc-500 tabular-nums">
                                                                        Abonado {formatSoles(debt.paid_amount_cents)} ({pctPaid}%)
                                                                    </p>
                                                                </div>
                                                            )}

                                                            <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5">
                                                                <Button
                                                                    asChild
                                                                    size="sm"
                                                                    variant={isOpen ? 'accent' : 'outline'}
                                                                    className="flex-1"
                                                                >
                                                                    <Link href={`/debts/${debt.id}`}>
                                                                        {isOpen ? (
                                                                            <>
                                                                                <Banknote className="h-3.5 w-3.5" />
                                                                                Cobrar cuota
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <Eye className="h-3.5 w-3.5" />
                                                                                Ver detalle
                                                                            </>
                                                                        )}
                                                                    </Link>
                                                                </Button>
                                                                {isOpen && (
                                                                    <div className="flex items-center gap-1">
                                                                        <Button
                                                                            type="button"
                                                                            size="icon"
                                                                            variant="outline"
                                                                            className="h-8 w-8"
                                                                            onClick={() => handleReminder(debt.id)}
                                                                            aria-label="Enviar recordatorio"
                                                                        >
                                                                            <Send className="h-3.5 w-3.5 text-zinc-600" />
                                                                        </Button>
                                                                        <Button
                                                                            type="button"
                                                                            size="icon"
                                                                            variant="ghost"
                                                                            className="h-8 w-8"
                                                                            onClick={() => handleCancel(debt.id)}
                                                                            aria-label="Anular deuda"
                                                                        >
                                                                            <Ban className="h-3.5 w-3.5 text-red-600" />
                                                                        </Button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </CardContent>
                                                    </Card>
                                                );
                                            })}
                                        </div>
                                    </section>
                                );
                            })
                        )}
                        <PaginationBar paginated={debts} itemLabel="deudas" />
                    </div>
                ) : (
                    <DataTableShell
                        paginated={debts}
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
                                {debtRows.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={8}
                                        icon={<ReceiptText className="h-7 w-7" />}
                                        title="No hay deudas para el filtro seleccionado"
                                        description="Prueba con otro estado o registra una nueva cuota."
                                    />
                                ) : (
                                    debtRows.map((debt, index) => {
                                        const isOpen =
                                            debt.status === 'pending' ||
                                            debt.status === 'partially_paid' ||
                                            debt.status === 'under_review';
                                        const checked = selectedIds.includes(debt.id);
                                        return (
                                            <TableRow
                                                key={debt.id}
                                                className={checked ? 'bg-zinc-100/70' : ''}
                                            >
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => toggleRow(debt.id)}
                                                        aria-label={`Seleccionar deuda ${debt.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, debts.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <Link
                                                        href={`/clients/${debt.client_id}`}
                                                        className="font-semibold text-zinc-900 hover:underline"
                                                    >
                                                        {debt.client_name}
                                                    </Link>
                                                    {debt.client_document && (
                                                        <p className="text-xs text-zinc-500 tabular-nums">
                                                            DNI {debt.client_document}
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell>{debt.concept}</TableCell>
                                                <TableCell
                                                    className={`tabular-nums ${
                                                        debt.is_overdue ? 'font-semibold text-red-600' : 'text-zinc-600'
                                                    }`}
                                                >
                                                    {formatFechaCorta(debt.due_date)}
                                                </TableCell>
                                                <TableCell>
                                                    <DebtStatusBadge status={debt.status} isOverdue={debt.is_overdue} />
                                                </TableCell>
                                                <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                    <p>{formatSoles(debt.amount_cents)}</p>
                                                    {debt.status === 'partially_paid' && (
                                                        <p className="text-[11px] font-medium text-zinc-500">
                                                            Saldo {formatSoles(debt.pending_balance_cents)}
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Button asChild size="sm" variant="outline">
                                                            <Link href={`/debts/${debt.id}`}>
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
                                                                    onClick={() => handleReminder(debt.id)}
                                                                    aria-label="Enviar recordatorio"
                                                                >
                                                                    <Send className="h-3.5 w-3.5 text-zinc-600" />
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    className="h-8 w-8"
                                                                    onClick={() => handleCancel(debt.id)}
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
                )}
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
                        onClick={() => handleBulkAction('mark_paid')}
                    >
                        <Banknote className="h-3.5 w-3.5" />
                        Marcar pagadas
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={bulkProcessing}
                        onClick={() => handleBulkAction('send_reminder')}
                    >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Enviar recordatorio
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={bulkProcessing}
                        onClick={() => handleBulkAction('cancel')}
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

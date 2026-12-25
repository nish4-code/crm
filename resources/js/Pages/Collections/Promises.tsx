import { Head, Link, router, useForm } from '@inertiajs/react';
import { CalendarCheck2, CheckCircle2, Columns3, List, Plus, XCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { PortfolioNavBar } from '@/components/PortfolioNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Textarea } from '@/components/ui/textarea';
import { cn, formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';
import { v } from '@/lib/validation';
import type { PaginatedData } from '@/types';

interface PromiseItem {
    id: string;
    client_id: string;
    client_name: string;
    client_phone: string | null;
    debt_id: string;
    debt_concept: string;
    promised_amount_cents: number;
    due_date: string;
    status: string;
    notes: string | null;
    user_name: string;
}

interface DebtOption {
    id: string;
    label: string;
    balance_cents: number;
}

interface PromisesProps {
    promises: PaginatedData<PromiseItem>;
    openDebts: DebtOption[];
    summary: {
        active_count: number;
        active_cents: number;
        due_today_count: number;
        broken_count: number;
    };
    filters: {
        status: string;
    };
}

export default function PromisesIndex({ promises, openDebts, summary, filters }: PromisesProps) {
    const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const todayIso = todayLimaIso();

    const form = useForm({
        debt_id: openDebts[0]?.id ?? '',
        due_date: todayLimaIso(3),
        promised_amount_soles: '',
        notes: '',
    });

    const validation = useClientValidation<typeof form.data>({
        debt_id: [v.required('Selecciona una cuota comprometida.')],
        due_date: [v.required('Indica la fecha límite acordada.'), v.date()],
        promised_amount_soles: [v.money()],
    });

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return promises.data;
        return promises.data.filter(
            (p) =>
                p.client_name.toLowerCase().includes(term) ||
                p.debt_concept.toLowerCase().includes(term) ||
                (p.notes ?? '').toLowerCase().includes(term)
        );
    }, [promises.data, search]);

    const selection = useTableSelection(filtered.map((p) => p.id));

    const updateStatus = (id: string, status: string) => {
        router.patch(`/promises/${id}/status`, { status }, { preserveScroll: true });
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        form.post('/promises', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset('promised_amount_soles', 'notes');
                validation.clear();
                setOpen(false);
            },
        });
    };

    const columns = [
        {
            key: 'today',
            title: 'Vencen hoy',
            dotClass: 'bg-amber-500',
            items: filtered.filter((p) => p.status === 'active' && p.due_date === todayIso),
        },
        {
            key: 'active',
            title: 'Vigentes',
            dotClass: 'bg-zinc-900',
            items: filtered.filter((p) => p.status === 'active' && p.due_date !== todayIso),
        },
        {
            key: 'broken',
            title: 'Incumplidas',
            dotClass: 'bg-red-500',
            items: filtered.filter((p) => p.status === 'broken'),
        },
        {
            key: 'fulfilled',
            title: 'Cumplidas',
            dotClass: 'bg-emerald-500',
            items: filtered.filter((p) => p.status === 'fulfilled'),
        },
    ];

    return (
        <AppLayout
            title="Promesas de pago"
            subtitle="Tablero de acuerdos con fecha límite que pausan automáticamente avisos agresivos y suspensiones"
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
                        <button
                            type="button"
                            onClick={() => setViewMode('board')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                                viewMode === 'board' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                            )}
                        >
                            <Columns3 className="h-3.5 w-3.5" />
                            Tablero
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                                viewMode === 'table' ? 'bg-zinc-900 text-white shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
                            )}
                        >
                            <List className="h-3.5 w-3.5" />
                            Tabla
                        </button>
                    </div>

                    <Dialog open={open} onOpenChange={setOpen}>
                        <DialogTrigger asChild>
                            <Button variant="accent" size="sm" disabled={openDebts.length === 0}>
                                <Plus className="h-4 w-4" />
                                Nueva promesa
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader icon={<CalendarCheck2 className="h-4 w-4" />} badge="Acuerdo">
                                <DialogTitle>Registrar promesa de pago</DialogTitle>
                                <DialogDescription>
                                    Acuerda una fecha límite de pago con el cliente para pausar cortes automáticos.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleSubmit} noValidate>
                                <DialogBody>
                                    <FormField
                                        label="Cuota comprometida"
                                        required
                                        error={validation.getError('debt_id', form.errors)}
                                    >
                                        <Select
                                            value={form.data.debt_id}
                                            onValueChange={(val) => {
                                                form.setData('debt_id', val);
                                                validation.validateField('debt_id', val);
                                            }}
                                        >
                                            <SelectTrigger className={errorRing(validation.getError('debt_id', form.errors))}>
                                                <SelectValue placeholder="Selecciona una cuota abierta" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {openDebts.map((d) => (
                                                    <SelectItem key={d.id} value={d.id}>
                                                        {d.label} ({formatSoles(d.balance_cents)})
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Fecha límite"
                                            htmlFor="prom-date"
                                            required
                                            error={validation.getError('due_date', form.errors)}
                                        >
                                            <Input
                                                id="prom-date"
                                                type="date"
                                                className={errorRing(validation.getError('due_date', form.errors))}
                                                value={form.data.due_date}
                                                onChange={(e) => {
                                                    form.setData('due_date', e.target.value);
                                                    validation.validateField('due_date', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Monto (opcional)"
                                            htmlFor="prom-amount"
                                            error={validation.getError('promised_amount_soles', form.errors)}
                                        >
                                            <Input
                                                id="prom-amount"
                                                placeholder="Saldo total de la cuota"
                                                className={errorRing(validation.getError('promised_amount_soles', form.errors))}
                                                value={form.data.promised_amount_soles}
                                                onChange={(e) => {
                                                    form.setData('promised_amount_soles', e.target.value);
                                                    validation.validateField('promised_amount_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <FormField label="Acuerdo / Observaciones" htmlFor="prom-notes" error={form.errors.notes}>
                                        <Textarea
                                            id="prom-notes"
                                            rows={3}
                                            placeholder="Ej. Cliente confirmó depósito por Yape el viernes al mediodía."
                                            value={form.data.notes}
                                            onChange={(e) => form.setData('notes', e.target.value)}
                                        />
                                    </FormField>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={form.processing}>
                                        Guardar promesa
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title="Kobra · Promesas de pago" />

            <PortfolioNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Promesas vigentes</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">{summary.active_count}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Monto comprometido</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(summary.active_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Vencen hoy</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-amber-600">{summary.due_today_count}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Incumplidas</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">{summary.broken_count}</p>
                    </div>
                </section>

                {viewMode === 'board' ? (
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        {columns.map((col) => {
                            const colTotal = col.items.reduce((acc, item) => acc + item.promised_amount_cents, 0);
                            return (
                                <div
                                    key={col.key}
                                    className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3"
                                >
                                    <div className="mb-3 flex items-center justify-between px-1">
                                        <div className="flex items-center gap-2">
                                            <span className={cn('h-2 w-2 rounded-full', col.dotClass)} />
                                            <h3 className="text-xs font-semibold text-zinc-900">{col.title}</h3>
                                        </div>
                                        <span className="text-[11px] font-semibold text-zinc-600 tabular-nums">
                                            {formatSoles(colTotal)}
                                        </span>
                                    </div>

                                    <div className="space-y-2.5">
                                        {col.items.length === 0 ? (
                                            <div className="rounded-xl border border-dashed border-zinc-200 bg-white/70 px-3 py-8 text-center text-xs text-zinc-400">
                                                Sin promesas
                                            </div>
                                        ) : (
                                            col.items.map((p) => (
                                                <div
                                                    key={p.id}
                                                    className="space-y-2.5 rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-xs"
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`/clients/${p.client_id}`}
                                                                className="block truncate text-sm font-semibold text-zinc-950 hover:underline"
                                                            >
                                                                {p.client_name}
                                                            </Link>
                                                            <Link
                                                                href={`/debts/${p.debt_id}`}
                                                                className="block truncate text-xs text-zinc-500 hover:underline"
                                                            >
                                                                {p.debt_concept}
                                                            </Link>
                                                        </div>
                                                        <span className="shrink-0 text-sm font-bold tabular-nums text-zinc-950">
                                                            {formatSoles(p.promised_amount_cents)}
                                                        </span>
                                                    </div>

                                                    <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                                                        <span>Límite: {formatFechaCorta(p.due_date)}</span>
                                                        <span>{p.user_name}</span>
                                                    </div>

                                                    {p.notes && (
                                                        <p className="rounded-lg bg-zinc-50 px-2.5 py-1.5 text-xs text-zinc-600 line-clamp-2">
                                                            {p.notes}
                                                        </p>
                                                    )}

                                                    {p.status === 'active' && (
                                                        <div className="grid grid-cols-2 gap-1.5 border-t border-zinc-100 pt-2.5">
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                className="h-7 text-xs"
                                                                onClick={() => updateStatus(p.id, 'broken')}
                                                            >
                                                                <XCircle className="h-3 w-3 text-red-600" />
                                                                Incumplida
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="accent"
                                                                className="h-7 text-xs"
                                                                onClick={() => updateStatus(p.id, 'fulfilled')}
                                                            >
                                                                <CheckCircle2 className="h-3 w-3" />
                                                                Cumplida
                                                            </Button>
                                                        </div>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <DataTableShell
                        filterOptions={[
                            { value: 'all', label: 'Todas' },
                            { value: 'active', label: 'Vigentes', count: summary.active_count },
                            { value: 'fulfilled', label: 'Cumplidas' },
                            { value: 'broken', label: 'Incumplidas', count: summary.broken_count },
                            { value: 'cancelled', label: 'Canceladas' },
                        ]}
                        activeFilter={filters.status}
                        onFilterChange={(status) =>
                            router.get('/promises', { status }, { preserveState: true, replace: true })
                        }
                        searchValue={search}
                        onSearchChange={setSearch}
                        searchPlaceholder="Buscar cliente, cuota o notas..."
                        selectedCount={selection.selectedIds.length}
                        onClearSelection={selection.clearSelection}
                        paginated={promises}
                        itemLabel="promesas"
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={selection.allChecked}
                                            onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                            aria-label="Seleccionar todas las promesas"
                                        />
                                    </TableHead>
                                    <TableHead className="w-12">#</TableHead>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>Cuota</TableHead>
                                    <TableHead>Fecha límite</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Monto</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={7}
                                        icon={<CalendarCheck2 className="h-7 w-7" />}
                                        title="No hay promesas de pago registradas"
                                        description="Crea una promesa para dar seguimiento a los acuerdos con tus clientes."
                                    />
                                ) : (
                                    filtered.map((p, index) => {
                                        const checked = selection.selectedIds.includes(p.id);
                                        return (
                                            <TableRow key={p.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => selection.toggleRow(p.id)}
                                                        aria-label={`Seleccionar promesa ${p.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, promises.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <Link
                                                        href={`/clients/${p.client_id}`}
                                                        className="font-semibold text-zinc-900 hover:underline"
                                                    >
                                                        {p.client_name}
                                                    </Link>
                                                    <p className="text-xs text-zinc-500">Registró: {p.user_name}</p>
                                                </TableCell>
                                                <TableCell>
                                                    <Link
                                                        href={`/debts/${p.debt_id}`}
                                                        className="font-medium text-zinc-800 hover:underline"
                                                    >
                                                        {p.debt_concept}
                                                    </Link>
                                                    {p.notes && (
                                                        <p className="max-w-xs truncate text-xs text-zinc-500">{p.notes}</p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-700">
                                                    {formatFechaCorta(p.due_date)}
                                                </TableCell>
                                                <TableCell>
                                                    <Select
                                                        value={p.status}
                                                        onValueChange={(status) => updateStatus(p.id, status)}
                                                    >
                                                        <SelectTrigger className="h-8 w-32 text-xs">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="active">Vigente</SelectItem>
                                                            <SelectItem value="fulfilled">Cumplida</SelectItem>
                                                            <SelectItem value="broken">Incumplida</SelectItem>
                                                            <SelectItem value="cancelled">Cancelada</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </TableCell>
                                                <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                    {formatSoles(p.promised_amount_cents)}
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
        </AppLayout>
    );
}

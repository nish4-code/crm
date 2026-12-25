import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowRight, CheckCircle2, Columns3, LifeBuoy, List, Plus, User } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { PortfolioNavBar } from '@/components/PortfolioNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { Badge } from '@/components/ui/badge';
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
import { cn } from '@/lib/utils';
import { v } from '@/lib/validation';
import type { PaginatedData } from '@/types';

interface TicketItem {
    id: string;
    client_id: string;
    client_name: string;
    debt_id: string | null;
    debt_concept: string | null;
    subject: string;
    description: string;
    priority: string;
    status: string;
    assignee_name: string;
    creator_name: string;
    created_at: string | null;
}

interface TicketsProps {
    tickets: PaginatedData<TicketItem>;
    clients: Array<{ id: string; full_name: string; document_number: string | null }>;
    users: Array<{ id: string; name: string }>;
    counts: {
        open: number;
        in_progress: number;
        resolved: number;
    };
    filters: {
        status: string;
    };
}

export default function TicketsIndex({ tickets, clients, users, counts, filters }: TicketsProps) {
    const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const form = useForm({
        client_id: clients[0]?.id ?? '',
        assigned_to: 'none',
        subject: '',
        description: '',
        priority: 'medium',
    });

    const validation = useClientValidation<typeof form.data>({
        client_id: [v.required('Selecciona un cliente.')],
        subject: [v.required('Ingresa el asunto del ticket.'), v.minLength(4)],
        description: [v.required('Describe el detalle del caso.'), v.minLength(5)],
    });

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return tickets.data;
        return tickets.data.filter(
            (t) =>
                t.client_name.toLowerCase().includes(term) ||
                t.subject.toLowerCase().includes(term) ||
                t.assignee_name.toLowerCase().includes(term)
        );
    }, [tickets.data, search]);

    const selection = useTableSelection(filtered.map((t) => t.id));

    const moveStatus = (id: string, status: string) => {
        router.patch(`/tickets/${id}/status`, { status }, { preserveScroll: true });
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        router.post(
            '/tickets',
            {
                ...form.data,
                assigned_to: form.data.assigned_to === 'none' ? null : form.data.assigned_to,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    form.reset('subject', 'description');
                    validation.clear();
                    setOpen(false);
                },
            }
        );
    };

    const columns = [
        {
            key: 'open',
            title: 'Abiertos',
            dotClass: 'bg-red-500',
            items: filtered.filter((t) => t.status === 'open'),
        },
        {
            key: 'in_progress',
            title: 'En proceso',
            dotClass: 'bg-amber-500',
            items: filtered.filter((t) => t.status === 'in_progress'),
        },
        {
            key: 'resolved',
            title: 'Resueltos y cerrados',
            dotClass: 'bg-emerald-500',
            items: filtered.filter((t) => t.status === 'resolved' || t.status === 'closed'),
        },
    ];

    return (
        <AppLayout
            title="Tickets y reclamos"
            subtitle="Tablero de seguimiento para reclamos de cobro, dudas de facturación y soporte al cliente"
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
                            <Button variant="accent" size="sm">
                                <Plus className="h-4 w-4" />
                                Nuevo ticket
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader icon={<LifeBuoy className="h-4 w-4" />} badge="Mesa de ayuda">
                                <DialogTitle>Registrar ticket de soporte</DialogTitle>
                                <DialogDescription>
                                    Vincula un caso o reclamo de cobro a un cliente y asígnalo a un responsable.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleSubmit} noValidate>
                                <DialogBody>
                                    <FormField
                                        label="Cliente"
                                        required
                                        error={validation.getError('client_id', form.errors)}
                                    >
                                        <Select
                                            value={form.data.client_id}
                                            onValueChange={(val) => {
                                                form.setData('client_id', val);
                                                validation.validateField('client_id', val);
                                            }}
                                        >
                                            <SelectTrigger className={errorRing(validation.getError('client_id', form.errors))}>
                                                <SelectValue placeholder="Selecciona un cliente" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {clients.map((c) => (
                                                    <SelectItem key={c.id} value={c.id}>
                                                        {c.full_name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                    <FormField
                                        label="Asunto"
                                        htmlFor="tkt-subject"
                                        required
                                        error={validation.getError('subject', form.errors)}
                                    >
                                        <Input
                                            id="tkt-subject"
                                            placeholder="Ej. Cliente indica pago doble en Yape"
                                            className={errorRing(validation.getError('subject', form.errors))}
                                            value={form.data.subject}
                                            onChange={(e) => {
                                                form.setData('subject', e.target.value);
                                                validation.validateField('subject', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField label="Prioridad">
                                            <Select
                                                value={form.data.priority}
                                                onValueChange={(val) => form.setData('priority', val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="low">Baja</SelectItem>
                                                    <SelectItem value="medium">Media</SelectItem>
                                                    <SelectItem value="high">Alta</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField label="Responsable">
                                            <Select
                                                value={form.data.assigned_to}
                                                onValueChange={(val) => form.setData('assigned_to', val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="none">Sin asignar</SelectItem>
                                                    {users.map((u) => (
                                                        <SelectItem key={u.id} value={u.id}>
                                                            {u.name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                    </div>
                                    <FormField
                                        label="Detalle del caso"
                                        htmlFor="tkt-desc"
                                        required
                                        error={validation.getError('description', form.errors)}
                                    >
                                        <Textarea
                                            id="tkt-desc"
                                            rows={3}
                                            className={errorRing(validation.getError('description', form.errors))}
                                            value={form.data.description}
                                            onChange={(e) => {
                                                form.setData('description', e.target.value);
                                                validation.validateField('description', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent">
                                        Crear ticket
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title="Kobra · Tickets y reclamos" />

            <PortfolioNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-3">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Abiertos</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">{counts.open}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">En proceso</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-amber-600">{counts.in_progress}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Resueltos</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">{counts.resolved}</p>
                    </div>
                </section>

                {viewMode === 'board' ? (
                    <div className="grid gap-4 lg:grid-cols-3">
                        {columns.map((col) => (
                            <div
                                key={col.key}
                                className="flex flex-col rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3"
                            >
                                <div className="mb-3 flex items-center justify-between px-1">
                                    <div className="flex items-center gap-2">
                                        <span className={cn('h-2 w-2 rounded-full', col.dotClass)} />
                                        <h3 className="text-xs font-semibold text-zinc-900">{col.title}</h3>
                                    </div>
                                    <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-zinc-600 tabular-nums border border-zinc-200">
                                        {col.items.length}
                                    </span>
                                </div>

                                <div className="space-y-2.5">
                                    {col.items.length === 0 ? (
                                        <div className="rounded-xl border border-dashed border-zinc-200 bg-white/70 px-3 py-8 text-center text-xs text-zinc-400">
                                            Sin casos en esta columna
                                        </div>
                                    ) : (
                                        col.items.map((t) => (
                                            <div
                                                key={t.id}
                                                className="space-y-3 rounded-xl border border-zinc-200/90 bg-white p-3.5 shadow-xs"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <Badge
                                                        variant={
                                                            t.priority === 'high'
                                                                ? 'destructive'
                                                                : t.priority === 'medium'
                                                                  ? 'warning'
                                                                  : 'outline'
                                                        }
                                                    >
                                                        {t.priority === 'high'
                                                            ? 'Alta'
                                                            : t.priority === 'medium'
                                                              ? 'Media'
                                                              : 'Baja'}
                                                    </Badge>
                                                    <span className="text-[11px] text-zinc-400 tabular-nums">
                                                        {t.created_at ?? '-'}
                                                    </span>
                                                </div>

                                                <div>
                                                    <p className="text-sm font-semibold text-zinc-950">{t.subject}</p>
                                                    <p className="mt-1 line-clamp-2 text-xs text-zinc-500">
                                                        {t.description}
                                                    </p>
                                                </div>

                                                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-2.5 text-xs">
                                                    <Link
                                                        href={`/clients/${t.client_id}`}
                                                        className="truncate font-medium text-zinc-700 hover:underline"
                                                    >
                                                        {t.client_name}
                                                    </Link>
                                                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-zinc-500">
                                                        <User className="h-3 w-3" />
                                                        {t.assignee_name}
                                                    </span>
                                                </div>

                                                {t.status === 'open' && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        className="h-7 w-full text-xs"
                                                        onClick={() => moveStatus(t.id, 'in_progress')}
                                                    >
                                                        Tomar caso
                                                        <ArrowRight className="h-3 w-3" />
                                                    </Button>
                                                )}
                                                {t.status === 'in_progress' && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="accent"
                                                        className="h-7 w-full text-xs"
                                                        onClick={() => moveStatus(t.id, 'resolved')}
                                                    >
                                                        <CheckCircle2 className="h-3 w-3" />
                                                        Marcar resuelto
                                                    </Button>
                                                )}
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <DataTableShell
                        filterOptions={[
                            { value: 'all', label: 'Todos' },
                            { value: 'open', label: 'Abiertos', count: counts.open },
                            { value: 'in_progress', label: 'En proceso', count: counts.in_progress },
                            { value: 'resolved', label: 'Resueltos' },
                            { value: 'closed', label: 'Cerrados' },
                        ]}
                        activeFilter={filters.status}
                        onFilterChange={(status) =>
                            router.get('/tickets', { status }, { preserveState: true, replace: true })
                        }
                        searchValue={search}
                        onSearchChange={setSearch}
                        searchPlaceholder="Buscar cliente, asunto o responsable..."
                        selectedCount={selection.selectedIds.length}
                        onClearSelection={selection.clearSelection}
                        paginated={tickets}
                        itemLabel="tickets"
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={selection.allChecked}
                                            onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                            aria-label="Seleccionar todos los tickets"
                                        />
                                    </TableHead>
                                    <TableHead className="w-12">#</TableHead>
                                    <TableHead>Caso / Cliente</TableHead>
                                    <TableHead>Prioridad</TableHead>
                                    <TableHead>Responsable</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Fecha</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={7}
                                        icon={<LifeBuoy className="h-7 w-7" />}
                                        title="No hay tickets registrados"
                                        description="Crea un ticket cuando necesites dar seguimiento a un reclamo o consulta."
                                    />
                                ) : (
                                    filtered.map((t, index) => {
                                        const checked = selection.selectedIds.includes(t.id);
                                        return (
                                            <TableRow key={t.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => selection.toggleRow(t.id)}
                                                        aria-label={`Seleccionar ticket ${t.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, tickets.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <p className="font-semibold text-zinc-900">{t.subject}</p>
                                                    <Link
                                                        href={`/clients/${t.client_id}`}
                                                        className="text-xs text-zinc-500 hover:underline"
                                                    >
                                                        {t.client_name}
                                                    </Link>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        variant={
                                                            t.priority === 'high'
                                                                ? 'destructive'
                                                                : t.priority === 'medium'
                                                                  ? 'warning'
                                                                  : 'outline'
                                                        }
                                                    >
                                                        {t.priority === 'high'
                                                            ? 'Alta'
                                                            : t.priority === 'medium'
                                                              ? 'Media'
                                                              : 'Baja'}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-xs text-zinc-700">{t.assignee_name}</TableCell>
                                                <TableCell>
                                                    <Select
                                                        value={t.status}
                                                        onValueChange={(status) => moveStatus(t.id, status)}
                                                    >
                                                        <SelectTrigger className="h-8 w-32 text-xs">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="open">Abierto</SelectItem>
                                                            <SelectItem value="in_progress">En proceso</SelectItem>
                                                            <SelectItem value="resolved">Resuelto</SelectItem>
                                                            <SelectItem value="closed">Cerrado</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </TableCell>
                                                <TableCell className="text-right text-xs tabular-nums text-zinc-500">
                                                    {t.created_at ?? '-'}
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

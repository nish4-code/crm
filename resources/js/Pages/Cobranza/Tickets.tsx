import { Head, Link, router, useForm } from '@inertiajs/react';
import { LifeBuoy, Plus } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { CarteraNavBar } from '@/components/CarteraNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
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
import { Textarea } from '@/components/ui/textarea';
import type { PaginatedData } from '@/types';

interface TicketItem {
    id: string;
    cliente_id: string;
    cliente_nombre: string;
    deuda_id: string | null;
    deuda_concepto: string | null;
    asunto: string;
    descripcion: string;
    prioridad: string;
    estado: string;
    asignado_nombre: string;
    creador_nombre: string;
    created_at: string | null;
}

interface TicketsProps {
    tickets: PaginatedData<TicketItem>;
    clientes: Array<{ id: string; nombre_completo: string; documento: string | null }>;
    usuarios: Array<{ id: string; name: string }>;
    counts: {
        abiertos: number;
        en_proceso: number;
        resueltos: number;
    };
    filters: {
        estado: string;
    };
}

export default function TicketsIndex({ tickets, clientes, usuarios, counts, filters }: TicketsProps) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const form = useForm({
        cliente_id: clientes[0]?.id ?? '',
        asignado_a: 'none',
        asunto: '',
        descripcion: '',
        prioridad: 'media',
    });

    const validation = useClientValidation<typeof form.data>({
        cliente_id: [v.required('Selecciona un cliente.')],
        asunto: [v.required('Ingresa el asunto del ticket.'), v.minLength(4)],
        descripcion: [v.required('Describe el detalle del caso.'), v.minLength(5)],
    });

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return tickets.data;
        return tickets.data.filter(
            (t) =>
                t.cliente_nombre.toLowerCase().includes(term) ||
                t.asunto.toLowerCase().includes(term) ||
                t.asignado_nombre.toLowerCase().includes(term)
        );
    }, [tickets.data, search]);

    const selection = useTableSelection(filtered.map((t) => t.id));

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        router.post(
            '/tickets',
            {
                ...form.data,
                asignado_a: form.data.asignado_a === 'none' ? null : form.data.asignado_a,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    form.reset('asunto', 'descripcion');
                    validation.clear();
                    setOpen(false);
                },
            }
        );
    };

    return (
        <AppLayout
            title="Tickets y reclamos"
            subtitle="Mesa de seguimiento para reclamos de cobro, dudas de facturación y soporte al cliente"
            actions={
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
                                    error={validation.getError('cliente_id', form.errors)}
                                >
                                    <Select
                                        value={form.data.cliente_id}
                                        onValueChange={(v) => {
                                            form.setData('cliente_id', v);
                                            validation.validateField('cliente_id', v);
                                        }}
                                    >
                                        <SelectTrigger className={errorRing(validation.getError('cliente_id', form.errors))}>
                                            <SelectValue placeholder="Selecciona un cliente" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {clientes.map((c) => (
                                                <SelectItem key={c.id} value={c.id}>
                                                    {c.nombre_completo}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </FormField>
                                <FormField
                                    label="Asunto"
                                    htmlFor="tkt-asunto"
                                    required
                                    error={validation.getError('asunto', form.errors)}
                                >
                                    <Input
                                        id="tkt-asunto"
                                        placeholder="Ej. Cliente indica pago doble en Yape"
                                        className={errorRing(validation.getError('asunto', form.errors))}
                                        value={form.data.asunto}
                                        onChange={(e) => {
                                            form.setData('asunto', e.target.value);
                                            validation.validateField('asunto', e.target.value);
                                        }}
                                    />
                                </FormField>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField label="Prioridad">
                                        <Select
                                            value={form.data.prioridad}
                                            onValueChange={(v) => form.setData('prioridad', v)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="baja">Baja</SelectItem>
                                                <SelectItem value="media">Media</SelectItem>
                                                <SelectItem value="alta">Alta</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                    <FormField label="Responsable">
                                        <Select
                                            value={form.data.asignado_a}
                                            onValueChange={(v) => form.setData('asignado_a', v)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="none">Sin asignar</SelectItem>
                                                {usuarios.map((u) => (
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
                                    error={validation.getError('descripcion', form.errors)}
                                >
                                    <Textarea
                                        id="tkt-desc"
                                        rows={3}
                                        className={errorRing(validation.getError('descripcion', form.errors))}
                                        value={form.data.descripcion}
                                        onChange={(e) => {
                                            form.setData('descripcion', e.target.value);
                                            validation.validateField('descripcion', e.target.value);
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
            }
        >
            <Head title="Kobra · Tickets y reclamos" />

            <CarteraNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-3">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Abiertos</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">{counts.abiertos}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">En proceso</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-amber-600">{counts.en_proceso}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Resueltos</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">{counts.resueltos}</p>
                    </div>
                </section>

                <DataTableShell
                    filterOptions={[
                        { value: 'todos', label: 'Todos' },
                        { value: 'abierto', label: 'Abiertos', count: counts.abiertos },
                        { value: 'en_proceso', label: 'En proceso', count: counts.en_proceso },
                        { value: 'resuelto', label: 'Resueltos' },
                        { value: 'cerrado', label: 'Cerrados' },
                    ]}
                    activeFilter={filters.estado}
                    onFilterChange={(estado) =>
                        router.get('/tickets', { estado }, { preserveState: true, replace: true })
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
                                                <p className="font-semibold text-zinc-900">{t.asunto}</p>
                                                <Link
                                                    href={`/clientes/${t.cliente_id}`}
                                                    className="text-xs text-zinc-500 hover:underline"
                                                >
                                                    {t.cliente_nombre}
                                                </Link>
                                            </TableCell>
                                            <TableCell>
                                                <Badge
                                                    variant={
                                                        t.prioridad === 'alta'
                                                            ? 'destructive'
                                                            : t.prioridad === 'media'
                                                              ? 'warning'
                                                              : 'outline'
                                                    }
                                                >
                                                    {t.prioridad === 'alta'
                                                        ? 'Alta'
                                                        : t.prioridad === 'media'
                                                          ? 'Media'
                                                          : 'Baja'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-xs text-zinc-700">{t.asignado_nombre}</TableCell>
                                            <TableCell>
                                                <Select
                                                    value={t.estado}
                                                    onValueChange={(estado) =>
                                                        router.patch(
                                                            `/tickets/${t.id}/estado`,
                                                            { estado },
                                                            { preserveScroll: true }
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger className="h-8 w-32 text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="abierto">Abierto</SelectItem>
                                                        <SelectItem value="en_proceso">En proceso</SelectItem>
                                                        <SelectItem value="resuelto">Resuelto</SelectItem>
                                                        <SelectItem value="cerrado">Cerrado</SelectItem>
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
            </div>
        </AppLayout>
    );
}

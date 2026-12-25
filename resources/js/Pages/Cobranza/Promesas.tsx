import { Head, Link, router, useForm } from '@inertiajs/react';
import { CalendarCheck2, Plus } from 'lucide-react';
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
import { formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface PromesaItem {
    id: string;
    cliente_id: string;
    cliente_nombre: string;
    cliente_telefono: string | null;
    deuda_id: string;
    deuda_concepto: string;
    monto_prometido_cents: number;
    fecha_limite: string;
    estado: string;
    notas: string | null;
    usuario_nombre: string;
}

interface DeudaOption {
    id: string;
    label: string;
    saldo_cents: number;
}

interface PromesasProps {
    promesas: PaginatedData<PromesaItem>;
    deudasAbiertas: DeudaOption[];
    resumen: {
        vigentes_count: number;
        vigentes_cents: number;
        vencen_hoy_count: number;
        incumplidas_count: number;
    };
    filters: {
        estado: string;
    };
}

export default function PromesasIndex({ promesas, deudasAbiertas, resumen, filters }: PromesasProps) {
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');

    const form = useForm({
        deuda_id: deudasAbiertas[0]?.id ?? '',
        fecha_limite: todayLimaIso(3),
        monto_prometido_soles: '',
        notas: '',
    });

    const validation = useClientValidation<typeof form.data>({
        deuda_id: [v.required('Selecciona una cuota comprometida.')],
        fecha_limite: [v.required('Indica la fecha límite acordada.'), v.date()],
        monto_prometido_soles: [v.money()],
    });

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return promesas.data;
        return promesas.data.filter(
            (p) =>
                p.cliente_nombre.toLowerCase().includes(term) ||
                p.deuda_concepto.toLowerCase().includes(term) ||
                (p.notas ?? '').toLowerCase().includes(term)
        );
    }, [promesas.data, search]);

    const selection = useTableSelection(filtered.map((p) => p.id));

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        form.post('/promesas', {
            preserveScroll: true,
            onSuccess: () => {
                form.reset('monto_prometido_soles', 'notas');
                validation.clear();
                setOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Promesas de pago"
            subtitle="Acuerdos con fecha límite que pausan automáticamente avisos agresivos y suspensiones"
            actions={
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger asChild>
                        <Button variant="accent" size="sm" disabled={deudasAbiertas.length === 0}>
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
                                    error={validation.getError('deuda_id', form.errors)}
                                >
                                    <Select
                                        value={form.data.deuda_id}
                                        onValueChange={(val) => {
                                            form.setData('deuda_id', val);
                                            validation.validateField('deuda_id', val);
                                        }}
                                    >
                                        <SelectTrigger className={errorRing(validation.getError('deuda_id', form.errors))}>
                                            <SelectValue placeholder="Selecciona una cuota abierta" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {deudasAbiertas.map((d) => (
                                                <SelectItem key={d.id} value={d.id}>
                                                    {d.label} ({formatSoles(d.saldo_cents)})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </FormField>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField
                                        label="Fecha límite"
                                        htmlFor="prom-fecha"
                                        required
                                        error={validation.getError('fecha_limite', form.errors)}
                                    >
                                        <Input
                                            id="prom-fecha"
                                            type="date"
                                            className={errorRing(validation.getError('fecha_limite', form.errors))}
                                            value={form.data.fecha_limite}
                                            onChange={(e) => {
                                                form.setData('fecha_limite', e.target.value);
                                                validation.validateField('fecha_limite', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <FormField
                                        label="Monto (opcional)"
                                        htmlFor="prom-monto"
                                        error={validation.getError('monto_prometido_soles', form.errors)}
                                    >
                                        <Input
                                            id="prom-monto"
                                            placeholder="Saldo total de la cuota"
                                            className={errorRing(validation.getError('monto_prometido_soles', form.errors))}
                                            value={form.data.monto_prometido_soles}
                                            onChange={(e) => {
                                                form.setData('monto_prometido_soles', e.target.value);
                                                validation.validateField('monto_prometido_soles', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                </div>
                                <FormField label="Acuerdo / Observaciones" htmlFor="prom-notas" error={form.errors.notas}>
                                    <Textarea
                                        id="prom-notas"
                                        rows={3}
                                        placeholder="Ej. Cliente confirmó depósito por Yape el viernes al mediodía."
                                        value={form.data.notas}
                                        onChange={(e) => form.setData('notas', e.target.value)}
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
            }
        >
            <Head title="Kobra · Promesas de pago" />

            <CarteraNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Promesas vigentes</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">{resumen.vigentes_count}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Monto comprometido</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(resumen.vigentes_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Vencen hoy</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-amber-600">{resumen.vencen_hoy_count}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Incumplidas</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">{resumen.incumplidas_count}</p>
                    </div>
                </section>

                <DataTableShell
                    filterOptions={[
                        { value: 'todas', label: 'Todas' },
                        { value: 'vigente', label: 'Vigentes', count: resumen.vigentes_count },
                        { value: 'cumplida', label: 'Cumplidas' },
                        { value: 'incumplida', label: 'Incumplidas', count: resumen.incumplidas_count },
                        { value: 'cancelada', label: 'Canceladas' },
                    ]}
                    activeFilter={filters.estado}
                    onFilterChange={(estado) =>
                        router.get('/promesas', { estado }, { preserveState: true, replace: true })
                    }
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar cliente, cuota o notas..."
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    paginated={promesas}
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
                                                {getRowNumber(index, promesas.from)}
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    href={`/clientes/${p.cliente_id}`}
                                                    className="font-semibold text-zinc-900 hover:underline"
                                                >
                                                    {p.cliente_nombre}
                                                </Link>
                                                <p className="text-xs text-zinc-500">
                                                    Registró: {p.usuario_nombre}
                                                </p>
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    href={`/deudas/${p.deuda_id}`}
                                                    className="font-medium text-zinc-800 hover:underline"
                                                >
                                                    {p.deuda_concepto}
                                                </Link>
                                                {p.notas && (
                                                    <p className="max-w-xs truncate text-xs text-zinc-500">{p.notas}</p>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-700">
                                                {formatFechaCorta(p.fecha_limite)}
                                            </TableCell>
                                            <TableCell>
                                                <Select
                                                    value={p.estado}
                                                    onValueChange={(estado) =>
                                                        router.patch(
                                                            `/promesas/${p.id}/estado`,
                                                            { estado },
                                                            { preserveScroll: true }
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger className="h-8 w-32 text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="vigente">Vigente</SelectItem>
                                                        <SelectItem value="cumplida">Cumplida</SelectItem>
                                                        <SelectItem value="incumplida">Incumplida</SelectItem>
                                                        <SelectItem value="cancelada">Cancelada</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </TableCell>
                                            <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                {formatSoles(p.monto_prometido_cents)}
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

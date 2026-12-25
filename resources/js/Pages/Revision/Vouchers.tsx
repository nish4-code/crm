import { Head, Link, router, useForm } from '@inertiajs/react';
import { CheckCircle2, ExternalLink, FileCheck2, XCircle } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConciliacionNavBar } from '@/components/ConciliacionNavBar';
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
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { formatSoles } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface VoucherItem {
    id: string;
    cliente_id: string;
    cliente_nombre: string;
    cliente_documento: string | null;
    deuda_id: string | null;
    deuda_concepto: string;
    deuda_saldo_cents: number;
    canal: string;
    numero_operacion: string | null;
    monto_cents: number;
    archivo_url: string | null;
    estado: string;
    notas: string | null;
    motivo_rechazo: string | null;
    revisor_nombre: string | null;
    created_at: string | null;
}

interface VouchersProps {
    vouchers: PaginatedData<VoucherItem>;
    counts: {
        pendientes: number;
        aprobados: number;
        rechazados: number;
        monto_pendiente_cents: number;
    };
    filters: {
        estado: string;
    };
}

export default function VouchersIndex({ vouchers, counts, filters }: VouchersProps) {
    const [search, setSearch] = useState('');
    const [rejecting, setRejecting] = useState<VoucherItem | null>(null);
    const rejectForm = useForm({ motivo_rechazo: '' });
    const rejectValidation = useClientValidation<typeof rejectForm.data>({
        motivo_rechazo: [v.required('Indica el motivo del rechazo.'), v.minLength(5)],
    });

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return vouchers.data;
        return vouchers.data.filter(
            (v) =>
                v.cliente_nombre.toLowerCase().includes(term) ||
                (v.numero_operacion ?? '').toLowerCase().includes(term) ||
                v.deuda_concepto.toLowerCase().includes(term)
        );
    }, [vouchers.data, search]);

    const selection = useTableSelection(filtered.map((v) => v.id));

    const handleFilter = (estado: string) => {
        router.get('/revision/vouchers', { estado }, { preserveState: true, replace: true });
    };

    const handleRechazar = (event: FormEvent) => {
        event.preventDefault();
        if (!rejecting) return;
        if (!rejectValidation.validate(rejectForm.data)) return;
        rejectForm.post(`/revision/vouchers/${rejecting.id}/rechazar`, {
            preserveScroll: true,
            onSuccess: () => {
                rejectForm.reset();
                rejectValidation.clear();
                setRejecting(null);
            },
        });
    };

    return (
        <AppLayout
            title="Vouchers del portal"
            subtitle="Valida los comprobantes subidos por tus clientes y aplícalos a su cartera en un clic"
        >
            <Head title="Kobra · Vouchers del portal" />

            <ConciliacionNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Por validar</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">{counts.pendientes}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Monto pendiente</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(counts.monto_pendiente_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Aprobados</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">{counts.aprobados}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Rechazados</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">{counts.rechazados}</p>
                    </div>
                </section>

                <DataTableShell
                    filterOptions={[
                        { value: 'pendiente', label: 'Pendientes', count: counts.pendientes },
                        { value: 'aprobado', label: 'Aprobados', count: counts.aprobados },
                        { value: 'rechazado', label: 'Rechazados', count: counts.rechazados },
                        { value: 'todos', label: 'Todos' },
                    ]}
                    activeFilter={filters.estado}
                    onFilterChange={handleFilter}
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar cliente, operación o concepto..."
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    paginated={vouchers}
                    itemLabel="comprobantes"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={selection.allChecked}
                                        onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todos los comprobantes"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Cliente / Fecha</TableHead>
                                <TableHead>Concepto / Operación</TableHead>
                                <TableHead>Canal</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Monto</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filtered.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={8}
                                    icon={<FileCheck2 className="h-7 w-7" />}
                                    title="No hay comprobantes en esta vista"
                                    description="Cuando un cliente suba un voucher desde su portal aparecerá aquí."
                                />
                            ) : (
                                filtered.map((v, index) => {
                                    const checked = selection.selectedIds.includes(v.id);
                                    return (
                                        <TableRow key={v.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => selection.toggleRow(v.id)}
                                                    aria-label={`Seleccionar comprobante ${v.id}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index, vouchers.from)}
                                            </TableCell>
                                            <TableCell>
                                                <Link
                                                    href={`/clientes/${v.cliente_id}`}
                                                    className="font-semibold text-zinc-900 hover:underline"
                                                >
                                                    {v.cliente_nombre}
                                                </Link>
                                                <p className="text-xs text-zinc-500 tabular-nums">{v.created_at ?? '-'}</p>
                                            </TableCell>
                                            <TableCell>
                                                <p className="font-medium text-zinc-800">{v.deuda_concepto}</p>
                                                <p className="text-xs text-zinc-500">
                                                    {v.numero_operacion ? `Op. ${v.numero_operacion}` : 'Sin código de operación'}
                                                </p>
                                                {v.motivo_rechazo && (
                                                    <p className="mt-0.5 text-xs text-red-600">Motivo: {v.motivo_rechazo}</p>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline">{v.canal}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge
                                                    variant={
                                                        v.estado === 'aprobado'
                                                            ? 'success'
                                                            : v.estado === 'rechazado'
                                                              ? 'destructive'
                                                              : 'warning'
                                                    }
                                                >
                                                    {v.estado === 'aprobado'
                                                        ? 'Aprobado'
                                                        : v.estado === 'rechazado'
                                                          ? 'Rechazado'
                                                          : 'Pendiente'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                {formatSoles(v.monto_cents)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    {v.archivo_url && (
                                                        <Button asChild size="sm" variant="outline">
                                                            <a href={v.archivo_url} target="_blank" rel="noreferrer">
                                                                <ExternalLink className="h-3.5 w-3.5" />
                                                                Archivo
                                                            </a>
                                                        </Button>
                                                    )}
                                                    {v.estado === 'pendiente' && (
                                                        <>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="accent"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/revision/vouchers/${v.id}/aprobar`,
                                                                        {},
                                                                        { preserveScroll: true }
                                                                    )
                                                                }
                                                            >
                                                                <CheckCircle2 className="h-3.5 w-3.5" />
                                                                Aprobar
                                                            </Button>
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() => setRejecting(v)}
                                                            >
                                                                <XCircle className="h-3.5 w-3.5 text-red-600" />
                                                                Rechazar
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

            <Dialog open={Boolean(rejecting)} onOpenChange={(open) => !open && setRejecting(null)}>
                <DialogContent>
                    <DialogHeader icon={<XCircle className="h-4 w-4 text-red-600" />} badge="Rechazo">
                        <DialogTitle>Rechazar comprobante</DialogTitle>
                        <DialogDescription>
                            Indica el motivo del rechazo para dejar trazabilidad en la cuenta de{' '}
                            {rejecting?.cliente_nombre}.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleRechazar} noValidate>
                        <DialogBody>
                            <FormField
                                label="Motivo del rechazo"
                                htmlFor="voucher-rechazo"
                                required
                                error={rejectValidation.getError('motivo_rechazo', rejectForm.errors)}
                            >
                                <Textarea
                                    id="voucher-rechazo"
                                    rows={3}
                                    placeholder="Ej. El número de operación no coincide con el estado de cuenta."
                                    className={errorRing(rejectValidation.getError('motivo_rechazo', rejectForm.errors))}
                                    value={rejectForm.data.motivo_rechazo}
                                    onChange={(e) => {
                                        rejectForm.setData('motivo_rechazo', e.target.value);
                                        rejectValidation.validateField('motivo_rechazo', e.target.value);
                                    }}
                                />
                            </FormField>
                        </DialogBody>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setRejecting(null)}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="destructive" disabled={rejectForm.processing}>
                                Confirmar rechazo
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

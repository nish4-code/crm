import { Head, router, useForm } from '@inertiajs/react';
import { ArrowDownLeft, ArrowUpRight, Banknote, Lock, Plus, Trash2, Unlock } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { PortfolioNavBar } from '@/components/PortfolioNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { cashCategoryLabels } from '@/lib/labels';
import { formatSoles } from '@/lib/utils';

interface CashRegisterProps {
    openShift: {
        id: string;
        user: string;
        branch: string;
        opened_at: string;
        opening_amount_cents: number;
        cash_collected_cents: number;
        expenses_cents?: number;
        extra_income_cents?: number;
        expected_cash_cents: number;
        digital_reconciled_cents: number;
    } | null;
    movements?: Array<{
        id: string;
        type: string;
        category: string;
        amount_cents: number;
        description: string;
        receipt_reference: string | null;
        user: string;
        date: string | null;
    }>;
    history: Array<{
        id: string;
        user: string;
        branch: string;
        opened_at: string;
        closed_at: string | null;
        opening_amount_cents: number;
        expected_cash_cents: number;
        counted_cash_cents: number;
        difference_cents: number;
        digital_reconciled_cents: number;
        notes: string | null;
    }>;
}

export default function CashRegisterIndex({ openShift, history, movements = [] }: CashRegisterProps) {
    const [search, setSearch] = useState('');
    const [movOpen, setMovOpen] = useState(false);
    const openForm = useForm({ opening_amount_soles: '0.00' });
    const movForm = useForm({
        type: 'expense',
        category: 'operating_expense',
        amount_soles: '',
        description: '',
        receipt_reference: '',
    });

    const movValidation = useClientValidation<typeof movForm.data>({
        amount_soles: [v.required('Ingresa el monto del movimiento.'), v.money()],
        description: [v.required('Describe el motivo del movimiento.'), v.minLength(3)],
    });

    const handleStoreMov = (event: FormEvent) => {
        event.preventDefault();
        if (!movValidation.validate(movForm.data)) return;
        movForm.post('/cash-register/movements', {
            preserveScroll: true,
            onSuccess: () => {
                movForm.reset('amount_soles', 'description', 'receipt_reference');
                movValidation.clear();
                setMovOpen(false);
            },
        });
    };

    const filteredHistory = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return history;
        return history.filter(
            (t) =>
                t.user.toLowerCase().includes(term) ||
                t.branch.toLowerCase().includes(term) ||
                String(t.id).includes(term)
        );
    }, [history, search]);

    const selection = useTableSelection(filteredHistory.map((t) => t.id));
    const closeForm = useForm({
        counted_cash_soles: openShift
            ? (openShift.expected_cash_cents / 100).toFixed(2)
            : '0.00',
        notes: '',
    });

    const countedParsed = Math.round(Number(closeForm.data.counted_cash_soles.replace(',', '.')) * 100);
    const liveDiffCents = openShift && Number.isFinite(countedParsed)
        ? countedParsed - openShift.expected_cash_cents
        : 0;

    const handleOpen = (event: FormEvent) => {
        event.preventDefault();
        openForm.post('/cash-register/open', { preserveScroll: true });
    };

    const handleClose = (event: FormEvent) => {
        event.preventDefault();
        if (!openShift) return;
        closeForm.post(`/cash-register/${openShift.id}/close`, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Turnos y arqueo de caja"
            subtitle="Apertura de caja, egresos de caja chica, control de efectivo esperado y cuadre por turno"
            actions={
                <Dialog open={movOpen} onOpenChange={setMovOpen}>
                    <DialogTrigger asChild>
                        <Button variant="accent" size="sm">
                            <Plus className="h-4 w-4" />
                            Registrar movimiento
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader icon={<Banknote className="h-4 w-4" />} badge="Caja chica">
                            <DialogTitle>Registrar egreso o ingreso extra</DialogTitle>
                            <DialogDescription>
                                Los movimientos en efectivo impactan automáticamente el efectivo esperado del turno abierto.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleStoreMov} noValidate>
                            <DialogBody>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField label="Tipo">
                                        <Select
                                            value={movForm.data.type}
                                            onValueChange={(v) => movForm.setData('type', v)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="expense">Egreso / Gasto</SelectItem>
                                                <SelectItem value="extra_income">Ingreso extra</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                    <FormField label="Categoría">
                                        <Select
                                            value={movForm.data.category}
                                            onValueChange={(v) => movForm.setData('category', v)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="operating_expense">Gasto operativo</SelectItem>
                                                <SelectItem value="supplier">Pago a proveedor</SelectItem>
                                                <SelectItem value="refund">Devolución a cliente</SelectItem>
                                                <SelectItem value="bank_withdrawal">Depósito / Retiro a banco</SelectItem>
                                                <SelectItem value="other">Otro</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField
                                        label="Monto (S/)"
                                        htmlFor="mov-amount"
                                        required
                                        error={movValidation.getError('amount_soles', movForm.errors)}
                                    >
                                        <Input
                                            id="mov-amount"
                                            placeholder="35.00"
                                            className={errorRing(movValidation.getError('amount_soles', movForm.errors))}
                                            value={movForm.data.amount_soles}
                                            onChange={(e) => {
                                                movForm.setData('amount_soles', e.target.value);
                                                movValidation.validateField('amount_soles', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <FormField label="Referencia (opcional)" htmlFor="mov-ref" error={movForm.errors.receipt_reference}>
                                        <Input
                                            id="mov-ref"
                                            placeholder="Recibo o boleta"
                                            value={movForm.data.receipt_reference}
                                            onChange={(e) => movForm.setData('receipt_reference', e.target.value)}
                                        />
                                    </FormField>
                                </div>
                                <FormField
                                    label="Descripción"
                                    htmlFor="mov-desc"
                                    required
                                    error={movValidation.getError('description', movForm.errors)}
                                >
                                    <Input
                                        id="mov-desc"
                                        placeholder="Ej. Movilidad técnica zona norte"
                                        className={errorRing(movValidation.getError('description', movForm.errors))}
                                        value={movForm.data.description}
                                        onChange={(e) => {
                                            movForm.setData('description', e.target.value);
                                            movValidation.validateField('description', e.target.value);
                                        }}
                                    />
                                </FormField>
                            </DialogBody>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setMovOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="accent" disabled={movForm.processing}>
                                    Guardar movimiento
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            }
        >
            <Head title="Kobra · Caja y arqueo" />

            <PortfolioNavBar />

            <div className="space-y-5">
                {openShift ? (
                    <div className="grid gap-5 xl:grid-cols-12">
                        <Card className="border-emerald-200 bg-white xl:col-span-7">
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                        <Unlock className="h-4 w-4 text-emerald-600" />
                                        Turno abierto #{openShift.id.slice(-6).toUpperCase()} · {openShift.branch}
                                    </CardTitle>
                                    <Badge variant="success">En curso</Badge>
                                </div>
                                <CardDescription className="text-xs">
                                    Cajero: {openShift.user} · Apertura: {openShift.opened_at}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                <div>
                                    <p className="text-xs text-zinc-500">Saldo inicial</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                                        {formatSoles(openShift.opening_amount_cents)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Efectivo cobrado</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                                        {formatSoles(openShift.cash_collected_cents)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Egresos turno</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                                        {formatSoles(openShift.expenses_cents ?? 0)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Efectivo esperado</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                                        {formatSoles(openShift.expected_cash_cents)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Digital (Yape/Plin)</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                                        {formatSoles(openShift.digital_reconciled_cents)}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-zinc-200 bg-white xl:col-span-5">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                    <Lock className="h-4 w-4 text-zinc-700" />
                                    Cerrar turno y registrar arqueo
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleClose} className="space-y-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="cash-counted" className="text-xs">
                                            Efectivo contado físicamente (S/)
                                        </Label>
                                        <Input
                                            id="cash-counted"
                                            value={closeForm.data.counted_cash_soles}
                                            onChange={(e) =>
                                                closeForm.setData('counted_cash_soles', e.target.value)
                                            }
                                            required
                                        />
                                        <div
                                            className={`mt-1.5 flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium tabular-nums ${
                                                liveDiffCents === 0
                                                    ? 'bg-emerald-50 text-emerald-800'
                                                    : liveDiffCents < 0
                                                      ? 'bg-red-50 text-red-700'
                                                      : 'bg-amber-50 text-amber-800'
                                            }`}
                                        >
                                            <span>
                                                {liveDiffCents === 0
                                                    ? 'Cuadra exacto con el efectivo esperado'
                                                    : liveDiffCents < 0
                                                      ? 'Faltante en caja'
                                                      : 'Sobrante en caja'}
                                            </span>
                                            <span className="font-bold">{formatSoles(liveDiffCents)}</span>
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="cash-notes" className="text-xs">Observaciones</Label>
                                        <Textarea
                                            id="cash-notes"
                                            rows={2}
                                            value={closeForm.data.notes}
                                            onChange={(e) => closeForm.setData('notes', e.target.value)}
                                        />
                                    </div>
                                    <Button type="submit" variant="default" className="w-full" disabled={closeForm.processing}>
                                        Cerrar turno
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    </div>
                ) : (
                    <Card className="border-zinc-200 bg-white">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                <Banknote className="h-4 w-4 text-emerald-600" />
                                Abrir nuevo turno de caja
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Indica el fondo inicial en efectivo para comenzar el control del turno
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleOpen} className="flex flex-wrap items-end gap-3">
                                <div className="w-52 space-y-1">
                                    <Label htmlFor="cash-opening" className="text-xs">Monto inicial (S/)</Label>
                                    <Input
                                        id="cash-opening"
                                        value={openForm.data.opening_amount_soles}
                                        onChange={(e) => openForm.setData('opening_amount_soles', e.target.value)}
                                        required
                                    />
                                </div>
                                <Button type="submit" variant="accent" disabled={openForm.processing}>
                                    Abrir turno
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                )}

                <DataTableShell
                    title="Movimientos de caja chica"
                    description="Egresos operativos e ingresos extraordinarios registrados"
                    totalCount={movements.length}
                    itemLabel="movimientos"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Fecha / Usuario</TableHead>
                                <TableHead>Tipo / Categoría</TableHead>
                                <TableHead>Descripción</TableHead>
                                <TableHead className="text-right">Monto</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {movements.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={6}
                                    title="Sin movimientos de caja chica"
                                    description="Registra gastos operativos, retiros o ingresos extraordinarios."
                                />
                            ) : (
                                movements.map((m, idx) => (
                                    <TableRow key={m.id}>
                                        <TableCell className="text-xs tabular-nums text-zinc-400">
                                            {getRowNumber(idx)}
                                        </TableCell>
                                        <TableCell>
                                            <p className="text-xs tabular-nums text-zinc-700">{m.date ?? '-'}</p>
                                            <p className="text-xs text-zinc-500">{m.user}</p>
                                        </TableCell>
                                        <TableCell>
                                            <div className="space-y-1">
                                                <Badge variant={m.type === 'expense' ? 'destructive' : 'success'}>
                                                    {m.type === 'expense' ? (
                                                        <span className="inline-flex items-center gap-1">
                                                            <ArrowUpRight className="h-3 w-3" /> Egreso
                                                        </span>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1">
                                                            <ArrowDownLeft className="h-3 w-3" /> Ingreso
                                                        </span>
                                                    )}
                                                </Badge>
                                                <p className="text-[11px] text-zinc-500">
                                                    {cashCategoryLabels[m.category] ?? m.category}
                                                </p>
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <p className="font-medium text-zinc-900">{m.description}</p>
                                            {m.receipt_reference && (
                                                <p className="text-xs text-zinc-500">Ref. {m.receipt_reference}</p>
                                            )}
                                        </TableCell>
                                        <TableCell
                                            className={`text-right font-bold tabular-nums ${
                                                m.type === 'expense' ? 'text-red-600' : 'text-emerald-700'
                                            }`}
                                        >
                                            {m.type === 'expense' ? '-' : '+'}
                                            {formatSoles(m.amount_cents)}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="h-8 w-8"
                                                onClick={() =>
                                                    router.delete(`/cash-register/movements/${m.id}`, { preserveScroll: true })
                                                }
                                                aria-label="Eliminar movimiento"
                                            >
                                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>

                <DataTableShell
                    title="Historial de cierres y arqueos"
                    description="Resumen de turnos cerrados, diferencias de efectivo y cobranza digital"
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar por cajero, sucursal o turno..."
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    totalCount={filteredHistory.length}
                    itemLabel="cierres"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={selection.allChecked}
                                        onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todos los cierres"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Turno / Cajero</TableHead>
                                <TableHead>Cierre</TableHead>
                                <TableHead className="text-right">Esperado</TableHead>
                                <TableHead className="text-right">Contado</TableHead>
                                <TableHead className="text-right">Diferencia</TableHead>
                                <TableHead className="text-right">Digital</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredHistory.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={8}
                                    icon={<Banknote className="h-7 w-7" />}
                                    title="Aún no hay cierres de turno registrados"
                                    description="Cuando cierres un turno de caja su arqueo aparecerá aquí."
                                />
                            ) : (
                                filteredHistory.map((t, index) => {
                                    const checked = selection.selectedIds.includes(t.id);
                                    return (
                                        <TableRow key={t.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => selection.toggleRow(t.id)}
                                                    aria-label={`Seleccionar turno ${t.id}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index)}
                                            </TableCell>
                                            <TableCell>
                                                <p className="font-semibold text-zinc-900">
                                                    #{t.id.slice(-6).toUpperCase()} · {t.user}
                                                </p>
                                                <p className="text-xs text-zinc-500">{t.branch}</p>
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-500">
                                                {t.closed_at ?? '-'}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                {formatSoles(t.expected_cash_cents)}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums">
                                                {formatSoles(t.counted_cash_cents)}
                                            </TableCell>
                                            <TableCell className="text-right tabular-nums">
                                                <Badge
                                                    variant={
                                                        t.difference_cents === 0
                                                            ? 'success'
                                                            : t.difference_cents < 0
                                                              ? 'destructive'
                                                              : 'warning'
                                                    }
                                                >
                                                    {formatSoles(t.difference_cents)}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                                                {formatSoles(t.digital_reconciled_cents)}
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

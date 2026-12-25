import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, Ban, Banknote, Layers, Percent, Printer, Send, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatChannelLabel, formatEventLabel } from '@/lib/labels';
import { formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';

interface DebtShowProps {
    debt: {
        id: string;
        concept: string;
        amount_cents: number;
        paid_amount_cents: number;
        pending_balance_cents: number;
        due_date: string;
        is_overdue: boolean;
        status: string;
        paid_at: string | null;
        plan_name: string | null;
    };
    client: {
        id: string;
        full_name: string;
        document_number: string | null;
        phone: string | null;
        credit_balance_cents: number;
        portal_url: string | null;
    };
    applications: Array<{
        id: string;
        applied_amount_cents: number;
        type: string;
        notes: string | null;
        payer: string;
        provider: string;
        user: string;
        created_at: string | null;
    }>;
    auditLogs: Array<{
        id: string;
        event: string;
        user: string;
        metadata: Record<string, unknown> | null;
        created_at: string | null;
    }>;
    notifications: Array<{
        id: string;
        channel: string;
        destination: string;
        message: string;
        status: string;
        sent_at: string | null;
    }>;
    adjustments?: Array<{
        id: string;
        type: string;
        amount_cents: number;
        reason: string;
        user: string;
        created_at: string | null;
    }>;
    promises?: Array<{
        id: string;
        promised_amount_cents: number;
        due_date: string;
        status: string;
        notes: string | null;
        user: string;
    }>;
}

const applicationTypeLabels: Record<string, string> = {
    automatic: 'Automática',
    manual: 'Manual',
    partial: 'Parcial',
    credit_balance: 'Saldo a favor',
    reversal: 'Reversión',
};

export default function DebtsShow({
    debt,
    client,
    applications,
    auditLogs,
    notifications,
}: DebtShowProps) {
    const [adjustmentOpen, setAdjustmentOpen] = useState(false);
    const [splitOpen, setSplitOpen] = useState(false);

    const adjustmentForm = useForm({
        type: 'discount',
        amount_soles: '',
        reason: '',
    });

    const splitForm = useForm({
        installments: '3',
        first_due_date: todayLimaIso(),
        frequency: 'monthly',
    });

    const adjustmentValidation = useClientValidation<typeof adjustmentForm.data>({
        amount_soles: [v.required('Ingresa el monto del ajuste.'), v.money()],
        reason: [v.required('Indica el motivo del ajuste.'), v.minLength(4)],
    });

    const splitValidation = useClientValidation<typeof splitForm.data>({
        installments: [v.required('Indica la cantidad de cuotas.'), v.integerRange(2, 12)],
        first_due_date: [v.required('Selecciona la fecha de la primera cuota.'), v.date()],
    });

    const handleAdjustment = (event: FormEvent) => {
        event.preventDefault();
        if (!adjustmentValidation.validate(adjustmentForm.data)) return;
        adjustmentForm.post(`/debts/${debt.id}/adjustments`, {
            preserveScroll: true,
            onSuccess: () => {
                adjustmentForm.reset('amount_soles', 'reason');
                adjustmentValidation.clear();
                setAdjustmentOpen(false);
            },
        });
    };

    const handleSplit = (event: FormEvent) => {
        event.preventDefault();
        if (!splitValidation.validate(splitForm.data)) return;
        splitForm.post(`/debts/${debt.id}/split`, {
            preserveScroll: true,
            onSuccess: () => {
                splitValidation.clear();
                setSplitOpen(false);
            },
        });
    };

    const isOpen =
        debt.status === 'pending' ||
        debt.status === 'partially_paid' ||
        debt.status === 'under_review';

    const pct = Math.min(100, Math.round((debt.paid_amount_cents / Math.max(1, debt.amount_cents)) * 100));

    const payForm = useForm({
        amount_soles: ((debt.pending_balance_cents > 0 ? debt.pending_balance_cents : debt.amount_cents) / 100).toFixed(2),
        method: 'cash',
        note: '',
    });

    const editForm = useForm({
        concept: debt.concept,
        due_date: debt.due_date,
    });

    const handlePay = (event: FormEvent) => {
        event.preventDefault();
        payForm.post(`/debts/${debt.id}/manual-payment`, { preserveScroll: true });
    };

    const handleUpdate = (event: FormEvent) => {
        event.preventDefault();
        editForm.put(`/debts/${debt.id}`, { preserveScroll: true });
    };

    const baseBalanceCents = debt.pending_balance_cents > 0 ? debt.pending_balance_cents : debt.amount_cents;
    const adjParsed = Math.round(Number(adjustmentForm.data.amount_soles.replace(',', '.')) * 100);
    const adjCents = Number.isFinite(adjParsed) && adjParsed > 0 ? adjParsed : 0;
    const previewNewBalance =
        adjustmentForm.data.type === 'late_fee'
            ? baseBalanceCents + adjCents
            : Math.max(0, baseBalanceCents - adjCents);

    const splitCount = Math.max(2, Math.min(12, Number(splitForm.data.installments) || 2));
    const perInstallmentCents = Math.floor(baseBalanceCents / splitCount);

    return (
        <AppLayout
            title={debt.concept}
            subtitle={`${client.full_name} · Vence el ${formatFechaCorta(debt.due_date)}`}
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <Link href="/debts">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Cartera
                        </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                        <a href={`/debts/${debt.id}/receipt`} target="_blank" rel="noreferrer">
                            <Printer className="h-3.5 w-3.5 text-emerald-600" />
                            Recibo PDF
                        </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                        <Link href={`/clients/${client.id}`}>
                            <User className="h-3.5 w-3.5" />
                            Ficha del cliente
                        </Link>
                    </Button>
                    {isOpen && (
                        <>
                            <Dialog open={adjustmentOpen} onOpenChange={setAdjustmentOpen}>
                                <DialogTrigger asChild>
                                    <Button type="button" variant="outline" size="sm">
                                        <Percent className="h-3.5 w-3.5" />
                                        Ajustar monto
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader icon={<Percent className="h-4 w-4" />} badge="Ajuste">
                                        <DialogTitle>Aplicar descuento o mora</DialogTitle>
                                        <DialogDescription>
                                            Modifica el saldo pendiente de esta cuota dejando registro en el historial.
                                        </DialogDescription>
                                    </DialogHeader>
                                    <form onSubmit={handleAdjustment} noValidate>
                                        <DialogBody>
                                            <div className="grid gap-3 sm:grid-cols-2">
                                                <FormField label="Tipo de ajuste">
                                                    <Select
                                                        value={adjustmentForm.data.type}
                                                        onValueChange={(v) => adjustmentForm.setData('type', v)}
                                                    >
                                                        <SelectTrigger>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="discount">Descuento pronto pago</SelectItem>
                                                            <SelectItem value="waiver">Condonación</SelectItem>
                                                            <SelectItem value="late_fee">Recargo por mora</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </FormField>
                                                <FormField
                                                    label="Monto (S/)"
                                                    htmlFor="adj-amount"
                                                    required
                                                    error={adjustmentValidation.getError('amount_soles', adjustmentForm.errors)}
                                                >
                                                    <Input
                                                        id="adj-amount"
                                                        placeholder="10.00"
                                                        className={errorRing(adjustmentValidation.getError('amount_soles', adjustmentForm.errors))}
                                                        value={adjustmentForm.data.amount_soles}
                                                        onChange={(e) => {
                                                            adjustmentForm.setData('amount_soles', e.target.value);
                                                            adjustmentValidation.validateField('amount_soles', e.target.value);
                                                        }}
                                                    />
                                                </FormField>
                                            </div>
                                            <FormField
                                                label="Motivo"
                                                htmlFor="adj-reason"
                                                required
                                                error={adjustmentValidation.getError('reason', adjustmentForm.errors)}
                                            >
                                                <Input
                                                    id="adj-reason"
                                                    placeholder="Ej. Descuento por pago anticipado o recargo por atraso"
                                                    className={errorRing(adjustmentValidation.getError('reason', adjustmentForm.errors))}
                                                    value={adjustmentForm.data.reason}
                                                    onChange={(e) => {
                                                        adjustmentForm.setData('reason', e.target.value);
                                                        adjustmentValidation.validateField('reason', e.target.value);
                                                    }}
                                                />
                                            </FormField>
                                            {adjCents > 0 && (
                                                <div className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs tabular-nums">
                                                    <span className="text-zinc-600">
                                                        Saldo actual: {formatSoles(baseBalanceCents)}
                                                    </span>
                                                    <span className="font-bold text-zinc-900">
                                                        Nuevo saldo: {formatSoles(previewNewBalance)}
                                                    </span>
                                                </div>
                                            )}
                                        </DialogBody>
                                        <DialogFooter>
                                            <Button type="button" variant="outline" onClick={() => setAdjustmentOpen(false)}>
                                                Cancelar
                                            </Button>
                                            <Button type="submit" variant="accent" disabled={adjustmentForm.processing}>
                                                Aplicar ajuste
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>

                            <Dialog open={splitOpen} onOpenChange={setSplitOpen}>
                                <DialogTrigger asChild>
                                    <Button type="button" variant="outline" size="sm">
                                        <Layers className="h-3.5 w-3.5" />
                                        Dividir en cuotas
                                    </Button>
                                </DialogTrigger>
                                <DialogContent>
                                    <DialogHeader icon={<Layers className="h-4 w-4" />} badge="Acuerdo de pago">
                                        <DialogTitle>Dividir saldo en cuotas</DialogTitle>
                                        <DialogDescription>
                                            Anula esta cuota y genera nuevas cuotas iguales por el saldo pendiente ({formatSoles(baseBalanceCents)}).
                                        </DialogDescription>
                                    </DialogHeader>
                                    <form onSubmit={handleSplit} noValidate>
                                        <DialogBody>
                                            <div className="grid gap-3 sm:grid-cols-3">
                                                <FormField
                                                    label="Cuotas (2-12)"
                                                    htmlFor="split-installments"
                                                    required
                                                    error={splitValidation.getError('installments', splitForm.errors)}
                                                >
                                                    <Input
                                                        id="split-installments"
                                                        type="number"
                                                        min={2}
                                                        max={12}
                                                        className={errorRing(splitValidation.getError('installments', splitForm.errors))}
                                                        value={splitForm.data.installments}
                                                        onChange={(e) => {
                                                            splitForm.setData('installments', e.target.value);
                                                            splitValidation.validateField('installments', e.target.value);
                                                        }}
                                                    />
                                                </FormField>
                                                <FormField label="Frecuencia">
                                                    <Select
                                                        value={splitForm.data.frequency}
                                                        onValueChange={(v) => splitForm.setData('frequency', v)}
                                                    >
                                                        <SelectTrigger>
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="weekly">Semanal</SelectItem>
                                                            <SelectItem value="biweekly">Quincenal</SelectItem>
                                                            <SelectItem value="monthly">Mensual</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </FormField>
                                                <FormField
                                                    label="Primera cuota"
                                                    htmlFor="split-date"
                                                    required
                                                    error={splitValidation.getError('first_due_date', splitForm.errors)}
                                                >
                                                    <Input
                                                        id="split-date"
                                                        type="date"
                                                        className={errorRing(splitValidation.getError('first_due_date', splitForm.errors))}
                                                        value={splitForm.data.first_due_date}
                                                        onChange={(e) => {
                                                            splitForm.setData('first_due_date', e.target.value);
                                                            splitValidation.validateField('first_due_date', e.target.value);
                                                        }}
                                                    />
                                                </FormField>
                                            </div>
                                            <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-xs text-zinc-700 tabular-nums">
                                                Se crearán <span className="font-semibold text-zinc-900">{splitCount} cuotas</span> de aprox.{' '}
                                                <span className="font-semibold text-zinc-900">{formatSoles(perInstallmentCents)}</span> a partir del{' '}
                                                <span className="font-semibold text-zinc-900">{formatFechaCorta(splitForm.data.first_due_date)}</span>.
                                            </div>
                                        </DialogBody>
                                        <DialogFooter>
                                            <Button type="button" variant="outline" onClick={() => setSplitOpen(false)}>
                                                Cancelar
                                            </Button>
                                            <Button type="submit" variant="accent" disabled={splitForm.processing}>
                                                Dividir en cuotas
                                            </Button>
                                        </DialogFooter>
                                    </form>
                                </DialogContent>
                            </Dialog>

                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    router.post(`/collections/debts/${debt.id}/reminder`, { channel: 'whatsapp' }, { preserveScroll: true })
                                }
                            >
                                <Send className="h-3.5 w-3.5 text-zinc-700" />
                                Recordatorio
                            </Button>
                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => router.patch(`/debts/${debt.id}/cancel`, {}, { preserveScroll: true })}
                            >
                                <Ban className="h-3.5 w-3.5" />
                                Anular
                            </Button>
                        </>
                    )}
                </div>
            }
        >
            <Head title={`Kobra · ${debt.concept}`} />

            <div className="space-y-5">
                <Card className="border-slate-200 bg-white">
                    <CardContent className="grid gap-6 p-5 lg:grid-cols-12 lg:items-center">
                        <div className="space-y-2 lg:col-span-6">
                            <div className="flex items-center gap-2">
                                <Badge
                                    variant={
                                        debt.status === 'paid'
                                            ? 'success'
                                            : debt.status === 'cancelled'
                                              ? 'outline'
                                              : debt.status === 'partially_paid'
                                                ? 'accent'
                                                : debt.is_overdue
                                                  ? 'destructive'
                                                  : 'default'
                                    }
                                >
                                    {debt.status === 'paid'
                                        ? 'Pagada'
                                        : debt.status === 'cancelled'
                                          ? 'Anulada'
                                          : debt.status === 'partially_paid'
                                            ? 'Parcialmente pagada'
                                            : debt.is_overdue
                                              ? 'Vencida'
                                              : 'Pendiente'}
                                </Badge>
                                {debt.plan_name && <Badge variant="outline">{debt.plan_name}</Badge>}
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                            </div>
                            <p className="text-xs text-slate-500 tabular-nums">
                                {pct}% cubierto · Pagado {formatSoles(debt.paid_amount_cents)} de{' '}
                                {formatSoles(debt.amount_cents)}
                            </p>
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 lg:col-span-6">
                            <div>
                                <p className="text-xs text-slate-500">Monto original</p>
                                <p className="text-lg font-bold tabular-nums text-slate-900">
                                    {formatSoles(debt.amount_cents)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Pagado</p>
                                <p className="text-lg font-bold tabular-nums text-emerald-700">
                                    {formatSoles(debt.paid_amount_cents)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Saldo pendiente</p>
                                <p className="text-lg font-bold tabular-nums text-blue-700">
                                    {formatSoles(debt.pending_balance_cents)}
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <div className="grid gap-5 xl:grid-cols-12">
                    <div className="space-y-5 xl:col-span-5">
                        {isOpen && (
                            <Card className="border-slate-200 bg-white">
                                <CardHeader className="pb-3">
                                    <CardTitle className="text-sm font-bold text-slate-900">
                                        Registrar pago o abono en caja
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Registra cobros en efectivo, transferencia o aplicando saldo a favor
                                    </CardDescription>
                                </CardHeader>
                                <CardContent>
                                    <form onSubmit={handlePay} className="space-y-3">
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="space-y-1">
                                                <Label htmlFor="det-amount" className="text-xs">Monto (S/)</Label>
                                                <Input
                                                    id="det-amount"
                                                    value={payForm.data.amount_soles}
                                                    onChange={(e) => payForm.setData('amount_soles', e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-xs">Método</Label>
                                                <Select
                                                    value={payForm.data.method}
                                                    onValueChange={(v) => payForm.setData('method', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="cash">Efectivo en caja</SelectItem>
                                                        <SelectItem value="transfer">Transferencia bancaria</SelectItem>
                                                        <SelectItem value="yape_manual">Yape manual</SelectItem>
                                                        <SelectItem value="plin_manual">Plin manual</SelectItem>
                                                        {client.credit_balance_cents > 0 && (
                                                            <SelectItem value="credit_balance">
                                                                Saldo a favor ({formatSoles(client.credit_balance_cents)})
                                                            </SelectItem>
                                                        )}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor="det-note" className="text-xs">Referencia / nota</Label>
                                            <Input
                                                id="det-note"
                                                placeholder="Ej. Operación 004128"
                                                value={payForm.data.note}
                                                onChange={(e) => payForm.setData('note', e.target.value)}
                                            />
                                        </div>
                                        <Button type="submit" variant="accent" className="w-full" disabled={payForm.processing}>
                                            <Banknote className="h-4 w-4" />
                                            Registrar cobro
                                        </Button>
                                    </form>
                                </CardContent>
                            </Card>
                        )}

                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Editar datos de la cuota
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleUpdate} className="space-y-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-concept" className="text-xs">Concepto</Label>
                                        <Input
                                            id="edit-concept"
                                            value={editForm.data.concept}
                                            onChange={(e) => editForm.setData('concept', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-due" className="text-xs">Fecha de vencimiento</Label>
                                        <Input
                                            id="edit-due"
                                            type="date"
                                            value={editForm.data.due_date}
                                            onChange={(e) => editForm.setData('due_date', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <Button type="submit" size="sm" variant="outline" disabled={editForm.processing}>
                                        Actualizar cuota
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="space-y-5 xl:col-span-7">
                        <Card className="overflow-hidden border-slate-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Pagos aplicados ({applications.length})
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Abonos y pagos conciliados contra esta cuota
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Fecha</TableHead>
                                            <TableHead>Origen / Pagador</TableHead>
                                            <TableHead>Tipo</TableHead>
                                            <TableHead className="text-right">Monto</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {applications.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="py-6 text-center text-xs text-slate-500">
                                                    Sin aplicaciones registradas en libro mayor.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            applications.map((ap) => (
                                                <TableRow key={ap.id}>
                                                    <TableCell className="text-xs tabular-nums text-slate-500">
                                                        {ap.created_at ?? '-'}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-medium text-slate-900">{ap.payer}</p>
                                                        <p className="text-xs text-slate-500">{ap.notes ?? ap.user}</p>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={ap.type === 'reversal' ? 'destructive' : 'success'}>
                                                            {applicationTypeLabels[ap.type] ?? ap.type}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums">
                                                        {formatSoles(ap.applied_amount_cents)}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Historial y avisos ({auditLogs.length + notifications.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="divide-y divide-slate-100 py-0 text-xs">
                                {auditLogs.length === 0 && notifications.length === 0 ? (
                                    <p className="py-5 text-slate-500">Sin movimientos adicionales registrados.</p>
                                ) : (
                                    <>
                                        {auditLogs.map((ev) => (
                                            <div key={`aud-${ev.id}`} className="flex items-center justify-between py-2.5">
                                                <div>
                                                    <p className="font-semibold text-slate-800">{formatEventLabel(ev.event)}</p>
                                                    <p className="text-slate-500">Por {ev.user}</p>
                                                </div>
                                                <span className="tabular-nums text-slate-400">{ev.created_at}</span>
                                            </div>
                                        ))}
                                        {notifications.map((n) => (
                                            <div key={`not-${n.id}`} className="flex items-center justify-between py-2.5">
                                                <div className="min-w-0 pr-3">
                                                    <p className="font-semibold text-slate-800">
                                                        Recordatorio por {formatChannelLabel(n.channel)}
                                                    </p>
                                                    <p className="truncate text-slate-500">{n.message}</p>
                                                </div>
                                                <span className="shrink-0 tabular-nums text-slate-400">{n.sent_at}</span>
                                            </div>
                                        ))}
                                    </>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

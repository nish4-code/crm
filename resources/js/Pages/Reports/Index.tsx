import { Head, Link, router } from '@inertiajs/react';
import { Download, Eye, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatFechaCorta, formatProveedorLabel, formatSoles } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface ReportsProps {
    filters: {
        from: string;
        to: string;
        account_id: string | null;
        payment_status: string;
    };
    summary: {
        collected_cents: number;
        in_review_cents: number;
        ignored_cents: number;
        pending_cents: number;
        overdue_cents: number;
        payments_total_count: number;
        reconciled_payments_count: number;
        auto_payments_count: number;
        manual_payments_count: number;
        review_payments_count: number;
        debts_total_count: number;
        debts_pending_count: number;
        debts_overdue_count: number;
        collection_rate: number;
    };
    byAccount: Array<{
        id: string;
        name: string;
        provider: string;
        collected_cents: number;
        quantity: number;
    }>;
    accounts: Array<{
        id: string;
        name: string;
        provider: string;
    }>;
    payments: PaginatedData<{
        id: string;
        payment_date: string;
        payer_raw: string;
        client_name: string;
        client_document: string;
        concept: string;
        provider: string;
        account_name: string;
        amount_cents: number;
        status: string;
        review_reason: string;
    }>;
    debts: PaginatedData<{
        id: string;
        client_name: string;
        client_document: string;
        client_phone: string;
        concept: string;
        due_date: string;
        days_overdue: number;
        status: string;
        amount_cents: number;
    }>;
    dailyClosing: {
        date: string;
        total_cents: number;
        operations_count: number;
        lines: Array<{
            channel: string;
            source: string;
            quantity: number;
            total_cents: number;
        }>;
    };
    aging?: {
        total_cents: number;
        buckets: Array<{
            key: string;
            label: string;
            count: number;
            total_cents: number;
        }>;
    };
    forecast30d?: {
        from: string;
        to: string;
        upcoming_debts_cents: number;
        upcoming_debts_count: number;
        upcoming_subscriptions_cents: number;
        upcoming_subscriptions_count: number;
        projected_total_cents: number;
    };
}

function toLocalIso(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export default function ReportsIndex({
    filters,
    summary,
    byAccount,
    accounts,
    payments,
    debts,
    dailyClosing,
    aging,
    forecast30d,
}: ReportsProps) {
    const [from, setFrom] = useState(filters.from);
    const [to, setTo] = useState(filters.to);
    const [accountId, setAccountId] = useState(filters.account_id ? String(filters.account_id) : 'all');
    const [paymentStatus, setPaymentStatus] = useState(filters.payment_status);
    const [searchPayments, setSearchPayments] = useState('');
    const [searchDebts, setSearchDebts] = useState('');

    const filteredPayments = useMemo(() => {
        const term = searchPayments.trim().toLowerCase();
        if (!term) return payments.data;
        return payments.data.filter(
            (p) =>
                p.payer_raw.toLowerCase().includes(term) ||
                p.client_name.toLowerCase().includes(term) ||
                p.account_name.toLowerCase().includes(term) ||
                p.concept.toLowerCase().includes(term)
        );
    }, [payments.data, searchPayments]);

    const filteredDebts = useMemo(() => {
        const term = searchDebts.trim().toLowerCase();
        if (!term) return debts.data;
        return debts.data.filter(
            (d) =>
                d.client_name.toLowerCase().includes(term) ||
                d.client_document.toLowerCase().includes(term) ||
                d.concept.toLowerCase().includes(term)
        );
    }, [debts.data, searchDebts]);

    const paymentsSelection = useTableSelection(filteredPayments.map((p) => p.id));
    const debtsSelection = useTableSelection(filteredDebts.map((d) => d.id));
    const accountsSelection = useTableSelection(byAccount.map((c) => c.id));
    const closingSelection = useTableSelection(dailyClosing.lines.map((_, idx) => idx));

    const applyFilters = (nextFrom: string, nextTo: string, nextAccount = accountId, nextStatus = paymentStatus) => {
        router.get(
            '/reports',
            {
                from: nextFrom,
                to: nextTo,
                account_id: nextAccount,
                payment_status: nextStatus,
            },
            { preserveState: true, replace: true }
        );
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        applyFilters(from, to);
    };

    const applyPreset = (preset: 'today' | '7days' | 'month' | 'prev_month') => {
        const now = new Date();
        let start = new Date(now);
        let end = new Date(now);

        if (preset === '7days') {
            start.setDate(now.getDate() - 6);
        } else if (preset === 'month') {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
        } else if (preset === 'prev_month') {
            start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            end = new Date(now.getFullYear(), now.getMonth(), 0);
        }

        const nextFrom = toLocalIso(start);
        const nextTo = toLocalIso(end);
        setFrom(nextFrom);
        setTo(nextTo);
        applyFilters(nextFrom, nextTo);
    };

    const collectionsQuery = new URLSearchParams({
        from,
        to,
        account_id: accountId,
        payment_status: paymentStatus,
    }).toString();

    const debtsQuery = new URLSearchParams({
        from,
        to,
    }).toString();

    return (
        <AppLayout
            title="Reportes"
            subtitle="Reportes financieros y exportación en Excel generados en el servidor"
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <a href={`/reports/export/debts?${debtsQuery}`}>
                            <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-700" />
                            Excel deudas
                        </a>
                    </Button>
                    <Button asChild variant="accent" size="sm">
                        <a href={`/reports/export/collections?${collectionsQuery}`}>
                            <Download className="h-3.5 w-3.5" />
                            Excel cobranzas
                        </a>
                    </Button>
                </div>
            }
        >
            <Head title="Reportes" />

            <div className="space-y-5">
                <Card>
                    <CardContent className="space-y-4 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-neutral-500">Período rápido:</span>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('today')}>
                                Hoy
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('7days')}>
                                Últimos 7 días
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('month')}>
                                Este mes
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('prev_month')}>
                                Mes anterior
                            </Button>
                        </div>

                        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
                            <div className="space-y-1">
                                <Label htmlFor="rep-from" className="text-xs">Desde</Label>
                                <Input
                                    id="rep-from"
                                    type="date"
                                    value={from}
                                    onChange={(e) => setFrom(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="rep-to" className="text-xs">Hasta</Label>
                                <Input
                                    id="rep-to"
                                    type="date"
                                    value={to}
                                    onChange={(e) => setTo(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Cuenta receptora</Label>
                                <Select value={accountId} onValueChange={setAccountId}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Todas las cuentas</SelectItem>
                                        {accounts.map((account) => (
                                            <SelectItem key={account.id} value={String(account.id)}>
                                                {account.name} ({formatProveedorLabel(account.provider)})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Estado de pago</Label>
                                <Select value={paymentStatus} onValueChange={setPaymentStatus}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">Todos los estados</SelectItem>
                                        <SelectItem value="auto_reconciled">Auto conciliado</SelectItem>
                                        <SelectItem value="assigned">Asignado manual</SelectItem>
                                        <SelectItem value="in_review">En revisión</SelectItem>
                                        <SelectItem value="ignored">Ignorado</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <Button type="submit" variant="default" className="h-10">
                                Aplicar filtros
                            </Button>
                        </form>
                    </CardContent>
                </Card>

                <section className="grid grid-cols-1 divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200/90 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                    <div className="p-5">
                        <p className="text-xs font-medium text-neutral-500">Total cobrado</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-neutral-900">
                            {formatSoles(summary.collected_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {summary.reconciled_payments_count} conciliados ({summary.auto_payments_count} auto)
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 sm:border-t-0 sm:border-l lg:border-l-0">
                        <p className="text-xs font-medium text-neutral-500">Deudas pendientes</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-neutral-900">
                            {formatSoles(summary.pending_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {summary.debts_pending_count} cuotas en el período
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 lg:border-t-0">
                        <p className="text-xs font-medium text-neutral-500">Cartera vencida</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-red-600">
                            {formatSoles(summary.overdue_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {summary.debts_overdue_count} cuotas vencidas
                        </p>
                    </div>

                    <div className="border-t border-zinc-200/80 p-5 sm:border-l lg:border-t-0 lg:border-l-0">
                        <p className="text-xs font-medium text-zinc-500">Tasa de recaudación</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-900">
                            {summary.collection_rate}%
                        </p>
                        <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                            En revisión: {formatSoles(summary.in_review_cents)}
                        </p>
                    </div>
                </section>

                <Tabs defaultValue="collections">
                    <TabsList>
                        <TabsTrigger value="collections" className="tabular-nums">
                            Cobranzas ({payments.total})
                        </TabsTrigger>
                        <TabsTrigger value="debts" className="tabular-nums">
                            Deudas y morosidad ({debts.total})
                        </TabsTrigger>
                        <TabsTrigger value="accounts" className="tabular-nums">
                            Por cuenta ({byAccount.length})
                        </TabsTrigger>
                        <TabsTrigger value="closing" className="tabular-nums">
                            Cierre de caja ({dailyClosing.date})
                        </TabsTrigger>
                        <TabsTrigger value="aging" className="tabular-nums">
                            Antigüedad y proyección
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="collections">
                        <DataTableShell
                            searchValue={searchPayments}
                            onSearchChange={setSearchPayments}
                            searchPlaceholder="Filtrar pagador, cliente o cuenta..."
                            selectedCount={paymentsSelection.selectedIds.length}
                            onClearSelection={paymentsSelection.clearSelection}
                            paginated={payments}
                            itemLabel="pagos"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={paymentsSelection.allChecked}
                                                onCheckedChange={(c) => paymentsSelection.toggleAll(Boolean(c))}
                                                aria-label="Seleccionar todos los pagos"
                                            />
                                        </TableHead>
                                        <TableHead className="w-12">#</TableHead>
                                        <TableHead>Fecha</TableHead>
                                        <TableHead>Pagador / Cliente</TableHead>
                                        <TableHead>Cuenta</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead className="text-right">Monto</TableHead>
                                        <TableHead className="text-right">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredPayments.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={8}
                                            title="No hay pagos en el rango seleccionado"
                                            description="Ajusta las fechas o el estado de pago para ver resultados."
                                        />
                                    ) : (
                                        filteredPayments.map((payment, index) => {
                                            const checked = paymentsSelection.selectedIds.includes(payment.id);
                                            return (
                                                <TableRow key={payment.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                    <TableCell>
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={() => paymentsSelection.toggleRow(payment.id)}
                                                            aria-label={`Seleccionar pago ${payment.id}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(index, payments.from)}
                                                    </TableCell>
                                                    <TableCell className="text-xs text-zinc-500 tabular-nums">
                                                        {payment.payment_date}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-medium text-zinc-900">{payment.payer_raw}</p>
                                                        <p className="text-xs text-zinc-500">
                                                            {payment.client_name !== '-'
                                                                ? `${payment.client_name} · ${payment.concept}`
                                                                : 'Sin asignar'}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell>
                                                        <div className="flex items-center gap-1.5">
                                                            <span className="text-xs text-zinc-700">{payment.account_name}</span>
                                                            <Badge variant="outline">
                                                                {formatProveedorLabel(payment.provider)}
                                                            </Badge>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant={
                                                                payment.status === 'auto_reconciled' || payment.status === 'assigned'
                                                                    ? 'success'
                                                                    : payment.status === 'ignored'
                                                                      ? 'default'
                                                                      : 'warning'
                                                            }
                                                        >
                                                            {payment.status === 'auto_reconciled'
                                                                ? 'Automático'
                                                                : payment.status === 'assigned'
                                                                  ? 'Asignado'
                                                                  : payment.status === 'ignored'
                                                                    ? 'Ignorado'
                                                                    : 'En revisión'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                        {formatSoles(payment.amount_cents)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button asChild size="sm" variant="outline">
                                                            <Link href="/reconciliation">
                                                                <Eye className="h-3.5 w-3.5 text-zinc-700" />
                                                                {payment.status === 'in_review' ? 'Conciliar' : 'Ver'}
                                                            </Link>
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </DataTableShell>
                    </TabsContent>

                    <TabsContent value="debts">
                        <DataTableShell
                            searchValue={searchDebts}
                            onSearchChange={setSearchDebts}
                            searchPlaceholder="Filtrar cliente, DNI o concepto..."
                            selectedCount={debtsSelection.selectedIds.length}
                            onClearSelection={debtsSelection.clearSelection}
                            paginated={debts}
                            itemLabel="deudas"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={debtsSelection.allChecked}
                                                onCheckedChange={(c) => debtsSelection.toggleAll(Boolean(c))}
                                                aria-label="Seleccionar todas las deudas"
                                            />
                                        </TableHead>
                                        <TableHead className="w-12">#</TableHead>
                                        <TableHead>Cliente</TableHead>
                                        <TableHead>Concepto</TableHead>
                                        <TableHead>Vencimiento</TableHead>
                                        <TableHead>Atraso</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead className="text-right">Monto</TableHead>
                                        <TableHead className="text-right">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredDebts.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={9}
                                            title="No hay deudas con vencimiento en este período"
                                            description="Amplía el rango de fechas para consultar más cuotas."
                                        />
                                    ) : (
                                        filteredDebts.map((debt, index) => {
                                            const checked = debtsSelection.selectedIds.includes(debt.id);
                                            return (
                                                <TableRow key={debt.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                    <TableCell>
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={() => debtsSelection.toggleRow(debt.id)}
                                                            aria-label={`Seleccionar deuda ${debt.id}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(index, debts.from)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-medium text-zinc-900">{debt.client_name}</p>
                                                        <p className="text-xs text-zinc-500 tabular-nums">
                                                            {debt.client_document !== '-' ? `DNI ${debt.client_document}` : 'Sin DNI'}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell>{debt.concept}</TableCell>
                                                    <TableCell className="text-xs text-zinc-600 tabular-nums">
                                                        {formatFechaCorta(debt.due_date)}
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums">
                                                        {debt.days_overdue > 0 ? (
                                                            <span className="font-semibold text-red-600">
                                                                {debt.days_overdue} días
                                                            </span>
                                                        ) : (
                                                            <span className="text-zinc-400">Al día</span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant={
                                                                debt.status === 'paid'
                                                                    ? 'success'
                                                                    : debt.days_overdue > 0
                                                                      ? 'destructive'
                                                                      : debt.status === 'under_review'
                                                                        ? 'warning'
                                                                        : 'default'
                                                            }
                                                        >
                                                            {debt.status === 'paid'
                                                                ? 'Pagada'
                                                                : debt.days_overdue > 0
                                                                  ? 'Vencida'
                                                                  : debt.status === 'under_review'
                                                                    ? 'En verificación'
                                                                    : 'Pendiente'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                        {formatSoles(debt.amount_cents)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button asChild size="sm" variant="outline">
                                                            <Link href={`/debts/${debt.id}`}>
                                                                <Eye className="h-3.5 w-3.5 text-zinc-700" />
                                                                Gestionar
                                                            </Link>
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </DataTableShell>
                    </TabsContent>

                    <TabsContent value="accounts">
                        <DataTableShell
                            title="Totales por cuenta receptora"
                            description="Solo pagos conciliados en el rango de fechas seleccionado"
                            selectedCount={accountsSelection.selectedIds.length}
                            onClearSelection={accountsSelection.clearSelection}
                            totalCount={byAccount.length}
                            itemLabel="cuentas"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={accountsSelection.allChecked}
                                                onCheckedChange={(c) => accountsSelection.toggleAll(Boolean(c))}
                                                aria-label="Seleccionar todas las cuentas"
                                            />
                                        </TableHead>
                                        <TableHead className="w-12">#</TableHead>
                                        <TableHead>Cuenta</TableHead>
                                        <TableHead>Proveedor</TableHead>
                                        <TableHead className="text-right">Pagos</TableHead>
                                        <TableHead className="text-right">Total cobrado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {byAccount.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={6}
                                            title="Sin ingresos por cuenta en este período"
                                        />
                                    ) : (
                                        byAccount.map((account, index) => {
                                            const checked = accountsSelection.selectedIds.includes(account.id);
                                            return (
                                                <TableRow key={account.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                    <TableCell>
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={() => accountsSelection.toggleRow(account.id)}
                                                            aria-label={`Seleccionar cuenta ${account.name}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(index)}
                                                    </TableCell>
                                                    <TableCell className="font-medium text-zinc-900">
                                                        {account.name}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline">
                                                            {formatProveedorLabel(account.provider)}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums text-zinc-600">
                                                        {account.quantity}
                                                    </TableCell>
                                                    <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                        {formatSoles(account.collected_cents)}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </DataTableShell>
                    </TabsContent>

                    <TabsContent value="closing">
                        <DataTableShell
                            title={`Cierre de caja diario · ${dailyClosing.date}`}
                            description={`Total recaudado: ${formatSoles(dailyClosing.total_cents)} en ${dailyClosing.operations_count} operaciones (digital + caja manual)`}
                            toolbarRight={
                                <Button asChild size="sm" variant="accent">
                                    <a href={`/reports/export/daily-closing?date=${dailyClosing.date}`}>
                                        <Download className="h-3.5 w-3.5" />
                                        Descargar cierre (.xlsx)
                                    </a>
                                </Button>
                            }
                            selectedCount={closingSelection.selectedIds.length}
                            onClearSelection={closingSelection.clearSelection}
                            totalCount={dailyClosing.lines.length}
                            itemLabel="canales"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={closingSelection.allChecked}
                                                onCheckedChange={(c) => closingSelection.toggleAll(Boolean(c))}
                                                aria-label="Seleccionar todos los canales"
                                            />
                                        </TableHead>
                                        <TableHead className="w-12">#</TableHead>
                                        <TableHead>Canal / Método</TableHead>
                                        <TableHead>Origen</TableHead>
                                        <TableHead className="text-right">Operaciones</TableHead>
                                        <TableHead className="text-right">Total</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {dailyClosing.lines.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={6}
                                            title={`No hay ingresos registrados para el ${dailyClosing.date}`}
                                        />
                                    ) : (
                                        dailyClosing.lines.map((line, idx) => {
                                            const checked = closingSelection.selectedIds.includes(idx);
                                            return (
                                                <TableRow key={idx} className={checked ? 'bg-zinc-100/70' : ''}>
                                                    <TableCell>
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={() => closingSelection.toggleRow(idx)}
                                                            aria-label={`Seleccionar canal ${line.channel}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(idx)}
                                                    </TableCell>
                                                    <TableCell className="font-semibold text-zinc-900">
                                                        {line.channel}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline">{line.source}</Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums text-zinc-600">
                                                        {line.quantity}
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums text-emerald-700">
                                                        {formatSoles(line.total_cents)}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </DataTableShell>
                    </TabsContent>

                    <TabsContent value="aging" className="space-y-4">
                        {forecast30d && (
                            <section className="grid grid-cols-1 divide-y divide-zinc-200 overflow-hidden rounded-xl border border-zinc-200 bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
                                <div className="p-5">
                                    <p className="text-xs text-zinc-500">Proyección total (próximos 30 días)</p>
                                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-900">
                                        {formatSoles(forecast30d.projected_total_cents)}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                                        {forecast30d.from} al {forecast30d.to}
                                    </p>
                                </div>
                                <div className="p-5">
                                    <p className="text-xs text-zinc-500">Cuotas emitidas por vencer</p>
                                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-900">
                                        {formatSoles(forecast30d.upcoming_debts_cents)}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                                        {forecast30d.upcoming_debts_count} cuotas abiertas
                                    </p>
                                </div>
                                <div className="p-5">
                                    <p className="text-xs text-zinc-500">Renovaciones recurrentes</p>
                                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
                                        {formatSoles(forecast30d.upcoming_subscriptions_cents)}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                                        {forecast30d.upcoming_subscriptions_count} suscripciones activas
                                    </p>
                                </div>
                            </section>
                        )}

                        {aging && (
                            <DataTableShell
                                title="Antigüedad de deuda"
                                description="Distribución del saldo pendiente según días de atraso"
                                totalCount={aging.buckets.length}
                                itemLabel="tramos"
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-12">#</TableHead>
                                            <TableHead>Tramo de antigüedad</TableHead>
                                            <TableHead className="text-right">Cuotas</TableHead>
                                            <TableHead className="text-right">Participación</TableHead>
                                            <TableHead className="text-right">Saldo pendiente</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {aging.buckets.map((bucket, idx) => {
                                            const pct =
                                                aging.total_cents > 0
                                                    ? Math.round((bucket.total_cents / aging.total_cents) * 100)
                                                    : 0;
                                            return (
                                                <TableRow key={bucket.key}>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(idx)}
                                                    </TableCell>
                                                    <TableCell className="font-semibold text-zinc-900">
                                                        {bucket.label}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums text-zinc-600">
                                                        {bucket.count}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums text-zinc-600">
                                                        <div className="inline-flex items-center gap-2">
                                                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-zinc-100">
                                                                <div
                                                                    className="h-full rounded-full bg-zinc-900"
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                            <span className="w-8 text-right text-xs">{pct}%</span>
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                        {formatSoles(bucket.total_cents)}
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </DataTableShell>
                        )}
                    </TabsContent>
                </Tabs>
            </div>
        </AppLayout>
    );
}

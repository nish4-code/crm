import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    CalendarClock,
    CheckCircle2,
    FileCheck2,
    Inbox,
    LifeBuoy,
    MessageSquare,
    RotateCcw,
    Smartphone,
    TrendingUp,
} from 'lucide-react';
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    formatFechaHoraLima,
    formatProveedorLabel,
    formatSoles,
} from '@/lib/utils';

interface DailySeriesItem {
    date: string;
    label: string;
    amount_cents: number;
    count: number;
}

interface AgingItem {
    bucket: string;
    amount_cents: number;
    count: number;
    color: string;
}

interface TopDelinquent {
    client_id: string;
    full_name: string;
    phone: string | null;
    overdue_debts_count: number;
    overdue_debt_cents: number;
}

interface RecentPayment {
    id: string;
    payer_raw: string;
    amount_cents: number;
    provider: string;
    account_name: string;
    client_name: string | null;
    status: string;
    review_reason: string | null;
    payment_date: string;
}

interface DashboardProps {
    kpis: {
        collected_month_cents: number;
        collected_prev_month_cents: number;
        pending_collection_cents: number;
        overdue_cents: number;
        delinquency_pct: number;
        pending_review_count: number;
        reconciled_today_cents: number;
        month_payments_count: number;
        auto_reconciled_month_count: number;
        overdue_count: number;
    };
    todayAttention?: {
        pending_vouchers: number;
        payments_in_review: number;
        promises_due_today: number;
        open_tickets: number;
    };
    onboarding?: {
        has_account: boolean;
        has_device: boolean;
        has_clients: boolean;
        has_brand: boolean;
    };
    aging: AgingItem[];
    topDelinquents: TopDelinquent[];
    dailySeries: DailySeriesItem[];
    recentPayments: RecentPayment[];
    accounts: Array<{
        id: string;
        name: string;
        provider: string;
        identifier: string;
        today_total_cents: number;
        month_total_cents: number;
        month_count: number;
    }>;
    devices: Array<{
        id: string;
        name: string;
        account_name: string;
        is_active: boolean;
        health: 'active' | 'warning' | 'offline' | 'inactive';
        minutes_since_ping: number | null;
        last_ping_at: string | null;
    }>;
}

function formatPingStatus(health: string, minutes: number | null): string {
    if (health === 'inactive') return 'Inactivo';
    if (minutes === null) return 'Sin señal';
    if (minutes < 1) return 'Ahora';
    if (minutes < 60) return `Hace ${minutes} min`;
    return `Hace ${Math.floor(minutes / 60)} h`;
}

function PaymentStatusPill({ status }: { status: string }) {
    if (status === 'auto_reconciled') return <Badge variant="success">Automático</Badge>;
    if (status === 'assigned') return <Badge variant="success">Asignado</Badge>;
    if (status === 'ignored') return <Badge variant="default">Ignorado</Badge>;
    return <Badge variant="warning">En revisión</Badge>;
}

export default function DashboardIndex({
    kpis,
    todayAttention = {
        pending_vouchers: 0,
        payments_in_review: 0,
        promises_due_today: 0,
        open_tickets: 0,
    },
    aging,
    topDelinquents,
    dailySeries,
    recentPayments,
    accounts,
    devices,
}: DashboardProps) {
    const actionCards = [
        {
            label: 'Comprobantes por validar',
            count: todayAttention.pending_vouchers,
            helper: todayAttention.pending_vouchers > 0 ? 'Subidos desde el portal' : 'Al día',
            href: '/reconciliation/vouchers',
            icon: FileCheck2,
        },
        {
            label: 'Pagos por revisar',
            count: todayAttention.payments_in_review,
            helper: todayAttention.payments_in_review > 0 ? 'Requieren asignación manual' : 'Al día',
            href: '/reconciliation',
            icon: Inbox,
        },
        {
            label: 'Promesas para hoy',
            count: todayAttention.promises_due_today,
            helper: todayAttention.promises_due_today > 0 ? 'Compromisos que vencen hoy' : 'Sin vencimientos hoy',
            href: '/promises',
            icon: CalendarClock,
        },
        {
            label: 'Reclamos abiertos',
            count: todayAttention.open_tickets,
            helper: todayAttention.open_tickets > 0 ? 'Casos pendientes de atención' : 'Sin casos abiertos',
            href: '/tickets',
            icon: LifeBuoy,
        },
    ];
    const chartData = dailySeries.map((item) => ({
        label: item.label,
        amountSoles: item.amount_cents / 100,
        amountCents: item.amount_cents,
        count: item.count,
    }));

    const agingData = aging.map((item) => ({
        bucket: item.bucket,
        amountSoles: item.amount_cents / 100,
        amountCents: item.amount_cents,
        count: item.count,
        color: item.color,
    }));

    const autoRate =
        kpis.month_payments_count > 0
            ? Math.round((kpis.auto_reconciled_month_count / kpis.month_payments_count) * 100)
            : 0;

    const totalAccountsMonth = accounts.reduce((acc, c) => acc + c.month_total_cents, 0);
    const activeDevicesCount = devices.filter((d) => d.health === 'active').length;

    return (
        <AppLayout
            title="Resumen"
            subtitle="Recaudación del mes, cartera pendiente y tareas del día"
            actions={
                <Button asChild variant="accent" size="sm">
                    <Link href="/reconciliation">
                        <Inbox className="h-3.5 w-3.5" />
                        Revisar pagos
                        {kpis.pending_review_count > 0 ? ` (${kpis.pending_review_count})` : ''}
                    </Link>
                </Button>
            }
        >
            <Head title="Resumen" />

            <div className="space-y-5">
                <section className="space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                        <h2 className="text-xs font-semibold text-zinc-600">Pendientes de hoy</h2>
                        <Link
                            href="/collections"
                            className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-950"
                        >
                            Ir a cobranza activa
                            <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {actionCards.map((item) => {
                            const Icon = item.icon;
                            const hasPending = item.count > 0;
                            return (
                                <Link
                                    key={item.label}
                                    href={item.href}
                                    className="group flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition-colors hover:border-zinc-300 hover:bg-zinc-50/60"
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <div
                                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                                                hasPending
                                                    ? 'bg-zinc-900 text-white'
                                                    : 'bg-zinc-100 text-zinc-500'
                                            }`}
                                        >
                                            <Icon className="h-4 w-4" />
                                        </div>
                                        <div className="min-w-0">
                                            <p className="truncate text-xs font-semibold text-zinc-900">
                                                {item.label}
                                            </p>
                                            <p className="truncate text-[11px] text-zinc-500">{item.helper}</p>
                                        </div>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-1.5">
                                        <span
                                            className={`text-lg font-bold tabular-nums ${
                                                hasPending ? 'text-amber-600' : 'text-zinc-400'
                                            }`}
                                        >
                                            {item.count}
                                        </span>
                                        <ArrowUpRight className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-zinc-700" />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Cobrado este mes</p>
                                <TrendingUp className="h-4 w-4 text-blue-700" />
                            </div>
                            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                                {formatSoles(kpis.collected_month_cents)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                                {kpis.month_payments_count} pagos · Mes ant.: {formatSoles(kpis.collected_prev_month_cents)}
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Conciliado hoy</p>
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            </div>
                            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                                {formatSoles(kpis.reconciled_today_cents)}
                            </p>
                            <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
                                {autoRate}% conciliación automática
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Cartera pendiente</p>
                                <AlertTriangle
                                    className={`h-4 w-4 ${kpis.overdue_count > 0 ? 'text-red-600' : 'text-slate-400'}`}
                                />
                            </div>
                            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                                {formatSoles(kpis.pending_collection_cents)}
                            </p>
                            <p className="mt-1 text-xs tabular-nums">
                                <span className={kpis.overdue_count > 0 ? 'font-semibold text-red-600' : 'text-slate-500'}>
                                    {formatSoles(kpis.overdue_cents)} vencido ({kpis.delinquency_pct}%)
                                </span>
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Cola de conciliación</p>
                                <Link
                                    href="/reconciliation"
                                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-zinc-700 hover:text-zinc-900"
                                >
                                    Atender
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            </div>
                            <p
                                className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
                                    kpis.pending_review_count > 0 ? 'text-amber-600' : 'text-slate-900'
                                }`}
                            >
                                {kpis.pending_review_count}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                                {kpis.pending_review_count > 0
                                    ? 'Pagos esperando verificación'
                                    : 'Sin pagos pendientes'}
                            </p>
                        </CardContent>
                    </Card>
                </section>

                <section className="grid gap-5 xl:grid-cols-12">
                    <Card className="border-slate-200 bg-white xl:col-span-8">
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <div>
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Flujo diario de recaudación
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Evolución de cobros conciliados en los últimos 14 días
                                </CardDescription>
                            </div>
                            <Badge variant="outline">Últimos 14 días</Badge>
                        </CardHeader>
                        <CardContent className="pt-2">
                            <div className="h-64 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="ingresosBlue" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="#18181b" stopOpacity={0.18} />
                                                <stop offset="100%" stopColor="#18181b" stopOpacity={0.01} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                        <XAxis
                                            dataKey="label"
                                            tickLine={false}
                                            axisLine={false}
                                            tick={{ fontSize: 11, fill: '#64748b' }}
                                            dy={6}
                                        />
                                        <YAxis
                                            tickLine={false}
                                            axisLine={false}
                                            tick={{ fontSize: 11, fill: '#64748b' }}
                                            tickFormatter={(v: number) => `S/ ${v}`}
                                        />
                                        <Tooltip
                                            cursor={{ stroke: '#18181b', strokeWidth: 1, strokeDasharray: '3 3' }}
                                            content={({ active, payload, label }) => {
                                                if (!active || !payload || payload.length === 0) return null;
                                                const row = payload[0].payload as { amountCents: number; count: number };
                                                return (
                                                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                                                        <p className="font-medium text-slate-500">{label}</p>
                                                        <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                                                            {formatSoles(row.amountCents)}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 tabular-nums">
                                                            {row.count} pagos
                                                        </p>
                                                    </div>
                                                );
                                            }}
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="amountSoles"
                                            stroke="#18181b"
                                            strokeWidth={2}
                                            fill="url(#ingresosBlue)"
                                            activeDot={{ r: 4, fill: '#18181b', stroke: '#ffffff', strokeWidth: 2 }}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white xl:col-span-4">
                        <CardHeader className="pb-2">
                            <CardTitle className="text-sm font-bold text-slate-900">
                                Antigüedad de cartera
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Distribución del saldo pendiente por días de atraso
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="pt-2">
                            <div className="h-64 w-full">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={agingData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                        <XAxis
                                            dataKey="bucket"
                                            tickLine={false}
                                            axisLine={false}
                                            tick={{ fontSize: 11, fill: '#64748b' }}
                                        />
                                        <YAxis
                                            tickLine={false}
                                            axisLine={false}
                                            tick={{ fontSize: 11, fill: '#64748b' }}
                                            tickFormatter={(v: number) => `S/ ${v}`}
                                        />
                                        <Tooltip
                                            content={({ active, payload }) => {
                                                if (!active || !payload || payload.length === 0) return null;
                                                const row = payload[0].payload as {
                                                    bucket: string;
                                                    amountCents: number;
                                                    count: number;
                                                };
                                                return (
                                                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                                                        <p className="font-semibold text-slate-900">{row.bucket}</p>
                                                        <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                                                            {formatSoles(row.amountCents)}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 tabular-nums">
                                                            {row.count} cuotas
                                                        </p>
                                                    </div>
                                                );
                                            }}
                                        />
                                        <Bar dataKey="amountSoles" radius={[6, 6, 0, 0]}>
                                            {agingData.map((entry, idx) => (
                                                <Cell key={idx} fill={entry.color} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </CardContent>
                    </Card>
                </section>

                <section className="grid gap-5 xl:grid-cols-12">
                    <Card className="overflow-hidden border-slate-200 bg-white xl:col-span-7">
                        <CardHeader className="flex flex-row items-center justify-between border-b border-slate-100 py-4">
                            <div>
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Últimos pagos recibidos
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Actividad en vivo desde tus dispositivos y canales
                                </CardDescription>
                            </div>
                            <Link
                                href="/reconciliation"
                                className="text-xs font-semibold text-zinc-700 hover:text-zinc-900"
                            >
                                Ir a conciliación
                            </Link>
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Pagador</TableHead>
                                        <TableHead>Canal</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead>Hora</TableHead>
                                        <TableHead className="text-right">Monto</TableHead>
                                        <TableHead className="text-right">Acción</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {recentPayments.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="py-8 text-center text-xs text-slate-500">
                                                Aún no se han recibido pagos.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        recentPayments.map((payment) => (
                                            <TableRow key={payment.id}>
                                                <TableCell>
                                                    <p className="text-sm font-medium text-slate-900">{payment.payer_raw}</p>
                                                    <p className="text-xs text-slate-500">
                                                        {payment.client_name ?? payment.account_name}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(payment.provider)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell>
                                                    <PaymentStatusPill status={payment.status} />
                                                </TableCell>
                                                <TableCell className="text-xs text-slate-500 tabular-nums">
                                                    {formatFechaHoraLima(payment.payment_date)}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-slate-900">
                                                    {formatSoles(payment.amount_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {payment.status === 'in_review' ? (
                                                        <Button asChild size="sm" variant="accent">
                                                            <Link href="/reconciliation">Revisar</Link>
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() =>
                                                                router.post(`/reconciliation/${payment.id}/undo`, {}, { preserveScroll: true })
                                                            }
                                                        >
                                                            <RotateCcw className="h-3.5 w-3.5" />
                                                            Deshacer
                                                        </Button>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    <div className="space-y-5 xl:col-span-5">
                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <div>
                                    <CardTitle className="text-sm font-bold text-slate-900">
                                        Mayor deuda vencida
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Clientes prioritarios para gestión de cobranza
                                    </CardDescription>
                                </div>
                                <Link
                                    href="/collections"
                                    className="text-xs font-semibold text-zinc-700 hover:text-zinc-900"
                                >
                                    Cobrar
                                </Link>
                            </CardHeader>
                            <CardContent className="divide-y divide-slate-100 px-5 py-0">
                                {topDelinquents.length === 0 ? (
                                    <p className="py-5 text-xs text-slate-500">
                                        No hay clientes con cuotas vencidas.
                                    </p>
                                ) : (
                                    topDelinquents.map((m) => (
                                        <div key={m.client_id} className="flex items-center justify-between gap-3 py-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900">
                                                    {m.full_name}
                                                </p>
                                                <p className="text-xs text-slate-500 tabular-nums">
                                                    {m.overdue_debts_count} cuotas vencidas
                                                    {m.phone ? ` · ${m.phone}` : ''}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-bold tabular-nums text-red-600">
                                                    {formatSoles(m.overdue_debt_cents)}
                                                </span>
                                                <Button asChild size="sm" variant="outline">
                                                    <Link href={`/clients/${m.client_id}`}>
                                                        <MessageSquare className="h-3.5 w-3.5 text-zinc-700" />
                                                        Ficha
                                                    </Link>
                                                </Button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </CardContent>
                        </Card>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Card className="border-slate-200 bg-white">
                                <CardHeader className="flex flex-row items-center justify-between pb-2">
                                    <CardTitle className="text-xs font-bold text-slate-900">
                                        Cuentas del mes
                                    </CardTitle>
                                    <Link
                                        href="/settings/accounts"
                                        className="text-[11px] font-semibold text-zinc-700"
                                    >
                                        Editar
                                    </Link>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {accounts.map((account) => {
                                        const share =
                                            totalAccountsMonth > 0
                                                ? Math.round((account.month_total_cents / totalAccountsMonth) * 100)
                                                : 0;
                                        return (
                                            <div key={account.id} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="truncate font-medium text-slate-800">
                                                        {account.name}
                                                    </span>
                                                    <span className="font-bold tabular-nums text-slate-900">
                                                        {formatSoles(account.month_total_cents)}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        className="h-full rounded-full bg-zinc-900"
                                                        style={{ width: `${Math.max(share, account.month_total_cents > 0 ? 8 : 0)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>

                            <Card className="border-slate-200 bg-white">
                                <CardHeader className="flex flex-row items-center justify-between pb-2">
                                    <CardTitle className="text-xs font-bold text-slate-900">
                                        Dispositivos ({activeDevicesCount}/{devices.length})
                                    </CardTitle>
                                    <Link
                                        href="/settings/system"
                                        className="text-[11px] font-semibold text-zinc-700"
                                    >
                                        Salud
                                    </Link>
                                </CardHeader>
                                <CardContent className="divide-y divide-slate-100 py-0">
                                    {devices.map((d) => {
                                        const dot =
                                            d.health === 'active'
                                                ? 'bg-emerald-500'
                                                : d.health === 'warning'
                                                  ? 'bg-amber-500'
                                                  : 'bg-red-500';
                                        return (
                                            <div key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                                                    <span className="truncate font-medium text-slate-800">{d.name}</span>
                                                </div>
                                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                                                    <Smartphone className="h-3 w-3 text-slate-400" />
                                                    {formatPingStatus(d.health, d.minutes_since_ping)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}

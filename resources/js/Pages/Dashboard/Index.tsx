import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    CheckCircle2,
    Inbox,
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

interface SerieDiariaItem {
    fecha: string;
    etiqueta: string;
    monto_cents: number;
    cantidad: number;
}

interface AgingItem {
    tramo: string;
    monto_cents: number;
    cantidad: number;
    color: string;
}

interface TopMoroso {
    cliente_id: number;
    nombre_completo: string;
    telefono: string | null;
    cuotas_vencidas: number;
    deuda_vencida_cents: number;
}

interface PagoReciente {
    id: number;
    pagador_raw: string;
    monto_cents: number;
    proveedor: string;
    cuenta_nombre: string;
    cliente_nombre: string | null;
    estado: string;
    motivo_revision: string | null;
    fecha_pago: string;
}

interface DashboardProps {
    kpis: {
        cobrado_mes_cents: number;
        cobrado_mes_anterior_cents: number;
        pendiente_cobro_cents: number;
        vencido_cents: number;
        morosidad_pct: number;
        por_revisar_count: number;
        conciliado_hoy_cents: number;
        pagos_mes_count: number;
        auto_conciliados_mes_count: number;
        vencidas_count: number;
    };
    aging: AgingItem[];
    topMorosos: TopMoroso[];
    serieDiaria: SerieDiariaItem[];
    ultimosPagos: PagoReciente[];
    cuentas: Array<{
        id: number;
        nombre: string;
        proveedor: string;
        identificador: string;
        total_hoy_cents: number;
        total_mes_cents: number;
        cantidad_mes: number;
    }>;
    dispositivos: Array<{
        id: number;
        nombre: string;
        cuenta_nombre: string;
        activo: boolean;
        salud: 'activo' | 'alerta' | 'sin_senal' | 'inactivo';
        minutos_sin_ping: number | null;
        ultimo_ping_at: string | null;
    }>;
}

function formatEstadoPing(salud: string, minutos: number | null): string {
    if (salud === 'inactivo') return 'Inactivo';
    if (minutos === null) return 'Sin señal';
    if (minutos < 1) return 'Ahora';
    if (minutos < 60) return `Hace ${minutos} min`;
    return `Hace ${Math.floor(minutos / 60)} h`;
}

function PagoEstadoPill({ estado }: { estado: string }) {
    if (estado === 'auto_conciliado') return <Badge variant="success">Automático</Badge>;
    if (estado === 'asignado') return <Badge variant="success">Asignado</Badge>;
    if (estado === 'ignorado') return <Badge variant="default">Ignorado</Badge>;
    return <Badge variant="warning">En revisión</Badge>;
}

export default function DashboardIndex({
    kpis,
    aging,
    topMorosos,
    serieDiaria,
    ultimosPagos,
    cuentas,
    dispositivos,
}: DashboardProps) {
    const chartData = serieDiaria.map((item) => ({
        etiqueta: item.etiqueta,
        montoSoles: item.monto_cents / 100,
        montoCents: item.monto_cents,
        cantidad: item.cantidad,
    }));

    const agingData = aging.map((item) => ({
        tramo: item.tramo,
        montoSoles: item.monto_cents / 100,
        montoCents: item.monto_cents,
        cantidad: item.cantidad,
        color: item.color,
    }));

    const tasaAuto =
        kpis.pagos_mes_count > 0
            ? Math.round((kpis.auto_conciliados_mes_count / kpis.pagos_mes_count) * 100)
            : 0;

    const totalCuentasMes = cuentas.reduce((acc, c) => acc + c.total_mes_cents, 0);
    const dispositivosActivos = dispositivos.filter((d) => d.salud === 'activo').length;

    return (
        <AppLayout
            title="Centro de mando"
            subtitle="Supervisión financiera en tiempo real, cartera en riesgo y operación diaria"
            actions={
                <Button asChild variant="accent" size="sm">
                    <Link href="/revision">
                        <Inbox className="h-3.5 w-3.5" />
                        Mesa de conciliación
                        {kpis.por_revisar_count > 0 ? ` (${kpis.por_revisar_count})` : ''}
                    </Link>
                </Button>
            }
        >
            <Head title="Centro de mando" />

            <div className="space-y-5">
                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Cobrado este mes</p>
                                <TrendingUp className="h-4 w-4 text-blue-700" />
                            </div>
                            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                                {formatSoles(kpis.cobrado_mes_cents)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                                {kpis.pagos_mes_count} pagos · Mes ant.: {formatSoles(kpis.cobrado_mes_anterior_cents)}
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
                                {formatSoles(kpis.conciliado_hoy_cents)}
                            </p>
                            <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums">
                                {tasaAuto}% conciliación automática
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Cartera pendiente</p>
                                <AlertTriangle
                                    className={`h-4 w-4 ${kpis.vencidas_count > 0 ? 'text-red-600' : 'text-slate-400'}`}
                                />
                            </div>
                            <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-slate-900">
                                {formatSoles(kpis.pendiente_cobro_cents)}
                            </p>
                            <p className="mt-1 text-xs tabular-nums">
                                <span className={kpis.vencidas_count > 0 ? 'font-semibold text-red-600' : 'text-slate-500'}>
                                    {formatSoles(kpis.vencido_cents)} vencido ({kpis.morosidad_pct}%)
                                </span>
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-5">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Cola de conciliación</p>
                                <Link
                                    href="/revision"
                                    className="inline-flex items-center gap-0.5 text-xs font-semibold text-blue-700 hover:text-blue-800"
                                >
                                    Atender
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            </div>
                            <p
                                className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
                                    kpis.por_revisar_count > 0 ? 'text-amber-600' : 'text-slate-900'
                                }`}
                            >
                                {kpis.por_revisar_count}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                                {kpis.por_revisar_count > 0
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
                                                <stop offset="0%" stopColor="#059669" stopOpacity={0.22} />
                                                <stop offset="100%" stopColor="#059669" stopOpacity={0.01} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                                        <XAxis
                                            dataKey="etiqueta"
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
                                            cursor={{ stroke: '#059669', strokeWidth: 1, strokeDasharray: '3 3' }}
                                            content={({ active, payload, label }) => {
                                                if (!active || !payload || payload.length === 0) return null;
                                                const row = payload[0].payload as { montoCents: number; cantidad: number };
                                                return (
                                                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                                                        <p className="font-medium text-slate-500">{label}</p>
                                                        <p className="mt-0.5 text-sm font-bold tabular-nums text-slate-900">
                                                            {formatSoles(row.montoCents)}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 tabular-nums">
                                                            {row.cantidad} pagos
                                                        </p>
                                                    </div>
                                                );
                                            }}
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="montoSoles"
                                            stroke="#059669"
                                            strokeWidth={2}
                                            fill="url(#ingresosBlue)"
                                            activeDot={{ r: 4, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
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
                                            dataKey="tramo"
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
                                                    tramo: string;
                                                    montoCents: number;
                                                    cantidad: number;
                                                };
                                                return (
                                                    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
                                                        <p className="font-semibold text-slate-900">{row.tramo}</p>
                                                        <p className="mt-0.5 font-bold tabular-nums text-slate-900">
                                                            {formatSoles(row.montoCents)}
                                                        </p>
                                                        <p className="text-[11px] text-slate-500 tabular-nums">
                                                            {row.cantidad} cuotas
                                                        </p>
                                                    </div>
                                                );
                                            }}
                                        />
                                        <Bar dataKey="montoSoles" radius={[6, 6, 0, 0]}>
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
                                href="/revision"
                                className="text-xs font-semibold text-blue-700 hover:text-blue-800"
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
                                    {ultimosPagos.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="py-8 text-center text-xs text-slate-500">
                                                Aún no se han recibido pagos.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        ultimosPagos.map((pago) => (
                                            <TableRow key={pago.id}>
                                                <TableCell>
                                                    <p className="text-sm font-medium text-slate-900">{pago.pagador_raw}</p>
                                                    <p className="text-xs text-slate-500">
                                                        {pago.cliente_nombre ?? pago.cuenta_nombre}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(pago.proveedor)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell>
                                                    <PagoEstadoPill estado={pago.estado} />
                                                </TableCell>
                                                <TableCell className="text-xs text-slate-500 tabular-nums">
                                                    {formatFechaHoraLima(pago.fecha_pago)}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-slate-900">
                                                    {formatSoles(pago.monto_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {pago.estado === 'en_revision' ? (
                                                        <Button asChild size="sm" variant="accent">
                                                            <Link href="/revision">Revisar</Link>
                                                        </Button>
                                                    ) : (
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="ghost"
                                                            onClick={() =>
                                                                router.post(`/revision/${pago.id}/deshacer`, {}, { preserveScroll: true })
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
                                    href="/cobranza"
                                    className="text-xs font-semibold text-blue-700 hover:text-blue-800"
                                >
                                    Cobrar
                                </Link>
                            </CardHeader>
                            <CardContent className="divide-y divide-slate-100 px-5 py-0">
                                {topMorosos.length === 0 ? (
                                    <p className="py-5 text-xs text-slate-500">
                                        No hay clientes con cuotas vencidas.
                                    </p>
                                ) : (
                                    topMorosos.map((m) => (
                                        <div key={m.cliente_id} className="flex items-center justify-between gap-3 py-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-slate-900">
                                                    {m.nombre_completo}
                                                </p>
                                                <p className="text-xs text-slate-500 tabular-nums">
                                                    {m.cuotas_vencidas} cuotas vencidas
                                                    {m.telefono ? ` · ${m.telefono}` : ''}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-bold tabular-nums text-red-600">
                                                    {formatSoles(m.deuda_vencida_cents)}
                                                </span>
                                                <Button asChild size="sm" variant="outline">
                                                    <Link href={`/clientes/${m.cliente_id}`}>
                                                        <MessageSquare className="h-3.5 w-3.5 text-blue-700" />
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
                                        href="/configuracion/cuentas"
                                        className="text-[11px] font-semibold text-blue-700"
                                    >
                                        Editar
                                    </Link>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {cuentas.map((cuenta) => {
                                        const share =
                                            totalCuentasMes > 0
                                                ? Math.round((cuenta.total_mes_cents / totalCuentasMes) * 100)
                                                : 0;
                                        return (
                                            <div key={cuenta.id} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="truncate font-medium text-slate-800">
                                                        {cuenta.nombre}
                                                    </span>
                                                    <span className="font-bold tabular-nums text-slate-900">
                                                        {formatSoles(cuenta.total_mes_cents)}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        className="h-full rounded-full bg-emerald-600"
                                                        style={{ width: `${Math.max(share, cuenta.total_mes_cents > 0 ? 8 : 0)}%` }}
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
                                        Dispositivos ({dispositivosActivos}/{dispositivos.length})
                                    </CardTitle>
                                    <Link
                                        href="/configuracion/sistema"
                                        className="text-[11px] font-semibold text-blue-700"
                                    >
                                        Salud
                                    </Link>
                                </CardHeader>
                                <CardContent className="divide-y divide-slate-100 py-0">
                                    {dispositivos.map((d) => {
                                        const dot =
                                            d.salud === 'activo'
                                                ? 'bg-emerald-500'
                                                : d.salud === 'alerta'
                                                  ? 'bg-amber-500'
                                                  : 'bg-red-500';
                                        return (
                                            <div key={d.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} />
                                                    <span className="truncate font-medium text-slate-800">{d.nombre}</span>
                                                </div>
                                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500 tabular-nums">
                                                    <Smartphone className="h-3 w-3 text-slate-400" />
                                                    {formatEstadoPing(d.salud, d.minutos_sin_ping)}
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

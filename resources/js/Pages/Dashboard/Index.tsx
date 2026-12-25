import { Head, Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    Plus,
    Smartphone,
} from 'lucide-react';
import {
    Area,
    AreaChart,
    CartesianGrid,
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
        pendiente_cobro_cents: number;
        por_revisar_count: number;
        conciliado_hoy_cents: number;
        pagos_mes_count: number;
        auto_conciliados_mes_count: number;
        vencidas_count: number;
    };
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
    if (salud === 'inactivo') {
        return 'Inactivo';
    }
    if (minutos === null) {
        return 'Sin senal';
    }
    if (minutos < 1) {
        return 'Ahora';
    }
    if (minutos < 60) {
        return `Hace ${minutos} min`;
    }
    const horas = Math.floor(minutos / 60);
    return `Hace ${horas} h`;
}

function PagoEstadoPill({ estado }: { estado: string }) {
    if (estado === 'auto_conciliado') {
        return <Badge variant="success">Automatico</Badge>;
    }
    if (estado === 'asignado') {
        return <Badge variant="success">Asignado</Badge>;
    }
    if (estado === 'ignorado') {
        return <Badge variant="default">Ignorado</Badge>;
    }
    return <Badge variant="warning">En revision</Badge>;
}

export default function DashboardIndex({
    kpis,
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

    const tasaAuto =
        kpis.pagos_mes_count > 0
            ? Math.round((kpis.auto_conciliados_mes_count / kpis.pagos_mes_count) * 100)
            : 0;

    const totalCuentasMes = cuentas.reduce((acc, c) => acc + c.total_mes_cents, 0);
    const dispositivosActivos = dispositivos.filter((d) => d.salud === 'activo').length;

    return (
        <AppLayout
            title="Panel"
            subtitle="Resumen financiero y actividad de cobranzas"
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm" className="hidden sm:inline-flex">
                        <Link href="/deudas">
                            <Plus className="h-3.5 w-3.5" />
                            Nueva deuda
                        </Link>
                    </Button>
                    <Button asChild variant="accent" size="sm">
                        <Link href="/revision">
                            Revisar pagos
                            {kpis.por_revisar_count > 0 ? ` (${kpis.por_revisar_count})` : ''}
                        </Link>
                    </Button>
                </div>
            }
        >
            <Head title="Panel" />

            <div className="space-y-5">
                <section className="grid grid-cols-1 divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200/90 bg-white sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
                    <div className="p-5">
                        <p className="text-xs font-medium text-neutral-500">Cobrado este mes</p>
                        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-neutral-900">
                            {formatSoles(kpis.cobrado_mes_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {kpis.pagos_mes_count} pagos conciliados
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 sm:border-t-0 sm:border-l lg:border-l-0">
                        <p className="text-xs font-medium text-neutral-500">Conciliado hoy</p>
                        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-neutral-900">
                            {formatSoles(kpis.conciliado_hoy_cents)}
                        </p>
                        <p className="mt-1 text-xs text-emerald-700 tabular-nums">
                            {tasaAuto}% conciliacion automatica
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 lg:border-t-0">
                        <p className="text-xs font-medium text-neutral-500">Pendiente de cobro</p>
                        <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums text-neutral-900">
                            {formatSoles(kpis.pendiente_cobro_cents)}
                        </p>
                        <p
                            className={`mt-1 text-xs tabular-nums ${
                                kpis.vencidas_count > 0 ? 'font-medium text-red-600' : 'text-neutral-500'
                            }`}
                        >
                            {kpis.vencidas_count > 0
                                ? `${kpis.vencidas_count} cuotas vencidas`
                                : 'Sin cuotas vencidas'}
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 sm:border-l lg:border-t-0 lg:border-l-0">
                        <div className="flex items-center justify-between">
                            <p className="text-xs font-medium text-neutral-500">Por revisar</p>
                            {kpis.por_revisar_count > 0 && (
                                <Link
                                    href="/revision"
                                    className="inline-flex items-center gap-0.5 text-xs font-medium text-orange-600 hover:text-orange-700"
                                >
                                    Abrir
                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                </Link>
                            )}
                        </div>
                        <p
                            className={`mt-2 text-2xl font-bold tracking-tight tabular-nums ${
                                kpis.por_revisar_count > 0 ? 'text-orange-600' : 'text-neutral-900'
                            }`}
                        >
                            {kpis.por_revisar_count}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500">
                            {kpis.por_revisar_count > 0
                                ? 'Requieren asignacion manual'
                                : 'Bandeja al dia'}
                        </p>
                    </div>
                </section>

                <section className="grid gap-5 lg:grid-cols-12">
                    <div className="space-y-5 lg:col-span-8">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between pb-2">
                                <div>
                                    <CardTitle>Ingresos conciliados</CardTitle>
                                    <CardDescription className="mt-1">
                                        Evolucion diaria de los ultimos 14 dias
                                    </CardDescription>
                                </div>
                                <span className="text-xs font-medium text-neutral-500 tabular-nums">
                                    Ultimos 14 dias
                                </span>
                            </CardHeader>
                            <CardContent className="pt-2">
                                <div className="h-60 w-full">
                                    <ResponsiveContainer width="100%" height="100%">
                                        <AreaChart
                                            data={chartData}
                                            margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                                        >
                                            <defs>
                                                <linearGradient id="ingresosFill" x1="0" y1="0" x2="0" y2="1">
                                                    <stop offset="0%" stopColor="#ea580c" stopOpacity={0.22} />
                                                    <stop offset="100%" stopColor="#ea580c" stopOpacity={0.01} />
                                                </linearGradient>
                                            </defs>
                                            <CartesianGrid
                                                strokeDasharray="3 3"
                                                vertical={false}
                                                stroke="#ecebe8"
                                            />
                                            <XAxis
                                                dataKey="etiqueta"
                                                tickLine={false}
                                                axisLine={false}
                                                tick={{ fontSize: 11, fill: '#737373' }}
                                                dy={6}
                                            />
                                            <YAxis
                                                tickLine={false}
                                                axisLine={false}
                                                tick={{ fontSize: 11, fill: '#737373' }}
                                                tickFormatter={(value: number) => `S/ ${value}`}
                                            />
                                            <Tooltip
                                                cursor={{ stroke: '#ea580c', strokeWidth: 1, strokeDasharray: '3 3' }}
                                                content={({ active, payload, label }) => {
                                                    if (!active || !payload || payload.length === 0) {
                                                        return null;
                                                    }
                                                    const row = payload[0].payload as {
                                                        montoCents: number;
                                                        cantidad: number;
                                                    };
                                                    return (
                                                        <div className="rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs shadow-md">
                                                            <p className="font-medium text-neutral-500">
                                                                {label}
                                                            </p>
                                                            <p className="mt-0.5 text-sm font-bold tabular-nums text-neutral-900">
                                                                {formatSoles(row.montoCents)}
                                                            </p>
                                                            <p className="text-[11px] text-neutral-500 tabular-nums">
                                                                {row.cantidad} pagos
                                                            </p>
                                                        </div>
                                                    );
                                                }}
                                            />
                                            <Area
                                                type="monotone"
                                                dataKey="montoSoles"
                                                stroke="#ea580c"
                                                strokeWidth={2}
                                                fill="url(#ingresosFill)"
                                                activeDot={{ r: 4, fill: '#ea580c', stroke: '#ffffff', strokeWidth: 2 }}
                                            />
                                        </AreaChart>
                                    </ResponsiveContainer>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="overflow-hidden">
                            <CardHeader className="flex flex-row items-center justify-between border-b border-neutral-100 py-4">
                                <div>
                                    <CardTitle>Ultimos pagos recibidos</CardTitle>
                                    <CardDescription className="mt-1">
                                        Actividad reciente capturada desde tus dispositivos
                                    </CardDescription>
                                </div>
                                <Link
                                    href="/revision"
                                    className="text-xs font-medium text-orange-600 hover:text-orange-700"
                                >
                                    Ver bandeja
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
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {ultimosPagos.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="py-8 text-center text-xs text-neutral-500">
                                                    Aun no se han recibido pagos.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            ultimosPagos.map((pago) => (
                                                <TableRow key={pago.id}>
                                                    <TableCell>
                                                        <p className="text-sm font-medium text-neutral-900">
                                                            {pago.pagador_raw}
                                                        </p>
                                                        <p className="text-xs text-neutral-500">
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
                                                    <TableCell className="text-xs text-neutral-500 tabular-nums">
                                                        {formatFechaHoraLima(pago.fecha_pago)}
                                                    </TableCell>
                                                    <TableCell className="text-right font-semibold tabular-nums text-neutral-900">
                                                        {formatSoles(pago.monto_cents)}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="space-y-5 lg:col-span-4">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <div>
                                    <CardTitle>Cuentas receptoras</CardTitle>
                                    <CardDescription className="mt-1">
                                        Recaudacion del mes por canal
                                    </CardDescription>
                                </div>
                                <Link
                                    href="/configuracion/cuentas"
                                    className="text-xs font-medium text-orange-600 hover:text-orange-700"
                                >
                                    Editar
                                </Link>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {cuentas.length === 0 ? (
                                    <p className="text-xs text-neutral-500">Sin cuentas activas.</p>
                                ) : (
                                    cuentas.map((cuenta) => {
                                        const share =
                                            totalCuentasMes > 0
                                                ? Math.round((cuenta.total_mes_cents / totalCuentasMes) * 100)
                                                : 0;
                                        return (
                                            <div key={cuenta.id} className="space-y-1.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex min-w-0 items-center gap-2">
                                                        <span className="truncate text-sm font-medium text-neutral-900">
                                                            {cuenta.nombre}
                                                        </span>
                                                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                                            {formatProveedorLabel(cuenta.proveedor)}
                                                        </Badge>
                                                    </div>
                                                    <span className="text-sm font-semibold tabular-nums text-neutral-900">
                                                        {formatSoles(cuenta.total_mes_cents)}
                                                    </span>
                                                </div>
                                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-100">
                                                    <div
                                                        className="h-full rounded-full bg-orange-500"
                                                        style={{ width: `${Math.max(share, cuenta.total_mes_cents > 0 ? 6 : 0)}%` }}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between text-[11px] text-neutral-500 tabular-nums">
                                                    <span>Hoy {formatSoles(cuenta.total_hoy_cents)}</span>
                                                    <span>{cuenta.cantidad_mes} pagos</span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <div>
                                    <CardTitle>Dispositivos</CardTitle>
                                    <CardDescription className="mt-1 tabular-nums">
                                        {dispositivosActivos} de {dispositivos.length} activos ahora
                                    </CardDescription>
                                </div>
                                <Link
                                    href="/configuracion/cuentas"
                                    className="text-xs font-medium text-orange-600 hover:text-orange-700"
                                >
                                    Gestionar
                                </Link>
                            </CardHeader>
                            <CardContent className="divide-y divide-neutral-100 px-5 py-0">
                                {dispositivos.length === 0 ? (
                                    <p className="py-4 text-xs text-neutral-500">
                                        No hay dispositivos vinculados.
                                    </p>
                                ) : (
                                    dispositivos.map((dispositivo) => {
                                        const dotColor =
                                            dispositivo.salud === 'activo'
                                                ? 'bg-emerald-500'
                                                : dispositivo.salud === 'alerta'
                                                  ? 'bg-amber-500'
                                                  : 'bg-red-500';
                                        return (
                                            <div
                                                key={dispositivo.id}
                                                className="flex items-center justify-between gap-3 py-3"
                                            >
                                                <div className="flex min-w-0 items-center gap-2.5">
                                                    <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                                                    <div className="min-w-0">
                                                        <p className="truncate text-xs font-medium text-neutral-900">
                                                            {dispositivo.nombre}
                                                        </p>
                                                        <p className="truncate text-[11px] text-neutral-500">
                                                            {dispositivo.cuenta_nombre}
                                                        </p>
                                                    </div>
                                                </div>
                                                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-neutral-500 tabular-nums">
                                                    <Smartphone className="h-3 w-3 text-neutral-400" />
                                                    {formatEstadoPing(dispositivo.salud, dispositivo.minutos_sin_ping)}
                                                </span>
                                            </div>
                                        );
                                    })
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}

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

interface ReportesProps {
    filtros: {
        desde: string;
        hasta: string;
        cuenta_id: string | null;
        estado_pago: string;
    };
    resumen: {
        cobrado_cents: number;
        en_revision_cents: number;
        ignorado_cents: number;
        pendiente_cents: number;
        vencido_cents: number;
        pagos_total_count: number;
        pagos_conciliados_count: number;
        pagos_auto_count: number;
        pagos_manual_count: number;
        pagos_revision_count: number;
        deudas_total_count: number;
        deudas_pendientes_count: number;
        deudas_vencidas_count: number;
        tasa_recaudacion: number;
    };
    porCuenta: Array<{
        id: string;
        nombre: string;
        proveedor: string;
        cobrado_cents: number;
        cantidad: number;
    }>;
    cuentas: Array<{
        id: string;
        nombre: string;
        proveedor: string;
    }>;
    pagos: PaginatedData<{
        id: string;
        fecha_pago: string;
        pagador_raw: string;
        cliente_nombre: string;
        cliente_documento: string;
        concepto: string;
        proveedor: string;
        cuenta_nombre: string;
        monto_cents: number;
        estado: string;
        motivo_revision: string;
    }>;
    deudas: PaginatedData<{
        id: string;
        cliente_nombre: string;
        cliente_documento: string;
        cliente_telefono: string;
        concepto: string;
        vencimiento: string;
        dias_atraso: number;
        estado: string;
        monto_cents: number;
    }>;
    cierreDiario: {
        fecha: string;
        total_cents: number;
        operaciones_count: number;
        lineas: Array<{
            canal: string;
            origen: string;
            cantidad: number;
            total_cents: number;
        }>;
    };
    aging?: {
        total_cents: number;
        tramos: Array<{
            key: string;
            label: string;
            count: number;
            total_cents: number;
        }>;
    };
    forecast30d?: {
        desde: string;
        hasta: string;
        cuotas_proximas_cents: number;
        cuotas_proximas_count: number;
        suscripciones_proximas_cents: number;
        suscripciones_proximas_count: number;
        total_proyectado_cents: number;
    };
}

function toLocalIso(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export default function ReportesIndex({
    filtros,
    resumen,
    porCuenta,
    cuentas,
    pagos,
    deudas,
    cierreDiario,
    aging,
    forecast30d,
}: ReportesProps) {
    const [desde, setDesde] = useState(filtros.desde);
    const [hasta, setHasta] = useState(filtros.hasta);
    const [cuentaId, setCuentaId] = useState(filtros.cuenta_id ? String(filtros.cuenta_id) : 'todas');
    const [estadoPago, setEstadoPago] = useState(filtros.estado_pago);
    const [searchPagos, setSearchPagos] = useState('');
    const [searchDeudas, setSearchDeudas] = useState('');

    const filteredPagos = useMemo(() => {
        const term = searchPagos.trim().toLowerCase();
        if (!term) return pagos.data;
        return pagos.data.filter(
            (p) =>
                p.pagador_raw.toLowerCase().includes(term) ||
                p.cliente_nombre.toLowerCase().includes(term) ||
                p.cuenta_nombre.toLowerCase().includes(term) ||
                p.concepto.toLowerCase().includes(term)
        );
    }, [pagos.data, searchPagos]);

    const filteredDeudas = useMemo(() => {
        const term = searchDeudas.trim().toLowerCase();
        if (!term) return deudas.data;
        return deudas.data.filter(
            (d) =>
                d.cliente_nombre.toLowerCase().includes(term) ||
                d.cliente_documento.toLowerCase().includes(term) ||
                d.concepto.toLowerCase().includes(term)
        );
    }, [deudas.data, searchDeudas]);

    const pagosSelection = useTableSelection(filteredPagos.map((p) => p.id));
    const deudasSelection = useTableSelection(filteredDeudas.map((d) => d.id));
    const cuentasSelection = useTableSelection(porCuenta.map((c) => c.id));
    const cierreSelection = useTableSelection(cierreDiario.lineas.map((_, idx) => idx));

    const applyFilters = (nextDesde: string, nextHasta: string, nextCuenta = cuentaId, nextEstado = estadoPago) => {
        router.get(
            '/reportes',
            {
                desde: nextDesde,
                hasta: nextHasta,
                cuenta_id: nextCuenta,
                estado_pago: nextEstado,
            },
            { preserveState: true, replace: true }
        );
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        applyFilters(desde, hasta);
    };

    const applyPreset = (preset: 'hoy' | '7dias' | 'mes' | 'mes_anterior') => {
        const now = new Date();
        let start = new Date(now);
        let end = new Date(now);

        if (preset === '7dias') {
            start.setDate(now.getDate() - 6);
        } else if (preset === 'mes') {
            start = new Date(now.getFullYear(), now.getMonth(), 1);
        } else if (preset === 'mes_anterior') {
            start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            end = new Date(now.getFullYear(), now.getMonth(), 0);
        }

        const nextDesde = toLocalIso(start);
        const nextHasta = toLocalIso(end);
        setDesde(nextDesde);
        setHasta(nextHasta);
        applyFilters(nextDesde, nextHasta);
    };

    const cobranzasQuery = new URLSearchParams({
        desde,
        hasta,
        cuenta_id: cuentaId,
        estado_pago: estadoPago,
    }).toString();

    const deudasQuery = new URLSearchParams({
        desde,
        hasta,
    }).toString();

    return (
        <AppLayout
            title="Reportes"
            subtitle="Reportes financieros y exportación en Excel generados en el servidor"
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <a href={`/reportes/exportar/deudas?${deudasQuery}`}>
                            <FileSpreadsheet className="h-3.5 w-3.5 text-zinc-700" />
                            Excel deudas
                        </a>
                    </Button>
                    <Button asChild variant="accent" size="sm">
                        <a href={`/reportes/exportar/cobranzas?${cobranzasQuery}`}>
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
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('hoy')}>
                                Hoy
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('7dias')}>
                                Últimos 7 días
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('mes')}>
                                Este mes
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => applyPreset('mes_anterior')}>
                                Mes anterior
                            </Button>
                        </div>

                        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end">
                            <div className="space-y-1">
                                <Label htmlFor="rep-desde" className="text-xs">Desde</Label>
                                <Input
                                    id="rep-desde"
                                    type="date"
                                    value={desde}
                                    onChange={(e) => setDesde(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="space-y-1">
                                <Label htmlFor="rep-hasta" className="text-xs">Hasta</Label>
                                <Input
                                    id="rep-hasta"
                                    type="date"
                                    value={hasta}
                                    onChange={(e) => setHasta(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Cuenta receptora</Label>
                                <Select value={cuentaId} onValueChange={setCuentaId}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="todas">Todas las cuentas</SelectItem>
                                        {cuentas.map((cuenta) => (
                                            <SelectItem key={cuenta.id} value={String(cuenta.id)}>
                                                {cuenta.nombre} ({formatProveedorLabel(cuenta.proveedor)})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-1">
                                <Label className="text-xs">Estado de pago</Label>
                                <Select value={estadoPago} onValueChange={setEstadoPago}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="todos">Todos los estados</SelectItem>
                                        <SelectItem value="auto_conciliado">Auto conciliado</SelectItem>
                                        <SelectItem value="asignado">Asignado manual</SelectItem>
                                        <SelectItem value="en_revision">En revisión</SelectItem>
                                        <SelectItem value="ignorado">Ignorado</SelectItem>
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
                            {formatSoles(resumen.cobrado_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {resumen.pagos_conciliados_count} conciliados ({resumen.pagos_auto_count} auto)
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 sm:border-t-0 sm:border-l lg:border-l-0">
                        <p className="text-xs font-medium text-neutral-500">Deudas pendientes</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-neutral-900">
                            {formatSoles(resumen.pendiente_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {resumen.deudas_pendientes_count} cuotas en el período
                        </p>
                    </div>

                    <div className="border-t border-neutral-200/80 p-5 lg:border-t-0">
                        <p className="text-xs font-medium text-neutral-500">Cartera vencida</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-red-600">
                            {formatSoles(resumen.vencido_cents)}
                        </p>
                        <p className="mt-1 text-xs text-neutral-500 tabular-nums">
                            {resumen.deudas_vencidas_count} cuotas vencidas
                        </p>
                    </div>

                    <div className="border-t border-zinc-200/80 p-5 sm:border-l lg:border-t-0 lg:border-l-0">
                        <p className="text-xs font-medium text-zinc-500">Tasa de recaudación</p>
                        <p className="mt-2 text-2xl font-bold tabular-nums text-zinc-900">
                            {resumen.tasa_recaudacion}%
                        </p>
                        <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                            En revisión: {formatSoles(resumen.en_revision_cents)}
                        </p>
                    </div>
                </section>

                <Tabs defaultValue="cobranzas">
                    <TabsList>
                        <TabsTrigger value="cobranzas" className="tabular-nums">
                            Cobranzas ({pagos.total})
                        </TabsTrigger>
                        <TabsTrigger value="deudas" className="tabular-nums">
                            Deudas y morosidad ({deudas.total})
                        </TabsTrigger>
                        <TabsTrigger value="cuentas" className="tabular-nums">
                            Por cuenta ({porCuenta.length})
                        </TabsTrigger>
                        <TabsTrigger value="cierre" className="tabular-nums">
                            Cierre de caja ({cierreDiario.fecha})
                        </TabsTrigger>
                        <TabsTrigger value="aging" className="tabular-nums">
                            Antigüedad y proyección
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="cobranzas">
                        <DataTableShell
                            searchValue={searchPagos}
                            onSearchChange={setSearchPagos}
                            searchPlaceholder="Filtrar pagador, cliente o cuenta..."
                            selectedCount={pagosSelection.selectedIds.length}
                            onClearSelection={pagosSelection.clearSelection}
                            paginated={pagos}
                            itemLabel="pagos"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={pagosSelection.allChecked}
                                                onCheckedChange={(c) => pagosSelection.toggleAll(Boolean(c))}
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
                                    {filteredPagos.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={8}
                                            title="No hay pagos en el rango seleccionado"
                                            description="Ajusta las fechas o el estado de pago para ver resultados."
                                        />
                                    ) : (
                                        filteredPagos.map((pago, index) => {
                                            const checked = pagosSelection.selectedIds.includes(pago.id);
                                            return (
                                            <TableRow key={pago.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => pagosSelection.toggleRow(pago.id)}
                                                        aria-label={`Seleccionar pago ${pago.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, pagos.from)}
                                                </TableCell>
                                                <TableCell className="text-xs text-zinc-500 tabular-nums">
                                                    {pago.fecha_pago}
                                                </TableCell>
                                                <TableCell>
                                                    <p className="font-medium text-zinc-900">{pago.pagador_raw}</p>
                                                    <p className="text-xs text-zinc-500">
                                                        {pago.cliente_nombre !== '-'
                                                            ? `${pago.cliente_nombre} · ${pago.concepto}`
                                                            : 'Sin asignar'}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs text-zinc-700">{pago.cuenta_nombre}</span>
                                                        <Badge variant="outline">
                                                            {formatProveedorLabel(pago.proveedor)}
                                                        </Badge>
                                                    </div>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        variant={
                                                            pago.estado === 'auto_conciliado' || pago.estado === 'asignado'
                                                                ? 'success'
                                                                : pago.estado === 'ignorado'
                                                                  ? 'default'
                                                                  : 'warning'
                                                        }
                                                    >
                                                        {pago.estado === 'auto_conciliado'
                                                            ? 'Automático'
                                                            : pago.estado === 'asignado'
                                                              ? 'Asignado'
                                                              : pago.estado === 'ignorado'
                                                                ? 'Ignorado'
                                                                : 'En revisión'}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                    {formatSoles(pago.monto_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button asChild size="sm" variant="outline">
                                                        <Link href="/revision">
                                                            <Eye className="h-3.5 w-3.5 text-zinc-700" />
                                                            {pago.estado === 'en_revision' ? 'Conciliar' : 'Ver'}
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

                    <TabsContent value="deudas">
                        <DataTableShell
                            searchValue={searchDeudas}
                            onSearchChange={setSearchDeudas}
                            searchPlaceholder="Filtrar cliente, DNI o concepto..."
                            selectedCount={deudasSelection.selectedIds.length}
                            onClearSelection={deudasSelection.clearSelection}
                            paginated={deudas}
                            itemLabel="deudas"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={deudasSelection.allChecked}
                                                onCheckedChange={(c) => deudasSelection.toggleAll(Boolean(c))}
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
                                    {filteredDeudas.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={9}
                                            title="No hay deudas con vencimiento en este período"
                                            description="Amplía el rango de fechas para consultar más cuotas."
                                        />
                                    ) : (
                                        filteredDeudas.map((deuda, index) => {
                                            const checked = deudasSelection.selectedIds.includes(deuda.id);
                                            return (
                                            <TableRow key={deuda.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => deudasSelection.toggleRow(deuda.id)}
                                                        aria-label={`Seleccionar deuda ${deuda.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, deudas.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <p className="font-medium text-zinc-900">{deuda.cliente_nombre}</p>
                                                    <p className="text-xs text-zinc-500 tabular-nums">
                                                        {deuda.cliente_documento !== '-' ? `DNI ${deuda.cliente_documento}` : 'Sin DNI'}
                                                    </p>
                                                </TableCell>
                                                <TableCell>{deuda.concepto}</TableCell>
                                                <TableCell className="text-xs text-zinc-600 tabular-nums">
                                                    {formatFechaCorta(deuda.vencimiento)}
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums">
                                                    {deuda.dias_atraso > 0 ? (
                                                        <span className="font-semibold text-red-600">
                                                            {deuda.dias_atraso} días
                                                        </span>
                                                    ) : (
                                                        <span className="text-zinc-400">Al día</span>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge
                                                        variant={
                                                            deuda.estado === 'pagada'
                                                                ? 'success'
                                                                : deuda.dias_atraso > 0
                                                                  ? 'destructive'
                                                                  : deuda.estado === 'en_verificacion'
                                                                    ? 'warning'
                                                                    : 'default'
                                                        }
                                                    >
                                                        {deuda.estado === 'pagada'
                                                            ? 'Pagada'
                                                            : deuda.dias_atraso > 0
                                                              ? 'Vencida'
                                                              : deuda.estado === 'en_verificacion'
                                                                ? 'En verificación'
                                                                : 'Pendiente'}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                    {formatSoles(deuda.monto_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <Button asChild size="sm" variant="outline">
                                                        <Link href={`/deudas/${deuda.id}`}>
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

                    <TabsContent value="cuentas">
                        <DataTableShell
                            title="Totales por cuenta receptora"
                            description="Solo pagos conciliados en el rango de fechas seleccionado"
                            selectedCount={cuentasSelection.selectedIds.length}
                            onClearSelection={cuentasSelection.clearSelection}
                            totalCount={porCuenta.length}
                            itemLabel="cuentas"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={cuentasSelection.allChecked}
                                                onCheckedChange={(c) => cuentasSelection.toggleAll(Boolean(c))}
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
                                    {porCuenta.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={6}
                                            title="Sin ingresos por cuenta en este período"
                                        />
                                    ) : (
                                        porCuenta.map((cuenta, index) => {
                                            const checked = cuentasSelection.selectedIds.includes(cuenta.id);
                                            return (
                                            <TableRow key={cuenta.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => cuentasSelection.toggleRow(cuenta.id)}
                                                        aria-label={`Seleccionar cuenta ${cuenta.nombre}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index)}
                                                </TableCell>
                                                <TableCell className="font-medium text-zinc-900">
                                                    {cuenta.nombre}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(cuenta.proveedor)}
                                                    </Badge>
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums text-zinc-600">
                                                    {cuenta.cantidad}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                    {formatSoles(cuenta.cobrado_cents)}
                                                </TableCell>
                                            </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </DataTableShell>
                    </TabsContent>

                    <TabsContent value="cierre">
                        <DataTableShell
                            title={`Cierre de caja diario · ${cierreDiario.fecha}`}
                            description={`Total recaudado: ${formatSoles(cierreDiario.total_cents)} en ${cierreDiario.operaciones_count} operaciones (digital + caja manual)`}
                            toolbarRight={
                                <Button asChild size="sm" variant="accent">
                                    <a href={`/reportes/exportar/cierre-diario?fecha=${cierreDiario.fecha}`}>
                                        <Download className="h-3.5 w-3.5" />
                                        Descargar cierre (.xlsx)
                                    </a>
                                </Button>
                            }
                            selectedCount={cierreSelection.selectedIds.length}
                            onClearSelection={cierreSelection.clearSelection}
                            totalCount={cierreDiario.lineas.length}
                            itemLabel="canales"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={cierreSelection.allChecked}
                                                onCheckedChange={(c) => cierreSelection.toggleAll(Boolean(c))}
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
                                    {cierreDiario.lineas.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={6}
                                            title={`No hay ingresos registrados para el ${cierreDiario.fecha}`}
                                        />
                                    ) : (
                                        cierreDiario.lineas.map((linea, idx) => {
                                            const checked = cierreSelection.selectedIds.includes(idx);
                                            return (
                                            <TableRow key={idx} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => cierreSelection.toggleRow(idx)}
                                                        aria-label={`Seleccionar canal ${linea.canal}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(idx)}
                                                </TableCell>
                                                <TableCell className="font-semibold text-zinc-900">
                                                    {linea.canal}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">{linea.origen}</Badge>
                                                </TableCell>
                                                <TableCell className="text-right tabular-nums text-zinc-600">
                                                    {linea.cantidad}
                                                </TableCell>
                                                <TableCell className="text-right font-bold tabular-nums text-emerald-700">
                                                    {formatSoles(linea.total_cents)}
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
                                        {formatSoles(forecast30d.total_proyectado_cents)}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                                        {forecast30d.desde} al {forecast30d.hasta}
                                    </p>
                                </div>
                                <div className="p-5">
                                    <p className="text-xs text-zinc-500">Cuotas emitidas por vencer</p>
                                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-900">
                                        {formatSoles(forecast30d.cuotas_proximas_cents)}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                                        {forecast30d.cuotas_proximas_count} cuotas abiertas
                                    </p>
                                </div>
                                <div className="p-5">
                                    <p className="text-xs text-zinc-500">Renovaciones recurrentes</p>
                                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">
                                        {formatSoles(forecast30d.suscripciones_proximas_cents)}
                                    </p>
                                    <p className="mt-1 text-xs text-zinc-500 tabular-nums">
                                        {forecast30d.suscripciones_proximas_count} suscripciones activas
                                    </p>
                                </div>
                            </section>
                        )}

                        {aging && (
                            <DataTableShell
                                title="Antigüedad de cartera (Aging Report)"
                                description="Distribución de saldo pendiente por tramos de atraso"
                                totalCount={aging.tramos.length}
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
                                        {aging.tramos.map((tramo, idx) => {
                                            const pct =
                                                aging.total_cents > 0
                                                    ? Math.round((tramo.total_cents / aging.total_cents) * 100)
                                                    : 0;
                                            return (
                                                <TableRow key={tramo.key}>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(idx)}
                                                    </TableCell>
                                                    <TableCell className="font-semibold text-zinc-900">
                                                        {tramo.label}
                                                    </TableCell>
                                                    <TableCell className="text-right tabular-nums text-zinc-600">
                                                        {tramo.count}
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
                                                        {formatSoles(tramo.total_cents)}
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

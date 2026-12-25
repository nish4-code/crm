import { Head, router } from '@inertiajs/react';
import {
    Check,
    ChevronsUpDown,
    RotateCcw,
    ShieldCheck,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    cn,
    formatFechaCorta,
    formatFechaHoraLima,
    formatProveedorLabel,
    formatSoles,
} from '@/lib/utils';

interface DeudaCandidata {
    id: number;
    concepto: string;
    monto_cents: number;
    vencimiento: string;
    estado?: string;
    cliente_id: number;
    cliente_nombre: string;
    cliente_documento: string | null;
}

interface PagoPendiente {
    id: number;
    pagador_raw: string | null;
    pagador_normalizado: string | null;
    monto_cents: number | null;
    codigo_seguridad: string | null;
    fecha_pago: string;
    estado: string;
    motivo_revision: string | null;
    cuenta_nombre: string;
    proveedor: string;
    deudas_empatadas: DeudaCandidata[];
}

interface PagoResuelto {
    id: number;
    pagador_raw: string | null;
    monto_cents: number | null;
    fecha_pago: string;
    resuelto_at: string | null;
    estado: string;
    motivo_revision: string | null;
    cuenta_nombre: string;
    proveedor: string;
    deuda_concepto: string | null;
    cliente_nombre: string | null;
    resuelto_por: string;
}

interface RevisionProps {
    pendientes: PagoPendiente[];
    resueltosHoy: PagoResuelto[];
    deudasDisponibles: DeudaCandidata[];
}

const motivosLabel: Record<string, string> = {
    sin_alias: 'Sin alias',
    empate: 'Empate',
    monto_distinto: 'Monto distinto',
    posible_duplicado: 'Posible duplicado',
    datos_incompletos: 'Datos incompletos',
    transferencia_propia: 'Transferencia propia',
};

const motivosIgnorar = ['Pago externo', 'Transferencia propia', 'Duplicado'];

function TriageCard({
    pago,
    deudasDisponibles,
}: {
    pago: PagoPendiente;
    deudasDisponibles: DeudaCandidata[];
}) {
    const [selectedDeudaId, setSelectedDeudaId] = useState<number | null>(null);
    const [guardarAlias, setGuardarAlias] = useState(true);
    const [comboboxOpen, setComboboxOpen] = useState(false);
    const [ignoreOpen, setIgnoreOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const exactAmountDeudas = useMemo(
        () => deudasDisponibles.filter((d) => d.monto_cents === pago.monto_cents),
        [deudasDisponibles, pago.monto_cents]
    );

    const otherDeudas = useMemo(
        () => deudasDisponibles.filter((d) => d.monto_cents !== pago.monto_cents),
        [deudasDisponibles, pago.monto_cents]
    );

    const selectedDeuda = useMemo(
        () => deudasDisponibles.find((d) => d.id === selectedDeudaId) ?? null,
        [deudasDisponibles, selectedDeudaId]
    );

    const handleAsignar = (deudaId: number) => {
        setSubmitting(true);
        router.post(
            `/revision/${pago.id}/asignar`,
            {
                deuda_id: deudaId,
                guardar_alias: guardarAlias,
            },
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
            }
        );
    };

    const handleIgnorar = (motivo: string) => {
        setSubmitting(true);
        setIgnoreOpen(false);
        router.post(
            `/revision/${pago.id}/ignorar`,
            { motivo },
            {
                preserveScroll: true,
                onFinish: () => setSubmitting(false),
            }
        );
    };

    const isEmpate = pago.motivo_revision === 'empate' && pago.deudas_empatadas.length > 0;

    return (
        <Card className="overflow-hidden border-neutral-200/90 bg-white">
            <CardHeader className="pb-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-3xl font-extrabold tracking-tight tabular-nums text-stone-900">
                                {formatSoles(pago.monto_cents)}
                            </span>
                            <Badge variant="accent">
                                {formatProveedorLabel(pago.proveedor)}
                            </Badge>
                            <Badge variant="warning">
                                {motivosLabel[pago.motivo_revision ?? ''] ?? 'En revision'}
                            </Badge>
                        </div>
                        <p className="text-sm font-semibold text-stone-900">
                            {pago.pagador_raw ?? 'Pagador no identificado'}
                        </p>
                        <p className="text-xs text-stone-500 tabular-nums">
                            {pago.cuenta_nombre} · {formatFechaHoraLima(pago.fecha_pago)}
                            {pago.codigo_seguridad ? ` · Cod. ${pago.codigo_seguridad}` : ''}
                        </p>
                    </div>

                    <Popover open={ignoreOpen} onOpenChange={setIgnoreOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="ghost" size="sm" disabled={submitting}>
                                <XCircle className="h-4 w-4 text-stone-400" />
                                Ignorar
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-56 p-1.5">
                            <p className="px-2 py-1 text-xs font-medium text-stone-500">
                                Selecciona el motivo
                            </p>
                            <div className="space-y-1">
                                {motivosIgnorar.map((motivo) => (
                                    <Button
                                        key={motivo}
                                        variant="ghost"
                                        size="sm"
                                        className="w-full justify-start font-normal"
                                        onClick={() => handleIgnorar(motivo)}
                                    >
                                        {motivo}
                                    </Button>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>
            </CardHeader>

            <CardContent className="space-y-4 border-t border-stone-100 bg-stone-50/50 pt-4">
                {isEmpate ? (
                    <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-stone-600">
                            Deudas en conflicto con el mismo monto y alias
                        </p>
                        <div className="divide-y divide-stone-100 overflow-hidden rounded-xl border border-stone-200 bg-white">
                            {pago.deudas_empatadas.map((deuda) => (
                                <div
                                    key={deuda.id}
                                    className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                                >
                                    <div className="min-w-0">
                                        <p className="text-sm font-semibold text-stone-900">
                                            {deuda.cliente_nombre}
                                        </p>
                                        <p className="text-xs text-stone-500 tabular-nums">
                                            {deuda.concepto} · Vence {formatFechaCorta(deuda.vencimiento)} ·{' '}
                                            {formatSoles(deuda.monto_cents)}
                                        </p>
                                    </div>
                                    <Button
                                        size="sm"
                                        variant="accent"
                                        disabled={submitting}
                                        onClick={() => handleAsignar(deuda.id)}
                                    >
                                        Asignar
                                    </Button>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                        <Popover open={comboboxOpen} onOpenChange={setComboboxOpen}>
                            <PopoverTrigger asChild>
                                <Button
                                    variant="outline"
                                    role="combobox"
                                    aria-expanded={comboboxOpen}
                                    className="h-10 w-full justify-between font-normal sm:flex-1"
                                >
                                    <span className="truncate">
                                        {selectedDeuda
                                            ? `${selectedDeuda.cliente_nombre} - ${selectedDeuda.concepto} (${formatSoles(selectedDeuda.monto_cents)})`
                                            : 'Buscar deuda pendiente por monto, nombre o DNI...'}
                                    </span>
                                    <ChevronsUpDown className="h-4 w-4 shrink-0 text-stone-400" />
                                </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-80 p-0">
                                <Command>
                                    <CommandInput placeholder="Buscar cliente, DNI o concepto..." />
                                    <CommandList>
                                        <CommandEmpty>No se encontraron deudas pendientes.</CommandEmpty>
                                        {exactAmountDeudas.length > 0 && (
                                            <CommandGroup heading="Mismo monto exacto">
                                                {exactAmountDeudas.map((deuda) => (
                                                    <CommandItem
                                                        key={deuda.id}
                                                        value={`${deuda.cliente_nombre} ${deuda.cliente_documento ?? ''} ${deuda.concepto}`}
                                                        onSelect={() => {
                                                            setSelectedDeudaId(deuda.id);
                                                            setComboboxOpen(false);
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                'mr-2 h-4 w-4 text-orange-600',
                                                                selectedDeudaId === deuda.id
                                                                    ? 'opacity-100'
                                                                    : 'opacity-0'
                                                            )}
                                                        />
                                                        <div className="flex flex-1 items-center justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <p className="truncate font-medium text-stone-900">
                                                                    {deuda.cliente_nombre}
                                                                </p>
                                                                <p className="truncate text-xs text-stone-500">
                                                                    {deuda.concepto}
                                                                    {deuda.cliente_documento
                                                                        ? ` · DNI ${deuda.cliente_documento}`
                                                                        : ''}
                                                                </p>
                                                            </div>
                                                            <span className="text-xs font-semibold tabular-nums text-orange-700">
                                                                {formatSoles(deuda.monto_cents)}
                                                            </span>
                                                        </div>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        )}
                                        {otherDeudas.length > 0 && (
                                            <CommandGroup heading="Otras deudas pendientes">
                                                {otherDeudas.map((deuda) => (
                                                    <CommandItem
                                                        key={deuda.id}
                                                        value={`${deuda.cliente_nombre} ${deuda.cliente_documento ?? ''} ${deuda.concepto}`}
                                                        onSelect={() => {
                                                            setSelectedDeudaId(deuda.id);
                                                            setComboboxOpen(false);
                                                        }}
                                                    >
                                                        <Check
                                                            className={cn(
                                                                'mr-2 h-4 w-4 text-orange-600',
                                                                selectedDeudaId === deuda.id
                                                                    ? 'opacity-100'
                                                                    : 'opacity-0'
                                                            )}
                                                        />
                                                        <div className="flex flex-1 items-center justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <p className="truncate font-medium text-stone-900">
                                                                    {deuda.cliente_nombre}
                                                                </p>
                                                                <p className="truncate text-xs text-stone-500">
                                                                    {deuda.concepto}
                                                                    {deuda.cliente_documento
                                                                        ? ` · DNI ${deuda.cliente_documento}`
                                                                        : ''}
                                                                </p>
                                                            </div>
                                                            <span className="text-xs font-medium tabular-nums text-stone-600">
                                                                {formatSoles(deuda.monto_cents)}
                                                            </span>
                                                        </div>
                                                    </CommandItem>
                                                ))}
                                            </CommandGroup>
                                        )}
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>

                        <Button
                            variant="accent"
                            className="h-10 px-5"
                            disabled={submitting || selectedDeudaId === null}
                            onClick={() => selectedDeudaId && handleAsignar(selectedDeudaId)}
                        >
                            Asignar
                        </Button>
                    </div>
                )}

                {pago.pagador_normalizado && (
                    <div className="flex items-center gap-2">
                        <Checkbox
                            id={`alias-${pago.id}`}
                            checked={guardarAlias}
                            onCheckedChange={(checked) => setGuardarAlias(Boolean(checked))}
                        />
                        <Label
                            htmlFor={`alias-${pago.id}`}
                            className="text-xs font-normal text-stone-600 cursor-pointer"
                        >
                            Guardar &quot;{pago.pagador_normalizado}&quot; como alias de este cliente
                        </Label>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

export default function RevisionIndex({
    pendientes,
    resueltosHoy,
    deudasDisponibles,
}: RevisionProps) {
    const handleDeshacer = (pagoId: number) => {
        router.post(`/revision/${pagoId}/deshacer`, {}, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Bandeja de revision"
            subtitle="Resuelve pagos pendientes de cualquier billetera o banco en uno o dos clics"
        >
            <Head title="Bandeja de revision" />

            <Tabs defaultValue="pendientes">
                <TabsList>
                    <TabsTrigger value="pendientes" className="tabular-nums">
                        Por revisar ({pendientes.length})
                    </TabsTrigger>
                    <TabsTrigger value="resueltos" className="tabular-nums">
                        Resueltos hoy ({resueltosHoy.length})
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="pendientes" className="space-y-4">
                    {pendientes.length === 0 ? (
                        <Card>
                            <CardContent className="flex flex-col items-center justify-center gap-3 py-14 text-center">
                                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
                                    <ShieldCheck className="h-7 w-7" />
                                </div>
                                <div>
                                    <p className="text-base font-bold text-stone-900">
                                        Todo esta conciliado
                                    </p>
                                    <p className="mt-1 text-sm text-stone-500">
                                        No hay pagos pendientes de revision en este momento.
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        pendientes.map((pago) => (
                            <TriageCard
                                key={pago.id}
                                pago={pago}
                                deudasDisponibles={deudasDisponibles}
                            />
                        ))
                    )}
                </TabsContent>

                <TabsContent value="resueltos" className="space-y-3">
                    {resueltosHoy.length === 0 ? (
                        <Card>
                            <CardContent className="py-10 text-center text-sm text-stone-500">
                                Aun no hay pagos resueltos hoy.
                            </CardContent>
                        </Card>
                    ) : (
                        resueltosHoy.map((pago) => (
                            <Card key={pago.id}>
                                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-lg font-bold tabular-nums text-stone-900">
                                                {formatSoles(pago.monto_cents)}
                                            </span>
                                            <Badge variant="accent">
                                                {formatProveedorLabel(pago.proveedor)}
                                            </Badge>
                                            <Badge
                                                variant={
                                                    pago.estado === 'ignorado' ? 'default' : 'success'
                                                }
                                            >
                                                {pago.estado === 'auto_conciliado'
                                                    ? 'Auto conciliado'
                                                    : pago.estado === 'asignado'
                                                      ? 'Asignado'
                                                      : 'Ignorado'}
                                            </Badge>
                                        </div>
                                        <p className="text-sm font-medium text-stone-800">
                                            {pago.pagador_raw ?? 'Sin pagador'}
                                            {pago.cliente_nombre ? ` -> ${pago.cliente_nombre}` : ''}
                                        </p>
                                        <p className="text-xs text-stone-500 tabular-nums">
                                            {pago.deuda_concepto ?? 'Sin deuda asociada'} ·{' '}
                                            {pago.cuenta_nombre} · {formatFechaHoraLima(pago.resuelto_at)} ·{' '}
                                            {pago.resuelto_por}
                                        </p>
                                    </div>

                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleDeshacer(pago.id)}
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Deshacer
                                    </Button>
                                </CardContent>
                            </Card>
                        ))
                    )}
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}

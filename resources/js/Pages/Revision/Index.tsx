import { Head, router } from '@inertiajs/react';
import {
    Check,
    ChevronsUpDown,
    Plus,
    RotateCcw,
    Search,
    ShieldCheck,
    Sparkles,
    Split,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConciliacionNavBar } from '@/components/ConciliacionNavBar';
import { PaginationBar } from '@/components/PaginationBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Command,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from '@/components/ui/command';
import { Input } from '@/components/ui/input';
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
import type { PaginatedData } from '@/types';

interface DeudaCandidata {
    id: string;
    concepto: string;
    monto_cents: number;
    saldo_pendiente_cents?: number;
    vencimiento: string;
    estado?: string;
    cliente_id: string;
    cliente_nombre: string;
    cliente_documento: string | null;
}

interface DeudaSugerida extends DeudaCandidata {
    score: number;
    razon: string;
}

interface PagoPendiente {
    id: string;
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
    sugerencias: DeudaSugerida[];
}

interface PagoResuelto {
    id: string;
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
    pendientes: PaginatedData<PagoPendiente>;
    resueltosHoy: PaginatedData<PagoResuelto>;
    deudasIniciales: DeudaCandidata[];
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

function InspectorPanel({
    pago,
    deudasIniciales,
}: {
    pago: PagoPendiente;
    deudasIniciales: DeudaCandidata[];
}) {
    const [selectedDeuda, setSelectedDeuda] = useState<DeudaCandidata | null>(null);
    const [guardarAlias, setGuardarAlias] = useState(true);
    const [comboboxOpen, setComboboxOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [deudasOpciones, setDeudasOpciones] = useState<DeudaCandidata[]>(deudasIniciales);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [ignoreOpen, setIgnoreOpen] = useState(false);
    const [mode, setMode] = useState<'simple' | 'multiple'>('simple');
    const [splitRows, setSplitRows] = useState<Array<{ deuda: DeudaCandidata; montoSoles: string }>>([]);
    const [excedenteSaldoFavor, setExcedenteSaldoFavor] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        setSelectedDeuda(null);
        setSplitRows([]);
        setMode('simple');
        setSearchQuery('');
    }, [pago.id]);

    useEffect(() => {
        if (!comboboxOpen && mode !== 'multiple') return;

        const controller = new AbortController();
        const timer = setTimeout(() => {
            setLoadingOptions(true);
            const params = new URLSearchParams();
            if (searchQuery.trim() !== '') {
                params.set('q', searchQuery.trim());
            }
            if (pago.monto_cents !== null) {
                params.set('monto_cents', String(pago.monto_cents));
            }

            fetch(`/buscar/deudas-disponibles?${params.toString()}`, {
                signal: controller.signal,
                headers: { Accept: 'application/json' },
            })
                .then((res) => (res.ok ? res.json() : { data: [] }))
                .then((payload: { data?: DeudaCandidata[] }) => {
                    setDeudasOpciones(payload.data ?? []);
                })
                .catch(() => {})
                .finally(() => setLoadingOptions(false));
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [comboboxOpen, mode, searchQuery, pago.monto_cents]);

    const exactAmountDeudas = useMemo(
        () => deudasOpciones.filter((d) => (d.saldo_pendiente_cents ?? d.monto_cents) === pago.monto_cents),
        [deudasOpciones, pago.monto_cents]
    );

    const otherDeudas = useMemo(
        () => deudasOpciones.filter((d) => (d.saldo_pendiente_cents ?? d.monto_cents) !== pago.monto_cents),
        [deudasOpciones, pago.monto_cents]
    );

    const splitTotalCents = splitRows.reduce((acc, row) => {
        const parsed = Math.round(Number(row.montoSoles.replace(',', '.')) * 100);
        return acc + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    }, 0);

    const addDeudaToSplit = (deuda: DeudaCandidata) => {
        if (splitRows.some((r) => r.deuda.id === deuda.id)) return;
        const saldo = deuda.saldo_pendiente_cents ?? deuda.monto_cents;
        const restantePago = Math.max(0, (pago.monto_cents ?? 0) - splitTotalCents);
        const sugerido = Math.min(saldo, restantePago > 0 ? restantePago : saldo);
        setSplitRows((prev) => [...prev, { deuda, montoSoles: (sugerido / 100).toFixed(2) }]);
    };

    const handleAsignar = (deudaId: string) => {
        setSubmitting(true);
        router.post(
            `/revision/${pago.id}/asignar`,
            { deuda_id: deudaId, guardar_alias: guardarAlias },
            { preserveScroll: true, onFinish: () => setSubmitting(false) }
        );
    };

    const handleAplicarMultiple = () => {
        const aplicaciones = splitRows
            .map((row) => ({
                deuda_id: row.deuda.id,
                monto_cents: Math.round(Number(row.montoSoles.replace(',', '.')) * 100),
            }))
            .filter((item) => Number.isFinite(item.monto_cents) && item.monto_cents > 0);

        if (aplicaciones.length === 0) return;

        setSubmitting(true);
        router.post(
            `/revision/${pago.id}/aplicar-multiple`,
            {
                aplicaciones,
                guardar_alias: guardarAlias,
                enviar_excedente_saldo_favor: excedenteSaldoFavor,
            },
            { preserveScroll: true, onFinish: () => setSubmitting(false) }
        );
    };

    const handleIgnorar = (motivo: string) => {
        setSubmitting(true);
        setIgnoreOpen(false);
        router.post(
            `/revision/${pago.id}/ignorar`,
            { motivo },
            { preserveScroll: true, onFinish: () => setSubmitting(false) }
        );
    };

    const isEmpate = pago.motivo_revision === 'empate' && pago.deudas_empatadas.length > 0;

    return (
        <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70 p-5">
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-900">
                            {formatSoles(pago.monto_cents)}
                        </span>
                        <Badge variant="accent">{formatProveedorLabel(pago.proveedor)}</Badge>
                        <Badge variant="warning">
                            {motivosLabel[pago.motivo_revision ?? ''] ?? 'En revisión'}
                        </Badge>
                    </div>
                    <p className="text-base font-semibold text-slate-900">
                        {pago.pagador_raw ?? 'Pagador no identificado'}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                        {pago.cuenta_nombre} · {formatFechaHoraLima(pago.fecha_pago)}
                        {pago.codigo_seguridad ? ` · Cód. ${pago.codigo_seguridad}` : ''}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {pago.monto_cents !== null && pago.monto_cents > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant={mode === 'multiple' ? 'accent' : 'outline'}
                            onClick={() => setMode(mode === 'multiple' ? 'simple' : 'multiple')}
                        >
                            <Split className="h-3.5 w-3.5" />
                            {mode === 'multiple' ? 'Volver a asignación rápida' : 'Parcial / múltiple'}
                        </Button>
                    )}

                    <Popover open={ignoreOpen} onOpenChange={setIgnoreOpen}>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" disabled={submitting}>
                                <XCircle className="h-3.5 w-3.5 text-slate-500" />
                                Ignorar
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-52 p-1.5">
                            <p className="px-2 py-1 text-xs font-medium text-slate-500">
                                Selecciona el motivo
                            </p>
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
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            <div className="flex-1 space-y-5 p-5">
                {mode === 'multiple' ? (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-700">
                                Distribuir {formatSoles(pago.monto_cents)} en una o varias cuotas
                            </p>
                            <div className="relative w-full sm:w-64">
                                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Filtrar deudas abiertas..."
                                    className="h-8 pl-8 text-xs"
                                />
                            </div>
                        </div>

                        <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                            {deudasOpciones.map((deuda) => (
                                <div
                                    key={deuda.id}
                                    className="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-slate-50"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-slate-900">{deuda.cliente_nombre}</p>
                                        <p className="truncate text-slate-500">
                                            {deuda.concepto} · Saldo{' '}
                                            {formatSoles(deuda.saldo_pendiente_cents ?? deuda.monto_cents)}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => addDeudaToSplit(deuda)}
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Sumar
                                    </Button>
                                </div>
                            ))}
                        </div>

                        {splitRows.length > 0 && (
                            <div className="space-y-2.5">
                                {splitRows.map((row, idx) => (
                                    <div
                                        key={row.deuda.id}
                                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-slate-900">
                                                {row.deuda.cliente_nombre}
                                            </p>
                                            <p className="truncate text-slate-500">{row.deuda.concepto}</p>
                                        </div>
                                        <Input
                                            className="h-8 w-28 text-right tabular-nums bg-white"
                                            value={row.montoSoles}
                                            onChange={(e) => {
                                                const next = [...splitRows];
                                                next[idx] = { ...row, montoSoles: e.target.value };
                                                setSplitRows(next);
                                            }}
                                        />
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            onClick={() =>
                                                setSplitRows((prev) => prev.filter((item) => item.deuda.id !== row.deuda.id))
                                            }
                                        >
                                            <Trash2 className="h-3.5 w-3.5 text-slate-500" />
                                        </Button>
                                    </div>
                                ))}

                                <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-900 tabular-nums">
                                    <span>Distribuido: {formatSoles(splitTotalCents)}</span>
                                    <span>
                                        Excedente: {formatSoles(Math.max(0, (pago.monto_cents ?? 0) - splitTotalCents))}
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`exc-${pago.id}`}
                                            checked={excedenteSaldoFavor}
                                            onCheckedChange={(c) => setExcedenteSaldoFavor(Boolean(c))}
                                        />
                                        <Label htmlFor={`exc-${pago.id}`} className="text-xs font-normal text-slate-600">
                                            Acreditar excedente como saldo a favor
                                        </Label>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="accent"
                                        disabled={
                                            submitting ||
                                            splitTotalCents <= 0 ||
                                            splitTotalCents > (pago.monto_cents ?? 0)
                                        }
                                        onClick={handleAplicarMultiple}
                                    >
                                        Aplicar distribución
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        {isEmpate && (
                            <div className="space-y-2.5">
                                <p className="text-xs font-semibold text-amber-800">
                                    Deudas en conflicto con el mismo monto y alias
                                </p>
                                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-amber-200 bg-amber-50/30">
                                    {pago.deudas_empatadas.map((deuda) => (
                                        <div
                                            key={deuda.id}
                                            className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                                        >
                                            <div>
                                                <p className="text-sm font-semibold text-slate-900">
                                                    {deuda.cliente_nombre}
                                                </p>
                                                <p className="text-xs text-slate-500 tabular-nums">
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
                        )}

                        {!isEmpate && pago.sugerencias.length > 0 && (
                            <div className="space-y-2">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Sugerencias inteligentes
                                </p>
                                <div className="grid gap-2.5 sm:grid-cols-3">
                                    {pago.sugerencias.map((sug) => (
                                        <div
                                            key={sug.id}
                                            className="flex flex-col justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/30 p-3"
                                        >
                                            <div className="space-y-0.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="truncate text-xs font-semibold text-slate-900">
                                                        {sug.cliente_nombre}
                                                    </p>
                                                    <Badge variant="accent">{sug.score}%</Badge>
                                                </div>
                                                <p className="truncate text-xs text-slate-600">{sug.concepto}</p>
                                                <p className="text-[11px] text-slate-500">{sug.razon}</p>
                                            </div>
                                            <div className="flex items-center justify-between pt-1">
                                                <span className="text-xs font-bold tabular-nums text-slate-900">
                                                    {formatSoles(sug.saldo_pendiente_cents ?? sug.monto_cents)}
                                                </span>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="accent"
                                                    disabled={submitting}
                                                    onClick={() => handleAsignar(sug.id)}
                                                >
                                                    Aplicar
                                                </Button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="space-y-2">
                            <Label className="text-xs font-semibold text-slate-700">
                                Buscar otra deuda pendiente
                            </Label>
                            <div className="flex flex-col gap-2 sm:flex-row">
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
                                                    ? `${selectedDeuda.cliente_nombre} - ${selectedDeuda.concepto} (${formatSoles(selectedDeuda.saldo_pendiente_cents ?? selectedDeuda.monto_cents)})`
                                                    : 'Buscar por cliente, DNI o concepto...'}
                                            </span>
                                            <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" />
                                        </Button>
                                    </PopoverTrigger>
                                    <PopoverContent className="w-[var(--radix-popover-trigger-width)] min-w-80 p-0">
                                        <Command shouldFilter={false}>
                                            <CommandInput
                                                placeholder="Buscar cliente, DNI o concepto..."
                                                value={searchQuery}
                                                onValueChange={setSearchQuery}
                                            />
                                            <CommandList>
                                                <CommandEmpty>
                                                    {loadingOptions
                                                        ? 'Buscando deudas...'
                                                        : 'No se encontraron deudas pendientes.'}
                                                </CommandEmpty>
                                                {exactAmountDeudas.length > 0 && (
                                                    <CommandGroup heading="Mismo monto exacto">
                                                        {exactAmountDeudas.map((deuda) => (
                                                            <CommandItem
                                                                key={deuda.id}
                                                                value={String(deuda.id)}
                                                                onSelect={() => {
                                                                    setSelectedDeuda(deuda);
                                                                    setComboboxOpen(false);
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        'mr-2 h-4 w-4 text-blue-700',
                                                                        selectedDeuda?.id === deuda.id
                                                                            ? 'opacity-100'
                                                                            : 'opacity-0'
                                                                    )}
                                                                />
                                                                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-slate-900">
                                                                            {deuda.cliente_nombre}
                                                                        </p>
                                                                        <p className="truncate text-xs text-slate-500">
                                                                            {deuda.concepto}
                                                                        </p>
                                                                    </div>
                                                                    <span className="text-xs font-bold tabular-nums text-blue-700">
                                                                        {formatSoles(deuda.saldo_pendiente_cents ?? deuda.monto_cents)}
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
                                                                value={String(deuda.id)}
                                                                onSelect={() => {
                                                                    setSelectedDeuda(deuda);
                                                                    setComboboxOpen(false);
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        'mr-2 h-4 w-4 text-blue-700',
                                                                        selectedDeuda?.id === deuda.id
                                                                            ? 'opacity-100'
                                                                            : 'opacity-0'
                                                                    )}
                                                                />
                                                                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-slate-900">
                                                                            {deuda.cliente_nombre}
                                                                        </p>
                                                                        <p className="truncate text-xs text-slate-500">
                                                                            {deuda.concepto}
                                                                        </p>
                                                                    </div>
                                                                    <span className="text-xs font-medium tabular-nums text-slate-600">
                                                                        {formatSoles(deuda.saldo_pendiente_cents ?? deuda.monto_cents)}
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
                                    disabled={submitting || selectedDeuda === null}
                                    onClick={() => selectedDeuda && handleAsignar(selectedDeuda.id)}
                                >
                                    Asignar pago
                                </Button>
                            </div>
                        </div>
                    </>
                )}

                {pago.pagador_normalizado && (
                    <div className="flex items-center gap-2 border-t border-slate-100 pt-4">
                        <Checkbox
                            id={`alias-${pago.id}`}
                            checked={guardarAlias}
                            onCheckedChange={(checked) => setGuardarAlias(Boolean(checked))}
                        />
                        <Label
                            htmlFor={`alias-${pago.id}`}
                            className="text-xs font-normal text-slate-600 cursor-pointer"
                        >
                            Recordar &quot;{pago.pagador_normalizado}&quot; como alias del cliente para futuros cobros automáticos
                        </Label>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function RevisionIndex({
    pendientes,
    resueltosHoy,
    deudasIniciales,
}: RevisionProps) {
    const [motivoFilter, setMotivoFilter] = useState<string>('todos');
    const [queueSearch, setQueueSearch] = useState('');
    const [selectedPagoId, setSelectedPagoId] = useState<string | null>(
        pendientes.data[0]?.id ?? null
    );

    const filteredPendientes = useMemo(() => {
        return pendientes.data.filter((pago) => {
            if (motivoFilter !== 'todos' && pago.motivo_revision !== motivoFilter) {
                return false;
            }
            if (queueSearch.trim() !== '') {
                const q = queueSearch.trim().toLowerCase();
                const text = `${pago.pagador_raw ?? ''} ${pago.cuenta_nombre} ${pago.monto_cents ?? ''}`.toLowerCase();
                return text.includes(q);
            }
            return true;
        });
    }, [pendientes.data, motivoFilter, queueSearch]);

    const activePago = useMemo(() => {
        return (
            filteredPendientes.find((p) => p.id === selectedPagoId) ??
            filteredPendientes[0] ??
            null
        );
    }, [filteredPendientes, selectedPagoId]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (
                event.target instanceof HTMLInputElement ||
                event.target instanceof HTMLTextAreaElement ||
                filteredPendientes.length === 0
            ) {
                return;
            }
            const currentIdx = filteredPendientes.findIndex((p) => p.id === activePago?.id);
            if (event.key.toLowerCase() === 'j' && currentIdx < filteredPendientes.length - 1) {
                setSelectedPagoId(filteredPendientes[currentIdx + 1].id);
            } else if (event.key.toLowerCase() === 'k' && currentIdx > 0) {
                setSelectedPagoId(filteredPendientes[currentIdx - 1].id);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [filteredPendientes, activePago?.id]);

    const handleDeshacer = (pagoId: string) => {
        router.post(`/revision/${pagoId}/deshacer`, {}, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Mesa de conciliación"
            subtitle="Vista dividida de alta velocidad para conciliar pagos en uno o dos clics (atajos J / K)"
        >
            <Head title="Mesa de conciliación" />

            <ConciliacionNavBar />

            <Tabs defaultValue="pendientes" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <TabsList>
                        <TabsTrigger value="pendientes" className="tabular-nums">
                            Cola por revisar ({pendientes.total})
                        </TabsTrigger>
                        <TabsTrigger value="resueltos" className="tabular-nums">
                            Resueltos hoy ({resueltosHoy.total})
                        </TabsTrigger>
                    </TabsList>

                    {pendientes.data.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[
                                { key: 'todos', label: 'Todos' },
                                { key: 'sin_alias', label: 'Sin alias' },
                                { key: 'empate', label: 'Empate' },
                                { key: 'monto_distinto', label: 'Monto distinto' },
                                { key: 'posible_duplicado', label: 'Duplicado' },
                            ].map((pill) => (
                                <Button
                                    key={pill.key}
                                    type="button"
                                    size="sm"
                                    variant={motivoFilter === pill.key ? 'accent' : 'outline'}
                                    onClick={() => setMotivoFilter(pill.key)}
                                >
                                    {pill.label}
                                </Button>
                            ))}
                        </div>
                    )}
                </div>

                <TabsContent value="pendientes" className="space-y-4">
                    {pendientes.data.length === 0 ? (
                        <Card className="border-slate-200 bg-white">
                            <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
                                <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                                    <ShieldCheck className="h-7 w-7" />
                                </div>
                                <div>
                                    <p className="text-base font-bold text-slate-900">Todo está conciliado</p>
                                    <p className="mt-1 text-sm text-slate-500">
                                        No hay pagos pendientes de revisión en este momento.
                                    </p>
                                </div>
                            </CardContent>
                        </Card>
                    ) : (
                        <>
                            <div className="grid gap-4 lg:grid-cols-12">
                                <div className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-5 xl:col-span-4">
                                    <div className="border-b border-slate-100 p-3">
                                        <div className="relative">
                                            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                                            <Input
                                                value={queueSearch}
                                                onChange={(e) => setQueueSearch(e.target.value)}
                                                placeholder="Filtrar cola por pagador o cuenta..."
                                                className="h-8 pl-8 text-xs"
                                            />
                                        </div>
                                    </div>
                                    <div className="max-h-[620px] divide-y divide-slate-100 overflow-y-auto">
                                        {filteredPendientes.length === 0 ? (
                                            <p className="p-6 text-center text-xs text-slate-500">
                                                Ningún pago coincide con el filtro actual.
                                            </p>
                                        ) : (
                                            filteredPendientes.map((pago) => {
                                                const isSelected = activePago?.id === pago.id;
                                                return (
                                                    <button
                                                        key={pago.id}
                                                        type="button"
                                                        onClick={() => setSelectedPagoId(pago.id)}
                                                        className={cn(
                                                            'w-full px-4 py-3 text-left transition-colors cursor-pointer',
                                                            isSelected
                                                                ? 'border-l-2 border-blue-700 bg-blue-50/60'
                                                                : 'hover:bg-slate-50'
                                                        )}
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-base font-bold tabular-nums text-slate-900">
                                                                {formatSoles(pago.monto_cents)}
                                                            </span>
                                                            <Badge variant="warning">
                                                                {motivosLabel[pago.motivo_revision ?? ''] ?? 'Revisión'}
                                                            </Badge>
                                                        </div>
                                                        <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                                                            {pago.pagador_raw ?? 'Pagador no identificado'}
                                                        </p>
                                                        <p className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums">
                                                            {pago.cuenta_nombre} · {formatFechaHoraLima(pago.fecha_pago)}
                                                        </p>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                <div className="lg:col-span-7 xl:col-span-8">
                                    {activePago ? (
                                        <InspectorPanel pago={activePago} deudasIniciales={deudasIniciales} />
                                    ) : (
                                        <Card className="border-slate-200 bg-white">
                                            <CardContent className="py-16 text-center text-sm text-slate-500">
                                                Selecciona un pago de la cola para conciliarlo.
                                            </CardContent>
                                        </Card>
                                    )}
                                </div>
                            </div>

                            <PaginationBar paginated={pendientes} />
                        </>
                    )}
                </TabsContent>

                <TabsContent value="resueltos" className="space-y-3">
                    {resueltosHoy.data.length === 0 ? (
                        <Card className="border-slate-200 bg-white">
                            <CardContent className="py-10 text-center text-sm text-slate-500">
                                Aún no hay pagos resueltos hoy.
                            </CardContent>
                        </Card>
                    ) : (
                        <>
                            {resueltosHoy.data.map((pago) => (
                                <Card key={pago.id} className="border-slate-200 bg-white">
                                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-lg font-bold tabular-nums text-slate-900">
                                                    {formatSoles(pago.monto_cents)}
                                                </span>
                                                <Badge variant="accent">
                                                    {formatProveedorLabel(pago.proveedor)}
                                                </Badge>
                                                <Badge variant={pago.estado === 'ignorado' ? 'default' : 'success'}>
                                                    {pago.estado === 'auto_conciliado'
                                                        ? 'Automático'
                                                        : pago.estado === 'asignado'
                                                          ? 'Asignado'
                                                          : 'Ignorado'}
                                                </Badge>
                                            </div>
                                            <p className="text-sm font-medium text-slate-800">
                                                {pago.pagador_raw ?? 'Sin pagador'}
                                                {pago.cliente_nombre ? ` -> ${pago.cliente_nombre}` : ''}
                                            </p>
                                            <p className="text-xs text-slate-500 tabular-nums">
                                                {pago.deuda_concepto ?? 'Sin deuda asociada'} · {pago.cuenta_nombre} ·{' '}
                                                {formatFechaHoraLima(pago.resuelto_at)} · {pago.resuelto_por}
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
                            ))}
                            <PaginationBar paginated={resueltosHoy} />
                        </>
                    )}
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}

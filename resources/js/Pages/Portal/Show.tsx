import { Head, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    FileCheck2,
    Lock,
    Printer,
    ReceiptText,
    Send,
    ShieldCheck,
    Wallet,
} from 'lucide-react';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { FileDropzone } from '@/components/FileDropzone';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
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
import { cn, formatFechaCorta, formatProveedorLabel, formatSoles } from '@/lib/utils';
import { v } from '@/lib/validation';
import type { SharedProps } from '@/types';

interface PortalDeuda {
    id: string;
    concepto: string;
    monto_cents: number;
    monto_pagado_cents: number;
    saldo_pendiente_cents: number;
    vencimiento: string;
    vencida: boolean;
    estado: string;
    pagada_at: string | null;
}

interface PortalCuenta {
    id: string;
    nombre: string;
    proveedor: string;
    identificador: string;
    titular: string | null;
}

interface PortalVoucher {
    id: string;
    deuda_concepto: string;
    canal: string;
    numero_operacion: string | null;
    monto_cents: number;
    estado: string;
    motivo_rechazo: string | null;
    created_at: string | null;
}

interface PortalProps {
    token: string;
    empresa: {
        nombre: string;
        ruc: string | null;
    };
    cliente: {
        nombre_completo: string;
        documento: string | null;
        saldo_favor_cents: number;
    };
    pendienteCents: number;
    vencidoCents?: number;
    pagadoCents?: number;
    deudas: PortalDeuda[];
    cuentasPago?: PortalCuenta[];
    vouchers?: PortalVoucher[];
}

export default function PortalShow({
    token,
    empresa,
    cliente,
    pendienteCents,
    vencidoCents = 0,
    pagadoCents = 0,
    deudas,
    cuentasPago = [],
    vouchers = [],
}: PortalProps) {
    const { props } = usePage<SharedProps>();
    const [filter, setFilter] = useState<'todas' | 'pendientes' | 'pagadas'>('todas');
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const formSectionRef = useRef<HTMLDivElement | null>(null);

    const openDeudas = useMemo(
        () =>
            deudas.filter(
                (d) =>
                    d.estado === 'pendiente' ||
                    d.estado === 'parcialmente_pagada' ||
                    d.estado === 'en_verificacion'
            ),
        [deudas]
    );

    const filteredDeudas = useMemo(() => {
        if (filter === 'pendientes') return openDeudas;
        if (filter === 'pagadas') return deudas.filter((d) => d.estado === 'pagada');
        return deudas;
    }, [deudas, openDeudas, filter]);

    const voucherForm = useForm<{
        deuda_id: string;
        canal: string;
        numero_operacion: string;
        monto_soles: string;
        notas: string;
        archivo: File | null;
    }>({
        deuda_id: openDeudas[0]?.id ?? 'none',
        canal: cuentasPago[0]?.proveedor ?? 'yape',
        numero_operacion: '',
        monto_soles: openDeudas[0]
            ? ((openDeudas[0].saldo_pendiente_cents > 0 ? openDeudas[0].saldo_pendiente_cents : openDeudas[0].monto_cents) / 100).toFixed(2)
            : '',
        notas: '',
        archivo: null,
    });

    const validation = useClientValidation<typeof voucherForm.data>({
        numero_operacion: [v.required('Ingresa el número o código de operación.'), v.minLength(4)],
        monto_soles: [v.required('Ingresa el monto transferido.'), v.money()],
    });

    const handleSelectDeudaToPay = (deuda: PortalDeuda) => {
        const saldo = deuda.saldo_pendiente_cents > 0 ? deuda.saldo_pendiente_cents : deuda.monto_cents;
        voucherForm.setData({
            ...voucherForm.data,
            deuda_id: deuda.id,
            monto_soles: (saldo / 100).toFixed(2),
        });
        validation.validateField('monto_soles', (saldo / 100).toFixed(2));
        formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    const handleCopy = async (id: string, value: string) => {
        await navigator.clipboard.writeText(value);
        setCopiedId(id);
        setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    };

    const handleSendVoucher = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(voucherForm.data)) return;
        voucherForm.transform((data) => ({
            ...data,
            deuda_id: data.deuda_id === 'none' ? '' : data.deuda_id,
        }));
        voucherForm.post(`/portal/${token}/voucher`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                voucherForm.reset('numero_operacion', 'notas', 'archivo');
                validation.clear();
            },
        });
    };

    const vencidasCount = deudas.filter((d) => d.vencida).length;
    const alDia = pendienteCents === 0;

    return (
        <div className="min-h-screen bg-[#fafafa] text-zinc-900">
            <Head title={`${empresa.nombre} · Portal de pagos`} />

            <header className="bg-[#09090b] text-white">
                <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/90 pb-5">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-sm">
                                <Wallet className="h-5 w-5" />
                            </div>
                            <div>
                                <h1 className="text-base font-bold tracking-tight text-white">{empresa.nombre}</h1>
                                <p className="text-xs text-zinc-400">
                                    Portal de estado de cuenta{empresa.ruc ? ` · RUC ${empresa.ruc}` : ''}
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/90 px-3 py-1.5 text-xs text-zinc-300">
                            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Enlace seguro de autogestión</span>
                        </div>
                    </div>

                    <div className="mt-6 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                {alDia ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Cuenta al día
                                    </span>
                                ) : vencidasCount > 0 ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-300 ring-1 ring-red-500/30">
                                        <AlertTriangle className="h-3.5 w-3.5" />
                                        {vencidasCount === 1 ? '1 cuota vencida' : `${vencidasCount} cuotas vencidas`}
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-200 ring-1 ring-zinc-700">
                                        <Clock className="h-3.5 w-3.5" />
                                        {openDeudas.length === 1 ? '1 cuota pendiente' : `${openDeudas.length} cuotas pendientes`}
                                    </span>
                                )}
                                {cliente.documento && (
                                    <span className="text-xs text-zinc-400 tabular-nums">
                                        DNI / RUC {cliente.documento}
                                    </span>
                                )}
                            </div>
                            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                                Hola, {cliente.nombre_completo}
                            </h2>
                            <p className="max-w-xl text-sm text-zinc-400">
                                Revisa tus cuotas, descarga tus recibos internos y reporta tus pagos por Yape, Plin o transferencia en segundos.
                            </p>
                        </div>

                        {pendienteCents > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                className="h-10 bg-white px-5 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
                                onClick={() =>
                                    formSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
                                }
                            >
                                <Send className="h-3.5 w-3.5" />
                                Reportar pago ahora
                            </Button>
                        )}
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
                            <p className="text-xs text-zinc-400">Saldo pendiente total</p>
                            <p className="mt-1.5 text-2xl font-bold tabular-nums text-white">
                                {formatSoles(pendienteCents)}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                                {vencidoCents > 0
                                    ? `Incluye ${formatSoles(vencidoCents)} vencido`
                                    : 'Sin cargos vencidos'}
                            </p>
                        </div>

                        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
                            <p className="text-xs text-zinc-400">Saldo a favor disponible</p>
                            <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-400">
                                {formatSoles(cliente.saldo_favor_cents)}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                                Se aplica automáticamente a futuras cuotas
                            </p>
                        </div>

                        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
                            <p className="text-xs text-zinc-400">Total pagado histórico</p>
                            <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-100">
                                {formatSoles(pagadoCents)}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                                {deudas.filter((d) => d.estado === 'pagada').length} cuotas liquidadas
                            </p>
                        </div>
                    </div>
                </div>
            </header>

            <main className="w-full px-4 py-8 sm:px-6 lg:px-8">
                {props.flash?.success && (
                    <div className="mb-6 flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{props.flash.success}</span>
                    </div>
                )}

                <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                    <div className="space-y-6 lg:col-span-8">
                        <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-5 py-4">
                                <div>
                                    <h3 className="text-sm font-semibold text-zinc-950">Detalle de cuotas</h3>
                                    <p className="text-xs text-zinc-500">
                                        Selecciona una cuota pendiente para reportar tu pago o descarga tus recibos.
                                    </p>
                                </div>
                                <div className="inline-flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
                                    {[
                                        { value: 'todas', label: 'Todas', count: deudas.length },
                                        { value: 'pendientes', label: 'Pendientes', count: openDeudas.length },
                                        {
                                            value: 'pagadas',
                                            label: 'Pagadas',
                                            count: deudas.filter((d) => d.estado === 'pagada').length,
                                        },
                                    ].map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setFilter(opt.value as 'todas' | 'pendientes' | 'pagadas')}
                                            className={cn(
                                                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                                                filter === opt.value
                                                    ? 'bg-zinc-900 text-white shadow-xs'
                                                    : 'text-zinc-600 hover:bg-white hover:text-zinc-900'
                                            )}
                                        >
                                            <span>{opt.label}</span>
                                            <span
                                                className={cn(
                                                    'tabular-nums text-[11px]',
                                                    filter === opt.value ? 'text-zinc-300' : 'text-zinc-400'
                                                )}
                                            >
                                                {opt.count}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">#</TableHead>
                                        <TableHead>Concepto</TableHead>
                                        <TableHead>Vencimiento</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead className="text-right">Saldo</TableHead>
                                        <TableHead className="text-right">Acción</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredDeudas.length === 0 ? (
                                        <TableRow className="hover:bg-transparent">
                                            <TableCell colSpan={6} className="py-12 text-center">
                                                <div className="mx-auto flex max-w-xs flex-col items-center gap-1.5">
                                                    <ReceiptText className="h-7 w-7 text-zinc-300" />
                                                    <p className="text-sm font-medium text-zinc-700">
                                                        No hay cuotas en esta vista
                                                    </p>
                                                    <p className="text-xs text-zinc-500">
                                                        Cambia el filtro superior para ver tu historial completo.
                                                    </p>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        filteredDeudas.map((deuda, idx) => {
                                            const isOpen =
                                                deuda.estado === 'pendiente' ||
                                                deuda.estado === 'parcialmente_pagada' ||
                                                deuda.estado === 'en_verificacion';
                                            const pct = Math.min(
                                                100,
                                                Math.round((deuda.monto_pagado_cents / Math.max(1, deuda.monto_cents)) * 100)
                                            );

                                            return (
                                                <TableRow key={deuda.id}>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {idx + 1}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-semibold text-zinc-900">{deuda.concepto}</p>
                                                        <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums">
                                                            <span>Total {formatSoles(deuda.monto_cents)}</span>
                                                            {deuda.estado === 'parcialmente_pagada' && (
                                                                <>
                                                                    <span>·</span>
                                                                    <span className="text-zinc-700">Pagado {pct}%</span>
                                                                </>
                                                            )}
                                                        </div>
                                                        {deuda.estado === 'parcialmente_pagada' && (
                                                            <div className="mt-1.5 h-1 w-28 overflow-hidden rounded-full bg-zinc-100">
                                                                <div
                                                                    className="h-full rounded-full bg-zinc-900"
                                                                    style={{ width: `${pct}%` }}
                                                                />
                                                            </div>
                                                        )}
                                                    </TableCell>
                                                    <TableCell
                                                        className={cn(
                                                            'text-xs tabular-nums',
                                                            deuda.vencida ? 'font-semibold text-red-600' : 'text-zinc-600'
                                                        )}
                                                    >
                                                        {formatFechaCorta(deuda.vencimiento)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant={
                                                                deuda.estado === 'pagada'
                                                                    ? 'success'
                                                                    : deuda.estado === 'parcialmente_pagada'
                                                                      ? 'accent'
                                                                      : deuda.vencida
                                                                        ? 'destructive'
                                                                        : 'default'
                                                            }
                                                        >
                                                            {deuda.estado === 'pagada'
                                                                ? 'Pagada'
                                                                : deuda.estado === 'parcialmente_pagada'
                                                                  ? 'Parcial'
                                                                  : deuda.vencida
                                                                    ? 'Vencida'
                                                                    : 'Pendiente'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                        {formatSoles(
                                                            isOpen
                                                                ? deuda.saldo_pendiente_cents > 0
                                                                    ? deuda.saldo_pendiente_cents
                                                                    : deuda.monto_cents
                                                                : 0
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            {isOpen && (
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="accent"
                                                                    onClick={() => handleSelectDeudaToPay(deuda)}
                                                                >
                                                                    Pagar
                                                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                                                </Button>
                                                            )}
                                                            {deuda.monto_pagado_cents > 0 && (
                                                                <Button asChild size="sm" variant="outline">
                                                                    <a
                                                                        href={`/portal/${token}/recibo/${deuda.id}`}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                    >
                                                                        <Printer className="h-3.5 w-3.5" />
                                                                        Recibo
                                                                    </a>
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })
                                    )}
                                </TableBody>
                            </Table>
                        </div>

                        {vouchers.length > 0 && (
                            <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
                                <div className="border-b border-zinc-100 px-5 py-4">
                                    <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                                        <FileCheck2 className="h-4 w-4 text-zinc-700" />
                                        Comprobantes enviados ({vouchers.length})
                                    </h3>
                                    <p className="text-xs text-zinc-500">
                                        Seguimiento en tiempo real de tus pagos reportados.
                                    </p>
                                </div>
                                <div className="divide-y divide-zinc-100">
                                    {vouchers.map((item) => (
                                        <div
                                            key={item.id}
                                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
                                        >
                                            <div className="space-y-0.5">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-zinc-900">
                                                        {item.deuda_concepto}
                                                    </span>
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(item.canal)}
                                                    </Badge>
                                                </div>
                                                <p className="text-zinc-500 tabular-nums">
                                                    {item.numero_operacion ? `Op. ${item.numero_operacion}` : 'Sin operación'}
                                                    {item.created_at ? ` · ${item.created_at}` : ''}
                                                </p>
                                                {item.motivo_rechazo && (
                                                    <p className="text-red-600">Observación: {item.motivo_rechazo}</p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className="font-bold tabular-nums text-zinc-900">
                                                    {formatSoles(item.monto_cents)}
                                                </span>
                                                <Badge
                                                    variant={
                                                        item.estado === 'aprobado'
                                                            ? 'success'
                                                            : item.estado === 'rechazado'
                                                              ? 'destructive'
                                                              : 'warning'
                                                    }
                                                >
                                                    {item.estado === 'aprobado'
                                                        ? 'Aprobado'
                                                        : item.estado === 'rechazado'
                                                          ? 'Rechazado'
                                                          : 'En verificación'}
                                                </Badge>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="space-y-6 lg:col-span-4 lg:sticky lg:top-6">
                        {cuentasPago.length > 0 && (
                            <Card className="rounded-2xl border-zinc-200 bg-white shadow-xs">
                                <CardHeader className="pb-3">
                                    <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                                        <CreditCard className="h-4 w-4 text-zinc-700" />
                                        Medios de pago oficiales
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Copia el número o cuenta para realizar tu abono.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-2.5">
                                    {cuentasPago.map((cuenta) => (
                                        <div
                                            key={cuenta.id}
                                            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(cuenta.proveedor)}
                                                    </Badge>
                                                    <span className="truncate text-xs font-semibold text-zinc-900">
                                                        {cuenta.nombre}
                                                    </span>
                                                </div>
                                                <p className="mt-1 font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                                                    {cuenta.identificador}
                                                </p>
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                className="h-8 shrink-0 px-2.5 text-xs"
                                                onClick={() => handleCopy(cuenta.id, cuenta.identificador)}
                                            >
                                                {copiedId === cuenta.id ? (
                                                    <>
                                                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                                                        Copiado
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy className="h-3.5 w-3.5" />
                                                        Copiar
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        )}

                        <div ref={formSectionRef}>
                            <Card className="overflow-hidden rounded-2xl border-zinc-200 bg-white shadow-xs">
                                <CardHeader className="border-b border-zinc-100 bg-zinc-50/70 pb-3.5">
                                    <CardTitle className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                                        <Send className="h-4 w-4 text-zinc-700" />
                                        Reportar pago realizado
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Adjunta tu captura o ingresa el número de operación para validación rápida.
                                    </CardDescription>
                                </CardHeader>
                                <CardContent className="pt-4">
                                    <form onSubmit={handleSendVoucher} noValidate className="space-y-3.5">
                                        {openDeudas.length > 0 && (
                                            <FormField label="Cuota a pagar">
                                                <Select
                                                    value={voucherForm.data.deuda_id}
                                                    onValueChange={(val) => {
                                                        const found = openDeudas.find((d) => d.id === val);
                                                        const saldo = found
                                                            ? found.saldo_pendiente_cents > 0
                                                                ? found.saldo_pendiente_cents
                                                                : found.monto_cents
                                                            : null;
                                                        voucherForm.setData({
                                                            ...voucherForm.data,
                                                            deuda_id: val,
                                                            monto_soles: saldo ? (saldo / 100).toFixed(2) : voucherForm.data.monto_soles,
                                                        });
                                                    }}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Selecciona una cuota" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="none">Abono general</SelectItem>
                                                        {openDeudas.map((d) => (
                                                            <SelectItem key={d.id} value={d.id}>
                                                                {d.concepto} (
                                                                {formatSoles(
                                                                    d.saldo_pendiente_cents > 0
                                                                        ? d.saldo_pendiente_cents
                                                                        : d.monto_cents
                                                                )}
                                                                )
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            </FormField>
                                        )}

                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <FormField label="Canal" required>
                                                <Select
                                                    value={voucherForm.data.canal}
                                                    onValueChange={(v) => voucherForm.setData('canal', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="yape">Yape</SelectItem>
                                                        <SelectItem value="plin">Plin</SelectItem>
                                                        <SelectItem value="bcp">BCP</SelectItem>
                                                        <SelectItem value="bbva">BBVA</SelectItem>
                                                        <SelectItem value="interbank">Interbank</SelectItem>
                                                        <SelectItem value="scotiabank">Scotiabank</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            </FormField>

                                            <FormField
                                                label="Monto (S/)"
                                                htmlFor="portal-monto"
                                                required
                                                error={validation.getError('monto_soles', voucherForm.errors)}
                                            >
                                                <Input
                                                    id="portal-monto"
                                                    placeholder="70.00"
                                                    inputMode="decimal"
                                                    className={errorRing(validation.getError('monto_soles', voucherForm.errors))}
                                                    value={voucherForm.data.monto_soles}
                                                    onChange={(e) => {
                                                        voucherForm.setData('monto_soles', e.target.value);
                                                        validation.validateField('monto_soles', e.target.value);
                                                    }}
                                                />
                                            </FormField>
                                        </div>

                                        <FormField
                                            label="N° de operación"
                                            htmlFor="portal-op"
                                            required
                                            error={validation.getError('numero_operacion', voucherForm.errors)}
                                        >
                                            <Input
                                                id="portal-op"
                                                placeholder="Ej. 00459182"
                                                className={errorRing(validation.getError('numero_operacion', voucherForm.errors))}
                                                value={voucherForm.data.numero_operacion}
                                                onChange={(e) => {
                                                    voucherForm.setData('numero_operacion', e.target.value);
                                                    validation.validateField('numero_operacion', e.target.value);
                                                }}
                                            />
                                        </FormField>

                                        <FormField
                                            label="Captura o comprobante (opcional)"
                                            htmlFor="portal-archivo"
                                            error={voucherForm.errors.archivo}
                                        >
                                            <FileDropzone
                                                id="portal-archivo"
                                                file={voucherForm.data.archivo}
                                                onChange={(file) => voucherForm.setData('archivo', file)}
                                                accept=".jpg,.jpeg,.png,.webp,.pdf"
                                                helperText="Imagen JPG, PNG o PDF (máx. 4 MB)"
                                            />
                                        </FormField>

                                        <Button
                                            type="submit"
                                            variant="accent"
                                            className="h-10 w-full"
                                            disabled={voucherForm.processing}
                                        >
                                            <Send className="h-3.5 w-3.5" />
                                            {voucherForm.processing ? 'Enviando comprobante...' : 'Enviar comprobante'}
                                        </Button>
                                    </form>
                                </CardContent>
                            </Card>
                        </div>
                    </div>
                </div>
            </main>

            <footer className="border-t border-zinc-200 bg-white py-5 text-center text-xs text-zinc-500">
                <div className="flex w-full flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
                    <span>{empresa.nombre} · Portal de pagos impulsado por Kobra</span>
                    <span className="inline-flex items-center gap-1.5 text-zinc-400">
                        <Lock className="h-3.5 w-3.5" />
                        Conexión cifrada · Horario America/Lima
                    </span>
                </div>
            </footer>
        </div>
    );
}

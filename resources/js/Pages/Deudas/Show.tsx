import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, Ban, Banknote, Printer, Send, User } from 'lucide-react';
import type { FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatFechaCorta, formatSoles } from '@/lib/utils';

interface DeudaShowProps {
    deuda: {
        id: string;
        concepto: string;
        monto_cents: number;
        monto_pagado_cents: number;
        saldo_pendiente_cents: number;
        vencimiento: string;
        vencida: boolean;
        estado: string;
        pagada_at: string | null;
        plan_nombre: string | null;
    };
    cliente: {
        id: string;
        nombre_completo: string;
        documento: string | null;
        telefono: string | null;
        saldo_favor_cents: number;
        portal_url: string | null;
    };
    aplicaciones: Array<{
        id: string;
        monto_aplicado_cents: number;
        tipo: string;
        notas: string | null;
        pagador: string;
        proveedor: string;
        usuario: string;
        created_at: string | null;
    }>;
    auditoria: Array<{
        id: string;
        evento: string;
        usuario: string;
        metadata: Record<string, unknown> | null;
        created_at: string | null;
    }>;
    notificaciones: Array<{
        id: string;
        canal: string;
        destino: string;
        mensaje: string;
        estado: string;
        enviada_at: string | null;
    }>;
}

export default function DeudasShow({
    deuda,
    cliente,
    aplicaciones,
    auditoria,
    notificaciones,
}: DeudaShowProps) {
    const isOpen =
        deuda.estado === 'pendiente' ||
        deuda.estado === 'parcialmente_pagada' ||
        deuda.estado === 'en_verificacion';

    const pct = Math.min(100, Math.round((deuda.monto_pagado_cents / Math.max(1, deuda.monto_cents)) * 100));

    const payForm = useForm({
        monto_soles: ((deuda.saldo_pendiente_cents > 0 ? deuda.saldo_pendiente_cents : deuda.monto_cents) / 100).toFixed(2),
        metodo: 'efectivo',
        nota: '',
    });

    const editForm = useForm({
        concepto: deuda.concepto,
        vencimiento: deuda.vencimiento,
    });

    const handlePay = (event: FormEvent) => {
        event.preventDefault();
        payForm.post(`/deudas/${deuda.id}/pagar-manual`, { preserveScroll: true });
    };

    const handleUpdate = (event: FormEvent) => {
        event.preventDefault();
        editForm.put(`/deudas/${deuda.id}`, { preserveScroll: true });
    };

    return (
        <AppLayout
            title={`Deuda #${deuda.id} · ${deuda.concepto}`}
            subtitle={`Cliente: ${cliente.nombre_completo} · Vence ${formatFechaCorta(deuda.vencimiento)}`}
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <Link href="/deudas">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Cartera
                        </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                        <a href={`/deudas/${deuda.id}/recibo`} target="_blank" rel="noreferrer">
                            <Printer className="h-3.5 w-3.5 text-emerald-600" />
                            Recibo PDF
                        </a>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                        <Link href={`/clientes/${cliente.id}`}>
                            <User className="h-3.5 w-3.5" />
                            Ficha del cliente
                        </Link>
                    </Button>
                    {isOpen && (
                        <>
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                    router.post(`/cobranza/deudas/${deuda.id}/recordatorio`, { canal: 'whatsapp' }, { preserveScroll: true })
                                }
                            >
                                <Send className="h-3.5 w-3.5 text-emerald-600" />
                                Recordatorio
                            </Button>
                            <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => router.patch(`/deudas/${deuda.id}/anular`, {}, { preserveScroll: true })}
                            >
                                <Ban className="h-3.5 w-3.5" />
                                Anular
                            </Button>
                        </>
                    )}
                </div>
            }
        >
            <Head title={`Kobra · Deuda #${deuda.id}`} />

            <div className="space-y-5">
                <Card className="border-slate-200 bg-white">
                    <CardContent className="grid gap-6 p-5 lg:grid-cols-12 lg:items-center">
                        <div className="space-y-2 lg:col-span-6">
                            <div className="flex items-center gap-2">
                                <Badge
                                    variant={
                                        deuda.estado === 'pagada'
                                            ? 'success'
                                            : deuda.estado === 'anulada'
                                              ? 'outline'
                                              : deuda.estado === 'parcialmente_pagada'
                                                ? 'accent'
                                                : deuda.vencida
                                                  ? 'destructive'
                                                  : 'default'
                                    }
                                >
                                    {deuda.estado === 'pagada'
                                        ? 'Pagada'
                                        : deuda.estado === 'anulada'
                                          ? 'Anulada'
                                          : deuda.estado === 'parcialmente_pagada'
                                            ? 'Parcialmente pagada'
                                            : deuda.vencida
                                              ? 'Vencida'
                                              : 'Pendiente'}
                                </Badge>
                                {deuda.plan_nombre && <Badge variant="outline">{deuda.plan_nombre}</Badge>}
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                            </div>
                            <p className="text-xs text-slate-500 tabular-nums">
                                {pct}% cubierto · Pagado {formatSoles(deuda.monto_pagado_cents)} de{' '}
                                {formatSoles(deuda.monto_cents)}
                            </p>
                        </div>

                        <div className="grid grid-cols-3 gap-4 lg:col-span-6">
                            <div>
                                <p className="text-xs text-slate-500">Monto original</p>
                                <p className="text-lg font-bold tabular-nums text-slate-900">
                                    {formatSoles(deuda.monto_cents)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Pagado</p>
                                <p className="text-lg font-bold tabular-nums text-emerald-700">
                                    {formatSoles(deuda.monto_pagado_cents)}
                                </p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Saldo pendiente</p>
                                <p className="text-lg font-bold tabular-nums text-blue-700">
                                    {formatSoles(deuda.saldo_pendiente_cents)}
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
                                                <Label htmlFor="det-monto" className="text-xs">Monto (S/)</Label>
                                                <Input
                                                    id="det-monto"
                                                    value={payForm.data.monto_soles}
                                                    onChange={(e) => payForm.setData('monto_soles', e.target.value)}
                                                    required
                                                />
                                            </div>
                                            <div className="space-y-1">
                                                <Label className="text-xs">Método</Label>
                                                <Select
                                                    value={payForm.data.metodo}
                                                    onValueChange={(v) => payForm.setData('metodo', v)}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="efectivo">Efectivo en caja</SelectItem>
                                                        <SelectItem value="transferencia">Transferencia bancaria</SelectItem>
                                                        <SelectItem value="yape_manual">Yape manual</SelectItem>
                                                        <SelectItem value="plin_manual">Plin manual</SelectItem>
                                                        {cliente.saldo_favor_cents > 0 && (
                                                            <SelectItem value="saldo_favor">
                                                                Saldo a favor ({formatSoles(cliente.saldo_favor_cents)})
                                                            </SelectItem>
                                                        )}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor="det-nota" className="text-xs">Referencia / nota</Label>
                                            <Input
                                                id="det-nota"
                                                placeholder="Ej. Operación 004128"
                                                value={payForm.data.nota}
                                                onChange={(e) => payForm.setData('nota', e.target.value)}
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
                                        <Label htmlFor="edit-concepto" className="text-xs">Concepto</Label>
                                        <Input
                                            id="edit-concepto"
                                            value={editForm.data.concepto}
                                            onChange={(e) => editForm.setData('concepto', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-venc" className="text-xs">Fecha de vencimiento</Label>
                                        <Input
                                            id="edit-venc"
                                            type="date"
                                            value={editForm.data.vencimiento}
                                            onChange={(e) => editForm.setData('vencimiento', e.target.value)}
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
                                    Libro de aplicaciones ({aplicaciones.length})
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Pagos conciliados y abonos imputados a esta deuda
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
                                        {aplicaciones.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={4} className="py-6 text-center text-xs text-slate-500">
                                                    Sin aplicaciones registradas en libro mayor.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            aplicaciones.map((ap) => (
                                                <TableRow key={ap.id}>
                                                    <TableCell className="text-xs tabular-nums text-slate-500">
                                                        {ap.created_at ?? '-'}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-medium text-slate-900">{ap.pagador}</p>
                                                        <p className="text-xs text-slate-500">{ap.notas ?? ap.usuario}</p>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={ap.tipo === 'reversion' ? 'destructive' : 'success'}>
                                                            {ap.tipo}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums">
                                                        {formatSoles(ap.monto_aplicado_cents)}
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
                                    Auditoría y recordatorios ({auditoria.length + notificaciones.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="divide-y divide-slate-100 py-0 text-xs">
                                {auditoria.length === 0 && notificaciones.length === 0 ? (
                                    <p className="py-5 text-slate-500">Sin eventos adicionales registrados.</p>
                                ) : (
                                    <>
                                        {auditoria.map((ev) => (
                                            <div key={`aud-${ev.id}`} className="flex items-center justify-between py-2.5">
                                                <div>
                                                    <p className="font-semibold text-slate-800">{ev.evento}</p>
                                                    <p className="text-slate-500">Por {ev.usuario}</p>
                                                </div>
                                                <span className="tabular-nums text-slate-400">{ev.created_at}</span>
                                            </div>
                                        ))}
                                        {notificaciones.map((n) => (
                                            <div key={`not-${n.id}`} className="flex items-center justify-between py-2.5">
                                                <div className="min-w-0 pr-3">
                                                    <p className="font-semibold text-slate-800">
                                                        Recordatorio ({n.canal})
                                                    </p>
                                                    <p className="truncate text-slate-500">{n.mensaje}</p>
                                                </div>
                                                <span className="shrink-0 tabular-nums text-slate-400">{n.enviada_at}</span>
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

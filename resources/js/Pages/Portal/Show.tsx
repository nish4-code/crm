import { Head, useForm, usePage } from '@inertiajs/react';
import { Printer, Send, Wallet } from 'lucide-react';
import type { FormEvent } from 'react';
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
    deudas: PortalDeuda[];
}

export default function PortalShow({ token, empresa, cliente, pendienteCents, deudas }: PortalProps) {
    const { props } = usePage<SharedProps>();
    const voucherForm = useForm({
        canal: 'yape',
        numero_operacion: '',
        monto_soles: '',
        notas: '',
    });

    const handleSendVoucher = (event: FormEvent) => {
        event.preventDefault();
        voucherForm.post(`/portal/${token}/voucher`, {
            preserveScroll: true,
            onSuccess: () => voucherForm.reset('numero_operacion', 'monto_soles', 'notas'),
        });
    };
    return (
        <div className="min-h-screen bg-[#f8f8f7] px-4 py-8 text-neutral-900">
            <Head title={`Kobra · Estado de cuenta - ${cliente.nombre_completo}`} />

            <div className="mx-auto max-w-3xl space-y-6">
                <div className="flex items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-5">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-600 text-white">
                            <Wallet className="h-5 w-5" />
                        </div>
                        <div>
                            <h1 className="text-base font-bold text-neutral-900">{empresa.nombre}</h1>
                            <p className="text-xs text-neutral-500">
                                Portal de estado de cuenta{empresa.ruc ? ` · RUC ${empresa.ruc}` : ''}
                            </p>
                        </div>
                    </div>
                    <div className="text-right">
                        <p className="text-sm font-semibold text-neutral-900">{cliente.nombre_completo}</p>
                        {cliente.documento && (
                            <p className="text-xs text-neutral-500 tabular-nums">DNI / RUC {cliente.documento}</p>
                        )}
                    </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-xs font-medium text-neutral-500">
                                Saldo pendiente total
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-2xl font-bold tabular-nums text-neutral-900">
                                {formatSoles(pendienteCents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="text-xs font-medium text-neutral-500">
                                Saldo a favor disponible
                            </CardTitle>
                        </CardHeader>
                        <CardContent>
                            <p className="text-2xl font-bold tabular-nums text-emerald-700">
                                {formatSoles(cliente.saldo_favor_cents)}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle className="text-sm">Detalle de cuotas</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Concepto</TableHead>
                                    <TableHead>Vencimiento</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Monto</TableHead>
                                    <TableHead className="text-right">Saldo</TableHead>
                                    <TableHead className="text-right">Recibo</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {deudas.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={6} className="py-10 text-center text-xs text-neutral-500">
                                            No tienes cuotas registradas.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    deudas.map((deuda) => (
                                        <TableRow key={deuda.id}>
                                            <TableCell className="font-medium text-neutral-900">
                                                {deuda.concepto}
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-neutral-600">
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
                                            <TableCell className="text-right tabular-nums">
                                                {formatSoles(deuda.monto_cents)}
                                            </TableCell>
                                            <TableCell className="text-right font-bold tabular-nums text-neutral-900">
                                                {formatSoles(deuda.saldo_pendiente_cents)}
                                            </TableCell>
                                            <TableCell className="text-right">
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
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm">Reportar un pago realizado</CardTitle>
                        <CardDescription className="text-xs">
                            Si ya transferiste o yapeaste, ingresa tu número de operación para validación rápida
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {props.flash?.success && (
                            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                                {props.flash.success}
                            </div>
                        )}
                        <form onSubmit={handleSendVoucher} className="grid gap-3 sm:grid-cols-3">
                            <div className="space-y-1">
                                <Label className="text-xs">Canal</Label>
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
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">N° de operación</Label>
                                <Input
                                    placeholder="Ej. 00459182"
                                    value={voucherForm.data.numero_operacion}
                                    onChange={(e) => voucherForm.setData('numero_operacion', e.target.value)}
                                    required
                                />
                            </div>
                            <div className="space-y-1">
                                <Label className="text-xs">Monto (S/)</Label>
                                <Input
                                    placeholder="70.00"
                                    value={voucherForm.data.monto_soles}
                                    onChange={(e) => voucherForm.setData('monto_soles', e.target.value)}
                                    required
                                />
                            </div>
                            <div className="sm:col-span-3">
                                <Button type="submit" variant="accent" size="sm" disabled={voucherForm.processing}>
                                    <Send className="h-3.5 w-3.5" />
                                    Enviar comprobante
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

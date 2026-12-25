import { Head } from '@inertiajs/react';
import { Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { formatFechaCorta, formatSoles } from '@/lib/utils';

interface PortalDeuda {
    id: number;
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

export default function PortalShow({ empresa, cliente, pendienteCents, deudas }: PortalProps) {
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
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {deudas.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="py-10 text-center text-xs text-neutral-500">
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
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

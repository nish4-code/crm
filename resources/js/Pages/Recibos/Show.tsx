import { Head } from '@inertiajs/react';
import { Printer, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatSoles } from '@/lib/utils';

interface ReciboProps {
    recibo: {
        numero: string;
        fecha_emision: string;
        empresa_nombre: string;
        empresa_ruc: string | null;
        cliente_nombre: string;
        cliente_documento: string | null;
        concepto: string;
        vencimiento: string;
        estado: string;
        monto_cents: number;
        monto_pagado_cents: number;
        saldo_pendiente_cents: number;
    };
    aplicaciones: Array<{
        id: string;
        monto_cents: number;
        canal: string;
        pagador: string;
        fecha: string | null;
    }>;
}

export default function ReciboShow({ recibo, aplicaciones }: ReciboProps) {
    return (
        <div className="min-h-screen bg-zinc-100 px-4 py-8 text-zinc-900 print:bg-white print:p-0">
            <Head title={`Kobra · Recibo ${recibo.numero}`} />

            <div className="mx-auto max-w-xl space-y-4">
                <div className="flex justify-end print:hidden">
                    <Button type="button" variant="accent" size="sm" onClick={() => window.print()}>
                        <Printer className="h-4 w-4" />
                        Imprimir / Guardar PDF
                    </Button>
                </div>

                <div className="rounded-2xl border border-zinc-200 bg-white p-8 shadow-xs print:border-0 print:shadow-none">
                    <div className="flex items-start justify-between border-b border-zinc-200 pb-5">
                        <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white">
                                <Wallet className="h-5 w-5" />
                            </div>
                            <div>
                                <h1 className="text-base font-bold text-zinc-900">{recibo.empresa_nombre}</h1>
                                <p className="text-xs text-zinc-500">
                                    Constancia interna de pago{recibo.empresa_ruc ? ` · RUC ${recibo.empresa_ruc}` : ''}
                                </p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="font-mono text-sm font-bold text-zinc-900">{recibo.numero}</p>
                            <p className="text-xs text-zinc-500 tabular-nums">{recibo.fecha_emision}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 border-b border-zinc-100 py-5 text-xs">
                        <div>
                            <p className="text-zinc-500">Cliente</p>
                            <p className="mt-0.5 font-semibold text-zinc-900">{recibo.cliente_nombre}</p>
                            {recibo.cliente_documento && (
                                <p className="text-zinc-500 tabular-nums">DNI / RUC {recibo.cliente_documento}</p>
                            )}
                        </div>
                        <div className="text-right">
                            <p className="text-zinc-500">Concepto</p>
                            <p className="mt-0.5 font-semibold text-zinc-900">{recibo.concepto}</p>
                            <p className="text-zinc-500 tabular-nums">Vencimiento: {recibo.vencimiento}</p>
                        </div>
                    </div>

                    <div className="space-y-2 py-5 text-xs">
                        <p className="font-semibold text-zinc-700">Detalle de pagos imputados</p>
                        {aplicaciones.length === 0 ? (
                            <p className="text-zinc-500">Pago registrado en caja interna.</p>
                        ) : (
                            aplicaciones.map((ap) => (
                                <div
                                    key={ap.id}
                                    className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2"
                                >
                                    <div>
                                        <p className="font-medium text-zinc-900">
                                            {ap.canal} · {ap.pagador}
                                        </p>
                                        <p className="text-[11px] text-zinc-500 tabular-nums">{ap.fecha}</p>
                                    </div>
                                    <span className="font-bold tabular-nums text-zinc-900">
                                        {formatSoles(ap.monto_cents)}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>

                    <div className="space-y-1.5 border-t border-zinc-200 pt-4 text-sm tabular-nums">
                        <div className="flex justify-between text-zinc-600">
                            <span>Monto de cuota</span>
                            <span>{formatSoles(recibo.monto_cents)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-emerald-700">
                            <span>Total pagado</span>
                            <span>{formatSoles(recibo.monto_pagado_cents)}</span>
                        </div>
                        <div className="flex justify-between text-xs text-zinc-500">
                            <span>Saldo pendiente</span>
                            <span>{formatSoles(recibo.saldo_pendiente_cents)}</span>
                        </div>
                    </div>

                    <p className="mt-6 border-t border-zinc-100 pt-4 text-center text-[11px] text-zinc-400">
                        Documento interno de control de cobranza emitido en Kobra (no tiene validez tributaria).
                    </p>
                </div>
            </div>
        </div>
    );
}

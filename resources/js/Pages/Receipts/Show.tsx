import { Head } from '@inertiajs/react';
import { Printer, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatSoles } from '@/lib/utils';

interface ReceiptProps {
    receipt: {
        number: string;
        issued_at: string;
        company_name: string;
        company_tax_id: string | null;
        company_logo_url?: string | null;
        client_name: string;
        client_document: string | null;
        concept: string;
        due_date: string;
        status: string;
        amount_cents: number;
        paid_amount_cents: number;
        pending_balance_cents: number;
    };
    applications: Array<{
        id: string;
        amount_cents: number;
        channel: string;
        payer: string;
        date: string | null;
    }>;
}

export default function ReceiptShow({ receipt, applications }: ReceiptProps) {
    return (
        <div className="min-h-screen bg-zinc-100 px-4 py-8 text-zinc-900 print:bg-white print:p-0">
            <Head title={`Kobra · Recibo ${receipt.number}`} />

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
                            {receipt.company_logo_url ? (
                                <img
                                    src={receipt.company_logo_url}
                                    alt={receipt.company_name}
                                    className="h-10 w-10 rounded-xl border border-zinc-200 bg-white object-contain p-1"
                                />
                            ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white">
                                    <Wallet className="h-5 w-5" />
                                </div>
                            )}
                            <div>
                                <h1 className="text-base font-bold text-zinc-900">{receipt.company_name}</h1>
                                <p className="text-xs text-zinc-500">
                                    Constancia interna de pago{receipt.company_tax_id ? ` · RUC ${receipt.company_tax_id}` : ''}
                                </p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="font-mono text-sm font-bold text-zinc-900">{receipt.number}</p>
                            <p className="text-xs text-zinc-500 tabular-nums">{receipt.issued_at}</p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 border-b border-zinc-100 py-5 text-xs">
                        <div>
                            <p className="text-zinc-500">Cliente</p>
                            <p className="mt-0.5 font-semibold text-zinc-900">{receipt.client_name}</p>
                            {receipt.client_document && (
                                <p className="text-zinc-500 tabular-nums">DNI / RUC {receipt.client_document}</p>
                            )}
                        </div>
                        <div className="text-right">
                            <p className="text-zinc-500">Concepto</p>
                            <p className="mt-0.5 font-semibold text-zinc-900">{receipt.concept}</p>
                            <p className="text-zinc-500 tabular-nums">Vencimiento: {receipt.due_date}</p>
                        </div>
                    </div>

                    <div className="space-y-2 py-5 text-xs">
                        <p className="font-semibold text-zinc-700">Detalle de pagos imputados</p>
                        {applications.length === 0 ? (
                            <p className="text-zinc-500">Pago registrado en caja interna.</p>
                        ) : (
                            applications.map((ap) => (
                                <div
                                    key={ap.id}
                                    className="flex items-center justify-between rounded-lg bg-zinc-50 px-3 py-2"
                                >
                                    <div>
                                        <p className="font-medium text-zinc-900">
                                            {ap.channel} · {ap.payer}
                                        </p>
                                        <p className="text-[11px] text-zinc-500 tabular-nums">{ap.date}</p>
                                    </div>
                                    <span className="font-bold tabular-nums text-zinc-900">
                                        {formatSoles(ap.amount_cents)}
                                    </span>
                                </div>
                            ))
                        )}
                    </div>

                    <div className="space-y-1.5 border-t border-zinc-200 pt-4 text-sm tabular-nums">
                        <div className="flex justify-between text-zinc-600">
                            <span>Monto de cuota</span>
                            <span>{formatSoles(receipt.amount_cents)}</span>
                        </div>
                        <div className="flex justify-between font-bold text-emerald-700">
                            <span>Total pagado</span>
                            <span>{formatSoles(receipt.paid_amount_cents)}</span>
                        </div>
                        <div className="flex justify-between text-xs text-zinc-500">
                            <span>Saldo pendiente</span>
                            <span>{formatSoles(receipt.pending_balance_cents)}</span>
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

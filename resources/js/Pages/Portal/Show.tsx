import { Head, router, useForm, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpRight,
    Check,
    CheckCircle2,
    Clock,
    Copy,
    CreditCard,
    Eye,
    EyeOff,
    FileCheck2,
    KeyRound,
    Lock,
    LogOut,
    MessageCircle,
    Printer,
    QrCode,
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
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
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

interface PortalDebt {
    id: string;
    concept: string;
    amount_cents: number;
    paid_amount_cents: number;
    pending_balance_cents: number;
    due_date: string;
    is_overdue: boolean;
    status: string;
    paid_at: string | null;
}

interface PortalAccount {
    id: string;
    name: string;
    provider: string;
    identifier: string;
    owner: string | null;
    qr_url?: string | null;
}

interface PortalVoucher {
    id: string;
    debt_concept: string;
    channel: string;
    operation_number: string | null;
    amount_cents: number;
    status: string;
    rejection_reason: string | null;
    created_at: string | null;
}

interface PortalProps {
    token: string;
    company: {
        name: string;
        tax_id: string | null;
        logo_url?: string | null;
        portal_color?: string;
        portal_message?: string | null;
        support_whatsapp?: string | null;
    };
    client: {
        full_name: string;
        document_number: string | null;
        credit_balance_cents: number;
        has_portal_passcode?: boolean;
        portal_passcode_type?: 'pin' | 'password' | null;
    };
    needsPasscodeSetup?: boolean;
    pendingCents: number;
    overdueCents?: number;
    paidCents?: number;
    debts: PortalDebt[];
    paymentAccounts?: PortalAccount[];
    vouchers?: PortalVoucher[];
}

export default function PortalShow({
    token,
    company,
    client,
    needsPasscodeSetup = false,
    pendingCents,
    overdueCents = 0,
    paidCents = 0,
    debts,
    paymentAccounts = [],
    vouchers = [],
}: PortalProps) {
    const { props } = usePage<SharedProps>();
    const [filter, setFilter] = useState<'all' | 'pending' | 'paid'>('all');
    const [copiedId, setCopiedId] = useState<string | null>(null);
    const [qrPreview, setQrPreview] = useState<PortalAccount | null>(null);
    const [passcodeOpen, setPasscodeOpen] = useState<boolean>(needsPasscodeSetup);
    const [showPasscode, setShowPasscode] = useState(false);
    const formSectionRef = useRef<HTMLDivElement | null>(null);

    const passcodeForm = useForm<{
        passcode_type: 'pin' | 'password';
        current_passcode: string;
        passcode: string;
        passcode_confirmation: string;
    }>({
        passcode_type: client.portal_passcode_type === 'password' ? 'password' : 'pin',
        current_passcode: '',
        passcode: '',
        passcode_confirmation: '',
    });

    const handleSavePasscode = (event: FormEvent) => {
        event.preventDefault();
        passcodeForm.post(`/portal/${token}/passcode`, {
            preserveScroll: true,
            onSuccess: () => {
                passcodeForm.reset('current_passcode', 'passcode', 'passcode_confirmation');
                setPasscodeOpen(false);
            },
        });
    };

    const openDebts = useMemo(
        () =>
            debts.filter(
                (d) =>
                    d.status === 'pending' ||
                    d.status === 'partially_paid' ||
                    d.status === 'under_review'
            ),
        [debts]
    );

    const filteredDebts = useMemo(() => {
        if (filter === 'pending') return openDebts;
        if (filter === 'paid') return debts.filter((d) => d.status === 'paid');
        return debts;
    }, [debts, openDebts, filter]);

    const voucherForm = useForm<{
        debt_id: string;
        channel: string;
        operation_number: string;
        amount_soles: string;
        notes: string;
        file: File | null;
    }>({
        debt_id: openDebts[0]?.id ?? 'none',
        channel: paymentAccounts[0]?.provider ?? 'yape',
        operation_number: '',
        amount_soles: openDebts[0]
            ? ((openDebts[0].pending_balance_cents > 0 ? openDebts[0].pending_balance_cents : openDebts[0].amount_cents) / 100).toFixed(2)
            : '',
        notes: '',
        file: null,
    });

    const validation = useClientValidation<typeof voucherForm.data>({
        operation_number: [v.required('Ingresa el número o código de operación.'), v.minLength(4)],
        amount_soles: [v.required('Ingresa el monto transferido.'), v.money()],
    });

    const handleSelectDebtToPay = (debt: PortalDebt) => {
        const balance = debt.pending_balance_cents > 0 ? debt.pending_balance_cents : debt.amount_cents;
        voucherForm.setData({
            ...voucherForm.data,
            debt_id: debt.id,
            amount_soles: (balance / 100).toFixed(2),
        });
        validation.validateField('amount_soles', (balance / 100).toFixed(2));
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
            debt_id: data.debt_id === 'none' ? '' : data.debt_id,
        }));
        voucherForm.post(`/portal/${token}/voucher`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                voucherForm.reset('operation_number', 'notes', 'file');
                validation.clear();
            },
        });
    };

    const overdueCount = debts.filter((d) => d.is_overdue).length;
    const isUpToDate = pendingCents === 0;

    return (
        <div className="min-h-screen bg-[#fafafa] text-zinc-900">
            <Head title={`${company.name} · Portal de pagos`} />

            <header
                className="text-white"
                style={{ backgroundColor: company.portal_color || '#09090b' }}
            >
                <div className="w-full px-4 py-6 sm:px-6 lg:px-8">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
                        <div className="flex items-center gap-3">
                            {company.logo_url ? (
                                <img
                                    src={company.logo_url}
                                    alt={company.name}
                                    className="h-10 w-10 rounded-xl bg-white object-contain p-1 shadow-sm"
                                />
                            ) : (
                                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-sm">
                                    <Wallet className="h-5 w-5" />
                                </div>
                            )}
                            <div>
                                <h1 className="text-base font-bold tracking-tight text-white">{company.name}</h1>
                                <p className="text-xs text-white/70">
                                    Portal de estado de cuenta{company.tax_id ? ` · RUC ${company.tax_id}` : ''}
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {company.support_whatsapp && (
                                <a
                                    href={`https://wa.me/51${company.support_whatsapp.replace(/\D/g, '')}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
                                >
                                    <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />
                                    Soporte WhatsApp
                                </a>
                            )}
                            <button
                                type="button"
                                onClick={() => setPasscodeOpen(true)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 cursor-pointer"
                            >
                                <KeyRound className="h-3.5 w-3.5 text-amber-300" />
                                {client.has_portal_passcode ? 'Cambiar clave' : 'Crear PIN o contraseña'}
                            </button>
                            <button
                                type="button"
                                onClick={() => router.post(`/portal/${token}/logout`)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/25 px-3 py-1.5 text-xs font-medium text-white/85 transition-colors hover:bg-black/40 cursor-pointer"
                            >
                                <LogOut className="h-3.5 w-3.5" />
                                Salir
                            </button>
                        </div>
                    </div>

                    <div className="mt-6 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                        <div className="space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                                {isUpToDate ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Cuenta al día
                                    </span>
                                ) : overdueCount > 0 ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-300 ring-1 ring-red-500/30">
                                        <AlertTriangle className="h-3.5 w-3.5" />
                                        {overdueCount === 1 ? '1 cuota vencida' : `${overdueCount} cuotas vencidas`}
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-200 ring-1 ring-zinc-700">
                                        <Clock className="h-3.5 w-3.5" />
                                        {openDebts.length === 1 ? '1 cuota pendiente' : `${openDebts.length} cuotas pendientes`}
                                    </span>
                                )}
                                {client.document_number && (
                                    <span className="text-xs text-zinc-400 tabular-nums">
                                        DNI / RUC {client.document_number}
                                    </span>
                                )}
                            </div>
                            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                                Hola, {client.full_name}
                            </h2>
                            <p className="max-w-xl text-sm text-white/75">
                                {company.portal_message ||
                                    'Revisa tus cuotas, descarga tus recibos internos y reporta tus pagos por Yape, Plin o transferencia en segundos.'}
                            </p>
                        </div>

                        {pendingCents > 0 && (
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
                                {formatSoles(pendingCents)}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                                {overdueCents > 0
                                    ? `Incluye ${formatSoles(overdueCents)} vencido`
                                    : 'Sin cargos vencidos'}
                            </p>
                        </div>

                        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
                            <p className="text-xs text-zinc-400">Saldo a favor disponible</p>
                            <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-400">
                                {formatSoles(client.credit_balance_cents)}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                                Se aplica automáticamente a futuras cuotas
                            </p>
                        </div>

                        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-4">
                            <p className="text-xs text-zinc-400">Total pagado histórico</p>
                            <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-100">
                                {formatSoles(paidCents)}
                            </p>
                            <p className="mt-1 text-[11px] text-zinc-500">
                                {debts.filter((d) => d.status === 'paid').length} cuotas liquidadas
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
                                        { value: 'all', label: 'Todas', count: debts.length },
                                        { value: 'pending', label: 'Pendientes', count: openDebts.length },
                                        {
                                            value: 'paid',
                                            label: 'Pagadas',
                                            count: debts.filter((d) => d.status === 'paid').length,
                                        },
                                    ].map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setFilter(opt.value as 'all' | 'pending' | 'paid')}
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
                                    {filteredDebts.length === 0 ? (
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
                                        filteredDebts.map((debt, idx) => {
                                            const isOpen =
                                                debt.status === 'pending' ||
                                                debt.status === 'partially_paid' ||
                                                debt.status === 'under_review';
                                            const pct = Math.min(
                                                100,
                                                Math.round((debt.paid_amount_cents / Math.max(1, debt.amount_cents)) * 100)
                                            );

                                            return (
                                                <TableRow key={debt.id}>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {idx + 1}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-semibold text-zinc-900">{debt.concept}</p>
                                                        <div className="mt-1 flex items-center gap-2 text-[11px] text-zinc-500 tabular-nums">
                                                            <span>Total {formatSoles(debt.amount_cents)}</span>
                                                            {debt.status === 'partially_paid' && (
                                                                <>
                                                                    <span>·</span>
                                                                    <span className="text-zinc-700">Pagado {pct}%</span>
                                                                </>
                                                            )}
                                                        </div>
                                                        {debt.status === 'partially_paid' && (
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
                                                            debt.is_overdue ? 'font-semibold text-red-600' : 'text-zinc-600'
                                                        )}
                                                    >
                                                        {formatFechaCorta(debt.due_date)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant={
                                                                debt.status === 'paid'
                                                                    ? 'success'
                                                                    : debt.status === 'partially_paid'
                                                                      ? 'accent'
                                                                      : debt.is_overdue
                                                                        ? 'destructive'
                                                                        : 'default'
                                                            }
                                                        >
                                                            {debt.status === 'paid'
                                                                ? 'Pagada'
                                                                : debt.status === 'partially_paid'
                                                                  ? 'Parcial'
                                                                  : debt.is_overdue
                                                                    ? 'Vencida'
                                                                    : 'Pendiente'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                        {formatSoles(
                                                            isOpen
                                                                ? debt.pending_balance_cents > 0
                                                                    ? debt.pending_balance_cents
                                                                    : debt.amount_cents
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
                                                                    onClick={() => handleSelectDebtToPay(debt)}
                                                                >
                                                                    Pagar
                                                                    <ArrowUpRight className="h-3.5 w-3.5" />
                                                                </Button>
                                                            )}
                                                            {debt.paid_amount_cents > 0 && (
                                                                <Button asChild size="sm" variant="outline">
                                                                    <a
                                                                        href={`/portal/${token}/receipt/${debt.id}`}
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
                                                        {item.debt_concept}
                                                    </span>
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(item.channel)}
                                                    </Badge>
                                                </div>
                                                <p className="text-zinc-500 tabular-nums">
                                                    {item.operation_number ? `Op. ${item.operation_number}` : 'Sin operación'}
                                                    {item.created_at ? ` · ${item.created_at}` : ''}
                                                </p>
                                                {item.rejection_reason && (
                                                    <p className="text-red-600">Observación: {item.rejection_reason}</p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <span className="font-bold tabular-nums text-zinc-900">
                                                    {formatSoles(item.amount_cents)}
                                                </span>
                                                <Badge
                                                    variant={
                                                        item.status === 'approved'
                                                            ? 'success'
                                                            : item.status === 'rejected'
                                                              ? 'destructive'
                                                              : 'warning'
                                                    }
                                                >
                                                    {item.status === 'approved'
                                                        ? 'Aprobado'
                                                        : item.status === 'rejected'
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
                        {paymentAccounts.length > 0 && (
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
                                    {paymentAccounts.map((account) => (
                                        <div
                                            key={account.id}
                                            className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5"
                                        >
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <Badge variant="outline">
                                                        {formatProveedorLabel(account.provider)}
                                                    </Badge>
                                                    <span className="truncate text-xs font-semibold text-zinc-900">
                                                        {account.name}
                                                    </span>
                                                </div>
                                                <p className="mt-1 font-mono text-xs font-semibold text-zinc-800 tabular-nums">
                                                    {account.identifier}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {account.qr_url && (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="accent"
                                                        className="h-8 px-2.5 text-xs"
                                                        onClick={() => setQrPreview(account)}
                                                    >
                                                        <QrCode className="h-3.5 w-3.5" />
                                                        Ver QR
                                                    </Button>
                                                )}
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    className="h-8 px-2.5 text-xs"
                                                    onClick={() => handleCopy(account.id, account.identifier)}
                                                >
                                                    {copiedId === account.id ? (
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
                                        {openDebts.length > 0 && (
                                            <FormField label="Cuota a pagar">
                                                <Select
                                                    value={voucherForm.data.debt_id}
                                                    onValueChange={(val) => {
                                                        const found = openDebts.find((d) => d.id === val);
                                                        const balance = found
                                                            ? found.pending_balance_cents > 0
                                                                ? found.pending_balance_cents
                                                                : found.amount_cents
                                                            : null;
                                                        voucherForm.setData({
                                                            ...voucherForm.data,
                                                            debt_id: val,
                                                            amount_soles: balance ? (balance / 100).toFixed(2) : voucherForm.data.amount_soles,
                                                        });
                                                    }}
                                                >
                                                    <SelectTrigger>
                                                        <SelectValue placeholder="Selecciona una cuota" />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="none">Abono general</SelectItem>
                                                        {openDebts.map((d) => (
                                                            <SelectItem key={d.id} value={d.id}>
                                                                {d.concept} (
                                                                {formatSoles(
                                                                    d.pending_balance_cents > 0
                                                                        ? d.pending_balance_cents
                                                                        : d.amount_cents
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
                                                    value={voucherForm.data.channel}
                                                    onValueChange={(v) => voucherForm.setData('channel', v)}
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
                                                htmlFor="portal-amount"
                                                required
                                                error={validation.getError('amount_soles', voucherForm.errors)}
                                            >
                                                <Input
                                                    id="portal-amount"
                                                    placeholder="70.00"
                                                    inputMode="decimal"
                                                    className={errorRing(validation.getError('amount_soles', voucherForm.errors))}
                                                    value={voucherForm.data.amount_soles}
                                                    onChange={(e) => {
                                                        voucherForm.setData('amount_soles', e.target.value);
                                                        validation.validateField('amount_soles', e.target.value);
                                                    }}
                                                />
                                            </FormField>
                                        </div>

                                        <FormField
                                            label="N° de operación"
                                            htmlFor="portal-op"
                                            required
                                            error={validation.getError('operation_number', voucherForm.errors)}
                                        >
                                            <Input
                                                id="portal-op"
                                                placeholder="Ej. 00459182"
                                                className={errorRing(validation.getError('operation_number', voucherForm.errors))}
                                                value={voucherForm.data.operation_number}
                                                onChange={(e) => {
                                                    voucherForm.setData('operation_number', e.target.value);
                                                    validation.validateField('operation_number', e.target.value);
                                                }}
                                            />
                                        </FormField>

                                        <FormField
                                            label="Captura o comprobante (opcional)"
                                            htmlFor="portal-file"
                                            error={voucherForm.errors.file}
                                        >
                                            <FileDropzone
                                                id="portal-file"
                                                file={voucherForm.data.file}
                                                onChange={(file) => voucherForm.setData('file', file)}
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
                    <span>{company.name} · Portal de pagos impulsado por Kobra</span>
                    <span className="inline-flex items-center gap-1.5 text-zinc-400">
                        <Lock className="h-3.5 w-3.5" />
                        Conexión cifrada · Horario America/Lima
                    </span>
                </div>
            </footer>

            <Dialog open={passcodeOpen} onOpenChange={setPasscodeOpen}>
                <DialogContent>
                    <DialogHeader
                        icon={<KeyRound className="h-4 w-4" />}
                        badge={client.has_portal_passcode ? 'Seguridad' : 'Primer ingreso'}
                    >
                        <DialogTitle>
                            {client.has_portal_passcode
                                ? 'Cambiar clave de acceso'
                                : 'Protege tu portal con un PIN o contraseña'}
                        </DialogTitle>
                        <DialogDescription>
                            {client.has_portal_passcode
                                ? 'Puedes mantener tu tipo de clave o cambiar entre PIN numérico y contraseña.'
                                : 'En tus próximos ingresos usarás esta clave en lugar de tu DNI para mayor privacidad.'}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleSavePasscode}>
                        <DialogBody className="space-y-4">
                            <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-1">
                                <button
                                    type="button"
                                    onClick={() => {
                                        passcodeForm.setData({
                                            ...passcodeForm.data,
                                            passcode_type: 'pin',
                                            passcode: '',
                                            passcode_confirmation: '',
                                        });
                                        passcodeForm.clearErrors();
                                    }}
                                    className={cn(
                                        'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer',
                                        passcodeForm.data.passcode_type === 'pin'
                                            ? 'bg-zinc-900 text-white shadow-xs'
                                            : 'text-zinc-600 hover:text-zinc-900'
                                    )}
                                >
                                    <KeyRound className="h-3.5 w-3.5" />
                                    PIN (4 a 6 dígitos)
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        passcodeForm.setData({
                                            ...passcodeForm.data,
                                            passcode_type: 'password',
                                            passcode: '',
                                            passcode_confirmation: '',
                                        });
                                        passcodeForm.clearErrors();
                                    }}
                                    className={cn(
                                        'flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer',
                                        passcodeForm.data.passcode_type === 'password'
                                            ? 'bg-zinc-900 text-white shadow-xs'
                                            : 'text-zinc-600 hover:text-zinc-900'
                                    )}
                                >
                                    <Lock className="h-3.5 w-3.5" />
                                    Contraseña
                                </button>
                            </div>

                            {client.has_portal_passcode && (
                                <FormField
                                    label="Clave actual"
                                    htmlFor="portal-current-passcode"
                                    required
                                    error={passcodeForm.errors.current_passcode}
                                >
                                    <Input
                                        id="portal-current-passcode"
                                        type={showPasscode ? 'text' : 'password'}
                                        value={passcodeForm.data.current_passcode}
                                        onChange={(e) => passcodeForm.setData('current_passcode', e.target.value)}
                                        placeholder="Ingresa tu clave actual"
                                        className={errorRing(passcodeForm.errors.current_passcode)}
                                    />
                                </FormField>
                            )}

                            <FormField
                                label={
                                    passcodeForm.data.passcode_type === 'pin'
                                        ? 'Nuevo PIN numérico'
                                        : 'Nueva contraseña'
                                }
                                htmlFor="portal-new-passcode"
                                required
                                error={passcodeForm.errors.passcode}
                                hint={
                                    passcodeForm.data.passcode_type === 'pin'
                                        ? 'Solo números, entre 4 y 6 dígitos.'
                                        : 'Mínimo 6 caracteres.'
                                }
                            >
                                <div className="relative">
                                    <Input
                                        id="portal-new-passcode"
                                        type={showPasscode ? 'text' : 'password'}
                                        inputMode={passcodeForm.data.passcode_type === 'pin' ? 'numeric' : 'text'}
                                        maxLength={passcodeForm.data.passcode_type === 'pin' ? 6 : 64}
                                        placeholder={
                                            passcodeForm.data.passcode_type === 'pin'
                                                ? 'Ej. 4829'
                                                : 'Mínimo 6 caracteres'
                                        }
                                        value={passcodeForm.data.passcode}
                                        onChange={(e) => {
                                            const next =
                                                passcodeForm.data.passcode_type === 'pin'
                                                    ? e.target.value.replace(/\D/g, '').slice(0, 6)
                                                    : e.target.value;
                                            passcodeForm.setData('passcode', next);
                                        }}
                                        className={cn('pr-10', errorRing(passcodeForm.errors.passcode))}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPasscode((prev) => !prev)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                                        aria-label={showPasscode ? 'Ocultar clave' : 'Mostrar clave'}
                                    >
                                        {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                            </FormField>

                            <FormField
                                label={
                                    passcodeForm.data.passcode_type === 'pin'
                                        ? 'Confirmar PIN'
                                        : 'Confirmar contraseña'
                                }
                                htmlFor="portal-confirm-passcode"
                                required
                                error={passcodeForm.errors.passcode_confirmation}
                            >
                                <Input
                                    id="portal-confirm-passcode"
                                    type={showPasscode ? 'text' : 'password'}
                                    inputMode={passcodeForm.data.passcode_type === 'pin' ? 'numeric' : 'text'}
                                    maxLength={passcodeForm.data.passcode_type === 'pin' ? 6 : 64}
                                    placeholder={
                                        passcodeForm.data.passcode_type === 'pin'
                                            ? 'Repite tu PIN'
                                            : 'Repite tu contraseña'
                                    }
                                    value={passcodeForm.data.passcode_confirmation}
                                    onChange={(e) => {
                                        const next =
                                            passcodeForm.data.passcode_type === 'pin'
                                                ? e.target.value.replace(/\D/g, '').slice(0, 6)
                                                : e.target.value;
                                        passcodeForm.setData('passcode_confirmation', next);
                                    }}
                                    className={errorRing(passcodeForm.errors.passcode_confirmation)}
                                />
                            </FormField>
                        </DialogBody>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setPasscodeOpen(false)}>
                                {client.has_portal_passcode ? 'Cancelar' : 'Ahora no'}
                            </Button>
                            <Button
                                type="submit"
                                className="text-white"
                                style={{ backgroundColor: company.portal_color || '#09090b' }}
                                disabled={passcodeForm.processing}
                            >
                                {passcodeForm.data.passcode_type === 'pin' ? 'Guardar PIN' : 'Guardar contraseña'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            <Dialog open={Boolean(qrPreview)} onOpenChange={(open) => !open && setQrPreview(null)}>
                <DialogContent>
                    <DialogHeader icon={<QrCode className="h-4 w-4" />} badge="Pago rápido">
                        <DialogTitle>
                            {qrPreview ? `${formatProveedorLabel(qrPreview.provider)} · ${qrPreview.name}` : 'Código QR'}
                        </DialogTitle>
                        <DialogDescription>
                            Escanea este código desde tu billetera digital y luego reporta tu número de operación.
                        </DialogDescription>
                    </DialogHeader>
                    <DialogBody>
                        {qrPreview?.qr_url && (
                            <div className="flex flex-col items-center gap-3 py-2">
                                <div className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs">
                                    <img
                                        src={qrPreview.qr_url}
                                        alt={`QR ${qrPreview.name}`}
                                        className="h-64 w-64 object-contain"
                                    />
                                </div>
                                <div className="text-center">
                                    <p className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                                        {qrPreview.identifier}
                                    </p>
                                    {qrPreview.owner && (
                                        <p className="text-xs text-zinc-500">Titular: {qrPreview.owner}</p>
                                    )}
                                </div>
                            </div>
                        )}
                    </DialogBody>
                </DialogContent>
            </Dialog>
        </div>
    );
}

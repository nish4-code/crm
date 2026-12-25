import { Head, Link, router } from '@inertiajs/react';
import {
    AlertTriangle,
    Check,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Copy,
    ExternalLink,
    Eye,
    FileCheck2,
    FileText,
    Link2,
    List,
    RotateCw,
    Search,
    X,
    XCircle,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ReconciliationNavBar } from '@/components/ReconciliationNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { PaginationBar } from '@/components/PaginationBar';
import { QuickOptionChips } from '@/components/QuickOptionChips';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Label } from '@/components/ui/label';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { cn, formatProveedorLabel, formatSoles } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface DuplicateWarning {
    type: string;
    severity: 'danger' | 'warning';
    message: string;
}

interface MatchingPayment {
    id: string;
    provider: string;
    payer_raw: string;
    amount_cents: number;
    status: string;
    payment_date: string | null;
    debt_concept: string | null;
}

interface VoucherItem {
    id: string;
    client_id: string;
    client_name: string;
    client_document: string | null;
    client_phone: string | null;
    debt_id: string | null;
    debt_concept: string;
    debt_status?: string | null;
    debt_amount_cents: number;
    debt_balance_cents: number;
    debt_due_date: string | null;
    channel: string;
    operation_number: string | null;
    amount_cents: number;
    file_url: string | null;
    status: string;
    notes: string | null;
    rejection_reason: string | null;
    review_note: string | null;
    reviewer_name: string | null;
    reviewed_at: string | null;
    created_at: string | null;
    duplicate_warnings?: DuplicateWarning[];
    matching_payments?: MatchingPayment[];
}

interface VouchersProps {
    vouchers: PaginatedData<VoucherItem>;
    counts: {
        pending: number;
        approved: number;
        rejected: number;
        pending_amount_cents: number;
    };
    filters: {
        status: string;
    };
}

const APPROVAL_CHIPS = [
    'Verificado en app bancaria',
    'Coincide número de operación',
    'Abono parcial validado',
];

const REJECTION_CHIPS = [
    'Operación no encontrada',
    'Monto no coincide',
    'Imagen ilegible o recortada',
    'Comprobante duplicado',
];

const ZOOM_LEVELS = [100, 140, 185, 230] as const;

function isImageUrl(url: string | null): boolean {
    if (!url) return false;
    return /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(url);
}

function getStatusLabel(status: string): string {
    if (status === 'approved') return 'Aprobado';
    if (status === 'rejected') return 'Rechazado';
    return 'Pendiente';
}

function getStatusVariant(status: string): 'success' | 'destructive' | 'warning' {
    if (status === 'approved') return 'success';
    if (status === 'rejected') return 'destructive';
    return 'warning';
}

function getAmountComparison(voucher: VoucherItem): {
    label: string;
    tone: 'success' | 'warning' | 'info' | 'neutral';
} {
    if (!voucher.debt_id || voucher.debt_balance_cents <= 0) {
        return {
            label: 'Se aplicará a la cuota más antigua',
            tone: 'neutral',
        };
    }

    const diff = voucher.amount_cents - voucher.debt_balance_cents;

    if (diff === 0) {
        return {
            label: 'Monto exacto de la cuota',
            tone: 'success',
        };
    }

    if (diff < 0) {
        return {
            label: `Abono parcial · restará ${formatSoles(Math.abs(diff))}`,
            tone: 'warning',
        };
    }

    return {
        label: `Excede saldo · saldo a favor ${formatSoles(diff)}`,
        tone: 'info',
    };
}

export default function VouchersIndex({ vouchers, counts, filters }: VouchersProps) {
    const [viewMode, setViewMode] = useState<'review' | 'table'>('review');
    const [search, setSearch] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(vouchers.data[0]?.id ?? null);
    const [reviewNote, setReviewNote] = useState('');
    const [submittingAction, setSubmittingAction] = useState<'approve' | 'reject' | null>(null);
    const [zoomIndex, setZoomIndex] = useState(0);
    const [rotation, setRotation] = useState(0);
    const [copiedCode, setCopiedCode] = useState(false);
    const [linkedPaymentId, setLinkedPaymentId] = useState<string | null>(null);

    const [modalDecision, setModalDecision] = useState<{
        voucher: VoucherItem;
        action: 'approve' | 'reject';
    } | null>(null);
    const [modalNote, setModalNote] = useState('');

    const filtered = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return vouchers.data;
        return vouchers.data.filter(
            (item) =>
                item.client_name.toLowerCase().includes(term) ||
                (item.client_document ?? '').toLowerCase().includes(term) ||
                (item.operation_number ?? '').toLowerCase().includes(term) ||
                item.debt_concept.toLowerCase().includes(term)
        );
    }, [vouchers.data, search]);

    const activeIndex = useMemo(() => {
        if (filtered.length === 0) return -1;
        const found = filtered.findIndex((item) => item.id === selectedId);
        return found >= 0 ? found : 0;
    }, [filtered, selectedId]);

    const activeVoucher = activeIndex >= 0 ? filtered[activeIndex] : null;

    useEffect(() => {
        if (activeVoucher && activeVoucher.id !== selectedId) {
            setSelectedId(activeVoucher.id);
        }
    }, [activeVoucher, selectedId]);

    useEffect(() => {
        setReviewNote('');
        setZoomIndex(0);
        setRotation(0);
        setCopiedCode(false);
        const firstInReview = (activeVoucher?.matching_payments ?? []).find(
            (mp) => mp.status === 'in_review'
        );
        setLinkedPaymentId(firstInReview?.id ?? null);
    }, [activeVoucher?.id]);

    const selection = useTableSelection(filtered.map((item) => item.id));

    const handleFilter = (status: string) => {
        router.get('/reconciliation/vouchers', { status }, { preserveState: true, replace: true });
    };

    const handleDecision = (
        voucher: VoucherItem,
        action: 'approve' | 'reject',
        noteText: string,
        linkPaymentId: string | null = null
    ) => {
        const trimmed = noteText.trim();
        const payload =
            action === 'approve'
                ? {
                      review_note: trimmed || null,
                      link_received_payment_id: linkPaymentId,
                  }
                : { rejection_reason: trimmed || null, review_note: trimmed || null };

        setSubmittingAction(action);
        router.post(`/reconciliation/vouchers/${voucher.id}/${action}`, payload, {
            preserveScroll: true,
            onFinish: () => {
                setSubmittingAction(null);
            },
            onSuccess: () => {
                setReviewNote('');
                setModalDecision(null);
                setModalNote('');
            },
        });
    };

    const handleModalSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!modalDecision) return;
        handleDecision(modalDecision.voucher, modalDecision.action, modalNote);
    };

    const handleCopyCode = (code: string) => {
        navigator.clipboard?.writeText(code);
        setCopiedCode(true);
        window.setTimeout(() => setCopiedCode(false), 1800);
    };

    const zoomPercent = ZOOM_LEVELS[zoomIndex];

    const viewToggle = (
        <div className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100/80 p-0.5">
            <button
                type="button"
                onClick={() => setViewMode('review')}
                className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    viewMode === 'review'
                        ? 'bg-[var(--kobra-accent)] text-[var(--kobra-accent-fg)] shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                )}
            >
                <Eye className="h-3.5 w-3.5" />
                Revisión visual
            </button>
            <button
                type="button"
                onClick={() => setViewMode('table')}
                className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                    viewMode === 'table'
                        ? 'bg-[var(--kobra-accent)] text-[var(--kobra-accent-fg)] shadow-xs'
                        : 'text-zinc-600 hover:text-zinc-900'
                )}
            >
                <List className="h-3.5 w-3.5" />
                Tabla
            </button>
        </div>
    );

    const activeComparison = activeVoucher ? getAmountComparison(activeVoucher) : null;
    const activeRecordedNote = activeVoucher ? activeVoucher.review_note || activeVoucher.rejection_reason : null;
    const activeWarnings = activeVoucher?.duplicate_warnings ?? [];
    const activeInReviewMatches = (activeVoucher?.matching_payments ?? []).filter(
        (mp) => mp.status === 'in_review'
    );
    const activeDebtAlreadyPaid = Boolean(activeVoucher?.debt_id && activeVoucher?.debt_status === 'paid');

    return (
        <AppLayout
            title="Vouchers del portal"
            subtitle="Revisa comprobantes en formato vertical, compara montos y decide con observaciones opcionales"
            actions={viewToggle}
        >
            <Head title="Kobra · Vouchers del portal" />

            <ReconciliationNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 lg:grid-cols-4">
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Por validar</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">{counts.pending}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Monto pendiente</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                            {formatSoles(counts.pending_amount_cents)}
                        </p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Aprobados</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">{counts.approved}</p>
                    </div>
                    <div className="bg-white p-4">
                        <p className="text-xs text-zinc-500">Rechazados</p>
                        <p className="mt-1 text-lg font-bold tabular-nums text-red-600">{counts.rejected}</p>
                    </div>
                </section>

                {viewMode === 'review' ? (
                    <div className="space-y-4">
                        <div className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="inline-flex max-w-full flex-nowrap items-center gap-0.5 overflow-x-auto rounded-lg border border-zinc-200/80 bg-zinc-100/70 p-0.5 sm:flex-wrap">
                                {[
                                    { value: 'pending', label: 'Pendientes', count: counts.pending },
                                    { value: 'approved', label: 'Aprobados', count: counts.approved },
                                    { value: 'rejected', label: 'Rechazados', count: counts.rejected },
                                    { value: 'all', label: 'Todos' },
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => handleFilter(opt.value)}
                                        className={cn(
                                            'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                                            filters.status === opt.value
                                                ? 'bg-[var(--kobra-accent)] text-[var(--kobra-accent-fg)] shadow-xs'
                                                : 'text-zinc-600 hover:bg-white hover:text-zinc-900'
                                        )}
                                    >
                                        <span>{opt.label}</span>
                                        {opt.count !== undefined && (
                                            <span
                                                className={cn(
                                                    'tabular-nums text-[11px]',
                                                    filters.status === opt.value ? 'opacity-80' : 'text-zinc-400'
                                                )}
                                            >
                                                {opt.count}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>

                            <div className="relative w-full sm:w-72">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                                <Input
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar cliente, DNI u operación..."
                                    className="h-8 bg-white pl-8 pr-7 text-xs border-zinc-200"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => setSearch('')}
                                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {filtered.length === 0 || !activeVoucher ? (
                            <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center">
                                <FileCheck2 className="h-8 w-8 text-zinc-300" />
                                <p className="text-sm font-semibold text-zinc-800">No hay comprobantes en esta vista</p>
                                <p className="max-w-xs text-xs text-zinc-500">
                                    Cuando un cliente envíe una captura o número de operación desde su portal aparecerá aquí.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[310px_minmax(0,1fr)]">
                                <aside className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                                    <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2.5">
                                        <span className="text-xs font-semibold text-zinc-700">
                                            Cola de revisión
                                        </span>
                                        <span className="text-xs tabular-nums text-zinc-400">
                                            {filtered.length} {filtered.length === 1 ? 'registro' : 'registros'}
                                        </span>
                                    </div>
                                    <div className="max-h-[340px] divide-y divide-zinc-100 overflow-y-auto xl:max-h-[700px]">
                                        {filtered.map((item) => {
                                            const isSelected = item.id === activeVoucher.id;
                                            return (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    onClick={() => setSelectedId(item.id)}
                                                    className={cn(
                                                        'flex w-full items-start gap-3 px-3.5 py-3 text-left transition-colors cursor-pointer',
                                                        isSelected
                                                            ? 'bg-[var(--kobra-accent-soft)]/60 ring-1 ring-inset ring-[var(--kobra-accent)]/30'
                                                            : 'hover:bg-zinc-50'
                                                    )}
                                                >
                                                    <div className="flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100">
                                                        {isImageUrl(item.file_url) ? (
                                                            <img
                                                                src={item.file_url!}
                                                                alt=""
                                                                className="h-full w-full object-cover"
                                                            />
                                                        ) : (
                                                            <FileText className="h-4 w-4 text-zinc-400" />
                                                        )}
                                                    </div>

                                                    <div className="min-w-0 flex-1 space-y-1">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <p className="truncate text-xs font-semibold text-zinc-900">
                                                                {item.client_name}
                                                            </p>
                                                            <p className="shrink-0 text-xs font-bold tabular-nums text-zinc-950">
                                                                {formatSoles(item.amount_cents)}
                                                            </p>
                                                        </div>
                                                        <p className="truncate text-[11px] text-zinc-500">
                                                            {item.debt_concept}
                                                        </p>
                                                        <div className="flex items-center justify-between gap-1.5 pt-0.5">
                                                            <span className="truncate text-[11px] text-zinc-500">
                                                                {formatProveedorLabel(item.channel)}
                                                                {item.operation_number ? ` · ${item.operation_number}` : ''}
                                                            </span>
                                                            <div className="flex shrink-0 items-center gap-1.5">
                                                                {(item.duplicate_warnings?.length ?? 0) > 0 && (
                                                                    <AlertTriangle
                                                                        className="h-3.5 w-3.5 text-amber-600"
                                                                        aria-label="Posible duplicado"
                                                                    />
                                                                )}
                                                                <span
                                                                    className={cn(
                                                                        'h-2 w-2 rounded-full',
                                                                        item.status === 'approved'
                                                                            ? 'bg-emerald-500'
                                                                            : item.status === 'rejected'
                                                                              ? 'bg-red-500'
                                                                              : 'bg-amber-500'
                                                                    )}
                                                                    title={getStatusLabel(item.status)}
                                                                />
                                                            </div>
                                                        </div>
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </aside>

                                <section className="flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <Link
                                                    href={`/clients/${activeVoucher.client_id}`}
                                                    className="truncate text-sm font-semibold text-zinc-950 hover:underline"
                                                >
                                                    {activeVoucher.client_name}
                                                </Link>
                                                <Badge variant="outline">
                                                    {formatProveedorLabel(activeVoucher.channel)}
                                                </Badge>
                                                <Badge variant={getStatusVariant(activeVoucher.status)}>
                                                    {getStatusLabel(activeVoucher.status)}
                                                </Badge>
                                            </div>
                                            <p className="mt-0.5 text-xs text-zinc-500">
                                                {activeVoucher.client_document ? `DNI ${activeVoucher.client_document}` : 'Sin documento'}
                                                {activeVoucher.client_phone ? ` · ${activeVoucher.client_phone}` : ''}
                                                {activeVoucher.created_at ? ` · Enviado ${activeVoucher.created_at}` : ''}
                                            </p>
                                        </div>

                                        <div className="flex items-center gap-1.5">
                                            <span className="mr-1 text-xs tabular-nums text-zinc-400">
                                                {activeIndex + 1} de {filtered.length}
                                            </span>
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="outline"
                                                className="h-7 w-7"
                                                disabled={activeIndex <= 0}
                                                onClick={() => setSelectedId(filtered[activeIndex - 1].id)}
                                                aria-label="Comprobante anterior"
                                            >
                                                <ChevronLeft className="h-4 w-4" />
                                            </Button>
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="outline"
                                                className="h-7 w-7"
                                                disabled={activeIndex >= filtered.length - 1}
                                                onClick={() => setSelectedId(filtered[activeIndex + 1].id)}
                                                aria-label="Siguiente comprobante"
                                            >
                                                <ChevronRight className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.05fr)_minmax(310px,0.95fr)]">
                                        <div className="flex flex-col border-b border-zinc-200 bg-zinc-950 lg:border-b-0 lg:border-r">
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 px-3 py-2 text-zinc-300">
                                                <span className="text-xs font-medium text-zinc-400">
                                                    Vista del comprobante
                                                </span>
                                                <div className="flex items-center gap-1">
                                                    {isImageUrl(activeVoucher.file_url) && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => setZoomIndex((idx) => Math.max(0, idx - 1))}
                                                                disabled={zoomIndex === 0}
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                                                                title="Alejar"
                                                            >
                                                                <ZoomOut className="h-3.5 w-3.5" />
                                                            </button>
                                                            <span className="min-w-10 text-center text-[11px] font-medium tabular-nums text-zinc-300">
                                                                {zoomPercent}%
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    setZoomIndex((idx) =>
                                                                        Math.min(ZOOM_LEVELS.length - 1, idx + 1)
                                                                    )
                                                                }
                                                                disabled={zoomIndex === ZOOM_LEVELS.length - 1}
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                                                                title="Acercar"
                                                            >
                                                                <ZoomIn className="h-3.5 w-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setRotation((deg) => (deg + 90) % 360)}
                                                                className="inline-flex h-7 w-7 items-center justify-center rounded-md text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                                                                title="Rotar 90 grados"
                                                            >
                                                                <RotateCw className="h-3.5 w-3.5" />
                                                            </button>
                                                            {(zoomIndex > 0 || rotation !== 0) && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => {
                                                                        setZoomIndex(0);
                                                                        setRotation(0);
                                                                    }}
                                                                    className="rounded-md px-2 py-1 text-[11px] text-zinc-300 hover:bg-zinc-800 cursor-pointer"
                                                                >
                                                                    Ajustar
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                    {activeVoucher.file_url && (
                                                        <a
                                                            href={activeVoucher.file_url}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="inline-flex h-7 items-center gap-1 rounded-md bg-zinc-800 px-2.5 text-[11px] font-medium text-zinc-100 hover:bg-zinc-700"
                                                        >
                                                            <ExternalLink className="h-3 w-3" />
                                                            Original
                                                        </a>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="relative flex h-[480px] items-center justify-center overflow-auto p-4 sm:h-[620px]">
                                                {isImageUrl(activeVoucher.file_url) ? (
                                                    <div className="flex min-h-full min-w-full items-center justify-center">
                                                        <img
                                                            src={activeVoucher.file_url!}
                                                            alt={`Comprobante de ${activeVoucher.client_name}`}
                                                            style={{
                                                                width: zoomPercent === 100 ? 'auto' : `${zoomPercent}%`,
                                                                maxHeight: zoomPercent === 100 ? '580px' : 'none',
                                                                transform: rotation ? `rotate(${rotation}deg)` : undefined,
                                                            }}
                                                            className="max-w-full rounded-lg object-contain shadow-lg transition-transform duration-200"
                                                        />
                                                    </div>
                                                ) : (
                                                    <div className="flex max-w-xs flex-col items-center gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/90 p-6 text-center">
                                                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-800 text-zinc-200">
                                                            <FileText className="h-6 w-6" />
                                                        </div>
                                                        <div className="space-y-1">
                                                            <p className="text-sm font-semibold text-zinc-100">
                                                                {activeVoucher.file_url
                                                                    ? 'Documento PDF adjunto'
                                                                    : 'Reportado solo por código'}
                                                            </p>
                                                            <p className="text-xs text-zinc-400">
                                                                {activeVoucher.operation_number
                                                                    ? `N° de operación ${activeVoucher.operation_number}`
                                                                    : 'El cliente no adjuntó captura de pantalla.'}
                                                            </p>
                                                        </div>
                                                        {activeVoucher.file_url && (
                                                            <Button asChild size="sm" variant="secondary">
                                                                <a
                                                                    href={activeVoucher.file_url}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                >
                                                                    <ExternalLink className="h-3.5 w-3.5" />
                                                                    Abrir archivo PDF
                                                                </a>
                                                            </Button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-col justify-between gap-5 p-5">
                                            <div className="space-y-4">
                                                <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
                                                    <div className="grid grid-cols-2 gap-3">
                                                        <div>
                                                            <p className="text-xs text-zinc-500">Monto del voucher</p>
                                                            <p className="mt-0.5 text-xl font-bold tabular-nums text-zinc-950">
                                                                {formatSoles(activeVoucher.amount_cents)}
                                                            </p>
                                                        </div>
                                                        <div className="border-l border-zinc-200 pl-3">
                                                            <p className="text-xs text-zinc-500">Saldo de la cuota</p>
                                                            <p className="mt-0.5 text-xl font-bold tabular-nums text-zinc-700">
                                                                {activeVoucher.debt_id
                                                                    ? formatSoles(activeVoucher.debt_balance_cents)
                                                                    : 'Sin asignar'}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    {activeComparison && (
                                                        <div
                                                            className={cn(
                                                                'mt-3 rounded-lg px-2.5 py-1.5 text-xs font-medium',
                                                                activeComparison.tone === 'success' &&
                                                                    'bg-emerald-50 text-emerald-700',
                                                                activeComparison.tone === 'warning' &&
                                                                    'bg-amber-50 text-amber-800',
                                                                activeComparison.tone === 'info' &&
                                                                    'bg-sky-50 text-sky-800',
                                                                activeComparison.tone === 'neutral' &&
                                                                    'bg-zinc-200/70 text-zinc-700'
                                                            )}
                                                        >
                                                            {activeComparison.label}
                                                        </div>
                                                    )}
                                                </div>

                                                <dl className="space-y-2.5 text-xs">
                                                    <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-2.5">
                                                        <dt className="text-zinc-500">Concepto</dt>
                                                        <dd className="text-right font-medium text-zinc-900">
                                                            {activeVoucher.debt_id ? (
                                                                <Link
                                                                    href={`/debts/${activeVoucher.debt_id}`}
                                                                    className="hover:underline"
                                                                >
                                                                    {activeVoucher.debt_concept}
                                                                </Link>
                                                            ) : (
                                                                activeVoucher.debt_concept
                                                            )}
                                                            {activeVoucher.debt_due_date && (
                                                                <span className="block text-[11px] font-normal text-zinc-500">
                                                                    Vence {activeVoucher.debt_due_date}
                                                                </span>
                                                            )}
                                                        </dd>
                                                    </div>

                                                    <div className="flex items-center justify-between gap-3 border-b border-zinc-100 pb-2.5">
                                                        <dt className="text-zinc-500">N° de operación</dt>
                                                        <dd className="flex items-center gap-1.5 font-mono font-semibold text-zinc-900">
                                                            <span>{activeVoucher.operation_number ?? 'No indicado'}</span>
                                                            {activeVoucher.operation_number && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        handleCopyCode(activeVoucher.operation_number!)
                                                                    }
                                                                    className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500 hover:text-zinc-900 cursor-pointer"
                                                                    title="Copiar código"
                                                                >
                                                                    {copiedCode ? (
                                                                        <Check className="h-3 w-3 text-emerald-600" />
                                                                    ) : (
                                                                        <Copy className="h-3 w-3" />
                                                                    )}
                                                                </button>
                                                            )}
                                                        </dd>
                                                    </div>

                                                    {activeVoucher.notes && (
                                                        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                                                            <dt className="text-[11px] font-medium text-zinc-500">
                                                                Comentario del cliente
                                                            </dt>
                                                            <dd className="mt-1 text-xs text-zinc-800">
                                                                {activeVoucher.notes}
                                                            </dd>
                                                        </div>
                                                    )}
                                                </dl>
                                            </div>

                                            {activeVoucher.status === 'pending' ? (
                                                <div className="space-y-4 border-t border-zinc-100 pt-4">
                                                    {activeWarnings.length > 0 && (
                                                        <div className="space-y-2">
                                                            {activeWarnings.map((warning, idx) => (
                                                                <div
                                                                    key={`${warning.type}-${idx}`}
                                                                    className={cn(
                                                                        'flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs',
                                                                        warning.severity === 'danger'
                                                                            ? 'border-red-200 bg-red-50 text-red-800'
                                                                            : 'border-amber-200 bg-amber-50 text-amber-900'
                                                                    )}
                                                                >
                                                                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                                                    <span>{warning.message}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {activeInReviewMatches.length > 0 && (
                                                        <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3">
                                                            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800">
                                                                <Link2 className="h-3.5 w-3.5 text-[var(--kobra-accent)]" />
                                                                <span>Vincular con pago en revisión</span>
                                                            </div>
                                                            <div className="space-y-1.5">
                                                                {activeInReviewMatches.map((match) => {
                                                                    const isLinked = linkedPaymentId === match.id;
                                                                    return (
                                                                        <button
                                                                            key={match.id}
                                                                            type="button"
                                                                            onClick={() =>
                                                                                setLinkedPaymentId(
                                                                                    isLinked ? null : match.id
                                                                                )
                                                                            }
                                                                            className={cn(
                                                                                'flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                                                                                isLinked
                                                                                    ? 'border-[var(--kobra-accent)] bg-[var(--kobra-accent-soft)]/60 text-zinc-900'
                                                                                    : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                                                                            )}
                                                                        >
                                                                            <div className="min-w-0">
                                                                                <p className="truncate font-medium text-zinc-900">
                                                                                    {match.payer_raw}
                                                                                </p>
                                                                                <p className="text-[11px] text-zinc-500">
                                                                                    {formatProveedorLabel(match.provider)} ·{' '}
                                                                                    {match.payment_date ?? '-'}
                                                                                </p>
                                                                            </div>
                                                                            <span className="shrink-0 font-semibold tabular-nums text-zinc-900">
                                                                                {formatSoles(match.amount_cents)}
                                                                            </span>
                                                                        </button>
                                                                    );
                                                                })}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className="space-y-2">
                                                        <div className="flex items-center justify-between">
                                                            <Label
                                                                htmlFor="voucher-review-note"
                                                                className="text-xs font-medium text-zinc-700"
                                                            >
                                                                Motivo u observación (opcional)
                                                            </Label>
                                                            <span className="text-[11px] tabular-nums text-zinc-400">
                                                                {reviewNote.length}/250
                                                            </span>
                                                        </div>
                                                        <Textarea
                                                            id="voucher-review-note"
                                                            rows={3}
                                                            maxLength={250}
                                                            placeholder="Opcional: anota por qué apruebas o rechazas este comprobante..."
                                                            value={reviewNote}
                                                            onChange={(e) => setReviewNote(e.target.value)}
                                                        />
                                                    </div>

                                                    <div className="space-y-2.5">
                                                        <div>
                                                            <p className="mb-1.5 text-[11px] font-medium text-zinc-500">
                                                                Notas rápidas de aprobación
                                                            </p>
                                                            <QuickOptionChips
                                                                storageKey="kobra:chips:voucher_approval"
                                                                defaults={APPROVAL_CHIPS}
                                                                value={reviewNote}
                                                                onSelect={setReviewNote}
                                                                tone="emerald"
                                                                addLabel="Otro"
                                                                placeholder="Nueva nota de aprobación..."
                                                            />
                                                        </div>

                                                        <div>
                                                            <p className="mb-1.5 text-[11px] font-medium text-zinc-500">
                                                                Motivos frecuentes de rechazo
                                                            </p>
                                                            <QuickOptionChips
                                                                storageKey="kobra:chips:voucher_rejection"
                                                                defaults={REJECTION_CHIPS}
                                                                value={reviewNote}
                                                                onSelect={setReviewNote}
                                                                tone="red"
                                                                addLabel="Otro"
                                                                placeholder="Nuevo motivo de rechazo..."
                                                            />
                                                        </div>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800"
                                                            disabled={submittingAction !== null}
                                                            onClick={() =>
                                                                handleDecision(activeVoucher, 'reject', reviewNote)
                                                            }
                                                        >
                                                            <XCircle className="h-4 w-4" />
                                                            Rechazar
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            variant="accent"
                                                            disabled={submittingAction !== null || activeDebtAlreadyPaid}
                                                            onClick={() =>
                                                                handleDecision(
                                                                    activeVoucher,
                                                                    'approve',
                                                                    reviewNote,
                                                                    linkedPaymentId
                                                                )
                                                            }
                                                        >
                                                            <CheckCircle2 className="h-4 w-4" />
                                                            {linkedPaymentId ? 'Aprobar y vincular' : 'Aprobar pago'}
                                                        </Button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div
                                                    className={cn(
                                                        'rounded-xl border p-4 text-xs',
                                                        activeVoucher.status === 'approved'
                                                            ? 'border-emerald-200 bg-emerald-50/60 text-emerald-900'
                                                            : 'border-red-200 bg-red-50/60 text-red-900'
                                                    )}
                                                >
                                                    <div className="flex items-center justify-between gap-2 font-semibold">
                                                        <span>
                                                            {activeVoucher.status === 'approved'
                                                                ? 'Comprobante aprobado'
                                                                : 'Comprobante rechazado'}
                                                        </span>
                                                        {activeVoucher.reviewed_at && (
                                                            <span className="font-normal opacity-80">
                                                                {activeVoucher.reviewed_at}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {activeVoucher.reviewer_name && (
                                                        <p className="mt-1 opacity-85">
                                                            Revisado por {activeVoucher.reviewer_name}
                                                        </p>
                                                    )}
                                                    <p className="mt-2 rounded-lg bg-white/80 px-3 py-2 text-zinc-800">
                                                        {activeRecordedNote || 'Sin observación registrada.'}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </section>
                            </div>
                        )}

                        <PaginationBar paginated={vouchers} itemLabel="comprobantes" />
                    </div>
                ) : (
                    <DataTableShell
                        filterOptions={[
                            { value: 'pending', label: 'Pendientes', count: counts.pending },
                            { value: 'approved', label: 'Aprobados', count: counts.approved },
                            { value: 'rejected', label: 'Rechazados', count: counts.rejected },
                            { value: 'all', label: 'Todos' },
                        ]}
                        activeFilter={filters.status}
                        onFilterChange={handleFilter}
                        searchValue={search}
                        onSearchChange={setSearch}
                        searchPlaceholder="Buscar cliente, operación o concepto..."
                        selectedCount={selection.selectedIds.length}
                        onClearSelection={selection.clearSelection}
                        paginated={vouchers}
                        itemLabel="comprobantes"
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={selection.allChecked}
                                            onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                            aria-label="Seleccionar todos los comprobantes"
                                        />
                                    </TableHead>
                                    <TableHead className="w-12">#</TableHead>
                                    <TableHead>Cliente / Fecha</TableHead>
                                    <TableHead>Concepto / Operación</TableHead>
                                    <TableHead>Canal</TableHead>
                                    <TableHead>Estado / Observación</TableHead>
                                    <TableHead className="text-right">Monto</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filtered.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={8}
                                        icon={<FileCheck2 className="h-7 w-7" />}
                                        title="No hay comprobantes en esta vista"
                                        description="Cuando un cliente suba un voucher desde su portal aparecerá aquí."
                                    />
                                ) : (
                                    filtered.map((item, index) => {
                                        const checked = selection.selectedIds.includes(item.id);
                                        const note = item.review_note || item.rejection_reason;
                                        return (
                                            <TableRow key={item.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => selection.toggleRow(item.id)}
                                                        aria-label={`Seleccionar comprobante ${item.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, vouchers.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <Link
                                                        href={`/clients/${item.client_id}`}
                                                        className="font-semibold text-zinc-900 hover:underline"
                                                    >
                                                        {item.client_name}
                                                    </Link>
                                                    <p className="text-xs text-zinc-500 tabular-nums">
                                                        {item.created_at ?? '-'}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <p className="font-medium text-zinc-800">{item.debt_concept}</p>
                                                    <p className="text-xs text-zinc-500">
                                                        {item.operation_number
                                                            ? `Op. ${item.operation_number}`
                                                            : 'Sin código de operación'}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">{formatProveedorLabel(item.channel)}</Badge>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant={getStatusVariant(item.status)}>
                                                        {getStatusLabel(item.status)}
                                                    </Badge>
                                                    {note && (
                                                        <p className="mt-1 max-w-[220px] truncate text-xs text-zinc-500">
                                                            {note}
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                    {formatSoles(item.amount_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() => {
                                                                setSelectedId(item.id);
                                                                setViewMode('review');
                                                            }}
                                                        >
                                                            <Eye className="h-3.5 w-3.5" />
                                                            Revisar
                                                        </Button>
                                                        {item.status === 'pending' && (
                                                            <>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="accent"
                                                                    onClick={() => {
                                                                        setModalNote('');
                                                                        setModalDecision({
                                                                            voucher: item,
                                                                            action: 'approve',
                                                                        });
                                                                    }}
                                                                >
                                                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                                                    Aprobar
                                                                </Button>
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="outline"
                                                                    onClick={() => {
                                                                        setModalNote('');
                                                                        setModalDecision({
                                                                            voucher: item,
                                                                            action: 'reject',
                                                                        });
                                                                    }}
                                                                >
                                                                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                                                                    Rechazar
                                                                </Button>
                                                            </>
                                                        )}
                                                    </div>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </DataTableShell>
                )}
            </div>

            <Dialog open={Boolean(modalDecision)} onOpenChange={(open) => !open && setModalDecision(null)}>
                <DialogContent>
                    <DialogHeader
                        icon={
                            modalDecision?.action === 'approve' ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : (
                                <XCircle className="h-4 w-4 text-red-600" />
                            )
                        }
                        badge={modalDecision?.action === 'approve' ? 'Aprobación' : 'Rechazo'}
                    >
                        <DialogTitle>
                            {modalDecision?.action === 'approve' ? 'Aprobar comprobante' : 'Rechazar comprobante'}
                        </DialogTitle>
                        <DialogDescription>
                            {modalDecision?.voucher.client_name} ·{' '}
                            {modalDecision ? formatSoles(modalDecision.voucher.amount_cents) : ''}. La observación es
                            opcional.
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleModalSubmit}>
                        <DialogBody className="space-y-3">
                            <div className="space-y-1.5">
                                <Label htmlFor="voucher-modal-note" className="text-xs font-medium text-zinc-700">
                                    {modalDecision?.action === 'approve'
                                        ? 'Observación de aprobación (opcional)'
                                        : 'Motivo del rechazo (opcional)'}
                                </Label>
                                <Textarea
                                    id="voucher-modal-note"
                                    rows={3}
                                    maxLength={250}
                                    placeholder={
                                        modalDecision?.action === 'approve'
                                            ? 'Ej. Verificado en app bancaria.'
                                            : 'Ej. El número de operación no coincide.'
                                    }
                                    value={modalNote}
                                    onChange={(e) => setModalNote(e.target.value)}
                                />
                            </div>
                            <QuickOptionChips
                                storageKey={
                                    modalDecision?.action === 'approve'
                                        ? 'kobra:chips:voucher_approval'
                                        : 'kobra:chips:voucher_rejection'
                                }
                                defaults={modalDecision?.action === 'approve' ? APPROVAL_CHIPS : REJECTION_CHIPS}
                                value={modalNote}
                                onSelect={setModalNote}
                                tone={modalDecision?.action === 'approve' ? 'emerald' : 'red'}
                                addLabel="Otro"
                                placeholder={
                                    modalDecision?.action === 'approve'
                                        ? 'Nueva nota de aprobación...'
                                        : 'Nuevo motivo de rechazo...'
                                }
                            />
                        </DialogBody>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setModalDecision(null)}>
                                Cancelar
                            </Button>
                            <Button
                                type="submit"
                                variant={modalDecision?.action === 'approve' ? 'accent' : 'destructive'}
                                disabled={submittingAction !== null}
                            >
                                {modalDecision?.action === 'approve' ? 'Confirmar aprobación' : 'Confirmar rechazo'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

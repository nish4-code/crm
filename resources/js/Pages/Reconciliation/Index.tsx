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
    X,
    XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ReconciliationNavBar } from '@/components/ReconciliationNavBar';
import { PaginationBar } from '@/components/PaginationBar';
import { useCustomOptions } from '@/components/QuickOptionChips';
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
import { reviewReasonInfo } from '@/lib/labels';
import {
    cn,
    formatFechaCorta,
    formatFechaHoraLima,
    formatProveedorLabel,
    formatSoles,
} from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface CandidateDebt {
    id: string;
    concept: string;
    amount_cents: number;
    pending_balance_cents?: number;
    due_date: string;
    status?: string;
    client_id: string;
    client_name: string;
    client_document: string | null;
}

interface SuggestedDebt extends CandidateDebt {
    score: number;
    reason: string;
}

interface PendingPayment {
    id: string;
    payer_raw: string | null;
    payer_normalized: string | null;
    amount_cents: number | null;
    security_code: string | null;
    payment_date: string;
    status: string;
    review_reason: string | null;
    account_name: string;
    provider: string;
    tied_debts: CandidateDebt[];
    suggestions: SuggestedDebt[];
}

interface ResolvedPayment {
    id: string;
    payer_raw: string | null;
    amount_cents: number | null;
    payment_date: string;
    resolved_at: string | null;
    status: string;
    review_reason: string | null;
    account_name: string;
    provider: string;
    debt_concept: string | null;
    client_name: string | null;
    resolved_by: string;
}

interface ReconciliationProps {
    pending: PaginatedData<PendingPayment>;
    resolvedToday: PaginatedData<ResolvedPayment>;
    initialDebts: CandidateDebt[];
}

const ignoreReasons = ['Pago externo', 'Transferencia propia', 'Duplicado'];

function InspectorPanel({
    payment,
    initialDebts,
}: {
    payment: PendingPayment;
    initialDebts: CandidateDebt[];
}) {
    const [selectedDebt, setSelectedDebt] = useState<CandidateDebt | null>(null);
    const [saveAlias, setSaveAlias] = useState(true);
    const [comboboxOpen, setComboboxOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [debtOptions, setDebtOptions] = useState<CandidateDebt[]>(initialDebts);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [ignoreOpen, setIgnoreOpen] = useState(false);
    const [addingIgnoreReason, setAddingIgnoreReason] = useState(false);
    const [customIgnoreDraft, setCustomIgnoreDraft] = useState('');
    const ignoreOptions = useCustomOptions('kobra:chips:reconciliation_ignore', ignoreReasons);
    const [mode, setMode] = useState<'simple' | 'multiple'>('simple');
    const [splitRows, setSplitRows] = useState<Array<{ debt: CandidateDebt; amountSoles: string }>>([]);
    const [sendExcessToCredit, setSendExcessToCredit] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        setSelectedDebt(null);
        setSplitRows([]);
        setMode('simple');
        setSearchQuery('');
    }, [payment.id]);

    useEffect(() => {
        if (!comboboxOpen && mode !== 'multiple') return;

        const controller = new AbortController();
        const timer = setTimeout(() => {
            setLoadingOptions(true);
            const params = new URLSearchParams();
            if (searchQuery.trim() !== '') {
                params.set('q', searchQuery.trim());
            }
            if (payment.amount_cents !== null) {
                params.set('amount_cents', String(payment.amount_cents));
            }

            fetch(`/search/available-debts?${params.toString()}`, {
                signal: controller.signal,
                headers: { Accept: 'application/json' },
            })
                .then((res) => (res.ok ? res.json() : { data: [] }))
                .then((payload: { data?: CandidateDebt[] }) => {
                    setDebtOptions(payload.data ?? []);
                })
                .catch(() => {})
                .finally(() => setLoadingOptions(false));
        }, 180);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [comboboxOpen, mode, searchQuery, payment.amount_cents]);

    const exactAmountDebts = useMemo(
        () => debtOptions.filter((d) => (d.pending_balance_cents ?? d.amount_cents) === payment.amount_cents),
        [debtOptions, payment.amount_cents]
    );

    const otherDebts = useMemo(
        () => debtOptions.filter((d) => (d.pending_balance_cents ?? d.amount_cents) !== payment.amount_cents),
        [debtOptions, payment.amount_cents]
    );

    const splitTotalCents = splitRows.reduce((acc, row) => {
        const parsed = Math.round(Number(row.amountSoles.replace(',', '.')) * 100);
        return acc + (Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
    }, 0);

    const addDebtToSplit = (debt: CandidateDebt) => {
        if (splitRows.some((r) => r.debt.id === debt.id)) return;
        const balance = debt.pending_balance_cents ?? debt.amount_cents;
        const remainingPayment = Math.max(0, (payment.amount_cents ?? 0) - splitTotalCents);
        const suggested = Math.min(balance, remainingPayment > 0 ? remainingPayment : balance);
        setSplitRows((prev) => [...prev, { debt, amountSoles: (suggested / 100).toFixed(2) }]);
    };

    const handleAssign = (debtId: string) => {
        setSubmitting(true);
        router.post(
            `/reconciliation/${payment.id}/assign`,
            { debt_id: debtId, save_alias: saveAlias },
            { preserveScroll: true, onFinish: () => setSubmitting(false) }
        );
    };

    const handleApplyMultiple = () => {
        const applications = splitRows
            .map((row) => ({
                debt_id: row.debt.id,
                amount_cents: Math.round(Number(row.amountSoles.replace(',', '.')) * 100),
            }))
            .filter((item) => Number.isFinite(item.amount_cents) && item.amount_cents > 0);

        if (applications.length === 0) return;

        setSubmitting(true);
        router.post(
            `/reconciliation/${payment.id}/apply-multiple`,
            {
                applications,
                save_alias: saveAlias,
                send_excess_to_credit: sendExcessToCredit,
            },
            { preserveScroll: true, onFinish: () => setSubmitting(false) }
        );
    };

    const handleIgnore = (reason: string) => {
        setSubmitting(true);
        setIgnoreOpen(false);
        router.post(
            `/reconciliation/${payment.id}/ignore`,
            { reason },
            { preserveScroll: true, onFinish: () => setSubmitting(false) }
        );
    };

    const isTie = payment.review_reason === 'ambiguous_tie' && payment.tied_debts.length > 0;
    const reasonMeta = reviewReasonInfo[payment.review_reason ?? ''];

    return (
        <div className="flex h-full flex-col rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-slate-50/70 p-5">
                <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-3xl font-extrabold tracking-tight tabular-nums text-slate-900">
                            {formatSoles(payment.amount_cents)}
                        </span>
                        <Badge variant="accent">{formatProveedorLabel(payment.provider)}</Badge>
                        <Badge variant="warning">
                            {reasonMeta?.badge ?? 'En revisión'}
                        </Badge>
                    </div>
                    <p className="text-base font-semibold text-slate-900">
                        {payment.payer_raw ?? 'Pagador no identificado'}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                        {payment.account_name} · {formatFechaHoraLima(payment.payment_date)}
                        {payment.security_code ? ` · Cód. ${payment.security_code}` : ''}
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    {payment.amount_cents !== null && payment.amount_cents > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant={mode === 'multiple' ? 'accent' : 'outline'}
                            onClick={() => setMode(mode === 'multiple' ? 'simple' : 'multiple')}
                        >
                            <Split className="h-3.5 w-3.5" />
                            {mode === 'multiple' ? 'Volver a asignación simple' : 'Repartir en varias cuotas'}
                        </Button>
                    )}

                    <Popover
                        open={ignoreOpen}
                        onOpenChange={(open) => {
                            setIgnoreOpen(open);
                            if (!open) {
                                setAddingIgnoreReason(false);
                                setCustomIgnoreDraft('');
                            }
                        }}
                    >
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" disabled={submitting}>
                                <XCircle className="h-3.5 w-3.5 text-slate-500" />
                                Ignorar
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-60 p-1.5">
                            <p className="px-2 py-1 text-xs font-medium text-slate-500">
                                Selecciona el motivo
                            </p>
                            {ignoreOptions.defaults.map((reason) => (
                                <Button
                                    key={reason}
                                    variant="ghost"
                                    size="sm"
                                    className="w-full justify-start font-normal"
                                    onClick={() => handleIgnore(reason)}
                                >
                                    {reason}
                                </Button>
                            ))}
                            {ignoreOptions.customOptions.map((reason) => (
                                <div key={reason} className="flex items-center gap-1">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        className="flex-1 justify-start truncate font-normal"
                                        onClick={() => handleIgnore(reason)}
                                    >
                                        <span className="truncate">{reason}</span>
                                    </Button>
                                    <button
                                        type="button"
                                        onClick={() => ignoreOptions.removeOption(reason)}
                                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                                        title="Quitar motivo"
                                    >
                                        <X className="h-3 w-3" />
                                    </button>
                                </div>
                            ))}
                            <div className="mt-1 border-t border-slate-100 pt-1">
                                {addingIgnoreReason ? (
                                    <div className="flex items-center gap-1 px-1 py-0.5">
                                        <Input
                                            autoFocus
                                            maxLength={80}
                                            value={customIgnoreDraft}
                                            onChange={(e) => setCustomIgnoreDraft(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter') {
                                                    e.preventDefault();
                                                    const saved = ignoreOptions.addOption(customIgnoreDraft);
                                                    if (saved) {
                                                        setCustomIgnoreDraft('');
                                                        setAddingIgnoreReason(false);
                                                        handleIgnore(saved);
                                                    }
                                                } else if (e.key === 'Escape') {
                                                    setAddingIgnoreReason(false);
                                                    setCustomIgnoreDraft('');
                                                }
                                            }}
                                            placeholder="Escribe el motivo..."
                                            className="h-7 text-xs"
                                        />
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="accent"
                                            className="h-7 w-7 shrink-0"
                                            disabled={!customIgnoreDraft.trim()}
                                            onClick={() => {
                                                const saved = ignoreOptions.addOption(customIgnoreDraft);
                                                if (saved) {
                                                    setCustomIgnoreDraft('');
                                                    setAddingIgnoreReason(false);
                                                    handleIgnore(saved);
                                                }
                                            }}
                                        >
                                            <Check className="h-3.5 w-3.5" />
                                        </Button>
                                    </div>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="w-full justify-start text-xs font-medium text-slate-600"
                                        onClick={() => setAddingIgnoreReason(true)}
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Otro motivo
                                    </Button>
                                )}
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            <div className="flex-1 space-y-5 p-5">
                {reasonMeta?.explanation && (
                    <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 px-3.5 py-2.5 text-xs text-amber-950">
                        {reasonMeta.explanation}
                    </div>
                )}
                {mode === 'multiple' ? (
                    <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-slate-700">
                                Distribuir {formatSoles(payment.amount_cents)} en una o varias cuotas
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
                            {debtOptions.map((debt) => (
                                <div
                                    key={debt.id}
                                    className="flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs hover:bg-slate-50"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate font-semibold text-slate-900">{debt.client_name}</p>
                                        <p className="truncate text-slate-500">
                                            {debt.concept} · Saldo{' '}
                                            {formatSoles(debt.pending_balance_cents ?? debt.amount_cents)}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => addDebtToSplit(debt)}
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
                                        key={row.debt.id}
                                        className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate font-semibold text-slate-900">
                                                {row.debt.client_name}
                                            </p>
                                            <p className="truncate text-slate-500">{row.debt.concept}</p>
                                        </div>
                                        <Input
                                            className="h-8 w-28 text-right tabular-nums bg-white"
                                            value={row.amountSoles}
                                            onChange={(e) => {
                                                const next = [...splitRows];
                                                next[idx] = { ...row, amountSoles: e.target.value };
                                                setSplitRows(next);
                                            }}
                                        />
                                        <Button
                                            type="button"
                                            size="icon"
                                            variant="ghost"
                                            onClick={() =>
                                                setSplitRows((prev) => prev.filter((item) => item.debt.id !== row.debt.id))
                                            }
                                        >
                                            <Trash2 className="h-3.5 w-3.5 text-slate-500" />
                                        </Button>
                                    </div>
                                ))}

                                <div className="flex items-center justify-between rounded-lg bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-900 tabular-nums">
                                    <span>Distribuido: {formatSoles(splitTotalCents)}</span>
                                    <span>
                                        Excedente: {formatSoles(Math.max(0, (payment.amount_cents ?? 0) - splitTotalCents))}
                                    </span>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`exc-${payment.id}`}
                                            checked={sendExcessToCredit}
                                            onCheckedChange={(c) => setSendExcessToCredit(Boolean(c))}
                                        />
                                        <Label htmlFor={`exc-${payment.id}`} className="text-xs font-normal text-slate-600">
                                            Guardar el sobrante como saldo a favor del cliente
                                        </Label>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="accent"
                                        disabled={
                                            submitting ||
                                            splitTotalCents <= 0 ||
                                            splitTotalCents > (payment.amount_cents ?? 0)
                                        }
                                        onClick={handleApplyMultiple}
                                    >
                                        Aplicar distribución
                                    </Button>
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <>
                        {isTie && (
                            <div className="space-y-2.5">
                                <p className="text-xs font-semibold text-amber-800">
                                    Deudas en conflicto con el mismo monto y alias
                                </p>
                                <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-amber-200 bg-amber-50/30">
                                    {payment.tied_debts.map((debt) => (
                                        <div
                                            key={debt.id}
                                            className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                                        >
                                            <div>
                                                <p className="text-sm font-semibold text-slate-900">
                                                    {debt.client_name}
                                                </p>
                                                <p className="text-xs text-slate-500 tabular-nums">
                                                    {debt.concept} · Vence {formatFechaCorta(debt.due_date)} ·{' '}
                                                    {formatSoles(debt.amount_cents)}
                                                </p>
                                            </div>
                                            <Button
                                                size="sm"
                                                variant="accent"
                                                disabled={submitting}
                                                onClick={() => handleAssign(debt.id)}
                                            >
                                                Asignar
                                            </Button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {!isTie && payment.suggestions.length > 0 && (
                            <div className="space-y-2">
                                <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                                    <Sparkles className="h-3.5 w-3.5" />
                                    Sugerencias inteligentes
                                </p>
                                <div className="grid gap-2.5 sm:grid-cols-3">
                                    {payment.suggestions.map((sug) => (
                                        <div
                                            key={sug.id}
                                            className="flex flex-col justify-between gap-2 rounded-xl border border-blue-200/80 bg-blue-50/30 p-3"
                                        >
                                            <div className="space-y-0.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="truncate text-xs font-semibold text-slate-900">
                                                        {sug.client_name}
                                                    </p>
                                                    <Badge variant="accent">{sug.score}%</Badge>
                                                </div>
                                                <p className="truncate text-xs text-slate-600">{sug.concept}</p>
                                                <p className="text-[11px] text-slate-500">{sug.reason}</p>
                                            </div>
                                            <div className="flex items-center justify-between pt-1">
                                                <span className="text-xs font-bold tabular-nums text-slate-900">
                                                    {formatSoles(sug.pending_balance_cents ?? sug.amount_cents)}
                                                </span>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="accent"
                                                    disabled={submitting}
                                                    onClick={() => handleAssign(sug.id)}
                                                >
                                                    Aplicar cuota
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
                                                {selectedDebt
                                                    ? `${selectedDebt.client_name} - ${selectedDebt.concept} (${formatSoles(selectedDebt.pending_balance_cents ?? selectedDebt.amount_cents)})`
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
                                                {exactAmountDebts.length > 0 && (
                                                    <CommandGroup heading="Mismo monto exacto">
                                                        {exactAmountDebts.map((debt) => (
                                                            <CommandItem
                                                                key={debt.id}
                                                                value={String(debt.id)}
                                                                onSelect={() => {
                                                                    setSelectedDebt(debt);
                                                                    setComboboxOpen(false);
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        'mr-2 h-4 w-4 text-blue-700',
                                                                        selectedDebt?.id === debt.id
                                                                            ? 'opacity-100'
                                                                            : 'opacity-0'
                                                                    )}
                                                                />
                                                                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-slate-900">
                                                                            {debt.client_name}
                                                                        </p>
                                                                        <p className="truncate text-xs text-slate-500">
                                                                            {debt.concept}
                                                                        </p>
                                                                    </div>
                                                                    <span className="text-xs font-bold tabular-nums text-blue-700">
                                                                        {formatSoles(debt.pending_balance_cents ?? debt.amount_cents)}
                                                                    </span>
                                                                </div>
                                                            </CommandItem>
                                                        ))}
                                                    </CommandGroup>
                                                )}
                                                {otherDebts.length > 0 && (
                                                    <CommandGroup heading="Otras deudas pendientes">
                                                        {otherDebts.map((debt) => (
                                                            <CommandItem
                                                                key={debt.id}
                                                                value={String(debt.id)}
                                                                onSelect={() => {
                                                                    setSelectedDebt(debt);
                                                                    setComboboxOpen(false);
                                                                }}
                                                            >
                                                                <Check
                                                                    className={cn(
                                                                        'mr-2 h-4 w-4 text-blue-700',
                                                                        selectedDebt?.id === debt.id
                                                                            ? 'opacity-100'
                                                                            : 'opacity-0'
                                                                    )}
                                                                />
                                                                <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                                                                    <div className="min-w-0">
                                                                        <p className="truncate font-medium text-slate-900">
                                                                            {debt.client_name}
                                                                        </p>
                                                                        <p className="truncate text-xs text-slate-500">
                                                                            {debt.concept}
                                                                        </p>
                                                                    </div>
                                                                    <span className="text-xs font-medium tabular-nums text-slate-600">
                                                                        {formatSoles(debt.pending_balance_cents ?? debt.amount_cents)}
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
                                    disabled={submitting || selectedDebt === null}
                                    onClick={() => selectedDebt && handleAssign(selectedDebt.id)}
                                >
                                    Asignar pago
                                </Button>
                            </div>
                        </div>
                    </>
                )}

                {payment.payer_normalized && (
                    <div className="flex items-center gap-2 border-t border-slate-100 pt-4">
                        <Checkbox
                            id={`alias-${payment.id}`}
                            checked={saveAlias}
                            onCheckedChange={(checked) => setSaveAlias(Boolean(checked))}
                        />
                        <Label
                            htmlFor={`alias-${payment.id}`}
                            className="text-xs font-normal text-slate-600 cursor-pointer"
                        >
                            Vincular &quot;{payment.payer_normalized}&quot; a este cliente para conciliar sus próximos pagos automáticamente
                        </Label>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function ReconciliationIndex({
    pending,
    resolvedToday,
    initialDebts,
}: ReconciliationProps) {
    const [reasonFilter, setReasonFilter] = useState<string>('all');
    const [queueSearch, setQueueSearch] = useState('');
    const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(
        pending.data[0]?.id ?? null
    );

    const filteredPending = useMemo(() => {
        return pending.data.filter((payment) => {
            if (reasonFilter !== 'all' && payment.review_reason !== reasonFilter) {
                return false;
            }
            if (queueSearch.trim() !== '') {
                const q = queueSearch.trim().toLowerCase();
                const text = `${payment.payer_raw ?? ''} ${payment.account_name} ${payment.amount_cents ?? ''}`.toLowerCase();
                return text.includes(q);
            }
            return true;
        });
    }, [pending.data, reasonFilter, queueSearch]);

    const activePayment = useMemo(() => {
        return (
            filteredPending.find((p) => p.id === selectedPaymentId) ??
            filteredPending[0] ??
            null
        );
    }, [filteredPending, selectedPaymentId]);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (
                event.target instanceof HTMLInputElement ||
                event.target instanceof HTMLTextAreaElement ||
                filteredPending.length === 0
            ) {
                return;
            }
            const currentIdx = filteredPending.findIndex((p) => p.id === activePayment?.id);
            if (event.key.toLowerCase() === 'j' && currentIdx < filteredPending.length - 1) {
                setSelectedPaymentId(filteredPending[currentIdx + 1].id);
            } else if (event.key.toLowerCase() === 'k' && currentIdx > 0) {
                setSelectedPaymentId(filteredPending[currentIdx - 1].id);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [filteredPending, activePayment?.id]);

    const handleUndo = (paymentId: string) => {
        router.post(`/reconciliation/${paymentId}/undo`, {}, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Conciliación de pagos"
            subtitle="Asigna pagos recibidos por Yape, Plin o banco a sus cuotas correspondientes"
        >
            <Head title="Conciliación de pagos" />

            <ReconciliationNavBar />

            <Tabs defaultValue="pending" className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <TabsList>
                        <TabsTrigger value="pending" className="tabular-nums">
                            Cola por revisar ({pending.total})
                        </TabsTrigger>
                        <TabsTrigger value="resolved" className="tabular-nums">
                            Resueltos hoy ({resolvedToday.total})
                        </TabsTrigger>
                    </TabsList>

                    {pending.data.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[
                                { key: 'all', label: 'Todos' },
                                { key: 'unknown_alias', label: 'Cliente no reconocido' },
                                { key: 'ambiguous_tie', label: 'Varias cuotas iguales' },
                                { key: 'amount_mismatch', label: 'Monto distinto' },
                                { key: 'possible_duplicate', label: 'Posible repetido' },
                            ].map((pill) => (
                                <Button
                                    key={pill.key}
                                    type="button"
                                    size="sm"
                                    variant={reasonFilter === pill.key ? 'accent' : 'outline'}
                                    onClick={() => setReasonFilter(pill.key)}
                                >
                                    {pill.label}
                                </Button>
                            ))}
                        </div>
                    )}
                </div>

                <TabsContent value="pending" className="space-y-4">
                    {pending.data.length === 0 ? (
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
                                        {filteredPending.length === 0 ? (
                                            <p className="p-6 text-center text-xs text-slate-500">
                                                Ningún pago coincide con el filtro actual.
                                            </p>
                                        ) : (
                                            filteredPending.map((payment) => {
                                                const isSelected = activePayment?.id === payment.id;
                                                return (
                                                    <button
                                                        key={payment.id}
                                                        type="button"
                                                        onClick={() => setSelectedPaymentId(payment.id)}
                                                        className={cn(
                                                            'w-full px-4 py-3 text-left transition-colors cursor-pointer',
                                                            isSelected
                                                                ? 'border-l-2 border-blue-700 bg-blue-50/60'
                                                                : 'hover:bg-slate-50'
                                                        )}
                                                    >
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-base font-bold tabular-nums text-slate-900">
                                                                {formatSoles(payment.amount_cents)}
                                                            </span>
                                                            <Badge variant="warning">
                                                                {reviewReasonInfo[payment.review_reason ?? '']?.badge ?? 'En revisión'}
                                                            </Badge>
                                                        </div>
                                                        <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                                                            {payment.payer_raw ?? 'Pagador no identificado'}
                                                        </p>
                                                        <p className="mt-0.5 truncate text-[11px] text-slate-500 tabular-nums">
                                                            {payment.account_name} · {formatFechaHoraLima(payment.payment_date)}
                                                        </p>
                                                    </button>
                                                );
                                            })
                                        )}
                                    </div>
                                </div>

                                <div className="lg:col-span-7 xl:col-span-8">
                                    {activePayment ? (
                                        <InspectorPanel payment={activePayment} initialDebts={initialDebts} />
                                    ) : (
                                        <Card className="border-slate-200 bg-white">
                                            <CardContent className="py-16 text-center text-sm text-slate-500">
                                                Selecciona un pago de la cola para conciliarlo.
                                            </CardContent>
                                        </Card>
                                    )}
                                </div>
                            </div>

                            <PaginationBar paginated={pending} />
                        </>
                    )}
                </TabsContent>

                <TabsContent value="resolved" className="space-y-3">
                    {resolvedToday.data.length === 0 ? (
                        <Card className="border-slate-200 bg-white">
                            <CardContent className="py-10 text-center text-sm text-slate-500">
                                Aún no hay pagos resueltos hoy.
                            </CardContent>
                        </Card>
                    ) : (
                        <>
                            {resolvedToday.data.map((payment) => (
                                <Card key={payment.id} className="border-slate-200 bg-white">
                                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                                        <div className="space-y-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="text-lg font-bold tabular-nums text-slate-900">
                                                    {formatSoles(payment.amount_cents)}
                                                </span>
                                                <Badge variant="accent">
                                                    {formatProveedorLabel(payment.provider)}
                                                </Badge>
                                                <Badge variant={payment.status === 'ignored' ? 'default' : 'success'}>
                                                    {payment.status === 'auto_reconciled'
                                                        ? 'Automático'
                                                        : payment.status === 'assigned'
                                                          ? 'Asignado'
                                                          : 'Ignorado'}
                                                </Badge>
                                            </div>
                                            <p className="text-sm font-medium text-slate-800">
                                                {payment.payer_raw ?? 'Sin pagador'}
                                                {payment.client_name ? ` -> ${payment.client_name}` : ''}
                                            </p>
                                            <p className="text-xs text-slate-500 tabular-nums">
                                                {payment.debt_concept ?? 'Sin deuda asociada'} · {payment.account_name} ·{' '}
                                                {formatFechaHoraLima(payment.resolved_at)} · {payment.resolved_by}
                                            </p>
                                        </div>

                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={() => handleUndo(payment.id)}
                                        >
                                            <RotateCcw className="h-3.5 w-3.5" />
                                            Deshacer
                                        </Button>
                                    </CardContent>
                                </Card>
                            ))}
                            <PaginationBar paginated={resolvedToday} />
                        </>
                    )}
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}

import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    MessageSquare,
    Play,
    Plus,
    RotateCcw,
    Send,
    SlidersHorizontal,
    Trash2,
    User,
    Zap,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { PortfolioNavBar } from '@/components/PortfolioNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogBody,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { formatChannelLabel } from '@/lib/labels';
import { formatFechaCorta, formatSoles } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface TemplateItem {
    id: string;
    name: string;
    channel: string;
    event: string;
    subject: string | null;
    body: string;
    is_active: boolean;
}

interface CollectibleDebtItem {
    id: string;
    concept: string;
    amount_cents: number;
    pending_balance_cents: number;
    due_date: string;
    is_overdue: boolean;
    client_id: string;
    client_name: string;
    client_phone: string | null;
    collector_id?: string | null;
    collector_name?: string | null;
    portal_url: string | null;
}

interface RuleItem {
    id: string;
    name: string;
    relative_days: number;
    action: string;
    channel: string;
    message_template: string | null;
    is_active: boolean;
}

interface CollectorItem {
    id: string;
    name: string;
    role: string;
}

interface HistoryItem {
    id: string;
    client_name: string;
    debt_concept: string;
    channel: string;
    destination: string;
    message: string;
    status: string;
    sent_at: string | null;
}

interface CollectionsProps {
    templates: TemplateItem[];
    collectibleDebts: PaginatedData<CollectibleDebtItem>;
    history: PaginatedData<HistoryItem>;
    rules?: RuleItem[];
    collectors?: CollectorItem[];
}

const defaultTemplate =
    'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} con vencimiento {vencimiento}. Consulta tu portal: {portal_url}';

const actionLabels: Record<string, string> = {
    notify_whatsapp: 'Notificar WhatsApp',
    notify_email: 'Notificar correo',
    suspend_subscription: 'Suspender suscripción',
};

const eventLabels: Record<string, string> = {
    pre_due_reminder: 'Recordatorio previo',
    overdue_notice: 'Aviso vencido',
    payment_receipt: 'Comprobante de pago',
    manual: 'Manual',
};

function renderPreview(template: string, debt: CollectibleDebtItem): string {
    return template
        .replaceAll('{cliente}', debt.client_name)
        .replaceAll('{concepto}', debt.concept)
        .replaceAll('{monto}', formatSoles(debt.pending_balance_cents))
        .replaceAll('{vencimiento}', formatFechaCorta(debt.due_date))
        .replaceAll('{portal_url}', debt.portal_url ?? '');
}

function buildWhatsAppUrl(phone: string | null, message: string): string | null {
    if (!phone) return null;
    const digits = phone.replace(/\D+/g, '');
    if (digits.length < 9) return null;
    const normalized = digits.length === 9 ? `51${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export default function CollectionsIndex({
    templates,
    collectibleDebts,
    history,
    rules = [],
    collectors = [],
}: CollectionsProps) {
    const [tplOpen, setTplOpen] = useState(false);
    const [ruleOpen, setRuleOpen] = useState(false);
    const [urgency, setUrgency] = useState<'all' | 'overdue' | 'upcoming'>('all');
    const [collectorFilter, setCollectorFilter] = useState<string>('all');
    const [searchPortfolio, setSearchPortfolio] = useState('');
    const [searchHistory, setSearchHistory] = useState('');
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
        templates[0] ? String(templates[0].id) : 'default'
    );
    const [previewDebtId, setPreviewDebtId] = useState<string | null>(
        collectibleDebts.data[0]?.id ?? null
    );
    const [burstIdx, setBurstIdx] = useState<number>(0);
    const [burstCompleted, setBurstCompleted] = useState<string[]>([]);

    const [ruleTiming, setRuleTiming] = useState<'before' | 'on_due' | 'after'>('before');
    const [ruleDays, setRuleDays] = useState('3');

    const ruleForm = useForm({
        name: '',
        relative_days: '-3',
        action: 'notify_whatsapp',
        channel: 'whatsapp',
        message_template: defaultTemplate,
    });

    const ruleValidation = useClientValidation<typeof ruleForm.data>({
        name: [v.required('Ingresa un nombre para la regla.'), v.minLength(3)],
    });

    const handleCreateRule = (event: FormEvent) => {
        event.preventDefault();
        const absDays = Math.max(1, Math.min(180, Number(ruleDays) || 1));
        const computedDays = ruleTiming === 'on_due' ? 0 : ruleTiming === 'before' ? -Math.min(30, absDays) : absDays;
        if (!ruleValidation.validate(ruleForm.data)) return;
        router.post(
            '/collections/rules',
            {
                ...ruleForm.data,
                relative_days: computedDays,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    ruleForm.reset('name');
                    ruleValidation.clear();
                    setRuleOpen(false);
                },
            }
        );
    };

    const tplForm = useForm({
        name: '',
        channel: 'whatsapp',
        event: 'pre_due_reminder',
        subject: '',
        body: defaultTemplate,
    });

    const tplValidation = useClientValidation<typeof tplForm.data>({
        name: [v.required('Ingresa un nombre para la plantilla.'), v.minLength(3)],
        body: [v.required('Escribe el mensaje de la plantilla.'), v.minLength(10)],
    });

    const activeTemplateText = useMemo(() => {
        if (selectedTemplateId === 'default') return defaultTemplate;
        return templates.find((p) => String(p.id) === selectedTemplateId)?.body ?? defaultTemplate;
    }, [selectedTemplateId, templates]);

    const filteredDebts = useMemo(() => {
        const term = searchPortfolio.trim().toLowerCase();
        return collectibleDebts.data.filter((d) => {
            if (urgency === 'overdue' && !d.is_overdue) return false;
            if (urgency === 'upcoming' && d.is_overdue) return false;
            if (collectorFilter === 'unassigned' && d.collector_id) return false;
            if (collectorFilter !== 'all' && collectorFilter !== 'unassigned' && d.collector_id !== collectorFilter) {
                return false;
            }
            if (!term) return true;
            return (
                d.client_name.toLowerCase().includes(term) ||
                d.concept.toLowerCase().includes(term) ||
                (d.client_phone ?? '').toLowerCase().includes(term)
            );
        });
    }, [collectibleDebts.data, urgency, collectorFilter, searchPortfolio]);

    const filteredHistory = useMemo(() => {
        const term = searchHistory.trim().toLowerCase();
        if (!term) return history.data;
        return history.data.filter(
            (item) =>
                item.client_name.toLowerCase().includes(term) ||
                item.destination.toLowerCase().includes(term) ||
                item.message.toLowerCase().includes(term)
        );
    }, [history.data, searchHistory]);

    const portfolioSelection = useTableSelection(filteredDebts.map((d) => d.id));
    const historySelection = useTableSelection(filteredHistory.map((h) => h.id));

    const previewDebt =
        filteredDebts.find((d) => d.id === previewDebtId) ?? filteredDebts[0] ?? null;

    const previewMessage = previewDebt ? renderPreview(activeTemplateText, previewDebt) : '';
    const previewWaUrl = previewDebt ? buildWhatsAppUrl(previewDebt.client_phone, previewMessage) : null;

    const burstDebt = filteredDebts[burstIdx] ?? null;
    const burstMessage = burstDebt ? renderPreview(activeTemplateText, burstDebt) : '';
    const burstWaUrl = burstDebt ? buildWhatsAppUrl(burstDebt.client_phone, burstMessage) : null;

    const handleBurstSendAndNext = () => {
        if (!burstDebt) return;
        handleSend(burstDebt, true);
        setBurstCompleted((prev) => (prev.includes(burstDebt.id) ? prev : [...prev, burstDebt.id]));
        setBurstIdx((prev) => prev + 1);
    };

    const handleCreateTemplate = (event: FormEvent) => {
        event.preventDefault();
        if (!tplValidation.validate(tplForm.data)) return;
        tplForm.post('/collections/templates', {
            onSuccess: () => {
                tplForm.reset('name', 'subject');
                tplValidation.clear();
                setTplOpen(false);
            },
        });
    };

    const handleSend = (debt: CollectibleDebtItem, openWhatsApp = false) => {
        if (openWhatsApp) {
            const msg = renderPreview(activeTemplateText, debt);
            const waUrl = buildWhatsAppUrl(debt.client_phone, msg);
            if (waUrl) {
                window.open(waUrl, '_blank', 'noopener,noreferrer');
            }
        }

        router.post(
            `/collections/debts/${debt.id}/reminder`,
            {
                channel: 'whatsapp',
                template_id: selectedTemplateId !== 'default' ? selectedTemplateId : null,
            },
            { preserveScroll: true }
        );
    };

    return (
        <AppLayout
            title="Cobranza activa"
            subtitle="Bandejas de urgencia, vista previa del mensaje en vivo y envío directo por WhatsApp"
            actions={
                <Dialog open={tplOpen} onOpenChange={setTplOpen}>
                    <DialogTrigger asChild>
                        <Button variant="accent" size="sm">
                            <Plus className="h-4 w-4" />
                            Nueva plantilla
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader
                            icon={<MessageSquare className="h-4 w-4" />}
                            badge="Mensajería"
                        >
                            <DialogTitle>Crear plantilla de cobranza</DialogTitle>
                            <DialogDescription>
                                Haz clic en una variable para insertarla en el cuerpo del mensaje.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleCreateTemplate} noValidate>
                            <DialogBody>
                                <FormField
                                    label="Nombre"
                                    htmlFor="tpl-name"
                                    required
                                    error={tplValidation.getError('name', tplForm.errors)}
                                >
                                    <Input
                                        id="tpl-name"
                                        placeholder="Ej. Aviso 3 días antes"
                                        className={errorRing(tplValidation.getError('name', tplForm.errors))}
                                        value={tplForm.data.name}
                                        onChange={(e) => {
                                            tplForm.setData('name', e.target.value);
                                            tplValidation.validateField('name', e.target.value);
                                        }}
                                    />
                                </FormField>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label>Canal</Label>
                                        <Select
                                            value={tplForm.data.channel}
                                            onValueChange={(val) => tplForm.setData('channel', val)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                                                <SelectItem value="email">Correo</SelectItem>
                                                <SelectItem value="sms">SMS</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Evento</Label>
                                        <Select
                                            value={tplForm.data.event}
                                            onValueChange={(val) => tplForm.setData('event', val)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="pre_due_reminder">Recordatorio previo</SelectItem>
                                                <SelectItem value="overdue_notice">Aviso vencido</SelectItem>
                                                <SelectItem value="payment_receipt">Comprobante de pago</SelectItem>
                                                <SelectItem value="manual">Manual</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <Label htmlFor="tpl-body">Mensaje</Label>
                                        <div className="flex flex-wrap gap-1">
                                            {['{cliente}', '{concepto}', '{monto}', '{vencimiento}', '{portal_url}'].map(
                                                (token) => (
                                                    <button
                                                        key={token}
                                                        type="button"
                                                        onClick={() =>
                                                            tplForm.setData('body', `${tplForm.data.body} ${token}`.trim())
                                                        }
                                                        className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-100 cursor-pointer"
                                                    >
                                                        {token}
                                                    </button>
                                                )
                                            )}
                                        </div>
                                    </div>
                                    <Textarea
                                        id="tpl-body"
                                        rows={4}
                                        className={errorRing(tplValidation.getError('body', tplForm.errors))}
                                        value={tplForm.data.body}
                                        onChange={(e) => {
                                            tplForm.setData('body', e.target.value);
                                            tplValidation.validateField('body', e.target.value);
                                        }}
                                    />
                                    {tplValidation.getError('body', tplForm.errors) && (
                                        <p className="text-xs font-medium text-red-600">
                                            {tplValidation.getError('body', tplForm.errors)}
                                        </p>
                                    )}
                                </div>
                            </DialogBody>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setTplOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="accent" disabled={tplForm.processing}>
                                    Guardar plantilla
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            }
        >
            <Head title="Cobranza activa" />

            <PortfolioNavBar />

            <Tabs defaultValue="portfolio" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="portfolio" className="tabular-nums">
                        Cartera por notificar ({collectibleDebts.total})
                    </TabsTrigger>
                    <TabsTrigger value="burst" className="inline-flex items-center gap-1.5 tabular-nums">
                        <Zap className="h-3.5 w-3.5" />
                        Cobrar uno por uno ({filteredDebts.length})
                    </TabsTrigger>
                    <TabsTrigger value="history" className="tabular-nums">
                        Historial de envíos ({history.total})
                    </TabsTrigger>
                    <TabsTrigger value="templates" className="tabular-nums">
                        Plantillas ({templates.length})
                    </TabsTrigger>
                    <TabsTrigger value="rules" className="tabular-nums">
                        Avisos automáticos ({rules.length})
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="portfolio" className="space-y-4">
                    <div className="grid gap-4 xl:grid-cols-12">
                        <div className="xl:col-span-8">
                            <DataTableShell
                                filterOptions={[
                                    { value: 'all', label: 'Todas', count: collectibleDebts.data.length },
                                    {
                                        value: 'overdue',
                                        label: 'Vencidas',
                                        count: collectibleDebts.data.filter((d) => d.is_overdue).length,
                                    },
                                    {
                                        value: 'upcoming',
                                        label: 'Por vencer',
                                        count: collectibleDebts.data.filter((d) => !d.is_overdue).length,
                                    },
                                ]}
                                activeFilter={urgency}
                                onFilterChange={(val) => setUrgency(val as 'all' | 'overdue' | 'upcoming')}
                                searchValue={searchPortfolio}
                                onSearchChange={setSearchPortfolio}
                                searchPlaceholder="Buscar cliente, concepto o teléfono..."
                                filters={
                                    collectors.length > 0 ? (
                                        <Select value={collectorFilter} onValueChange={setCollectorFilter}>
                                            <SelectTrigger className="h-8 w-full bg-white text-xs sm:w-44">
                                                <SelectValue placeholder="Ruta / Cobrador" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="all">Todos los cobradores</SelectItem>
                                                <SelectItem value="unassigned">Sin cobrador asignado</SelectItem>
                                                {collectors.map((c) => (
                                                    <SelectItem key={c.id} value={c.id}>
                                                        Ruta: {c.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    ) : undefined
                                }
                                toolbarRight={
                                    <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                                        <SelectTrigger className="h-8 w-full bg-white text-xs sm:w-56">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="default">Mensaje estándar de cobranza</SelectItem>
                                            {templates.map((p) => (
                                                <SelectItem key={p.id} value={String(p.id)}>
                                                    {p.name} ({p.channel})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                }
                                selectedCount={portfolioSelection.selectedIds.length}
                                onClearSelection={portfolioSelection.clearSelection}
                                paginated={collectibleDebts}
                                itemLabel="cuotas"
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-10">
                                                <Checkbox
                                                    checked={portfolioSelection.allChecked}
                                                    onCheckedChange={(c) => portfolioSelection.toggleAll(Boolean(c))}
                                                    aria-label="Seleccionar todas las cuotas"
                                                />
                                            </TableHead>
                                            <TableHead className="w-12">#</TableHead>
                                            <TableHead>Cliente</TableHead>
                                            <TableHead>Concepto</TableHead>
                                            <TableHead>Cobrador</TableHead>
                                            <TableHead>Vencimiento</TableHead>
                                            <TableHead className="text-right">Saldo</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {filteredDebts.length === 0 ? (
                                            <TableEmptyRow
                                                colSpan={8}
                                                icon={<MessageSquare className="h-7 w-7" />}
                                                title="No hay cuotas en esta bandeja"
                                                description="Cambia el filtro de urgencia o limpia la búsqueda."
                                            />
                                        ) : (
                                            filteredDebts.map((debt, index) => {
                                                const checked = portfolioSelection.selectedIds.includes(debt.id);
                                                return (
                                                    <TableRow
                                                        key={debt.id}
                                                        className={
                                                            checked || previewDebt?.id === debt.id
                                                                ? 'cursor-pointer bg-zinc-100/70'
                                                                : 'cursor-pointer'
                                                        }
                                                        onClick={() => setPreviewDebtId(debt.id)}
                                                    >
                                                        <TableCell onClick={(e) => e.stopPropagation()}>
                                                            <Checkbox
                                                                checked={checked}
                                                                onCheckedChange={() => portfolioSelection.toggleRow(debt.id)}
                                                                aria-label={`Seleccionar cuota ${debt.id}`}
                                                            />
                                                        </TableCell>
                                                        <TableCell className="text-xs tabular-nums text-zinc-400">
                                                            {getRowNumber(index, collectibleDebts.from)}
                                                        </TableCell>
                                                        <TableCell>
                                                            <p className="font-semibold text-zinc-900">
                                                                {debt.client_name}
                                                            </p>
                                                            <p className="text-xs text-zinc-500 tabular-nums">
                                                                {debt.client_phone ?? 'Sin teléfono'}
                                                            </p>
                                                        </TableCell>
                                                        <TableCell>{debt.concept}</TableCell>
                                                        <TableCell onClick={(e) => e.stopPropagation()}>
                                                            <Select
                                                                value={debt.collector_id ?? 'none'}
                                                                onValueChange={(val) =>
                                                                    router.patch(
                                                                        `/debts/${debt.id}/collector`,
                                                                        { collector_id: val === 'none' ? null : val },
                                                                        { preserveScroll: true }
                                                                    )
                                                                }
                                                            >
                                                                <SelectTrigger className="h-7 w-32 text-xs">
                                                                    <SelectValue placeholder="Sin ruta" />
                                                                </SelectTrigger>
                                                                <SelectContent>
                                                                    <SelectItem value="none">Sin asignar</SelectItem>
                                                                    {collectors.map((c) => (
                                                                        <SelectItem key={c.id} value={c.id}>
                                                                            {c.name}
                                                                        </SelectItem>
                                                                    ))}
                                                                </SelectContent>
                                                            </Select>
                                                        </TableCell>
                                                        <TableCell className="text-xs tabular-nums">
                                                            <span
                                                                className={
                                                                    debt.is_overdue
                                                                        ? 'font-semibold text-red-600'
                                                                        : 'text-zinc-600'
                                                                }
                                                            >
                                                                {formatFechaCorta(debt.due_date)}
                                                            </span>
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                            {formatSoles(debt.pending_balance_cents)}
                                                        </TableCell>
                                                        <TableCell
                                                            className="text-right"
                                                            onClick={(e) => e.stopPropagation()}
                                                        >
                                                            <div className="flex items-center justify-end gap-1.5">
                                                                <Button
                                                                    type="button"
                                                                    size="sm"
                                                                    variant="accent"
                                                                    onClick={() => handleSend(debt, true)}
                                                                >
                                                                    <Send className="h-3.5 w-3.5" />
                                                                    WhatsApp
                                                                </Button>
                                                            </div>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })
                                        )}
                                    </TableBody>
                                </Table>
                            </DataTableShell>
                        </div>

                        <Card className="border-zinc-200 bg-white xl:col-span-4">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-zinc-900">
                                    Vista previa del mensaje
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    {previewDebt
                                        ? `Para ${previewDebt.client_name}`
                                        : 'Selecciona una cuota para previsualizar'}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {previewDebt ? (
                                    <>
                                        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-800 whitespace-pre-wrap">
                                            {previewMessage}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <Button
                                                type="button"
                                                variant="accent"
                                                size="sm"
                                                className="flex-1"
                                                onClick={() => handleSend(previewDebt, true)}
                                            >
                                                <Send className="h-3.5 w-3.5" />
                                                {previewWaUrl ? 'Abrir WhatsApp y registrar' : 'Registrar envío'}
                                            </Button>
                                            {previewDebt.portal_url && (
                                                <Button asChild size="sm" variant="outline">
                                                    <a href={previewDebt.portal_url} target="_blank" rel="noreferrer">
                                                        <ExternalLink className="h-3.5 w-3.5" />
                                                        Portal
                                                    </a>
                                                </Button>
                                            )}
                                        </div>
                                    </>
                                ) : (
                                    <p className="text-xs text-zinc-500">Sin cuotas seleccionadas.</p>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>

                <TabsContent value="burst" className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
                        <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-900 text-white">
                                <Zap className="h-4 w-4" />
                            </div>
                            <div>
                                <p className="text-sm font-semibold text-zinc-900">Cobranza guiada uno a uno</p>
                                <p className="text-xs text-zinc-500 tabular-nums">
                                    {filteredDebts.length === 0
                                        ? 'No hay cuotas en la cola actual'
                                        : burstDebt
                                          ? `Cliente ${burstIdx + 1} de ${filteredDebts.length} · ${burstCompleted.length} gestionados en esta sesión`
                                          : `Sesión completada · ${burstCompleted.length} clientes gestionados`}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
                                <SelectTrigger className="h-8 w-56 bg-white text-xs">
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="default">Mensaje estándar de cobranza</SelectItem>
                                    {templates.map((p) => (
                                        <SelectItem key={p.id} value={String(p.id)}>
                                            {p.name} ({p.channel})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            {burstIdx > 0 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setBurstIdx(0)}
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    Reiniciar
                                </Button>
                            )}
                        </div>
                    </div>

                    {filteredDebts.length > 0 && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-200">
                            <div
                                className="h-full rounded-full bg-zinc-900 transition-all"
                                style={{
                                    width: `${Math.min(
                                        100,
                                        Math.round((Math.min(burstIdx, filteredDebts.length) / filteredDebts.length) * 100)
                                    )}%`,
                                }}
                            />
                        </div>
                    )}

                    {!burstDebt ? (
                        <Card className="border-zinc-200 bg-white">
                            <CardContent className="flex flex-col items-center justify-center py-14 text-center">
                                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                                    <CheckCircle2 className="h-6 w-6" />
                                </div>
                                <p className="mt-3 text-base font-semibold text-zinc-900">
                                    {filteredDebts.length === 0
                                        ? 'No hay cuotas pendientes por notificar'
                                        : 'Ráfaga de cobranza completada'}
                                </p>
                                <p className="mt-1 text-xs text-zinc-500">
                                    {filteredDebts.length === 0
                                        ? 'Ajusta los filtros en la bandeja principal para cargar cuotas.'
                                        : `Has recorrido los ${filteredDebts.length} clientes de esta lista.`}
                                </p>
                                {filteredDebts.length > 0 && (
                                    <Button
                                        type="button"
                                        variant="accent"
                                        size="sm"
                                        className="mt-4"
                                        onClick={() => setBurstIdx(0)}
                                    >
                                        <RotateCcw className="h-3.5 w-3.5" />
                                        Volver al inicio
                                    </Button>
                                )}
                            </CardContent>
                        </Card>
                    ) : (
                        <Card className="border-zinc-200 bg-white">
                            <CardContent className="space-y-5 p-6">
                                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-100 pb-4">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <h3 className="text-lg font-bold text-zinc-900">
                                                {burstDebt.client_name}
                                            </h3>
                                            <Badge variant={burstDebt.is_overdue ? 'destructive' : 'default'}>
                                                {burstDebt.is_overdue ? 'Vencida' : 'Por vencer'}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-zinc-500 tabular-nums">
                                            {burstDebt.concept} · Vence el {formatFechaCorta(burstDebt.due_date)} ·{' '}
                                            {burstDebt.client_phone ?? 'Sin teléfono registrado'}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs text-zinc-500">Saldo pendiente</p>
                                        <p className="text-2xl font-bold tabular-nums text-zinc-900">
                                            {formatSoles(burstDebt.pending_balance_cents)}
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    <p className="text-xs font-semibold text-zinc-700">Mensaje personalizado listo</p>
                                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm leading-relaxed text-zinc-800 whitespace-pre-wrap">
                                        {burstMessage}
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={burstIdx === 0}
                                            onClick={() => setBurstIdx((prev) => Math.max(0, prev - 1))}
                                        >
                                            <ChevronLeft className="h-4 w-4" />
                                            Anterior
                                        </Button>
                                        <Button asChild size="sm" variant="outline">
                                            <Link href={`/clients/${burstDebt.client_id}`}>
                                                <User className="h-3.5 w-3.5" />
                                                Ver ficha / Promesa
                                            </Link>
                                        </Button>
                                        {burstDebt.portal_url && (
                                            <Button asChild size="sm" variant="outline">
                                                <a href={burstDebt.portal_url} target="_blank" rel="noreferrer">
                                                    <ExternalLink className="h-3.5 w-3.5" />
                                                    Portal
                                                </a>
                                            </Button>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => setBurstIdx((prev) => prev + 1)}
                                        >
                                            Saltar
                                            <ChevronRight className="h-4 w-4" />
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="accent"
                                            onClick={handleBurstSendAndNext}
                                        >
                                            <Send className="h-3.5 w-3.5" />
                                            {burstWaUrl ? 'Abrir WhatsApp y avanzar' : 'Registrar envío y avanzar'}
                                        </Button>
                                    </div>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </TabsContent>

                <TabsContent value="history">
                    <DataTableShell
                        searchValue={searchHistory}
                        onSearchChange={setSearchHistory}
                        searchPlaceholder="Buscar por cliente, destino o mensaje..."
                        selectedCount={historySelection.selectedIds.length}
                        onClearSelection={historySelection.clearSelection}
                        paginated={history}
                        itemLabel="envíos"
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={historySelection.allChecked}
                                            onCheckedChange={(c) => historySelection.toggleAll(Boolean(c))}
                                            aria-label="Seleccionar todos los envíos"
                                        />
                                    </TableHead>
                                    <TableHead className="w-12">#</TableHead>
                                    <TableHead>Fecha</TableHead>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>Canal</TableHead>
                                    <TableHead>Mensaje</TableHead>
                                    <TableHead>Estado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredHistory.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={7}
                                        icon={<Send className="h-7 w-7" />}
                                        title="Aún no se han enviado recordatorios"
                                        description="Los avisos enviados desde la bandeja aparecerán aquí."
                                    />
                                ) : (
                                    filteredHistory.map((item, index) => {
                                        const checked = historySelection.selectedIds.includes(item.id);
                                        return (
                                            <TableRow key={item.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => historySelection.toggleRow(item.id)}
                                                        aria-label={`Seleccionar envío ${item.id}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, history.from)}
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-500">
                                                    {item.sent_at ?? '-'}
                                                </TableCell>
                                                <TableCell>
                                                    <p className="font-medium text-zinc-900">{item.client_name}</p>
                                                    <p className="text-xs text-zinc-500">{item.destination}</p>
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="outline">{formatChannelLabel(item.channel)}</Badge>
                                                </TableCell>
                                                <TableCell className="max-w-md truncate text-xs text-zinc-600">
                                                    {item.message}
                                                </TableCell>
                                                <TableCell>
                                                    <Badge variant="success">
                                                        {item.status === 'sent' ? 'Enviado' : item.status === 'failed' ? 'Fallido' : 'En cola'}
                                                    </Badge>
                                                </TableCell>
                                            </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </DataTableShell>
                </TabsContent>

                <TabsContent value="templates">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {templates.length === 0 ? (
                            <Card className="border-slate-200 bg-white sm:col-span-2 lg:col-span-3">
                                <CardContent className="py-10 text-center text-sm text-slate-500">
                                    No hay plantillas configuradas. Crea una para personalizar tus avisos.
                                </CardContent>
                            </Card>
                        ) : (
                            templates.map((p) => (
                                <Card key={p.id} className="border-slate-200 bg-white">
                                    <CardHeader className="pb-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <CardTitle className="flex items-center gap-2 text-sm">
                                                <MessageSquare className="h-4 w-4 text-blue-700" />
                                                {p.name}
                                            </CardTitle>
                                            <Badge variant="accent">{p.channel}</Badge>
                                        </div>
                                        <CardDescription>{eventLabels[p.event] ?? p.event}</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                                            {p.body}
                                        </p>
                                    </CardContent>
                                </Card>
                            ))
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="rules" className="space-y-4">
                    <DataTableShell
                        title="Avisos y acciones automáticas"
                        description="Programa recordatorios antes o después del vencimiento y suspensiones respetando promesas vigentes"
                        toolbarRight={
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => router.post('/collections/rules/run', {}, { preserveScroll: true })}
                                >
                                    <Play className="h-3.5 w-3.5" />
                                    Enviar avisos pendientes ahora
                                </Button>
                                <Dialog open={ruleOpen} onOpenChange={setRuleOpen}>
                                    <DialogTrigger asChild>
                                        <Button type="button" size="sm" variant="accent">
                                            <Plus className="h-3.5 w-3.5" />
                                            Nueva regla
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader icon={<SlidersHorizontal className="h-4 w-4" />} badge="Automatización">
                                            <DialogTitle>Programar aviso automático</DialogTitle>
                                            <DialogDescription>
                                                Elige cuándo se envía el aviso respecto a la fecha de vencimiento de cada cuota.
                                            </DialogDescription>
                                        </DialogHeader>
                                        <form onSubmit={handleCreateRule} noValidate>
                                            <DialogBody>
                                                <FormField
                                                    label="Nombre de la regla"
                                                    htmlFor="rule-name"
                                                    required
                                                    error={ruleValidation.getError('name', ruleForm.errors)}
                                                >
                                                    <Input
                                                        id="rule-name"
                                                        placeholder="Ej. Aviso preventivo 3 días antes"
                                                        className={errorRing(ruleValidation.getError('name', ruleForm.errors))}
                                                        value={ruleForm.data.name}
                                                        onChange={(e) => {
                                                            ruleForm.setData('name', e.target.value);
                                                            ruleValidation.validateField('name', e.target.value);
                                                        }}
                                                    />
                                                </FormField>
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    <div className="space-y-1.5">
                                                        <Label>Momento del aviso</Label>
                                                        <Select
                                                            value={ruleTiming}
                                                            onValueChange={(val) =>
                                                                setRuleTiming(val as 'before' | 'on_due' | 'after')
                                                            }
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="before">Antes del vencimiento</SelectItem>
                                                                <SelectItem value="on_due">El día del vencimiento</SelectItem>
                                                                <SelectItem value="after">Después del vencimiento</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    {ruleTiming !== 'on_due' && (
                                                        <div className="space-y-1.5">
                                                            <Label htmlFor="rule-days">Cantidad de días</Label>
                                                            <Input
                                                                id="rule-days"
                                                                type="number"
                                                                min={1}
                                                                max={ruleTiming === 'before' ? 30 : 180}
                                                                value={ruleDays}
                                                                onChange={(e) => setRuleDays(e.target.value)}
                                                            />
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="grid gap-3 sm:grid-cols-2">
                                                    <div className="space-y-1.5">
                                                        <Label>Acción</Label>
                                                        <Select
                                                            value={ruleForm.data.action}
                                                            onValueChange={(v) => ruleForm.setData('action', v)}
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="notify_whatsapp">Notificar WhatsApp</SelectItem>
                                                                <SelectItem value="notify_email">Notificar correo</SelectItem>
                                                                <SelectItem value="suspend_subscription">Suspender suscripción</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label>Canal</Label>
                                                        <Select
                                                            value={ruleForm.data.channel}
                                                            onValueChange={(v) => ruleForm.setData('channel', v)}
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                                                                <SelectItem value="email">Correo</SelectItem>
                                                                <SelectItem value="sms">SMS</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                </div>
                                                <div className="space-y-1.5">
                                                    <Label htmlFor="rule-msg">Plantilla de mensaje</Label>
                                                    <Textarea
                                                        id="rule-msg"
                                                        rows={3}
                                                        value={ruleForm.data.message_template}
                                                        onChange={(e) => ruleForm.setData('message_template', e.target.value)}
                                                    />
                                                </div>
                                            </DialogBody>
                                            <DialogFooter>
                                                <Button type="button" variant="outline" onClick={() => setRuleOpen(false)}>
                                                    Cancelar
                                                </Button>
                                                <Button type="submit" variant="accent" disabled={ruleForm.processing}>
                                                    Guardar regla
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </div>
                        }
                        totalCount={rules.length}
                        itemLabel="reglas"
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-12">#</TableHead>
                                    <TableHead>Regla</TableHead>
                                    <TableHead>Disparador</TableHead>
                                    <TableHead>Acción</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {rules.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={6}
                                        icon={<SlidersHorizontal className="h-7 w-7" />}
                                        title="Aún no hay reglas automáticas"
                                        description="Crea reglas como -3 días para recordatorio previo o +10 días para suspensión."
                                    />
                                ) : (
                                    rules.map((r, idx) => (
                                        <TableRow key={r.id}>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(idx)}
                                            </TableCell>
                                            <TableCell className="font-semibold text-zinc-900">{r.name}</TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-600">
                                                {r.relative_days === 0
                                                    ? 'Día del vencimiento'
                                                    : r.relative_days < 0
                                                      ? `${Math.abs(r.relative_days)} días antes`
                                                      : `${r.relative_days} días después`}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline">{actionLabels[r.action] ?? r.action}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={r.is_active ? 'success' : 'default'}>
                                                    {r.is_active ? 'Activa' : 'Pausada'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            router.patch(`/collections/rules/${r.id}/toggle`, {}, { preserveScroll: true })
                                                        }
                                                    >
                                                        {r.is_active ? 'Pausar' : 'Activar'}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8"
                                                        onClick={() =>
                                                            router.delete(`/collections/rules/${r.id}`, { preserveScroll: true })
                                                        }
                                                        aria-label="Eliminar regla"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </DataTableShell>
                </TabsContent>
            </Tabs>
        </AppLayout>
    );
}

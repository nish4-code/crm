import { Head, Link, router, useForm } from '@inertiajs/react';
import { CalendarClock, Eye, Play, Plus, Repeat } from 'lucide-react';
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
import { formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface PlanItem {
    id: string;
    name: string;
    description: string | null;
    amount_cents: number;
    billing_cycle: string;
    default_due_day: number;
    daily_late_fee_cents: number;
    is_active: boolean;
    subscriptions_count: number;
}

interface SubscriptionItem {
    id: string;
    client_id: string;
    client_name: string;
    client_document: string | null;
    plan_id: string;
    plan_name: string;
    billing_cycle: string;
    amount_cents: number;
    status: string;
    start_date: string;
    next_due_date: string;
    due_day: number;
    last_generated_period: string | null;
}

interface ClientOption {
    id: string;
    full_name: string;
    document_number: string | null;
}

interface SubscriptionsProps {
    plans: PlanItem[];
    subscriptions: PaginatedData<SubscriptionItem>;
    clients: ClientOption[];
    summary: {
        mrr_cents: number;
        active_count: number;
        plans_count: number;
    };
}

const cycleLabels: Record<string, string> = {
    weekly: 'Semanal',
    biweekly: 'Quincenal',
    monthly: 'Mensual',
    yearly: 'Anual',
};

export default function SubscriptionsIndex({
    plans,
    subscriptions,
    clients,
    summary,
}: SubscriptionsProps) {
    const [planOpen, setPlanOpen] = useState(false);
    const [subOpen, setSubOpen] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const filteredSubscriptions = useMemo(() => {
        const term = search.trim().toLowerCase();
        return subscriptions.data.filter((sub) => {
            if (statusFilter !== 'all' && sub.status !== statusFilter) {
                return false;
            }
            if (!term) return true;
            return (
                sub.client_name.toLowerCase().includes(term) ||
                (sub.client_document ?? '').toLowerCase().includes(term) ||
                sub.plan_name.toLowerCase().includes(term)
            );
        });
    }, [subscriptions.data, search, statusFilter]);

    const selection = useTableSelection(filteredSubscriptions.map((s) => s.id));

    const today = todayLimaIso();

    const planForm = useForm({
        name: '',
        description: '',
        amount_soles: '',
        billing_cycle: 'monthly',
        default_due_day: '10',
        daily_late_fee_soles: '0',
    });

    const subForm = useForm({
        client_id: clients[0] ? String(clients[0].id) : '',
        plan_id: plans[0] ? String(plans[0].id) : '',
        start_date: today,
        next_due_date: today,
        due_day: '10',
        custom_amount_soles: '',
    });

    const planValidation = useClientValidation<typeof planForm.data>({
        name: [v.required('Ingresa el nombre del plan.'), v.minLength(3)],
        amount_soles: [v.required('Ingresa la tarifa del plan.'), v.money()],
        default_due_day: [v.required('Indica el día de vencimiento.'), v.integerRange(1, 28)],
        daily_late_fee_soles: [v.money(true)],
    });

    const subValidation = useClientValidation<typeof subForm.data>({
        client_id: [v.required('Selecciona un cliente.')],
        plan_id: [v.required('Selecciona un plan.')],
        start_date: [v.required('Indica la fecha de inicio.'), v.date()],
        next_due_date: [v.required('Indica el próximo vencimiento.'), v.date()],
        due_day: [v.required('Indica el día de corte.'), v.integerRange(1, 28)],
        custom_amount_soles: [v.money()],
    });

    const handleCreatePlan = (event: FormEvent) => {
        event.preventDefault();
        if (!planValidation.validate(planForm.data)) return;
        planForm.post('/subscriptions/plans', {
            onSuccess: () => {
                planForm.reset('name', 'description', 'amount_soles');
                planValidation.clear();
                setPlanOpen(false);
            },
        });
    };

    const handleCreateSub = (event: FormEvent) => {
        event.preventDefault();
        if (!subValidation.validate(subForm.data)) return;
        subForm.post('/subscriptions', {
            onSuccess: () => {
                subForm.reset('custom_amount_soles');
                subValidation.clear();
                setSubOpen(false);
            },
        });
    };

    const handleGenerateCycle = () => {
        setGenerating(true);
        router.post('/subscriptions/generate-cycle', {}, {
            preserveScroll: true,
            onFinish: () => setGenerating(false),
        });
    };

    const handleChangeStatus = (subId: string, status: string) => {
        router.patch(`/subscriptions/${subId}/status`, { status }, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Planes y suscripciones"
            subtitle="Facturación recurrente automática por ciclos y control de contratos"
            actions={
                <div className="flex items-center gap-2">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={generating}
                        onClick={handleGenerateCycle}
                    >
                        <Play className="h-3.5 w-3.5 text-zinc-700" />
                        {generating ? 'Generando...' : 'Generar cuotas del ciclo'}
                    </Button>

                    <Dialog open={planOpen} onOpenChange={setPlanOpen}>
                        <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                                <Repeat className="h-3.5 w-3.5" />
                                Nuevo plan
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<Repeat className="h-4 w-4" />}
                                badge="Tarifa recurrente"
                            >
                                <DialogTitle>Crear plan recurrente</DialogTitle>
                                <DialogDescription>
                                    Define la tarifa, periodicidad y día de vencimiento para tus contratos.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreatePlan} noValidate>
                                <DialogBody>
                                    <FormField
                                        label="Nombre del plan"
                                        htmlFor="plan-name"
                                        required
                                        error={planValidation.getError('name', planForm.errors)}
                                    >
                                        <Input
                                            id="plan-name"
                                            placeholder="Ej. Fibra Hogar 200 Mbps"
                                            className={errorRing(planValidation.getError('name', planForm.errors))}
                                            value={planForm.data.name}
                                            onChange={(e) => {
                                                planForm.setData('name', e.target.value);
                                                planValidation.validateField('name', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Tarifa (S/)"
                                            htmlFor="plan-amount"
                                            required
                                            error={planValidation.getError('amount_soles', planForm.errors)}
                                        >
                                            <Input
                                                id="plan-amount"
                                                placeholder="89.90"
                                                className={errorRing(planValidation.getError('amount_soles', planForm.errors))}
                                                value={planForm.data.amount_soles}
                                                onChange={(e) => {
                                                    planForm.setData('amount_soles', e.target.value);
                                                    planValidation.validateField('amount_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField label="Periodicidad" error={planForm.errors.billing_cycle}>
                                            <Select
                                                value={planForm.data.billing_cycle}
                                                onValueChange={(val) => planForm.setData('billing_cycle', val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="weekly">Semanal</SelectItem>
                                                    <SelectItem value="biweekly">Quincenal</SelectItem>
                                                    <SelectItem value="monthly">Mensual</SelectItem>
                                                    <SelectItem value="yearly">Anual</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Día de vencimiento (1-28)"
                                            htmlFor="plan-day"
                                            required
                                            error={planValidation.getError('default_due_day', planForm.errors)}
                                        >
                                            <Input
                                                id="plan-day"
                                                type="number"
                                                min={1}
                                                max={28}
                                                className={errorRing(planValidation.getError('default_due_day', planForm.errors))}
                                                value={planForm.data.default_due_day}
                                                onChange={(e) => {
                                                    planForm.setData('default_due_day', e.target.value);
                                                    planValidation.validateField('default_due_day', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Mora diaria (S/)"
                                            htmlFor="plan-fee"
                                            error={planValidation.getError('daily_late_fee_soles', planForm.errors)}
                                        >
                                            <Input
                                                id="plan-fee"
                                                className={errorRing(planValidation.getError('daily_late_fee_soles', planForm.errors))}
                                                value={planForm.data.daily_late_fee_soles}
                                                onChange={(e) => {
                                                    planForm.setData('daily_late_fee_soles', e.target.value);
                                                    planValidation.validateField('daily_late_fee_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-600 tabular-nums">
                                        Resumen:{' '}
                                        <span className="font-semibold text-zinc-900">
                                            S/ {planForm.data.amount_soles || '0.00'} /{' '}
                                            {(cycleLabels[planForm.data.billing_cycle] ?? planForm.data.billing_cycle).toLowerCase()}
                                        </span>{' '}
                                        · vence el día {planForm.data.default_due_day || '10'} de cada ciclo
                                    </div>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setPlanOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={planForm.processing}>
                                        Guardar plan
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>

                    <Dialog open={subOpen} onOpenChange={setSubOpen}>
                        <DialogTrigger asChild>
                            <Button variant="accent" size="sm">
                                <Plus className="h-4 w-4" />
                                Nueva suscripción
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<CalendarClock className="h-4 w-4" />}
                                badge="Contrato"
                            >
                                <DialogTitle>Asignar plan a cliente</DialogTitle>
                                <DialogDescription>
                                    El sistema generará cuotas automáticamente al llegar la fecha de corte.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateSub} noValidate>
                                <DialogBody>
                                    <div className="space-y-3 rounded-xl border border-zinc-100 bg-zinc-50/60 p-3.5">
                                        <FormField
                                            label="Cliente"
                                            required
                                            error={subValidation.getError('client_id', subForm.errors)}
                                        >
                                            <Select
                                                value={subForm.data.client_id}
                                                onValueChange={(val) => {
                                                    subForm.setData('client_id', val);
                                                    subValidation.validateField('client_id', val);
                                                }}
                                            >
                                                <SelectTrigger className={`bg-white ${errorRing(subValidation.getError('client_id', subForm.errors))}`}>
                                                    <SelectValue placeholder="Selecciona un cliente" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {clients.map((c) => (
                                                        <SelectItem key={c.id} value={String(c.id)}>
                                                            {c.full_name}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField
                                            label="Plan"
                                            required
                                            error={subValidation.getError('plan_id', subForm.errors)}
                                        >
                                            <Select
                                                value={subForm.data.plan_id}
                                                onValueChange={(val) => {
                                                    subForm.setData('plan_id', val);
                                                    subValidation.validateField('plan_id', val);
                                                }}
                                            >
                                                <SelectTrigger className={`bg-white ${errorRing(subValidation.getError('plan_id', subForm.errors))}`}>
                                                    <SelectValue placeholder="Selecciona un plan" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {plans.map((p) => (
                                                        <SelectItem key={p.id} value={String(p.id)}>
                                                            {p.name} ({formatSoles(p.amount_cents)})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Fecha de inicio"
                                            htmlFor="sub-start"
                                            required
                                            error={subValidation.getError('start_date', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-start"
                                                type="date"
                                                className={errorRing(subValidation.getError('start_date', subForm.errors))}
                                                value={subForm.data.start_date}
                                                onChange={(e) => {
                                                    subForm.setData('start_date', e.target.value);
                                                    subValidation.validateField('start_date', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Próximo vencimiento"
                                            htmlFor="sub-next"
                                            required
                                            error={subValidation.getError('next_due_date', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-next"
                                                type="date"
                                                className={errorRing(subValidation.getError('next_due_date', subForm.errors))}
                                                value={subForm.data.next_due_date}
                                                onChange={(e) => {
                                                    subForm.setData('next_due_date', e.target.value);
                                                    subValidation.validateField('next_due_date', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Día de corte"
                                            htmlFor="sub-day"
                                            required
                                            error={subValidation.getError('due_day', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-day"
                                                type="number"
                                                min={1}
                                                max={28}
                                                className={errorRing(subValidation.getError('due_day', subForm.errors))}
                                                value={subForm.data.due_day}
                                                onChange={(e) => {
                                                    subForm.setData('due_day', e.target.value);
                                                    subValidation.validateField('due_day', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Tarifa personalizada (opcional)"
                                            htmlFor="sub-custom"
                                            error={subValidation.getError('custom_amount_soles', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-custom"
                                                placeholder="Tarifa del plan"
                                                className={errorRing(subValidation.getError('custom_amount_soles', subForm.errors))}
                                                value={subForm.data.custom_amount_soles}
                                                onChange={(e) => {
                                                    subForm.setData('custom_amount_soles', e.target.value);
                                                    subValidation.validateField('custom_amount_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setSubOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={subForm.processing}>
                                        Crear suscripción
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title="Planes y suscripciones" />

            <PortfolioNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200/90 bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
                    <div className="p-5">
                        <p className="text-xs text-neutral-500">Ingreso recurrente estimado</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-neutral-900">
                            {formatSoles(summary.mrr_cents)}
                        </p>
                    </div>
                    <div className="p-5">
                        <p className="text-xs text-zinc-500">Suscripciones activas</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-900">
                            {summary.active_count}
                        </p>
                    </div>
                    <div className="p-5">
                        <p className="text-xs text-neutral-500">Planes configurados</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-neutral-900">
                            {summary.plans_count}
                        </p>
                    </div>
                </section>

                <Tabs defaultValue="subscriptions">
                    <TabsList>
                        <TabsTrigger value="subscriptions" className="tabular-nums">
                            Suscripciones ({subscriptions.total})
                        </TabsTrigger>
                        <TabsTrigger value="plans" className="tabular-nums">
                            Catálogo de planes ({plans.length})
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="subscriptions">
                        <DataTableShell
                            filterOptions={[
                                { value: 'all', label: 'Todas' },
                                { value: 'active', label: 'Activas' },
                                { value: 'paused', label: 'Pausadas' },
                                { value: 'suspended', label: 'Suspendidas' },
                                { value: 'cancelled', label: 'Canceladas' },
                            ]}
                            activeFilter={statusFilter}
                            onFilterChange={setStatusFilter}
                            searchValue={search}
                            onSearchChange={setSearch}
                            searchPlaceholder="Buscar cliente, DNI o plan..."
                            selectedCount={selection.selectedIds.length}
                            onClearSelection={selection.clearSelection}
                            paginated={subscriptions}
                            itemLabel="suscripciones"
                        >
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-10">
                                            <Checkbox
                                                checked={selection.allChecked}
                                                onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                                aria-label="Seleccionar todas las suscripciones"
                                            />
                                        </TableHead>
                                        <TableHead className="w-12">#</TableHead>
                                        <TableHead>Cliente</TableHead>
                                        <TableHead>Plan</TableHead>
                                        <TableHead>Próximo vencimiento</TableHead>
                                        <TableHead>Estado</TableHead>
                                        <TableHead className="text-right">Tarifa</TableHead>
                                        <TableHead className="text-right">Acciones</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredSubscriptions.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={8}
                                            icon={<Repeat className="h-7 w-7" />}
                                            title="No hay suscripciones para mostrar"
                                            description="Ajusta el filtro o crea una nueva suscripción recurrente."
                                        />
                                    ) : (
                                        filteredSubscriptions.map((sub, index) => {
                                            const checked = selection.selectedIds.includes(sub.id);
                                            return (
                                                <TableRow key={sub.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                    <TableCell>
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={() => selection.toggleRow(sub.id)}
                                                            aria-label={`Seleccionar suscripción ${sub.id}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(index, subscriptions.from)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Link
                                                            href={`/clients/${sub.client_id}`}
                                                            className="font-semibold text-zinc-900 hover:underline"
                                                        >
                                                            {sub.client_name}
                                                        </Link>
                                                        {sub.client_document && (
                                                            <p className="text-xs text-zinc-500 tabular-nums">
                                                                DNI {sub.client_document}
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-medium text-zinc-800">{sub.plan_name}</p>
                                                        <p className="text-xs text-zinc-500">
                                                            {cycleLabels[sub.billing_cycle] ?? sub.billing_cycle}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-700">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <CalendarClock className="h-3.5 w-3.5 text-zinc-400" />
                                                            {formatFechaCorta(sub.next_due_date)}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Select
                                                            value={sub.status}
                                                            onValueChange={(val) => handleChangeStatus(sub.id, val)}
                                                        >
                                                            <SelectTrigger className="h-8 w-32 text-xs">
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="active">Activa</SelectItem>
                                                                <SelectItem value="paused">Pausada</SelectItem>
                                                                <SelectItem value="suspended">Suspendida</SelectItem>
                                                                <SelectItem value="cancelled">Cancelada</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                        {formatSoles(sub.amount_cents)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="outline"
                                                                onClick={() =>
                                                                    router.post(
                                                                        `/subscriptions/${sub.id}/generate-installment`,
                                                                        {},
                                                                        { preserveScroll: true }
                                                                    )
                                                                }
                                                            >
                                                                <Play className="h-3.5 w-3.5 text-zinc-700" />
                                                                Emitir cuota
                                                            </Button>
                                                            <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                                                                <Link href={`/clients/${sub.client_id}`} aria-label="Ver ficha del cliente">
                                                                    <Eye className="h-3.5 w-3.5 text-zinc-500" />
                                                                </Link>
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
                    </TabsContent>

                    <TabsContent value="plans">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {plans.length === 0 ? (
                                <Card className="sm:col-span-2 lg:col-span-3">
                                    <CardContent className="py-10 text-center text-sm text-neutral-500">
                                        Crea tu primer plan para empezar a emitir cuotas recurrentes.
                                    </CardContent>
                                </Card>
                            ) : (
                                plans.map((plan) => (
                                    <Card key={plan.id}>
                                        <CardHeader className="pb-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <CardTitle className="text-base">{plan.name}</CardTitle>
                                                <Badge variant="accent">
                                                    {cycleLabels[plan.billing_cycle] ?? plan.billing_cycle}
                                                </Badge>
                                            </div>
                                            {plan.description && (
                                                <CardDescription>{plan.description}</CardDescription>
                                            )}
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-xs text-neutral-600">
                                            <p className="text-2xl font-bold tabular-nums text-neutral-900">
                                                {formatSoles(plan.amount_cents)}
                                            </p>
                                            <p className="tabular-nums">
                                                Día de vencimiento: {plan.default_due_day} · Mora diaria:{' '}
                                                {formatSoles(plan.daily_late_fee_cents)}
                                            </p>
                                            <p className="text-neutral-500 tabular-nums">
                                                {plan.subscriptions_count} clientes suscritos
                                            </p>
                                        </CardContent>
                                    </Card>
                                ))
                            )}
                        </div>
                    </TabsContent>
                </Tabs>
            </div>
        </AppLayout>
    );
}

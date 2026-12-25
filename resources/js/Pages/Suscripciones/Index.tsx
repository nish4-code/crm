import { Head, Link, router, useForm } from '@inertiajs/react';
import { CalendarClock, Eye, Play, Plus, Repeat } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { CarteraNavBar } from '@/components/CarteraNavBar';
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
import { formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface PlanItem {
    id: string;
    nombre: string;
    descripcion: string | null;
    monto_cents: number;
    periodicidad: string;
    dia_vencimiento_default: number;
    mora_diaria_cents: number;
    activo: boolean;
    suscripciones_count: number;
}

interface SuscripcionItem {
    id: string;
    cliente_id: string;
    cliente_nombre: string;
    cliente_documento: string | null;
    plan_id: string;
    plan_nombre: string;
    periodicidad: string;
    monto_cents: number;
    estado: string;
    fecha_inicio: string;
    proximo_vencimiento: string;
    dia_vencimiento: number;
    ultimo_periodo_generado: string | null;
}

interface ClienteOption {
    id: string;
    nombre_completo: string;
    documento: string | null;
}

interface SuscripcionesProps {
    planes: PlanItem[];
    suscripciones: PaginatedData<SuscripcionItem>;
    clientes: ClienteOption[];
    resumen: {
        mrr_cents: number;
        activas_count: number;
        planes_count: number;
    };
}

export default function SuscripcionesIndex({
    planes,
    suscripciones,
    clientes,
    resumen,
}: SuscripcionesProps) {
    const [planOpen, setPlanOpen] = useState(false);
    const [subOpen, setSubOpen] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [search, setSearch] = useState('');
    const [estadoFilter, setEstadoFilter] = useState('todas');

    const filteredSuscripciones = useMemo(() => {
        const term = search.trim().toLowerCase();
        return suscripciones.data.filter((sub) => {
            if (estadoFilter !== 'todas' && sub.estado !== estadoFilter) {
                return false;
            }
            if (!term) return true;
            return (
                sub.cliente_nombre.toLowerCase().includes(term) ||
                (sub.cliente_documento ?? '').toLowerCase().includes(term) ||
                sub.plan_nombre.toLowerCase().includes(term)
            );
        });
    }, [suscripciones.data, search, estadoFilter]);

    const selection = useTableSelection(filteredSuscripciones.map((s) => s.id));

    const today = todayLimaIso();

    const planForm = useForm({
        nombre: '',
        descripcion: '',
        monto_soles: '',
        periodicidad: 'mensual',
        dia_vencimiento_default: '10',
        mora_diaria_soles: '0',
    });

    const subForm = useForm({
        cliente_id: clientes[0] ? String(clientes[0].id) : '',
        plan_id: planes[0] ? String(planes[0].id) : '',
        fecha_inicio: today,
        proximo_vencimiento: today,
        dia_vencimiento: '10',
        monto_personalizado_soles: '',
    });

    const planValidation = useClientValidation<typeof planForm.data>({
        nombre: [v.required('Ingresa el nombre del plan.'), v.minLength(3)],
        monto_soles: [v.required('Ingresa la tarifa del plan.'), v.money()],
        dia_vencimiento_default: [v.required('Indica el día de vencimiento.'), v.integerRange(1, 28)],
        mora_diaria_soles: [v.money(true)],
    });

    const subValidation = useClientValidation<typeof subForm.data>({
        cliente_id: [v.required('Selecciona un cliente.')],
        plan_id: [v.required('Selecciona un plan.')],
        fecha_inicio: [v.required('Indica la fecha de inicio.'), v.date()],
        proximo_vencimiento: [v.required('Indica el próximo vencimiento.'), v.date()],
        dia_vencimiento: [v.required('Indica el día de corte.'), v.integerRange(1, 28)],
        monto_personalizado_soles: [v.money()],
    });

    const handleCreatePlan = (event: FormEvent) => {
        event.preventDefault();
        if (!planValidation.validate(planForm.data)) return;
        planForm.post('/suscripciones/planes', {
            onSuccess: () => {
                planForm.reset('nombre', 'descripcion', 'monto_soles');
                planValidation.clear();
                setPlanOpen(false);
            },
        });
    };

    const handleCreateSub = (event: FormEvent) => {
        event.preventDefault();
        if (!subValidation.validate(subForm.data)) return;
        subForm.post('/suscripciones', {
            onSuccess: () => {
                subForm.reset('monto_personalizado_soles');
                subValidation.clear();
                setSubOpen(false);
            },
        });
    };

    const handleGenerarCiclo = () => {
        setGenerating(true);
        router.post('/suscripciones/generar-ciclo', {}, {
            preserveScroll: true,
            onFinish: () => setGenerating(false),
        });
    };

    const handleChangeEstado = (subId: string, estado: string) => {
        router.patch(`/suscripciones/${subId}/estado`, { estado }, { preserveScroll: true });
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
                        onClick={handleGenerarCiclo}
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
                                        htmlFor="plan-nombre"
                                        required
                                        error={planValidation.getError('nombre', planForm.errors)}
                                    >
                                        <Input
                                            id="plan-nombre"
                                            placeholder="Ej. Fibra Hogar 200 Mbps"
                                            className={errorRing(planValidation.getError('nombre', planForm.errors))}
                                            value={planForm.data.nombre}
                                            onChange={(e) => {
                                                planForm.setData('nombre', e.target.value);
                                                planValidation.validateField('nombre', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Tarifa (S/)"
                                            htmlFor="plan-monto"
                                            required
                                            error={planValidation.getError('monto_soles', planForm.errors)}
                                        >
                                            <Input
                                                id="plan-monto"
                                                placeholder="89.90"
                                                className={errorRing(planValidation.getError('monto_soles', planForm.errors))}
                                                value={planForm.data.monto_soles}
                                                onChange={(e) => {
                                                    planForm.setData('monto_soles', e.target.value);
                                                    planValidation.validateField('monto_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField label="Periodicidad" error={planForm.errors.periodicidad}>
                                            <Select
                                                value={planForm.data.periodicidad}
                                                onValueChange={(val) => planForm.setData('periodicidad', val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="semanal">Semanal</SelectItem>
                                                    <SelectItem value="quincenal">Quincenal</SelectItem>
                                                    <SelectItem value="mensual">Mensual</SelectItem>
                                                    <SelectItem value="anual">Anual</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Día de vencimiento (1-28)"
                                            htmlFor="plan-dia"
                                            required
                                            error={planValidation.getError('dia_vencimiento_default', planForm.errors)}
                                        >
                                            <Input
                                                id="plan-dia"
                                                type="number"
                                                min={1}
                                                max={28}
                                                className={errorRing(planValidation.getError('dia_vencimiento_default', planForm.errors))}
                                                value={planForm.data.dia_vencimiento_default}
                                                onChange={(e) => {
                                                    planForm.setData('dia_vencimiento_default', e.target.value);
                                                    planValidation.validateField('dia_vencimiento_default', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Mora diaria (S/)"
                                            htmlFor="plan-mora"
                                            error={planValidation.getError('mora_diaria_soles', planForm.errors)}
                                        >
                                            <Input
                                                id="plan-mora"
                                                className={errorRing(planValidation.getError('mora_diaria_soles', planForm.errors))}
                                                value={planForm.data.mora_diaria_soles}
                                                onChange={(e) => {
                                                    planForm.setData('mora_diaria_soles', e.target.value);
                                                    planValidation.validateField('mora_diaria_soles', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-600 tabular-nums">
                                        Resumen:{' '}
                                        <span className="font-semibold text-zinc-900">
                                            S/ {planForm.data.monto_soles || '0.00'} / {planForm.data.periodicidad}
                                        </span>{' '}
                                        · vence el día {planForm.data.dia_vencimiento_default || '10'} de cada ciclo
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
                                            error={subValidation.getError('cliente_id', subForm.errors)}
                                        >
                                            <Select
                                                value={subForm.data.cliente_id}
                                                onValueChange={(val) => {
                                                    subForm.setData('cliente_id', val);
                                                    subValidation.validateField('cliente_id', val);
                                                }}
                                            >
                                                <SelectTrigger className={`bg-white ${errorRing(subValidation.getError('cliente_id', subForm.errors))}`}>
                                                    <SelectValue placeholder="Selecciona un cliente" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {clientes.map((c) => (
                                                        <SelectItem key={c.id} value={String(c.id)}>
                                                            {c.nombre_completo}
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
                                                    {planes.map((p) => (
                                                        <SelectItem key={p.id} value={String(p.id)}>
                                                            {p.nombre} ({formatSoles(p.monto_cents)})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Fecha de inicio"
                                            htmlFor="sub-inicio"
                                            required
                                            error={subValidation.getError('fecha_inicio', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-inicio"
                                                type="date"
                                                className={errorRing(subValidation.getError('fecha_inicio', subForm.errors))}
                                                value={subForm.data.fecha_inicio}
                                                onChange={(e) => {
                                                    subForm.setData('fecha_inicio', e.target.value);
                                                    subValidation.validateField('fecha_inicio', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Próximo vencimiento"
                                            htmlFor="sub-prox"
                                            required
                                            error={subValidation.getError('proximo_vencimiento', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-prox"
                                                type="date"
                                                className={errorRing(subValidation.getError('proximo_vencimiento', subForm.errors))}
                                                value={subForm.data.proximo_vencimiento}
                                                onChange={(e) => {
                                                    subForm.setData('proximo_vencimiento', e.target.value);
                                                    subValidation.validateField('proximo_vencimiento', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Día de corte"
                                            htmlFor="sub-dia"
                                            required
                                            error={subValidation.getError('dia_vencimiento', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-dia"
                                                type="number"
                                                min={1}
                                                max={28}
                                                className={errorRing(subValidation.getError('dia_vencimiento', subForm.errors))}
                                                value={subForm.data.dia_vencimiento}
                                                onChange={(e) => {
                                                    subForm.setData('dia_vencimiento', e.target.value);
                                                    subValidation.validateField('dia_vencimiento', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Tarifa personalizada (opcional)"
                                            htmlFor="sub-monto"
                                            error={subValidation.getError('monto_personalizado_soles', subForm.errors)}
                                        >
                                            <Input
                                                id="sub-monto"
                                                placeholder="Tarifa del plan"
                                                className={errorRing(subValidation.getError('monto_personalizado_soles', subForm.errors))}
                                                value={subForm.data.monto_personalizado_soles}
                                                onChange={(e) => {
                                                    subForm.setData('monto_personalizado_soles', e.target.value);
                                                    subValidation.validateField('monto_personalizado_soles', e.target.value);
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

            <CarteraNavBar />

            <div className="space-y-5">
                <section className="grid grid-cols-1 divide-y divide-neutral-200/80 overflow-hidden rounded-xl border border-neutral-200/90 bg-white sm:grid-cols-3 sm:divide-y-0 sm:divide-x">
                    <div className="p-5">
                        <p className="text-xs text-neutral-500">Ingreso recurrente estimado</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-neutral-900">
                            {formatSoles(resumen.mrr_cents)}
                        </p>
                    </div>
                    <div className="p-5">
                        <p className="text-xs text-zinc-500">Suscripciones activas</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-zinc-900">
                            {resumen.activas_count}
                        </p>
                    </div>
                    <div className="p-5">
                        <p className="text-xs text-neutral-500">Planes configurados</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-neutral-900">
                            {resumen.planes_count}
                        </p>
                    </div>
                </section>

                <Tabs defaultValue="suscripciones">
                    <TabsList>
                        <TabsTrigger value="suscripciones" className="tabular-nums">
                            Suscripciones ({suscripciones.total})
                        </TabsTrigger>
                        <TabsTrigger value="planes" className="tabular-nums">
                            Catálogo de planes ({planes.length})
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="suscripciones">
                        <DataTableShell
                            filterOptions={[
                                { value: 'todas', label: 'Todas' },
                                { value: 'activa', label: 'Activas' },
                                { value: 'pausada', label: 'Pausadas' },
                                { value: 'suspendida', label: 'Suspendidas' },
                                { value: 'cancelada', label: 'Canceladas' },
                            ]}
                            activeFilter={estadoFilter}
                            onFilterChange={setEstadoFilter}
                            searchValue={search}
                            onSearchChange={setSearch}
                            searchPlaceholder="Buscar cliente, DNI o plan..."
                            selectedCount={selection.selectedIds.length}
                            onClearSelection={selection.clearSelection}
                            paginated={suscripciones}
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
                                    {filteredSuscripciones.length === 0 ? (
                                        <TableEmptyRow
                                            colSpan={8}
                                            icon={<Repeat className="h-7 w-7" />}
                                            title="No hay suscripciones para mostrar"
                                            description="Ajusta el filtro o crea una nueva suscripción recurrente."
                                        />
                                    ) : (
                                        filteredSuscripciones.map((sub, index) => {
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
                                                    {getRowNumber(index, suscripciones.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <Link
                                                        href={`/clientes/${sub.cliente_id}`}
                                                        className="font-semibold text-zinc-900 hover:underline"
                                                    >
                                                        {sub.cliente_nombre}
                                                    </Link>
                                                    {sub.cliente_documento && (
                                                        <p className="text-xs text-zinc-500 tabular-nums">
                                                            DNI {sub.cliente_documento}
                                                        </p>
                                                    )}
                                                </TableCell>
                                                <TableCell>
                                                    <p className="font-medium text-zinc-800">{sub.plan_nombre}</p>
                                                    <p className="text-xs text-zinc-500">{sub.periodicidad}</p>
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-700">
                                                    <span className="inline-flex items-center gap-1.5">
                                                        <CalendarClock className="h-3.5 w-3.5 text-zinc-400" />
                                                        {formatFechaCorta(sub.proximo_vencimiento)}
                                                    </span>
                                                </TableCell>
                                                <TableCell>
                                                    <Select
                                                        value={sub.estado}
                                                        onValueChange={(val) => handleChangeEstado(sub.id, val)}
                                                    >
                                                        <SelectTrigger className="h-8 w-32 text-xs">
                                                            <SelectValue />
                                                        </SelectTrigger>
                                                        <SelectContent>
                                                            <SelectItem value="activa">Activa</SelectItem>
                                                            <SelectItem value="pausada">Pausada</SelectItem>
                                                            <SelectItem value="suspendida">Suspendida</SelectItem>
                                                            <SelectItem value="cancelada">Cancelada</SelectItem>
                                                        </SelectContent>
                                                    </Select>
                                                </TableCell>
                                                <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                    {formatSoles(sub.monto_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1.5">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                router.post(`/suscripciones/${sub.id}/generar-cuota`, {}, { preserveScroll: true })
                                                            }
                                                        >
                                                            <Play className="h-3.5 w-3.5 text-zinc-700" />
                                                            Emitir cuota
                                                        </Button>
                                                        <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                                                            <Link href={`/clientes/${sub.cliente_id}`} aria-label="Ver ficha del cliente">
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

                    <TabsContent value="planes">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {planes.length === 0 ? (
                                <Card className="sm:col-span-2 lg:col-span-3">
                                    <CardContent className="py-10 text-center text-sm text-neutral-500">
                                        Crea tu primer plan para empezar a emitir cuotas recurrentes.
                                    </CardContent>
                                </Card>
                            ) : (
                                planes.map((plan) => (
                                    <Card key={plan.id}>
                                        <CardHeader className="pb-2">
                                            <div className="flex items-start justify-between gap-2">
                                                <CardTitle className="text-base">{plan.nombre}</CardTitle>
                                                <Badge variant="accent">{plan.periodicidad}</Badge>
                                            </div>
                                            {plan.descripcion && (
                                                <CardDescription>{plan.descripcion}</CardDescription>
                                            )}
                                        </CardHeader>
                                        <CardContent className="space-y-2 text-xs text-neutral-600">
                                            <p className="text-2xl font-bold tabular-nums text-neutral-900">
                                                {formatSoles(plan.monto_cents)}
                                            </p>
                                            <p className="tabular-nums">
                                                Día de vencimiento: {plan.dia_vencimiento_default} · Mora diaria:{' '}
                                                {formatSoles(plan.mora_diaria_cents)}
                                            </p>
                                            <p className="text-neutral-500 tabular-nums">
                                                {plan.suscripciones_count} clientes suscritos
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

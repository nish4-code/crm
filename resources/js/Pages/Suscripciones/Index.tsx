import { Head, Link, router, useForm } from '@inertiajs/react';
import { CalendarClock, Eye, Play, Plus, Repeat } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { CarteraNavBar } from '@/components/CarteraNavBar';
import { PaginationBar } from '@/components/PaginationBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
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
import { formatFechaCorta, formatSoles } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface PlanItem {
    id: number;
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
    id: number;
    cliente_id: number;
    cliente_nombre: string;
    cliente_documento: string | null;
    plan_id: number;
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
    id: number;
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

    const today = new Date().toISOString().slice(0, 10);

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

    const handleCreatePlan = (event: FormEvent) => {
        event.preventDefault();
        planForm.post('/suscripciones/planes', {
            onSuccess: () => {
                planForm.reset('nombre', 'descripcion', 'monto_soles');
                setPlanOpen(false);
            },
        });
    };

    const handleCreateSub = (event: FormEvent) => {
        event.preventDefault();
        subForm.post('/suscripciones', {
            onSuccess: () => {
                subForm.reset('monto_personalizado_soles');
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

    const handleChangeEstado = (subId: number, estado: string) => {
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
                        <Play className="h-3.5 w-3.5 text-orange-600" />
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
                            <DialogHeader>
                                <DialogTitle>Crear plan recurrente</DialogTitle>
                                <DialogDescription>
                                    Define la tarifa, periodicidad y día de vencimiento para tus contratos.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreatePlan} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="plan-nombre">Nombre del plan</Label>
                                    <Input
                                        id="plan-nombre"
                                        placeholder="Ej. Fibra Hogar 200 Mbps"
                                        value={planForm.data.nombre}
                                        onChange={(e) => planForm.setData('nombre', e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="plan-monto">Tarifa (S/)</Label>
                                        <Input
                                            id="plan-monto"
                                            placeholder="89.90"
                                            value={planForm.data.monto_soles}
                                            onChange={(e) => planForm.setData('monto_soles', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Periodicidad</Label>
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
                                    </div>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="plan-dia">Día de vencimiento (1-28)</Label>
                                        <Input
                                            id="plan-dia"
                                            type="number"
                                            min={1}
                                            max={28}
                                            value={planForm.data.dia_vencimiento_default}
                                            onChange={(e) => planForm.setData('dia_vencimiento_default', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="plan-mora">Mora diaria (S/)</Label>
                                        <Input
                                            id="plan-mora"
                                            value={planForm.data.mora_diaria_soles}
                                            onChange={(e) => planForm.setData('mora_diaria_soles', e.target.value)}
                                        />
                                    </div>
                                </div>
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
                            <DialogHeader>
                                <DialogTitle>Asignar plan a cliente</DialogTitle>
                                <DialogDescription>
                                    El sistema generará cuotas automáticamente al llegar la fecha de corte.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateSub} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label>Cliente</Label>
                                    <Select
                                        value={subForm.data.cliente_id}
                                        onValueChange={(val) => subForm.setData('cliente_id', val)}
                                    >
                                        <SelectTrigger>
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
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Plan</Label>
                                    <Select
                                        value={subForm.data.plan_id}
                                        onValueChange={(val) => subForm.setData('plan_id', val)}
                                    >
                                        <SelectTrigger>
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
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="sub-inicio">Fecha de inicio</Label>
                                        <Input
                                            id="sub-inicio"
                                            type="date"
                                            value={subForm.data.fecha_inicio}
                                            onChange={(e) => subForm.setData('fecha_inicio', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="sub-prox">Próximo vencimiento</Label>
                                        <Input
                                            id="sub-prox"
                                            type="date"
                                            value={subForm.data.proximo_vencimiento}
                                            onChange={(e) => subForm.setData('proximo_vencimiento', e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="sub-dia">Día de corte</Label>
                                        <Input
                                            id="sub-dia"
                                            type="number"
                                            min={1}
                                            max={28}
                                            value={subForm.data.dia_vencimiento}
                                            onChange={(e) => subForm.setData('dia_vencimiento', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="sub-monto">Tarifa personalizada (opcional)</Label>
                                        <Input
                                            id="sub-monto"
                                            placeholder="Dejar vacío para tarifa del plan"
                                            value={subForm.data.monto_personalizado_soles}
                                            onChange={(e) => subForm.setData('monto_personalizado_soles', e.target.value)}
                                        />
                                    </div>
                                </div>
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
                        <p className="text-xs text-neutral-500">Suscripciones activas</p>
                        <p className="mt-1.5 text-2xl font-bold tabular-nums text-orange-600">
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

                    <TabsContent value="suscripciones" className="space-y-3">
                        <Card className="overflow-hidden">
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Cliente</TableHead>
                                            <TableHead>Plan</TableHead>
                                            <TableHead>Próximo vencimiento</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Tarifa</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {suscripciones.data.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="py-10 text-center text-xs text-neutral-500">
                                                    Aún no hay suscripciones registradas.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            suscripciones.data.map((sub) => (
                                                <TableRow key={sub.id}>
                                                    <TableCell>
                                                        <Link
                                                            href={`/clientes/${sub.cliente_id}`}
                                                            className="font-semibold text-neutral-900 hover:text-blue-700"
                                                        >
                                                            {sub.cliente_nombre}
                                                        </Link>
                                                        {sub.cliente_documento && (
                                                            <p className="text-xs text-neutral-500 tabular-nums">
                                                                DNI {sub.cliente_documento}
                                                            </p>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-medium text-neutral-800">{sub.plan_nombre}</p>
                                                        <p className="text-xs text-neutral-500">{sub.periodicidad}</p>
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-neutral-700">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <CalendarClock className="h-3.5 w-3.5 text-neutral-400" />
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
                                                    <TableCell className="text-right font-bold tabular-nums text-neutral-900">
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
                                                                <Play className="h-3.5 w-3.5 text-blue-700" />
                                                                Emitir cuota
                                                            </Button>
                                                            <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                                                                <Link href={`/clientes/${sub.cliente_id}`} aria-label="Ver ficha del cliente">
                                                                    <Eye className="h-3.5 w-3.5 text-slate-500" />
                                                                </Link>
                                                            </Button>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                        <PaginationBar paginated={suscripciones} />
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

import { Head, router, useForm } from '@inertiajs/react';
import { ExternalLink, MessageSquare, Play, Plus, Send, SlidersHorizontal, Trash2 } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { formatFechaCorta, formatSoles } from '@/lib/utils';
import type { PaginatedData } from '@/types';

interface PlantillaItem {
    id: string;
    nombre: string;
    canal: string;
    evento: string;
    asunto: string | null;
    cuerpo: string;
    activo: boolean;
}

interface DeudaCobrarItem {
    id: string;
    concepto: string;
    monto_cents: number;
    saldo_pendiente_cents: number;
    vencimiento: string;
    vencida: boolean;
    cliente_id: string;
    cliente_nombre: string;
    cliente_telefono: string | null;
    cobrador_id?: string | null;
    cobrador_nombre?: string | null;
    portal_url: string | null;
}

interface ReglaItem {
    id: string;
    nombre: string;
    dias_relativos: number;
    accion: string;
    canal: string;
    mensaje_plantilla: string | null;
    activo: boolean;
}

interface CobradorItem {
    id: string;
    name: string;
    rol: string;
}

interface HistorialItem {
    id: string;
    cliente_nombre: string;
    deuda_concepto: string;
    canal: string;
    destino: string;
    mensaje: string;
    estado: string;
    enviada_at: string | null;
}

interface CobranzaProps {
    plantillas: PlantillaItem[];
    deudasPorCobrar: PaginatedData<DeudaCobrarItem>;
    historial: PaginatedData<HistorialItem>;
    reglas?: ReglaItem[];
    cobradores?: CobradorItem[];
}

const defaultTemplate =
    'Hola {cliente}, te recordamos tu cuota "{concepto}" por {monto} con vencimiento {vencimiento}. Consulta tu portal: {portal_url}';

function renderPreview(template: string, deuda: DeudaCobrarItem): string {
    return template
        .replaceAll('{cliente}', deuda.cliente_nombre)
        .replaceAll('{concepto}', deuda.concepto)
        .replaceAll('{monto}', formatSoles(deuda.saldo_pendiente_cents))
        .replaceAll('{vencimiento}', formatFechaCorta(deuda.vencimiento))
        .replaceAll('{portal_url}', deuda.portal_url ?? '');
}

function buildWhatsAppUrl(phone: string | null, message: string): string | null {
    if (!phone) return null;
    const digits = phone.replace(/\D+/g, '');
    if (digits.length < 9) return null;
    const normalized = digits.length === 9 ? `51${digits}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export default function CobranzaIndex({
    plantillas,
    deudasPorCobrar,
    historial,
    reglas = [],
    cobradores = [],
}: CobranzaProps) {
    const [tplOpen, setTplOpen] = useState(false);
    const [reglaOpen, setReglaOpen] = useState(false);
    const [urgencia, setUrgencia] = useState<'todas' | 'vencidas' | 'por_vencer'>('todas');
    const [cobradorFilter, setCobradorFilter] = useState<string>('todos');
    const [searchCartera, setSearchCartera] = useState('');
    const [searchHistorial, setSearchHistorial] = useState('');
    const [selectedPlantillaId, setSelectedPlantillaId] = useState<string>(
        plantillas[0] ? String(plantillas[0].id) : 'default'
    );
    const [previewDeudaId, setPreviewDeudaId] = useState<string | null>(
        deudasPorCobrar.data[0]?.id ?? null
    );

    const reglaForm = useForm({
        nombre: '',
        dias_relativos: '-3',
        accion: 'notificar_whatsapp',
        canal: 'whatsapp',
        mensaje_plantilla: defaultTemplate,
    });

    const reglaValidation = useClientValidation<typeof reglaForm.data>({
        nombre: [v.required('Ingresa un nombre para la regla.'), v.minLength(3)],
        dias_relativos: [v.required('Indica los días relativos.'), v.integerRange(-30, 180)],
    });

    const handleCreateRegla = (event: FormEvent) => {
        event.preventDefault();
        if (!reglaValidation.validate(reglaForm.data)) return;
        reglaForm.post('/cobranza/reglas', {
            preserveScroll: true,
            onSuccess: () => {
                reglaForm.reset('nombre');
                reglaValidation.clear();
                setReglaOpen(false);
            },
        });
    };

    const tplForm = useForm({
        nombre: '',
        canal: 'whatsapp',
        evento: 'recordatorio_previo',
        asunto: '',
        cuerpo: defaultTemplate,
    });

    const tplValidation = useClientValidation<typeof tplForm.data>({
        nombre: [v.required('Ingresa un nombre para la plantilla.'), v.minLength(3)],
        cuerpo: [v.required('Escribe el mensaje de la plantilla.'), v.minLength(10)],
    });

    const activeTemplateText = useMemo(() => {
        if (selectedPlantillaId === 'default') return defaultTemplate;
        return plantillas.find((p) => String(p.id) === selectedPlantillaId)?.cuerpo ?? defaultTemplate;
    }, [selectedPlantillaId, plantillas]);

    const filteredDeudas = useMemo(() => {
        const term = searchCartera.trim().toLowerCase();
        return deudasPorCobrar.data.filter((d) => {
            if (urgencia === 'vencidas' && !d.vencida) return false;
            if (urgencia === 'por_vencer' && d.vencida) return false;
            if (cobradorFilter === 'sin_asignar' && d.cobrador_id) return false;
            if (cobradorFilter !== 'todos' && cobradorFilter !== 'sin_asignar' && d.cobrador_id !== cobradorFilter) {
                return false;
            }
            if (!term) return true;
            return (
                d.cliente_nombre.toLowerCase().includes(term) ||
                d.concepto.toLowerCase().includes(term) ||
                (d.cliente_telefono ?? '').toLowerCase().includes(term)
            );
        });
    }, [deudasPorCobrar.data, urgencia, cobradorFilter, searchCartera]);

    const filteredHistorial = useMemo(() => {
        const term = searchHistorial.trim().toLowerCase();
        if (!term) return historial.data;
        return historial.data.filter(
            (item) =>
                item.cliente_nombre.toLowerCase().includes(term) ||
                item.destino.toLowerCase().includes(term) ||
                item.mensaje.toLowerCase().includes(term)
        );
    }, [historial.data, searchHistorial]);

    const carteraSelection = useTableSelection(filteredDeudas.map((d) => d.id));
    const historialSelection = useTableSelection(filteredHistorial.map((h) => h.id));

    const previewDeuda =
        filteredDeudas.find((d) => d.id === previewDeudaId) ?? filteredDeudas[0] ?? null;

    const previewMessage = previewDeuda ? renderPreview(activeTemplateText, previewDeuda) : '';
    const previewWaUrl = previewDeuda ? buildWhatsAppUrl(previewDeuda.cliente_telefono, previewMessage) : null;

    const handleCreatePlantilla = (event: FormEvent) => {
        event.preventDefault();
        if (!tplValidation.validate(tplForm.data)) return;
        tplForm.post('/cobranza/plantillas', {
            onSuccess: () => {
                tplForm.reset('nombre', 'asunto');
                tplValidation.clear();
                setTplOpen(false);
            },
        });
    };

    const handleEnviar = (deuda: DeudaCobrarItem, openWhatsApp = false) => {
        if (openWhatsApp) {
            const msg = renderPreview(activeTemplateText, deuda);
            const waUrl = buildWhatsAppUrl(deuda.cliente_telefono, msg);
            if (waUrl) {
                window.open(waUrl, '_blank', 'noopener,noreferrer');
            }
        }

        router.post(
            `/cobranza/deudas/${deuda.id}/recordatorio`,
            {
                canal: 'whatsapp',
                plantilla_id: selectedPlantillaId !== 'default' ? selectedPlantillaId : null,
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
                        <form onSubmit={handleCreatePlantilla} noValidate>
                            <DialogBody>
                                <FormField
                                    label="Nombre"
                                    htmlFor="tpl-nombre"
                                    required
                                    error={tplValidation.getError('nombre', tplForm.errors)}
                                >
                                    <Input
                                        id="tpl-nombre"
                                        placeholder="Ej. Aviso 3 días antes"
                                        className={errorRing(tplValidation.getError('nombre', tplForm.errors))}
                                        value={tplForm.data.nombre}
                                        onChange={(e) => {
                                            tplForm.setData('nombre', e.target.value);
                                            tplValidation.validateField('nombre', e.target.value);
                                        }}
                                    />
                                </FormField>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label>Canal</Label>
                                        <Select
                                            value={tplForm.data.canal}
                                            onValueChange={(val) => tplForm.setData('canal', val)}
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
                                            value={tplForm.data.evento}
                                            onValueChange={(val) => tplForm.setData('evento', val)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="recordatorio_previo">Recordatorio previo</SelectItem>
                                                <SelectItem value="aviso_vencido">Aviso vencido</SelectItem>
                                                <SelectItem value="comprobante_pago">Comprobante de pago</SelectItem>
                                                <SelectItem value="manual">Manual</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <Label htmlFor="tpl-cuerpo">Mensaje</Label>
                                        <div className="flex flex-wrap gap-1">
                                            {['{cliente}', '{concepto}', '{monto}', '{vencimiento}', '{portal_url}'].map(
                                                (token) => (
                                                    <button
                                                        key={token}
                                                        type="button"
                                                        onClick={() =>
                                                            tplForm.setData('cuerpo', `${tplForm.data.cuerpo} ${token}`.trim())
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
                                        id="tpl-cuerpo"
                                        rows={4}
                                        className={errorRing(tplValidation.getError('cuerpo', tplForm.errors))}
                                        value={tplForm.data.cuerpo}
                                        onChange={(e) => {
                                            tplForm.setData('cuerpo', e.target.value);
                                            tplValidation.validateField('cuerpo', e.target.value);
                                        }}
                                    />
                                    {tplValidation.getError('cuerpo', tplForm.errors) && (
                                        <p className="text-xs font-medium text-red-600">
                                            {tplValidation.getError('cuerpo', tplForm.errors)}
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

            <CarteraNavBar />

            <Tabs defaultValue="cartera" className="space-y-4">
                <TabsList>
                    <TabsTrigger value="cartera" className="tabular-nums">
                        Cartera por notificar ({deudasPorCobrar.total})
                    </TabsTrigger>
                    <TabsTrigger value="historial" className="tabular-nums">
                        Historial de envíos ({historial.total})
                    </TabsTrigger>
                    <TabsTrigger value="plantillas" className="tabular-nums">
                        Plantillas ({plantillas.length})
                    </TabsTrigger>
                    <TabsTrigger value="reglas" className="tabular-nums">
                        Reglas automáticas ({reglas.length})
                    </TabsTrigger>
                </TabsList>

                <TabsContent value="cartera" className="space-y-4">
                    <div className="grid gap-4 xl:grid-cols-12">
                        <div className="xl:col-span-8">
                            <DataTableShell
                                filterOptions={[
                                    { value: 'todas', label: 'Todas', count: deudasPorCobrar.data.length },
                                    {
                                        value: 'vencidas',
                                        label: 'Vencidas',
                                        count: deudasPorCobrar.data.filter((d) => d.vencida).length,
                                    },
                                    {
                                        value: 'por_vencer',
                                        label: 'Por vencer',
                                        count: deudasPorCobrar.data.filter((d) => !d.vencida).length,
                                    },
                                ]}
                                activeFilter={urgencia}
                                onFilterChange={(val) => setUrgencia(val as 'todas' | 'vencidas' | 'por_vencer')}
                                searchValue={searchCartera}
                                onSearchChange={setSearchCartera}
                                searchPlaceholder="Buscar cliente, concepto o teléfono..."
                                filters={
                                    cobradores.length > 0 ? (
                                        <Select value={cobradorFilter} onValueChange={setCobradorFilter}>
                                            <SelectTrigger className="h-8 w-full bg-white text-xs sm:w-44">
                                                <SelectValue placeholder="Ruta / Cobrador" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="todos">Todos los cobradores</SelectItem>
                                                <SelectItem value="sin_asignar">Sin cobrador asignado</SelectItem>
                                                {cobradores.map((c) => (
                                                    <SelectItem key={c.id} value={c.id}>
                                                        Ruta: {c.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    ) : undefined
                                }
                                toolbarRight={
                                    <Select value={selectedPlantillaId} onValueChange={setSelectedPlantillaId}>
                                        <SelectTrigger className="h-8 w-full bg-white text-xs sm:w-56">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="default">Mensaje estándar de cobranza</SelectItem>
                                            {plantillas.map((p) => (
                                                <SelectItem key={p.id} value={String(p.id)}>
                                                    {p.nombre} ({p.canal})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                }
                                selectedCount={carteraSelection.selectedIds.length}
                                onClearSelection={carteraSelection.clearSelection}
                                paginated={deudasPorCobrar}
                                itemLabel="cuotas"
                            >
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="w-10">
                                                <Checkbox
                                                    checked={carteraSelection.allChecked}
                                                    onCheckedChange={(c) => carteraSelection.toggleAll(Boolean(c))}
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
                                        {filteredDeudas.length === 0 ? (
                                            <TableEmptyRow
                                                colSpan={8}
                                                icon={<MessageSquare className="h-7 w-7" />}
                                                title="No hay cuotas en esta bandeja"
                                                description="Cambia el filtro de urgencia o limpia la búsqueda."
                                            />
                                        ) : (
                                            filteredDeudas.map((deuda, index) => {
                                                const checked = carteraSelection.selectedIds.includes(deuda.id);
                                                return (
                                                <TableRow
                                                    key={deuda.id}
                                                    className={
                                                        checked || previewDeuda?.id === deuda.id
                                                            ? 'cursor-pointer bg-zinc-100/70'
                                                            : 'cursor-pointer'
                                                    }
                                                    onClick={() => setPreviewDeudaId(deuda.id)}
                                                >
                                                    <TableCell onClick={(e) => e.stopPropagation()}>
                                                        <Checkbox
                                                            checked={checked}
                                                            onCheckedChange={() => carteraSelection.toggleRow(deuda.id)}
                                                            aria-label={`Seleccionar cuota ${deuda.id}`}
                                                        />
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                                        {getRowNumber(index, deudasPorCobrar.from)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <p className="font-semibold text-zinc-900">
                                                            {deuda.cliente_nombre}
                                                        </p>
                                                        <p className="text-xs text-zinc-500 tabular-nums">
                                                            {deuda.cliente_telefono ?? 'Sin teléfono'}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell>{deuda.concepto}</TableCell>
                                                    <TableCell onClick={(e) => e.stopPropagation()}>
                                                        <Select
                                                            value={deuda.cobrador_id ?? 'none'}
                                                            onValueChange={(val) =>
                                                                router.patch(
                                                                    `/deudas/${deuda.id}/cobrador`,
                                                                    { cobrador_id: val === 'none' ? null : val },
                                                                    { preserveScroll: true }
                                                                )
                                                            }
                                                        >
                                                            <SelectTrigger className="h-7 w-32 text-xs">
                                                                <SelectValue placeholder="Sin ruta" />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="none">Sin asignar</SelectItem>
                                                                {cobradores.map((c) => (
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
                                                                deuda.vencida
                                                                    ? 'font-semibold text-red-600'
                                                                    : 'text-zinc-600'
                                                            }
                                                        >
                                                            {formatFechaCorta(deuda.vencimiento)}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums text-zinc-900">
                                                        {formatSoles(deuda.saldo_pendiente_cents)}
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
                                                                onClick={() => handleEnviar(deuda, true)}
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
                                    {previewDeuda
                                        ? `Para ${previewDeuda.cliente_nombre}`
                                        : 'Selecciona una cuota para previsualizar'}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {previewDeuda ? (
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
                                                onClick={() => handleEnviar(previewDeuda, true)}
                                            >
                                                <Send className="h-3.5 w-3.5" />
                                                {previewWaUrl ? 'Abrir WhatsApp y registrar' : 'Registrar envío'}
                                            </Button>
                                            {previewDeuda.portal_url && (
                                                <Button asChild size="sm" variant="outline">
                                                    <a href={previewDeuda.portal_url} target="_blank" rel="noreferrer">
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

                <TabsContent value="historial">
                    <DataTableShell
                        searchValue={searchHistorial}
                        onSearchChange={setSearchHistorial}
                        searchPlaceholder="Buscar por cliente, destino o mensaje..."
                        selectedCount={historialSelection.selectedIds.length}
                        onClearSelection={historialSelection.clearSelection}
                        paginated={historial}
                        itemLabel="envíos"
                    >
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-10">
                                        <Checkbox
                                            checked={historialSelection.allChecked}
                                            onCheckedChange={(c) => historialSelection.toggleAll(Boolean(c))}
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
                                {filteredHistorial.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={7}
                                        icon={<Send className="h-7 w-7" />}
                                        title="Aún no se han enviado recordatorios"
                                        description="Los avisos enviados desde la bandeja aparecerán aquí."
                                    />
                                ) : (
                                    filteredHistorial.map((item, index) => {
                                        const checked = historialSelection.selectedIds.includes(item.id);
                                        return (
                                        <TableRow key={item.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => historialSelection.toggleRow(item.id)}
                                                    aria-label={`Seleccionar envío ${item.id}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index, historial.from)}
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-500">
                                                {item.enviada_at ?? '-'}
                                            </TableCell>
                                            <TableCell>
                                                <p className="font-medium text-zinc-900">{item.cliente_nombre}</p>
                                                <p className="text-xs text-zinc-500">{item.destino}</p>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline">{item.canal}</Badge>
                                            </TableCell>
                                            <TableCell className="max-w-md truncate text-xs text-zinc-600">
                                                {item.mensaje}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="success">{item.estado}</Badge>
                                            </TableCell>
                                        </TableRow>
                                        );
                                    })
                                )}
                            </TableBody>
                        </Table>
                    </DataTableShell>
                </TabsContent>

                <TabsContent value="plantillas">
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {plantillas.length === 0 ? (
                            <Card className="border-slate-200 bg-white sm:col-span-2 lg:col-span-3">
                                <CardContent className="py-10 text-center text-sm text-slate-500">
                                    No hay plantillas configuradas. Crea una para personalizar tus avisos.
                                </CardContent>
                            </Card>
                        ) : (
                            plantillas.map((p) => (
                                <Card key={p.id} className="border-slate-200 bg-white">
                                    <CardHeader className="pb-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <CardTitle className="flex items-center gap-2 text-sm">
                                                <MessageSquare className="h-4 w-4 text-blue-700" />
                                                {p.nombre}
                                            </CardTitle>
                                            <Badge variant="accent">{p.canal}</Badge>
                                        </div>
                                        <CardDescription>{p.evento}</CardDescription>
                                    </CardHeader>
                                    <CardContent>
                                        <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                                            {p.cuerpo}
                                        </p>
                                    </CardContent>
                                </Card>
                            ))
                        )}
                    </div>
                </TabsContent>

                <TabsContent value="reglas" className="space-y-4">
                    <DataTableShell
                        title="Motor de reglas automáticas (Dunning)"
                        description="Automatiza recordatorios previos, avisos de mora y suspensiones respetando promesas vigentes"
                        toolbarRight={
                            <div className="flex items-center gap-2">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => router.post('/cobranza/reglas/ejecutar', {}, { preserveScroll: true })}
                                >
                                    <Play className="h-3.5 w-3.5" />
                                    Ejecutar barrido ahora
                                </Button>
                                <Dialog open={reglaOpen} onOpenChange={setReglaOpen}>
                                    <DialogTrigger asChild>
                                        <Button type="button" size="sm" variant="accent">
                                            <Plus className="h-3.5 w-3.5" />
                                            Nueva regla
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent>
                                        <DialogHeader icon={<SlidersHorizontal className="h-4 w-4" />} badge="Automatización">
                                            <DialogTitle>Nueva regla de cobranza</DialogTitle>
                                            <DialogDescription>
                                                Define cuántos días antes (negativo) o después (positivo) del vencimiento se dispara la acción.
                                            </DialogDescription>
                                        </DialogHeader>
                                        <form onSubmit={handleCreateRegla} noValidate>
                                            <DialogBody>
                                                <FormField
                                                    label="Nombre de la regla"
                                                    htmlFor="regla-nombre"
                                                    required
                                                    error={reglaValidation.getError('nombre', reglaForm.errors)}
                                                >
                                                    <Input
                                                        id="regla-nombre"
                                                        placeholder="Ej. Aviso preventivo 3 días antes"
                                                        className={errorRing(reglaValidation.getError('nombre', reglaForm.errors))}
                                                        value={reglaForm.data.nombre}
                                                        onChange={(e) => {
                                                            reglaForm.setData('nombre', e.target.value);
                                                            reglaValidation.validateField('nombre', e.target.value);
                                                        }}
                                                    />
                                                </FormField>
                                                <div className="grid gap-3 sm:grid-cols-3">
                                                    <FormField
                                                        label="Días relativos"
                                                        htmlFor="regla-dias"
                                                        required
                                                        error={reglaValidation.getError('dias_relativos', reglaForm.errors)}
                                                    >
                                                        <Input
                                                            id="regla-dias"
                                                            type="number"
                                                            min={-30}
                                                            max={180}
                                                            className={errorRing(reglaValidation.getError('dias_relativos', reglaForm.errors))}
                                                            value={reglaForm.data.dias_relativos}
                                                            onChange={(e) => {
                                                                reglaForm.setData('dias_relativos', e.target.value);
                                                                reglaValidation.validateField('dias_relativos', e.target.value);
                                                            }}
                                                        />
                                                    </FormField>
                                                    <div className="space-y-1.5">
                                                        <Label>Acción</Label>
                                                        <Select
                                                            value={reglaForm.data.accion}
                                                            onValueChange={(v) => reglaForm.setData('accion', v)}
                                                        >
                                                            <SelectTrigger>
                                                                <SelectValue />
                                                            </SelectTrigger>
                                                            <SelectContent>
                                                                <SelectItem value="notificar_whatsapp">Notificar WhatsApp</SelectItem>
                                                                <SelectItem value="notificar_email">Notificar correo</SelectItem>
                                                                <SelectItem value="suspender_suscripcion">Suspender suscripción</SelectItem>
                                                            </SelectContent>
                                                        </Select>
                                                    </div>
                                                    <div className="space-y-1.5">
                                                        <Label>Canal</Label>
                                                        <Select
                                                            value={reglaForm.data.canal}
                                                            onValueChange={(v) => reglaForm.setData('canal', v)}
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
                                                    <Label htmlFor="regla-msg">Plantilla de mensaje</Label>
                                                    <Textarea
                                                        id="regla-msg"
                                                        rows={3}
                                                        value={reglaForm.data.mensaje_plantilla}
                                                        onChange={(e) => reglaForm.setData('mensaje_plantilla', e.target.value)}
                                                    />
                                                </div>
                                            </DialogBody>
                                            <DialogFooter>
                                                <Button type="button" variant="outline" onClick={() => setReglaOpen(false)}>
                                                    Cancelar
                                                </Button>
                                                <Button type="submit" variant="accent" disabled={reglaForm.processing}>
                                                    Guardar regla
                                                </Button>
                                            </DialogFooter>
                                        </form>
                                    </DialogContent>
                                </Dialog>
                            </div>
                        }
                        totalCount={reglas.length}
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
                                {reglas.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={6}
                                        icon={<SlidersHorizontal className="h-7 w-7" />}
                                        title="Aún no hay reglas automáticas"
                                        description="Crea reglas como -3 días para recordatorio previo o +10 días para suspensión."
                                    />
                                ) : (
                                    reglas.map((r, idx) => (
                                        <TableRow key={r.id}>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(idx)}
                                            </TableCell>
                                            <TableCell className="font-semibold text-zinc-900">{r.nombre}</TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-600">
                                                {r.dias_relativos === 0
                                                    ? 'Día del vencimiento'
                                                    : r.dias_relativos < 0
                                                      ? `${Math.abs(r.dias_relativos)} días antes`
                                                      : `${r.dias_relativos} días después`}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant="outline">{r.accion}</Badge>
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={r.activo ? 'success' : 'default'}>
                                                    {r.activo ? 'Activa' : 'Pausada'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            router.patch(`/cobranza/reglas/${r.id}/toggle`, {}, { preserveScroll: true })
                                                        }
                                                    >
                                                        {r.activo ? 'Pausar' : 'Activar'}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8"
                                                        onClick={() =>
                                                            router.delete(`/cobranza/reglas/${r.id}`, { preserveScroll: true })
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

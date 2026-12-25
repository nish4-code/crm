import { Head, router, useForm } from '@inertiajs/react';
import { ArrowDownLeft, ArrowUpRight, Banknote, Lock, Plus, Trash2, Unlock } from 'lucide-react';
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
import { Textarea } from '@/components/ui/textarea';
import { formatSoles } from '@/lib/utils';

interface CajaProps {
    turnoAbierto: {
        id: string;
        usuario: string;
        sucursal: string;
        abierto_at: string;
        monto_inicial_cents: number;
        efectivo_cobrado_cents: number;
        egresos_cents?: number;
        ingresos_extra_cents?: number;
        efectivo_esperado_cents: number;
        digital_conciliado_cents: number;
    } | null;
    movimientos?: Array<{
        id: string;
        tipo: string;
        categoria: string;
        monto_cents: number;
        descripcion: string;
        comprobante_ref: string | null;
        usuario: string;
        fecha: string | null;
    }>;
    historial: Array<{
        id: string;
        usuario: string;
        sucursal: string;
        abierto_at: string;
        cerrado_at: string | null;
        monto_inicial_cents: number;
        efectivo_esperado_cents: number;
        efectivo_contado_cents: number;
        diferencia_cents: number;
        digital_conciliado_cents: number;
        observaciones: string | null;
    }>;
}

export default function CajaIndex({ turnoAbierto, historial, movimientos = [] }: CajaProps) {
    const [search, setSearch] = useState('');
    const [movOpen, setMovOpen] = useState(false);
    const abrirForm = useForm({ monto_inicial_soles: '0.00' });
    const movForm = useForm({
        tipo: 'egreso',
        categoria: 'gasto_operativo',
        monto_soles: '',
        descripcion: '',
        comprobante_ref: '',
    });

    const movValidation = useClientValidation<typeof movForm.data>({
        monto_soles: [v.required('Ingresa el monto del movimiento.'), v.money()],
        descripcion: [v.required('Describe el motivo del movimiento.'), v.minLength(3)],
    });

    const handleStoreMov = (event: FormEvent) => {
        event.preventDefault();
        if (!movValidation.validate(movForm.data)) return;
        movForm.post('/caja/movimientos', {
            preserveScroll: true,
            onSuccess: () => {
                movForm.reset('monto_soles', 'descripcion', 'comprobante_ref');
                movValidation.clear();
                setMovOpen(false);
            },
        });
    };

    const filteredHistorial = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return historial;
        return historial.filter(
            (t) =>
                t.usuario.toLowerCase().includes(term) ||
                t.sucursal.toLowerCase().includes(term) ||
                String(t.id).includes(term)
        );
    }, [historial, search]);

    const selection = useTableSelection(filteredHistorial.map((t) => t.id));
    const cerrarForm = useForm({
        efectivo_contado_soles: turnoAbierto
            ? (turnoAbierto.efectivo_esperado_cents / 100).toFixed(2)
            : '0.00',
        observaciones: '',
    });

    const handleAbrir = (event: FormEvent) => {
        event.preventDefault();
        abrirForm.post('/caja/abrir', { preserveScroll: true });
    };

    const handleCerrar = (event: FormEvent) => {
        event.preventDefault();
        if (!turnoAbierto) return;
        cerrarForm.post(`/caja/${turnoAbierto.id}/cerrar`, { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Turnos y arqueo de caja"
            subtitle="Apertura de caja, egresos de caja chica, control de efectivo esperado y cuadre por turno"
            actions={
                <Dialog open={movOpen} onOpenChange={setMovOpen}>
                    <DialogTrigger asChild>
                        <Button variant="accent" size="sm">
                            <Plus className="h-4 w-4" />
                            Registrar movimiento
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader icon={<Banknote className="h-4 w-4" />} badge="Caja chica">
                            <DialogTitle>Registrar egreso o ingreso extra</DialogTitle>
                            <DialogDescription>
                                Los movimientos en efectivo impactan automáticamente el efectivo esperado del turno abierto.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleStoreMov} noValidate>
                            <DialogBody>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField label="Tipo">
                                        <Select
                                            value={movForm.data.tipo}
                                            onValueChange={(v) => movForm.setData('tipo', v)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="egreso">Egreso / Gasto</SelectItem>
                                                <SelectItem value="ingreso_extra">Ingreso extra</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                    <FormField label="Categoría">
                                        <Select
                                            value={movForm.data.categoria}
                                            onValueChange={(v) => movForm.setData('categoria', v)}
                                        >
                                            <SelectTrigger>
                                                <SelectValue />
                                            </SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="gasto_operativo">Gasto operativo</SelectItem>
                                                <SelectItem value="proveedor">Pago a proveedor</SelectItem>
                                                <SelectItem value="devolucion">Devolución a cliente</SelectItem>
                                                <SelectItem value="retiro_banco">Depósito / Retiro a banco</SelectItem>
                                                <SelectItem value="otro">Otro</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </FormField>
                                </div>
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <FormField
                                        label="Monto (S/)"
                                        htmlFor="mov-monto"
                                        required
                                        error={movValidation.getError('monto_soles', movForm.errors)}
                                    >
                                        <Input
                                            id="mov-monto"
                                            placeholder="35.00"
                                            className={errorRing(movValidation.getError('monto_soles', movForm.errors))}
                                            value={movForm.data.monto_soles}
                                            onChange={(e) => {
                                                movForm.setData('monto_soles', e.target.value);
                                                movValidation.validateField('monto_soles', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <FormField label="Referencia (opcional)" htmlFor="mov-ref" error={movForm.errors.comprobante_ref}>
                                        <Input
                                            id="mov-ref"
                                            placeholder="Recibo o boleta"
                                            value={movForm.data.comprobante_ref}
                                            onChange={(e) => movForm.setData('comprobante_ref', e.target.value)}
                                        />
                                    </FormField>
                                </div>
                                <FormField
                                    label="Descripción"
                                    htmlFor="mov-desc"
                                    required
                                    error={movValidation.getError('descripcion', movForm.errors)}
                                >
                                    <Input
                                        id="mov-desc"
                                        placeholder="Ej. Movilidad técnica zona norte"
                                        className={errorRing(movValidation.getError('descripcion', movForm.errors))}
                                        value={movForm.data.descripcion}
                                        onChange={(e) => {
                                            movForm.setData('descripcion', e.target.value);
                                            movValidation.validateField('descripcion', e.target.value);
                                        }}
                                    />
                                </FormField>
                            </DialogBody>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setMovOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="accent" disabled={movForm.processing}>
                                    Guardar movimiento
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            }
        >
            <Head title="Kobra · Caja y arqueo" />

            <CarteraNavBar />

            <div className="space-y-5">
                {turnoAbierto ? (
                    <div className="grid gap-5 xl:grid-cols-12">
                        <Card className="border-emerald-200 bg-white xl:col-span-7">
                            <CardHeader className="pb-3">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                        <Unlock className="h-4 w-4 text-emerald-600" />
                                        Turno abierto #{turnoAbierto.id.slice(-6).toUpperCase()} · {turnoAbierto.sucursal}
                                    </CardTitle>
                                    <Badge variant="success">En curso</Badge>
                                </div>
                                <CardDescription className="text-xs">
                                    Cajero: {turnoAbierto.usuario} · Apertura: {turnoAbierto.abierto_at}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                                <div>
                                    <p className="text-xs text-zinc-500">Saldo inicial</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                                        {formatSoles(turnoAbierto.monto_inicial_cents)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Efectivo cobrado</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                                        {formatSoles(turnoAbierto.efectivo_cobrado_cents)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Egresos turno</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-red-600">
                                        {formatSoles(turnoAbierto.egresos_cents ?? 0)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Efectivo esperado</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-zinc-900">
                                        {formatSoles(turnoAbierto.efectivo_esperado_cents)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-zinc-500">Digital (Yape/Plin)</p>
                                    <p className="mt-1 text-lg font-bold tabular-nums text-emerald-700">
                                        {formatSoles(turnoAbierto.digital_conciliado_cents)}
                                    </p>
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-zinc-200 bg-white xl:col-span-5">
                            <CardHeader className="pb-3">
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                    <Lock className="h-4 w-4 text-zinc-700" />
                                    Cerrar turno y registrar arqueo
                                </CardTitle>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleCerrar} className="space-y-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="caja-contado" className="text-xs">
                                            Efectivo contado físicamente (S/)
                                        </Label>
                                        <Input
                                            id="caja-contado"
                                            value={cerrarForm.data.efectivo_contado_soles}
                                            onChange={(e) =>
                                                cerrarForm.setData('efectivo_contado_soles', e.target.value)
                                            }
                                            required
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="caja-obs" className="text-xs">Observaciones</Label>
                                        <Textarea
                                            id="caja-obs"
                                            rows={2}
                                            value={cerrarForm.data.observaciones}
                                            onChange={(e) => cerrarForm.setData('observaciones', e.target.value)}
                                        />
                                    </div>
                                    <Button type="submit" variant="default" className="w-full" disabled={cerrarForm.processing}>
                                        Cerrar turno
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    </div>
                ) : (
                    <Card className="border-zinc-200 bg-white">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                <Banknote className="h-4 w-4 text-emerald-600" />
                                Abrir nuevo turno de caja
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Indica el fondo inicial en efectivo para comenzar el control del turno
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleAbrir} className="flex flex-wrap items-end gap-3">
                                <div className="w-52 space-y-1">
                                    <Label htmlFor="caja-ini" className="text-xs">Monto inicial (S/)</Label>
                                    <Input
                                        id="caja-ini"
                                        value={abrirForm.data.monto_inicial_soles}
                                        onChange={(e) => abrirForm.setData('monto_inicial_soles', e.target.value)}
                                        required
                                    />
                                </div>
                                <Button type="submit" variant="accent" disabled={abrirForm.processing}>
                                    Abrir turno
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                )}

                <DataTableShell
                    title="Movimientos de caja chica"
                    description="Egresos operativos e ingresos extraordinarios registrados"
                    totalCount={movimientos.length}
                    itemLabel="movimientos"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Fecha / Usuario</TableHead>
                                <TableHead>Tipo / Categoría</TableHead>
                                <TableHead>Descripción</TableHead>
                                <TableHead className="text-right">Monto</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {movimientos.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={6}
                                    title="Sin movimientos de caja chica"
                                    description="Registra gastos operativos, retiros o ingresos extraordinarios."
                                />
                            ) : (
                                movimientos.map((m, idx) => (
                                    <TableRow key={m.id}>
                                        <TableCell className="text-xs tabular-nums text-zinc-400">
                                            {getRowNumber(idx)}
                                        </TableCell>
                                        <TableCell>
                                            <p className="text-xs tabular-nums text-zinc-700">{m.fecha ?? '-'}</p>
                                            <p className="text-xs text-zinc-500">{m.usuario}</p>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant={m.tipo === 'egreso' ? 'destructive' : 'success'}>
                                                {m.tipo === 'egreso' ? (
                                                    <span className="inline-flex items-center gap-1">
                                                        <ArrowUpRight className="h-3 w-3" /> Egreso
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1">
                                                        <ArrowDownLeft className="h-3 w-3" /> Ingreso
                                                    </span>
                                                )}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <p className="font-medium text-zinc-900">{m.descripcion}</p>
                                            {m.comprobante_ref && (
                                                <p className="text-xs text-zinc-500">Ref. {m.comprobante_ref}</p>
                                            )}
                                        </TableCell>
                                        <TableCell
                                            className={`text-right font-bold tabular-nums ${
                                                m.tipo === 'egreso' ? 'text-red-600' : 'text-emerald-700'
                                            }`}
                                        >
                                            {m.tipo === 'egreso' ? '-' : '+'}
                                            {formatSoles(m.monto_cents)}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button
                                                type="button"
                                                size="icon"
                                                variant="ghost"
                                                className="h-8 w-8"
                                                onClick={() =>
                                                    router.delete(`/caja/movimientos/${m.id}`, { preserveScroll: true })
                                                }
                                                aria-label="Eliminar movimiento"
                                            >
                                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>

                <DataTableShell
                    title="Historial de cierres y arqueos"
                    description="Resumen de turnos cerrados, diferencias de efectivo y cobranza digital"
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar por cajero, sucursal o turno..."
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    totalCount={filteredHistorial.length}
                    itemLabel="cierres"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={selection.allChecked}
                                        onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todos los cierres"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Turno / Cajero</TableHead>
                                <TableHead>Cierre</TableHead>
                                <TableHead className="text-right">Esperado</TableHead>
                                <TableHead className="text-right">Contado</TableHead>
                                <TableHead className="text-right">Diferencia</TableHead>
                                <TableHead className="text-right">Digital</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredHistorial.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={8}
                                    icon={<Banknote className="h-7 w-7" />}
                                    title="Aún no hay cierres de turno registrados"
                                    description="Cuando cierres un turno de caja su arqueo aparecerá aquí."
                                />
                            ) : (
                                filteredHistorial.map((t, index) => {
                                    const checked = selection.selectedIds.includes(t.id);
                                    return (
                                    <TableRow key={t.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                        <TableCell>
                                            <Checkbox
                                                checked={checked}
                                                onCheckedChange={() => selection.toggleRow(t.id)}
                                                aria-label={`Seleccionar turno ${t.id}`}
                                            />
                                        </TableCell>
                                        <TableCell className="text-xs tabular-nums text-zinc-400">
                                            {getRowNumber(index)}
                                        </TableCell>
                                        <TableCell>
                                            <p className="font-semibold text-zinc-900">
                                                #{t.id.slice(-6).toUpperCase()} · {t.usuario}
                                            </p>
                                            <p className="text-xs text-zinc-500">{t.sucursal}</p>
                                        </TableCell>
                                        <TableCell className="text-xs tabular-nums text-zinc-500">
                                            {t.cerrado_at ?? '-'}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            {formatSoles(t.efectivo_esperado_cents)}
                                        </TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums">
                                            {formatSoles(t.efectivo_contado_cents)}
                                        </TableCell>
                                        <TableCell className="text-right tabular-nums">
                                            <Badge
                                                variant={
                                                    t.diferencia_cents === 0
                                                        ? 'success'
                                                        : t.diferencia_cents < 0
                                                          ? 'destructive'
                                                          : 'warning'
                                                }
                                            >
                                                {formatSoles(t.diferencia_cents)}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                                            {formatSoles(t.digital_conciliado_cents)}
                                        </TableCell>
                                    </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>
            </div>
        </AppLayout>
    );
}

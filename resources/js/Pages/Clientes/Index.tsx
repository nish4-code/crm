import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Download, FileSpreadsheet, Plus, Search, Trash2, Upload, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { formatFechaCorta, formatSoles } from '@/lib/utils';
import type { SharedProps } from '@/types';

interface AliasItem {
    id: number;
    alias_original: string;
    alias_normalizado: string;
    origen: string;
}

interface DeudaResumen {
    id: number;
    concepto: string;
    monto_cents: number;
    vencimiento: string;
    estado: string;
}

interface ClienteItem {
    id: number;
    nombre_completo: string;
    documento: string | null;
    telefono: string | null;
    notas: string | null;
    activo: boolean;
    aliases: AliasItem[];
    pendientes_count: number;
    pendientes_cents: number;
    pagadas_count: number;
    pagadas_cents: number;
    deudas: DeudaResumen[];
}

interface ClientesProps {
    clientes: ClienteItem[];
    filters: {
        q: string;
    };
}

export default function ClientesIndex({ clientes, filters }: ClientesProps) {
    const { props } = usePage<SharedProps>();
    const importSummary = props.flash?.import_summary?.tipo === 'clientes' ? props.flash.import_summary : null;

    const [search, setSearch] = useState(filters.q);
    const [selectedClienteId, setSelectedClienteId] = useState<number | null>(null);
    const [createOpen, setCreateOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);

    const selectedCliente = clientes.find((c) => c.id === selectedClienteId) ?? null;

    const createForm = useForm({
        nombre_completo: '',
        documento: '',
        telefono: '',
        notas: '',
    });

    const editForm = useForm({
        nombre_completo: '',
        documento: '',
        telefono: '',
        notas: '',
    });

    const aliasForm = useForm({
        alias_original: '',
    });

    const importForm = useForm<{ archivo: File | null }>({
        archivo: null,
    });

    useEffect(() => {
        if (selectedCliente) {
            editForm.setData({
                nombre_completo: selectedCliente.nombre_completo,
                documento: selectedCliente.documento ?? '',
                telefono: selectedCliente.telefono ?? '',
                notas: selectedCliente.notas ?? '',
            });
        }
    }, [selectedClienteId, selectedCliente?.nombre_completo]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== filters.q) {
                router.get('/clientes', { q: search }, { preserveState: true, replace: true });
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [search]);

    const handleCreate = (event: FormEvent) => {
        event.preventDefault();
        createForm.post('/clientes', {
            onSuccess: () => {
                createForm.reset();
                setCreateOpen(false);
            },
        });
    };

    const handleUpdate = (event: FormEvent) => {
        event.preventDefault();
        if (!selectedCliente) return;
        editForm.put(`/clientes/${selectedCliente.id}`, {
            preserveScroll: true,
        });
    };

    const handleAddAlias = (event: FormEvent) => {
        event.preventDefault();
        if (!selectedCliente) return;
        aliasForm.post(`/clientes/${selectedCliente.id}/aliases`, {
            preserveScroll: true,
            onSuccess: () => aliasForm.reset(),
        });
    };

    const handleDeleteAlias = (clienteId: number, aliasId: number) => {
        router.delete(`/clientes/${clienteId}/aliases/${aliasId}`, { preserveScroll: true });
    };

    const handleImport = (event: FormEvent) => {
        event.preventDefault();
        importForm.post('/clientes/importar', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset();
                setImportOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Clientes"
            subtitle="Directorio de clientes, alias de pagador y carga masiva en Excel"
            actions={
                <div className="flex items-center gap-2">
                    <Dialog open={importOpen} onOpenChange={setImportOpen}>
                        <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                                <FileSpreadsheet className="h-4 w-4 text-orange-600" />
                                Importar Excel
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Importar clientes desde Excel</DialogTitle>
                                <DialogDescription>
                                    Carga tus clientes y sus alias en un solo paso usando archivos .xlsx o .csv.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4">
                                <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3.5 text-xs text-neutral-600 space-y-2">
                                    <p className="font-semibold text-neutral-900">
                                        Paso 1: Descarga la plantilla oficial
                                    </p>
                                    <p>
                                        Columnas: <span className="font-mono text-neutral-800">nombre_completo</span>,{' '}
                                        <span className="font-mono text-neutral-800">documento</span>,{' '}
                                        <span className="font-mono text-neutral-800">telefono</span>,{' '}
                                        <span className="font-mono text-neutral-800">alias</span> (separa varios con ;) y{' '}
                                        <span className="font-mono text-neutral-800">notas</span>.
                                    </p>
                                    <Button asChild size="sm" variant="outline">
                                        <a href="/clientes/plantilla">
                                            <Download className="h-3.5 w-3.5" />
                                            Descargar plantilla (.xlsx)
                                        </a>
                                    </Button>
                                </div>

                                <form onSubmit={handleImport} className="space-y-4">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="archivo-clientes">Paso 2: Selecciona tu archivo</Label>
                                        <Input
                                            id="archivo-clientes"
                                            type="file"
                                            accept=".xlsx,.xls,.csv"
                                            onChange={(e) =>
                                                importForm.setData('archivo', e.target.files?.[0] ?? null)
                                            }
                                            required
                                        />
                                        {importForm.errors.archivo && (
                                            <p className="text-xs text-red-600">{importForm.errors.archivo}</p>
                                        )}
                                    </div>

                                    <DialogFooter>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setImportOpen(false)}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="submit"
                                            variant="accent"
                                            disabled={importForm.processing || !importForm.data.archivo}
                                        >
                                            <Upload className="h-4 w-4" />
                                            {importForm.processing ? 'Importando...' : 'Importar clientes'}
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </div>
                        </DialogContent>
                    </Dialog>

                    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
                        <DialogTrigger asChild>
                            <Button variant="accent" size="sm">
                                <UserPlus className="h-4 w-4" />
                                Nuevo cliente
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Nuevo cliente</DialogTitle>
                                <DialogDescription>
                                    Registra un cliente para gestionar sus deudas y alias de pago.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreate} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="create-nombre">Nombre completo</Label>
                                    <Input
                                        id="create-nombre"
                                        value={createForm.data.nombre_completo}
                                        onChange={(e) => createForm.setData('nombre_completo', e.target.value)}
                                        required
                                    />
                                    {createForm.errors.nombre_completo && (
                                        <p className="text-xs text-red-600">{createForm.errors.nombre_completo}</p>
                                    )}
                                </div>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="create-doc">DNI o RUC</Label>
                                        <Input
                                            id="create-doc"
                                            value={createForm.data.documento}
                                            onChange={(e) => createForm.setData('documento', e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="create-tel">Telefono</Label>
                                        <Input
                                            id="create-tel"
                                            value={createForm.data.telefono}
                                            onChange={(e) => createForm.setData('telefono', e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="create-notas">Notas</Label>
                                    <Textarea
                                        id="create-notas"
                                        value={createForm.data.notas}
                                        onChange={(e) => createForm.setData('notas', e.target.value)}
                                    />
                                </div>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={createForm.processing}>
                                        Guardar cliente
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title="Clientes" />

            <div className="space-y-4">
                {importSummary && (
                    <Card className="border-orange-200 bg-orange-50/50">
                        <CardContent className="space-y-2 p-4 text-xs">
                            <p className="font-semibold text-neutral-900">
                                Resultado de la carga masiva de clientes
                            </p>
                            <p className="text-neutral-700 tabular-nums">
                                Nuevos: {importSummary.creados ?? 0} · Actualizados: {importSummary.actualizados ?? 0} ·
                                Alias agregados: {importSummary.aliases_creados ?? 0}
                            </p>
                            {importSummary.errores.length > 0 && (
                                <ul className="list-disc space-y-0.5 pl-4 text-red-700">
                                    {importSummary.errores.map((err, idx) => (
                                        <li key={idx}>{err}</li>
                                    ))}
                                </ul>
                            )}
                        </CardContent>
                    </Card>
                )}

                <div className="relative max-w-md">
                    <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-neutral-400" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre, DNI o alias..."
                        className="pl-10"
                    />
                </div>

                <Card className="overflow-hidden">
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Cliente</TableHead>
                                    <TableHead>Alias registrados</TableHead>
                                    <TableHead className="text-right">Pendiente</TableHead>
                                    <TableHead className="text-right">Pagado</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {clientes.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-10 text-center text-neutral-500">
                                            No se encontraron clientes.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    clientes.map((cliente) => (
                                        <TableRow
                                            key={cliente.id}
                                            className="cursor-pointer"
                                            onClick={() => setSelectedClienteId(cliente.id)}
                                        >
                                            <TableCell>
                                                <p className="font-semibold text-neutral-900">
                                                    {cliente.nombre_completo}
                                                </p>
                                                <p className="text-xs text-neutral-500 tabular-nums">
                                                    {cliente.documento ? `DNI ${cliente.documento}` : 'Sin documento'}
                                                    {cliente.telefono ? ` · ${cliente.telefono}` : ''}
                                                </p>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {cliente.aliases.length === 0 ? (
                                                        <span className="text-xs text-neutral-400">Sin alias</span>
                                                    ) : (
                                                        cliente.aliases.map((alias) => (
                                                            <Badge key={alias.id} variant="accent">
                                                                {alias.alias_normalizado}
                                                            </Badge>
                                                        ))
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums text-neutral-900">
                                                {formatSoles(cliente.pendientes_cents)}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                                                {formatSoles(cliente.pagadas_cents)}
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>

            <Sheet
                open={selectedCliente !== null}
                onOpenChange={(open) => {
                    if (!open) setSelectedClienteId(null);
                }}
            >
                <SheetContent>
                    {selectedCliente && (
                        <div className="space-y-6">
                            <SheetHeader>
                                <SheetTitle>{selectedCliente.nombre_completo}</SheetTitle>
                                <SheetDescription>
                                    Gestiona datos, alias de pagador y resumen de deudas.
                                </SheetDescription>
                            </SheetHeader>

                            <form onSubmit={handleUpdate} className="space-y-3">
                                <div className="space-y-1">
                                    <Label htmlFor="edit-nombre">Nombre completo</Label>
                                    <Input
                                        id="edit-nombre"
                                        value={editForm.data.nombre_completo}
                                        onChange={(e) => editForm.setData('nombre_completo', e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-doc">DNI o RUC</Label>
                                        <Input
                                            id="edit-doc"
                                            value={editForm.data.documento}
                                            onChange={(e) => editForm.setData('documento', e.target.value)}
                                        />
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="edit-tel">Telefono</Label>
                                        <Input
                                            id="edit-tel"
                                            value={editForm.data.telefono}
                                            onChange={(e) => editForm.setData('telefono', e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="space-y-1">
                                    <Label htmlFor="edit-notas">Notas</Label>
                                    <Textarea
                                        id="edit-notas"
                                        value={editForm.data.notas}
                                        onChange={(e) => editForm.setData('notas', e.target.value)}
                                    />
                                </div>
                                <Button type="submit" size="sm" variant="default" disabled={editForm.processing}>
                                    Guardar cambios
                                </Button>
                            </form>

                            <div className="space-y-3 border-t border-neutral-200 pt-4">
                                <h3 className="text-sm font-semibold text-neutral-900">Alias de pagador</h3>
                                <div className="flex flex-wrap gap-2">
                                    {selectedCliente.aliases.length === 0 ? (
                                        <p className="text-xs text-neutral-500">
                                            Este cliente aun no tiene alias registrados.
                                        </p>
                                    ) : (
                                        selectedCliente.aliases.map((alias) => (
                                            <Badge key={alias.id} variant="accent" className="gap-1.5 pr-1.5">
                                                <span>{alias.alias_normalizado}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteAlias(selectedCliente.id, alias.id)}
                                                    className="rounded p-0.5 hover:bg-orange-200/70 cursor-pointer"
                                                    aria-label={`Eliminar alias ${alias.alias_normalizado}`}
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))
                                    )}
                                </div>

                                <form onSubmit={handleAddAlias} className="flex gap-2">
                                    <Input
                                        placeholder="Ej. Adan Jur* o nombre completo"
                                        value={aliasForm.data.alias_original}
                                        onChange={(e) => aliasForm.setData('alias_original', e.target.value)}
                                        required
                                    />
                                    <Button type="submit" size="sm" variant="accent" disabled={aliasForm.processing}>
                                        <Plus className="h-4 w-4" />
                                        Agregar
                                    </Button>
                                </form>
                            </div>

                            <div className="space-y-3 border-t border-neutral-200 pt-4">
                                <div className="flex items-center justify-between">
                                    <h3 className="text-sm font-semibold text-neutral-900">Resumen de deudas</h3>
                                    <span className="text-xs text-neutral-500 tabular-nums">
                                        {selectedCliente.pendientes_count} pendientes · {selectedCliente.pagadas_count}{' '}
                                        pagadas
                                    </span>
                                </div>
                                <div className="space-y-2">
                                    {selectedCliente.deudas.length === 0 ? (
                                        <p className="text-xs text-neutral-500">Sin deudas registradas.</p>
                                    ) : (
                                        selectedCliente.deudas.map((deuda) => (
                                            <div
                                                key={deuda.id}
                                                className="flex items-center justify-between rounded-xl border border-neutral-200 p-3 text-xs"
                                            >
                                                <div>
                                                    <p className="font-semibold text-neutral-900">{deuda.concepto}</p>
                                                    <p className="text-neutral-500 tabular-nums">
                                                        Vence {formatFechaCorta(deuda.vencimiento)}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="font-bold tabular-nums text-neutral-900">
                                                        {formatSoles(deuda.monto_cents)}
                                                    </p>
                                                    <Badge
                                                        variant={
                                                            deuda.estado === 'pagada'
                                                                ? 'success'
                                                                : deuda.estado === 'en_verificacion'
                                                                  ? 'warning'
                                                                  : 'default'
                                                        }
                                                    >
                                                        {deuda.estado === 'pagada'
                                                            ? 'Pagada'
                                                            : deuda.estado === 'en_verificacion'
                                                              ? 'En verificacion'
                                                              : 'Pendiente'}
                                                    </Badge>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
        </AppLayout>
    );
}

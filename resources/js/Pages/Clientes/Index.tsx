import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Copy,
    Download,
    ExternalLink,
    Eye,
    FileSpreadsheet,
    Power,
    Upload,
    UserPlus,
    Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import AppLayout from '@/Layouts/AppLayout';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FileDropzone } from '@/components/FileDropzone';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { formatSoles } from '@/lib/utils';
import type { PaginatedData, SharedProps } from '@/types';

interface AliasItem {
    id: string;
    alias_original: string;
    alias_normalizado: string;
    origen: string;
}

interface DeudaResumen {
    id: string;
    concepto: string;
    monto_cents: number;
    saldo_pendiente_cents?: number;
    vencimiento: string;
    estado: string;
}

interface SuscripcionResumen {
    id: string;
    plan_nombre: string;
    periodicidad: string;
    monto_cents: number;
    estado: string;
    proximo_vencimiento: string;
}

interface ClienteItem {
    id: string;
    nombre_completo: string;
    documento: string | null;
    telefono: string | null;
    notas: string | null;
    activo: boolean;
    saldo_favor_cents: number;
    portal_url: string | null;
    suscripciones_activas_count: number;
    aliases: AliasItem[];
    pendientes_count: number;
    pendientes_cents: number;
    pagadas_count: number;
    pagadas_cents: number;
    deudas: DeudaResumen[];
    suscripciones: SuscripcionResumen[];
}

interface ClientesProps {
    clientes: PaginatedData<ClienteItem>;
    filters: {
        q: string;
    };
}

export default function ClientesIndex({ clientes, filters }: ClientesProps) {
    const { props } = usePage<SharedProps>();
    const importSummary = props.flash?.import_summary?.tipo === 'clientes' ? props.flash.import_summary : null;
    const clienteRows = clientes.data;

    const [search, setSearch] = useState(filters.q);
    const [createOpen, setCreateOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const selection = useTableSelection(clienteRows.map((c) => c.id));

    const createForm = useForm({
        nombre_completo: '',
        documento: '',
        telefono: '',
        notas: '',
    });

    const importForm = useForm<{ archivo: File | null }>({
        archivo: null,
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== filters.q) {
                router.get('/clientes', { q: search }, { preserveState: true, replace: true });
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [search]);

    const copyPortalLink = async (url: string) => {
        await navigator.clipboard.writeText(url);
        toast.success('Enlace del portal copiado al portapapeles.');
    };

    const handleCreate = (event: FormEvent) => {
        event.preventDefault();
        createForm.post('/clientes', {
            onSuccess: () => {
                createForm.reset();
                setCreateOpen(false);
            },
        });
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
            title="Clientes 360°"
            subtitle="Directorio operativo, saldo a favor, suscripciones, alias y portal de autogestión"
            actions={
                <div className="flex items-center gap-2">
                    <Dialog open={importOpen} onOpenChange={setImportOpen}>
                        <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                                <FileSpreadsheet className="h-4 w-4 text-zinc-700" />
                                Importar Excel
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<FileSpreadsheet className="h-4 w-4" />}
                                badge="Carga masiva"
                            >
                                <DialogTitle>Importar clientes desde Excel</DialogTitle>
                                <DialogDescription>
                                    Carga tus clientes y sus alias en un solo paso usando archivos .xlsx o .csv.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleImport}>
                                <DialogBody>
                                    <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs">
                                        <div>
                                            <p className="font-semibold text-zinc-900">Paso 1: Plantilla oficial</p>
                                            <p className="text-[11px] text-zinc-500">
                                                Usa las columnas exactas para evitar errores.
                                            </p>
                                        </div>
                                        <Button asChild size="sm" variant="outline">
                                            <a href="/clientes/plantilla">
                                                <Download className="h-3.5 w-3.5" />
                                                Descargar (.xlsx)
                                            </a>
                                        </Button>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="archivo-clientes" className="text-xs font-medium text-zinc-700">
                                            Paso 2: Sube tu archivo
                                        </Label>
                                        <FileDropzone
                                            id="archivo-clientes"
                                            file={importForm.data.archivo}
                                            onChange={(file) => importForm.setData('archivo', file)}
                                        />
                                    </div>
                                </DialogBody>
                                <DialogFooter hint="Soporta .xlsx, .xls y .csv">
                                    <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={importForm.processing || !importForm.data.archivo}>
                                        <Upload className="h-4 w-4" />
                                        {importForm.processing ? 'Importando...' : 'Importar clientes'}
                                    </Button>
                                </DialogFooter>
                            </form>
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
                            <DialogHeader
                                icon={<UserPlus className="h-4 w-4" />}
                                badge="Directorio"
                            >
                                <DialogTitle>Nuevo cliente</DialogTitle>
                                <DialogDescription>
                                    Registra un cliente para gestionar sus deudas, suscripciones y portal.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreate}>
                                <DialogBody>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="create-nombre">Nombre completo</Label>
                                        <Input
                                            id="create-nombre"
                                            placeholder="Ej. María Fernanda Torres"
                                            value={createForm.data.nombre_completo}
                                            onChange={(e) => createForm.setData('nombre_completo', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="create-doc">DNI o RUC</Label>
                                            <Input
                                                id="create-doc"
                                                placeholder="72114589"
                                                value={createForm.data.documento}
                                                onChange={(e) => createForm.setData('documento', e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="create-tel">Teléfono</Label>
                                            <Input
                                                id="create-tel"
                                                placeholder="987654321"
                                                value={createForm.data.telefono}
                                                onChange={(e) => createForm.setData('telefono', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="create-notas">Notas internas</Label>
                                        <Textarea
                                            id="create-notas"
                                            rows={3}
                                            placeholder="Referencia, dirección o correo opcional..."
                                            value={createForm.data.notas}
                                            onChange={(e) => createForm.setData('notas', e.target.value)}
                                        />
                                    </div>
                                </DialogBody>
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
            <Head title="Clientes 360°" />

            <div className="space-y-4">
                {importSummary && (
                    <Card className="border-zinc-200 bg-zinc-50">
                        <CardContent className="space-y-1.5 p-4 text-xs">
                            <p className="font-semibold text-zinc-900">Resultado de la carga masiva de clientes</p>
                            <p className="text-zinc-700 tabular-nums">
                                Nuevos: {importSummary.creados ?? 0} · Actualizados: {importSummary.actualizados ?? 0} ·
                                Alias agregados: {importSummary.aliases_creados ?? 0}
                            </p>
                        </CardContent>
                    </Card>
                )}

                <DataTableShell
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar por nombre, DNI o alias..."
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    paginated={clientes}
                    itemLabel="clientes"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={selection.allChecked}
                                        onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todos los clientes"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Cliente</TableHead>
                                <TableHead>Alias</TableHead>
                                <TableHead>Planes</TableHead>
                                <TableHead className="text-right">Saldo a favor</TableHead>
                                <TableHead className="text-right">Pendiente</TableHead>
                                <TableHead className="text-right">Pagado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {clienteRows.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={9}
                                    icon={<Users className="h-7 w-7" />}
                                    title="No se encontraron clientes"
                                    description="Ajusta la búsqueda o registra un nuevo cliente para empezar."
                                />
                            ) : (
                                clienteRows.map((cliente, index) => {
                                    const checked = selection.selectedIds.includes(cliente.id);
                                    return (
                                    <TableRow key={cliente.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                        <TableCell>
                                            <Checkbox
                                                checked={checked}
                                                onCheckedChange={() => selection.toggleRow(cliente.id)}
                                                aria-label={`Seleccionar cliente ${cliente.nombre_completo}`}
                                            />
                                        </TableCell>
                                        <TableCell className="text-xs tabular-nums text-zinc-400">
                                            {getRowNumber(index, clientes.from)}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-center gap-2">
                                                <Link
                                                    href={`/clientes/${cliente.id}`}
                                                    className="font-semibold text-zinc-900 hover:underline"
                                                >
                                                    {cliente.nombre_completo}
                                                </Link>
                                                {!cliente.activo && <Badge variant="outline">Inactivo</Badge>}
                                            </div>
                                            <p className="text-xs text-zinc-500 tabular-nums">
                                                {cliente.documento ? `DNI ${cliente.documento}` : 'Sin documento'}
                                                {cliente.telefono ? ` · ${cliente.telefono}` : ''}
                                            </p>
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-wrap gap-1">
                                                {cliente.aliases.length === 0 ? (
                                                    <span className="text-xs text-zinc-400">Sin alias</span>
                                                ) : (
                                                    cliente.aliases.slice(0, 2).map((alias) => (
                                                        <Badge key={alias.id} variant="accent">
                                                            {alias.alias_normalizado}
                                                        </Badge>
                                                    ))
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-xs tabular-nums text-zinc-600">
                                            {cliente.suscripciones_activas_count > 0 ? (
                                                <Badge variant="outline">
                                                    {cliente.suscripciones_activas_count} activos
                                                </Badge>
                                            ) : (
                                                <span className="text-zinc-400">Ninguno</span>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right text-xs font-semibold tabular-nums text-zinc-700">
                                            {formatSoles(cliente.saldo_favor_cents)}
                                        </TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                            {formatSoles(cliente.pendientes_cents)}
                                        </TableCell>
                                        <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                                            {formatSoles(cliente.pagadas_cents)}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <Button asChild size="sm" variant="outline">
                                                    <Link href={`/clientes/${cliente.id}`}>
                                                        <Eye className="h-3.5 w-3.5 text-zinc-700" />
                                                        Ficha
                                                    </Link>
                                                </Button>
                                                {cliente.portal_url && (
                                                    <>
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-8 w-8"
                                                            onClick={() => copyPortalLink(cliente.portal_url!)}
                                                            aria-label="Copiar enlace del portal"
                                                        >
                                                            <Copy className="h-3.5 w-3.5 text-zinc-500" />
                                                        </Button>
                                                        <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                                                            <a
                                                                href={cliente.portal_url}
                                                                target="_blank"
                                                                rel="noreferrer"
                                                                aria-label="Abrir portal"
                                                            >
                                                                <ExternalLink className="h-3.5 w-3.5 text-zinc-700" />
                                                            </a>
                                                        </Button>
                                                    </>
                                                )}
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8"
                                                    onClick={() =>
                                                        router.patch(`/clientes/${cliente.id}/toggle`, {}, { preserveScroll: true })
                                                    }
                                                    aria-label={cliente.activo ? 'Desactivar cliente' : 'Activar cliente'}
                                                >
                                                    <Power className="h-3.5 w-3.5 text-zinc-500" />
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
        </AppLayout>
    );
}

import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Copy,
    Download,
    ExternalLink,
    Eye,
    FileSpreadsheet,
    Power,
    Search,
    Upload,
    UserPlus,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import AppLayout from '@/Layouts/AppLayout';
import { PaginationBar } from '@/components/PaginationBar';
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
    id: number;
    alias_original: string;
    alias_normalizado: string;
    origen: string;
}

interface DeudaResumen {
    id: number;
    concepto: string;
    monto_cents: number;
    saldo_pendiente_cents?: number;
    vencimiento: string;
    estado: string;
}

interface SuscripcionResumen {
    id: number;
    plan_nombre: string;
    periodicidad: string;
    monto_cents: number;
    estado: string;
    proximo_vencimiento: string;
}

interface ClienteItem {
    id: number;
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
                                <FileSpreadsheet className="h-4 w-4 text-blue-700" />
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
                                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-600 space-y-2">
                                    <p className="font-semibold text-slate-900">Paso 1: Descarga la plantilla oficial</p>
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
                                            onChange={(e) => importForm.setData('archivo', e.target.files?.[0] ?? null)}
                                            required
                                        />
                                    </div>
                                    <DialogFooter>
                                        <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                                            Cancelar
                                        </Button>
                                        <Button type="submit" variant="accent" disabled={importForm.processing || !importForm.data.archivo}>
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
                                    Registra un cliente para gestionar sus deudas, suscripciones y portal.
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
                                        <Label htmlFor="create-tel">Teléfono</Label>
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
            <Head title="Clientes 360°" />

            <div className="space-y-4">
                {importSummary && (
                    <Card className="border-blue-200 bg-blue-50/50">
                        <CardContent className="space-y-1.5 p-4 text-xs">
                            <p className="font-semibold text-slate-900">Resultado de la carga masiva de clientes</p>
                            <p className="text-slate-700 tabular-nums">
                                Nuevos: {importSummary.creados ?? 0} · Actualizados: {importSummary.actualizados ?? 0} ·
                                Alias agregados: {importSummary.aliases_creados ?? 0}
                            </p>
                        </CardContent>
                    </Card>
                )}

                <div className="relative max-w-md">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre, DNI o alias..."
                        className="h-9 bg-white pl-9 text-xs"
                    />
                </div>

                <Card className="overflow-hidden border-slate-200 bg-white">
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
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
                                    <TableRow>
                                        <TableCell colSpan={7} className="py-10 text-center text-slate-500">
                                            No se encontraron clientes.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    clienteRows.map((cliente) => (
                                        <TableRow key={cliente.id}>
                                            <TableCell>
                                                <div className="flex items-center gap-2">
                                                    <Link
                                                        href={`/clientes/${cliente.id}`}
                                                        className="font-semibold text-slate-900 hover:text-blue-700"
                                                    >
                                                        {cliente.nombre_completo}
                                                    </Link>
                                                    {!cliente.activo && <Badge variant="outline">Inactivo</Badge>}
                                                </div>
                                                <p className="text-xs text-slate-500 tabular-nums">
                                                    {cliente.documento ? `DNI ${cliente.documento}` : 'Sin documento'}
                                                    {cliente.telefono ? ` · ${cliente.telefono}` : ''}
                                                </p>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {cliente.aliases.length === 0 ? (
                                                        <span className="text-xs text-slate-400">Sin alias</span>
                                                    ) : (
                                                        cliente.aliases.slice(0, 2).map((alias) => (
                                                            <Badge key={alias.id} variant="accent">
                                                                {alias.alias_normalizado}
                                                            </Badge>
                                                        ))
                                                    )}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-slate-600">
                                                {cliente.suscripciones_activas_count > 0 ? (
                                                    <Badge variant="outline">
                                                        {cliente.suscripciones_activas_count} activos
                                                    </Badge>
                                                ) : (
                                                    <span className="text-slate-400">Ninguno</span>
                                                )}
                                            </TableCell>
                                            <TableCell className="text-right text-xs font-semibold tabular-nums text-blue-700">
                                                {formatSoles(cliente.saldo_favor_cents)}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums text-slate-900">
                                                {formatSoles(cliente.pendientes_cents)}
                                            </TableCell>
                                            <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                                                {formatSoles(cliente.pagadas_cents)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Button asChild size="sm" variant="outline">
                                                        <Link href={`/clientes/${cliente.id}`}>
                                                            <Eye className="h-3.5 w-3.5 text-blue-700" />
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
                                                                <Copy className="h-3.5 w-3.5 text-slate-500" />
                                                            </Button>
                                                            <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                                                                <a
                                                                    href={cliente.portal_url}
                                                                    target="_blank"
                                                                    rel="noreferrer"
                                                                    aria-label="Abrir portal"
                                                                >
                                                                    <ExternalLink className="h-3.5 w-3.5 text-blue-700" />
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
                                                        <Power className="h-3.5 w-3.5 text-slate-500" />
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

                <PaginationBar paginated={clientes} />
            </div>
        </AppLayout>
    );
}

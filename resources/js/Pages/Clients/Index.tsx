import { Head, Link, router, useForm, usePage } from '@inertiajs/react';
import {
    Copy,
    Download,
    ExternalLink,
    Eye,
    FileSpreadsheet,
    LayoutGrid,
    Power,
    Search,
    Table as TableIcon,
    Upload,
    UserPlus,
    Users,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import AppLayout from '@/Layouts/AppLayout';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FileDropzone } from '@/components/FileDropzone';
import { FieldError, FormField, errorRing, useClientValidation } from '@/components/FormField';
import { PaginationBar } from '@/components/PaginationBar';
import { v } from '@/lib/validation';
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
    raw_alias: string;
    normalized_alias: string;
    source: string;
}

interface DebtSummary {
    id: string;
    concept: string;
    amount_cents: number;
    pending_balance_cents?: number;
    due_date: string;
    status: string;
}

interface SubscriptionSummary {
    id: string;
    plan_name: string;
    billing_cycle: string;
    amount_cents: number;
    status: string;
    next_due_date: string;
}

interface ClientItem {
    id: string;
    full_name: string;
    document_number: string | null;
    phone: string | null;
    notes: string | null;
    is_active: boolean;
    credit_balance_cents: number;
    portal_url: string | null;
    active_subscriptions_count: number;
    aliases: AliasItem[];
    pending_count: number;
    overdue_count?: number;
    scoring?: 'punctual' | 'regular' | 'high_risk';
    pending_cents: number;
    paid_count: number;
    paid_cents: number;
    debts: DebtSummary[];
    subscriptions: SubscriptionSummary[];
}

interface ClientsProps {
    clients: PaginatedData<ClientItem>;
    filters: {
        q: string;
    };
}

function getInitials(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'CL';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`;
}

export default function ClientsIndex({ clients, filters }: ClientsProps) {
    const { props } = usePage<SharedProps>();
    const importSummary = props.flash?.import_summary?.type === 'clients' ? props.flash.import_summary : null;
    const clientRows = clients.data;

    const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
    const [search, setSearch] = useState(filters.q);
    const [createOpen, setCreateOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const selection = useTableSelection(clientRows.map((c) => c.id));

    const createForm = useForm({
        full_name: '',
        document_number: '',
        phone: '',
        notes: '',
    });

    const importForm = useForm<{ file: File | null }>({
        file: null,
    });

    const createValidation = useClientValidation<typeof createForm.data>({
        full_name: [v.required('Ingresa el nombre completo del cliente.'), v.minLength(3)],
        document_number: [v.dniOrRuc()],
        phone: [v.phone()],
    });

    const importValidation = useClientValidation<typeof importForm.data>({
        file: [v.required('Selecciona un archivo Excel o CSV para importar.')],
    });

    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== filters.q) {
                router.get('/clients', { q: search }, { preserveState: true, replace: true });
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
        if (!createValidation.validate(createForm.data)) return;
        createForm.post('/clients', {
            onSuccess: () => {
                createForm.reset();
                createValidation.clear();
                setCreateOpen(false);
            },
        });
    };

    const handleImport = (event: FormEvent) => {
        event.preventDefault();
        if (!importValidation.validate(importForm.data)) return;
        importForm.post('/clients/import', {
            forceFormData: true,
            onSuccess: () => {
                importForm.reset();
                importValidation.clear();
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
                            <form onSubmit={handleImport} noValidate>
                                <DialogBody>
                                    <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-3.5 text-xs">
                                        <div>
                                            <p className="font-semibold text-zinc-900">Paso 1: Plantilla oficial</p>
                                            <p className="text-[11px] text-zinc-500">
                                                Usa las columnas exactas para evitar errores.
                                            </p>
                                        </div>
                                        <Button asChild size="sm" variant="outline">
                                            <a href="/clients/template">
                                                <Download className="h-3.5 w-3.5" />
                                                Descargar (.xlsx)
                                            </a>
                                        </Button>
                                    </div>
                                    <FormField
                                        label="Paso 2: Sube tu archivo"
                                        htmlFor="clients-file"
                                        required
                                        error={importValidation.getError('file', importForm.errors)}
                                    >
                                        <FileDropzone
                                            id="clients-file"
                                            file={importForm.data.file}
                                            onChange={(file) => {
                                                importForm.setData('file', file);
                                                importValidation.validateField('file', file);
                                            }}
                                        />
                                    </FormField>
                                </DialogBody>
                                <DialogFooter hint="Soporta .xlsx, .xls y .csv">
                                    <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={importForm.processing}>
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
                            <form onSubmit={handleCreate} noValidate>
                                <DialogBody>
                                    <FormField
                                        label="Nombre completo"
                                        htmlFor="create-name"
                                        required
                                        error={createValidation.getError('full_name', createForm.errors)}
                                    >
                                        <Input
                                            id="create-name"
                                            placeholder="Ej. María Fernanda Torres"
                                            className={errorRing(createValidation.getError('full_name', createForm.errors))}
                                            value={createForm.data.full_name}
                                            onChange={(e) => {
                                                createForm.setData('full_name', e.target.value);
                                                createValidation.validateField('full_name', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <FormField
                                            label="DNI o RUC"
                                            htmlFor="create-doc"
                                            error={createValidation.getError('document_number', createForm.errors)}
                                        >
                                            <Input
                                                id="create-doc"
                                                placeholder="72114589"
                                                className={errorRing(createValidation.getError('document_number', createForm.errors))}
                                                value={createForm.data.document_number}
                                                onChange={(e) => {
                                                    createForm.setData('document_number', e.target.value);
                                                    createValidation.validateField('document_number', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Teléfono"
                                            htmlFor="create-phone"
                                            error={createValidation.getError('phone', createForm.errors)}
                                        >
                                            <Input
                                                id="create-phone"
                                                placeholder="987654321"
                                                className={errorRing(createValidation.getError('phone', createForm.errors))}
                                                value={createForm.data.phone}
                                                onChange={(e) => {
                                                    createForm.setData('phone', e.target.value);
                                                    createValidation.validateField('phone', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <FormField
                                        label="Notas internas"
                                        htmlFor="create-notes"
                                        error={createForm.errors.notes}
                                    >
                                        <Textarea
                                            id="create-notes"
                                            rows={3}
                                            placeholder="Referencia, dirección o correo opcional..."
                                            value={createForm.data.notes}
                                            onChange={(e) => createForm.setData('notes', e.target.value)}
                                        />
                                    </FormField>
                                    <FieldError message={undefined} />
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
                                Nuevos: {importSummary.created ?? 0} · Actualizados: {importSummary.updated ?? 0} ·
                                Alias agregados: {importSummary.aliases_created ?? 0}
                            </p>
                        </CardContent>
                    </Card>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white px-4 py-3">
                    <div className="relative w-full sm:max-w-sm">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                        <Input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar por nombre, DNI o alias..."
                            className="h-9 pl-9 text-xs"
                        />
                    </div>
                    <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-1">
                        <button
                            type="button"
                            onClick={() => setViewMode('cards')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                viewMode === 'cards'
                                    ? 'bg-zinc-900 text-white shadow-xs'
                                    : 'text-zinc-600 hover:text-zinc-900'
                            }`}
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                            Tarjetas 360°
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('table')}
                            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                viewMode === 'table'
                                    ? 'bg-zinc-900 text-white shadow-xs'
                                    : 'text-zinc-600 hover:text-zinc-900'
                            }`}
                        >
                            <TableIcon className="h-3.5 w-3.5" />
                            Tabla
                        </button>
                    </div>
                </div>

                {viewMode === 'cards' ? (
                    <div className="space-y-4">
                        {clientRows.length === 0 ? (
                            <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center">
                                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                                    <Users className="h-6 w-6" />
                                </div>
                                <p className="mt-3 text-sm font-semibold text-zinc-900">
                                    No se encontraron clientes
                                </p>
                                <p className="mt-1 text-xs text-zinc-500">
                                    Ajusta la búsqueda o registra un nuevo cliente para empezar.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                                {clientRows.map((client) => {
                                    const totalHistory = client.paid_cents + client.pending_cents;
                                    const pctPaid =
                                        totalHistory > 0
                                            ? Math.min(100, Math.round((client.paid_cents / totalHistory) * 100))
                                            : 100;
                                    return (
                                        <Card
                                            key={client.id}
                                            className="flex flex-col justify-between border-zinc-200 bg-white transition-colors hover:border-zinc-300"
                                        >
                                            <CardContent className="space-y-4 p-4">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-xs font-semibold text-white">
                                                            {getInitials(client.full_name)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <Link
                                                                href={`/clients/${client.id}`}
                                                                className="block truncate text-sm font-semibold text-zinc-900 hover:underline"
                                                            >
                                                                {client.full_name}
                                                            </Link>
                                                            <p className="truncate text-xs text-zinc-500 tabular-nums">
                                                                {client.document_number ? `DNI ${client.document_number}` : 'Sin documento'}
                                                                {client.phone ? ` · ${client.phone}` : ''}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="flex shrink-0 flex-col items-end gap-1">
                                                        {client.scoring === 'high_risk' ? (
                                                            <Badge variant="destructive">Riesgo alto</Badge>
                                                        ) : client.scoring === 'regular' ? (
                                                            <Badge variant="warning">Regular</Badge>
                                                        ) : (
                                                            <Badge variant="success">Puntual</Badge>
                                                        )}
                                                        {!client.is_active && <Badge variant="outline">Inactivo</Badge>}
                                                    </div>
                                                </div>

                                                <div className="flex flex-wrap items-center gap-1.5">
                                                    {client.active_subscriptions_count > 0 && (
                                                        <Badge variant="outline">
                                                            {client.active_subscriptions_count} planes activos
                                                        </Badge>
                                                    )}
                                                    {client.aliases.slice(0, 2).map((alias) => (
                                                        <Badge key={alias.id} variant="accent">
                                                            {alias.normalized_alias}
                                                        </Badge>
                                                    ))}
                                                    {client.credit_balance_cents > 0 && (
                                                        <Badge variant="success">
                                                            A favor {formatSoles(client.credit_balance_cents)}
                                                        </Badge>
                                                    )}
                                                </div>

                                                <div className="space-y-1.5 rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="text-zinc-500">Pendiente</span>
                                                        <span className="font-bold tabular-nums text-zinc-900">
                                                            {formatSoles(client.pending_cents)}
                                                        </span>
                                                    </div>
                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                                                        <div
                                                            className="h-full rounded-full bg-emerald-600 transition-all"
                                                            style={{ width: `${pctPaid}%` }}
                                                        />
                                                    </div>
                                                    <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums">
                                                        <span>Cobrado: {formatSoles(client.paid_cents)}</span>
                                                        <span>{pctPaid}% al día</span>
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 pt-3">
                                                    <Button asChild size="sm" variant="accent" className="flex-1">
                                                        <Link href={`/clients/${client.id}`}>
                                                            <Eye className="h-3.5 w-3.5" />
                                                            Ver ficha 360°
                                                        </Link>
                                                    </Button>
                                                    <div className="flex items-center gap-1">
                                                        {client.portal_url && (
                                                            <>
                                                                <Button
                                                                    type="button"
                                                                    size="icon"
                                                                    variant="outline"
                                                                    className="h-8 w-8"
                                                                    onClick={() => copyPortalLink(client.portal_url!)}
                                                                    aria-label="Copiar enlace del portal"
                                                                >
                                                                    <Copy className="h-3.5 w-3.5 text-zinc-600" />
                                                                </Button>
                                                                <Button
                                                                    asChild
                                                                    size="icon"
                                                                    variant="outline"
                                                                    className="h-8 w-8"
                                                                >
                                                                    <a
                                                                        href={client.portal_url}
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
                                                                router.patch(
                                                                    `/clients/${client.id}/toggle`,
                                                                    {},
                                                                    { preserveScroll: true }
                                                                )
                                                            }
                                                            aria-label={client.is_active ? 'Desactivar cliente' : 'Activar cliente'}
                                                        >
                                                            <Power className="h-3.5 w-3.5 text-zinc-500" />
                                                        </Button>
                                                    </div>
                                                </div>
                                            </CardContent>
                                        </Card>
                                    );
                                })}
                            </div>
                        )}
                        <PaginationBar paginated={clients} itemLabel="clientes" />
                    </div>
                ) : (
                    <DataTableShell
                        selectedCount={selection.selectedIds.length}
                        onClearSelection={selection.clearSelection}
                        paginated={clients}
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
                                {clientRows.length === 0 ? (
                                    <TableEmptyRow
                                        colSpan={9}
                                        icon={<Users className="h-7 w-7" />}
                                        title="No se encontraron clientes"
                                        description="Ajusta la búsqueda o registra un nuevo cliente para empezar."
                                    />
                                ) : (
                                    clientRows.map((client, index) => {
                                        const checked = selection.selectedIds.includes(client.id);
                                        return (
                                            <TableRow key={client.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                                <TableCell>
                                                    <Checkbox
                                                        checked={checked}
                                                        onCheckedChange={() => selection.toggleRow(client.id)}
                                                        aria-label={`Seleccionar cliente ${client.full_name}`}
                                                    />
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-400">
                                                    {getRowNumber(index, clients.from)}
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex items-center gap-2">
                                                        <Link
                                                            href={`/clients/${client.id}`}
                                                            className="font-semibold text-zinc-900 hover:underline"
                                                        >
                                                            {client.full_name}
                                                        </Link>
                                                        {client.scoring === 'high_risk' ? (
                                                            <Badge variant="destructive">Riesgo alto</Badge>
                                                        ) : client.scoring === 'regular' ? (
                                                            <Badge variant="warning">Regular</Badge>
                                                        ) : (
                                                            <Badge variant="success">Puntual</Badge>
                                                        )}
                                                        {!client.is_active && <Badge variant="outline">Inactivo</Badge>}
                                                    </div>
                                                    <p className="text-xs text-zinc-500 tabular-nums">
                                                        {client.document_number ? `DNI ${client.document_number}` : 'Sin documento'}
                                                        {client.phone ? ` · ${client.phone}` : ''}
                                                    </p>
                                                </TableCell>
                                                <TableCell>
                                                    <div className="flex flex-wrap gap-1">
                                                        {client.aliases.length === 0 ? (
                                                            <span className="text-xs text-zinc-400">Sin alias</span>
                                                        ) : (
                                                            client.aliases.slice(0, 2).map((alias) => (
                                                                <Badge key={alias.id} variant="accent">
                                                                    {alias.normalized_alias}
                                                                </Badge>
                                                            ))
                                                        )}
                                                    </div>
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-600">
                                                    {client.active_subscriptions_count > 0 ? (
                                                        <Badge variant="outline">
                                                            {client.active_subscriptions_count} activos
                                                        </Badge>
                                                    ) : (
                                                        <span className="text-zinc-400">Ninguno</span>
                                                    )}
                                                </TableCell>
                                                <TableCell className="text-right text-xs font-semibold tabular-nums text-zinc-700">
                                                    {formatSoles(client.credit_balance_cents)}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-zinc-900">
                                                    {formatSoles(client.pending_cents)}
                                                </TableCell>
                                                <TableCell className="text-right font-semibold tabular-nums text-emerald-700">
                                                    {formatSoles(client.paid_cents)}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex items-center justify-end gap-1">
                                                        <Button asChild size="sm" variant="outline">
                                                            <Link href={`/clients/${client.id}`}>
                                                                <Eye className="h-3.5 w-3.5 text-zinc-700" />
                                                                Ficha
                                                            </Link>
                                                        </Button>
                                                        {client.portal_url && (
                                                            <>
                                                                <Button
                                                                    type="button"
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    className="h-8 w-8"
                                                                    onClick={() => copyPortalLink(client.portal_url!)}
                                                                    aria-label="Copiar enlace del portal"
                                                                >
                                                                    <Copy className="h-3.5 w-3.5 text-zinc-500" />
                                                                </Button>
                                                                <Button asChild size="icon" variant="ghost" className="h-8 w-8">
                                                                    <a
                                                                        href={client.portal_url}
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
                                                                router.patch(`/clients/${client.id}/toggle`, {}, { preserveScroll: true })
                                                            }
                                                            aria-label={client.is_active ? 'Desactivar cliente' : 'Activar cliente'}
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
                )}
            </div>
        </AppLayout>
    );
}

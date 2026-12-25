import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Building2, LayoutGrid, Plus, Power, Search, Smartphone, Table as TableIcon, Users } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import type { SharedProps } from '@/types';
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

interface CompanyTenant {
    id: string;
    name: string;
    slug: string;
    tax_id: string | null;
    saas_plan: string;
    client_limit: number;
    device_limit: number;
    is_active: boolean;
    users_count: number;
    clients_count: number;
    devices_count: number;
}

export default function SuperadminIndex({ companies }: { companies: CompanyTenant[] }) {
    const { props } = usePage<SharedProps>();
    const currentCompanyId = props.auth.user?.company_id ?? null;
    const [viewMode, setViewMode] = useState<'tarjetas' | 'tabla'>('tarjetas');
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const filteredCompanies = useMemo(() => {
        const term = search.trim().toLowerCase();
        return companies.filter((c) => {
            if (statusFilter === 'active' && !c.is_active) return false;
            if (statusFilter === 'suspended' && c.is_active) return false;
            if (!term) return true;
            return (
                c.name.toLowerCase().includes(term) ||
                c.slug.toLowerCase().includes(term) ||
                (c.tax_id ?? '').toLowerCase().includes(term)
            );
        });
    }, [companies, search, statusFilter]);

    const selection = useTableSelection(filteredCompanies.map((c) => c.id));

    const form = useForm({
        name: '',
        tax_id: '',
        saas_plan: 'professional',
        client_limit: '10000',
        device_limit: '10',
        admin_name: '',
        admin_email: '',
        admin_password: '',
    });

    const validation = useClientValidation<typeof form.data>({
        name: [v.required('Ingresa la razón social o nombre.'), v.minLength(3)],
        tax_id: [v.dniOrRuc()],
        client_limit: [v.required('Indica el límite de clientes.'), v.integerRange(10, 1000000)],
        device_limit: [v.required('Indica el límite de dispositivos.'), v.integerRange(1, 500)],
        admin_name: [v.required('Ingresa el nombre del administrador.'), v.minLength(3)],
        admin_email: [v.required('Ingresa el correo del administrador.'), v.email()],
        admin_password: [v.required('Ingresa la contraseña inicial.'), v.minLength(8)],
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        form.post('/superadmin/companies', {
            onSuccess: () => {
                form.reset('name', 'tax_id', 'admin_name', 'admin_email', 'admin_password');
                validation.clear();
                setOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Consola Superadmin SaaS"
            subtitle="Gestión multiempresa, planes comerciales, cuotas y suspensión de tenants"
            actions={
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger asChild>
                        <Button variant="accent" size="sm">
                            <Plus className="h-4 w-4" />
                            Nueva empresa cliente
                        </Button>
                    </DialogTrigger>
                    <DialogContent size="lg">
                        <DialogHeader
                            icon={<Building2 className="h-4 w-4" />}
                            badge="Tenant SaaS"
                        >
                            <DialogTitle>Alta de nueva empresa en Kobra</DialogTitle>
                            <DialogDescription>
                                Crea el tenant aislado con sus cuotas y usuario administrador inicial.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleSubmit} noValidate>
                            <DialogBody>
                                <div className="space-y-3 rounded-xl border border-zinc-100 bg-zinc-50/60 p-4">
                                    <p className="text-xs font-semibold text-zinc-800">Datos de la empresa</p>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Razón social / Nombre"
                                            required
                                            error={validation.getError('name', form.errors)}
                                        >
                                            <Input
                                                className={`bg-white ${errorRing(validation.getError('name', form.errors))}`}
                                                value={form.data.name}
                                                onChange={(e) => {
                                                    form.setData('name', e.target.value);
                                                    validation.validateField('name', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="RUC (opcional)"
                                            error={validation.getError('tax_id', form.errors)}
                                        >
                                            <Input
                                                className={`bg-white ${errorRing(validation.getError('tax_id', form.errors))}`}
                                                value={form.data.tax_id}
                                                onChange={(e) => {
                                                    form.setData('tax_id', e.target.value);
                                                    validation.validateField('tax_id', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-3">
                                        <FormField label="Plan">
                                            <Select
                                                value={form.data.saas_plan}
                                                onValueChange={(v) => form.setData('saas_plan', v)}
                                            >
                                                <SelectTrigger className="bg-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="basic">Básico</SelectItem>
                                                    <SelectItem value="professional">Profesional</SelectItem>
                                                    <SelectItem value="enterprise">Empresarial</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField
                                            label="Límite clientes"
                                            required
                                            error={validation.getError('client_limit', form.errors)}
                                        >
                                            <Input
                                                type="number"
                                                className={`bg-white ${errorRing(validation.getError('client_limit', form.errors))}`}
                                                value={form.data.client_limit}
                                                onChange={(e) => {
                                                    form.setData('client_limit', e.target.value);
                                                    validation.validateField('client_limit', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Límite disp."
                                            required
                                            error={validation.getError('device_limit', form.errors)}
                                        >
                                            <Input
                                                type="number"
                                                className={`bg-white ${errorRing(validation.getError('device_limit', form.errors))}`}
                                                value={form.data.device_limit}
                                                onChange={(e) => {
                                                    form.setData('device_limit', e.target.value);
                                                    validation.validateField('device_limit', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                </div>
                                <div className="space-y-3 rounded-xl border border-zinc-100 bg-zinc-50/60 p-4">
                                    <p className="text-xs font-semibold text-zinc-800">Administrador inicial</p>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <FormField
                                            label="Nombre completo"
                                            required
                                            error={validation.getError('admin_name', form.errors)}
                                        >
                                            <Input
                                                className={`bg-white ${errorRing(validation.getError('admin_name', form.errors))}`}
                                                placeholder="Nombre completo"
                                                value={form.data.admin_name}
                                                onChange={(e) => {
                                                    form.setData('admin_name', e.target.value);
                                                    validation.validateField('admin_name', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Correo electrónico"
                                            required
                                            error={validation.getError('admin_email', form.errors)}
                                        >
                                            <Input
                                                type="email"
                                                className={`bg-white ${errorRing(validation.getError('admin_email', form.errors))}`}
                                                placeholder="admin@empresa.pe"
                                                value={form.data.admin_email}
                                                onChange={(e) => {
                                                    form.setData('admin_email', e.target.value);
                                                    validation.validateField('admin_email', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <FormField
                                        label="Contraseña inicial"
                                        required
                                        error={validation.getError('admin_password', form.errors)}
                                    >
                                        <Input
                                            type="password"
                                            className={`bg-white ${errorRing(validation.getError('admin_password', form.errors))}`}
                                            placeholder="Mínimo 8 caracteres"
                                            value={form.data.admin_password}
                                            onChange={(e) => {
                                                form.setData('admin_password', e.target.value);
                                                validation.validateField('admin_password', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                </div>
                            </DialogBody>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="accent" disabled={form.processing}>
                                    Crear empresa
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            }
        >
            <Head title="Kobra · Superadmin SaaS" />

            <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-white p-3.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { value: 'all', label: 'Todas', count: companies.length },
                            { value: 'active', label: 'Activas', count: companies.filter((c) => c.is_active).length },
                            {
                                value: 'suspended',
                                label: 'Suspendidas',
                                count: companies.filter((c) => !c.is_active).length,
                            },
                        ].map((opt) => (
                            <button
                                key={opt.value}
                                type="button"
                                onClick={() => setStatusFilter(opt.value)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                    statusFilter === opt.value
                                        ? 'bg-zinc-900 text-white'
                                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-900'
                                }`}
                            >
                                <span>{opt.label}</span>
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                                        statusFilter === opt.value
                                            ? 'bg-white/20 text-white'
                                            : 'bg-white text-zinc-600'
                                    }`}
                                >
                                    {opt.count}
                                </span>
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="relative w-full sm:w-56">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                            <Input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Buscar por empresa, slug o RUC..."
                                className="h-8 pl-8 text-xs"
                            />
                        </div>
                        <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 p-0.5">
                            <button
                                type="button"
                                onClick={() => setViewMode('tarjetas')}
                                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                    viewMode === 'tarjetas'
                                        ? 'bg-zinc-900 text-white shadow-xs'
                                        : 'text-zinc-600 hover:text-zinc-900'
                                }`}
                            >
                                <LayoutGrid className="h-3.5 w-3.5" />
                                Tarjetas
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('tabla')}
                                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                                    viewMode === 'tabla'
                                        ? 'bg-zinc-900 text-white shadow-xs'
                                        : 'text-zinc-600 hover:text-zinc-900'
                                }`}
                            >
                                <TableIcon className="h-3.5 w-3.5" />
                                Tabla
                            </button>
                        </div>
                    </div>
                </div>

                {viewMode === 'tarjetas' ? (
                    filteredCompanies.length === 0 ? (
                        <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-white px-6 py-14 text-center">
                            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-zinc-100 text-zinc-400">
                                <Building2 className="h-6 w-6" />
                            </div>
                            <p className="mt-3 text-sm font-semibold text-zinc-900">No se encontraron empresas</p>
                            <p className="mt-1 text-xs text-zinc-500">
                                Ajusta el filtro o da de alta una nueva empresa cliente.
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {filteredCompanies.map((c) => {
                                const pctClients =
                                    c.client_limit > 0
                                        ? Math.min(100, Math.round((c.clients_count / c.client_limit) * 100))
                                        : 0;
                                const pctDevices =
                                    c.device_limit > 0
                                        ? Math.min(100, Math.round((c.devices_count / c.device_limit) * 100))
                                        : 0;
                                const barColor = (pct: number) =>
                                    pct >= 90 ? 'bg-red-600' : pct >= 75 ? 'bg-amber-500' : 'bg-zinc-900';

                                return (
                                    <Card
                                        key={c.id}
                                        className="border-zinc-200 bg-white transition-colors hover:border-zinc-300"
                                    >
                                        <CardContent className="space-y-4 p-4">
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-3">
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-100 text-zinc-700">
                                                        <Building2 className="h-5 w-5" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-semibold text-zinc-900">
                                                            {c.name}
                                                        </p>
                                                        <p className="truncate text-xs text-zinc-500">
                                                            {c.slug}
                                                            {c.tax_id ? ` · RUC ${c.tax_id}` : ''}
                                                        </p>
                                                    </div>
                                                </div>
                                                <Badge variant={c.is_active ? 'success' : 'destructive'}>
                                                    {c.is_active ? 'Activa' : 'Suspendida'}
                                                </Badge>
                                            </div>

                                            <div className="flex items-center justify-between text-xs">
                                                <Badge variant="accent">Plan {c.saas_plan}</Badge>
                                                <span className="inline-flex items-center gap-1 text-zinc-500 tabular-nums">
                                                    <Users className="h-3.5 w-3.5" />
                                                    {c.users_count} usuarios
                                                </span>
                                            </div>

                                            <div className="space-y-2.5 rounded-lg border border-zinc-100 bg-zinc-50/70 p-3">
                                                <div className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="text-zinc-600">Clientes</span>
                                                        <span className="font-semibold tabular-nums text-zinc-900">
                                                            {c.clients_count} / {c.client_limit}
                                                        </span>
                                                    </div>
                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                                                        <div
                                                            className={`h-full rounded-full ${barColor(pctClients)}`}
                                                            style={{ width: `${pctClients}%` }}
                                                        />
                                                    </div>
                                                </div>
                                                <div className="space-y-1">
                                                    <div className="flex items-center justify-between text-xs">
                                                        <span className="inline-flex items-center gap-1 text-zinc-600">
                                                            <Smartphone className="h-3 w-3" />
                                                            Dispositivos
                                                        </span>
                                                        <span className="font-semibold tabular-nums text-zinc-900">
                                                            {c.devices_count} / {c.device_limit}
                                                        </span>
                                                    </div>
                                                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                                                        <div
                                                            className={`h-full rounded-full ${barColor(pctDevices)}`}
                                                            style={{ width: `${pctDevices}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-end border-t border-zinc-100 pt-3">
                                                {c.id === currentCompanyId ? (
                                                    <Badge variant="outline">Empresa actual</Badge>
                                                ) : (
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            router.patch(
                                                                `/superadmin/companies/${c.id}/toggle`,
                                                                {},
                                                                { preserveScroll: true }
                                                            )
                                                        }
                                                    >
                                                        <Power className="h-3.5 w-3.5" />
                                                        {c.is_active ? 'Suspender empresa' : 'Reactivar empresa'}
                                                    </Button>
                                                )}
                                            </div>
                                        </CardContent>
                                    </Card>
                                );
                            })}
                        </div>
                    )
                ) : (
                <DataTableShell
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    totalCount={filteredCompanies.length}
                    itemLabel="empresas"
                >
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-10">
                                <Checkbox
                                    checked={selection.allChecked}
                                    onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                    aria-label="Seleccionar todas las empresas"
                                />
                            </TableHead>
                            <TableHead className="w-12">#</TableHead>
                            <TableHead>Empresa</TableHead>
                            <TableHead>Plan SaaS</TableHead>
                            <TableHead className="text-right">Clientes</TableHead>
                            <TableHead className="text-right">Dispositivos</TableHead>
                            <TableHead className="text-right">Usuarios</TableHead>
                            <TableHead>Estado</TableHead>
                            <TableHead className="text-right">Acciones</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {filteredCompanies.length === 0 ? (
                            <TableEmptyRow
                                colSpan={9}
                                icon={<Building2 className="h-7 w-7" />}
                                title="No se encontraron empresas"
                                description="Ajusta el filtro o da de alta una nueva empresa cliente."
                            />
                        ) : (
                            filteredCompanies.map((c, index) => {
                                const checked = selection.selectedIds.includes(c.id);
                                return (
                                <TableRow key={c.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                    <TableCell>
                                        <Checkbox
                                            checked={checked}
                                            onCheckedChange={() => selection.toggleRow(c.id)}
                                            aria-label={`Seleccionar empresa ${c.name}`}
                                        />
                                    </TableCell>
                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                        {getRowNumber(index)}
                                    </TableCell>
                                    <TableCell>
                                        <p className="flex items-center gap-2 font-semibold text-zinc-900">
                                            <Building2 className="h-3.5 w-3.5 text-zinc-600" />
                                            {c.name}
                                        </p>
                                        <p className="text-xs text-zinc-500">
                                            {c.slug}{c.tax_id ? ` · RUC ${c.tax_id}` : ''}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="accent">{c.saas_plan}</Badge>
                                    </TableCell>
                                    <TableCell className="text-right text-xs tabular-nums">
                                        {c.clients_count} / {c.client_limit}
                                    </TableCell>
                                    <TableCell className="text-right text-xs tabular-nums">
                                        {c.devices_count} / {c.device_limit}
                                    </TableCell>
                                    <TableCell className="text-right text-xs tabular-nums">
                                        {c.users_count}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant={c.is_active ? 'success' : 'destructive'}>
                                            {c.is_active ? 'Activa' : 'Suspendida'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {c.id === currentCompanyId ? (
                                            <Badge variant="outline">Empresa actual</Badge>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() =>
                                                    router.patch(`/superadmin/companies/${c.id}/toggle`, {}, { preserveScroll: true })
                                                }
                                            >
                                                <Power className="h-3.5 w-3.5" />
                                                {c.is_active ? 'Suspender' : 'Reactivar'}
                                            </Button>
                                        )}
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

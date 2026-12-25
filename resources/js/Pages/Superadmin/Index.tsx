import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Building2, Plus, Power } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

interface EmpresaTenant {
    id: string;
    nombre: string;
    slug: string;
    ruc: string | null;
    plan_saas: string;
    limite_clientes: number;
    limite_dispositivos: number;
    activo: boolean;
    users_count: number;
    clientes_count: number;
    dispositivos_count: number;
}

export default function SuperadminIndex({ empresas }: { empresas: EmpresaTenant[] }) {
    const { props } = usePage<SharedProps>();
    const currentEmpresaId = props.auth.user?.empresa_id ?? null;
    const [open, setOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [estadoFilter, setEstadoFilter] = useState('todas');

    const filteredEmpresas = useMemo(() => {
        const term = search.trim().toLowerCase();
        return empresas.filter((e) => {
            if (estadoFilter === 'activas' && !e.activo) return false;
            if (estadoFilter === 'suspendidas' && e.activo) return false;
            if (!term) return true;
            return (
                e.nombre.toLowerCase().includes(term) ||
                e.slug.toLowerCase().includes(term) ||
                (e.ruc ?? '').toLowerCase().includes(term)
            );
        });
    }, [empresas, search, estadoFilter]);

    const selection = useTableSelection(filteredEmpresas.map((e) => e.id));

    const form = useForm({
        nombre: '',
        ruc: '',
        plan_saas: 'profesional',
        limite_clientes: '10000',
        limite_dispositivos: '10',
        admin_name: '',
        admin_email: '',
        admin_password: '',
    });

    const validation = useClientValidation<typeof form.data>({
        nombre: [v.required('Ingresa la razón social o nombre.'), v.minLength(3)],
        ruc: [v.dniOrRuc()],
        limite_clientes: [v.required('Indica el límite de clientes.'), v.integerRange(10, 1000000)],
        limite_dispositivos: [v.required('Indica el límite de dispositivos.'), v.integerRange(1, 500)],
        admin_name: [v.required('Ingresa el nombre del administrador.'), v.minLength(3)],
        admin_email: [v.required('Ingresa el correo del administrador.'), v.email()],
        admin_password: [v.required('Ingresa la contraseña inicial.'), v.minLength(8)],
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        form.post('/superadmin/empresas', {
            onSuccess: () => {
                form.reset('nombre', 'ruc', 'admin_name', 'admin_email', 'admin_password');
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
                                            error={validation.getError('nombre', form.errors)}
                                        >
                                            <Input
                                                className={`bg-white ${errorRing(validation.getError('nombre', form.errors))}`}
                                                value={form.data.nombre}
                                                onChange={(e) => {
                                                    form.setData('nombre', e.target.value);
                                                    validation.validateField('nombre', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="RUC (opcional)"
                                            error={validation.getError('ruc', form.errors)}
                                        >
                                            <Input
                                                className={`bg-white ${errorRing(validation.getError('ruc', form.errors))}`}
                                                value={form.data.ruc}
                                                onChange={(e) => {
                                                    form.setData('ruc', e.target.value);
                                                    validation.validateField('ruc', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-3">
                                        <FormField label="Plan">
                                            <Select
                                                value={form.data.plan_saas}
                                                onValueChange={(v) => form.setData('plan_saas', v)}
                                            >
                                                <SelectTrigger className="bg-white">
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="basico">Básico</SelectItem>
                                                    <SelectItem value="profesional">Profesional</SelectItem>
                                                    <SelectItem value="empresarial">Empresarial</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField
                                            label="Límite clientes"
                                            required
                                            error={validation.getError('limite_clientes', form.errors)}
                                        >
                                            <Input
                                                type="number"
                                                className={`bg-white ${errorRing(validation.getError('limite_clientes', form.errors))}`}
                                                value={form.data.limite_clientes}
                                                onChange={(e) => {
                                                    form.setData('limite_clientes', e.target.value);
                                                    validation.validateField('limite_clientes', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Límite disp."
                                            required
                                            error={validation.getError('limite_dispositivos', form.errors)}
                                        >
                                            <Input
                                                type="number"
                                                className={`bg-white ${errorRing(validation.getError('limite_dispositivos', form.errors))}`}
                                                value={form.data.limite_dispositivos}
                                                onChange={(e) => {
                                                    form.setData('limite_dispositivos', e.target.value);
                                                    validation.validateField('limite_dispositivos', e.target.value);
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

            <DataTableShell
                filterOptions={[
                    { value: 'todas', label: 'Todas', count: empresas.length },
                    { value: 'activas', label: 'Activas', count: empresas.filter((e) => e.activo).length },
                    {
                        value: 'suspendidas',
                        label: 'Suspendidas',
                        count: empresas.filter((e) => !e.activo).length,
                    },
                ]}
                activeFilter={estadoFilter}
                onFilterChange={setEstadoFilter}
                searchValue={search}
                onSearchChange={setSearch}
                searchPlaceholder="Buscar por empresa, slug o RUC..."
                selectedCount={selection.selectedIds.length}
                onClearSelection={selection.clearSelection}
                totalCount={filteredEmpresas.length}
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
                        {filteredEmpresas.length === 0 ? (
                            <TableEmptyRow
                                colSpan={9}
                                icon={<Building2 className="h-7 w-7" />}
                                title="No se encontraron empresas"
                                description="Ajusta el filtro o da de alta una nueva empresa cliente."
                            />
                        ) : (
                            filteredEmpresas.map((e, index) => {
                                const checked = selection.selectedIds.includes(e.id);
                                return (
                                <TableRow key={e.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                    <TableCell>
                                        <Checkbox
                                            checked={checked}
                                            onCheckedChange={() => selection.toggleRow(e.id)}
                                            aria-label={`Seleccionar empresa ${e.nombre}`}
                                        />
                                    </TableCell>
                                    <TableCell className="text-xs tabular-nums text-zinc-400">
                                        {getRowNumber(index)}
                                    </TableCell>
                                    <TableCell>
                                        <p className="flex items-center gap-2 font-semibold text-zinc-900">
                                            <Building2 className="h-3.5 w-3.5 text-zinc-600" />
                                            {e.nombre}
                                        </p>
                                        <p className="text-xs text-zinc-500">
                                            {e.slug}{e.ruc ? ` · RUC ${e.ruc}` : ''}
                                        </p>
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant="accent">{e.plan_saas}</Badge>
                                    </TableCell>
                                    <TableCell className="text-right text-xs tabular-nums">
                                        {e.clientes_count} / {e.limite_clientes}
                                    </TableCell>
                                    <TableCell className="text-right text-xs tabular-nums">
                                        {e.dispositivos_count} / {e.limite_dispositivos}
                                    </TableCell>
                                    <TableCell className="text-right text-xs tabular-nums">
                                        {e.users_count}
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant={e.activo ? 'success' : 'destructive'}>
                                            {e.activo ? 'Activa' : 'Suspendida'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {e.id === currentEmpresaId ? (
                                            <Badge variant="outline">Empresa actual</Badge>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() =>
                                                    router.patch(`/superadmin/empresas/${e.id}/toggle`, {}, { preserveScroll: true })
                                                }
                                            >
                                                <Power className="h-3.5 w-3.5" />
                                                {e.activo ? 'Suspender' : 'Reactivar'}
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
        </AppLayout>
    );
}

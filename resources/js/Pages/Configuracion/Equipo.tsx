import { Head, router, useForm } from '@inertiajs/react';
import { Building2, Plus, Shield, UserPlus } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConfigNavBar } from '@/components/ConfigNavBar';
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

interface UsuarioItem {
    id: string;
    name: string;
    email: string;
    rol: string;
    activo: boolean;
    sucursal_id: string | null;
    sucursal_nombre: string;
}

interface SucursalItem {
    id: string;
    nombre: string;
    codigo: string;
    direccion: string | null;
    activo: boolean;
    usuarios_count: number;
}

interface EquipoProps {
    usuarios: UsuarioItem[];
    sucursales: SucursalItem[];
    currentUserId: string;
}

export default function EquipoConfig({ usuarios, sucursales, currentUserId }: EquipoProps) {
    const [userOpen, setUserOpen] = useState(false);
    const [branchOpen, setBranchOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [estadoFilter, setEstadoFilter] = useState('todos');

    const filteredUsuarios = useMemo(() => {
        const term = search.trim().toLowerCase();
        return usuarios.filter((u) => {
            if (estadoFilter === 'activos' && !u.activo) return false;
            if (estadoFilter === 'inactivos' && u.activo) return false;
            if (!term) return true;
            return (
                u.name.toLowerCase().includes(term) ||
                u.email.toLowerCase().includes(term) ||
                u.rol.toLowerCase().includes(term) ||
                u.sucursal_nombre.toLowerCase().includes(term)
            );
        });
    }, [usuarios, search, estadoFilter]);

    const selection = useTableSelection(filteredUsuarios.map((u) => u.id));

    const userForm = useForm({
        name: '',
        email: '',
        password: '',
        rol: 'operador',
        sucursal_id: 'none',
    });

    const branchForm = useForm({
        nombre: '',
        codigo: '',
        direccion: '',
    });

    const userValidation = useClientValidation<typeof userForm.data>({
        name: [v.required('Ingresa el nombre completo.'), v.minLength(3)],
        email: [v.required('Ingresa el correo electrónico.'), v.email()],
        password: [v.required('Ingresa una contraseña temporal.'), v.minLength(8)],
    });

    const branchValidation = useClientValidation<typeof branchForm.data>({
        nombre: [v.required('Ingresa el nombre de la sucursal.'), v.minLength(3)],
        codigo: [v.required('Ingresa un código identificador.'), v.minLength(2)],
    });

    const handleCreateUser = (event: FormEvent) => {
        event.preventDefault();
        if (!userValidation.validate(userForm.data)) return;
        router.post(
            '/configuracion/equipo/usuarios',
            {
                ...userForm.data,
                sucursal_id: userForm.data.sucursal_id === 'none' ? null : userForm.data.sucursal_id,
            },
            {
                onSuccess: () => {
                    userForm.reset('name', 'email', 'password');
                    userValidation.clear();
                    setUserOpen(false);
                },
            }
        );
    };

    const handleCreateBranch = (event: FormEvent) => {
        event.preventDefault();
        if (!branchValidation.validate(branchForm.data)) return;
        branchForm.post('/configuracion/equipo/sucursales', {
            onSuccess: () => {
                branchForm.reset();
                branchValidation.clear();
                setBranchOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Equipo y sucursales"
            subtitle="Gestión de roles RBAC, operadores de cobranza y sedes operativas"
            actions={
                <div className="flex items-center gap-2">
                    <Dialog open={branchOpen} onOpenChange={setBranchOpen}>
                        <DialogTrigger asChild>
                            <Button variant="outline" size="sm">
                                <Building2 className="h-3.5 w-3.5" />
                                Nueva sucursal
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<Building2 className="h-4 w-4" />}
                                badge="Sede"
                            >
                                <DialogTitle>Registrar sucursal</DialogTitle>
                                <DialogDescription>
                                    Organiza tus operadores y puntos de cobro por sede.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateBranch} noValidate>
                                <DialogBody>
                                    <FormField
                                        label="Nombre"
                                        htmlFor="suc-nombre"
                                        required
                                        error={branchValidation.getError('nombre', branchForm.errors)}
                                    >
                                        <Input
                                            id="suc-nombre"
                                            placeholder="Sede Lima Norte"
                                            className={errorRing(branchValidation.getError('nombre', branchForm.errors))}
                                            value={branchForm.data.nombre}
                                            onChange={(e) => {
                                                branchForm.setData('nombre', e.target.value);
                                                branchValidation.validateField('nombre', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <FormField
                                        label="Código"
                                        htmlFor="suc-codigo"
                                        required
                                        error={branchValidation.getError('codigo', branchForm.errors)}
                                    >
                                        <Input
                                            id="suc-codigo"
                                            placeholder="LIM-01"
                                            className={errorRing(branchValidation.getError('codigo', branchForm.errors))}
                                            value={branchForm.data.codigo}
                                            onChange={(e) => {
                                                branchForm.setData('codigo', e.target.value);
                                                branchValidation.validateField('codigo', e.target.value);
                                            }}
                                        />
                                    </FormField>
                                    <FormField label="Dirección" htmlFor="suc-dir" error={branchForm.errors.direccion}>
                                        <Input
                                            id="suc-dir"
                                            placeholder="Av. Túpac Amaru 1240"
                                            value={branchForm.data.direccion}
                                            onChange={(e) => branchForm.setData('direccion', e.target.value)}
                                        />
                                    </FormField>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setBranchOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={branchForm.processing}>
                                        Guardar sucursal
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>

                    <Dialog open={userOpen} onOpenChange={setUserOpen}>
                        <DialogTrigger asChild>
                            <Button variant="accent" size="sm">
                                <UserPlus className="h-3.5 w-3.5" />
                                Nuevo usuario
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<UserPlus className="h-4 w-4" />}
                                badge="Acceso RBAC"
                            >
                                <DialogTitle>Agregar miembro al equipo</DialogTitle>
                                <DialogDescription>
                                    Asigna un rol operativo y sucursal dentro de tu empresa.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateUser} noValidate>
                                <DialogBody>
                                    <div className="space-y-3 rounded-xl border border-zinc-100 bg-zinc-50/60 p-3.5">
                                        <FormField
                                            label="Nombre completo"
                                            htmlFor="usr-name"
                                            required
                                            error={userValidation.getError('name', userForm.errors)}
                                        >
                                            <Input
                                                id="usr-name"
                                                className={`bg-white ${errorRing(userValidation.getError('name', userForm.errors))}`}
                                                value={userForm.data.name}
                                                onChange={(e) => {
                                                    userForm.setData('name', e.target.value);
                                                    userValidation.validateField('name', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Correo electrónico"
                                            htmlFor="usr-email"
                                            required
                                            error={userValidation.getError('email', userForm.errors)}
                                        >
                                            <Input
                                                id="usr-email"
                                                type="email"
                                                className={`bg-white ${errorRing(userValidation.getError('email', userForm.errors))}`}
                                                value={userForm.data.email}
                                                onChange={(e) => {
                                                    userForm.setData('email', e.target.value);
                                                    userValidation.validateField('email', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <FormField
                                            label="Contraseña temporal"
                                            htmlFor="usr-pass"
                                            required
                                            error={userValidation.getError('password', userForm.errors)}
                                        >
                                            <Input
                                                id="usr-pass"
                                                type="password"
                                                className={`bg-white ${errorRing(userValidation.getError('password', userForm.errors))}`}
                                                value={userForm.data.password}
                                                onChange={(e) => {
                                                    userForm.setData('password', e.target.value);
                                                    userValidation.validateField('password', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                    </div>
                                    <div className="grid gap-3 sm:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <Label>Rol</Label>
                                            <Select
                                                value={userForm.data.rol}
                                                onValueChange={(val) => userForm.setData('rol', val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="admin">Administrador</SelectItem>
                                                    <SelectItem value="supervisor">Supervisor</SelectItem>
                                                    <SelectItem value="operador">Operador</SelectItem>
                                                    <SelectItem value="cobrador">Cobrador</SelectItem>
                                                    <SelectItem value="contador">Contador</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label>Sucursal</Label>
                                            <Select
                                                value={userForm.data.sucursal_id}
                                                onValueChange={(val) => userForm.setData('sucursal_id', val)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="none">Principal</SelectItem>
                                                    {sucursales.map((s) => (
                                                        <SelectItem key={s.id} value={String(s.id)}>
                                                            {s.nombre}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </div>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setUserOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent">
                                        <Plus className="h-4 w-4" />
                                        Crear usuario
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title="Equipo y sucursales" />

            <ConfigNavBar />

            <div className="space-y-6">
                <DataTableShell
                    title="Usuarios de la empresa"
                    description="Control de acceso basado en roles con aislamiento por empresa"
                    filterOptions={[
                        { value: 'todos', label: 'Todos', count: usuarios.length },
                        { value: 'activos', label: 'Activos', count: usuarios.filter((u) => u.activo).length },
                        { value: 'inactivos', label: 'Inactivos', count: usuarios.filter((u) => !u.activo).length },
                    ]}
                    activeFilter={estadoFilter}
                    onFilterChange={setEstadoFilter}
                    searchValue={search}
                    onSearchChange={setSearch}
                    searchPlaceholder="Buscar por nombre, correo o sucursal..."
                    selectedCount={selection.selectedIds.length}
                    onClearSelection={selection.clearSelection}
                    totalCount={filteredUsuarios.length}
                    itemLabel="usuarios"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={selection.allChecked}
                                        onCheckedChange={(c) => selection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todos los usuarios"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Usuario</TableHead>
                                <TableHead>Rol</TableHead>
                                <TableHead>Sucursal</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {filteredUsuarios.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={7}
                                    icon={<Shield className="h-7 w-7" />}
                                    title="No se encontraron usuarios"
                                    description="Ajusta el filtro o agrega un nuevo miembro al equipo."
                                />
                            ) : (
                                filteredUsuarios.map((u, index) => {
                                    const checked = selection.selectedIds.includes(u.id);
                                    return (
                                    <TableRow key={u.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                        <TableCell>
                                            <Checkbox
                                                checked={checked}
                                                onCheckedChange={() => selection.toggleRow(u.id)}
                                                aria-label={`Seleccionar usuario ${u.name}`}
                                            />
                                        </TableCell>
                                        <TableCell className="text-xs tabular-nums text-zinc-400">
                                            {getRowNumber(index)}
                                        </TableCell>
                                        <TableCell>
                                            <p className="font-semibold text-zinc-900">{u.name}</p>
                                            <p className="text-xs text-zinc-500">{u.email}</p>
                                        </TableCell>
                                        <TableCell>
                                            {u.id === currentUserId ? (
                                                <Badge variant="accent">{u.rol}</Badge>
                                            ) : (
                                                <Select
                                                    value={u.rol}
                                                    onValueChange={(rol) =>
                                                        router.patch(
                                                            `/configuracion/equipo/usuarios/${u.id}/rol`,
                                                            { rol },
                                                            { preserveScroll: true }
                                                        )
                                                    }
                                                >
                                                    <SelectTrigger className="h-8 w-36 text-xs">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        <SelectItem value="admin">Administrador</SelectItem>
                                                        <SelectItem value="supervisor">Supervisor</SelectItem>
                                                        <SelectItem value="operador">Operador</SelectItem>
                                                        <SelectItem value="cobrador">Cobrador</SelectItem>
                                                        <SelectItem value="contador">Contador</SelectItem>
                                                    </SelectContent>
                                                </Select>
                                            )}
                                        </TableCell>
                                        <TableCell className="text-xs text-zinc-600">{u.sucursal_nombre}</TableCell>
                                        <TableCell>
                                            <Badge variant={u.activo ? 'success' : 'default'}>
                                                {u.activo ? 'Activo' : 'Inactivo'}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            {u.id !== currentUserId && (
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() =>
                                                        router.patch(`/configuracion/equipo/usuarios/${u.id}/toggle`, {}, { preserveScroll: true })
                                                    }
                                                >
                                                    {u.activo ? 'Desactivar' : 'Activar'}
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

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {sucursales.map((s) => (
                        <Card key={s.id}>
                            <CardHeader className="pb-2">
                                <div className="flex items-center justify-between">
                                    <CardTitle className="text-sm">{s.nombre}</CardTitle>
                                    <Badge variant="outline">{s.codigo}</Badge>
                                </div>
                                {s.direccion && <CardDescription>{s.direccion}</CardDescription>}
                            </CardHeader>
                            <CardContent className="text-xs text-neutral-500 tabular-nums">
                                {s.usuarios_count} usuarios asignados
                            </CardContent>
                        </Card>
                    ))}
                </div>
            </div>
        </AppLayout>
    );
}

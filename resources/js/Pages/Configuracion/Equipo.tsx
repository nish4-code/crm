import { Head, router, useForm } from '@inertiajs/react';
import { Building2, Plus, Shield, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConfigNavBar } from '@/components/ConfigNavBar';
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

interface UsuarioItem {
    id: number;
    name: string;
    email: string;
    rol: string;
    activo: boolean;
    sucursal_id: number | null;
    sucursal_nombre: string;
}

interface SucursalItem {
    id: number;
    nombre: string;
    codigo: string;
    direccion: string | null;
    activo: boolean;
    usuarios_count: number;
}

interface EquipoProps {
    usuarios: UsuarioItem[];
    sucursales: SucursalItem[];
    currentUserId: number;
}

export default function EquipoConfig({ usuarios, sucursales, currentUserId }: EquipoProps) {
    const [userOpen, setUserOpen] = useState(false);
    const [branchOpen, setBranchOpen] = useState(false);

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

    const handleCreateUser = (event: FormEvent) => {
        event.preventDefault();
        router.post(
            '/configuracion/equipo/usuarios',
            {
                ...userForm.data,
                sucursal_id: userForm.data.sucursal_id === 'none' ? null : Number(userForm.data.sucursal_id),
            },
            {
                onSuccess: () => {
                    userForm.reset('name', 'email', 'password');
                    setUserOpen(false);
                },
            }
        );
    };

    const handleCreateBranch = (event: FormEvent) => {
        event.preventDefault();
        branchForm.post('/configuracion/equipo/sucursales', {
            onSuccess: () => {
                branchForm.reset();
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
                            <DialogHeader>
                                <DialogTitle>Registrar sucursal</DialogTitle>
                                <DialogDescription>
                                    Organiza tus operadores y puntos de cobro por sede.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateBranch} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="suc-nombre">Nombre</Label>
                                    <Input
                                        id="suc-nombre"
                                        placeholder="Sede Lima Norte"
                                        value={branchForm.data.nombre}
                                        onChange={(e) => branchForm.setData('nombre', e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="suc-codigo">Código</Label>
                                    <Input
                                        id="suc-codigo"
                                        placeholder="LIM-01"
                                        value={branchForm.data.codigo}
                                        onChange={(e) => branchForm.setData('codigo', e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="suc-dir">Dirección</Label>
                                    <Input
                                        id="suc-dir"
                                        value={branchForm.data.direccion}
                                        onChange={(e) => branchForm.setData('direccion', e.target.value)}
                                    />
                                </div>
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
                            <DialogHeader>
                                <DialogTitle>Agregar miembro al equipo</DialogTitle>
                                <DialogDescription>
                                    Asigna un rol operativo y sucursal dentro de tu empresa.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateUser} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="usr-name">Nombre completo</Label>
                                    <Input
                                        id="usr-name"
                                        value={userForm.data.name}
                                        onChange={(e) => userForm.setData('name', e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="usr-email">Correo electrónico</Label>
                                    <Input
                                        id="usr-email"
                                        type="email"
                                        value={userForm.data.email}
                                        onChange={(e) => userForm.setData('email', e.target.value)}
                                        required
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="usr-pass">Contraseña temporal</Label>
                                    <Input
                                        id="usr-pass"
                                        type="password"
                                        minLength={8}
                                        value={userForm.data.password}
                                        onChange={(e) => userForm.setData('password', e.target.value)}
                                        required
                                    />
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
                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Shield className="h-4 w-4 text-orange-600" />
                            Usuarios de la empresa ({usuarios.length})
                        </CardTitle>
                        <CardDescription>
                            Control de acceso basado en roles con aislamiento por empresa
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Usuario</TableHead>
                                    <TableHead>Rol</TableHead>
                                    <TableHead>Sucursal</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Acción</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {usuarios.map((u) => (
                                    <TableRow key={u.id}>
                                        <TableCell>
                                            <p className="font-semibold text-neutral-900">{u.name}</p>
                                            <p className="text-xs text-neutral-500">{u.email}</p>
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
                                        <TableCell className="text-xs text-neutral-600">{u.sucursal_nombre}</TableCell>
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
                                ))}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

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

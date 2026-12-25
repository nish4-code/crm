import { Head, router, useForm } from '@inertiajs/react';
import { Eye, EyeOff, KeyRound, Laptop, LogOut, ShieldCheck, User } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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

interface PerfilProps {
    perfil: {
        id: number;
        name: string;
        email: string;
        rol: string;
        densidad_tabla: 'comoda' | 'compacta';
        empresa_nombre: string;
        empresa_plan: string;
        sucursal_nombre: string;
    };
    sesiones: Array<{
        id: string;
        ip_address: string;
        user_agent: string;
        ultima_actividad: string;
        es_actual: boolean;
    }>;
}

export default function PerfilIndex({ perfil, sesiones }: PerfilProps) {
    const [showPasswords, setShowPasswords] = useState(false);

    const datosForm = useForm({
        name: perfil.name,
        email: perfil.email,
        densidad_tabla: perfil.densidad_tabla,
    });

    const passwordForm = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const handleSaveDatos = (event: FormEvent) => {
        event.preventDefault();
        datosForm.put('/perfil/datos', { preserveScroll: true });
    };

    const handleSavePassword = (event: FormEvent) => {
        event.preventDefault();
        passwordForm.put('/perfil/password', {
            preserveScroll: true,
            onSuccess: () => passwordForm.reset(),
        });
    };

    const otherSessionsCount = sesiones.filter((s) => !s.es_actual).length;

    return (
        <AppLayout
            title="Mi perfil y seguridad"
            subtitle="Gestiona tus datos personales, contraseña, preferencias de tablas y sesiones activas"
        >
            <Head title="Kobra · Mi perfil" />

            <div className="grid gap-5 xl:grid-cols-12">
                <div className="space-y-5 xl:col-span-6">
                    <Card className="border-zinc-200 bg-white">
                        <CardHeader className="pb-3">
                            <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                <User className="h-4 w-4 text-emerald-600" />
                                Datos personales y preferencias
                            </CardTitle>
                            <CardDescription className="text-xs">
                                Empresa: {perfil.empresa_nombre} · Sucursal: {perfil.sucursal_nombre} · Rol: {perfil.rol}
                            </CardDescription>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSaveDatos} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="perfil-name">Nombre completo</Label>
                                    <Input
                                        id="perfil-name"
                                        value={datosForm.data.name}
                                        onChange={(e) => datosForm.setData('name', e.target.value)}
                                        required
                                    />
                                    {datosForm.errors.name && (
                                        <p className="text-xs text-red-600">{datosForm.errors.name}</p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="perfil-email">Correo electrónico</Label>
                                    <Input
                                        id="perfil-email"
                                        type="email"
                                        value={datosForm.data.email}
                                        onChange={(e) => datosForm.setData('email', e.target.value)}
                                        required
                                    />
                                    {datosForm.errors.email && (
                                        <p className="text-xs text-red-600">{datosForm.errors.email}</p>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <Label>Densidad de tablas</Label>
                                    <Select
                                        value={datosForm.data.densidad_tabla}
                                        onValueChange={(v) =>
                                            datosForm.setData('densidad_tabla', v as 'comoda' | 'compacta')
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="comoda">Cómoda (espaciado estándar)</SelectItem>
                                            <SelectItem value="compacta">Compacta (más filas visibles por pantalla)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <Button type="submit" variant="accent" disabled={datosForm.processing}>
                                    Guardar cambios
                                </Button>
                            </form>
                        </CardContent>
                    </Card>

                    <Card className="border-zinc-200 bg-white">
                        <CardHeader className="flex flex-row items-center justify-between pb-3">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                    <KeyRound className="h-4 w-4 text-emerald-600" />
                                    Cambiar contraseña
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Usa una contraseña de al menos 8 caracteres
                                </CardDescription>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                onClick={() => setShowPasswords((p) => !p)}
                            >
                                {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                                {showPasswords ? 'Ocultar' : 'Mostrar'}
                            </Button>
                        </CardHeader>
                        <CardContent>
                            <form onSubmit={handleSavePassword} className="space-y-4">
                                <div className="space-y-1.5">
                                    <Label htmlFor="pass-actual">Contraseña actual</Label>
                                    <Input
                                        id="pass-actual"
                                        type={showPasswords ? 'text' : 'password'}
                                        value={passwordForm.data.current_password}
                                        onChange={(e) => passwordForm.setData('current_password', e.target.value)}
                                        required
                                    />
                                    {passwordForm.errors.current_password && (
                                        <p className="text-xs text-red-600">{passwordForm.errors.current_password}</p>
                                    )}
                                </div>

                                <div className="grid gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <Label htmlFor="pass-nueva">Nueva contraseña</Label>
                                        <Input
                                            id="pass-nueva"
                                            type={showPasswords ? 'text' : 'password'}
                                            minLength={8}
                                            value={passwordForm.data.password}
                                            onChange={(e) => passwordForm.setData('password', e.target.value)}
                                            required
                                        />
                                        {passwordForm.errors.password && (
                                            <p className="text-xs text-red-600">{passwordForm.errors.password}</p>
                                        )}
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="pass-confirm">Confirmar nueva</Label>
                                        <Input
                                            id="pass-confirm"
                                            type={showPasswords ? 'text' : 'password'}
                                            minLength={8}
                                            value={passwordForm.data.password_confirmation}
                                            onChange={(e) =>
                                                passwordForm.setData('password_confirmation', e.target.value)
                                            }
                                            required
                                        />
                                    </div>
                                </div>

                                <Button type="submit" variant="default" disabled={passwordForm.processing}>
                                    Actualizar contraseña
                                </Button>
                            </form>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-5 xl:col-span-6">
                    <Card className="overflow-hidden border-zinc-200 bg-white">
                        <CardHeader className="flex flex-row items-center justify-between pb-3">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                                    Sesiones activas ({sesiones.length})
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Dispositivos desde donde iniciaste sesión recientemente
                                </CardDescription>
                            </div>
                            {otherSessionsCount > 0 && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="destructive"
                                    onClick={() => router.delete('/perfil/sesiones', { preserveScroll: true })}
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Cerrar otras ({otherSessionsCount})
                                </Button>
                            )}
                        </CardHeader>
                        <CardContent className="p-0">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Dispositivo</TableHead>
                                        <TableHead>IP</TableHead>
                                        <TableHead>Última actividad</TableHead>
                                        <TableHead className="text-right">Estado</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {sesiones.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={4} className="py-8 text-center text-xs text-zinc-500">
                                                Sin registro de sesiones en base de datos.
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        sesiones.map((s) => (
                                            <TableRow key={s.id}>
                                                <TableCell className="font-medium text-zinc-900">
                                                    <span className="inline-flex items-center gap-2">
                                                        <Laptop className="h-3.5 w-3.5 text-zinc-400" />
                                                        {s.user_agent}
                                                    </span>
                                                </TableCell>
                                                <TableCell className="font-mono text-xs text-zinc-500">
                                                    {s.ip_address}
                                                </TableCell>
                                                <TableCell className="text-xs tabular-nums text-zinc-500">
                                                    {s.ultima_actividad}
                                                </TableCell>
                                                <TableCell className="text-right">
                                                    {s.es_actual ? (
                                                        <Badge variant="success">Sesión actual</Badge>
                                                    ) : (
                                                        <Badge variant="outline">Activa</Badge>
                                                    )}
                                                </TableCell>
                                            </TableRow>
                                        ))
                                    )}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}

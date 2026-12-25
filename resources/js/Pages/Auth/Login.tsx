import { Head, useForm } from '@inertiajs/react';
import { Wallet } from 'lucide-react';
import type { FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export default function Login() {
    const { data, setData, post, processing, errors } = useForm({
        email: 'admin@fibranorte.pe',
        password: 'password',
        remember: true,
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        post('/login');
    };

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#f8f8f7] px-4 py-10">
            <Head title="Iniciar sesion" />

            <div className="mb-6 flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-white">
                    <Wallet className="h-5 w-5" />
                </div>
                <span className="text-lg font-bold tracking-tight text-neutral-900">
                    Cobros
                </span>
            </div>

            <Card className="w-full max-w-sm border-neutral-200 bg-white shadow-xs">
                <CardHeader className="space-y-1 pb-4">
                    <CardTitle className="text-lg font-semibold text-neutral-900">
                        Iniciar sesion
                    </CardTitle>
                    <CardDescription>
                        Ingresa a tu panel de conciliacion de cobranzas
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div className="space-y-1.5">
                            <Label htmlFor="email">Correo electronico</Label>
                            <Input
                                id="email"
                                type="email"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                required
                                autoFocus
                            />
                            {errors.email && (
                                <p className="text-xs text-red-600">{errors.email}</p>
                            )}
                        </div>

                        <div className="space-y-1.5">
                            <Label htmlFor="password">Contrasena</Label>
                            <Input
                                id="password"
                                type="password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                required
                            />
                            {errors.password && (
                                <p className="text-xs text-red-600">{errors.password}</p>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="remember"
                                checked={data.remember}
                                onCheckedChange={(checked) => setData('remember', Boolean(checked))}
                            />
                            <Label htmlFor="remember" className="font-normal text-neutral-600 cursor-pointer">
                                Mantener sesion iniciada
                            </Label>
                        </div>

                        <Button type="submit" variant="accent" className="w-full" disabled={processing}>
                            {processing ? 'Ingresando...' : 'Continuar'}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}

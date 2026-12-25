import { Head, useForm } from '@inertiajs/react';
import { CheckCircle2, Eye, EyeOff, Lock, ShieldCheck, Wallet, Zap } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { v } from '@/lib/validation';

export default function Login() {
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, processing, errors } = useForm({
        email: 'admin@fibranorte.pe',
        password: 'password',
        remember: true,
    });

    const validation = useClientValidation<typeof data>({
        email: [v.required('Ingresa tu correo electrónico.'), v.email()],
        password: [v.required('Ingresa tu contraseña.'), v.minLength(6)],
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(data)) return;
        post('/login');
    };

    return (
        <div className="grid min-h-screen lg:grid-cols-2">
            <Head title="Kobra · Iniciar sesión" />

            <div className="relative hidden flex-col justify-between overflow-hidden bg-[#09090b] p-12 text-zinc-100 lg:flex">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-zinc-950 shadow-sm">
                        <Wallet className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-lg font-bold tracking-tight text-white">Kobra</p>
                        <p className="text-xs text-zinc-400">Gestión de cobranzas y tesorería</p>
                    </div>
                </div>

                <div className="max-w-md space-y-6">
                    <div className="space-y-3">
                        <h1 className="text-3xl font-bold leading-tight tracking-tight text-white">
                            Control total de tus cobranzas sin perder un solo pago.
                        </h1>
                        <p className="text-sm leading-relaxed text-slate-400">
                            Concilia pagos de Yape, Plin y bancos en segundos, gestiona cuotas parciales y
                            supervisa tu cartera vencida desde un solo espacio operativo.
                        </p>
                    </div>

                    <div className="space-y-3 rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5">
                        <div className="flex items-start gap-3">
                            <Zap className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                            <div>
                                <p className="text-xs font-semibold text-white">Conciliación automática exacta</p>
                                <p className="text-xs text-zinc-400">
                                    Cero falsos positivos con precisión monetaria en céntimos enteros.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                            <div>
                                <p className="text-xs font-semibold text-white">Libro mayor N:M y cobranza activa</p>
                                <p className="text-xs text-zinc-400">
                                    Abonos parciales, pagos múltiples, saldo a favor y envío directo por WhatsApp.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3">
                            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                            <div>
                                <p className="text-xs font-semibold text-white">Aislamiento multiempresa</p>
                                <p className="text-xs text-zinc-400">
                                    Auditoría completa de movimientos, roles de equipo y webhooks firmados.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Kobra Plataforma Operativa</span>
                    <span className="inline-flex items-center gap-1.5">
                        <Lock className="h-3.5 w-3.5" />
                        Acceso cifrado por empresa
                    </span>
                </div>
            </div>

            <div className="flex flex-col items-center justify-center bg-white px-6 py-12 sm:px-12">
                <div className="w-full max-w-sm space-y-8">
                    <div className="flex items-center gap-2.5 lg:hidden">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 text-white">
                            <Wallet className="h-5 w-5" />
                        </div>
                        <span className="text-lg font-bold tracking-tight text-zinc-900">Kobra</span>
                    </div>

                    <div className="space-y-1.5">
                        <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                            Iniciar sesión
                        </h2>
                        <p className="text-sm text-slate-500">
                            Ingresa tus credenciales para acceder al centro de mando.
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} noValidate className="space-y-5">
                        <FormField
                            label="Correo electrónico"
                            htmlFor="email"
                            required
                            error={validation.getError('email', errors)}
                        >
                            <Input
                                id="email"
                                type="email"
                                value={data.email}
                                onChange={(e) => {
                                    setData('email', e.target.value);
                                    validation.validateField('email', e.target.value);
                                }}
                                className={cn('h-10', errorRing(validation.getError('email', errors)))}
                                autoFocus
                            />
                        </FormField>

                        <FormField
                            label="Contraseña"
                            htmlFor="password"
                            required
                            error={validation.getError('password', errors)}
                        >
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    value={data.password}
                                    onChange={(e) => {
                                        setData('password', e.target.value);
                                        validation.validateField('password', e.target.value);
                                    }}
                                    className={cn('h-10 pr-10', errorRing(validation.getError('password', errors)))}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((prev) => !prev)}
                                    className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                >
                                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </div>
                        </FormField>

                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Checkbox
                                    id="remember"
                                    checked={data.remember}
                                    onCheckedChange={(checked) => setData('remember', Boolean(checked))}
                                />
                                <Label
                                    htmlFor="remember"
                                    className="text-xs font-normal text-slate-600 cursor-pointer"
                                >
                                    Mantener sesión iniciada
                                </Label>
                            </div>
                        </div>

                        <Button
                            type="submit"
                            variant="accent"
                            className="h-10 w-full text-sm"
                            disabled={processing}
                        >
                            {processing ? 'Ingresando...' : 'Ingresar al panel'}
                        </Button>
                    </form>
                </div>
            </div>
        </div>
    );
}

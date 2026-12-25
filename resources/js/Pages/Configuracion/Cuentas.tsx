import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Check, Copy, Plus, RefreshCw, Smartphone, Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConfigNavBar } from '@/components/ConfigNavBar';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { formatFechaHoraLima, formatProveedorLabel } from '@/lib/utils';
import type { SharedProps } from '@/types';

interface CuentaItem {
    id: string;
    nombre: string;
    proveedor: string;
    identificador: string;
    titular_alias_propio: string | null;
    activo: boolean;
    dispositivos_count: number;
}

interface DispositivoItem {
    id: string;
    cuenta_receptora_id: string;
    cuenta_nombre: string;
    nombre: string;
    api_key_prefix: string;
    activo: boolean;
    ultimo_ping_at: string | null;
}

interface CuentasProps {
    cuentas: CuentaItem[];
    dispositivos: DispositivoItem[];
    apiEndpoint: string;
}

const providerOptions = [
    { value: 'yape', label: 'Yape' },
    { value: 'plin', label: 'Plin' },
    { value: 'bcp', label: 'BCP' },
    { value: 'bbva', label: 'BBVA' },
    { value: 'interbank', label: 'Interbank' },
    { value: 'scotiabank', label: 'Scotiabank' },
    { value: 'otro', label: 'Otro banco o billetera' },
];

export default function ConfiguracionCuentas({
    cuentas,
    dispositivos,
    apiEndpoint,
}: CuentasProps) {
    const { props } = usePage<SharedProps>();
    const generatedToken = props.flash?.generated_token;
    const generatedDeviceName = props.flash?.generated_device_name;

    const [cuentaOpen, setCuentaOpen] = useState(false);
    const [dispositivoOpen, setDispositivoOpen] = useState(false);
    const [copiedToken, setCopiedToken] = useState(false);
    const [copiedSnippet, setCopiedSnippet] = useState(false);

    const cuentaForm = useForm({
        nombre: '',
        proveedor: 'yape',
        identificador: '',
        titular_alias_propio: '',
    });

    const dispositivoForm = useForm({
        cuenta_receptora_id: cuentas[0] ? String(cuentas[0].id) : '',
        nombre: '',
    });

    const macroDroidBody = JSON.stringify(
        {
            app_origen: '[not_app_package]',
            titulo: '[not_title]',
            cuerpo: '[not_text_big]',
            timestamp_dispositivo:
                '[year]-[month_digit]-[dayofmonth]T[hour]:[minute]:[second]-05:00',
        },
        null,
        4
    );

    const handleCopy = async (text: string, type: 'token' | 'snippet') => {
        await navigator.clipboard.writeText(text);
        if (type === 'token') {
            setCopiedToken(true);
            setTimeout(() => setCopiedToken(false), 2000);
        } else {
            setCopiedSnippet(true);
            setTimeout(() => setCopiedSnippet(false), 2000);
        }
    };

    const cuentaValidation = useClientValidation<typeof cuentaForm.data>({
        nombre: [v.required('Ingresa el nombre de la cuenta.'), v.minLength(3)],
        identificador: [v.required('Ingresa el número o identificador.'), v.minLength(4)],
    });

    const dispositivoValidation = useClientValidation<typeof dispositivoForm.data>({
        cuenta_receptora_id: [v.required('Selecciona una cuenta receptora.')],
        nombre: [v.required('Ingresa el nombre del dispositivo.'), v.minLength(3)],
    });

    const handleStoreCuenta = (event: FormEvent) => {
        event.preventDefault();
        if (!cuentaValidation.validate(cuentaForm.data)) return;
        cuentaForm.post('/configuracion/cuentas', {
            onSuccess: () => {
                cuentaForm.reset('nombre', 'identificador', 'titular_alias_propio');
                cuentaValidation.clear();
                setCuentaOpen(false);
            },
        });
    };

    const handleStoreDispositivo = (event: FormEvent) => {
        event.preventDefault();
        if (!dispositivoValidation.validate(dispositivoForm.data)) return;
        dispositivoForm.post('/configuracion/dispositivos', {
            onSuccess: () => {
                dispositivoForm.reset('nombre');
                dispositivoValidation.clear();
                setDispositivoOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Cuentas y dispositivos"
            subtitle="Configura cuentas de Yape, Plin o bancos y vincula celulares con MacroDroid"
        >
            <Head title="Cuentas y dispositivos" />

            <ConfigNavBar />

            <div className="space-y-7">
                {generatedToken && (
                    <Card className="border-orange-300 bg-orange-50/70">
                        <CardHeader>
                            <CardTitle className="text-orange-950">
                                Token generado para {generatedDeviceName ?? 'nuevo dispositivo'}
                            </CardTitle>
                            <CardDescription className="text-orange-800">
                                Copia este Bearer Token ahora. Por seguridad no volverá a mostrarse.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex flex-wrap items-center gap-2">
                                <code className="flex-1 rounded-lg border border-orange-200 bg-white px-3.5 py-2.5 text-xs font-mono text-stone-900 break-all">
                                    {generatedToken}
                                </code>
                                <Button
                                    size="sm"
                                    variant="accent"
                                    onClick={() => handleCopy(generatedToken, 'token')}
                                >
                                    {copiedToken ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                                    {copiedToken ? 'Copiado' : 'Copiar token'}
                                </Button>
                            </div>

                            <div className="space-y-2 rounded-xl border border-stone-200 bg-white p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-xs font-semibold text-stone-900">
                                        Configuración MacroDroid (POST {apiEndpoint})
                                    </p>
                                    <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => handleCopy(macroDroidBody, 'snippet')}
                                    >
                                        {copiedSnippet ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                                        {copiedSnippet ? 'Copiado' : 'Copiar JSON'}
                                    </Button>
                                </div>
                                <p className="text-xs text-stone-600">
                                    Encabezado: Authorization: Bearer {generatedToken}
                                </p>
                                <pre className="overflow-x-auto rounded-lg bg-[#181411] p-3.5 text-xs text-stone-100">
                                    {macroDroidBody}
                                </pre>
                            </div>
                        </CardContent>
                    </Card>
                )}

                <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-bold text-stone-900">Cuentas receptoras</h2>
                            <p className="text-xs text-stone-500">
                                Compatible con Yape, Plin, BCP, BBVA, Interbank y Scotiabank
                            </p>
                        </div>
                        <Dialog open={cuentaOpen} onOpenChange={setCuentaOpen}>
                            <DialogTrigger asChild>
                                <Button variant="accent" size="sm">
                                    <Plus className="h-4 w-4" />
                                    Nueva cuenta
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader
                                    icon={<Wallet className="h-4 w-4" />}
                                    badge="Cuenta receptora"
                                >
                                    <DialogTitle>Nueva cuenta receptora</DialogTitle>
                                    <DialogDescription>
                                        Elige la billetera o banco e indica el alias propio para ignorar transferencias entre tus cuentas.
                                    </DialogDescription>
                                </DialogHeader>
                                <form onSubmit={handleStoreCuenta} noValidate>
                                    <DialogBody>
                                        <FormField label="Proveedor">
                                            <Select
                                                value={cuentaForm.data.proveedor}
                                                onValueChange={(value) => cuentaForm.setData('proveedor', value)}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Selecciona un proveedor" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {providerOptions.map((option) => (
                                                        <SelectItem key={option.value} value={option.value}>
                                                            {option.label}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField
                                            label="Nombre de cuenta"
                                            htmlFor="cuenta-nombre"
                                            required
                                            error={cuentaValidation.getError('nombre', cuentaForm.errors)}
                                        >
                                            <Input
                                                id="cuenta-nombre"
                                                placeholder="Ej. Plin Principal o Yape Caja 1"
                                                className={errorRing(cuentaValidation.getError('nombre', cuentaForm.errors))}
                                                value={cuentaForm.data.nombre}
                                                onChange={(e) => {
                                                    cuentaForm.setData('nombre', e.target.value);
                                                    cuentaValidation.validateField('nombre', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <FormField
                                                label="Número o identificador"
                                                htmlFor="cuenta-identificador"
                                                required
                                                error={cuentaValidation.getError('identificador', cuentaForm.errors)}
                                            >
                                                <Input
                                                    id="cuenta-identificador"
                                                    placeholder="987654321"
                                                    className={errorRing(cuentaValidation.getError('identificador', cuentaForm.errors))}
                                                    value={cuentaForm.data.identificador}
                                                    onChange={(e) => {
                                                        cuentaForm.setData('identificador', e.target.value);
                                                        cuentaValidation.validateField('identificador', e.target.value);
                                                    }}
                                                />
                                            </FormField>
                                            <FormField
                                                label="Alias propio (opcional)"
                                                htmlFor="cuenta-alias"
                                                error={cuentaForm.errors.titular_alias_propio}
                                            >
                                                <Input
                                                    id="cuenta-alias"
                                                    placeholder="Ej. Carlos Men*"
                                                    value={cuentaForm.data.titular_alias_propio}
                                                    onChange={(e) =>
                                                        cuentaForm.setData('titular_alias_propio', e.target.value)
                                                    }
                                                />
                                            </FormField>
                                        </div>
                                    </DialogBody>
                                    <DialogFooter>
                                        <Button type="button" variant="outline" onClick={() => setCuentaOpen(false)}>
                                            Cancelar
                                        </Button>
                                        <Button type="submit" variant="accent" disabled={cuentaForm.processing}>
                                            Guardar cuenta
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        {cuentas.map((cuenta) => (
                            <Card key={cuenta.id}>
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                                                <Wallet className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <CardTitle>{cuenta.nombre}</CardTitle>
                                                <CardDescription className="tabular-nums">
                                                    {cuenta.identificador}
                                                </CardDescription>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Badge variant="accent">
                                                {formatProveedorLabel(cuenta.proveedor)}
                                            </Badge>
                                            <Badge variant={cuenta.activo ? 'success' : 'default'}>
                                                {cuenta.activo ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex items-end justify-between gap-3 text-xs text-stone-600">
                                    <div className="space-y-1">
                                        <p>
                                            Alias propio:{' '}
                                            <span className="font-semibold text-stone-900">
                                                {cuenta.titular_alias_propio ?? 'No configurado'}
                                            </span>
                                        </p>
                                        <p className="tabular-nums">
                                            Dispositivos vinculados: {cuenta.dispositivos_count}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                            router.patch(`/configuracion/cuentas/${cuenta.id}/toggle`, {}, { preserveScroll: true })
                                        }
                                    >
                                        {cuenta.activo ? 'Desactivar' : 'Activar'}
                                    </Button>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </section>

                <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-bold text-stone-900">
                                Dispositivos Android (MacroDroid)
                            </h2>
                            <p className="text-xs text-stone-500">
                                Cada celular se autentica con su propio Bearer Token
                            </p>
                        </div>
                        <Dialog open={dispositivoOpen} onOpenChange={setDispositivoOpen}>
                            <DialogTrigger asChild>
                                <Button variant="default" size="sm" disabled={cuentas.length === 0}>
                                    <Plus className="h-4 w-4" />
                                    Registrar dispositivo
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader
                                    icon={<Smartphone className="h-4 w-4" />}
                                    badge="MacroDroid"
                                >
                                    <DialogTitle>Registrar dispositivo</DialogTitle>
                                    <DialogDescription>
                                        Se generará un Bearer Token único para autenticar las notificaciones desde MacroDroid.
                                    </DialogDescription>
                                </DialogHeader>
                                <form onSubmit={handleStoreDispositivo} noValidate>
                                    <DialogBody>
                                        <FormField
                                            label="Cuenta receptora"
                                            required
                                            error={dispositivoValidation.getError('cuenta_receptora_id', dispositivoForm.errors)}
                                        >
                                            <Select
                                                value={dispositivoForm.data.cuenta_receptora_id}
                                                onValueChange={(value) => {
                                                    dispositivoForm.setData('cuenta_receptora_id', value);
                                                    dispositivoValidation.validateField('cuenta_receptora_id', value);
                                                }}
                                            >
                                                <SelectTrigger className={errorRing(dispositivoValidation.getError('cuenta_receptora_id', dispositivoForm.errors))}>
                                                    <SelectValue placeholder="Selecciona una cuenta" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {cuentas.map((cuenta) => (
                                                        <SelectItem key={cuenta.id} value={String(cuenta.id)}>
                                                            {cuenta.nombre} ({formatProveedorLabel(cuenta.proveedor)})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField
                                            label="Nombre del dispositivo"
                                            htmlFor="disp-nombre"
                                            required
                                            error={dispositivoValidation.getError('nombre', dispositivoForm.errors)}
                                        >
                                            <Input
                                                id="disp-nombre"
                                                placeholder="Ej. Moto G - Caja 1"
                                                className={errorRing(dispositivoValidation.getError('nombre', dispositivoForm.errors))}
                                                value={dispositivoForm.data.nombre}
                                                onChange={(e) => {
                                                    dispositivoForm.setData('nombre', e.target.value);
                                                    dispositivoValidation.validateField('nombre', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <div className="rounded-xl border border-zinc-100 bg-zinc-50/70 px-3.5 py-2.5 text-[11px] text-zinc-600">
                                            Al crear el dispositivo se mostrará el token una sola vez para pegarlo en la cabecera Authorization de MacroDroid.
                                        </div>
                                    </DialogBody>
                                    <DialogFooter>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            onClick={() => setDispositivoOpen(false)}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="submit"
                                            variant="accent"
                                            disabled={dispositivoForm.processing}
                                        >
                                            Crear y generar token
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <Card>
                        <CardContent className="divide-y divide-stone-100 p-0">
                            {dispositivos.length === 0 ? (
                                <p className="p-5 text-sm text-stone-500">
                                    Aún no hay dispositivos registrados.
                                </p>
                            ) : (
                                dispositivos.map((dispositivo) => (
                                    <div
                                        key={dispositivo.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
                                                <Smartphone className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-stone-900">
                                                        {dispositivo.nombre}
                                                    </p>
                                                    <Badge variant={dispositivo.activo ? 'success' : 'default'}>
                                                        {dispositivo.activo ? 'Activo' : 'Inactivo'}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-stone-500 tabular-nums">
                                                    {dispositivo.cuenta_nombre} · Prefijo {dispositivo.api_key_prefix}... ·
                                                    Último ping: {formatFechaHoraLima(dispositivo.ultimo_ping_at)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    router.post(
                                                        `/configuracion/dispositivos/${dispositivo.id}/rotar-token`,
                                                        {},
                                                        { preserveScroll: true }
                                                    )
                                                }
                                            >
                                                <RefreshCw className="h-3.5 w-3.5 text-blue-700" />
                                                Rotar token
                                            </Button>
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    router.patch(
                                                        `/configuracion/dispositivos/${dispositivo.id}/toggle`,
                                                        {},
                                                        { preserveScroll: true }
                                                    )
                                                }
                                            >
                                                {dispositivo.activo ? 'Desactivar' : 'Activar'}
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>
                </section>
            </div>
        </AppLayout>
    );
}

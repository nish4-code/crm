import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Check, Copy, Plus, QrCode, RefreshCw, Smartphone, Trash2, Upload, Wallet } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { SettingsNavBar } from '@/components/SettingsNavBar';
import { FileDropzone } from '@/components/FileDropzone';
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
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { formatFechaHoraLima, formatProveedorLabel } from '@/lib/utils';
import type { SharedProps } from '@/types';

interface AccountItem {
    id: string;
    name: string;
    provider: string;
    identifier: string;
    owner_alias: string | null;
    qr_url: string | null;
    is_active: boolean;
    devices_count: number;
}

interface DeviceItem {
    id: string;
    receiving_account_id: string;
    account_name: string;
    name: string;
    api_key_prefix: string;
    is_active: boolean;
    last_ping_at: string | null;
}

interface AccountsProps {
    accounts: AccountItem[];
    devices: DeviceItem[];
    apiEndpoint: string;
}

const providerOptions = [
    { value: 'yape', label: 'Yape' },
    { value: 'plin', label: 'Plin' },
    { value: 'bcp', label: 'BCP' },
    { value: 'bbva', label: 'BBVA' },
    { value: 'interbank', label: 'Interbank' },
    { value: 'scotiabank', label: 'Scotiabank' },
    { value: 'other', label: 'Otro banco o billetera' },
];

export default function AccountsSettings({
    accounts,
    devices,
    apiEndpoint,
}: AccountsProps) {
    const { props } = usePage<SharedProps>();
    const generatedToken = props.flash?.generated_token;
    const generatedDeviceName = props.flash?.generated_device_name;

    const [accountOpen, setAccountOpen] = useState(false);
    const [deviceOpen, setDeviceOpen] = useState(false);
    const [qrTarget, setQrTarget] = useState<AccountItem | null>(null);
    const [copiedToken, setCopiedToken] = useState(false);
    const [copiedSnippet, setCopiedSnippet] = useState(false);

    const qrForm = useForm<{ qr: File | null }>({
        qr: null,
    });

    const handleUploadQr = (event: FormEvent) => {
        event.preventDefault();
        if (!qrTarget || !qrForm.data.qr) return;
        qrForm.post(`/settings/accounts/${qrTarget.id}/qr`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                qrForm.reset();
                setQrTarget(null);
            },
        });
    };

    const accountForm = useForm({
        name: '',
        provider: 'yape',
        identifier: '',
        owner_alias: '',
    });

    const deviceForm = useForm({
        receiving_account_id: accounts[0] ? String(accounts[0].id) : '',
        name: '',
    });

    const macroDroidBody = JSON.stringify(
        {
            source_app: '[not_app_package]',
            title: '[not_title]',
            body: '[not_text_big]',
            device_timestamp:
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

    const accountValidation = useClientValidation<typeof accountForm.data>({
        name: [v.required('Ingresa el nombre de la cuenta.'), v.minLength(3)],
        identifier: [v.required('Ingresa el número o identificador.'), v.minLength(4)],
    });

    const deviceValidation = useClientValidation<typeof deviceForm.data>({
        receiving_account_id: [v.required('Selecciona una cuenta receptora.')],
        name: [v.required('Ingresa el nombre del dispositivo.'), v.minLength(3)],
    });

    const handleStoreAccount = (event: FormEvent) => {
        event.preventDefault();
        if (!accountValidation.validate(accountForm.data)) return;
        accountForm.post('/settings/accounts', {
            onSuccess: () => {
                accountForm.reset('name', 'identifier', 'owner_alias');
                accountValidation.clear();
                setAccountOpen(false);
            },
        });
    };

    const handleStoreDevice = (event: FormEvent) => {
        event.preventDefault();
        if (!deviceValidation.validate(deviceForm.data)) return;
        deviceForm.post('/settings/devices', {
            onSuccess: () => {
                deviceForm.reset('name');
                deviceValidation.clear();
                setDeviceOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Cuentas y dispositivos"
            subtitle="Configura cuentas de Yape, Plin o bancos y vincula celulares con MacroDroid"
        >
            <Head title="Cuentas y dispositivos" />

            <SettingsNavBar />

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
                        <Dialog open={accountOpen} onOpenChange={setAccountOpen}>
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
                                <form onSubmit={handleStoreAccount} noValidate>
                                    <DialogBody>
                                        <FormField label="Proveedor">
                                            <Select
                                                value={accountForm.data.provider}
                                                onValueChange={(value) => accountForm.setData('provider', value)}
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
                                            htmlFor="account-name"
                                            required
                                            error={accountValidation.getError('name', accountForm.errors)}
                                        >
                                            <Input
                                                id="account-name"
                                                placeholder="Ej. Plin Principal o Yape Caja 1"
                                                className={errorRing(accountValidation.getError('name', accountForm.errors))}
                                                value={accountForm.data.name}
                                                onChange={(e) => {
                                                    accountForm.setData('name', e.target.value);
                                                    accountValidation.validateField('name', e.target.value);
                                                }}
                                            />
                                        </FormField>
                                        <div className="grid gap-3 sm:grid-cols-2">
                                            <FormField
                                                label="Número o identificador"
                                                htmlFor="account-identifier"
                                                required
                                                error={accountValidation.getError('identifier', accountForm.errors)}
                                            >
                                                <Input
                                                    id="account-identifier"
                                                    placeholder="987654321"
                                                    className={errorRing(accountValidation.getError('identifier', accountForm.errors))}
                                                    value={accountForm.data.identifier}
                                                    onChange={(e) => {
                                                        accountForm.setData('identifier', e.target.value);
                                                        accountValidation.validateField('identifier', e.target.value);
                                                    }}
                                                />
                                            </FormField>
                                            <FormField
                                                label="Alias propio (opcional)"
                                                htmlFor="account-alias"
                                                error={accountForm.errors.owner_alias}
                                            >
                                                <Input
                                                    id="account-alias"
                                                    placeholder="Ej. Carlos Men*"
                                                    value={accountForm.data.owner_alias}
                                                    onChange={(e) =>
                                                        accountForm.setData('owner_alias', e.target.value)
                                                    }
                                                />
                                            </FormField>
                                        </div>
                                    </DialogBody>
                                    <DialogFooter>
                                        <Button type="button" variant="outline" onClick={() => setAccountOpen(false)}>
                                            Cancelar
                                        </Button>
                                        <Button type="submit" variant="accent" disabled={accountForm.processing}>
                                            Guardar cuenta
                                        </Button>
                                    </DialogFooter>
                                </form>
                            </DialogContent>
                        </Dialog>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2">
                        {accounts.map((account) => (
                            <Card key={account.id}>
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                                                <Wallet className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <CardTitle>{account.name}</CardTitle>
                                                <CardDescription className="tabular-nums">
                                                    {account.identifier}
                                                </CardDescription>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Badge variant="accent">
                                                {formatProveedorLabel(account.provider)}
                                            </Badge>
                                            <Badge variant={account.is_active ? 'success' : 'default'}>
                                                {account.is_active ? 'Activa' : 'Inactiva'}
                                            </Badge>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="flex flex-wrap items-end justify-between gap-3 text-xs text-stone-600">
                                    <div className="flex items-center gap-3">
                                        {account.qr_url && (
                                            <img
                                                src={account.qr_url}
                                                alt={`QR ${account.name}`}
                                                className="h-12 w-12 rounded-lg border border-zinc-200 bg-white object-contain p-0.5"
                                            />
                                        )}
                                        <div className="space-y-1">
                                            <p>
                                                Alias propio:{' '}
                                                <span className="font-semibold text-stone-900">
                                                    {account.owner_alias ?? 'No configurado'}
                                                </span>
                                            </p>
                                            <p className="tabular-nums">
                                                Dispositivos vinculados: {account.devices_count}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                qrForm.reset();
                                                setQrTarget(account);
                                            }}
                                        >
                                            <QrCode className="h-3.5 w-3.5" />
                                            {account.qr_url ? 'Cambiar QR' : 'Subir QR'}
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            onClick={() =>
                                                router.patch(
                                                    `/settings/accounts/${account.id}/toggle`,
                                                    {},
                                                    { preserveScroll: true }
                                                )
                                            }
                                        >
                                            {account.is_active ? 'Desactivar' : 'Activar'}
                                        </Button>
                                    </div>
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
                                Celular que reenvía notificaciones de Yape, Plin o banco para conciliar pagos en automático
                            </p>
                        </div>
                        <Dialog open={deviceOpen} onOpenChange={setDeviceOpen}>
                            <DialogTrigger asChild>
                                <Button variant="default" size="sm" disabled={accounts.length === 0}>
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
                                <form onSubmit={handleStoreDevice} noValidate>
                                    <DialogBody>
                                        <FormField
                                            label="Cuenta receptora"
                                            required
                                            error={deviceValidation.getError('receiving_account_id', deviceForm.errors)}
                                        >
                                            <Select
                                                value={deviceForm.data.receiving_account_id}
                                                onValueChange={(value) => {
                                                    deviceForm.setData('receiving_account_id', value);
                                                    deviceValidation.validateField('receiving_account_id', value);
                                                }}
                                            >
                                                <SelectTrigger className={errorRing(deviceValidation.getError('receiving_account_id', deviceForm.errors))}>
                                                    <SelectValue placeholder="Selecciona una cuenta" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {accounts.map((account) => (
                                                        <SelectItem key={account.id} value={String(account.id)}>
                                                            {account.name} ({formatProveedorLabel(account.provider)})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </FormField>
                                        <FormField
                                            label="Nombre del dispositivo"
                                            htmlFor="device-name"
                                            required
                                            error={deviceValidation.getError('name', deviceForm.errors)}
                                        >
                                            <Input
                                                id="device-name"
                                                placeholder="Ej. Moto G - Caja 1"
                                                className={errorRing(deviceValidation.getError('name', deviceForm.errors))}
                                                value={deviceForm.data.name}
                                                onChange={(e) => {
                                                    deviceForm.setData('name', e.target.value);
                                                    deviceValidation.validateField('name', e.target.value);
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
                                            onClick={() => setDeviceOpen(false)}
                                        >
                                            Cancelar
                                        </Button>
                                        <Button
                                            type="submit"
                                            variant="accent"
                                            disabled={deviceForm.processing}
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
                            {devices.length === 0 ? (
                                <p className="p-5 text-sm text-stone-500">
                                    Aún no hay dispositivos registrados.
                                </p>
                            ) : (
                                devices.map((device) => (
                                    <div
                                        key={device.id}
                                        className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
                                                <Smartphone className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="text-sm font-semibold text-stone-900">
                                                        {device.name}
                                                    </p>
                                                    <Badge variant={device.is_active ? 'success' : 'default'}>
                                                        {device.is_active ? 'Activo' : 'Inactivo'}
                                                    </Badge>
                                                </div>
                                                <p className="text-xs text-stone-500 tabular-nums">
                                                    {device.account_name} · Prefijo {device.api_key_prefix}... ·
                                                    Último ping: {formatFechaHoraLima(device.last_ping_at)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <Button
                                                variant="outline"
                                                size="sm"
                                                onClick={() =>
                                                    router.post(
                                                        `/settings/devices/${device.id}/rotate-token`,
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
                                                        `/settings/devices/${device.id}/toggle`,
                                                        {},
                                                        { preserveScroll: true }
                                                    )
                                                }
                                            >
                                                {device.is_active ? 'Desactivar' : 'Activar'}
                                            </Button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </CardContent>
                    </Card>
                </section>
            </div>

            <Dialog open={Boolean(qrTarget)} onOpenChange={(open) => !open && setQrTarget(null)}>
                <DialogContent>
                    <DialogHeader icon={<QrCode className="h-4 w-4" />} badge="Portal del cliente">
                        <DialogTitle>Código QR de pago</DialogTitle>
                        <DialogDescription>
                            {qrTarget
                                ? `Sube el QR oficial de ${qrTarget.name} para que tus clientes puedan escanearlo desde su portal.`
                                : ''}
                        </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={handleUploadQr} noValidate>
                        <DialogBody>
                            {qrTarget?.qr_url && (
                                <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
                                    <div className="flex items-center gap-3">
                                        <img
                                            src={qrTarget.qr_url}
                                            alt="QR actual"
                                            className="h-16 w-16 rounded-lg border border-zinc-200 bg-white object-contain p-1"
                                        />
                                        <span className="text-xs font-medium text-zinc-700">QR activo actualmente</span>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                            router.delete(`/settings/accounts/${qrTarget.id}/qr`, {
                                                preserveScroll: true,
                                                onSuccess: () => setQrTarget(null),
                                            })
                                        }
                                    >
                                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                        Quitar QR
                                    </Button>
                                </div>
                            )}
                            <FormField label="Imagen del QR (PNG, JPG o WEBP)" htmlFor="account-qr" required error={qrForm.errors.qr}>
                                <FileDropzone
                                    id="account-qr"
                                    accept=".png,.jpg,.jpeg,.webp"
                                    helperText="Imagen cuadrada de Yape o Plin · Máximo 2 MB"
                                    file={qrForm.data.qr}
                                    onChange={(file) => qrForm.setData('qr', file)}
                                />
                            </FormField>
                        </DialogBody>
                        <DialogFooter>
                            <Button type="button" variant="outline" onClick={() => setQrTarget(null)}>
                                Cancelar
                            </Button>
                            <Button type="submit" variant="accent" disabled={qrForm.processing || !qrForm.data.qr}>
                                <Upload className="h-4 w-4" />
                                Guardar QR
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </AppLayout>
    );
}

import { Head, router, useForm } from '@inertiajs/react';
import { Check, MessageCircle, Palette, Save, ShieldCheck, Trash2, Wallet } from 'lucide-react';
import { type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { SettingsNavBar } from '@/components/SettingsNavBar';
import { FileDropzone } from '@/components/FileDropzone';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { PANEL_THEMES, applyDocumentTheme, type PanelThemeKey } from '@/lib/themes';
import { v } from '@/lib/validation';

interface BrandProps {
    brand: {
        name: string;
        tax_id: string;
        logo_url: string | null;
        portal_color: string;
        panel_theme: string;
        portal_message: string;
        support_whatsapp: string;
    };
}

const colorSwatches = [
    { label: 'Carbón', hex: '#09090b' },
    { label: 'Grafito', hex: '#18181b' },
    { label: 'Pizarra', hex: '#0f172a' },
    { label: 'Índigo oscuro', hex: '#1e1b4b' },
    { label: 'Esmeralda oscuro', hex: '#064e3b' },
    { label: 'Borgoña', hex: '#450a0a' },
];

export default function SettingsBrand({ brand }: BrandProps) {
    const form = useForm<{
        name: string;
        tax_id: string;
        portal_color: string;
        panel_theme: PanelThemeKey;
        portal_message: string;
        support_whatsapp: string;
        logo: File | null;
    }>({
        name: brand.name,
        tax_id: brand.tax_id,
        portal_color: brand.portal_color || '#0f172a',
        panel_theme: (brand.panel_theme as PanelThemeKey) || 'cobalt',
        portal_message: brand.portal_message,
        support_whatsapp: brand.support_whatsapp,
        logo: null,
    });

    const validation = useClientValidation<typeof form.data>({
        name: [v.required('Ingresa el nombre comercial de tu empresa.'), v.minLength(2)],
        tax_id: [v.dniOrRuc()],
        support_whatsapp: [v.phone()],
    });

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        form.post('/settings/brand', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                form.setData('logo', null);
            },
        });
    };

    const previewLogo = form.data.logo ? URL.createObjectURL(form.data.logo) : brand.logo_url;

    return (
        <AppLayout
            title="Marca y portal del cliente"
            subtitle="Personaliza el logotipo, color institucional, mensaje de bienvenida y canal de soporte"
        >
            <Head title="Marca y portal" />

            <SettingsNavBar />

            <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
                <Card className="border-zinc-200 bg-white lg:col-span-7">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                            <Palette className="h-4 w-4 text-zinc-700" />
                            Identidad visual blanca
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Estos cambios se reflejan automáticamente en el Portal del Cliente y en los recibos imprimibles.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleSubmit} noValidate className="space-y-4">
                            <div className="grid gap-4 sm:grid-cols-2">
                                <FormField
                                    label="Nombre comercial"
                                    htmlFor="brand-name"
                                    required
                                    error={validation.getError('name', form.errors)}
                                >
                                    <Input
                                        id="brand-name"
                                        className={errorRing(validation.getError('name', form.errors))}
                                        value={form.data.name}
                                        onChange={(e) => {
                                            form.setData('name', e.target.value);
                                            validation.validateField('name', e.target.value);
                                        }}
                                    />
                                </FormField>
                                <FormField
                                    label="RUC (opcional)"
                                    htmlFor="brand-tax-id"
                                    error={validation.getError('tax_id', form.errors)}
                                >
                                    <Input
                                        id="brand-tax-id"
                                        placeholder="20601234567"
                                        className={errorRing(validation.getError('tax_id', form.errors))}
                                        value={form.data.tax_id}
                                        onChange={(e) => {
                                            form.setData('tax_id', e.target.value);
                                            validation.validateField('tax_id', e.target.value);
                                        }}
                                    />
                                </FormField>
                            </div>

                            <FormField
                                label="Logotipo de empresa (PNG, JPG o WEBP)"
                                htmlFor="brand-logo"
                                error={form.errors.logo}
                            >
                                <div className="space-y-2.5">
                                    {brand.logo_url && (
                                        <div className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
                                            <div className="flex items-center gap-3">
                                                <img
                                                    src={brand.logo_url}
                                                    alt="Logotipo actual"
                                                    className="h-10 w-10 rounded-lg border border-zinc-200 bg-white object-contain p-1"
                                                />
                                                <span className="text-xs font-medium text-zinc-700">
                                                    Logotipo activo en portal y recibos
                                                </span>
                                            </div>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() =>
                                                    router.delete('/settings/brand/logo', { preserveScroll: true })
                                                }
                                            >
                                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                                Quitar
                                            </Button>
                                        </div>
                                    )}
                                    <FileDropzone
                                        id="brand-logo"
                                        accept=".png,.jpg,.jpeg,.webp"
                                        helperText="PNG transparente o JPG · Máximo 2 MB"
                                        file={form.data.logo}
                                        onChange={(file) => form.setData('logo', file)}
                                    />
                                </div>
                            </FormField>

                            <FormField
                                label="Tema de color del panel administrativo"
                                error={form.errors.panel_theme}
                            >
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {PANEL_THEMES.map((theme) => {
                                        const active = form.data.panel_theme === theme.key;
                                        return (
                                            <button
                                                key={theme.key}
                                                type="button"
                                                onClick={() => {
                                                    form.setData('panel_theme', theme.key);
                                                    applyDocumentTheme(theme.key);
                                                }}
                                                className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-all cursor-pointer ${
                                                    active
                                                        ? 'border-[var(--kobra-accent)] bg-[var(--kobra-accent-soft)]'
                                                        : 'border-zinc-200 bg-white hover:border-zinc-300'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="flex -space-x-1.5 shrink-0">
                                                        <span
                                                            className="h-6 w-6 rounded-full border-2 border-white shadow-xs"
                                                            style={{ backgroundColor: theme.sidebarHex }}
                                                        />
                                                        <span
                                                            className="h-6 w-6 rounded-full border-2 border-white shadow-xs"
                                                            style={{ backgroundColor: theme.accentHex }}
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-xs font-semibold text-zinc-900">
                                                            {theme.label}
                                                        </p>
                                                        <p className="truncate text-[11px] text-zinc-500">
                                                            {theme.description}
                                                        </p>
                                                    </div>
                                                </div>
                                                {active && (
                                                    <span
                                                        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
                                                        style={{ backgroundColor: theme.accentHex }}
                                                    >
                                                        <Check className="h-3 w-3" />
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </FormField>

                            <FormField
                                label="Color de cabecera del portal"
                                htmlFor="brand-color"
                                error={form.errors.portal_color}
                            >
                                <div className="space-y-2.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {colorSwatches.map((swatch) => {
                                            const active = form.data.portal_color.toLowerCase() === swatch.hex;
                                            return (
                                                <button
                                                    key={swatch.hex}
                                                    type="button"
                                                    onClick={() => form.setData('portal_color', swatch.hex)}
                                                    className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                                                        active
                                                            ? 'border-zinc-900 bg-zinc-100 text-zinc-900'
                                                            : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                                                    }`}
                                                >
                                                    <span
                                                        className="flex h-4 w-4 items-center justify-center rounded-full text-white"
                                                        style={{ backgroundColor: swatch.hex }}
                                                    >
                                                        {active && <Check className="h-2.5 w-2.5" />}
                                                    </span>
                                                    {swatch.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="color"
                                            value={form.data.portal_color}
                                            onChange={(e) => form.setData('portal_color', e.target.value)}
                                            className="h-9 w-12 cursor-pointer rounded-lg border border-zinc-200 bg-white p-1"
                                            aria-label="Selector de color personalizado"
                                        />
                                        <Input
                                            id="brand-color"
                                            className="max-w-[140px] font-mono text-xs"
                                            value={form.data.portal_color}
                                            onChange={(e) => form.setData('portal_color', e.target.value)}
                                        />
                                    </div>
                                </div>
                            </FormField>

                            <FormField
                                label="WhatsApp de soporte al cliente"
                                htmlFor="brand-whatsapp"
                                error={validation.getError('support_whatsapp', form.errors)}
                            >
                                <Input
                                    id="brand-whatsapp"
                                    placeholder="Ej. 987654321"
                                    className={errorRing(validation.getError('support_whatsapp', form.errors))}
                                    value={form.data.support_whatsapp}
                                    onChange={(e) => {
                                        form.setData('support_whatsapp', e.target.value);
                                        validation.validateField('support_whatsapp', e.target.value);
                                    }}
                                />
                            </FormField>

                            <FormField
                                label="Mensaje de bienvenida en el portal"
                                htmlFor="brand-message"
                                error={form.errors.portal_message}
                            >
                                <Textarea
                                    id="brand-message"
                                    rows={3}
                                    placeholder="Revisa tus cuotas, descarga tus recibos y reporta tus pagos por Yape, Plin o transferencia en segundos."
                                    value={form.data.portal_message}
                                    onChange={(e) => form.setData('portal_message', e.target.value)}
                                />
                            </FormField>

                            <div className="flex justify-end pt-2">
                                <Button type="submit" variant="accent" disabled={form.processing}>
                                    <Save className="h-4 w-4" />
                                    {form.processing ? 'Guardando...' : 'Guardar identidad'}
                                </Button>
                            </div>
                        </form>
                    </CardContent>
                </Card>

                <div className="space-y-4 lg:col-span-5 lg:sticky lg:top-6">
                    <Card className="overflow-hidden border-zinc-200 bg-white">
                        <CardHeader className="pb-3">
                            <CardTitle className="text-sm font-semibold">Vista previa del portal</CardTitle>
                            <CardDescription className="text-xs">
                                Así verán tus clientes su enlace de estado de cuenta.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="p-0">
                            <div
                                className="space-y-4 p-5 text-white transition-colors"
                                style={{ backgroundColor: form.data.portal_color || '#09090b' }}
                            >
                                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                                    <div className="flex items-center gap-2.5">
                                        {previewLogo ? (
                                            <img
                                                src={previewLogo}
                                                alt="Logo"
                                                className="h-9 w-9 rounded-lg bg-white object-contain p-1"
                                            />
                                        ) : (
                                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-zinc-950">
                                                <Wallet className="h-4 w-4" />
                                            </div>
                                        )}
                                        <div>
                                            <p className="text-sm font-bold text-white">
                                                {form.data.name || 'Tu empresa'}
                                            </p>
                                            <p className="text-[11px] text-white/70">
                                                Portal de estado de cuenta
                                                {form.data.tax_id ? ` · RUC ${form.data.tax_id}` : ''}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[10px] text-white/80">
                                        <ShieldCheck className="h-3 w-3 text-emerald-400" />
                                        Seguro
                                    </span>
                                </div>

                                <div className="space-y-1.5">
                                    <p className="text-base font-bold text-white">Hola, Cliente de ejemplo</p>
                                    <p className="text-xs leading-relaxed text-white/75">
                                        {form.data.portal_message.trim() ||
                                            'Revisa tus cuotas, descarga tus recibos internos y reporta tus pagos por Yape, Plin o transferencia en segundos.'}
                                    </p>
                                </div>

                                {form.data.support_whatsapp.trim() !== '' && (
                                    <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium text-white">
                                        <MessageCircle className="h-3.5 w-3.5 text-emerald-300" />
                                        Soporte WhatsApp · {form.data.support_whatsapp}
                                    </div>
                                )}
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </AppLayout>
    );
}

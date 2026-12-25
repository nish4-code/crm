import { Head, router, useForm, usePage } from '@inertiajs/react';
import { KeyRound, Plus, Send, Trash2, Webhook } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { SettingsNavBar } from '@/components/SettingsNavBar';
import { DataTableShell, TableEmptyRow, getRowNumber, useTableSelection } from '@/components/DataTableShell';
import { FormField, errorRing, useClientValidation } from '@/components/FormField';
import { formatEventLabel } from '@/lib/labels';
import { v } from '@/lib/validation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import type { SharedProps } from '@/types';

interface WebhookItem {
    id: string;
    name: string;
    url: string;
    secret_preview: string;
    events: string[];
    is_active: boolean;
    deliveries_count: number;
    last_sent_at: string | null;
    last_http_status: number | null;
}

interface DeliveryItem {
    id: string;
    endpoint_name: string;
    event: string;
    http_status: number | null;
    succeeded: boolean;
    response_body: string | null;
    created_at: string | null;
}

interface ApiTokenItem {
    id: string;
    name: string;
    token_prefix: string;
    abilities: string[];
    is_active: boolean;
    last_used_at: string | null;
}

interface IntegrationsProps {
    webhooks: WebhookItem[];
    deliveries: DeliveryItem[];
    apiTokens: ApiTokenItem[];
}

const availableEvents = [
    { key: 'payment.reconciled', label: 'Pago conciliado' },
    { key: 'debt.paid', label: 'Deuda pagada' },
    { key: 'debt.overdue', label: 'Deuda vencida' },
    { key: 'subscription.suspended', label: 'Suscripción suspendida' },
];

export default function IntegrationsSettings({ webhooks, deliveries, apiTokens }: IntegrationsProps) {
    const { props } = usePage<SharedProps>();
    const generatedSecret = props.flash?.generated_token;
    const generatedName = props.flash?.generated_device_name;

    const [open, setOpen] = useState(false);
    const tokenForm = useForm({ name: '' });
    const webhooksSelection = useTableSelection(webhooks.map((w) => w.id));
    const tokensSelection = useTableSelection(apiTokens.map((t) => t.id));
    const deliveriesSelection = useTableSelection(deliveries.map((e) => e.id));

    const form = useForm({
        name: '',
        url: '',
        events: ['payment.reconciled', 'debt.paid'] as string[],
    });

    const validation = useClientValidation<typeof form.data>({
        name: [v.required('Ingresa el nombre del endpoint.'), v.minLength(3)],
        url: [v.required('Ingresa la URL destino HTTPS.'), v.url()],
        events: [v.required('Selecciona al menos un evento.')],
    });

    const toggleEvent = (key: string) => {
        const exists = form.data.events.includes(key);
        form.setData(
            'events',
            exists ? form.data.events.filter((e) => e !== key) : [...form.data.events, key]
        );
    };

    const handleCreate = (event: FormEvent) => {
        event.preventDefault();
        if (!validation.validate(form.data)) return;
        form.post('/settings/integrations/webhooks', {
            onSuccess: () => {
                form.reset('name', 'url');
                validation.clear();
                setOpen(false);
            },
        });
    };

    return (
        <AppLayout
            title="Integraciones y webhooks"
            subtitle="Eventos firmados con HMAC-SHA256 para conectar MikroTik, ERPs o sistemas contables"
            actions={
                <Dialog open={open} onOpenChange={setOpen}>
                    <DialogTrigger asChild>
                        <Button variant="accent" size="sm">
                            <Plus className="h-4 w-4" />
                            Nuevo webhook
                        </Button>
                    </DialogTrigger>
                    <DialogContent>
                        <DialogHeader
                            icon={<Webhook className="h-4 w-4" />}
                            badge="HMAC-SHA256"
                        >
                            <DialogTitle>Registrar endpoint webhook</DialogTitle>
                            <DialogDescription>
                                Cada solicitud incluirá la cabecera X-Kobra-Signature firmada con HMAC-SHA256.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleCreate} noValidate>
                            <DialogBody>
                                <FormField
                                    label="Nombre"
                                    htmlFor="wh-name"
                                    required
                                    error={validation.getError('name', form.errors)}
                                >
                                    <Input
                                        id="wh-name"
                                        placeholder="Ej. Reconexión MikroTik / SmartOLT"
                                        className={errorRing(validation.getError('name', form.errors))}
                                        value={form.data.name}
                                        onChange={(e) => {
                                            form.setData('name', e.target.value);
                                            validation.validateField('name', e.target.value);
                                        }}
                                    />
                                </FormField>
                                <FormField
                                    label="URL destino (HTTPS)"
                                    htmlFor="wh-url"
                                    required
                                    error={validation.getError('url', form.errors)}
                                >
                                    <Input
                                        id="wh-url"
                                        type="url"
                                        placeholder="https://api.tuempresa.pe/webhooks/kobra"
                                        className={errorRing(validation.getError('url', form.errors))}
                                        value={form.data.url}
                                        onChange={(e) => {
                                            form.setData('url', e.target.value);
                                            validation.validateField('url', e.target.value);
                                        }}
                                    />
                                </FormField>
                                <FormField
                                    label="Eventos suscritos"
                                    required
                                    error={validation.getError('events', form.errors)}
                                >
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        {availableEvents.map((ev) => {
                                            const active = form.data.events.includes(ev.key);
                                            return (
                                                <label
                                                    key={ev.key}
                                                    htmlFor={`ev-${ev.key}`}
                                                    className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors cursor-pointer ${
                                                        active
                                                            ? 'border-zinc-900 bg-zinc-50'
                                                            : 'border-zinc-200 bg-white hover:bg-zinc-50/60'
                                                    }`}
                                                >
                                                    <Checkbox
                                                        id={`ev-${ev.key}`}
                                                        checked={active}
                                                        onCheckedChange={() => toggleEvent(ev.key)}
                                                        className="mt-0.5"
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-zinc-900">{ev.label}</p>
                                                        <p className="font-mono text-[11px] text-zinc-500">{ev.key}</p>
                                                    </div>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </FormField>
                            </DialogBody>
                            <DialogFooter>
                                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                                    Cancelar
                                </Button>
                                <Button type="submit" variant="accent" disabled={form.processing}>
                                    Guardar webhook
                                </Button>
                            </DialogFooter>
                        </form>
                    </DialogContent>
                </Dialog>
            }
        >
            <Head title="Integraciones y webhooks" />

            <SettingsNavBar />

            <div className="space-y-6">
                {generatedSecret && (
                    <Card className="border-zinc-300 bg-zinc-50">
                        <CardContent className="space-y-1.5 p-4 text-xs">
                            <p className="font-semibold text-zinc-900">
                                Secreto generado para {generatedName}
                            </p>
                            <p className="font-mono text-zinc-800 break-all">{generatedSecret}</p>
                        </CardContent>
                    </Card>
                )}

                <DataTableShell
                    title="Endpoints configurados"
                    description="Notificaciones push hacia servicios externos en tiempo real"
                    selectedCount={webhooksSelection.selectedIds.length}
                    onClearSelection={webhooksSelection.clearSelection}
                    totalCount={webhooks.length}
                    itemLabel="endpoints"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={webhooksSelection.allChecked}
                                        onCheckedChange={(c) => webhooksSelection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todos los webhooks"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Endpoint</TableHead>
                                <TableHead>Eventos</TableHead>
                                <TableHead>Último envío</TableHead>
                                <TableHead>Estado</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {webhooks.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={7}
                                    icon={<Webhook className="h-7 w-7" />}
                                    title="No hay webhooks configurados todavía"
                                    description="Crea un endpoint para recibir notificaciones firmadas con HMAC-SHA256."
                                />
                            ) : (
                                webhooks.map((w, index) => {
                                    const checked = webhooksSelection.selectedIds.includes(w.id);
                                    return (
                                        <TableRow key={w.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => webhooksSelection.toggleRow(w.id)}
                                                    aria-label={`Seleccionar webhook ${w.name}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index)}
                                            </TableCell>
                                            <TableCell>
                                                <p className="font-semibold text-zinc-900">{w.name}</p>
                                                <p className="font-mono text-[11px] text-zinc-500">{w.url}</p>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {w.events.map((ev) => (
                                                        <Badge key={ev} variant="outline">
                                                            {formatEventLabel(ev)}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-500">
                                                {w.last_sent_at ?? 'Sin envíos'}
                                                {w.last_http_status !== null ? ` (HTTP ${w.last_http_status})` : ''}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={w.is_active ? 'success' : 'default'}>
                                                    {w.is_active ? 'Activo' : 'Pausado'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            router.post(
                                                                `/settings/integrations/webhooks/${w.id}/test`,
                                                                {},
                                                                { preserveScroll: true }
                                                            )
                                                        }
                                                    >
                                                        <Send className="h-3.5 w-3.5" />
                                                        Probar
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="ghost"
                                                        onClick={() =>
                                                            router.patch(
                                                                `/settings/integrations/webhooks/${w.id}/toggle`,
                                                                {},
                                                                { preserveScroll: true }
                                                            )
                                                        }
                                                    >
                                                        {w.is_active ? 'Pausar' : 'Activar'}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8"
                                                        onClick={() =>
                                                            router.delete(`/settings/integrations/webhooks/${w.id}`, {
                                                                preserveScroll: true,
                                                            })
                                                        }
                                                        aria-label="Eliminar webhook"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>

                <DataTableShell
                    title="Llaves API pública v1"
                    description="Usa Bearer token en /api/v1/clients, /api/v1/debts y /api/v1/payments"
                    toolbarRight={
                        <form
                            onSubmit={(e) => {
                                e.preventDefault();
                                tokenForm.post('/settings/integrations/api-tokens', {
                                    preserveScroll: true,
                                    onSuccess: () => tokenForm.reset(),
                                });
                            }}
                            className="flex w-full flex-wrap items-center gap-2 sm:w-auto"
                        >
                            <Input
                                placeholder="Nombre de integración (ej. ERP)"
                                value={tokenForm.data.name}
                                onChange={(e) => tokenForm.setData('name', e.target.value)}
                                className="h-8 w-full text-xs sm:w-56"
                                required
                            />
                            <Button type="submit" size="sm" variant="accent" disabled={tokenForm.processing}>
                                Generar llave
                            </Button>
                        </form>
                    }
                    selectedCount={tokensSelection.selectedIds.length}
                    onClearSelection={tokensSelection.clearSelection}
                    totalCount={apiTokens.length}
                    itemLabel="llaves"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={tokensSelection.allChecked}
                                        onCheckedChange={(c) => tokensSelection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todas las llaves API"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Nombre</TableHead>
                                <TableHead>Prefijo</TableHead>
                                <TableHead>Último uso</TableHead>
                                <TableHead className="text-right">Acciones</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {apiTokens.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={6}
                                    icon={<KeyRound className="h-7 w-7" />}
                                    title="Sin llaves API generadas todavía"
                                    description="Crea una llave para autenticar integraciones externas."
                                />
                            ) : (
                                apiTokens.map((t, index) => {
                                    const checked = tokensSelection.selectedIds.includes(t.id);
                                    return (
                                        <TableRow key={t.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => tokensSelection.toggleRow(t.id)}
                                                    aria-label={`Seleccionar llave ${t.name}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index)}
                                            </TableCell>
                                            <TableCell className="font-semibold text-zinc-900">{t.name}</TableCell>
                                            <TableCell className="font-mono text-xs text-zinc-600">
                                                {t.token_prefix}...
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-500">
                                                {t.last_used_at ?? 'Sin uso'}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() =>
                                                        router.delete(`/settings/integrations/api-tokens/${t.id}`, {
                                                            preserveScroll: true,
                                                        })
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                                    Revocar
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>

                <DataTableShell
                    title="Registro reciente de entregas"
                    description="Historial de envíos HTTP realizados hacia tus webhooks"
                    selectedCount={deliveriesSelection.selectedIds.length}
                    onClearSelection={deliveriesSelection.clearSelection}
                    totalCount={deliveries.length}
                    itemLabel="entregas"
                >
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-10">
                                    <Checkbox
                                        checked={deliveriesSelection.allChecked}
                                        onCheckedChange={(c) => deliveriesSelection.toggleAll(Boolean(c))}
                                        aria-label="Seleccionar todas las entregas"
                                    />
                                </TableHead>
                                <TableHead className="w-12">#</TableHead>
                                <TableHead>Fecha</TableHead>
                                <TableHead>Endpoint</TableHead>
                                <TableHead>Evento</TableHead>
                                <TableHead>HTTP</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {deliveries.length === 0 ? (
                                <TableEmptyRow
                                    colSpan={6}
                                    title="Aún no hay entregas registradas"
                                />
                            ) : (
                                deliveries.map((e, index) => {
                                    const checked = deliveriesSelection.selectedIds.includes(e.id);
                                    return (
                                        <TableRow key={e.id} className={checked ? 'bg-zinc-100/70' : ''}>
                                            <TableCell>
                                                <Checkbox
                                                    checked={checked}
                                                    onCheckedChange={() => deliveriesSelection.toggleRow(e.id)}
                                                    aria-label={`Seleccionar entrega ${e.id}`}
                                                />
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-400">
                                                {getRowNumber(index)}
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-zinc-500">
                                                {e.created_at ?? '-'}
                                            </TableCell>
                                            <TableCell className="font-medium text-zinc-900">{e.endpoint_name}</TableCell>
                                            <TableCell className="text-xs text-zinc-700">{formatEventLabel(e.event)}</TableCell>
                                            <TableCell>
                                                <Badge variant={e.succeeded ? 'success' : 'destructive'}>
                                                    HTTP {e.http_status ?? 0}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </DataTableShell>
            </div>
        </AppLayout>
    );
}

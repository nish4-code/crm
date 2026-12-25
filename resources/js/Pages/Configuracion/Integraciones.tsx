import { Head, router, useForm, usePage } from '@inertiajs/react';
import { Plus, Send, Trash2, Webhook } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConfigNavBar } from '@/components/ConfigNavBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import type { SharedProps } from '@/types';

interface WebhookItem {
    id: number;
    nombre: string;
    url: string;
    secret_preview: string;
    eventos: string[];
    activo: boolean;
    entregas_count: number;
    ultimo_envio_at: string | null;
    ultimo_estado_http: number | null;
}

interface EntregaItem {
    id: number;
    endpoint_nombre: string;
    evento: string;
    estado_http: number | null;
    exitoso: boolean;
    respuesta: string | null;
    created_at: string | null;
}

interface IntegracionesProps {
    webhooks: WebhookItem[];
    entregas: EntregaItem[];
}

const availableEvents = [
    { key: 'pago.conciliado', label: 'Pago conciliado' },
    { key: 'deuda.pagada', label: 'Deuda pagada' },
    { key: 'deuda.vencida', label: 'Deuda vencida' },
    { key: 'suscripcion.suspendida', label: 'Suscripción suspendida' },
];

export default function IntegracionesConfig({ webhooks, entregas }: IntegracionesProps) {
    const { props } = usePage<SharedProps>();
    const generatedSecret = props.flash?.generated_token;
    const generatedName = props.flash?.generated_device_name;

    const [open, setOpen] = useState(false);

    const form = useForm({
        nombre: '',
        url: '',
        eventos: ['pago.conciliado', 'deuda.pagada'] as string[],
    });

    const toggleEvento = (key: string) => {
        const exists = form.data.eventos.includes(key);
        form.setData(
            'eventos',
            exists ? form.data.eventos.filter((e) => e !== key) : [...form.data.eventos, key]
        );
    };

    const handleCreate = (event: FormEvent) => {
        event.preventDefault();
        form.post('/configuracion/integraciones/webhooks', {
            onSuccess: () => {
                form.reset('nombre', 'url');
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
                        <DialogHeader>
                            <DialogTitle>Registrar endpoint webhook</DialogTitle>
                            <DialogDescription>
                                Cada solicitud incluirá la cabecera X-Cobros-Signature firmada con HMAC-SHA256.
                            </DialogDescription>
                        </DialogHeader>
                        <form onSubmit={handleCreate} className="space-y-4">
                            <div className="space-y-1.5">
                                <Label htmlFor="wh-nombre">Nombre</Label>
                                <Input
                                    id="wh-nombre"
                                    placeholder="Ej. Reconexión MikroTik / SmartOLT"
                                    value={form.data.nombre}
                                    onChange={(e) => form.setData('nombre', e.target.value)}
                                    required
                                />
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor="wh-url">URL destino (HTTPS)</Label>
                                <Input
                                    id="wh-url"
                                    type="url"
                                    placeholder="https://api.tuempresa.pe/webhooks/cobros"
                                    value={form.data.url}
                                    onChange={(e) => form.setData('url', e.target.value)}
                                    required
                                />
                            </div>
                            <div className="space-y-2">
                                <Label>Eventos suscritos</Label>
                                <div className="space-y-2 rounded-lg border border-neutral-200 p-3">
                                    {availableEvents.map((ev) => (
                                        <div key={ev.key} className="flex items-center gap-2">
                                            <Checkbox
                                                id={`ev-${ev.key}`}
                                                checked={form.data.eventos.includes(ev.key)}
                                                onCheckedChange={() => toggleEvento(ev.key)}
                                            />
                                            <Label htmlFor={`ev-${ev.key}`} className="text-xs font-normal cursor-pointer">
                                                {ev.label} ({ev.key})
                                            </Label>
                                        </div>
                                    ))}
                                </div>
                            </div>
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

            <ConfigNavBar />

            <div className="space-y-6">
                {generatedSecret && (
                    <Card className="border-orange-300 bg-orange-50/70">
                        <CardContent className="space-y-1.5 p-4 text-xs">
                            <p className="font-semibold text-neutral-900">
                                Secreto HMAC generado para {generatedName}
                            </p>
                            <p className="font-mono text-neutral-800 break-all">{generatedSecret}</p>
                        </CardContent>
                    </Card>
                )}

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-sm">
                            <Webhook className="h-4 w-4 text-orange-600" />
                            Endpoints configurados ({webhooks.length})
                        </CardTitle>
                        <CardDescription>
                            Notificaciones push hacia servicios externos en tiempo real
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Endpoint</TableHead>
                                    <TableHead>Eventos</TableHead>
                                    <TableHead>Último envío</TableHead>
                                    <TableHead>Estado</TableHead>
                                    <TableHead className="text-right">Acciones</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {webhooks.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={5} className="py-10 text-center text-xs text-neutral-500">
                                            No hay webhooks configurados todavía.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    webhooks.map((w) => (
                                        <TableRow key={w.id}>
                                            <TableCell>
                                                <p className="font-semibold text-neutral-900">{w.nombre}</p>
                                                <p className="font-mono text-[11px] text-neutral-500">{w.url}</p>
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex flex-wrap gap-1">
                                                    {w.eventos.map((ev) => (
                                                        <Badge key={ev} variant="outline">
                                                            {ev}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </TableCell>
                                            <TableCell className="text-xs tabular-nums text-neutral-500">
                                                {w.ultimo_envio_at ?? 'Sin envíos'}
                                                {w.ultimo_estado_http !== null ? ` (HTTP ${w.ultimo_estado_http})` : ''}
                                            </TableCell>
                                            <TableCell>
                                                <Badge variant={w.activo ? 'success' : 'default'}>
                                                    {w.activo ? 'Activo' : 'Pausado'}
                                                </Badge>
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        variant="outline"
                                                        onClick={() =>
                                                            router.post(`/configuracion/integraciones/webhooks/${w.id}/test`, {}, { preserveScroll: true })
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
                                                            router.patch(`/configuracion/integraciones/webhooks/${w.id}/toggle`, {}, { preserveScroll: true })
                                                        }
                                                    >
                                                        {w.activo ? 'Pausar' : 'Activar'}
                                                    </Button>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8"
                                                        onClick={() =>
                                                            router.delete(`/configuracion/integraciones/webhooks/${w.id}`, { preserveScroll: true })
                                                        }
                                                        aria-label="Eliminar webhook"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle className="text-sm">Registro reciente de entregas</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Fecha</TableHead>
                                    <TableHead>Endpoint</TableHead>
                                    <TableHead>Evento</TableHead>
                                    <TableHead>HTTP</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {entregas.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-8 text-center text-xs text-neutral-500">
                                            Aún no hay entregas registradas.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    entregas.map((e) => (
                                        <TableRow key={e.id}>
                                            <TableCell className="text-xs tabular-nums text-neutral-500">
                                                {e.created_at ?? '-'}
                                            </TableCell>
                                            <TableCell className="font-medium text-neutral-900">{e.endpoint_nombre}</TableCell>
                                            <TableCell className="font-mono text-xs">{e.evento}</TableCell>
                                            <TableCell>
                                                <Badge variant={e.exitoso ? 'success' : 'destructive'}>
                                                    HTTP {e.estado_http ?? 0}
                                                </Badge>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </div>
        </AppLayout>
    );
}

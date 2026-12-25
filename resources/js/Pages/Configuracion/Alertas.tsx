import { Head, router, useForm } from '@inertiajs/react';
import { BellRing, Eye, EyeOff, Mail, Save, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import AppLayout from '@/Layouts/AppLayout';
import { ConfigNavBar } from '@/components/ConfigNavBar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Textarea } from '@/components/ui/textarea';

interface UsuarioDestinatario {
    id: string;
    name: string;
    email: string;
    rol: string;
}

interface AlertaHistorialItem {
    id: string;
    asunto: string;
    evento_origen: string;
    canales: string[];
    created_at: string | null;
}

interface AlertasProps {
    config: {
        correo_habilitado: boolean;
        correo_remitente_nombre: string;
        correo_remitente_email: string;
        usuarios_destinatarios: string[];
        correos_adicionales: string;
        telegram_habilitado: boolean;
        telegram_bot_token: string;
        telegram_chat_id: string;
        eventos: string[];
    };
    usuarios: UsuarioDestinatario[];
    historial: AlertaHistorialItem[];
    mailDriver: string;
}

const eventOptions = [
    {
        key: 'pago.auto_conciliado',
        label: 'Pago auto-conciliado',
        desc: 'Cuando un Yape, Plin o transferencia coincide automáticamente con una deuda.',
    },
    {
        key: 'pago.en_revision',
        label: 'Pago en revisión',
        desc: 'Cuando ingresa un pago nuevo que requiere asignación manual del equipo.',
    },
    {
        key: 'pago.manual',
        label: 'Pago manual en caja',
        desc: 'Cuando un operador registra un abono en efectivo, transferencia o saldo a favor.',
    },
];

export default function AlertasConfig({ config, usuarios, historial, mailDriver }: AlertasProps) {
    const [showToken, setShowToken] = useState(false);

    const form = useForm({
        correo_habilitado: config.correo_habilitado,
        correo_remitente_nombre: config.correo_remitente_nombre,
        correo_remitente_email: config.correo_remitente_email,
        usuarios_destinatarios: config.usuarios_destinatarios,
        correos_adicionales: config.correos_adicionales,
        telegram_habilitado: config.telegram_habilitado,
        telegram_bot_token: config.telegram_bot_token,
        telegram_chat_id: config.telegram_chat_id,
        eventos: config.eventos,
    });

    const toggleEvento = (key: string) => {
        const exists = form.data.eventos.includes(key);
        form.setData(
            'eventos',
            exists ? form.data.eventos.filter((e) => e !== key) : [...form.data.eventos, key]
        );
    };

    const toggleUsuario = (userId: string) => {
        const exists = form.data.usuarios_destinatarios.includes(userId);
        form.setData(
            'usuarios_destinatarios',
            exists
                ? form.data.usuarios_destinatarios.filter((id) => id !== userId)
                : [...form.data.usuarios_destinatarios, userId]
        );
    };

    const handleSubmit = (event: FormEvent) => {
        event.preventDefault();
        form.put('/configuracion/alertas', { preserveScroll: true });
    };

    return (
        <AppLayout
            title="Alertas y envíos de pagos"
            subtitle="Elige a qué personas del equipo y a qué chat de Telegram avisar cada vez que se registre un pago"
            actions={
                <Button
                    type="button"
                    variant="accent"
                    size="sm"
                    disabled={form.processing}
                    onClick={() => form.put('/configuracion/alertas', { preserveScroll: true })}
                >
                    <Save className="h-3.5 w-3.5" />
                    Guardar configuración
                </Button>
            }
        >
            <Head title="Kobra · Alertas y envíos" />

            <ConfigNavBar />

            <form onSubmit={handleSubmit} className="space-y-5">
                <Card className="border-zinc-200 bg-white">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                            <BellRing className="h-4 w-4 text-emerald-600" />
                            Eventos que disparan aviso automático
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Marca qué movimientos de pago deben notificarse por correo y Telegram
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 md:grid-cols-3">
                        {eventOptions.map((ev) => {
                            const checked = form.data.eventos.includes(ev.key);
                            return (
                                <label
                                    key={ev.key}
                                    htmlFor={`ev-${ev.key}`}
                                    className="flex items-start gap-3 rounded-xl border border-zinc-200 p-3.5 transition-colors hover:bg-zinc-50 cursor-pointer"
                                >
                                    <Checkbox
                                        id={`ev-${ev.key}`}
                                        checked={checked}
                                        onCheckedChange={() => toggleEvento(ev.key)}
                                    />
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-semibold text-zinc-900">{ev.label}</p>
                                        <p className="text-[11px] text-zinc-500">{ev.desc}</p>
                                    </div>
                                </label>
                            );
                        })}
                    </CardContent>
                </Card>

                <div className="grid gap-5 xl:grid-cols-12">
                    <Card className="border-zinc-200 bg-white xl:col-span-7">
                        <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                    <Mail className="h-4 w-4 text-emerald-600" />
                                    Alertas por correo electrónico
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Motor actual: <span className="font-mono">{mailDriver}</span> · Selecciona los destinatarios
                                </CardDescription>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                    router.post('/configuracion/alertas/test-correo', {}, { preserveScroll: true })
                                }
                            >
                                <Send className="h-3.5 w-3.5 text-emerald-600" />
                                Enviar prueba
                            </Button>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
                                <Checkbox
                                    id="correo-habilitado"
                                    checked={form.data.correo_habilitado}
                                    onCheckedChange={(c) => form.setData('correo_habilitado', Boolean(c))}
                                />
                                <Label htmlFor="correo-habilitado" className="text-xs font-semibold text-zinc-900 cursor-pointer">
                                    Activar envío automático de correos al registrarse un pago
                                </Label>
                            </div>

                            <div className="grid gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label htmlFor="rem-nombre" className="text-xs">Nombre del remitente</Label>
                                    <Input
                                        id="rem-nombre"
                                        placeholder="Kobra Tesorería"
                                        value={form.data.correo_remitente_nombre}
                                        onChange={(e) => form.setData('correo_remitente_nombre', e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="rem-email" className="text-xs">Correo remitente (opcional)</Label>
                                    <Input
                                        id="rem-email"
                                        type="email"
                                        placeholder="alertas@tuempresa.pe"
                                        value={form.data.correo_remitente_email}
                                        onChange={(e) => form.setData('correo_remitente_email', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-semibold text-zinc-800">
                                    ¿A quiénes del equipo les debe llegar? ({form.data.usuarios_destinatarios.length} seleccionados)
                                </Label>
                                <div className="max-h-52 divide-y divide-zinc-100 overflow-y-auto rounded-xl border border-zinc-200">
                                    {usuarios.map((u) => {
                                        const checked = form.data.usuarios_destinatarios.includes(u.id);
                                        return (
                                            <label
                                                key={u.id}
                                                htmlFor={`dest-user-${u.id}`}
                                                className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-zinc-50 cursor-pointer"
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <Checkbox
                                                        id={`dest-user-${u.id}`}
                                                        checked={checked}
                                                        onCheckedChange={() => toggleUsuario(u.id)}
                                                    />
                                                    <div className="min-w-0">
                                                        <p className="truncate text-xs font-semibold text-zinc-900">
                                                            {u.name}
                                                        </p>
                                                        <p className="truncate text-[11px] text-zinc-500">{u.email}</p>
                                                    </div>
                                                </div>
                                                <Badge variant="outline">{u.rol}</Badge>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="correos-extra" className="text-xs">
                                    Correos adicionales (separados por coma)
                                </Label>
                                <Textarea
                                    id="correos-extra"
                                    rows={2}
                                    placeholder="gerencia@tuempresa.pe, contador@tuempresa.pe"
                                    value={form.data.correos_adicionales}
                                    onChange={(e) => form.setData('correos_adicionales', e.target.value)}
                                />
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-zinc-200 bg-white xl:col-span-5">
                        <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-sm font-bold text-zinc-900">
                                    <Send className="h-4 w-4 text-emerald-600" />
                                    Alertas por Telegram
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Envía avisos al instante a un chat personal o grupo de tesorería
                                </CardDescription>
                            </div>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                    router.post('/configuracion/alertas/test-telegram', {}, { preserveScroll: true })
                                }
                            >
                                <Send className="h-3.5 w-3.5 text-emerald-600" />
                                Probar
                            </Button>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="flex items-center gap-2.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
                                <Checkbox
                                    id="tg-habilitado"
                                    checked={form.data.telegram_habilitado}
                                    onCheckedChange={(c) => form.setData('telegram_habilitado', Boolean(c))}
                                />
                                <Label htmlFor="tg-habilitado" className="text-xs font-semibold text-zinc-900 cursor-pointer">
                                    Activar avisos automáticos por bot de Telegram
                                </Label>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="tg-token" className="text-xs">Bot Token (obtenido en @BotFather)</Label>
                                <div className="relative">
                                    <Input
                                        id="tg-token"
                                        type={showToken ? 'text' : 'password'}
                                        placeholder="123456789:AAH..."
                                        value={form.data.telegram_bot_token}
                                        onChange={(e) => form.setData('telegram_bot_token', e.target.value)}
                                        className="pr-10 font-mono text-xs"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowToken((p) => !p)}
                                        className="absolute inset-y-0 right-0 flex items-center px-3 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                                    >
                                        {showToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </button>
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="tg-chat" className="text-xs">Chat ID (usuario o grupo)</Label>
                                <Input
                                    id="tg-chat"
                                    placeholder="-1001234567890"
                                    value={form.data.telegram_chat_id}
                                    onChange={(e) => form.setData('telegram_chat_id', e.target.value)}
                                    className="font-mono text-xs"
                                />
                            </div>

                            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-[11px] leading-relaxed text-zinc-600 space-y-1">
                                <p className="font-semibold text-zinc-900">¿Cómo conectarlo en 1 minuto?</p>
                                <p>1. Crea un bot en Telegram con @BotFather y copia el token.</p>
                                <p>2. Agrega el bot a tu grupo de cobranzas o escríbele /start.</p>
                                <p>3. Coloca el Chat ID, guarda los cambios y pulsa Probar.</p>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <Card className="overflow-hidden border-zinc-200 bg-white">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-bold text-zinc-900">
                            Historial reciente de alertas enviadas ({historial.length})
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Fecha</TableHead>
                                    <TableHead>Asunto</TableHead>
                                    <TableHead>Evento</TableHead>
                                    <TableHead>Canales</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {historial.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-8 text-center text-xs text-zinc-500">
                                            Aún no se han disparado alertas automáticas.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    historial.map((h) => (
                                        <TableRow key={h.id}>
                                            <TableCell className="text-xs tabular-nums text-zinc-500">
                                                {h.created_at ?? '-'}
                                            </TableCell>
                                            <TableCell className="font-medium text-zinc-900">{h.asunto}</TableCell>
                                            <TableCell className="font-mono text-xs text-zinc-600">
                                                {h.evento_origen}
                                            </TableCell>
                                            <TableCell>
                                                <div className="flex gap-1">
                                                    {h.canales.map((c) => (
                                                        <Badge key={c} variant="accent">
                                                            {c}
                                                        </Badge>
                                                    ))}
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                )}
                            </TableBody>
                        </Table>
                    </CardContent>
                </Card>
            </form>
        </AppLayout>
    );
}

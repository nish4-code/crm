import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Ban,
    Banknote,
    Copy,
    ExternalLink,
    Play,
    Plus,
    Send,
    Trash2,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import AppLayout from '@/Layouts/AppLayout';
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
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { formatFechaCorta, formatSoles, todayLimaIso } from '@/lib/utils';

interface ClienteShowProps {
    cliente: {
        id: string;
        nombre_completo: string;
        documento: string | null;
        telefono: string | null;
        notas: string | null;
        activo: boolean;
        saldo_favor_cents: number;
        portal_url: string | null;
        aliases: Array<{
            id: string;
            alias_original: string;
            alias_normalizado: string;
            origen: string;
        }>;
    };
    resumen: {
        pendiente_cents: number;
        vencido_cents: number;
        pagado_cents: number;
        suscripciones_activas: number;
    };
    deudas: Array<{
        id: string;
        concepto: string;
        monto_cents: number;
        monto_pagado_cents: number;
        saldo_pendiente_cents: number;
        vencimiento: string;
        vencida: boolean;
        estado: string;
    }>;
    suscripciones: Array<{
        id: string;
        plan_nombre: string;
        periodicidad: string;
        monto_cents: number;
        estado: string;
        proximo_vencimiento: string;
    }>;
    notificaciones: Array<{
        id: string;
        canal: string;
        destino: string;
        mensaje: string;
        estado: string;
        deuda_concepto: string;
        enviada_at: string | null;
    }>;
    gestiones?: Array<{
        id: string;
        canal: string;
        resultado: string;
        resumen: string;
        proximo_contacto_at: string | null;
        usuario: string;
        created_at: string | null;
    }>;
}

export default function ClientesShow({
    cliente,
    resumen,
    deudas,
    suscripciones,
    notificaciones,
    gestiones = [],
}: ClienteShowProps) {
    const [newDebtOpen, setNewDebtOpen] = useState(false);
    const gestionForm = useForm({
        canal: 'llamada',
        resultado: 'contactado',
        resumen: '',
        proximo_contacto_at: '',
    });

    const handleStoreGestion = (event: FormEvent) => {
        event.preventDefault();
        gestionForm.post(`/clientes/${cliente.id}/gestiones`, {
            preserveScroll: true,
            onSuccess: () => gestionForm.reset('resumen', 'proximo_contacto_at'),
        });
    };

    const editForm = useForm({
        nombre_completo: cliente.nombre_completo,
        documento: cliente.documento ?? '',
        telefono: cliente.telefono ?? '',
        notas: cliente.notas ?? '',
    });

    const aliasForm = useForm({
        alias_original: '',
    });

    const deudaForm = useForm({
        cliente_id: String(cliente.id),
        concepto: '',
        monto_soles: '',
        vencimiento: todayLimaIso(),
    });

    const handleUpdate = (event: FormEvent) => {
        event.preventDefault();
        editForm.put(`/clientes/${cliente.id}`, { preserveScroll: true });
    };

    const handleAddAlias = (event: FormEvent) => {
        event.preventDefault();
        aliasForm.post(`/clientes/${cliente.id}/aliases`, {
            preserveScroll: true,
            onSuccess: () => aliasForm.reset(),
        });
    };

    const handleCreateDeuda = (event: FormEvent) => {
        event.preventDefault();
        deudaForm.post('/deudas', {
            preserveScroll: true,
            onSuccess: () => {
                deudaForm.reset('concepto', 'monto_soles');
                setNewDebtOpen(false);
            },
        });
    };

    const copyPortal = async () => {
        if (!cliente.portal_url) return;
        await navigator.clipboard.writeText(cliente.portal_url);
        toast.success('Enlace del portal copiado.');
    };

    const sendWhatsAppDeuda = (deudaId: string) => {
        router.post(`/cobranza/deudas/${deudaId}/recordatorio`, { canal: 'whatsapp' }, { preserveScroll: true });
    };

    return (
        <AppLayout
            title={cliente.nombre_completo}
            subtitle={`Ficha completa del cliente${cliente.documento ? ` · DNI / RUC ${cliente.documento}` : ''}`}
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <Link href="/clientes">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Volver a clientes
                        </Link>
                    </Button>
                    {cliente.portal_url && (
                        <>
                            <Button type="button" variant="outline" size="sm" onClick={copyPortal}>
                                <Copy className="h-3.5 w-3.5" />
                                Copiar portal
                            </Button>
                            <Button asChild variant="outline" size="sm">
                                <a href={cliente.portal_url} target="_blank" rel="noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    Abrir portal
                                </a>
                            </Button>
                        </>
                    )}
                    <Dialog open={newDebtOpen} onOpenChange={setNewDebtOpen}>
                        <DialogTrigger asChild>
                            <Button variant="accent" size="sm">
                                <Plus className="h-4 w-4" />
                                Nueva deuda
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader
                                icon={<Plus className="h-4 w-4" />}
                                badge="Cartera"
                            >
                                <DialogTitle>Nueva deuda para {cliente.nombre_completo}</DialogTitle>
                                <DialogDescription>
                                    Registra una cuota directamente en la cartera de este cliente.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateDeuda}>
                                <DialogBody>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="cli-deuda-concepto">Concepto</Label>
                                        <Input
                                            id="cli-deuda-concepto"
                                            placeholder="Ej. Mensualidad marzo"
                                            value={deudaForm.data.concepto}
                                            onChange={(e) => deudaForm.setData('concepto', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="cli-deuda-monto">Monto (S/)</Label>
                                            <Input
                                                id="cli-deuda-monto"
                                                placeholder="80.00"
                                                value={deudaForm.data.monto_soles}
                                                onChange={(e) => deudaForm.setData('monto_soles', e.target.value)}
                                                required
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="cli-deuda-venc">Vencimiento</Label>
                                            <Input
                                                id="cli-deuda-venc"
                                                type="date"
                                                value={deudaForm.data.vencimiento}
                                                onChange={(e) => deudaForm.setData('vencimiento', e.target.value)}
                                                required
                                            />
                                        </div>
                                    </div>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setNewDebtOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={deudaForm.processing}>
                                        Guardar deuda
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title={`Kobra · ${cliente.nombre_completo}`} />

            <div className="space-y-5">
                <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Saldo pendiente</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                                {formatSoles(resumen.pendiente_cents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Cartera vencida</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-red-600">
                                {formatSoles(resumen.vencido_cents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Cobrado histórico</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                                {formatSoles(resumen.pagado_cents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Saldo a favor</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-blue-700">
                                {formatSoles(cliente.saldo_favor_cents)}
                            </p>
                        </CardContent>
                    </Card>
                </section>

                <div className="grid gap-5 xl:grid-cols-12">
                    <div className="space-y-5 xl:col-span-8">
                        <Card className="overflow-hidden border-slate-200 bg-white">
                            <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <div>
                                    <CardTitle className="text-sm font-bold text-slate-900">
                                        Deudas y cuotas ({deudas.length})
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        Gestiona cobros, abonos parciales, recordatorios y anulaciones directamente
                                    </CardDescription>
                                </div>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Concepto</TableHead>
                                            <TableHead>Vencimiento</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Monto / Saldo</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {deudas.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="py-8 text-center text-xs text-slate-500">
                                                    Este cliente aún no tiene deudas registradas.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            deudas.map((d) => {
                                                const open =
                                                    d.estado === 'pendiente' ||
                                                    d.estado === 'parcialmente_pagada' ||
                                                    d.estado === 'en_verificacion';
                                                return (
                                                    <TableRow key={d.id}>
                                                        <TableCell className="font-medium text-slate-900">
                                                            {d.concepto}
                                                        </TableCell>
                                                        <TableCell
                                                            className={`text-xs tabular-nums ${
                                                                d.vencida ? 'font-semibold text-red-600' : 'text-slate-600'
                                                            }`}
                                                        >
                                                            {formatFechaCorta(d.vencimiento)}
                                                        </TableCell>
                                                        <TableCell>
                                                            <Badge
                                                                variant={
                                                                    d.estado === 'pagada'
                                                                        ? 'success'
                                                                        : d.estado === 'anulada'
                                                                          ? 'outline'
                                                                          : d.estado === 'parcialmente_pagada'
                                                                            ? 'accent'
                                                                            : d.vencida
                                                                              ? 'destructive'
                                                                              : 'default'
                                                                }
                                                            >
                                                                {d.estado === 'pagada'
                                                                    ? 'Pagada'
                                                                    : d.estado === 'anulada'
                                                                      ? 'Anulada'
                                                                      : d.estado === 'parcialmente_pagada'
                                                                        ? 'Parcial'
                                                                        : d.vencida
                                                                          ? 'Vencida'
                                                                          : 'Pendiente'}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold tabular-nums text-slate-900">
                                                            <p>{formatSoles(d.monto_cents)}</p>
                                                            {d.estado === 'parcialmente_pagada' && (
                                                                <p className="text-[11px] font-medium text-blue-700">
                                                                    Saldo {formatSoles(d.saldo_pendiente_cents)}
                                                                </p>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            <div className="flex items-center justify-end gap-1.5">
                                                                <Button asChild size="sm" variant="outline">
                                                                    <Link href={`/deudas/${d.id}`}>
                                                                        <Banknote className="h-3.5 w-3.5 text-emerald-600" />
                                                                        {open ? 'Cobrar' : 'Ver'}
                                                                    </Link>
                                                                </Button>
                                                                {open && (
                                                                    <>
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="ghost"
                                                                            onClick={() => sendWhatsAppDeuda(d.id)}
                                                                        >
                                                                            <Send className="h-3.5 w-3.5 text-blue-700" />
                                                                        </Button>
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="ghost"
                                                                            onClick={() =>
                                                                                router.patch(`/deudas/${d.id}/anular`, {}, { preserveScroll: true })
                                                                            }
                                                                        >
                                                                            <Ban className="h-3.5 w-3.5 text-red-600" />
                                                                        </Button>
                                                                    </>
                                                                )}
                                                            </div>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                        <Card className="overflow-hidden border-slate-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Suscripciones y planes ({suscripciones.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="p-0">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Plan</TableHead>
                                            <TableHead>Próximo corte</TableHead>
                                            <TableHead>Estado</TableHead>
                                            <TableHead className="text-right">Tarifa</TableHead>
                                            <TableHead className="text-right">Acciones</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {suscripciones.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="py-6 text-center text-xs text-slate-500">
                                                    Sin suscripciones asignadas.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            suscripciones.map((sub) => (
                                                <TableRow key={sub.id}>
                                                    <TableCell>
                                                        <p className="font-semibold text-slate-900">{sub.plan_nombre}</p>
                                                        <p className="text-xs text-slate-500">{sub.periodicidad}</p>
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums">
                                                        {formatFechaCorta(sub.proximo_vencimiento)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={sub.estado === 'activa' ? 'success' : 'default'}>
                                                            {sub.estado}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums">
                                                        {formatSoles(sub.monto_cents)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                router.post(`/suscripciones/${sub.id}/generar-cuota`, {}, { preserveScroll: true })
                                                            }
                                                        >
                                                            <Play className="h-3.5 w-3.5 text-blue-700" />
                                                            Emitir cuota
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>
                    </div>

                    <div className="space-y-5 xl:col-span-4">
                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="flex flex-row items-center justify-between pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">Datos del cliente</CardTitle>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => router.patch(`/clientes/${cliente.id}/toggle`, {}, { preserveScroll: true })}
                                >
                                    {cliente.activo ? 'Desactivar' : 'Activar'}
                                </Button>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleUpdate} className="space-y-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="show-nombre" className="text-xs">Nombre completo</Label>
                                        <Input
                                            id="show-nombre"
                                            value={editForm.data.nombre_completo}
                                            onChange={(e) => editForm.setData('nombre_completo', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label htmlFor="show-doc" className="text-xs">DNI / RUC</Label>
                                            <Input
                                                id="show-doc"
                                                value={editForm.data.documento}
                                                onChange={(e) => editForm.setData('documento', e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor="show-tel" className="text-xs">Teléfono</Label>
                                            <Input
                                                id="show-tel"
                                                value={editForm.data.telefono}
                                                onChange={(e) => editForm.setData('telefono', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="show-notas" className="text-xs">Notas</Label>
                                        <Textarea
                                            id="show-notas"
                                            rows={3}
                                            value={editForm.data.notas}
                                            onChange={(e) => editForm.setData('notas', e.target.value)}
                                        />
                                    </div>
                                    <Button type="submit" size="sm" variant="accent" disabled={editForm.processing}>
                                        Guardar cambios
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Alias de pagador ({cliente.aliases.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex flex-wrap gap-1.5">
                                    {cliente.aliases.length === 0 ? (
                                        <p className="text-xs text-slate-500">Sin alias registrados.</p>
                                    ) : (
                                        cliente.aliases.map((alias) => (
                                            <Badge key={alias.id} variant="accent" className="gap-1.5 pr-1.5">
                                                <span>{alias.alias_normalizado}</span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.delete(`/clientes/${cliente.id}/aliases/${alias.id}`, {
                                                            preserveScroll: true,
                                                        })
                                                    }
                                                    className="rounded p-0.5 hover:bg-blue-200 cursor-pointer"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                </button>
                                            </Badge>
                                        ))
                                    )}
                                </div>
                                <form onSubmit={handleAddAlias} className="flex gap-2">
                                    <Input
                                        placeholder="Nuevo alias (ej. Juan Per*)"
                                        value={aliasForm.data.alias_original}
                                        onChange={(e) => aliasForm.setData('alias_original', e.target.value)}
                                        required
                                    />
                                    <Button type="submit" size="sm" variant="accent" disabled={aliasForm.processing}>
                                        Agregar
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>

                        <Card className="border-zinc-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-zinc-900">
                                    Bitácora CRM de gestiones ({gestiones.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <form onSubmit={handleStoreGestion} className="space-y-2 rounded-xl border border-zinc-100 bg-zinc-50/60 p-3">
                                    <div className="grid grid-cols-2 gap-2">
                                        <select
                                            value={gestionForm.data.canal}
                                            onChange={(e) => gestionForm.setData('canal', e.target.value)}
                                            className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs"
                                        >
                                            <option value="llamada">Llamada</option>
                                            <option value="whatsapp">WhatsApp</option>
                                            <option value="visita">Visita</option>
                                            <option value="correo">Correo</option>
                                        </select>
                                        <select
                                            value={gestionForm.data.resultado}
                                            onChange={(e) => gestionForm.setData('resultado', e.target.value)}
                                            className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs"
                                        >
                                            <option value="contactado">Contactado</option>
                                            <option value="promesa">Promesa</option>
                                            <option value="sin_respuesta">Sin respuesta</option>
                                            <option value="reclamo">Reclamo</option>
                                            <option value="acuerdo">Acuerdo</option>
                                        </select>
                                    </div>
                                    <Input
                                        placeholder="Resumen de la llamada o visita..."
                                        className="h-8 bg-white text-xs"
                                        value={gestionForm.data.resumen}
                                        onChange={(e) => gestionForm.setData('resumen', e.target.value)}
                                        required
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                        <Input
                                            type="date"
                                            className="h-8 bg-white text-xs"
                                            value={gestionForm.data.proximo_contacto_at}
                                            onChange={(e) => gestionForm.setData('proximo_contacto_at', e.target.value)}
                                        />
                                        <Button type="submit" size="sm" variant="accent" disabled={gestionForm.processing}>
                                            Registrar
                                        </Button>
                                    </div>
                                </form>

                                <div className="divide-y divide-zinc-100">
                                    {gestiones.length === 0 ? (
                                        <p className="py-2 text-xs text-zinc-500">Sin gestiones registradas aún.</p>
                                    ) : (
                                        gestiones.slice(0, 6).map((g) => (
                                            <div key={g.id} className="py-2.5 text-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5">
                                                        <Badge variant="outline">{g.canal}</Badge>
                                                        <Badge variant="default">{g.resultado}</Badge>
                                                    </div>
                                                    <span className="text-[11px] text-zinc-400 tabular-nums">{g.created_at}</span>
                                                </div>
                                                <p className="mt-1 text-zinc-700">{g.resumen}</p>
                                                <p className="mt-0.5 text-[11px] text-zinc-400">
                                                    Por {g.usuario}
                                                    {g.proximo_contacto_at ? ` · Próximo contacto: ${g.proximo_contacto_at}` : ''}
                                                </p>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        <Card className="border-slate-200 bg-white">
                            <CardHeader className="pb-3">
                                <CardTitle className="text-sm font-bold text-slate-900">
                                    Recordatorios recientes ({notificaciones.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="divide-y divide-slate-100 py-0">
                                {notificaciones.length === 0 ? (
                                    <p className="py-4 text-xs text-slate-500">Sin recordatorios enviados aún.</p>
                                ) : (
                                    notificaciones.slice(0, 5).map((n) => (
                                        <div key={n.id} className="py-2.5 text-xs">
                                            <div className="flex items-center justify-between">
                                                <span className="font-semibold text-slate-800">{n.deuda_concepto}</span>
                                                <span className="text-[11px] text-slate-400 tabular-nums">{n.enviada_at}</span>
                                            </div>
                                            <p className="mt-0.5 line-clamp-2 text-slate-600">{n.mensaje}</p>
                                        </div>
                                    ))
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}

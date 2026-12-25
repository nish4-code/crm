import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Ban,
    Banknote,
    Copy,
    ExternalLink,
    KeyRound,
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

interface ClientShowProps {
    client: {
        id: string;
        full_name: string;
        document_number: string | null;
        phone: string | null;
        notes: string | null;
        is_active: boolean;
        credit_balance_cents: number;
        portal_url: string | null;
        has_portal_passcode?: boolean;
        portal_passcode_type?: string | null;
        aliases: Array<{
            id: string;
            raw_alias: string;
            normalized_alias: string;
            source: string;
        }>;
    };
    summary: {
        pending_cents: number;
        overdue_cents: number;
        paid_cents: number;
        active_subscriptions: number;
    };
    debts: Array<{
        id: string;
        concept: string;
        amount_cents: number;
        paid_amount_cents: number;
        pending_balance_cents: number;
        due_date: string;
        is_overdue: boolean;
        status: string;
    }>;
    subscriptions: Array<{
        id: string;
        plan_name: string;
        billing_cycle: string;
        amount_cents: number;
        status: string;
        next_due_date: string;
    }>;
    notifications: Array<{
        id: string;
        channel: string;
        destination: string;
        message: string;
        status: string;
        debt_concept: string;
        sent_at: string | null;
    }>;
    activities?: Array<{
        id: string;
        channel: string;
        outcome: string;
        summary: string;
        next_followup_at: string | null;
        user: string;
        created_at: string | null;
    }>;
}

const cycleLabels: Record<string, string> = {
    weekly: 'Semanal',
    biweekly: 'Quincenal',
    monthly: 'Mensual',
    yearly: 'Anual',
};

const subStatusLabels: Record<string, string> = {
    active: 'Activa',
    paused: 'Pausada',
    suspended: 'Suspendida',
    cancelled: 'Cancelada',
};

const channelLabels: Record<string, string> = {
    call: 'Llamada',
    whatsapp: 'WhatsApp',
    visit: 'Visita',
    email: 'Correo',
    other: 'Otro',
};

const outcomeLabels: Record<string, string> = {
    contacted: 'Contactado',
    promise: 'Promesa',
    no_answer: 'Sin respuesta',
    complaint: 'Reclamo',
    agreement: 'Acuerdo',
};

export default function ClientsShow({
    client,
    summary,
    debts,
    subscriptions,
    notifications,
    activities = [],
}: ClientShowProps) {
    const [newDebtOpen, setNewDebtOpen] = useState(false);
    const activityForm = useForm({
        channel: 'call',
        outcome: 'contacted',
        summary: '',
        next_followup_at: '',
    });

    const handleStoreActivity = (event: FormEvent) => {
        event.preventDefault();
        activityForm.post(`/clients/${client.id}/activities`, {
            preserveScroll: true,
            onSuccess: () => activityForm.reset('summary', 'next_followup_at'),
        });
    };

    const editForm = useForm({
        full_name: client.full_name,
        document_number: client.document_number ?? '',
        phone: client.phone ?? '',
        notes: client.notes ?? '',
    });

    const aliasForm = useForm({
        raw_alias: '',
    });

    const debtForm = useForm({
        client_id: String(client.id),
        concept: '',
        amount_soles: '',
        due_date: todayLimaIso(),
    });

    const handleUpdate = (event: FormEvent) => {
        event.preventDefault();
        editForm.put(`/clients/${client.id}`, { preserveScroll: true });
    };

    const handleAddAlias = (event: FormEvent) => {
        event.preventDefault();
        aliasForm.post(`/clients/${client.id}/aliases`, {
            preserveScroll: true,
            onSuccess: () => aliasForm.reset(),
        });
    };

    const handleCreateDebt = (event: FormEvent) => {
        event.preventDefault();
        debtForm.post('/debts', {
            preserveScroll: true,
            onSuccess: () => {
                debtForm.reset('concept', 'amount_soles');
                setNewDebtOpen(false);
            },
        });
    };

    const copyPortal = async () => {
        if (!client.portal_url) return;
        await navigator.clipboard.writeText(client.portal_url);
        toast.success('Enlace del portal copiado.');
    };

    const sendWhatsAppDebt = (debtId: string) => {
        router.post(`/collections/debts/${debtId}/reminder`, { channel: 'whatsapp' }, { preserveScroll: true });
    };

    return (
        <AppLayout
            title={client.full_name}
            subtitle={`Ficha completa del cliente${client.document_number ? ` · DNI / RUC ${client.document_number}` : ''}`}
            actions={
                <div className="flex items-center gap-2">
                    <Button asChild variant="outline" size="sm">
                        <Link href="/clients">
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Volver a clientes
                        </Link>
                    </Button>
                    {client.portal_url && (
                        <>
                            <Button type="button" variant="outline" size="sm" onClick={copyPortal}>
                                <Copy className="h-3.5 w-3.5" />
                                Copiar portal
                            </Button>
                            <Button asChild variant="outline" size="sm">
                                <a href={client.portal_url} target="_blank" rel="noreferrer">
                                    <ExternalLink className="h-3.5 w-3.5" />
                                    Abrir portal
                                </a>
                            </Button>
                            {client.has_portal_passcode && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                        router.post(
                                            `/clients/${client.id}/reset-portal-passcode`,
                                            {},
                                            { preserveScroll: true }
                                        )
                                    }
                                >
                                    <KeyRound className="h-3.5 w-3.5" />
                                    Restablecer clave portal
                                </Button>
                            )}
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
                                <DialogTitle>Nueva deuda para {client.full_name}</DialogTitle>
                                <DialogDescription>
                                    Registra una cuota directamente en la cartera de este cliente.
                                </DialogDescription>
                            </DialogHeader>
                            <form onSubmit={handleCreateDebt}>
                                <DialogBody>
                                    <div className="space-y-1.5">
                                        <Label htmlFor="cli-debt-concept">Concepto</Label>
                                        <Input
                                            id="cli-debt-concept"
                                            placeholder="Ej. Mensualidad marzo"
                                            value={debtForm.data.concept}
                                            onChange={(e) => debtForm.setData('concept', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <Label htmlFor="cli-debt-amount">Monto (S/)</Label>
                                            <Input
                                                id="cli-debt-amount"
                                                placeholder="80.00"
                                                value={debtForm.data.amount_soles}
                                                onChange={(e) => debtForm.setData('amount_soles', e.target.value)}
                                                required
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label htmlFor="cli-debt-due">Vencimiento</Label>
                                            <Input
                                                id="cli-debt-due"
                                                type="date"
                                                value={debtForm.data.due_date}
                                                onChange={(e) => debtForm.setData('due_date', e.target.value)}
                                                required
                                            />
                                        </div>
                                    </div>
                                </DialogBody>
                                <DialogFooter>
                                    <Button type="button" variant="outline" onClick={() => setNewDebtOpen(false)}>
                                        Cancelar
                                    </Button>
                                    <Button type="submit" variant="accent" disabled={debtForm.processing}>
                                        Guardar deuda
                                    </Button>
                                </DialogFooter>
                            </form>
                        </DialogContent>
                    </Dialog>
                </div>
            }
        >
            <Head title={`Kobra · ${client.full_name}`} />

            <div className="space-y-5">
                <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Saldo pendiente</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                                {formatSoles(summary.pending_cents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Cartera vencida</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-red-600">
                                {formatSoles(summary.overdue_cents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Cobrado histórico</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                                {formatSoles(summary.paid_cents)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card className="border-slate-200 bg-white">
                        <CardContent className="p-4">
                            <p className="text-xs text-slate-500">Saldo a favor</p>
                            <p className="mt-1 text-xl font-bold tabular-nums text-blue-700">
                                {formatSoles(client.credit_balance_cents)}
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
                                        Deudas y cuotas ({debts.length})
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
                                        {debts.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="py-8 text-center text-xs text-slate-500">
                                                    Este cliente aún no tiene deudas registradas.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            debts.map((d) => {
                                                const open =
                                                    d.status === 'pending' ||
                                                    d.status === 'partially_paid' ||
                                                    d.status === 'under_review';
                                                return (
                                                    <TableRow key={d.id}>
                                                        <TableCell className="font-medium text-slate-900">
                                                            {d.concept}
                                                        </TableCell>
                                                        <TableCell
                                                            className={`text-xs tabular-nums ${
                                                                d.is_overdue ? 'font-semibold text-red-600' : 'text-slate-600'
                                                            }`}
                                                        >
                                                            {formatFechaCorta(d.due_date)}
                                                        </TableCell>
                                                        <TableCell>
                                                            <Badge
                                                                variant={
                                                                    d.status === 'paid'
                                                                        ? 'success'
                                                                        : d.status === 'cancelled'
                                                                          ? 'outline'
                                                                          : d.status === 'partially_paid'
                                                                            ? 'accent'
                                                                            : d.is_overdue
                                                                              ? 'destructive'
                                                                              : 'default'
                                                                }
                                                            >
                                                                {d.status === 'paid'
                                                                    ? 'Pagada'
                                                                    : d.status === 'cancelled'
                                                                      ? 'Anulada'
                                                                      : d.status === 'partially_paid'
                                                                        ? 'Parcial'
                                                                        : d.is_overdue
                                                                          ? 'Vencida'
                                                                          : 'Pendiente'}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right font-bold tabular-nums text-slate-900">
                                                            <p>{formatSoles(d.amount_cents)}</p>
                                                            {d.status === 'partially_paid' && (
                                                                <p className="text-[11px] font-medium text-blue-700">
                                                                    Saldo {formatSoles(d.pending_balance_cents)}
                                                                </p>
                                                            )}
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                            <div className="flex items-center justify-end gap-1.5">
                                                                <Button asChild size="sm" variant="outline">
                                                                    <Link href={`/debts/${d.id}`}>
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
                                                                            onClick={() => sendWhatsAppDebt(d.id)}
                                                                        >
                                                                            <Send className="h-3.5 w-3.5 text-blue-700" />
                                                                        </Button>
                                                                        <Button
                                                                            type="button"
                                                                            size="sm"
                                                                            variant="ghost"
                                                                            onClick={() =>
                                                                                router.patch(`/debts/${d.id}/cancel`, {}, { preserveScroll: true })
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
                                    Suscripciones y planes ({subscriptions.length})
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
                                        {subscriptions.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={5} className="py-6 text-center text-xs text-slate-500">
                                                    Sin suscripciones asignadas.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            subscriptions.map((sub) => (
                                                <TableRow key={sub.id}>
                                                    <TableCell>
                                                        <p className="font-semibold text-slate-900">{sub.plan_name}</p>
                                                        <p className="text-xs text-slate-500">
                                                            {cycleLabels[sub.billing_cycle] ?? sub.billing_cycle}
                                                        </p>
                                                    </TableCell>
                                                    <TableCell className="text-xs tabular-nums">
                                                        {formatFechaCorta(sub.next_due_date)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={sub.status === 'active' ? 'success' : 'default'}>
                                                            {subStatusLabels[sub.status] ?? sub.status}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right font-bold tabular-nums">
                                                        {formatSoles(sub.amount_cents)}
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            onClick={() =>
                                                                router.post(
                                                                    `/subscriptions/${sub.id}/generate-installment`,
                                                                    {},
                                                                    { preserveScroll: true }
                                                                )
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
                                    onClick={() => router.patch(`/clients/${client.id}/toggle`, {}, { preserveScroll: true })}
                                >
                                    {client.is_active ? 'Desactivar' : 'Activar'}
                                </Button>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleUpdate} className="space-y-3">
                                    <div className="space-y-1">
                                        <Label htmlFor="show-name" className="text-xs">Nombre completo</Label>
                                        <Input
                                            id="show-name"
                                            value={editForm.data.full_name}
                                            onChange={(e) => editForm.setData('full_name', e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                            <Label htmlFor="show-doc" className="text-xs">DNI / RUC</Label>
                                            <Input
                                                id="show-doc"
                                                value={editForm.data.document_number}
                                                onChange={(e) => editForm.setData('document_number', e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <Label htmlFor="show-phone" className="text-xs">Teléfono</Label>
                                            <Input
                                                id="show-phone"
                                                value={editForm.data.phone}
                                                onChange={(e) => editForm.setData('phone', e.target.value)}
                                            />
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <Label htmlFor="show-notes" className="text-xs">Notas</Label>
                                        <Textarea
                                            id="show-notes"
                                            rows={3}
                                            value={editForm.data.notes}
                                            onChange={(e) => editForm.setData('notes', e.target.value)}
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
                                    Nombres con los que paga ({client.aliases.length})
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Nombres abreviados que aparecen en Yape o Plin para reconocer sus pagos automáticamente
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <div className="flex flex-wrap gap-1.5">
                                    {client.aliases.length === 0 ? (
                                        <p className="text-xs text-slate-500">Sin alias registrados.</p>
                                    ) : (
                                        client.aliases.map((alias) => (
                                            <Badge key={alias.id} variant="accent" className="gap-1.5 pr-1.5">
                                                <span>{alias.normalized_alias}</span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        router.delete(`/clients/${client.id}/aliases/${alias.id}`, {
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
                                        value={aliasForm.data.raw_alias}
                                        onChange={(e) => aliasForm.setData('raw_alias', e.target.value)}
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
                                    Registro de contacto ({activities.length})
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Llamadas, mensajes de WhatsApp, visitas y acuerdos de seguimiento
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                <form onSubmit={handleStoreActivity} className="space-y-2 rounded-xl border border-zinc-100 bg-zinc-50/60 p-3">
                                    <div className="grid grid-cols-2 gap-2">
                                        <select
                                            value={activityForm.data.channel}
                                            onChange={(e) => activityForm.setData('channel', e.target.value)}
                                            className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs"
                                        >
                                            <option value="call">Llamada</option>
                                            <option value="whatsapp">WhatsApp</option>
                                            <option value="visit">Visita</option>
                                            <option value="email">Correo</option>
                                        </select>
                                        <select
                                            value={activityForm.data.outcome}
                                            onChange={(e) => activityForm.setData('outcome', e.target.value)}
                                            className="h-8 rounded-md border border-zinc-200 bg-white px-2 text-xs"
                                        >
                                            <option value="contacted">Contactado</option>
                                            <option value="promise">Promesa</option>
                                            <option value="no_answer">Sin respuesta</option>
                                            <option value="complaint">Reclamo</option>
                                            <option value="agreement">Acuerdo</option>
                                        </select>
                                    </div>
                                    <Input
                                        placeholder="Resumen de la llamada o visita..."
                                        className="h-8 bg-white text-xs"
                                        value={activityForm.data.summary}
                                        onChange={(e) => activityForm.setData('summary', e.target.value)}
                                        required
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                        <Input
                                            type="date"
                                            className="h-8 bg-white text-xs"
                                            value={activityForm.data.next_followup_at}
                                            onChange={(e) => activityForm.setData('next_followup_at', e.target.value)}
                                        />
                                        <Button type="submit" size="sm" variant="accent" disabled={activityForm.processing}>
                                            Registrar
                                        </Button>
                                    </div>
                                </form>

                                <div className="divide-y divide-zinc-100">
                                    {activities.length === 0 ? (
                                        <p className="py-2 text-xs text-zinc-500">Sin gestiones registradas aún.</p>
                                    ) : (
                                        activities.slice(0, 6).map((g) => (
                                            <div key={g.id} className="py-2.5 text-xs">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5">
                                                        <Badge variant="outline">{channelLabels[g.channel] ?? g.channel}</Badge>
                                                        <Badge variant="default">{outcomeLabels[g.outcome] ?? g.outcome}</Badge>
                                                    </div>
                                                    <span className="text-[11px] text-zinc-400 tabular-nums">{g.created_at}</span>
                                                </div>
                                                <p className="mt-1 text-zinc-700">{g.summary}</p>
                                                <p className="mt-0.5 text-[11px] text-zinc-400">
                                                    Por {g.user}
                                                    {g.next_followup_at ? ` · Próximo contacto: ${g.next_followup_at}` : ''}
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
                                    Recordatorios recientes ({notifications.length})
                                </CardTitle>
                            </CardHeader>
                            <CardContent className="divide-y divide-slate-100 py-0">
                                {notifications.length === 0 ? (
                                    <p className="py-4 text-xs text-slate-500">Sin recordatorios enviados aún.</p>
                                ) : (
                                    notifications.slice(0, 5).map((n) => (
                                        <div key={n.id} className="py-2.5 text-xs">
                                            <div className="flex items-center justify-between">
                                                <span className="font-semibold text-slate-800">{n.debt_concept}</span>
                                                <span className="text-[11px] text-slate-400 tabular-nums">{n.sent_at}</span>
                                            </div>
                                            <p className="mt-0.5 line-clamp-2 text-slate-600">{n.message}</p>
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

import { Head } from '@inertiajs/react';
import { Activity, Database, Server, ShieldCheck } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { SettingsNavBar } from '@/components/SettingsNavBar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { formatEventLabel } from '@/lib/labels';

interface SystemProps {
    infrastructure: {
        db_driver: string;
        rls_enabled: boolean;
        queue_connection: string;
        cache_store: string;
        php_version: string;
        laravel_version: string;
        pending_jobs: number;
        failed_jobs: number;
    };
    plan: {
        name: string;
        tax_id: string | null;
        clients_used: number;
        client_limit: number;
        devices_used: number;
        device_limit: number;
    };
    events: Array<{
        id: string;
        event: string;
        user: string;
        ip_address: string | null;
        metadata: Record<string, unknown> | null;
        created_at: string | null;
    }>;
}

export default function SystemSettings({ infrastructure, plan, events }: SystemProps) {
    const clientsPct = Math.min(100, Math.round((plan.clients_used / Math.max(1, plan.client_limit)) * 100));
    const devicesPct = Math.min(100, Math.round((plan.devices_used / Math.max(1, plan.device_limit)) * 100));

    return (
        <AppLayout
            title="Salud del sistema"
            subtitle="Observabilidad, cuotas SaaS, estado de colas y auditoría operativa"
        >
            <Head title="Salud del sistema" />

            <SettingsNavBar />

            <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-xs font-medium text-neutral-500">
                                <Database className="h-4 w-4 text-orange-600" />
                                Motor de base de datos
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-1">
                            <p className="text-lg font-bold text-neutral-900">{infrastructure.db_driver}</p>
                            <Badge variant={infrastructure.rls_enabled ? 'success' : 'outline'}>
                                {infrastructure.rls_enabled ? 'RLS PostgreSQL activo' : 'Aislamiento por scope'}
                            </Badge>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-xs font-medium text-neutral-500">
                                <Server className="h-4 w-4 text-orange-600" />
                                Colas y caché
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-1 text-xs text-neutral-600">
                            <p className="text-lg font-bold text-neutral-900">{infrastructure.queue_connection}</p>
                            <p>Caché: {infrastructure.cache_store}</p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-xs font-medium text-neutral-500">
                                <Activity className="h-4 w-4 text-orange-600" />
                                Trabajos en cola
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-1">
                            <p className="text-lg font-bold tabular-nums text-neutral-900">
                                {infrastructure.pending_jobs} pendientes
                            </p>
                            <Badge variant={infrastructure.failed_jobs > 0 ? 'destructive' : 'success'}>
                                {infrastructure.failed_jobs} fallidos
                            </Badge>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-xs font-medium text-neutral-500">
                                <ShieldCheck className="h-4 w-4 text-orange-600" />
                                Plataforma
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-1 text-xs text-neutral-600 tabular-nums">
                            <p className="text-lg font-bold text-neutral-900">Laravel {infrastructure.laravel_version}</p>
                            <p>PHP {infrastructure.php_version}</p>
                        </CardContent>
                    </Card>
                </div>

                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-sm">Cuotas del plan SaaS</CardTitle>
                                <CardDescription>
                                    Plan actual: {plan.name}
                                    {plan.tax_id ? ` · RUC ${plan.tax_id}` : ''}
                                </CardDescription>
                            </div>
                            <Badge variant="accent">{plan.name}</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="grid gap-6 sm:grid-cols-2">
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs tabular-nums">
                                <span className="font-medium text-neutral-700">Clientes registrados</span>
                                <span className="text-neutral-500">
                                    {plan.clients_used} / {plan.client_limit} ({clientsPct}%)
                                </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                                <div className="h-full rounded-full bg-orange-600" style={{ width: `${clientsPct}%` }} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs tabular-nums">
                                <span className="font-medium text-neutral-700">Dispositivos conectados</span>
                                <span className="text-neutral-500">
                                    {plan.devices_used} / {plan.device_limit} ({devicesPct}%)
                                </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${devicesPct}%` }} />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <Card className="overflow-hidden">
                    <CardHeader>
                        <CardTitle className="text-sm">Auditoría operativa reciente</CardTitle>
                        <CardDescription>
                            Eventos de seguridad, alertas de dispositivos y operaciones críticas
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="p-0">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>Fecha</TableHead>
                                    <TableHead>Evento</TableHead>
                                    <TableHead>Actor</TableHead>
                                    <TableHead>IP</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {events.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-8 text-center text-xs text-neutral-500">
                                            Sin eventos de auditoría registrados aún.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    events.map((e) => (
                                        <TableRow key={e.id}>
                                            <TableCell className="text-xs tabular-nums text-neutral-500">
                                                {e.created_at ?? '-'}
                                            </TableCell>
                                            <TableCell className="text-xs font-medium text-neutral-900">
                                                {formatEventLabel(e.event)}
                                            </TableCell>
                                            <TableCell className="text-xs text-neutral-700">{e.user}</TableCell>
                                            <TableCell className="text-xs tabular-nums text-neutral-500">
                                                {e.ip_address ?? '-'}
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

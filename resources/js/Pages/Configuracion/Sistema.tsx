import { Head } from '@inertiajs/react';
import { Activity, Database, Server, ShieldCheck } from 'lucide-react';
import AppLayout from '@/Layouts/AppLayout';
import { ConfigNavBar } from '@/components/ConfigNavBar';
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

interface SistemaProps {
    infraestructura: {
        db_driver: string;
        rls_habilitado: boolean;
        queue_connection: string;
        cache_store: string;
        php_version: string;
        laravel_version: string;
        pending_jobs: number;
        failed_jobs: number;
    };
    plan: {
        nombre: string;
        ruc: string | null;
        clientes_usados: number;
        limite_clientes: number;
        dispositivos_usados: number;
        limite_dispositivos: number;
    };
    eventos: Array<{
        id: number;
        evento: string;
        usuario: string;
        ip_address: string | null;
        metadata: Record<string, unknown> | null;
        created_at: string | null;
    }>;
}

export default function SistemaConfig({ infraestructura, plan, eventos }: SistemaProps) {
    const clientesPct = Math.min(100, Math.round((plan.clientes_usados / Math.max(1, plan.limite_clientes)) * 100));
    const dispPct = Math.min(100, Math.round((plan.dispositivos_usados / Math.max(1, plan.limite_dispositivos)) * 100));

    return (
        <AppLayout
            title="Salud del sistema"
            subtitle="Observabilidad, cuotas SaaS, estado de colas y auditoría operativa"
        >
            <Head title="Salud del sistema" />

            <ConfigNavBar />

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
                            <p className="text-lg font-bold text-neutral-900">{infraestructura.db_driver}</p>
                            <Badge variant={infraestructura.rls_habilitado ? 'success' : 'outline'}>
                                {infraestructura.rls_habilitado ? 'RLS PostgreSQL activo' : 'Aislamiento por scope'}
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
                            <p className="text-lg font-bold text-neutral-900">{infraestructura.queue_connection}</p>
                            <p>Caché: {infraestructura.cache_store}</p>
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
                                {infraestructura.pending_jobs} pendientes
                            </p>
                            <Badge variant={infraestructura.failed_jobs > 0 ? 'destructive' : 'success'}>
                                {infraestructura.failed_jobs} fallidos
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
                            <p className="text-lg font-bold text-neutral-900">Laravel {infraestructura.laravel_version}</p>
                            <p>PHP {infraestructura.php_version}</p>
                        </CardContent>
                    </Card>
                </div>

                <Card>
                    <CardHeader>
                        <div className="flex items-center justify-between">
                            <div>
                                <CardTitle className="text-sm">Cuotas del plan SaaS</CardTitle>
                                <CardDescription>
                                    Plan actual: {plan.nombre}
                                    {plan.ruc ? ` · RUC ${plan.ruc}` : ''}
                                </CardDescription>
                            </div>
                            <Badge variant="accent">{plan.nombre}</Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="grid gap-6 sm:grid-cols-2">
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs tabular-nums">
                                <span className="font-medium text-neutral-700">Clientes registrados</span>
                                <span className="text-neutral-500">
                                    {plan.clientes_usados} / {plan.limite_clientes} ({clientesPct}%)
                                </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                                <div className="h-full rounded-full bg-orange-600" style={{ width: `${clientesPct}%` }} />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs tabular-nums">
                                <span className="font-medium text-neutral-700">Dispositivos conectados</span>
                                <span className="text-neutral-500">
                                    {plan.dispositivos_usados} / {plan.limite_dispositivos} ({dispPct}%)
                                </span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-neutral-100">
                                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${dispPct}%` }} />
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
                                {eventos.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4} className="py-8 text-center text-xs text-neutral-500">
                                            Sin eventos de auditoría registrados aún.
                                        </TableCell>
                                    </TableRow>
                                ) : (
                                    eventos.map((e) => (
                                        <TableRow key={e.id}>
                                            <TableCell className="text-xs tabular-nums text-neutral-500">
                                                {e.created_at ?? '-'}
                                            </TableCell>
                                            <TableCell className="font-mono text-xs font-medium text-neutral-900">
                                                {e.evento}
                                            </TableCell>
                                            <TableCell className="text-xs text-neutral-700">{e.usuario}</TableCell>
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

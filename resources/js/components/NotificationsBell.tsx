import { Link } from '@inertiajs/react';
import {
    AlertTriangle,
    Bell,
    CheckCheck,
    CheckCircle2,
    Inbox,
    RefreshCw,
    Smartphone,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn, formatFechaHoraLima } from '@/lib/utils';

interface NotificationFeedItem {
    id: string;
    tipo: 'pago_revision' | 'pago_conciliado' | 'vencimiento' | 'dispositivo_alerta';
    titulo: string;
    detalle: string;
    href: string;
    fecha: string | null;
    leida: boolean;
}

interface NotificationsBellProps {
    onPendingCountChange?: (count: number) => void;
}

const POLL_INTERVAL_MS = 90000;

function readCsrfToken(): string {
    if (typeof document === 'undefined') return '';
    const match = document.cookie.match(/XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}

export function NotificationsBell({ onPendingCountChange }: NotificationsBellProps) {
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState<NotificationFeedItem[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [checkedAt, setCheckedAt] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const fetchFeed = useCallback(async () => {
        setLoading(true);
        try {
            const response = await fetch('/notificaciones/feed', {
                headers: { Accept: 'application/json' },
                credentials: 'same-origin',
            });
            if (!response.ok) return;
            const data = (await response.json()) as {
                pending_review_count?: number;
                unread_count?: number;
                checked_at?: string;
                items?: NotificationFeedItem[];
            };
            setItems(data.items ?? []);
            setUnreadCount(data.unread_count ?? 0);
            setCheckedAt(data.checked_at ?? null);
            if (typeof data.pending_review_count === 'number' && onPendingCountChange) {
                onPendingCountChange(data.pending_review_count);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    }, [onPendingCountChange]);

    useEffect(() => {
        void fetchFeed();

        const interval = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchFeed();
            }
        }, POLL_INTERVAL_MS);

        const onVisibility = () => {
            if (document.visibilityState === 'visible') {
                void fetchFeed();
            }
        };

        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [fetchFeed]);

    const markAllRead = async () => {
        try {
            await fetch('/notificaciones/leer', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': readCsrfToken(),
                },
                credentials: 'same-origin',
            });
            setUnreadCount(0);
            setItems((prev) => prev.map((item) => ({ ...item, leida: true })));
        } catch {
        }
    };

    const renderIcon = (tipo: NotificationFeedItem['tipo']) => {
        if (tipo === 'pago_revision') return <Inbox className="h-4 w-4 text-amber-600" />;
        if (tipo === 'pago_conciliado') return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
        if (tipo === 'dispositivo_alerta') return <Smartphone className="h-4 w-4 text-red-600" />;
        return <AlertTriangle className="h-4 w-4 text-amber-600" />;
    };

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-50 hover:text-zinc-900 cursor-pointer"
                    aria-label="Notificaciones"
                >
                    <Bell className="h-4 w-4" />
                    {unreadCount > 0 && (
                        <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white tabular-nums">
                            {unreadCount > 9 ? '9+' : unreadCount}
                        </span>
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-80 p-0 sm:w-96">
                <div className="flex items-center justify-between border-b border-zinc-100 px-3.5 py-2.5">
                    <div>
                        <p className="text-xs font-bold text-zinc-900">Notificaciones</p>
                        <p className="text-[11px] text-zinc-400 tabular-nums">
                            Actualización cada 90 s{checkedAt ? ` · ${checkedAt}` : ''}
                        </p>
                    </div>
                    <div className="flex items-center gap-1">
                        <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            onClick={() => void fetchFeed()}
                            disabled={loading}
                            aria-label="Actualizar notificaciones"
                        >
                            <RefreshCw className={cn('h-3.5 w-3.5 text-zinc-500', loading ? 'animate-spin' : '')} />
                        </Button>
                        {unreadCount > 0 && (
                            <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-[11px]"
                                onClick={() => void markAllRead()}
                            >
                                <CheckCheck className="h-3.5 w-3.5 text-emerald-600" />
                                Leer todo
                            </Button>
                        )}
                    </div>
                </div>

                <div className="max-h-80 divide-y divide-zinc-100 overflow-y-auto">
                    {items.length === 0 ? (
                        <p className="py-8 text-center text-xs text-zinc-500">
                            No hay novedades operativas recientes.
                        </p>
                    ) : (
                        items.map((item) => (
                            <Link
                                key={item.id}
                                href={item.href}
                                onClick={() => setOpen(false)}
                                className={cn(
                                    'flex items-start gap-3 px-3.5 py-2.5 transition-colors hover:bg-zinc-50',
                                    !item.leida ? 'bg-emerald-50/40' : ''
                                )}
                            >
                                <div className="mt-0.5 shrink-0">{renderIcon(item.tipo)}</div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="truncate text-xs font-semibold text-zinc-900">
                                            {item.titulo}
                                        </p>
                                        {!item.leida && (
                                            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                                        )}
                                    </div>
                                    <p className="truncate text-[11px] text-zinc-600">{item.detalle}</p>
                                    {item.fecha && (
                                        <p className="mt-0.5 text-[10px] text-zinc-400 tabular-nums">
                                            {formatFechaHoraLima(item.fecha)}
                                        </p>
                                    )}
                                </div>
                            </Link>
                        ))
                    )}
                </div>
            </PopoverContent>
        </Popover>
    );
}
